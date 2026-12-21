// No external dependencies - uses only Node.js built-ins
const { createCipheriv, timingSafeEqual, randomBytes, createSign } = require('crypto');
const { Readable } = require('stream');
const https = require('https');

function encrypt(text) {
  const key = Buffer.from(process.env.ENCRYPTION_KEY, 'hex');
  const iv = randomBytes(16);
  const cipher = createCipheriv('aes-256-gcm', key, iv);
  const encrypted = Buffer.concat([cipher.update(text, 'utf8'), cipher.final()]);
  const authTag = cipher.getAuthTag();
  return Buffer.concat([iv, authTag, encrypted]).toString('base64');
}

function validPartnerKey(given) {
  const expected = String(process.env.PARTNER_SETUP_KEY || '');
  const g = String(given || '');
  if (expected.length < 16 || g.length !== expected.length) return false;
  return timingSafeEqual(Buffer.from(g), Buffer.from(expected));
}

function esc(v) {
  return String(v == null ? '' : v).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

// Real file type check: the first bytes (signature) must match the extension.
// The extension and MIME type come from the browser and can be faked.
function fileSignatureMatches(buf, ext) {
  if (ext === '.pdf') return buf.length > 5 && buf.slice(0, 5).toString('latin1') === '%PDF-';
  if (ext === '.png') return buf.length > 8 && buf.slice(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]));
  if (ext === '.jpg' || ext === '.jpeg') return buf.length > 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff;
  return false;
}

function base64url(buf) {
  return buf.toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=/g, '');
}

async function getGoogleToken(credentials, scope) {
  const now = Math.floor(Date.now() / 1000);
  const header = base64url(Buffer.from(JSON.stringify({ alg: 'RS256', typ: 'JWT' })));
  const claim = base64url(Buffer.from(JSON.stringify({
    iss: credentials.client_email,
    scope,
    aud: 'https://oauth2.googleapis.com/token',
    exp: now + 3600,
    iat: now,
  })));
  const sign = createSign('RSA-SHA256');
  sign.update(`${header}.${claim}`);
  const sig = base64url(sign.sign(credentials.private_key));
  const jwt = `${header}.${claim}.${sig}`;

  const body = `grant_type=urn%3Aietf%3Aparams%3Aoauth%3Agrant-type%3Ajwt-bearer&assertion=${jwt}`;
  return new Promise((resolve, reject) => {
    const req = https.request({
      hostname: 'oauth2.googleapis.com',
      path: '/token',
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded', 'Content-Length': Buffer.byteLength(body) },
    }, (res) => {
      let data = '';
      res.on('data', c => data += c);
      res.on('end', () => {
        const json = JSON.parse(data);
        if (json.access_token) resolve(json.access_token);
        else reject(new Error('Token error: ' + data));
      });
    });
    req.on('error', reject);
    req.write(body);
    req.end();
  });
}

