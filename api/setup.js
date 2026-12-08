const { google } = require('googleapis');
const { Resend } = require('resend');
const { createCipheriv, randomBytes } = require('crypto');
const { Readable } = require('stream');

const resend = new Resend(process.env.RESEND_API_KEY);

function getAuthClient() {
  const credentials = JSON.parse(process.env.GOOGLE_SERVICE_ACCOUNT_JSON);
  return new google.auth.GoogleAuth({
    credentials,
    scopes: ['https://www.googleapis.com/auth/drive.file'],
  });
}

function encrypt(text) {
  const key = Buffer.from(process.env.ENCRYPTION_KEY, 'hex');
  const iv = randomBytes(16);
  const cipher = createCipheriv('aes-256-gcm', key, iv);
  const encrypted = Buffer.concat([cipher.update(text, 'utf8'), cipher.final()]);
  const authTag = cipher.getAuthTag();
  return Buffer.concat([iv, authTag, encrypted]).toString('base64');
}

function parseMultipart(req) {
  return new Promise((resolve, reject) => {
    const contentType = req.headers['content-type'] || '';
    const boundaryMatch = contentType.match(/boundary=([^\s;]+)/);
    if (!boundaryMatch) return reject(new Error('No boundary in content-type'));
    const boundary = boundaryMatch[1];

    const chunks = [];
    req.on('data', chunk => chunks.push(chunk));
    req.on('end', () => {
      try {
        const body = Buffer.concat(chunks);
        const fields = {};
        const files = {};
        const start = Buffer.from('--' + boundary);
        const delimiter = Buffer.from('\r\n--' + boundary);

        let searchBuf = body;
        let idx = searchBuf.indexOf(start);
        if (idx === -1) return resolve({ fields, files });
        searchBuf = searchBuf.slice(idx + start.length);

        const parts = [];
        while (true) {
          if (searchBuf.slice(0, 2).toString() === '--') break;
          if (searchBuf.slice(0, 2).toString() === '\r\n') searchBuf = searchBuf.slice(2);
          const nextIdx = searchBuf.indexOf(delimiter);
          if (nextIdx === -1) break;
          parts.push(searchBuf.slice(0, nextIdx));
          searchBuf = searchBuf.slice(nextIdx + delimiter.length);
        }

        for (const part of parts) {
          const headerEnd = part.indexOf('\r\n\r\n');
          if (headerEnd === -1) continue;
          const headerSection = part.slice(0, headerEnd).toString('utf8');
          const partBody = part.slice(headerEnd + 4);
          const dispMatch = headerSection.match(/Content-Disposition:[^\r\n]*name="([^"]+)"/i);
          if (!dispMatch) continue;
          const name = dispMatch[1];
          const filenameMatch = headerSection.match(/filename="([^"]+)"/i);
          if (filenameMatch) {
            const ctMatch = headerSection.match(/Content-Type:\s*([^\r\n]+)/i);
            files[name] = {
              buffer: partBody,
              originalName: filenameMatch[1],
              mimeType: ctMatch ? ctMatch[1].trim() : 'application/octet-stream',
            };
          } else {
            fields[name] = partBody.toString('utf8');
          }
        }
        resolve({ fields, files });
      } catch (err) { reject(err); }
    });
    req.on('error', reject);
  });
}

module.exports = async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });

  try {
    const { fields, files } = await parseMultipart(req);
    const { email, bankName, accountNumber, routingSwift } = fields;
    const taxFile = files['taxFile'];

    if (!email || !bankName || !accountNumber || !routingSwift) {
      return res.status(400).json({ error: 'Missing required fields' });
    }
    if (!taxFile) {
      return res.status(400).json({ error: 'Tax file is required' });
    }

    const allowedTypes = ['application/pdf', 'image/jpeg', 'image/png'];
    const allowedExts = ['.pdf', '.jpg', '.jpeg', '.png'];
    const ext = '.' + taxFile.originalName.split('.').pop().toLowerCase();
    if (!allowedTypes.includes(taxFile.mimeType) || !allowedExts.includes(ext)) {
      return res.status(400).json({ error: 'Invalid file type. Only PDF, JPG, PNG allowed.' });
    }
    if (taxFile.buffer.length > 10 * 1024 * 1024) {
      return res.status(400).json({ error: 'File too large. Max 10MB.' });
    }

    const bankData = JSON.stringify({ bankName, accountNumber, routingSwift });
    const encryptedData = encrypt(bankData);

    const auth = getAuthClient();
    const drive = google.drive({ version: 'v3', auth });
    const folderId = process.env.DRIVE_FOLDER_ID;

    const randomName = randomBytes(16).toString('hex') + ext;
    await drive.files.create({
      requestBody: { name: randomName, parents: folderId ? [folderId] : [] },
      media: { mimeType: taxFile.mimeType, body: Readable.from(taxFile.buffer) },
    });

    const encFileName = randomBytes(16).toString('hex') + '.enc';
    await drive.files.create({
      requestBody: { name: encFileName, parents: folderId ? [folderId] : [] },
      media: { mimeType: 'application/octet-stream', body: Readable.from(Buffer.from(encryptedData, 'utf8')) },
    });

    await resend.emails.send({
      from: 'Human Interest <support@humaninterestapp.com>',
      to: email,
      subject: 'Your setup is complete — Human Interest',
      html: `<div style="font-family:sans-serif;max-width:600px;margin:0 auto;">
        <h2 style="color:#1a1a1a;">Setup Complete ✓</h2>
        <p>Hi there,</p>
        <p>We've securely received your banking and tax information. Your account setup is now complete.</p>
        <p>Our team will review your information and reach out within 2–3 business days with next steps.</p>
        <p style="margin-top:32px;color:#666;font-size:14px;">Questions? Email us at <a href="mailto:support@humaninterestapp.com">support@humaninterestapp.com</a>.</p>
        <p style="color:#666;font-size:14px;">— The Human Interest Team</p>
      </div>`,
    });

    await resend.emails.send({
      from: 'Human Interest App <support@humaninterestapp.com>',
      to: 'support@humaninterestapp.com',
      subject: `Setup completed: ${email}`,
      html: `<p>Affiliate <strong>${email}</strong> completed account setup. Files saved securely to Drive.</p>`,
    });

    return res.status(200).json({ success: true });
  } catch (err) {
    console.error('setup error:', err.message);
    return res.status(500).json({ error: 'Something went wrong. Please try again.' });
  }
};
