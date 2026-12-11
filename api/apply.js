const { google } = require('googleapis');
const { Resend } = require('resend');

const resend = new Resend(process.env.RESEND_API_KEY);

function getAuthClient() {
  const credentials = JSON.parse(process.env.GOOGLE_SERVICE_ACCOUNT_JSON);
  return new google.auth.GoogleAuth({
    credentials,
    scopes: ['https://www.googleapis.com/auth/spreadsheets'],
  });
}

module.exports = async function handler(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  try {
    const { fullName, email, phone, country, platform, basedInNyc } = req.body;

    if (!fullName || !email) {
      return res.status(400).json({ error: 'Missing required fields' });
    }

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return res.status(400).json({ error: 'Invalid email address' });
    }

    const auth = getAuthClient();
    const sheets = google.sheets({ version: 'v4', auth });
    const sheetId = process.env.SHEET_ID;

    // Ensure header row exists
    const existing = await sheets.spreadsheets.values.get({
      spreadsheetId: sheetId,
      range: 'A1:H1',
    });

    if (!existing.data.values || existing.data.values.length === 0) {
      await sheets.spreadsheets.values.update({
        spreadsheetId: sheetId,
        range: 'A1:H1',
        valueInputOption: 'USER_ENTERED',
        requestBody: {
          values: [['Submitted At', 'Full Name', 'Email', 'Phone', 'City', 'Based in NYC', 'Platforms', 'Status']],
        },
      });
    }

    // Append application row
    await sheets.spreadsheets.values.append({
      spreadsheetId: sheetId,
      range: 'A:H',
      valueInputOption: 'USER_ENTERED',
      requestBody: {
        values: [[
          new Date().toISOString(),
          fullName,
          email,
          phone || '',
          country || '',
          basedInNyc || '',
          platform || '',
          'Pending',
        ]],
      },
    });

    // Confirmation email to applicant
    const r1 = await resend.emails.send({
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
            <p style="margin:0;font-size:14px;color:#aaa;">Questions? Reach us at</p>
            <p style="margin:4px 0 0;font-size:14px;"><a href="mailto:support@humaninterestapp.com" style="color:#F6A719;">support@humaninterestapp.com</a></p>
          </div>
          <p style="font-size:14px;color:#666;margin-top:32px;">— The Hi. Team</p>
        </div>
      `,
    });

    // Internal notification
    const r2 = await resend.emails.send({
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
            <tr style="background:#f5f5f5;"><td style="padding:8px;font-weight:bold;">City</td><td style="padding:8px;">${country || '—'}</td></tr>
            <tr><td style="padding:8px;font-weight:bold;">Based in NYC</td><td style="padding:8px;">${basedInNyc || '—'}</td></tr>
            <tr style="background:#f5f5f5;"><td style="padding:8px;font-weight:bold;">Platforms</td><td style="padding:8px;">${platform || '—'}</td></tr>
          </table>
          <p style="color:#888;font-size:12px;">Submitted ${new Date().toUTCString()}</p>
        </div>
      `,
    });

    if (r1 && r1.error) console.error('resend applicant email error:', r1.error.message);
    if (r2 && r2.error) console.error('resend notify email error:', r2.error.message);

    return res.status(200).json({ success: true });

  } catch (err) {
    console.error('apply error:', err && err.message);
    return res.status(500).json({ error: 'An error occurred. Please try again.' });
  }
};
