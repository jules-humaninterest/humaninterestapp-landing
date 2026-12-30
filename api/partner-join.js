// Community Partner — private link (agreement + channel profile)
// Laura sends https://www.humaninterestapp.com/partners/join?k=<PARTNER_SETUP_KEY> after a call or a yes.
// This function handles parts 1 and 2 (agreement + channel profile). Part 3 (payout + tax) is sent by the
// same page to the existing /api/partner-setup, so bank and tax data stay in their own private folder.
//
// What it does: validates the key and the click-to-sign acceptance, saves the logo and an unchangeable
// signature record in a new Drive folder (Partner Applications folder), adds one row to the
// "Partner Applications" sheet with Status = Pre-approved, and emails the partner a copy of the agreement.
// It never sets Status to Approved (that would trigger the public-application welcome email).
//
// Environment variables: all already set (PARTNER_SETUP_KEY, PARTNER_APPLICATIONS_SHEET_ID,
// PARTNER_APPLICATIONS_FOLDER_ID, GOOGLE_SERVICE_ACCOUNT_JSON, RESEND_API_KEY, NOTIFY_EMAIL, AGREEMENT_VERSION).

const https = require('https');
const { createSign, createHash, timingSafeEqual } = require('crypto');

const AGREEMENT_VERSION = process.env.AGREEMENT_VERSION || 'CPA-v1';
const AGREEMENT_PDF_URL = 'https://www.humaninterestapp.com/partners/community-partner-agreement.pdf';
const SHEET_TAB = 'Applications';

