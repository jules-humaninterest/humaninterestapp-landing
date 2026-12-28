// Community Partner — review emails
// Called by a small Google Apps Script attached to the "Partner Applications" sheet
// when Laura changes the Status column to Approved or Declined.
// No external dependencies: only Node.js built-ins.
//
// Environment variables (Vercel):
//   PARTNER_STATUS_KEY     secret shared with the Apps Script (make up a long random one)
//   PARTNER_SETUP_KEY      already set (builds the Form 2 link)
//   PARTNER_BOOKING_URL    link where partners book the 20-minute walkthrough with Sofia
//   RESEND_API_KEY         already set

const https = require('https');
const { timingSafeEqual } = require('crypto');

const SITE = 'https://www.humaninterestapp.com';
const AGREEMENT_PDF_URL = SITE + '/partners/community-partner-agreement.pdf';

function esc(v) {
  return String(v == null ? '' : v).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

function validKey(given) {
  const expected = String(process.env.PARTNER_STATUS_KEY || '');
  const g = String(given || '');
  if (expected.length < 16 || g.length !== expected.length) return false;
  return timingSafeEqual(Buffer.from(g), Buffer.from(expected));
}

function httpsRequest(options, body) {
  return new Promise((resolve, reject) => {
    const req = https.request(options, res => {
      const chunks = [];
      res.on('data', c => chunks.push(c));
      res.on('end', () => resolve({ status: res.statusCode, raw: Buffer.concat(chunks) }));
    });
    req.on('error', reject);
    if (body) req.write(body);
    req.end();
  });
}

function fetchAgreementPdf() {
  return new Promise(resolve => {
    try {
      const u = new URL(AGREEMENT_PDF_URL);
      const req = https.request({ hostname: u.hostname, path: u.pathname, method: 'GET' }, res => {
        if (res.statusCode !== 200) { res.resume(); return resolve(null); }
        const chunks = [];
        res.on('data', c => chunks.push(c));
        res.on('end', () => {
          const buf = Buffer.concat(chunks);
          resolve(buf.length > 5 && buf.slice(0, 5).toString('latin1') === '%PDF-' && buf.length < 6 * 1024 * 1024 ? buf.toString('base64') : null);
        });
      });
      req.on('error', () => resolve(null));
      req.setTimeout(8000, () => { req.destroy(); resolve(null); });
      req.end();
    } catch (e) { resolve(null); }
  });
}

async function sendEmail(payload) {
  const body = JSON.stringify(payload);
  const r = await httpsRequest({
    hostname: 'api.resend.com', path: '/emails', method: 'POST',
    headers: { Authorization: 'Bearer ' + process.env.RESEND_API_KEY, 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(body) },
  }, body);
  if (r.status < 200 || r.status >= 300) {
    let m = 'status ' + r.status;
    try { m += ' ' + JSON.parse(r.raw.toString('utf8')).message; } catch (e) {}
    throw new Error('email failed: ' + m);
  }
}

function shell(inner) {
  return `
    <div style="font-family:sans-serif;max-width:560px;margin:0 auto;background:#000;color:#fff;padding:40px 32px;border-radius:12px;">
      <h1 style="font-size:32px;margin:0 0 8px;color:#F6A719;">Hi.</h1>
      <p style="color:#aaa;margin:0 0 32px;font-size:14px;">Human Interest Group, Inc.</p>
      ${inner}
      <p style="font-size:14px;color:#666;margin-top:32px;">— The Hi. Team</p>
    </div>`;
}

function button(href, label) {
  return `<p style="margin:28px 0;"><a href="${esc(href)}" style="background:#F6A719;color:#000;text-decoration:none;font-weight:bold;padding:14px 28px;border-radius:999px;display:inline-block;">${esc(label)}</a></p>`;
}

module.exports = async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });

  try {
    const b = (req.body && typeof req.body === 'object') ? req.body : JSON.parse(req.body || '{}');
    if (!validKey(b.key)) return res.status(403).json({ error: 'Forbidden' });

    const status = String(b.status || '').trim().toLowerCase();
    const email = String(b.email || '').trim().toLowerCase();
    const first = String(b.fullName || '').trim().split(/\s+/)[0] || 'there';
    const community = String(b.communityName || '').trim().slice(0, 160);
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return res.status(400).json({ error: 'Invalid email' });

    if (status === 'approved') {
      const form2 = SITE + '/partners/setup/?k=' + encodeURIComponent(process.env.PARTNER_SETUP_KEY || '');
      const booking = process.env.PARTNER_BOOKING_URL || '';
      const pdf = await fetchAgreementPdf();
      const payload = {
        from: 'Hi. <support@humaninterestapp.com>',
        reply_to: 'laura@humaninterestapp.com',
        to: email,
        subject: "You're in: welcome to Hi. Community Partners",
        html: shell(`
          <p style="font-size:16px;line-height:1.6;">Hi ${esc(first)},</p>
          <p style="font-size:16px;line-height:1.6;">
            You're in. ${community ? esc(community) + ' is now' : 'You are now'} a <strong style="color:#F6A719;">Hi. Community Partner</strong>.
          </p>
          <p style="font-size:16px;line-height:1.6;">
            ${pdf ? 'Attached is the Community Partner Agreement.' : 'Your Community Partner Agreement is on file with us. Reply to this email if you would like a copy.'}
          </p>
          <p style="font-size:16px;line-height:1.6;"><strong>Here is what happens next:</strong></p>
          <ol style="font-size:16px;line-height:1.7;padding-left:20px;">
            <li><strong>Get launch-ready.</strong> Add your tax and payout details so we can pay you.</li>
            <li><strong>Walkthrough.</strong> A 20-minute call with Sofia to build your profile and channel from your content.</li>
            <li><strong>Your link and QR.</strong> They arrive once your tax and payout details are in. We set your go date with you one-to-one.</li>
          </ol>
          ${button(form2, 'Add my tax and payout details')}
          ${booking ? button(booking, 'Book my walkthrough') : '<p style="font-size:15px;line-height:1.6;">To book your walkthrough, just reply to this email.</p>'}
          <p style="font-size:13px;color:#888;line-height:1.6;">Please keep your links private. Questions? Reach us at <a href="mailto:support@humaninterestapp.com" style="color:#F6A719;">support@humaninterestapp.com</a>.</p>`),
      };
      if (pdf) payload.attachments = [{ filename: 'Hi-Community-Partner-Agreement.pdf', content: pdf }];
      await sendEmail(payload);
      return res.status(200).json({ success: true, sent: 'welcome' });
    }

    if (status === 'declined') {
      await sendEmail({
        from: 'Hi. <support@humaninterestapp.com>',
        reply_to: 'laura@humaninterestapp.com',
        to: email,
        subject: 'Thank you for applying to Hi. Community Partners',
        html: shell(`
          <p style="font-size:16px;line-height:1.6;">Hi ${esc(first)},</p>
          <p style="font-size:16px;line-height:1.6;">
            Thank you for applying to the <strong style="color:#F6A719;">Hi. Community Partner</strong> program${community ? ' with ' + esc(community) : ''}. We read every application carefully.
          </p>
          <p style="font-size:16px;line-height:1.6;">
            The Community Partner program is built for New York community leaders with recurring in-person events, and we are not able to offer you a place in it right now.
          </p>
          <p style="font-size:16px;line-height:1.6;">
            If you share Hi with an audience, the <strong style="color:#F6A719;">Hi. Affiliate Program</strong> may be a good fit for you:
          </p>
          ${button(SITE + '/affiliates', 'See the affiliate program')}
          <p style="font-size:13px;color:#888;line-height:1.6;">Questions? Reach us at <a href="mailto:support@humaninterestapp.com" style="color:#F6A719;">support@humaninterestapp.com</a>.</p>`),
      });
      return res.status(200).json({ success: true, sent: 'decline' });
    }

    // Hold, New or anything else: nothing is sent
    return res.status(200).json({ success: true, sent: 'none' });
  } catch (err) {
    console.error('partner-status error:', err && err.message);
    return res.status(500).json({ error: 'Something went wrong' });
  }
};
