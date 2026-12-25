const admin = require('firebase-admin');
const fs = require('fs');
const dotenv = require('dotenv');

dotenv.config();

let db = null;
let auth = null;
let firebaseReady = false;

function parseServiceAccountJson(raw, sourceLabel) {
  let parsed;
  try {
    parsed = JSON.parse(raw);
  } catch (error) {
    throw new Error(`${sourceLabel} is not valid JSON: ${error.message}`);
  }

  if (!parsed || typeof parsed !== 'object') {
    throw new Error(`${sourceLabel} must be a JSON object`);
  }

  if (!parsed.project_id || !parsed.client_email || !parsed.private_key) {
    throw new Error(
      `${sourceLabel} is missing required fields (project_id, client_email, private_key)`
    );
  }

  return parsed;
}

function initializeFirebaseAdmin() {
  if (admin.apps.length > 0) {
    db = admin.firestore();
    auth = admin.auth();
    firebaseReady = true;
    return;
  }

  try {
    const jsonFromEnv =
      process.env.FIREBASE_SERVICE_ACCOUNT_JSON || process.env.FIREBASE_SERVICE_ACCOUNT;

    if (jsonFromEnv) {
      const credentials = parseServiceAccountJson(
        jsonFromEnv,
        process.env.FIREBASE_SERVICE_ACCOUNT_JSON
          ? 'FIREBASE_SERVICE_ACCOUNT_JSON'
          : 'FIREBASE_SERVICE_ACCOUNT'
      );
      admin.initializeApp({
        credential: admin.credential.cert(credentials),
        projectId: credentials.project_id,
        storageBucket: process.env.FIREBASE_STORAGE_BUCKET,
      });
      console.log('Firebase Admin initialized from service account JSON environment variable');
    } else if (process.env.GOOGLE_APPLICATION_CREDENTIALS) {
      const credentialsPath = process.env.GOOGLE_APPLICATION_CREDENTIALS;
      if (!fs.existsSync(credentialsPath)) {
        throw new Error(
          `GOOGLE_APPLICATION_CREDENTIALS file was not found at the configured path`
        );
      }

      admin.initializeApp({
        credential: admin.credential.applicationDefault(),
        projectId: process.env.FIREBASE_PROJECT_ID,
        storageBucket: process.env.FIREBASE_STORAGE_BUCKET,
      });
      console.log('Firebase Admin initialized from GOOGLE_APPLICATION_CREDENTIALS');
    } else {
      console.warn(
        'Firebase Admin credentials are not configured. Set FIREBASE_SERVICE_ACCOUNT_JSON or GOOGLE_APPLICATION_CREDENTIALS. Public routes will continue to work; protected routes will fail closed.'
      );
      return;
    }

    db = admin.firestore();
    auth = admin.auth();
    firebaseReady = true;
  } catch (error) {
    firebaseReady = false;
    db = null;
    auth = null;
    console.error('Firebase Admin initialization failed:', error.message);
    console.warn(
      'Continuing without Firebase Admin. Protected routes will reject requests until credentials are fixed.'
    );
  }
}

initializeFirebaseAdmin();

function isFirebaseReady() {
  return firebaseReady;
}

module.exports = {
  admin,
  db,
  auth,
  isFirebaseReady,
};
