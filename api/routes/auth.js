const express = require('express');
const dotenv = require('dotenv');
const { admin, db, isFirebaseReady } = require('../firebase/admin');

dotenv.config();
const router = express.Router();

function extractIdToken(req) {
  if (req.body && typeof req.body.idToken === 'string' && req.body.idToken.trim()) {
    return req.body.idToken.trim();
  }

  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    const token = authHeader.split(' ')[1];
    if (token) {
      return token;
    }
  }

  return null;
}

function firebaseUnavailable(res) {
  return res.status(503).json({
    success: false,
    message: 'Authentication service unavailable',
  });
}

async function verifyFirebaseIdToken(idToken) {
  return admin.auth().verifyIdToken(idToken, true);
}

// Register user
router.post('/register', async (req, res) => {
  try {
    if (!isFirebaseReady()) {
      return firebaseUnavailable(res);
    }

    const { email, password, displayName } = req.body;

    // Validation
    if (!email || !password || !displayName) {
      return res.status(400).json({
        success: false,
        message: 'Please provide all required fields: email, password, displayName',
      });
    }

    if (password.length < 6) {
      return res.status(400).json({
        success: false,
        message: 'Password must be at least 6 characters long',
      });
    }

    if (!email.includes('@')) {
      return res.status(400).json({
        success: false,
        message: 'Please provide a valid email address',
      });
    }

    try {
      // Check if user already exists
      await admin.auth().getUserByEmail(email);
      return res.status(400).json({
        success: false,
        message: 'Email already in use',
      });
    } catch (error) {
      if (error.code !== 'auth/user-not-found') {
        throw error;
      }
      // User doesn't exist, proceed with registration
    }

    // Create user in Firebase Auth
    const userRecord = await admin.auth().createUser({
      email,
      password,
      displayName,
    });

    // Create user document in Firestore with all necessary fields
    const userData = {
      uid: userRecord.uid,
      email,
      displayName,
      photoURL: null,
      createdAt: admin.firestore.Timestamp.now(),
      updatedAt: admin.firestore.Timestamp.now(),
      watchlist: [],
      portfolio: [],
      favoriteCoins: [],
      transactions: [],
      settings: {
        theme: 'dark',
        currency: 'usd',
        timezone: 'UTC',
        newsRegion: 'global',
        notifications: true,
      },
      stats: {
        totalInvested: 0,
        currentValue: 0,
        totalGain: 0,
        totalGainPercent: 0,
      },
      profile: {
        bio: '',
        location: '',
        website: '',
      },
    };

    await db.collection('users').doc(userRecord.uid).set(userData);

    res.status(201).json({
      success: true,
      message: 'User registered successfully. Sign in with Firebase to obtain an ID token.',
      user: {
        uid: userRecord.uid,
        email,
        displayName,
        photoURL: null,
      },
    });
  } catch (error) {
    console.error('Registration error:', error);

    let message = 'Server error during registration';
    let statusCode = 500;

    if (error.code === 'auth/email-already-exists') {
      message = 'Email already in use';
      statusCode = 400;
    } else if (error.code === 'auth/invalid-email') {
      message = 'Invalid email address';
      statusCode = 400;
    } else if (error.code === 'auth/weak-password') {
      message = 'Password is too weak';
      statusCode = 400;
    } else if (error.message) {
      message = error.message;
    }

    res.status(statusCode).json({
      success: false,
      message,
    });
  }
});

// Login user by verifying a Firebase ID token issued after client-side sign-in
router.post('/login', async (req, res) => {
  try {
    const idToken = extractIdToken(req);

    // Email-only, password-only, or missing token must never issue credentials
    if (!idToken) {
      return res.status(401).json({
        success: false,
        message: 'A valid Firebase ID token is required',
      });
    }

    if (!isFirebaseReady()) {
      return firebaseUnavailable(res);
    }

    let decoded;
    try {
      decoded = await verifyFirebaseIdToken(idToken);
    } catch (error) {
      return res.status(401).json({
        success: false,
        message: 'Invalid or expired Firebase ID token',
      });
    }

    const userRecord = await admin.auth().getUser(decoded.uid);
    let userData = {};
    try {
      const userDoc = await db.collection('users').doc(decoded.uid).get();
      userData = userDoc.exists ? userDoc.data() : {};
    } catch (error) {
      console.error('Login user data lookup error:', error);
    }

    res.json({
      success: true,
      message: 'Login successful',
      user: {
        uid: userRecord.uid,
        email: userRecord.email,
        displayName: userRecord.displayName,
        photoURL: userRecord.photoURL || null,
      },
      userData,
    });
  } catch (error) {
    console.error('Login error:', error);
    res.status(500).json({
      success: false,
      message: 'Server error during login',
    });
  }
});

// Logout user (optional - mainly for frontend)
router.post('/logout', (req, res) => {
  res.json({
    success: true,
    message: 'Logged out successfully',
  });
});

// Get current user info
router.get('/me', async (req, res) => {
  try {
    const idToken = extractIdToken(req);
    if (!idToken) {
      return res.status(401).json({
        success: false,
        message: 'No token provided',
      });
    }

    if (!isFirebaseReady()) {
      return firebaseUnavailable(res);
    }

    let decoded;
    try {
      decoded = await verifyFirebaseIdToken(idToken);
    } catch (error) {
      return res.status(401).json({
        success: false,
        message: 'Invalid or expired token',
      });
    }

    const userRecord = await admin.auth().getUser(decoded.uid);
    let userData = null;
    try {
      const userDoc = await db.collection('users').doc(decoded.uid).get();
      userData = userDoc.exists ? userDoc.data() : null;
    } catch (error) {
      console.error('Get user data lookup error:', error);
    }

    res.json({
      success: true,
      user: {
        uid: userRecord.uid,
        email: userRecord.email,
        displayName: userRecord.displayName,
        photoURL: userRecord.photoURL,
      },
      userData,
    });
  } catch (error) {
    console.error('Get user error:', error);
    res.status(500).json({
      success: false,
      message: 'Server error while loading user',
    });
  }
});

module.exports = router;
