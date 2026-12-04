// /api/apply.js
// Receives Step 1 affiliate application data
// - Saves applicant info to Google Sheet in Drive
// - Sends confirmation email to applicant via Resend
// - Sends notification to support@humaninterestapp.com
//
// SECURITY: No bank/tax data ever touches this endpoint.
// No submitted data is logged, committed to repo, or included in error messages.

import { google } from 'googleapis';
import { Resend } from 'resend';

const resend = new Resend(process.env.RESEND_API_KEY);

function getAuthClient() {
  const credentials = JSON.parse(process.env.GOOGLE_SERVICE_ACCOUNT_JSON);
  return new google.auth.GoogleAuth({
    credentials,
    scopes: [
      'https://www.googleapis.com/auth/spreadsheets',
      'https://www.googleapis.com/auth/drive.file',
    ],
  });
}

async function getOrCreateSheet(auth) {
  const drive = google.drive({ version: 'v3', auth });
  const sheets = google.sheets({ version: 'v4', auth });
  const folderId = process.env.DRIVE_FOLDER_ID;

  // Look for existing sheet named "Affiliate Applications"
  const list = await drive.files.list({
    q: `name='Affiliate Applications' and '${folderId}' in parents and mimeType='application/vnd.google-apps.spreadsheet' and trashed=false`,
    fields: 'files(id)',
  });

  if (list.data.files.length > 0) {
    return list.data.files[0].id;
  }

  // Create the sheet if it doesn't exist
  const created = await sheets.spreadsheets.create({
    requestBody: {
      properties: { title: 'Affiliate Applications' },
      sheets: [{
        properties: { title: 'Applications' },
        data: [{
          startRow: 0,
          startColumn: 0,
          rowData: [{
            values: [
              'Submitted At', 'Full Name', 'Email', 'Phone', 'Country',
              'Platform / Website', 'Audience Size', 'Niche / Content Type',
              'Why Partner', 'Status'
            ].map(v => ({ userEnteredValue: { stringValue: v } }))
          }]
        }]
      }]
    }
  });

  const sheetId = created.data.spreadsheetId;

  // Move to the Drive folder
  await drive.files.update({
    fileId: sheetId,
    addParents: folderId,
    removeParents: 'root',
    fields: 'id, parents',
  });

  return sheetId;
}

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  try {
    const {
      fullName,
      email,
      phone,
      country,
      platform,
      audienceSize,
      niche,
      whyPartner,
    } = req.body;

    // Basic validation
    if (!fullName || !email || !platform) {
      return res.status(400).json({ error: 'Missing required fields' });
    }

    // Email format check
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return res.status(400).json({ error: 'Invalid email address' });
    }

    const auth = getAuthClient();
    const sheets = google.sheets({ version: 'v4', auth });
    const sheetId = await getOrCreateSheet(auth);

    // Append row to sheet
    await sheets.spreadsheets.values.append({
      spreadsheetId: sheetId,
      range: 'Applications!A:J',
      valueInputOption: 'USER_ENTERED',
      requestBody: {
        values: [[
          new Date().toISOString(),
          fullName,
          email,
          phone || '',
          country || '',
          platform,
          audienceSize || '',
          niche || '',
          whyPartner || '',
          'Pending',
        ]],
      },
    });

    // Send confirmation email to applicant
    await resend.emails.send({
      from: 'Hi. <support@humaninterestapp.com>',
      to: email,
      subject: 'We received your affiliate application — Hi.',
      html: `
        <div style="font-family:sans-serif;max-width:560px;margin:0 auto;background:#000;color:#fff;padding:40px 32px;border-radius:12px;">
          <h1 style="font-size:32px;margin:0 0 8px;color:#F6A719;">Hi.</h1>
          <p style="color:#aaa;margin:0 0 32px;font-size:14px;">Human Interest Group, Inc.</p>
          <p style="font-size:16px;line-height:1.6;">Hi ${fullName},</p>
          <p style="font-size:16px;line-height:1.6;">
            Thank you for applying to the <strong style="color:#F6A719;">Hi. Affiliate Program</strong>.
            We've received your application and our team will review it within 3–5 business days.
          </p>
          <p style="font-size:16px;line-height:1.6;">
            Once approved, you'll receive a second email with your unique affiliate link,
            commission details, and access to your creator resources.
          </p>
          <div style="margin:32px 0;padding:20px;background:#111;border-radius:8px;border-left:3px solid #F6A719;">
            <p style="margin:0;font-size:14px;color:#aaa;">Questions? Reply to this email or reach us at</p>
            <p style="margin:4px 0 0;font-size:14px;"><a href="mailto:support@humaninterestapp.com" style="color:#F6A719;">support@humaninterestapp.com</a></p>
          </div>
          <p style="font-size:14px;color:#666;margin-top:32px;">— The Hi. Team</p>
        </div>
      `,
    });

    // Send internal notification
    await resend.emails.send({
      from: 'Hi. Affiliates <support@humaninterestapp.com>',
      to: process.env.NOTIFY_EMAIL,
      subject: `New affiliate application — ${fullName}`,
      html: `
        <div style="font-family:sans-serif;max-width:560px;">
          <h2>New Affiliate Application</h2>
          <table style="width:100%;border-collapse:collapse;">
            <tr><td style="padding:8px;font-weight:bold;width:160px;">Name</td><td style="padding:8px;">${fullName}</td></tr>
            <tr style="background:#f5f5f5;"><td style="padding:8px;font-weight:bold;">Email</td><td style="padding:8px;">${email}</td></tr>
            <tr><td style="padding:8px;font-weight:bold;">Phone</td><td style="padding:8px;">${phone || '—'}</td></tr>
            <tr style="background:#f5f5f5;"><td style="padding:8px;font-weight:bold;">Country</td><td style="padding:8px;">${country || '—'}</td></tr>
            <tr><td style="padding:8px;font-weight:bold;">Platform</td><td style="padding:8px;">${platform}</td></tr>
            <tr style="background:#f5f5f5;"><td style="padding:8px;font-weight:bold;">Audience Size</td><td style="padding:8px;">${audienceSize || '—'}</td></tr>
            <tr><td style="padding:8px;font-weight:bold;">Niche</td><td style="padding:8px;">${niche || '—'}</td></tr>
            <tr style="background:#f5f5f5;"><td style="padding:8px;font-weight:bold;">Why Partner</td><td style="padding:8px;">${whyPartner || '—'}</td></tr>
          </table>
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