async function uploadToDrive(token, folderId, fileName, mimeType, fileBuffer) {
  const metadata = JSON.stringify({ name: fileName, parents: folderId ? [folderId] : [] });
  const boundary = '-------boundary';
  const body = Buffer.concat([
    Buffer.from(`--${boundary}\r\nContent-Type: application/json\r\n\r\n`),
    Buffer.from(metadata),
    Buffer.from(`\r\n--${boundary}\r\nContent-Type: ${mimeType}\r\n\r\n`),
    fileBuffer,
    Buffer.from(`\r\n--${boundary}--`),
  ]);

  return new Promise((resolve, reject) => {
    const req = https.request({
      hostname: 'www.googleapis.com',
      path: '/upload/drive/v3/files?uploadType=multipart&supportsAllDrives=true',
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${token}`,
        'Content-Type': `multipart/related; boundary=${boundary}`,
        'Content-Length': body.length,
      },
    }, (res) => {
      let data = '';
      res.on('data', c => data += c);
      res.on('end', () => {
        if (res.statusCode < 200 || res.statusCode >= 300) {
          let msg = 'status ' + res.statusCode;
          try { msg += ' ' + JSON.parse(data).error.message; } catch (e) {}
          return reject(new Error('Drive upload failed: ' + msg));
        }
        resolve(JSON.parse(data));
      });
    });
    req.on('error', reject);
    req.write(body);
    req.end();
  });
}

async function createFolder(token, parentId, name) {
  const body = JSON.stringify({
    name,
    mimeType: 'application/vnd.google-apps.folder',
    parents: parentId ? [parentId] : [],
  });
  return new Promise((resolve, reject) => {
    const req = https.request({
      hostname: 'www.googleapis.com',
      path: '/drive/v3/files?supportsAllDrives=true&fields=id',
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${token}`,
        'Content-Type': 'application/json',
        'Content-Length': Buffer.byteLength(body),
      },
    }, (res) => {
      let data = '';
      res.on('data', c => data += c);
      res.on('end', () => {
        if (res.statusCode < 200 || res.statusCode >= 300) {
          let msg = 'status ' + res.statusCode;
          try { msg += ' ' + JSON.parse(data).error.message; } catch (e) {}
          return reject(new Error('Drive folder failed: ' + msg));
        }
        resolve(JSON.parse(data).id);
      });
    });
    req.on('error', reject);
    req.write(body);
    req.end();
  });
}

// Folder-safe label: letters, digits, spaces and . _ @ - only, max 70 chars
function safeLabel(v) {
  return String(v || '').replace(/[^\p{L}\p{N} ._@-]/gu, '').replace(/\s+/g, ' ').trim().slice(0, 70);
}

async function sendEmail(apiKey, to, subject, html) {
  const body = JSON.stringify({ from: 'Hi. <support@humaninterestapp.com>', to, subject, html });
  return new Promise((resolve, reject) => {
    const req = https.request({
      hostname: 'api.resend.com',
      path: '/emails',
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
        'Content-Length': Buffer.byteLength(body),
      },
    }, (res) => {
      let data = '';
      res.on('data', c => data += c);
      res.on('end', () => {
        if (res.statusCode < 200 || res.statusCode >= 300) {
          let msg = 'status ' + res.statusCode;
          try { msg += ' ' + JSON.parse(data).message; } catch (e) {}
          return reject(new Error('Resend failed: ' + msg));
        }
        resolve(data);
      });
    });
    req.on('error', reject);
    req.write(body);
    req.end();
  });
}

