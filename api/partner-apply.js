// Community Partner — Form 1 (apply and agree)
// No external dependencies: only Node.js built-ins.
//
// What it does, in order:
//  1. validates the form and the click-to-sign acceptance
//  2. creates one Drive folder per application: logo + an unchangeable signature record (JSON)
//  3. appends one row to the "Partner Applications" Google Sheet (status = New)
//  4. emails the applicant "We got your application" with the accepted agreement as a PDF
//  5. emails the team an alert
//
// Environment variables (Vercel):
//   GOOGLE_SERVICE_ACCOUNT_JSON       already set
//   PARTNER_APPLICATIONS_SHEET_ID     the "Partner Applications" Google Sheet (share it with the service account as Editor)
//   PARTNER_APPLICATIONS_FOLDER_ID    a Drive folder for logos + signature records (share with the service account as Editor)
//   RESEND_API_KEY, NOTIFY_EMAIL      already set
//   AGREEMENT_VERSION                 optional, e.g. "CPA-2027-01-v1"

const https = require('https');
const { createSign, createHash } = require('crypto');

const AGREEMENT_VERSION = process.env.AGREEMENT_VERSION || 'CPA-v1';
const AGREEMENT_PDF_URL = 'https://www.humaninterestapp.com/partners/community-partner-agreement.pdf';
const SHEET_TAB = 'Applications';

// Column order of the Partner Applications sheet (row 1 headers are created automatically if the sheet is empty)
const COLUMNS = [
  ['Submitted At', r => r.submittedAt],
  ['Status', () => 'New'],
  ['Approval Date', () => ''],
  ['Countersigned Date', () => ''],
  ['Agreement Version', r => r.agreementVersion],
  ['Ref (Smartlead lead)', r => r.ref],
  ['Full Name', r => r.fullName],
  ['Role', r => r.role],
  ['Email', r => r.email],
  ['Phone', r => r.phone],
  ['Personal Instagram', r => r.personalInstagram],
  ['Co-leaders', r => r.coLeaders],
  ['Community Name', r => r.communityName],
  ['Website', r => r.website],
  ['Instagram', r => r.instagram],
  ['Other Socials', r => r.otherSocials],
  ['Community Type', r => r.communityType],
  ['Channel Fit', r => r.channelFit],
  ['Description', r => r.description],
  ['Year Started', r => r.yearStarted],
  ['Neighborhoods', r => r.neighborhoods],
  ['How Often', r => r.frequency],
  ['Typical Attendance', r => r.attendance],
  ['Events Last 3 Months', r => r.eventsLast3],
  ['Recent Event Links', r => r.eventLinks],
  ['Free or Paid', r => r.freeOrPaid],
  ['Typical Ticket Price', r => r.ticketPrice],
  ['Community Size', r => r.communitySize],
  ['Instagram Followers', r => r.igFollowers],
  ['Email List Size', r => r.emailListSize],
  ['Core Age Range', r => r.ageRange],
  ['Platforms', r => r.platforms.join(', ')],
  ['Where They Talk', r => r.betweenEvents],
  ['How People Join', r => r.howJoin],
  ['How They Would Share Hi', r => r.howShare],
  ['Most Wanted From Hi', r => r.mostWant],
  ['Legal Name (agreement)', r => r.legalName],
  ['Host Login Email', r => r.loginEmail],
  ['Host Login Phone', r => r.loginPhone],
  ['Tagline', r => r.tagline],
  ['Short Bio', r => r.bio],
  ['Upcoming Event Dates', r => r.upcomingDates],
  ['Signed By (typed name)', r => r.typedName],
  ['Signature IP', r => r.ip],
  ['Signature User Agent', r => r.userAgent],
  ['Signature Record + Logo (Drive folder)', r => r.folderUrl],
];

function esc(v) {
  return String(v == null ? '' : v).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

// Spreadsheet cells that start with = + - @ would run as formulas. Prefix them so they stay plain text.
function cell(v) {
  const s = String(v == null ? '' : v);
  return /^[=+\-@\t\r]/.test(s) ? "'" + s : s;
}

function clean(v, max) {
  return String(v == null ? '' : v).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '').trim().slice(0, max || 300);
}

