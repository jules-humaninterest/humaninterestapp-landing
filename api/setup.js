module.exports = async function handler(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  try {
    // Test 1: basic response
    console.log('setup handler called');

    // Test which requires work
    let googleOk = false;
    let resendOk = false;

    try {
      require('googleapis');
      googleOk = true;
    } catch(e) {
      console.error('googleapis failed:', e.message);
    }

    try {
      require('resend');
      resendOk = true;
    } catch(e) {
      console.error('resend failed:', e.message);
    }

    return res.status(200).json({
      ok: true,
      googleapis: googleOk,
      resend: resendOk,
      node: process.version,
      env: {
        hasResendKey: !!process.env.RESEND_API_KEY,
        hasDriveFolderId: !!process.env.DRIVE_FOLDER_ID,
        hasServiceAccount: !!process.env.GOOGLE_SERVICE_ACCOUNT_JSON,
        hasEncryptionKey: !!process.env.ENCRYPTION_KEY,
      }
    });
  } catch(err) {
    console.error('top level error:', err.message, err.stack);
    return res.status(500).json({ error: err.message });
  }
};
