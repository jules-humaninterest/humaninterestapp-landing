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

module.exports = async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });

  try {
    // Read JSON body
    const chunks = [];
    for await (const chunk of req) chunks.push(chunk);
    const body = JSON.parse(Buffer.concat(chunks).toString('utf8'));

    const { email, bankName, accountNumber, routingSwift, fileBase64, fileName, fileMime } = body;

    if (!email || !bankName || !accountNumber || !routingSwift) {
      return res.status(400).json({ error: 'Missing required fields' });
    }
    if (!fileBase64 || !fileName || !fileMime) {
      return res.status(400).json({ error: 'Tax file is required' });
    }

    // Validate file type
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

    // Encrypt bank data
    const encryptedData = encrypt(JSON.stringify({ bankName, accountNumber, routingSwift }));

    // Upload to Google Drive
    const auth = getAuthClient();
    const drive = google.drive({ version: 'v3', auth });
    const folderId = process.env.DRIVE_FOLDER_ID;
    const parents = folderId ? [folderId] : [];

    // Upload tax file with random name
    await drive.files.create({
      requestBody: { name: randomBytes(16).toString('hex') + ext, parents },
      media: { mimeType: fileMime, body: Readable.from(fileBuffer) },
    });

    // Upload encrypted bank data
    await drive.files.create({
      requestBody: { name: randomBytes(16).toString('hex') + '.enc', parents },
      media: { mimeType: 'application/octet-stream', body: Readable.from(Buffer.from(encryptedData)) },
    });

    // Send emails
    await resend.emails.send({
      from: 'Human Interest <support@humaninterestapp.com>',
      to: email,
      subject: 'Your setup is complete — Human Interest',
      html: `<div style="font-family:sans-serif;max-width:600px;margin:0 auto;">
        <h2>Setup Complete ✓</h2>
        <p>We've securely received your banking and tax information. Your account setup is now complete.</p>
        <p>Our team will reach out within 2–3 business days with next steps.</p>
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