function fileSignatureMatches(buf, ext) {
  if (ext === '.png') return buf.length > 8 && buf.slice(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]));
  if (ext === '.jpg' || ext === '.jpeg') return buf.length > 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff;
  return false;
}

function base64url(buf) {
  return buf.toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=/g, '');
}

function httpsJson(options, body) {
  return new Promise((resolve, reject) => {
    const req = https.request(options, res => {
      const chunks = [];
      res.on('data', c => chunks.push(c));
      res.on('end', () => {
        const raw = Buffer.concat(chunks);
        resolve({ status: res.statusCode, headers: res.headers, raw });
      });
    });
    req.on('error', reject);
    if (body) req.write(body);
    req.end();
  });
}

async function getGoogleToken(credentials, scope) {
  const now = Math.floor(Date.now() / 1000);
  const header = base64url(Buffer.from(JSON.stringify({ alg: 'RS256', typ: 'JWT' })));
  const claim = base64url(Buffer.from(JSON.stringify({
    iss: credentials.client_email, scope, aud: 'https://oauth2.googleapis.com/token', exp: now + 3600, iat: now,
  })));
  const sign = createSign('RSA-SHA256');
  sign.update(header + '.' + claim);
  const jwt = header + '.' + claim + '.' + base64url(sign.sign(credentials.private_key));
  const body = 'grant_type=urn%3Aietf%3Aparams%3Aoauth%3Agrant-type%3Ajwt-bearer&assertion=' + jwt;
  const r = await httpsJson({
    hostname: 'oauth2.googleapis.com', path: '/token', method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded', 'Content-Length': Buffer.byteLength(body) },
  }, body);
  const json = JSON.parse(r.raw.toString('utf8'));
  if (!json.access_token) throw new Error('Google token error');
  return json.access_token;
}

async function googleApi(token, method, host, path, jsonBody) {
  const body = jsonBody ? JSON.stringify(jsonBody) : null;
  const headers = { Authorization: 'Bearer ' + token };
  if (body) { headers['Content-Type'] = 'application/json'; headers['Content-Length'] = Buffer.byteLength(body); }
  const r = await httpsJson({ hostname: host, path, method, headers }, body);
  if (r.status < 200 || r.status >= 300) {
    let msg = 'status ' + r.status;
    try { msg += ' ' + JSON.parse(r.raw.toString('utf8')).error.message; } catch (e) {}
    throw new Error(host + ' ' + msg);
  }
  try { return JSON.parse(r.raw.toString('utf8')); } catch (e) { return {}; }
}

async function createFolder(token, parentId, name) {
  const r = await googleApi(token, 'POST', 'www.googleapis.com',
    '/drive/v3/files?supportsAllDrives=true&fields=id,webViewLink',
    { name, mimeType: 'application/vnd.google-apps.folder', parents: [parentId] });
  return r;
}

async function uploadToDrive(token, folderId, fileName, mimeType, buf) {
  const boundary = '-------boundary' + Date.now();
  const body = Buffer.concat([
    Buffer.from('--' + boundary + '\r\nContent-Type: application/json\r\n\r\n'),
    Buffer.from(JSON.stringify({ name: fileName, parents: [folderId] })),
    Buffer.from('\r\n--' + boundary + '\r\nContent-Type: ' + mimeType + '\r\n\r\n'),
    buf,
    Buffer.from('\r\n--' + boundary + '--'),
  ]);
  const r = await httpsJson({
    hostname: 'www.googleapis.com', path: '/upload/drive/v3/files?uploadType=multipart&supportsAllDrives=true', method: 'POST',
    headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'multipart/related; boundary=' + boundary, 'Content-Length': body.length },
  }, body);
  if (r.status < 200 || r.status >= 300) throw new Error('Drive upload failed: status ' + r.status);
}

