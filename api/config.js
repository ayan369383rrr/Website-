// GET /api/config — public (non-secret) client config for the browser.
// Returns whether Firebase Auth is connected, and if so the public Firebase
// web config. The Firebase web apiKey is a public identifier (not a secret);
// there are no server secrets in this response. If the owner has not added
// Firebase env vars in Vercel yet, `firebaseConfigured` is false and the
// sign-up gate must say so instead of faking a sign-up.
module.exports = async (req, res) => {
  if (req.method !== 'GET') return res.status(405).json({ error: 'Method not allowed' });
  const env = process.env;
  const pick = (...keys) => {
    for (const k of keys) if (env[k]) return String(env[k]).trim();
    return '';
  };
  const firebase = {
    apiKey: pick('FIREBASE_API_KEY', 'NEXT_PUBLIC_FIREBASE_API_KEY'),
    authDomain: pick('FIREBASE_AUTH_DOMAIN', 'NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN'),
    projectId: pick('FIREBASE_PROJECT_ID', 'NEXT_PUBLIC_FIREBASE_PROJECT_ID'),
    storageBucket: pick('FIREBASE_STORAGE_BUCKET', 'NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET'),
    messagingSenderId: pick('FIREBASE_MESSAGING_SENDER_ID', 'NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID'),
    appId: pick('FIREBASE_APP_ID', 'NEXT_PUBLIC_FIREBASE_APP_ID'),
  };
  const configured = Boolean(firebase.apiKey && firebase.authDomain && firebase.projectId);
  return res.status(200).json({
    firebaseConfigured: configured,
    firebase: configured ? firebase : null,
  });
};
