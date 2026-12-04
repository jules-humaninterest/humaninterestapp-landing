const { google } = require('googleapis');
const { Resend } = require('resend');
const { createCipheriv, randomBytes } = require('crypto');
const formidable = require('formidable');
const { createReadStream } = require('fs');
const { Readable } = require('stream');

const resend = new Resend(process.env.RESEND_API_KEY);

const ALLOWED_MIME_TYPES = ['application/pdf', 'image/jpeg', 'image/png'];
const MAX_FILE_SIZE = 10 * 1024 * 1024; // 10MB

module.exports.config = {
  api: { bodyParser: false },
};

function getAuthClient() {
  const credentials = JSON.parse(process.env.GOOGLE_SERVICE_ACCOUNT_JSON);
  return new google.auth.GoogleAuth({
    credentials,
    scopes: ['https://www.googleapis.com/auth/drive.file'],
  });
}

function encryptData(plaintext) {
  const key = Buffer.from(process.env.ENCRYPTION_KEY, 'hex');
  const iv = randomBytes(16);
  const cipher = createCipheriv('aes-256-gcm', key, iv);
  const encrypted = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
  const authTag = cipher.getAuthTag();
  return `${iv.toString('hex')}:${authTag.toString('hex')}:${encrypted.toString('hex')}`;
}

module.exports = async function handler(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  try {
    const form = formidable({ maxFileSize: MAX_FILE_SIZE, keepExtensions: false });
    const [fields, files] = await form.parse(req);

    const email        = Array.isArray(fields.email)         ? fields.email[0]         : fields.email;
    const fullName     = Array.isArray(fields.fullName)      ? fields.fullName[0]      : fields.fullName;
    const bankName     = Array.isArray(fields.bankName)      ? fields.bankName[0]      : fields.bankName;
    const accountNumber= Array.isArray(fields.accountNumber) ? fields.accountNumber[0] : fields.accountNumber;
    const routingSwift = Array.isArray(fields.routingSwift)  ? fields.routingSwift[0]  : fields.routingSwift;
    const taxFile      = Array.isArray(files.taxFile)        ? files.taxFile[0]        : files.taxFile;

    if (!email || !fullName || !bankName || !accountNumber || !taxFile) {
      return res.status(400).json({ error: 'Missing required fields' });
    }

    if (!ALLOWED_MIME_TYPES.includes(taxFile.mimetype)) {
      return res.status(400).json({ error: 'Tax document must be PDF, JPG, or PNG' });
    }

    if (taxFile.size > MAX_FILE_SIZE) {
      return res.status(400).json({ error: 'File must be under 10MB' });
    }

    const auth = getAuthClient();
    const drive = google.drive({ version: 'v3', auth });
    const folderId = process.env.DRIVE_FOLDER_ID;

    // Upload tax file with server-generated name
    const ext = taxFile.mimetype === 'application/pdf' ? 'pdf'
      : taxFile.mimetype === 'image/jpeg' ? 'jpg' : 'png';
    const safeFileName = `tax_${randomBytes(16).toString('hex')}.${ext}`;

    await drive.files.create({
      requestBody: {
        name: safeFileName,
        parents: [folderId],
        description: `Tax document for: ${email} — ${new Date().toISOString()}`,
      },
      media: {
        mimeType: taxFile.mimetype,
        body: createReadStream(taxFile.filepath),
      },
      fields: 'id',
    });

    // Encrypt and save bank data to Drive — NEVER email or Sheets
    const bankPayload = JSON.stringify({
      bankName,
      accountNumber,
      routingSwift: routingSwift || '',
      email,
      submittedAt: new Date().toISOString(),
    });

    const encrypted = encryptData(bankPayload);
    const bankFileName = `bank_${randomBytes(16).toString('hex')}.enc`;
    const bankStream = Readable.from([encrypted]);

    await drive.files.create({
      requestBody: {
        name: bankFileName,
        parents: [folderId],
        mimeType: 'text/plain',
        description: `Encrypted bank info for: ${email}`,
      },
      media: {
        mimeType: 'text/plain',
        body: bankStream,
      },
      fields: 'id',
    });

    // Confirmation email — NO bank data
    await resend.emails.send({
      from: 'Hi. <support@humaninterestapp.com>',
      to: email,
      subject: 'Setup complete — welcome to Hi. Affiliates!',
      html: `
        <div style="font-family:sans-serif;max-width:560px;margin:0 auto;background:#000;color:#fff;padding:40px 32px;border-radius:12px;">
          <h1 style="font-size:32px;margin:0 0 8px;color:#F6A719;">Hi.</h1>
          <p style="color:#aaa;margin:0 0 32px;font-size:14px;">Human Interest Group, Inc.</p>
          <p style="font-size:16px;line-height:1.6;">Hi ${fullName},</p>
          <p style="font-size:16px;line-height:1.6;">Your setup is complete! We've received your banking information and tax document securely.</p>
          <p style="font-size:16px;line-height:1.6;">Our team will process your information within 2–3 business days. Once verified, your affiliate account will be fully activated.</p>
          <p style="font-size:14px;color:#666;margin-top:32px;">— The Hi. Team</p>
        </div>
      `,
    });

    // Internal notification — NO bank data
    await resend.emails.send({
      from: 'Hi. Affiliates <support@humaninterestapp.com>',
      to: process.env.NOTIFY_EMAIL,
      subject: `Affiliate setup complete — ${fullName}`,
      html: `
        <div style="font-family:sans-serif;max-width:560px;">
          <h2>Affiliate Setup Complete</h2>
          <p><strong>${fullName}</strong> (${email}) submitted banking and tax information.</p>
          <p>Files stored securely in Drive. Bank data encrypted at rest.</p>
          <p style="color:#888;font-size:12px;">Submitted ${new Date().toUTCString()}</p>
        </div>
      `,
    });

    return res.status(200).json({ success: true });

  } catch (_err) {
    return res.status(500).json({ error: 'An error occurred. Please try again.' });
  }
};
