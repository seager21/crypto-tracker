const dotenv = require('dotenv');
const { admin, isFirebaseReady } = require('../firebase/admin');

dotenv.config();

function getAdminUidAllowlist() {
  return (process.env.ADMIN_UIDS || '')
    .split(',')
    .map((uid) => uid.trim())
    .filter(Boolean);
}

function isAdminUser(user) {
  if (!user || !user.uid) {
    return false;
  }

  if (user.admin === true) {
    return true;
  }

  return getAdminUidAllowlist().includes(user.uid);
}

/**
 * Authentication middleware for protecting API routes.
 * Verifies a Firebase ID token from the Authorization Bearer header.
 */
const authenticate = async (req, res, next) => {
  const authHeader = req.headers.authorization;

  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({ message: 'No token, authorization denied' });
  }

  const token = authHeader.split(' ')[1];

  if (!token) {
    return res.status(401).json({ message: 'No token, authorization denied' });
  }

  if (!isFirebaseReady()) {
    return res.status(503).json({
      message: 'Authentication service unavailable',
    });
  }

  try {
    const decoded = await admin.auth().verifyIdToken(token, true);
    req.user = decoded;
    next();
  } catch (error) {
    return res.status(401).json({ message: 'Token is not valid' });
  }
};

/**
 * Require an authenticated admin user.
 * Admin is granted by Firebase custom claim `admin === true` or ADMIN_UIDS allowlist.
 */
const requireAdmin = (req, res, next) => {
  if (!req.user) {
    return res.status(401).json({ error: 'Authentication required' });
  }

  if (!isAdminUser(req.user)) {
    return res.status(403).json({ error: 'Admin access required' });
  }

  next();
};

module.exports = authenticate;
module.exports.authenticate = authenticate;
module.exports.requireAdmin = requireAdmin;
module.exports.isAdminUser = isAdminUser;
