// No external dependencies - uses only Node.js built-ins
const { createCipheriv, createHmac, timingSafeEqual, randomBytes, createSign } = require('crypto');
const { Readable } = require('stream');
const https = require('https');

// Drive folder with the Affiliate Kit (shared with "anyone with the link", never linked on the website)
const AFFILIATE_KIT_URL = 'https://drive.google.com/drive/folders/12PyaU-ZIabpx988_2woY4V-e6NWGQSAl?usp=sharing';

function encrypt(text) {
  const key = Buffer.from(process.env.ENCRYPTION_KEY, 'hex');
  const iv = randomBytes(16);
  const cipher = createCipheriv('aes-256-gcm', key, iv);
  const encrypted = Buffer.concat([cipher.update(text, 'utf8'), cipher.final()]);
  const authTag = cipher.getAuthTag();
  return Buffer.concat([iv, authTag, encrypted]).toString('base64');
}

function expectedSetupToken(email) {
  const root = Buffer.from(process.env.ENCRYPTION_KEY, 'hex');
  const sub = createHmac('sha256', root).update('setup-link-v1').digest();
  return createHmac('sha256', sub).update(String(email).trim().toLowerCase()).digest('hex');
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
  const body = JSON.stringify({ from: 'Human Interest <support@humaninterestapp.com>', to, subject, html });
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

// ── Mark the applicant in the Affiliate Applications sheet (best effort: never blocks the setup) ──
// Finds the applicant's row by email (column C), sets Status (column O) to "Setup complete" and fills
// columns P-R: when they finished, their Hi app username and their app phone. Column S ("In backend")
// is left empty on purpose: it is a checkbox that the team ticks after authorizing the affiliate.
// No bank or tax data ever goes to the sheet.
function sheetsRequest(token, method, path, jsonBody) {
  const body = jsonBody ? JSON.stringify(jsonBody) : null;
  const headers = { Authorization: 'Bearer ' + token };
  if (body) { headers['Content-Type'] = 'application/json'; headers['Content-Length'] = Buffer.byteLength(body); }
  return new Promise((resolve, reject) => {
    const req = https.request({ hostname: 'sheets.googleapis.com', path, method, headers }, (res) => {
      let data = '';
      res.on('data', c => data += c);
      res.on('end', () => {
        if (res.statusCode < 200 || res.statusCode >= 300) return reject(new Error('Sheets status ' + res.statusCode));
        try { resolve(JSON.parse(data)); } catch (e) { resolve({}); }
      });
    });
    req.on('error', reject);
    if (body) req.write(body);
    req.end();
  });
}

async function markSetupComplete(token, sheetId, email, username, phone) {
  const base = '/v4/spreadsheets/' + sheetId + '/values/';
  const all = await sheetsRequest(token, 'GET', base + encodeURIComponent('A:O'));
  const rows = all.values || [];
  let rowNum = 0;
  for (let i = rows.length - 1; i >= 1; i--) {   // newest matching row wins; row 1 is the header
    if (String((rows[i] && rows[i][2]) || '').trim().toLowerCase() === email) { rowNum = i + 1; break; }
  }
  if (!rowNum) throw new Error('No matching row in the sheet');

  // Headers for the new columns, only if P1 is still empty
  const head = await sheetsRequest(token, 'GET', base + encodeURIComponent('P1:S1'));
  if (!head.values || !head.values.length) {
    await sheetsRequest(token, 'PUT', base + encodeURIComponent('P1:S1') + '?valueInputOption=RAW',
      { values: [['Setup Completed At', 'Hi App Username', 'App Phone', 'In backend']] });
  }
  // Status: only move people who are still Pending (never overwrite a later status)
  const current = String((rows[rowNum - 1] && rows[rowNum - 1][14]) || '').trim().toLowerCase();
  if (!current || current === 'pending') {
    await sheetsRequest(token, 'PUT', base + encodeURIComponent('O' + rowNum) + '?valueInputOption=RAW', { values: [['Setup complete']] });
  }
  await sheetsRequest(token, 'PUT', base + encodeURIComponent('P' + rowNum + ':R' + rowNum) + '?valueInputOption=RAW',
    { values: [[new Date().toISOString(), String(username || '').slice(0, 120), String(phone || '').slice(0, 40)]] });
}

module.exports = async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });

  try {
    const body = await new Promise((resolve, reject) => {
      const chunks = [];
      req.on('data', c => chunks.push(c));
      req.on('end', () => { try { resolve(JSON.parse(Buffer.concat(chunks).toString('utf8'))); } catch(e) { reject(e); } });
      req.on('error', reject);
    });

    const { token: givenToken, fullName, phone, username, address, holderName,
            bankName, accountNumber, routingSwift, fileBase64, fileName, fileMime } = body;
    const email = String(body.email || '').trim().toLowerCase();

    if (!email || !bankName || !accountNumber || !routingSwift) {
      return res.status(400).json({ error: 'Missing required fields' });
    }

    // The link in the emailed invitation carries a signed token tied to this email
    const expected = expectedSetupToken(email);
    const given = String(givenToken || '');
    if (given.length !== expected.length ||
        !timingSafeEqual(Buffer.from(given), Buffer.from(expected))) {
      return res.status(403).json({ error: 'Invalid or missing setup link' });
    }
    if (!fileBase64 || !fileName || !fileMime) {
      return res.status(400).json({ error: 'Tax file is required' });
    }

    const allowedTypes = ['application/pdf', 'image/jpeg', 'image/png'];
    const allowedExts = ['.pdf', '.jpg', '.jpeg', '.png'];
    const ext = '.' + fileName.split('.').pop().toLowerCase();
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
    const token = await getGoogleToken(credentials, 'https://www.googleapis.com/auth/drive.file https://www.googleapis.com/auth/spreadsheets');
    const folderId = process.env.DRIVE_FOLDER_ID;

    // One folder per affiliate, inside the main folder
    const stamp = new Date().toISOString().slice(0, 10);
    const label = safeLabel(fullName) || safeLabel(email.split('@')[0]) || 'affiliate';
    const personFolder = await createFolder(token, folderId, `${label} - ${safeLabel(email)} - ${stamp}`);

    // Tax form (server-chosen name, never the uploaded file name)
    const storedTaxName = 'tax-form' + ext;
    await uploadToDrive(token, personFolder, storedTaxName, fileMime, fileBuffer);

    // Readable applicant info (no bank or tax data)
    const info = [
      'Full name: ' + (fullName || ''),
      'Email: ' + email,
      'Phone: ' + (phone || ''),
      'Hi app username: ' + (username || ''),
      'Billing address: ' + (address || ''),
      'Submitted at: ' + new Date().toISOString(),
    ].join('\n') + '\n';
    await uploadToDrive(token, personFolder, 'applicant-info.txt', 'text/plain', Buffer.from(info, 'utf8'));

    // Bank details: encrypted (AES-256-GCM), key lives only in ENCRYPTION_KEY
    const encryptedData = encrypt(JSON.stringify({
      email, holderName, bankName, accountNumber, routingSwift,
      taxFile: storedTaxName,
      submittedAt: new Date().toISOString(),
    }));
    await uploadToDrive(token, personFolder, 'bank-details.enc', 'application/octet-stream', Buffer.from(encryptedData));

    // Mark the applicant in the sheet (best effort: a sheet problem must never block the setup)
    try {
      if (process.env.SHEET_ID) await markSetupComplete(token, process.env.SHEET_ID, email, username, phone);
    } catch (e) {
      console.error('setup sheet update skipped:', e.message);
    }

    const apiKey = process.env.RESEND_API_KEY;

    await sendEmail(apiKey, email, 'Your setup is complete — Human Interest',
      `<div style="font-family:sans-serif;max-width:600px;margin:0 auto;">
        <h2>Setup Complete ✓</h2>
        <p>We've securely received your banking and tax information. Your account setup is now complete.</p>
        <p>Your Affiliate Kit is ready. It has our brand guidelines, the words that work, and copy you can use in your posts.</p>
        <p style="margin:20px 0;"><a href="${AFFILIATE_KIT_URL}" style="background:#F6A719;color:#000;text-decoration:none;font-weight:bold;padding:12px 24px;border-radius:999px;display:inline-block;">Open your Affiliate Kit</a></p>
        <p>Our team will reach out within 2–3 business days with next steps.</p>
        <p style="color:#666;font-size:14px;">— The Human Interest Team</p>
      </div>`
    );

    await sendEmail(apiKey, 'support@humaninterestapp.com', `Setup completed: ${email}`,
      `<p>Affiliate <strong>${email}</strong> completed account setup. Files saved securely to Drive.</p>`
    );

    return res.status(200).json({ success: true });
  } catch (err) {
    console.error('setup error:', err.message);
    return res.status(500).json({ error: 'Something went wrong. Please try again.' });
  }
};
