// /api/setup.js
// Receives Step 3 bank + tax file upload
// - Uploads tax file to Google Drive (renamed, never using user's filename)
// - Saves bank info encrypted to Drive (NOT to email, NOT to Sheets)
// - Sends confirmation email to applicant (NO bank data in email)
//
// SECURITY:
// - Bank details encrypted with AES-256-GCM before saving
// - Encryption key lives only in ENCRYPTION_KEY env var
// - Tax file renamed server-side, original filename never used as storage path
// - PDF/JPG/PNG only, max 10MB
// - No bank/tax data ever sent by email or stored in Sheets

import { google } from 'googleapis';
import { Resend } from 'resend';
import { createCipheriv, randomBytes } from 'crypto';
import formidable from 'formidable';
import { createReadStream, readFileSync } from 'fs';
import path from 'path';

export const config = {
  api: { bodyParser: false }, // Required for file uploads
};

const resend = new Resend(process.env.RESEND_API_KEY);

const ALLOWED_MIME_TYPES = ['application/pdf', 'image/jpeg', 'image/png'];
const MAX_FILE_SIZE = 10 * 1024 * 1024; // 10MB

function getAuthClient() {
  const credentials = JSON.parse(process.env.GOOGLE_SERVICE_ACCOUNT_JSON);
  return new google.auth.GoogleAuth({
    credentials,
    scopes: ['https://www.googleapis.com/auth/drive.file'],
  });
}

function encryptData(plaintext) {
  const key = Buffer.from(process.env.ENCRYPTION_KEY, 'hex'); // 32-byte hex key
  const iv = randomBytes(16);
  const cipher = createCipheriv('aes-256-gcm', key, iv);
  const encrypted = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
  const authTag = cipher.getAuthTag();
  // Store iv + authTag + encrypted as hex, colon-separated
  return `${iv.toString('hex')}:${authTag.toString('hex')}:${encrypted.toString('hex')}`;
}

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  try {
    // Parse multipart form
    const form = formidable({
      maxFileSize: MAX_FILE_SIZE,
      keepExtensions: false,
    });

    const [fields, files] = await form.parse(req);

    const email = Array.isArray(fields.email) ? fields.email[0] : fields.email;
    const fullName = Array.isArray(fields.fullName) ? fields.fullName[0] : fields.fullName;
    const bankName = Array.isArray(fields.bankName) ? fields.bankName[0] : fields.bankName;
    const accountNumber = Array.isArray(fields.accountNumber) ? fields.accountNumber[0] : fields.accountNumber;
    const routingSwift = Array.isArray(fields.routingSwift) ? fields.routingSwift[0] : fields.routingSwift;
    const taxFile = Array.isArray(files.taxFile) ? files.taxFile[0] : files.taxFile;

    // Validate required fields
    if (!email || !fullName || !bankName || !accountNumber || !taxFile) {
      return res.status(400).json({ error: 'Missing required fields' });
    }

    // Validate file type
    if (!ALLOWED_MIME_TYPES.includes(taxFile.mimetype)) {
      return res.status(400).json({ error: 'Tax document must be PDF, JPG, or PNG' });
    }

    // Validate file size
    if (taxFile.size > MAX_FILE_SIZE) {
      return res.status(400).json({ error: 'File must be under 10MB' });
    }

    const auth = getAuthClient();
    const drive = google.drive({ version: 'v3', auth });
    const folderId = process.env.DRIVE_FOLDER_ID;

    // Upload tax file with server-generated name (never use original filename)
    const ext = taxFile.mimetype === 'application/pdf' ? 'pdf'
      : taxFile.mimetype === 'image/jpeg' ? 'jpg' : 'png';
    const safeFileName = `tax_${randomBytes(16).toString('hex')}.${ext}`;

    await drive.files.create({
      requestBody: {
        name: safeFileName,
        parents: [folderId],
        description: `Tax document for affiliate: ${email} — submitted ${new Date().toISOString()}`,
      },
      media: {
        mimeType: taxFile.mimetype,
        body: createReadStream(taxFile.filepath),
      },
      fields: 'id',
    });

    // Encrypt bank data and save as a small text file in Drive
    // NEVER send bank data by email or store in Sheets
    const bankPayload = JSON.stringify({
      bankName,
      accountNumber,
      routingSwift: routingSwift || '',
      email,
      submittedAt: new Date().toISOString(),
    });

    const encrypted = encryptData(bankPayload);
    const bankFileName = `bank_${randomBytes(16).toString('hex')}.enc`;

    const { Readable } = await import('stream');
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

    // Send confirmation to applicant — NO bank data included
    await resend.emails.send({
      from: 'Hi. <support@humaninterestapp.com>',
      to: email,
      subject: 'Setup complete — welcome to Hi. Affiliates!',
      html: `
        <div style="font-family:sans-serif;max-width:560px;margin:0 auto;background:#000;color:#fff;padding:40px 32px;border-radius:12px;">
          <h1 style="font-size:32px;margin:0 0 8px;color:#F6A719;">Hi.</h1>
          <p style="color:#aaa;margin:0 0 32px;font-size:14px;">Human Interest Group, Inc.</p>
          <p style="font-size:16px;line-height:1.6;">Hi ${fullName},</p>
          <p style="font-size:16px;line-height:1.6;">
            Your setup is complete! We've received your banking information and tax document securely.
          </p>
          <p style="font-size:16px;line-height:1.6;">
            Our team will process your information within 2–3 business days.
            Once everything is verified, your affiliate account will be fully activated
            and you'll be ready to start earning.
          </p>
          <div style="margin:32px 0;padding:20px;background:#111;border-radius:8px;border-left:3px solid #E50479;">
            <p style="margin:0;font-size:15px;font-weight:bold;color:#E50479;">What's next?</p>
            <p style="margin:8px 0 0;font-size:14px;color:#ccc;">
              You'll receive your unique affiliate link and access to your creator resources
              via email once your account is activated.
            </p>
          </div>
          <p style="font-size:14px;color:#666;margin-top:32px;">— The Hi. Team</p>
        </div>
      `,
    });

    // Internal notification — NO bank data included
    await resend.emails.send({
      from: 'Hi. Affiliates <support@humaninterestapp.com>',
      to: process.env.NOTIFY_EMAIL,
      subject: `Affiliate setup complete — ${fullName}`,
      html: `
        <div style="font-family:sans-serif;max-width:560px;">
          <h2>Affiliate Setup Complete</h2>
          <p><strong>${fullName}</strong> (${email}) has submitted their banking and tax information.</p>
          <p>Files are stored securely in the Drive folder. Bank data is encrypted at rest.</p>
          <p style="color:#888;font-size:12px;">Submitted ${new Date().toUTCString()}</p>
        </div>
      `,
    });

    return res.status(200).json({ success: true });

  } catch (_err) {
    // Never expose internal error details
    return res.status(500).json({ error: 'An error occurred. Please try again.' });
  }
}
