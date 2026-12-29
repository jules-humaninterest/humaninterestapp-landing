<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <!-- Keep hidden from search until launch (Jan 4). Delete this line on go-live. -->
  <meta name="robots" content="noindex, nofollow" />
  <title>Apply — Hi. Community Partners</title>
  <meta name="description" content="Apply to become a Hi. Community Partner." />
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link href="https://fonts.googleapis.com/css2?family=Anton&display=swap" rel="stylesheet">
  <style>
    /* ── TOKENS (match main site) ── */
    :root {
      --bg: #000;
      --text: #fff;
      --muted: rgba(255,255,255,0.7);
      --soft: rgba(255,255,255,0.45);
      --line: rgba(255,255,255,0.08);
      --yellow: #F6A719;
      --pink: #E50479;
    }

    * { box-sizing: border-box; margin: 0; padding: 0; }

    html, body {
      background: var(--bg);
      color: var(--text);
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif;
      overflow-x: hidden;
      scrollbar-width: none;
    }
    html::-webkit-scrollbar, body::-webkit-scrollbar { display: none; }
    body { display: flex; flex-direction: column; min-height: 100vh; padding-top: 52px; }

    /* ── NAV (identical to main site) ── */
    .site-nav {
      width: 100%; background: #000;
      border-top: 1px solid var(--line);
      border-bottom: 1px solid var(--line);
      position: fixed; top: 0; left: 0; right: 0; z-index: 1000;
    }
    .site-nav-inner {
      max-width: 900px; margin: 0 auto; padding: 0 20px;
      display: flex; align-items: center; justify-content: center;
      gap: 8px; height: 52px;
    }
    .nav-links { display: flex; align-items: center; gap: 0; flex-wrap: nowrap; overflow-x: auto; -webkit-overflow-scrolling: touch; scrollbar-width: none; }
    .nav-links::-webkit-scrollbar { display: none; }
    .nav-links a {
      font-size: 13px; color: var(--muted); text-decoration: none;
      white-space: nowrap; padding: 6px 12px; border-radius: 999px;
      border: 1px solid transparent; transition: color 0.15s, border-color 0.15s;
    }
    .nav-links a:hover { color: var(--text); border-color: rgba(255,255,255,0.12); }
    @media (max-width: 768px) {
      .nav-links a { font-size: 10px; padding: 6px 3px; }
    }

    /* ── SHARED SECTION ── */
    .section {
      padding: 80px 60px;
      border-top: 1px solid var(--line);
    }
    .section-inner {
      max-width: 1100px; margin: 0 auto;
      display: flex; flex-direction: column; gap: 40px;
    }
    @media (max-width: 768px) {
      .section { padding: 56px 20px; }
    }

    /* ── TYPOGRAPHY ── */
    .hi-title {
      font-family: 'Anton', sans-serif;
      font-size: 72px; color: var(--yellow);
      line-height: 1.0; text-transform: uppercase; margin: 0;
    }
    @media (max-width: 768px) {
      .hi-title { font-size: 40px; }
    }
    .hi-label {
      font-size: 12px; letter-spacing: 0.14em;
      text-transform: uppercase; color: var(--soft);
    }
    .hi-body {
      font-size: 15px; color: var(--muted); line-height: 1.75;
    }
    .section-heading {
      font-family: 'Anton', sans-serif;
      font-size: 40px; color: var(--yellow);
      text-transform: uppercase; margin: 0;
    }
    @media (max-width: 768px) {
      .section-heading { font-size: 28px; }
    }

    /* ── PILL BUTTON (Apply now) ── */
    .btn-apply {
      display: inline-block;
      font-size: 14px; font-weight: 600;
      color: var(--yellow);
      background: rgba(246,167,25,0.14);
      border: 1px solid var(--yellow);
      border-radius: 999px;
      padding: 10px 24px;
      text-decoration: none;
      cursor: pointer;
      transition: background 0.15s;
      white-space: nowrap;
      align-self: flex-start;
    }
    .btn-apply:hover { background: rgba(246,167,25,0.26); }

    /* ── HERO ── */
    .hero-section {
      padding: 80px 60px 60px;
      border-top: none;
    }
    .hero-inner {
      max-width: 1100px; margin: 0 auto;
      display: grid; grid-template-columns: 1fr 1.2fr;
      gap: 48px; align-items: center;
    }
    .hero-left { display: flex; flex-direction: column; gap: 20px; }
    .hero-title {
      font-family: 'Anton', sans-serif;
      font-size: 64px; color: var(--yellow);
      text-transform: uppercase; line-height: 1.0; margin: 0;
    }
    .hero-phones { width: 100%; height: auto; display: block; border-radius: 16px; }
    @media (max-width: 768px) {
      .hero-section { padding: 48px 20px 40px; }
      .hero-inner { grid-template-columns: 1fr; }
      .hero-title { font-size: 40px; }
    }

    /* ── HOW IT WORKS CARDS ── */
    .how-cards {
      display: grid; grid-template-columns: repeat(4, 1fr); gap: 16px;
    }
    .how-card {
      background: rgba(255,255,255,0.04);
      border: 1px solid var(--line);
      border-radius: 12px; padding: 24px 20px;
      display: flex; flex-direction: column; gap: 8px;
    }
    .how-card-num { font-size: 11px; letter-spacing: 0.1em; color: var(--soft); }
    .how-card-title { font-size: 15px; font-weight: 700; color: var(--text); }
    .how-card-body { font-size: 13px; color: var(--muted); line-height: 1.55; }
    @media (max-width: 768px) {
      .how-cards { grid-template-columns: 1fr 1fr; }
    }
    @media (max-width: 480px) {
      .how-cards { grid-template-columns: 1fr; }
    }

    /* ── PILL CHIPS ── */
    .chips { display: flex; flex-wrap: wrap; gap: 8px; }
    .chip {
      font-size: 13px; color: var(--muted);
      border: 1px solid rgba(255,255,255,0.15);
      border-radius: 999px; padding: 6px 14px;
    }

    /* ── WHAT YOU GET ── */
    .fifty-card {
      background: rgba(255,255,255,0.05);
      border: 1px solid var(--line);
      border-radius: 16px; padding: 36px 40px;
      display: flex; align-items: center; gap: 24px;
    }
    .fifty-num {
      font-family: 'Anton', sans-serif;
      font-size: 96px; color: var(--yellow);
      line-height: 1; flex-shrink: 0;
    }
    .fifty-text h3 { font-size: 22px; font-weight: 700; color: var(--text); margin-bottom: 6px; }
    .fifty-text p { font-size: 14px; color: var(--muted); }
    .what-cards {
      display: grid; grid-template-columns: repeat(4, 1fr); gap: 16px;
    }
    .what-card {
      background: rgba(255,255,255,0.04);
      border: 1px solid var(--line);
      border-radius: 12px; padding: 20px;
    }
    .what-card h4 { font-size: 14px; font-weight: 700; color: var(--text); margin-bottom: 6px; }
    .what-card p { font-size: 13px; color: var(--muted); line-height: 1.55; }
    @media (max-width: 768px) {
      .fifty-card { flex-direction: column; align-items: flex-start; padding: 24px; }
      .fifty-num { font-size: 64px; }
      .what-cards { grid-template-columns: 1fr 1fr; }
    }
    @media (max-width: 480px) {
      .what-cards { grid-template-columns: 1fr; }
    }

    /* ── RESOURCES CARDS ── */
    .resource-cards {
      display: grid; grid-template-columns: repeat(4, 1fr); gap: 16px;
    }
    .resource-card {
      background: rgba(255,255,255,0.04);
      border: 1px solid var(--line);
      border-radius: 12px; padding: 24px 20px;
      display: flex; flex-direction: column; gap: 8px;
    }
    .resource-card h4 { font-size: 15px; font-weight: 700; color: var(--text); }
    .resource-card p { font-size: 13px; color: var(--muted); line-height: 1.55; flex: 1; }
    .resource-card a {
      font-size: 13px; color: var(--yellow);
      text-decoration: none; border-bottom: 1px solid rgba(246,167,25,0.3);
      padding-bottom: 1px; align-self: flex-start;
    }
    .resource-card a:hover { border-bottom-color: var(--yellow); }
    @media (max-width: 768px) {
      .resource-cards { grid-template-columns: 1fr 1fr; }
    }
    @media (max-width: 480px) {
      .resource-cards { grid-template-columns: 1fr; }
    }

    /* ── FAQ ACCORDION ── */
    .faq-list { display: flex; flex-direction: column; border-top: 1px solid var(--line); }
    .faq-item { border-bottom: 1px solid var(--line); }
    .faq-btn {
      width: 100%; background: none; border: none; color: var(--text);
      font-family: inherit; font-size: 15px; font-weight: 500;
      text-align: left; padding: 20px 0;
      display: flex; justify-content: space-between; align-items: center;
      cursor: pointer; gap: 16px;
    }
    .faq-btn:hover { color: var(--yellow); }
    .faq-icon { font-size: 18px; color: var(--yellow); flex-shrink: 0; line-height: 1; }
    .faq-answer {
      font-size: 14px; color: var(--muted); line-height: 1.65;
      padding: 0 0 20px; display: none;
      max-width: 680px;
    }
    .faq-answer.open { display: block; }

    /* ── FINAL CTA ── */
    .cta-section {
      padding: 100px 60px;
      text-align: center;
      border-top: 1px solid var(--line);
    }
    .cta-inner {
      max-width: 600px; margin: 0 auto;
      display: flex; flex-direction: column; align-items: center; gap: 20px;
    }
    .cta-title {
      font-family: 'Anton', sans-serif;
      font-size: 56px; color: var(--yellow);
      text-transform: uppercase; line-height: 1.0;
    }
    .cta-contact {
      font-size: 13px; color: var(--soft);
    }
    .cta-contact a { color: var(--muted); text-decoration: none; border-bottom: 1px solid rgba(255,255,255,0.2); }
    .cta-contact a:hover { color: var(--text); }
    @media (max-width: 768px) {
      .cta-section { padding: 64px 20px; }
      .cta-title { font-size: 36px; }
    }

    /* ── APPLICATION FORM MODAL ── */
    .modal-overlay {
      display: none; position: fixed; inset: 0;
      background: rgba(0,0,0,0.88); z-index: 2000;
      align-items: flex-start; justify-content: center;
      padding: 16px; overflow-y: auto;
      -webkit-overflow-scrolling: touch;
    }
    .modal-overlay.open { display: flex; }
    .modal {
      background: #111; border: 1px solid rgba(255,255,255,0.1);
      border-radius: 20px; padding: 48px;
      width: 100%; max-width: 600px;
      position: relative;
      margin: auto;
    }
    .modal-close {
      position: absolute; top: 20px; right: 24px;
      background: none; border: none; color: var(--muted);
      font-size: 24px; cursor: pointer; line-height: 1;
    }
    .modal-close:hover { color: var(--text); }
    .modal h2 {
      font-family: 'Anton', sans-serif;
      font-size: 36px; color: var(--yellow);
      text-transform: uppercase; margin-bottom: 8px;
    }
    .modal-sub { font-size: 14px; color: var(--muted); margin-bottom: 32px; }

    /* Form styles */
    .form-group { display: flex; flex-direction: column; gap: 6px; margin-bottom: 20px; }
    .form-row { display: grid; grid-template-columns: 1fr 1fr; gap: 16px; }
    @media (max-width: 540px) {
      .form-row { grid-template-columns: 1fr; }
      .modal { padding: 24px 16px; border-radius: 16px; }
      .modal h2 { font-size: 28px; }
    }
    label { font-size: 12px; letter-spacing: 0.08em; text-transform: uppercase; color: var(--soft); }
    input, select {
      background: rgba(255,255,255,0.06);
      border: 1px solid rgba(255,255,255,0.12);
      border-radius: 8px; padding: 12px 14px;
      color: var(--text); font-family: inherit; font-size: 14px;
      outline: none; transition: border-color 0.15s; width: 100%;
    }
    input:focus, select:focus { border-color: rgba(246,167,25,0.5); }
    input::placeholder { color: rgba(255,255,255,0.25); }
    select option { background: #222; }
    /* iOS Safari zooms into any field smaller than 16px and stays zoomed after the modal closes */
    @media (max-width: 768px) { input, select, textarea { font-size: 16px; } }
    .section-divider {
      font-size: 13px; font-weight: 600; color: var(--text);
      margin: 28px 0 16px; border-top: 1px solid var(--line); padding-top: 24px;
    }
    .section-divider-sub { font-size: 13px; color: var(--muted); margin-top: 4px; font-weight: 400; }

    .checkbox-row {
      display: flex; align-items: flex-start; gap: 12px;
      margin-bottom: 24px; margin-top: 8px;
    }
    .checkbox-row input[type="checkbox"] {
      width: 18px; height: 18px; min-width: 18px; flex-shrink: 0;
      margin-top: 2px; accent-color: var(--yellow);
    }
    .checkbox-row label {
      font-size: 13px; color: var(--muted); text-transform: none;
      letter-spacing: 0; cursor: pointer; line-height: 1.55;
    }
    .checkbox-row label a { color: var(--yellow); text-decoration: none; }
    .checkbox-row label a:hover { text-decoration: underline; }

    .btn-submit {
      width: 100%; padding: 14px;
      background: rgba(246,167,25,0.14);
      border: 1px solid var(--yellow);
      border-radius: 999px;
      color: var(--yellow); font-family: inherit;
      font-size: 15px; font-weight: 600;
      cursor: pointer; transition: background 0.15s;
    }
    .btn-submit:hover:not(:disabled) { background: rgba(246,167,25,0.26); }
    .btn-submit:disabled { opacity: 0.35; cursor: not-allowed; }

    /* ── CONFIRMATION SCREENS ── */
    .confirm-screen {
      display: none; text-align: center;
      flex-direction: column; align-items: center; gap: 20px;
    }
    .confirm-screen.active { display: flex; }
    .confirm-logo {
      display: flex; justify-content: center; align-items: center;
      margin-bottom: 4px;
    }
    .confirm-logo img {
      height: 140px; width: auto; display: block;
    }
    .confirm-screen h2 {
      font-family: 'Anton', sans-serif;
      font-size: 36px; color: var(--yellow);
      text-transform: uppercase; letter-spacing: 0.01em;
    }
    .confirm-screen p { font-size: 15px; color: var(--muted); line-height: 1.65; max-width: 440px; }
    .btn-continue {
      font-size: 14px; color: var(--yellow);
      background: rgba(246,167,25,0.14);
      border: 1px solid var(--yellow);
      border-radius: 999px; padding: 10px 24px;
      cursor: pointer; font-family: inherit;
      transition: background 0.15s;
    }
    .btn-continue:hover { background: rgba(246,167,25,0.26); }

    /* ── FOOTER (identical to main site) ── */
    footer {
      margin-top: auto; background: #000;
      padding: 40px 20px 48px;
      text-align: center; border-top: 1px solid var(--line);
    }
    .footer-inner { max-width: 900px; margin: 0 auto; display: flex; flex-direction: column; gap: 14px; }
    .footer-email { font-size: 14px; color: var(--muted); text-decoration: none; }
    .footer-email:hover { color: var(--text); }
    .footer-company { font-size: 13px; color: var(--soft); }
    .footer-links { margin-top: 4px; display: flex; gap: 14px; justify-content: center; flex-wrap: wrap; }
    .footer-links a {
      font-size: 13px; color: var(--muted); text-decoration: none;
      border-bottom: 1px solid transparent; padding-bottom: 2px;
    }
    .footer-links a:hover { color: var(--text); border-bottom-color: rgba(255,255,255,0.4); }
  
    .for-line { font-size: 14px; color: var(--text); border-left: 2px solid var(--yellow); padding-left: 14px; line-height: 1.6; }
    .fifty-num.word { font-size: 56px; }
    @media (max-width: 768px) { .fifty-num.word { font-size: 40px; } }
    .switch-line { font-size: 13px; color: var(--soft); }
    .switch-line a { color: var(--yellow); text-decoration: none; border-bottom: 1px solid rgba(246,167,25,0.35); }
    .switch-line a:hover { border-bottom-color: var(--yellow); }
    .resource-card a.is-hidden { display: none; }
    .what-cards.three { grid-template-columns: repeat(3, 1fr); }
    @media (max-width: 768px) { .what-cards.three { grid-template-columns: 1fr; } }
    .how-cards.three { grid-template-columns: repeat(3, 1fr); }
    @media (max-width: 768px) { .how-cards.three { grid-template-columns: 1fr; } }

    /* ── APPLICATION FORM (page, not modal) ── */
    .apply-wrap { max-width: 680px; margin: 0 auto; padding: 48px 20px 72px; width: 100%; }
    .apply-card { background: #111; border: 1px solid rgba(255,255,255,0.1); border-radius: 20px; padding: 40px; }
    @media (max-width: 540px) { .apply-card { padding: 24px 16px; border-radius: 16px; } }
    .apply-card h1 { font-family: 'Anton', sans-serif; font-size: 36px; color: var(--yellow); text-transform: uppercase; margin-bottom: 8px; line-height: 1.05; }
    .apply-intro { font-size: 15px; color: var(--text); line-height: 1.65; margin: 0 0 12px; }
    .apply-sub { font-size: 14px; color: var(--muted); margin-bottom: 24px; }
    .progress { height: 4px; background: rgba(255,255,255,0.1); border-radius: 99px; overflow: hidden; margin-bottom: 8px; }
    .progress > div { height: 100%; width: 0; background: var(--yellow); transition: width .25s; }
    .step-count { font-size: 12px; letter-spacing: 0.1em; text-transform: uppercase; color: var(--soft); margin-bottom: 20px; }
    .step { display: none; }
    .step.active { display: block; }
    .step h2 { font-size: 20px; font-weight: 700; color: var(--text); margin-bottom: 18px; }
    .form-group { display: flex; flex-direction: column; gap: 6px; margin-bottom: 18px; }
    .form-row { display: grid; grid-template-columns: 1fr 1fr; gap: 16px; }
    @media (max-width: 540px) { .form-row { grid-template-columns: 1fr; } }
    label { font-size: 12px; letter-spacing: 0.08em; text-transform: uppercase; color: var(--soft); }
    label .req { color: var(--yellow); }
    input, select, textarea { background: rgba(255,255,255,0.06); border: 1px solid rgba(255,255,255,0.12); border-radius: 8px; padding: 12px 14px; color: var(--text); font-family: inherit; font-size: 14px; outline: none; transition: border-color .15s; width: 100%; }
    textarea { min-height: 96px; resize: vertical; }
    input:focus, select:focus, textarea:focus { border-color: rgba(246,167,25,0.5); }
    input::placeholder, textarea::placeholder { color: rgba(255,255,255,0.25); }
    select option { background: #222; }
    @media (max-width: 768px) { input, select, textarea { font-size: 16px; } }
    .hint { font-size: 12px; color: var(--soft); line-height: 1.5; }
    .choice-row { display: flex; gap: 12px; flex-wrap: wrap; }
    .choice { display: inline-flex; align-items: center; gap: 8px; border: 1px solid rgba(255,255,255,0.15); border-radius: 999px; padding: 10px 18px; cursor: pointer; font-size: 14px; color: var(--muted); text-transform: none; letter-spacing: 0; }
    .choice input { width: auto; accent-color: var(--yellow); }
    .checks { display: grid; grid-template-columns: 1fr 1fr; gap: 8px 12px; }
    @media (max-width: 540px) { .checks { grid-template-columns: 1fr; } }
    .checks label { display: flex; gap: 8px; align-items: center; font-size: 14px; color: var(--muted); text-transform: none; letter-spacing: 0; cursor: pointer; }
    .checks input { width: auto; accent-color: var(--yellow); }
    .checkbox-row { display: flex; align-items: flex-start; gap: 12px; margin: 14px 0; }
    .checkbox-row input[type="checkbox"] { width: 18px; height: 18px; min-width: 18px; margin-top: 2px; accent-color: var(--yellow); }
    .checkbox-row label { font-size: 13px; color: var(--muted); text-transform: none; letter-spacing: 0; cursor: pointer; line-height: 1.55; }
    .gate-no { display: none; margin-top: 12px; padding: 14px; border-left: 2px solid var(--yellow); background: rgba(246,167,25,0.06); font-size: 14px; color: var(--muted); line-height: 1.6; }
    .gate-no a { color: var(--yellow); }
    .offer { background: rgba(246,167,25,0.06); border: 1px solid rgba(246,167,25,0.3); border-radius: 12px; padding: 16px; font-size: 14px; color: var(--text); line-height: 1.65; margin: 16px 0; }
    .agreement-box { height: 240px; overflow-y: auto; background: rgba(255,255,255,0.04); border: 1px solid rgba(255,255,255,0.12); border-radius: 10px; padding: 14px; font-size: 13px; color: var(--muted); line-height: 1.6; white-space: pre-wrap; }
    .agreement-links { margin: 8px 0 4px; font-size: 13px; }
    .agreement-links a { color: var(--yellow); }
    .nav-btns { display: flex; justify-content: space-between; gap: 12px; margin-top: 28px; }
    .btn-back { white-space: nowrap; flex: 0 0 auto; background: none; border: 1px solid rgba(255,255,255,0.2); color: var(--muted); border-radius: 999px; padding: 12px 24px; font-family: inherit; font-size: 14px; cursor: pointer; }
    .btn-back:hover { color: var(--text); }
    .btn-next, .btn-submit { white-space: nowrap; background: rgba(246,167,25,0.14); border: 1px solid var(--yellow); border-radius: 999px; color: var(--yellow); font-family: inherit; font-size: 15px; font-weight: 600; padding: 12px 28px; cursor: pointer; transition: background .15s; }
    .btn-next:hover:not(:disabled), .btn-submit:hover:not(:disabled) { background: rgba(246,167,25,0.26); }
    .btn-next:disabled, .btn-submit:disabled { opacity: .35; cursor: not-allowed; }
    .invalid, input.invalid, select.invalid, textarea.invalid { border-color: #ff6b6b !important; }
    .form-group.invalid > label, .checkbox-row.invalid label { color: #ff8a8a; }
    .agreement-box.invalid { border-color: #ff6b6b !important; }
    .field-error { color: #ff8a8a; font-size: 12.5px; margin-top: 2px; line-height: 1.4; }
    .checkbox-row { flex-wrap: wrap; }
    .checkbox-row label { flex: 1 1 0; min-width: 0; }
    .checkbox-row .field-error { flex-basis: 100%; margin-left: 30px; }
    .error-msg { display: none; color: #ff8a8a; font-size: 13px; margin-top: 14px; }
    .confirm-screen { display: none; text-align: center; flex-direction: column; align-items: center; gap: 20px; }
    .confirm-screen.active { display: flex; }
    .confirm-screen h2 { font-family: 'Anton', sans-serif; font-size: 36px; color: var(--yellow); text-transform: uppercase; }
    .confirm-screen p { font-size: 15px; color: var(--muted); line-height: 1.65; max-width: 440px; }
    .hp { position: absolute; left: -9999px; width: 1px; height: 1px; overflow: hidden; }
  </style>
  <!-- Analytics: Microsoft Clarity + Google Analytics 4 -->
  <script>
    window.hiTrack = function (name) {
      try { if (window.clarity) clarity('event', name); } catch (e) {}
      try { if (window.gtag) gtag('event', name); } catch (e) {}
    };
  </script>
  <!-- Microsoft Clarity -->
  <script type="text/javascript">
    (function(c,l,a,r,i,t,y){
        c[a]=c[a]||function(){(c[a].q=c[a].q||[]).push(arguments)};
        t=l.createElement(r);t.async=1;t.src="https://www.clarity.ms/tag/"+i;
        y=l.getElementsByTagName(r)[0];y.parentNode.insertBefore(t,y);
    })(window, document, "clarity", "script", "zxal80tm07");
  </script>
  <!-- Google tag (gtag.js) -->
  <script async src="https://www.googletagmanager.com/gtag/js?id=G-LMJYB1FYM8"></script>
  <script>
    window.dataLayer = window.dataLayer || [];
    function gtag(){dataLayer.push(arguments);}
    gtag('js', new Date());
    gtag('config', 'G-LMJYB1FYM8');
  </script>
</head>
<body>

  <!-- NAV -->
  <nav class="site-nav">
    <div class="site-nav-inner">
      <div class="nav-links">
        <a href="/">Home</a>
        <a href="/#about">About</a>
        <a href="/#how-it-works">How it works</a>
        <a href="/#for-hosts">For Hosts</a>
        <a href="/#team">Team</a>
        <a href="/#download">Download</a>
        <a href="/affiliates">Affiliates</a>
      </div>
    </div>
  </nav>

  <main class="apply-wrap">
    <div class="apply-card" data-clarity-mask="true">
      <div id="form-area">
        <h1>Become a <span style="color:var(--yellow);">Hi.</span> Community Partner</h1>
        <p class="apply-intro">Communities are the heart of Hi. You curate the experiences. Hi helps more New Yorkers find them, show up and stay connected between events. And you earn on every member you bring. Tell us about your community to take your place as a Community Partner.</p>
        <p class="apply-sub">About 4 minutes. Fields marked * are required.</p>
        <div class="progress"><div id="bar"></div></div>
        <div class="step-count" id="step-count">Step 1 of 3</div>
        <form id="apply-form" novalidate onsubmit="return false">
      <div class="step active" data-step="1">
        <h2>Your community</h2>
        <div class="form-row"><div class="form-group"><label>Community name <span class="req">*</span></label><input type="text" id="communityName" data-req="1" /></div><div class="form-group"><label>Instagram handle or website <span class="req">*</span></label><input type="text" id="instagram" placeholder="@handle or https://" data-req="1" /></div></div>
        <div class="form-group"><label>What do you bring people together for? <span class="req">*</span></label><select id="communityType" data-req="1"><option value="">Select one</option><option value="Party or nightlife series">Party or nightlife series</option><option value="Supper club or food">Supper club or food</option><option value="Run club or fitness group">Run club or fitness group</option><option value="Trainer or instructor">Trainer or instructor</option><option value="Studio or gym">Studio or gym</option><option value="Book club or literary">Book club or literary</option><option value="Arts and culture">Arts and culture</option><option value="Wellness or mindfulness">Wellness or mindfulness</option><option value="Sober community">Sober community</option><option value="Professional or networking">Professional or networking</option><option value="Social club">Social club</option><option value="Other">Other</option></select></div>
        <div class="form-row">
          <div class="form-group"><label>How often do you meet in New York? <span class="req">*</span></label><select id="frequency" data-req="1"><option value="">Select one</option><option value="Weekly">Weekly</option><option value="Every 2 weeks">Every 2 weeks</option><option value="Monthly">Monthly</option><option value="Every few months">Every few months</option><option value="Not in New York yet">Not in New York yet</option></select></div>
          <div class="form-group"><label>How many people come to a typical event? <span class="req">*</span></label><select id="attendance" data-req="1"><option value="">Select one</option><option value="Under 20">Under 20</option><option value="20-50">20-50</option><option value="50-150">50-150</option><option value="150-500">150-500</option><option value="500+">500+</option></select></div>
        </div>
        <div class="gate-no" id="gate-no">This program is for communities that meet in New York. <a href="/affiliates">The affiliate program may fit you better.</a></div>
        <div class="form-group"><label>Most of your people are <span class="req">*</span></label><select id="ageRange" data-req="1"><option value="">Select one</option><option value="Under 25">Under 25</option><option value="25 to 45">25 to 45</option><option value="Over 45">Over 45</option><option value="Mixed">Mixed</option></select></div>
        <div class="form-group"><label>What is it like to be at one of your events? <span class="req">*</span></label><textarea id="description" placeholder="2 to 3 lines" data-req="1"></textarea></div>
        <div class="form-group"><label>Where does your community stay in touch between events, and roughly how many people?</label><input type="text" id="betweenEvents" placeholder="e.g. WhatsApp, 300" /></div>
      </div>

      <div class="step" data-step="2">
        <h2>About you</h2>
        <div class="form-row"><div class="form-group"><label>Full name <span class="req">*</span></label><input type="text" id="fullName" placeholder="Your full name" data-req="1" /></div><div class="form-group"><label>Role <span class="req">*</span></label><input type="text" id="role" placeholder="Founder, organizer, instructor" data-req="1" /></div></div>
        <div class="form-row"><div class="form-group"><label>Email <span class="req">*</span></label><input type="email" id="email" placeholder="you@example.com" data-req="1" /></div><div class="form-group"><label>Phone <span class="req">*</span></label><input type="tel" id="phone" placeholder="+1 212 555 0100" data-req="1" /></div></div>
        <div class="hint" style="margin:-8px 0 18px;">This email and phone also become your login for the Hi host account.</div>
        <div class="form-group"><label>Anyone else who leads it with you</label><textarea id="coLeaders" placeholder="Names and roles (optional)"></textarea></div>
      </div>

      <div class="step" data-step="3">
        <h2>Agreement</h2>
        <div class="form-group"><label>Legal name for the agreement <span class="req">*</span></label><input type="text" id="legalName" placeholder="Your business name, or your own name if you sign as an individual" data-req="1" /></div>

        <div class="offer" id="offer">
          <strong style="color:var(--yellow);">Your Community Partner offer.</strong> You earn on every paying member who joins Hi through your link: $5 per member per month for our first 12 months in New York, with Hi covering app-store fees, then 50% of net subscription revenue for as long as each member stays. We pay you regularly, with a statement showing every member and every dollar. In return, you share your link with your community, post about once a week in your channel (we help draft), and announce Hi only during our coordinated launch window. It's non-exclusive. You keep your brand, community, content and tools, and either side can end it with 30 days' notice. The terms, including rates, are confidential. Being a Hi. Community Partner is not.
        </div>

        <div class="form-group"><label>Community Partner Agreement</label>
          <div class="agreement-box" id="agreement-box" tabindex="0">Loading the agreement…</div>
          <div class="agreement-links"><a href="/partners/community-partner-agreement.pdf" target="_blank" rel="noopener">Download PDF ›</a></div>
        </div>

        <div class="checkbox-row"><input type="checkbox" id="agreeTerms"><label for="agreeTerms">I have read the Community Partner Agreement and the offer above, and I agree to its terms on behalf of <b id="legal-echo">[legal name]</b>. I understand it takes effect when Hi approves my application and countersigns. <span style="color:var(--yellow)">*</span></label></div>
        <div class="checkbox-row"><input type="checkbox" id="agreeAuthority"><label for="agreeAuthority">I am 18 or older and authorized to sign for <b id="legal-echo2">[legal name]</b>. <span style="color:var(--yellow)">*</span></label></div>
        <div class="form-row"><div class="form-group"><label>Typed full name as signature <span class="req">*</span></label><input type="text" id="typedName" placeholder="Your full name" data-req="1" /></div><div class="form-group"><label>Date</label><input type="text" id="signDate" readonly /></div></div>
        <div class="hp" aria-hidden="true"><label>Company URL</label><input type="text" id="company_url" tabindex="-1" autocomplete="off"></div>
      </div>

          <div class="error-msg" id="error-msg"></div>
          <div class="nav-btns">
            <button type="button" class="btn-back" id="btn-back" style="visibility:hidden">‹ Back</button>
            <button type="button" class="btn-next" id="btn-next">Next ›</button>
            <button type="button" class="btn-submit" id="btn-submit" style="display:none">Submit application</button>
          </div>
        </form>
      </div>

      <div class="confirm-screen" id="done">
        <h2>Application received!</h2>
        <p>Thank you for applying to become a <span style="color:var(--yellow);">Hi.</span> Community Partner.</p>
        <p>We review within one business day, and you'll hear from us either way. A copy of the agreement you accepted is on its way to your inbox.</p>
      </div>
    </div>
  </main>

  <!-- ── FOOTER ── -->
  <footer>
    <div class="footer-inner">
      <a class="footer-email" href="mailto:info@humaninterestapp.com">info@humaninterestapp.com</a>
      <div class="footer-company">Human Interest Group, Inc.</div>
      <div class="footer-links">
        <a href="/privacy.html">Privacy Policy</a>
        <a href="/terms.html">Terms and Conditions</a>
        <a href="/community-guidelines.html">Community Guidelines</a>
        <a href="/child-safety.html">Child Safety</a>
        <a href="mailto:support@humaninterestapp.com">Support</a>
        <a href="mailto:support@humaninterestapp.com">Contact</a>
        <a href="/affiliates">Affiliate Program</a>
        <a href="/partners">Community Partners</a>
      </div>
    </div>
  </footer>

  <script>
    var AGREEMENT_VERSION = 'CPA-v1';   // must match AGREEMENT_VERSION in api/partner-apply.js
    var TOTAL = 3, current = 1, agreementReady = false, started = false;
    var ref = new URLSearchParams(window.location.search).get('ref') || '';
    var $ = function (id) { return document.getElementById(id); };
    var EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

    // Date is filled automatically
    $('signDate').value = new Date().toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' });

    // Agreement text
    fetch('/partners/community-partner-agreement.txt').then(function (r) {
      if (!r.ok) throw new Error();
      return r.text();
    }).then(function (t) {
      if (/^\[PLACEHOLDER/.test(t.trim())) { $('agreement-box').textContent = 'The agreement is not available yet. Please check back soon.'; return; }
      $('agreement-box').textContent = t; agreementReady = true; refresh();
    }).catch(function () { $('agreement-box').textContent = 'The agreement could not be loaded. Please reload the page.'; });

    function val(id) { var el = $(id); return el ? el.value.trim() : ''; }

    // Returns a list of {el, msg}; empty list = step is valid.
    function stepErrors(n) {
      var errs = [];
      var step = document.querySelector('.step[data-step="' + n + '"]');
      step.querySelectorAll('[data-req]').forEach(function (el) {
        if (!el.value.trim()) errs.push({ el: el, msg: el.tagName === 'SELECT' ? 'Please choose one.' : 'This field is required.' });
      });
      if (n === 1 && val('frequency') === 'Not in New York yet') errs.push({ el: $('frequency'), msg: 'This program is for communities that meet in New York.' });
      if (n === 2 && val('email') && !EMAIL_RE.test(val('email'))) errs.push({ el: $('email'), msg: 'Enter a valid email, like you@example.com.' });
      if (n === 3) {
        if (!$('agreeTerms').checked) errs.push({ el: $('agreeTerms').parentNode, msg: 'Please check this box to continue.' });
        if (!$('agreeAuthority').checked) errs.push({ el: $('agreeAuthority').parentNode, msg: 'Please check this box to continue.' });
        var tn = val('typedName');
        if (tn && (tn.length < 3 || tn.indexOf(' ') < 1)) errs.push({ el: $('typedName'), msg: 'Type your first and last name.' });
        if (!agreementReady) errs.push({ el: $('agreement-box'), msg: 'The agreement has not loaded. Please reload the page.' });
      }
      return errs;
    }
    function stepValid(n) { return stepErrors(n).length === 0; }

    function clearErrors(root) {
      (root || document).querySelectorAll('.field-error').forEach(function (e) { e.remove(); });
      (root || document).querySelectorAll('.invalid').forEach(function (e) { e.classList.remove('invalid'); });
    }
    function clearErrorFor(el) {
      var box = el.closest('.form-group, .checkbox-row, .choices, .checks');
      if (!box) return;
      box.querySelectorAll('.field-error').forEach(function (e) { e.remove(); });
      box.querySelectorAll('.invalid').forEach(function (e) { e.classList.remove('invalid'); });
      box.classList.remove('invalid');
      if (!document.querySelector('.field-error')) $('error-msg').style.display = 'none';
    }
    // Marks every problem in red, scrolls to the first one. Returns true if the step is valid.
    function showErrors(n) {
      var step = document.querySelector('.step[data-step="' + n + '"]');
      clearErrors(step);
      var errs = stepErrors(n);
      if (!errs.length) { $('error-msg').style.display = 'none'; return true; }
      errs.forEach(function (x) {
        var holder = x.el.closest('.form-group, .checkbox-row') || x.el;
        x.el.classList.add('invalid');
        if (holder !== x.el) holder.classList.add('invalid');
        var m = document.createElement('div'); m.className = 'field-error'; m.textContent = x.msg;
        holder.appendChild(m);
      });
      var e = $('error-msg');
      e.textContent = errs.length === 1 ? 'Please fix the field marked in red.' : 'Please fix the ' + errs.length + ' fields marked in red.';
      e.style.display = 'block';
      var first = errs[0].el;
      first.scrollIntoView({ behavior: 'smooth', block: 'center' });
      if (first.focus && /INPUT|SELECT|TEXTAREA/.test(first.tagName)) { try { first.focus({ preventScroll: true }); } catch (x) {} }
      hiTrack('partner_form_validation_error');
      return false;
    }

    function refresh() {
      $('gate-no').style.display = (val('frequency') === 'Not in New York yet') ? 'block' : 'none';
      var legal = val('legalName') || '[legal name]';
      $('legal-echo').textContent = legal; $('legal-echo2').textContent = legal;
    }

    function show(n) {
      current = n;
      document.querySelectorAll('.step').forEach(function (s) { s.classList.toggle('active', +s.getAttribute('data-step') === n); });
      $('bar').style.width = (n / TOTAL * 100) + '%';
      $('step-count').textContent = 'Step ' + n + ' of ' + TOTAL;
      $('btn-back').style.visibility = n === 1 ? 'hidden' : 'visible';
      $('btn-next').style.display = n === TOTAL ? 'none' : '';
      $('btn-submit').style.display = n === TOTAL ? '' : 'none';
      $('error-msg').style.display = 'none';
      refresh(); window.scrollTo(0, 0);
    }

    $('btn-next').onclick = function () { if (current < TOTAL && showErrors(current)) show(current + 1); };
    $('btn-back').onclick = function () { if (current > 1) show(current - 1); };
    $('apply-form').addEventListener('input', function (ev) {
      if (!started) { started = true; hiTrack('partner_form_start'); }
      clearErrorFor(ev.target); refresh();
    });
    $('apply-form').addEventListener('change', function (ev) { clearErrorFor(ev.target); refresh(); });
    function fail(msg) {
      var e = $('error-msg'); e.textContent = msg; e.style.display = 'block';
      $('btn-submit').disabled = false; $('btn-submit').textContent = 'Submit application';
      hiTrack('partner_application_error');
    }

    $('btn-submit').onclick = function () {
      if (!showErrors(TOTAL)) return;
      var btn = $('btn-submit'); btn.disabled = true; btn.textContent = 'Sending…';
      var payload = {
        gate: 'yes', ref: ref, company_url: val('company_url'),
        communityName: val('communityName'), instagram: val('instagram'), communityType: val('communityType'),
        frequency: val('frequency'), attendance: val('attendance'), ageRange: val('ageRange'),
        description: val('description'), betweenEvents: val('betweenEvents'),
        fullName: val('fullName'), role: val('role'), email: val('email'), phone: val('phone'), coLeaders: val('coLeaders'),
        legalName: val('legalName'),
        agreeTerms: $('agreeTerms').checked, agreeAuthority: $('agreeAuthority').checked,
        typedName: val('typedName'), agreementVersion: AGREEMENT_VERSION
      };
      fetch('/api/partner-apply', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) })
        .then(function (r) { return r.json().then(function (d) { return { ok: r.ok, d: d }; }); })
        .then(function (x) {
          if (x.ok && x.d.success) {
            hiTrack('partner_application_sent');
            $('form-area').style.display = 'none'; $('done').classList.add('active'); window.scrollTo(0, 0);
          } else fail((x.d && x.d.error) || 'Something went wrong. Please try again.');
        }).catch(function () { fail('Something went wrong. Please try again.'); });
    };

    show(1);
  </script>
</body>
</html>
