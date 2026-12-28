const { google } = require('googleapis');
const { Resend } = require('resend');

const { createHmac } = require('crypto');

const resend = new Resend(process.env.RESEND_API_KEY);

function esc(v) {
  return String(v == null ? '' : v)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

// Signed token that ties a setup link to one email address (verified in setup.js)
function setupToken(email) {
  const root = Buffer.from(process.env.ENCRYPTION_KEY, 'hex');
  const sub = createHmac('sha256', root).update('setup-link-v1').digest();
  return createHmac('sha256', sub).update(String(email).trim().toLowerCase()).digest('hex');
}

// Schedules the "set up your account" email for 24 hours later (Resend scheduled_at)
async function scheduleSetupEmail(email, fullName) {
  const link = 'https://www.humaninterestapp.com/affiliates?setup=1&e=' +
    encodeURIComponent(email.trim().toLowerCase()) + '&t=' + setupToken(email);
  const html = `
    <div style="display:none;max-height:0;overflow:hidden;opacity:0;">Set up your payout and tax details to finish your affiliate account.</div>
    <div style="font-family:sans-serif;max-width:560px;margin:0 auto;background:#000;color:#fff;padding:40px 32px;border-radius:12px;">
      <h1 style="font-size:32px;margin:0 0 8px;color:#F6A719;">Hi.</h1>
      <p style="color:#aaa;margin:0 0 32px;font-size:14px;">Human Interest Group, Inc.</p>
      <p style="font-size:16px;line-height:1.6;">Hi ${esc(fullName)},</p>
      <p style="font-size:16px;line-height:1.6;">
        Thanks again for applying to the <strong style="color:#F6A719;">Hi. Affiliate Program</strong>.
        The next step is to set up your affiliate account: create your Hi profile, then add your
        payment and tax information so we can pay your commissions.
      </p>
      <p style="margin:32px 0;">
        <a href="${link}" style="background:#F6A719;color:#000;text-decoration:none;font-weight:bold;padding:14px 28px;border-radius:999px;display:inline-block;">Set up my account</a>
      </p>
      <p style="font-size:13px;color:#888;line-height:1.6;">This link is personal to you. Please don't share it.</p>
      <p style="font-size:14px;color:#666;margin-top:32px;">— The Hi. Team</p>
    </div>`;
  const r = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { 'Authorization': 'Bearer ' + process.env.RESEND_API_KEY, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      from: 'Hi. <support@humaninterestapp.com>',
      to: email,
      subject: 'Next step: set up your Hi. affiliate account',
      html,
      scheduled_at: new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString(),
    }),
  });
  if (!r.ok) {
    let m = 'status ' + r.status;
    try { m += ' ' + (await r.json()).message; } catch (e) {}
    console.error('resend scheduled email error:', m);
  }
}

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
    const { fullName, email, phone, country, basedInNyc } = req.body;

    // Each social profile on its own, cleaned and length-limited
    const SOCIAL_KEYS = [
      ['instagram', 'Instagram'], ['tiktok', 'TikTok'], ['youtube', 'YouTube'],
      ['substack', 'Substack / Newsletter'], ['podcast', 'Podcast'],
      ['website', 'Website / Blog'], ['linkedin', 'LinkedIn'], ['other', 'Other'],
    ];
    const rawSocials = (req.body && typeof req.body.socials === 'object' && req.body.socials) || {};
    const socials = {};
    SOCIAL_KEYS.forEach(function (k) { socials[k[0]] = String(rawSocials[k[0]] || '').trim().slice(0, 300); });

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
      range: 'A1:O1',
    });

    if (!existing.data.values || existing.data.values.length === 0) {
      await sheets.spreadsheets.values.update({
        spreadsheetId: sheetId,
        range: 'A1:O1',
        valueInputOption: 'USER_ENTERED',
        requestBody: {
          values: [['Submitted At', 'Full Name', 'Email', 'Phone', 'City', 'Based in NYC', 'Instagram', 'TikTok', 'YouTube', 'Substack / Newsletter', 'Podcast', 'Website / Blog', 'LinkedIn', 'Other', 'Status']],
        },
      });
    }

    // Write the application into the next free row of columns A:O.
    // (values.append guesses where the "table" ends and can land in the wrong
    // columns when the sheet has blank rows, so we pick the row ourselves.)
    const colA = await sheets.spreadsheets.values.get({
      spreadsheetId: sheetId,
      range: 'A:A',
    });
    const nextRow = Math.max((colA.data.values || []).length, 1) + 1;
    await sheets.spreadsheets.values.update({
      spreadsheetId: sheetId,
      range: 'A' + nextRow + ':O' + nextRow,
      valueInputOption: 'RAW',
      requestBody: {
        values: [[
          new Date().toISOString(),
          fullName,
          email,
          phone || '',
          country || '',
          basedInNyc || '',
          socials.instagram, socials.tiktok, socials.youtube, socials.substack,
          socials.podcast, socials.website, socials.linkedin, socials.other,
          'Pending',
        ]],
      },
    });

    // Confirmation email to applicant
    const r1 = await resend.emails.send({
      from: 'Hi. <support@humaninterestapp.com>',
      to: email,
      subject: 'We received your affiliate application',
      html: `
        <div style="display:none;max-height:0;overflow:hidden;opacity:0;">Thank you for applying. Here is what happens next.</div>
        <div style="font-family:sans-serif;max-width:560px;margin:0 auto;background:#000;color:#fff;padding:40px 32px;border-radius:12px;">
          <h1 style="font-size:32px;margin:0 0 8px;color:#F6A719;">Hi.</h1>
          <p style="color:#aaa;margin:0 0 32px;font-size:14px;">Human Interest Group, Inc.</p>
          <p style="font-size:16px;line-height:1.6;">Hi ${esc(fullName)},</p>
          <p style="font-size:16px;line-height:1.6;">
            Thank you for applying to the <strong style="color:#F6A719;">Hi. Affiliate Program</strong>.
            We've received your application and our team will review it.
          </p>
          <p style="font-size:16px;line-height:1.6;">
            Within 24 hours you'll receive an email with the next step to set up your affiliate account.
          </p>
          <div style="margin:32px 0;padding:20px;background:#111;border-radius:8px;border-left:3px solid #F6A719;">
            <p style="margin:0;font-size:14px;color:#aaa;">Questions? Reach us at</p>
            <p style="margin:4px 0 0;font-size:14px;"><a href="mailto:support@humaninterestapp.com" style="color:#F6A719;">support@humaninterestapp.com</a></p>
          </div>
          <p style="font-size:14px;color:#666;margin-top:32px;">— The Hi. Team</p>
        </div>
      `,
    });

    await new Promise(function (r) { setTimeout(r, 600); });

    // Internal notification
    const r2 = await resend.emails.send({
      from: 'Hi. Affiliates <support@humaninterestapp.com>',
      to: process.env.NOTIFY_EMAIL,
      subject: `New affiliate application — ${fullName}`,
      html: `
        <div style="font-family:sans-serif;max-width:560px;">
          <h2>New Affiliate Application</h2>
          <table style="width:100%;border-collapse:collapse;">
            <tr><td style="padding:8px;font-weight:bold;width:160px;">Name</td><td style="padding:8px;">${esc(fullName)}</td></tr>
            <tr style="background:#f5f5f5;"><td style="padding:8px;font-weight:bold;">Email</td><td style="padding:8px;">${esc(email)}</td></tr>
            <tr><td style="padding:8px;font-weight:bold;">Phone</td><td style="padding:8px;">${esc(phone) || '—'}</td></tr>
            <tr style="background:#f5f5f5;"><td style="padding:8px;font-weight:bold;">City</td><td style="padding:8px;">${esc(country) || '—'}</td></tr>
            <tr><td style="padding:8px;font-weight:bold;">Based in NYC</td><td style="padding:8px;">${esc(basedInNyc) || '—'}</td></tr>
            ${SOCIAL_KEYS.filter(function (k) { return socials[k[0]]; }).map(function (k) {
              return '<tr><td style="padding:8px;font-weight:bold;">' + esc(k[1]) + '</td><td style="padding:8px;">' + esc(socials[k[0]]) + '</td></tr>';
            }).join('') || '<tr><td style="padding:8px;font-weight:bold;">Platforms</td><td style="padding:8px;">—</td></tr>'}
          </table>
          <p style="color:#888;font-size:12px;">Submitted ${new Date().toUTCString()}</p>
        </div>
      `,
    });

    // Resend rate-limits requests per second: small pause, then schedule the 24h follow-up
    await new Promise(function (r) { setTimeout(r, 600); });
    try {
      await scheduleSetupEmail(email, fullName);
    } catch (e) {
      console.error('schedule setup email failed:', e && e.message);
    }

    if (r1 && r1.error) console.error('resend applicant email error:', r1.error.message);
    if (r2 && r2.error) console.error('resend notify email error:', r2.error.message);

    return res.status(200).json({ success: true });

  } catch (err) {
    console.error('apply error:', err && err.message);
    return res.status(500).json({ error: 'An error occurred. Please try again.' });
  }
};