async function appendRow(token, sheetId, row) {
  const headers = COLUMNS.map(c => c[0]);
  const range = encodeURIComponent(SHEET_TAB + '!A1:1');
  let existing = {};
  try {
    existing = await googleApi(token, 'GET', 'sheets.googleapis.com', '/v4/spreadsheets/' + sheetId + '/values/' + range);
  } catch (e) {
    throw new Error('Cannot read the sheet. Check the "' + SHEET_TAB + '" tab name and that the sheet is shared with the service account. ' + e.message);
  }
  if (!existing.values || !existing.values.length) {
    await googleApi(token, 'PUT', 'sheets.googleapis.com',
      '/v4/spreadsheets/' + sheetId + '/values/' + range + '?valueInputOption=RAW', { values: [headers] });
  }
  await googleApi(token, 'POST', 'sheets.googleapis.com',
    '/v4/spreadsheets/' + sheetId + '/values/' + encodeURIComponent(SHEET_TAB + '!A:A') + ':append?valueInputOption=RAW&insertDataOption=INSERT_ROWS',
    { values: [row] });
}

// Downloads the agreement PDF from our own site so it can be attached. Returns base64 or null.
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
  const r = await httpsJson({
    hostname: 'api.resend.com', path: '/emails', method: 'POST',
    headers: { Authorization: 'Bearer ' + process.env.RESEND_API_KEY, 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(body) },
  }, body);
  if (r.status < 200 || r.status >= 300) {
    let m = 'status ' + r.status;
    try { m += ' ' + JSON.parse(r.raw.toString('utf8')).message; } catch (e) {}
    console.error('partner-apply email error:', m);
  }
}

function readBody(req) {
  if (req.body && typeof req.body === 'object') return req.body;
  try { return JSON.parse(req.body || '{}'); } catch (e) { return {}; }
}