// Same first 24 columns as the public application (so the sheet and the Apps Script keep working),
// plus 5 extra columns at the end for the private-link profile.
const COLUMNS = [
  ['Submitted At', r => r.submittedAt],
  ['Status', () => 'Pre-approved'],
  ['Approval Date', () => ''],
  ['Countersigned Date', () => ''],
  ['Agreement Version', r => r.agreementVersion],
  ['Ref (Smartlead lead)', () => ''],
  ['Full Name', r => r.fullName],
  ['Role', r => r.role],
  ['Email', r => r.email],
  ['Phone', r => r.phone],
  ['Co-leaders', () => ''],
  ['Community Name', r => r.communityName],
  ['Instagram or Website', r => r.instagram],
  ['Community Type', () => ''],
  ['How Often (NYC)', () => ''],
  ['Typical Attendance', () => ''],
  ['Core Age Range', () => ''],
  ['What Events Are Like', () => ''],
  ['Stays In Touch (where, how many)', () => ''],
  ['Legal Name (agreement)', r => r.legalName],
  ['Signed By (typed name)', r => r.typedName],
  ['Signature IP', r => r.ip],
  ['Signature User Agent', r => r.userAgent],
  ['Signature Record (Drive folder)', r => r.folderUrl],
  ['Source', () => 'Private link'],
  ['Profile: Tagline', r => r.tagline],
  ['Profile: Bio', r => r.bio],
  ['Profile: Upcoming Events', r => r.events],
  ['Profile: Logo file', r => r.logoName],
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

function colLetter(n) { let s = ''; n += 1; while (n > 0) { const m = (n - 1) % 26; s = String.fromCharCode(65 + m) + s; n = Math.floor((n - 1) / 26); } return s; }

async function appendRow(token, sheetId, row) {
  const headers = COLUMNS.map(c => c[0]);
  const range = encodeURIComponent(SHEET_TAB + '!A1:1');
  let existing = {};
  try {
    existing = await googleApi(token, 'GET', 'sheets.googleapis.com', '/v4/spreadsheets/' + sheetId + '/values/' + range);
  } catch (e) {
    throw new Error('Cannot read the sheet. Check the "' + SHEET_TAB + '" tab name and that the sheet is shared with the service account. ' + e.message);
  }
  const have = (existing.values && existing.values[0]) ? existing.values[0].length : 0;
  if (have < headers.length) {
    // Only add the header cells that are missing; never overwrite existing ones
    const start = colLetter(have) + '1';
    await googleApi(token, 'PUT', 'sheets.googleapis.com',
      '/v4/spreadsheets/' + sheetId + '/values/' + encodeURIComponent(SHEET_TAB + '!' + start) + '?valueInputOption=RAW',
      { values: [headers.slice(have)] });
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
    console.error('partner-join email error:', m);
  }
}

function readBody(req) {
  if (req.body && typeof req.body === 'object') return req.body;
  try { return JSON.parse(req.body || '{}'); } catch (e) { return {}; }
}

function validKey(given) {
  const expected = String(process.env.PARTNER_SETUP_KEY || '');
  const g = String(given || '');
  if (expected.length < 16 || g.length !== expected.length) return false;
  return timingSafeEqual(Buffer.from(g), Buffer.from(expected));
}

module.exports = async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });

  try {
    const b = readBody(req);

    if (!validKey(b.key)) return res.status(403).json({ error: 'Invalid or missing link' });
    // Hidden honeypot field: pretend success to bots
    if (b.company_url) return res.status(200).json({ success: true });

    const r = {
      fullName: clean(b.fullName, 120), role: clean(b.role, 120), email: clean(b.email, 200).toLowerCase(),
      phone: clean(b.phone, 40),
      communityName: clean(b.communityName, 160), instagram: clean(b.instagram, 300),
      tagline: clean(b.tagline, 60), bio: clean(b.bio, 800), events: clean(b.events, 1200),
      legalName: clean(b.legalName, 200), typedName: clean(b.typedName, 160),
    };
    const required = ['fullName', 'role', 'email', 'phone', 'communityName', 'instagram', 'tagline', 'bio', 'legalName', 'typedName'];
    if (required.some(k => !r[k])) return res.status(400).json({ error: 'Missing required fields' });
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(r.email)) return res.status(400).json({ error: 'Invalid email address' });
    if (b.agreeTerms !== true || b.agreeAuthority !== true || r.typedName.length < 3 || r.typedName.indexOf(' ') < 1) {
      return res.status(400).json({ error: 'The agreement must be accepted and signed with your full name' });
    }
    if (clean(b.agreementVersion, 60) !== AGREEMENT_VERSION) {
      return res.status(409).json({ error: 'The agreement was updated. Please reload the page and review it again.' });
    }

    // Logo: PNG or JPG, max 3 MB, real file signature, server-chosen file name
    if (!b.logoBase64 || !b.logoName) return res.status(400).json({ error: 'Logo is required' });
    const ext = '.' + String(b.logoName).split('.').pop().toLowerCase();
    if (!['.png', '.jpg', '.jpeg'].includes(ext)) return res.status(400).json({ error: 'Logo must be a PNG or JPG' });
    const logoBuf = Buffer.from(String(b.logoBase64), 'base64');
    if (logoBuf.length > 3 * 1024 * 1024) return res.status(400).json({ error: 'Logo is too large. Max 3 MB.' });
    if (!fileSignatureMatches(logoBuf, ext)) return res.status(400).json({ error: 'The logo file is not a real PNG or JPG' });
    const storedLogo = 'logo' + (ext === '.png' ? '.png' : '.jpg');
    const logoMime = ext === '.png' ? 'image/png' : 'image/jpeg';
    r.logoName = storedLogo;

    const now = new Date();
    r.submittedAt = now.toISOString();
    r.agreementVersion = AGREEMENT_VERSION;
    r.ip = clean((req.headers['x-forwarded-for'] || '').split(',')[0] || (req.socket && req.socket.remoteAddress) || '', 60);
    r.userAgent = clean(req.headers['user-agent'], 300);

    const credentials = JSON.parse(process.env.GOOGLE_SERVICE_ACCOUNT_JSON);
    const token = await getGoogleToken(credentials, 'https://www.googleapis.com/auth/spreadsheets https://www.googleapis.com/auth/drive.file');

    // Drive folder: logo + profile text + signature record (one new folder per submission)
    const safe = s => s.replace(/[^A-Za-z0-9 _-]/g, '').trim().slice(0, 60) || 'community';
    const folder = await createFolder(token, process.env.PARTNER_APPLICATIONS_FOLDER_ID,
      safe(r.communityName) + ' - ' + safe(r.legalName) + ' - ' + r.submittedAt.slice(0, 10) + ' (private link)');
    r.folderUrl = folder.webViewLink || ('https://drive.google.com/drive/folders/' + folder.id);

    await uploadToDrive(token, folder.id, storedLogo, logoMime, logoBuf);
    const profile = [
      'Community: ' + r.communityName,
      'Instagram or website: ' + r.instagram,
      'Tagline: ' + r.tagline,
      'Bio: ' + r.bio,
      'Upcoming events: ' + (r.events || '(none listed)'),
      'Contact: ' + r.fullName + ' (' + r.role + '), ' + r.email + ', ' + r.phone,
      'Submitted at: ' + r.submittedAt,
    ].join('\n') + '\n';
    await uploadToDrive(token, folder.id, 'profile.txt', 'text/plain', Buffer.from(profile, 'utf8'));

    const record = {
      type: 'click-to-sign',
      via: 'private link',
      agreementVersion: r.agreementVersion,
      signedBy: r.typedName,
      onBehalfOf: r.legalName,
      email: r.email,
      acceptedTerms: true,
      confirmedAuthorityAndAge18Plus: true,
      signedAt: r.submittedAt,
      ip: r.ip,
      userAgent: r.userAgent,
      communityName: r.communityName,
    };
    record.recordHash = createHash('sha256').update(JSON.stringify(record)).digest('hex');
    await uploadToDrive(token, folder.id, 'signature-record.json', 'application/json', Buffer.from(JSON.stringify(record, null, 2)));

    await appendRow(token, process.env.PARTNER_APPLICATIONS_SHEET_ID, COLUMNS.map(c => cell(c[1](r))));

    // Emails (pause keeps us under Resend's per-second limit)
    const pdf = await fetchAgreementPdf();
    const mail = {
      from: 'Hi. <support@humaninterestapp.com>',
      to: r.email,
      subject: 'Your Hi. Community Partner agreement',
      html: `
        <div style="font-family:sans-serif;max-width:560px;margin:0 auto;background:#000;color:#fff;padding:40px 32px;border-radius:12px;">
          <h1 style="font-size:32px;margin:0 0 8px;color:#F6A719;">Hi.</h1>
          <p style="color:#aaa;margin:0 0 32px;font-size:14px;">Human Interest Group, Inc.</p>
          <p style="font-size:16px;line-height:1.6;">Hi ${esc(r.fullName.split(' ')[0])},</p>
          <p style="font-size:16px;line-height:1.6;">
            Thank you. We received your signed agreement and the channel profile for <strong style="color:#F6A719;">${esc(r.communityName)}</strong>.
            ${pdf ? 'A copy of the agreement is attached.' : 'You accepted version ' + esc(r.agreementVersion) + '. Reply to this email if you would like a copy.'}
          </p>
          <p style="font-size:16px;line-height:1.6;">If you have not yet sent your payout and tax details, please finish that last step on the same page. Our team will be in touch with your next steps.</p>
          <p style="font-size:14px;color:#666;margin-top:32px;">— The Hi. Team</p>
        </div>`,
    };
    if (pdf) mail.attachments = [{ filename: 'Hi-Community-Partner-Agreement.pdf', content: pdf }];
    await sendEmail(mail);

    await new Promise(r2 => setTimeout(r2, 600));
    await sendEmail({
      from: 'Hi. Partners <support@humaninterestapp.com>',
      to: process.env.NOTIFY_EMAIL,
      subject: 'Community Partner signed via private link — ' + r.communityName,
      html: `
        <div style="font-family:sans-serif;max-width:560px;">
          <h2>Community Partner signed via private link</h2>
          <p><b>${esc(r.communityName)}</b> · ${esc(r.fullName)} (${esc(r.role)}) · ${esc(r.email)}</p>
          <p>Signed by ${esc(r.typedName)} for ${esc(r.legalName)}. Status in the sheet: <b>Pre-approved</b> (do not change it to Approved: that sends the public welcome email).</p>
          <p>Logo, profile text and signature record are in the Drive folder linked in the sheet. Payout and tax details arrive separately in the private partner documents folder.</p>
        </div>`,
    });

    return res.status(200).json({ success: true });
  } catch (err) {
    console.error('partner-join error:', err && err.message);
    return res.status(500).json({ error: 'Something went wrong' });
  }
};