module.exports = async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });

  try {
    const body = await new Promise((resolve, reject) => {
      const chunks = [];
      req.on('data', c => chunks.push(c));
      req.on('end', () => { try { resolve(JSON.parse(Buffer.concat(chunks).toString('utf8'))); } catch (e) { reject(e); } });
      req.on('error', reject);
    });

    // The shared link Laura sends carries a secret key (PARTNER_SETUP_KEY)
    if (!validPartnerKey(body.key)) {
      return res.status(403).json({ error: 'Invalid or missing setup link' });
    }

    const { legalName, communityName, entityType, taxType, address,
            holderName, bankName, accountNumber, routingSwift,
            fileBase64, fileName, fileMime } = body;
    // The payout email is the only contact email we collect
    const payoutEmail = String(body.payoutEmail || '').trim().toLowerCase();
    const email = payoutEmail;

    const emailOk = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!legalName || !communityName || !entityType || !taxType || !address ||
        !holderName || !bankName || !accountNumber || !routingSwift ||
        !emailOk.test(email) || !emailOk.test(payoutEmail)) {
      return res.status(400).json({ error: 'Missing required fields' });
    }
    if (!['W-9', 'W-8BEN', 'W-8BEN-E'].includes(taxType)) {
      return res.status(400).json({ error: 'Invalid tax form type' });
    }
    if (!fileBase64 || !fileName || !fileMime) {
      return res.status(400).json({ error: 'Tax file is required' });
    }

    const allowedTypes = ['application/pdf', 'image/jpeg', 'image/png'];
    const allowedExts = ['.pdf', '.jpg', '.jpeg', '.png'];
    const ext = '.' + String(fileName).split('.').pop().toLowerCase();
    if (!allowedTypes.includes(fileMime) || !allowedExts.includes(ext)) {
      return res.status(400).json({ error: 'Invalid file type. Only PDF, JPG, PNG allowed.' });
    }
    const fileBuffer = Buffer.from(fileBase64, 'base64');
    if (fileBuffer.length > 10 * 1024 * 1024) {
      return res.status(400).json({ error: 'File too large. Max 10MB.' });
    }
    if (!fileSignatureMatches(fileBuffer, ext)) {
      return res.status(400).json({ error: 'The file content does not match its type. Please upload a real PDF, JPG or PNG.' });
    }

    const credentials = JSON.parse(process.env.GOOGLE_SERVICE_ACCOUNT_JSON);
    const token = await getGoogleToken(credentials, 'https://www.googleapis.com/auth/drive.file');
    const folderId = process.env.PARTNER_DRIVE_FOLDER_ID;
    if (!folderId) throw new Error('PARTNER_DRIVE_FOLDER_ID is not set');

    // One folder per Community Partner, inside the partners folder
    const stamp = new Date().toISOString().slice(0, 10);
    const label = (safeLabel(communityName) + ' - ' + safeLabel(legalName)).slice(0, 110);
    const partnerFolder = await createFolder(token, folderId, `${label} - ${stamp}`);

    // Tax form (server-chosen name, never the uploaded file name)
    const storedTaxName = 'tax-form-' + taxType.toLowerCase() + ext;
    await uploadToDrive(token, partnerFolder, storedTaxName, fileMime, fileBuffer);

    // Readable info (no bank or tax data)
    const info = [
      'Community: ' + communityName,
      'Payee legal name: ' + legalName,
      'Entity type: ' + entityType,
      'Tax form: ' + taxType,
      'Mailing address: ' + address,
      'Payout and statement email: ' + payoutEmail,
      'Submitted at: ' + new Date().toISOString(),
    ].join('\n') + '\n';
    await uploadToDrive(token, partnerFolder, 'partner-info.txt', 'text/plain', Buffer.from(info, 'utf8'));

    // Bank details: encrypted (AES-256-GCM), key lives only in ENCRYPTION_KEY
    const encryptedData = encrypt(JSON.stringify({
      email, payoutEmail, holderName, bankName, accountNumber, routingSwift,
      taxFile: storedTaxName,
      submittedAt: new Date().toISOString(),
    }));
    await uploadToDrive(token, partnerFolder, 'bank-details.enc', 'application/octet-stream', Buffer.from(encryptedData));

    const apiKey = process.env.RESEND_API_KEY;

    await sendEmail(apiKey, email, 'We received your payout and tax details',
      `<div style="font-family:sans-serif;max-width:600px;margin:0 auto;">
        <h2>Thank you, ${esc(legalName)}</h2>
        <p>We've securely received your payout and tax details for <strong>${esc(communityName)}</strong>.</p>
        <p>Our team will be in touch with your next steps.</p>
        <p style="color:#666;font-size:14px;">— The Hi. Team</p>
      </div>`
    );

    await new Promise(r => setTimeout(r, 600));

    await sendEmail(apiKey, 'support@humaninterestapp.com', 'Community Partner payout details received',
      `<p>Community Partner <strong>${esc(legalName)}</strong> (${esc(communityName)}, ${esc(email)}) submitted payout and tax details. Files saved securely to Drive.</p>`
    );

    return res.status(200).json({ success: true });
  } catch (err) {
    console.error('partner-setup error:', err.message);
    return res.status(500).json({ error: 'Something went wrong. Please try again.' });
  }
};