module.exports = async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });

  try {
    const b = readBody(req);

    // Hidden honeypot field: real people never fill it. Pretend success to bots.
    if (b.company_url) return res.status(200).json({ success: true });

    const r = {
      gate: clean(b.gate, 5).toLowerCase(),
      fullName: clean(b.fullName, 120), role: clean(b.role, 120), email: clean(b.email, 200).toLowerCase(),
      phone: clean(b.phone, 40), personalInstagram: clean(b.personalInstagram, 200), coLeaders: clean(b.coLeaders, 500),
      communityName: clean(b.communityName, 160), website: clean(b.website, 300), instagram: clean(b.instagram, 200),
      otherSocials: clean(b.otherSocials, 400), communityType: clean(b.communityType, 80), channelFit: clean(b.channelFit, 80),
      description: clean(b.description, 1200), yearStarted: clean(b.yearStarted, 10), neighborhoods: clean(b.neighborhoods, 300),
      frequency: clean(b.frequency, 60), attendance: clean(b.attendance, 40), eventsLast3: clean(b.eventsLast3, 10),
      eventLinks: clean(b.eventLinks, 600), freeOrPaid: clean(b.freeOrPaid, 60), ticketPrice: clean(b.ticketPrice, 60),
      communitySize: clean(b.communitySize, 40), igFollowers: clean(b.igFollowers, 40), emailListSize: clean(b.emailListSize, 40),
      ageRange: clean(b.ageRange, 40),
      platforms: (Array.isArray(b.platforms) ? b.platforms : []).slice(0, 20).map(p => clean(p, 40)).filter(Boolean),
      betweenEvents: clean(b.betweenEvents, 400), howJoin: clean(b.howJoin, 100), howShare: clean(b.howShare, 400), mostWant: clean(b.mostWant, 200),
      legalName: clean(b.legalName, 200), loginEmail: clean(b.loginEmail, 200).toLowerCase(), loginPhone: clean(b.loginPhone, 40),
      tagline: clean(b.tagline, 200), bio: clean(b.bio, 600), upcomingDates: clean(b.upcomingDates, 800),
      typedName: clean(b.typedName, 160), ref: clean(b.ref, 80),
    };

    const required = ['fullName', 'role', 'email', 'phone', 'communityName', 'instagram', 'communityType', 'description',
      'frequency', 'attendance', 'eventsLast3', 'communitySize', 'ageRange', 'legalName', 'loginEmail', 'loginPhone', 'typedName'];
    const missing = required.filter(k => !r[k]);
    if (r.gate !== 'yes' || missing.length || !r.platforms.length) {
      return res.status(400).json({ error: 'Missing required fields' });
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(r.email) || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(r.loginEmail)) {
      return res.status(400).json({ error: 'Invalid email address' });
    }
    // Both checkboxes must be ticked, and the typed signature must be a real name
    if (b.agreeTerms !== true || b.agreeAuthority !== true || r.typedName.length < 3 || r.typedName.indexOf(' ') < 1) {
      return res.status(400).json({ error: 'The agreement must be accepted and signed with your full name' });
    }
    if (clean(b.agreementVersion, 60) !== AGREEMENT_VERSION) {
      return res.status(409).json({ error: 'The agreement was updated. Please reload the page and review it again.' });
    }

    // Logo (required): PNG or JPG, up to 3 MB, real file type checked
    const logoName = clean(b.logoName, 200);
    const ext = (logoName.match(/\.[a-zA-Z0-9]+$/) || [''])[0].toLowerCase();
    if (!['.png', '.jpg', '.jpeg'].includes(ext) || !b.logoBase64) {
      return res.status(400).json({ error: 'Please upload your logo as a PNG or JPG' });
    }
    const logoBuf = Buffer.from(String(b.logoBase64), 'base64');
    if (logoBuf.length === 0 || logoBuf.length > 10 * 1024 * 1024 || !fileSignatureMatches(logoBuf, ext)) {
      return res.status(400).json({ error: 'The logo file is not a valid PNG or JPG' });
    }

    const now = new Date();
    r.submittedAt = now.toISOString();
    r.agreementVersion = AGREEMENT_VERSION;
    r.ip = clean((req.headers['x-forwarded-for'] || '').split(',')[0] || (req.socket && req.socket.remoteAddress) || '', 60);
    r.userAgent = clean(req.headers['user-agent'], 300);

    const credentials = JSON.parse(process.env.GOOGLE_SERVICE_ACCOUNT_JSON);
    const token = await getGoogleToken(credentials, 'https://www.googleapis.com/auth/spreadsheets https://www.googleapis.com/auth/drive.file');

    // 1. Drive folder with logo + signature record (never overwritten: one new folder per submission)
    const safe = s => s.replace(/[^A-Za-z0-9 _-]/g, '').trim().slice(0, 60) || 'community';
    const folder = await createFolder(token, process.env.PARTNER_APPLICATIONS_FOLDER_ID,
      safe(r.communityName) + ' - ' + safe(r.legalName) + ' - ' + r.submittedAt.slice(0, 10));
    r.folderUrl = folder.webViewLink || ('https://drive.google.com/drive/folders/' + folder.id);

    await uploadToDrive(token, folder.id, 'logo' + (ext === '.jpeg' ? '.jpg' : ext), ext === '.png' ? 'image/png' : 'image/jpeg', logoBuf);
    const record = {
      type: 'click-to-sign',
      agreementVersion: r.agreementVersion,
      signedBy: r.typedName,
      onBehalfOf: r.legalName,
      email: r.email,
      acceptedTerms: true,
      confirmedAuthorityAndAge18Plus: true,
      signedAt: r.submittedAt,
      ip: r.ip,
      userAgent: r.userAgent,
      applicationEmail: r.email,
      communityName: r.communityName,
    };
    record.recordHash = createHash('sha256').update(JSON.stringify(record)).digest('hex');
    await uploadToDrive(token, folder.id, 'signature-record.json', 'application/json', Buffer.from(JSON.stringify(record, null, 2)));

    // 2. Sheet row
    await appendRow(token, process.env.PARTNER_APPLICATIONS_SHEET_ID, COLUMNS.map(c => cell(c[1](r))));

    // 3. Emails (pauses keep us under Resend's per-second limit)
    const pdf = await fetchAgreementPdf();
    const confirmation = {
      from: 'Hi. <support@humaninterestapp.com>',
      to: r.email,
      subject: 'We got your Community Partner application',
      html: `
        <div style="display:none;max-height:0;overflow:hidden;opacity:0;">We review within one business day. Your signed agreement is attached.</div>
        <div style="font-family:sans-serif;max-width:560px;margin:0 auto;background:#000;color:#fff;padding:40px 32px;border-radius:12px;">
          <h1 style="font-size:32px;margin:0 0 8px;color:#F6A719;">Hi.</h1>
          <p style="color:#aaa;margin:0 0 32px;font-size:14px;">Human Interest Group, Inc.</p>
          <p style="font-size:16px;line-height:1.6;">Hi ${esc(r.fullName.split(' ')[0])},</p>
          <p style="font-size:16px;line-height:1.6;">
            We got your application to become a <strong style="color:#F6A719;">Hi. Community Partner</strong> for ${esc(r.communityName)}.
            We review within one business day, and you'll hear from us either way.
          </p>
          <p style="font-size:16px;line-height:1.6;">
            ${pdf ? 'Attached is a copy of the Community Partner Agreement you accepted.' : 'You accepted the Community Partner Agreement (version ' + esc(r.agreementVersion) + '). Reply to this email if you would like a copy.'}
            It takes effect when we approve your application and countersign.
          </p>
          <div style="margin:32px 0;padding:20px;background:#111;border-radius:8px;border-left:3px solid #F6A719;">
            <p style="margin:0;font-size:14px;color:#aaa;">Questions? Reach us at</p>
            <p style="margin:4px 0 0;font-size:14px;"><a href="mailto:support@humaninterestapp.com" style="color:#F6A719;">support@humaninterestapp.com</a></p>
          </div>
          <p style="font-size:14px;color:#666;margin-top:32px;">— The Hi. Team</p>
        </div>`,
    };
    if (pdf) confirmation.attachments = [{ filename: 'Hi-Community-Partner-Agreement.pdf', content: pdf }];
    await sendEmail(confirmation);

    await new Promise(r2 => setTimeout(r2, 600));
    await sendEmail({
      from: 'Hi. Partners <support@humaninterestapp.com>',
      to: process.env.NOTIFY_EMAIL,
      subject: 'New Community Partner application — ' + r.communityName,
      html: `
        <div style="font-family:sans-serif;max-width:560px;">
          <h2>New Community Partner application</h2>
          <table style="width:100%;border-collapse:collapse;">
            <tr><td style="padding:8px;font-weight:bold;width:170px;">Community</td><td style="padding:8px;">${esc(r.communityName)} (${esc(r.communityType)})</td></tr>
            <tr style="background:#f5f5f5;"><td style="padding:8px;font-weight:bold;">Applicant</td><td style="padding:8px;">${esc(r.fullName)}, ${esc(r.role)}</td></tr>
            <tr><td style="padding:8px;font-weight:bold;">Email</td><td style="padding:8px;">${esc(r.email)}</td></tr>
            <tr style="background:#f5f5f5;"><td style="padding:8px;font-weight:bold;">Instagram</td><td style="padding:8px;">${esc(r.instagram)}</td></tr>
            <tr><td style="padding:8px;font-weight:bold;">Attendance</td><td style="padding:8px;">${esc(r.attendance)} · ${esc(r.frequency)} · ${esc(r.eventsLast3)} events in 3 months</td></tr>
            <tr style="background:#f5f5f5;"><td style="padding:8px;font-weight:bold;">Signed</td><td style="padding:8px;">${esc(r.typedName)} for ${esc(r.legalName)}</td></tr>
          </table>
          <p style="font-size:14px;">Open the <b>Partner Applications</b> sheet to review. Set the Status column to Approved, Declined or Hold.</p>
        </div>`,
    });

    return res.status(200).json({ success: true });
  } catch (err) {
    console.error('partner-apply error:', err && err.message);
    return res.status(500).json({ error: 'Something went wrong' });
  }
};
