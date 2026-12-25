/**
 * Auth middleware tests for the contract currently on this stacked branch.
 *
 * This branch still uses the legacy JWT middleware in `api/middleware/auth.js`
 * (`jsonwebtoken` + `JWT_SECRET`). PR #1 (`cursor/qa-p0-security-ddf5`) is not
 * merged here, so these tests intentionally do **not** require Firebase ID
 * tokens or a non-admin `403` on cache clear.
 *
 * After PR #1 merges:
 * - Missing or forged Firebase ID tokens should still return 401.
 * - `POST /api/crypto/cache/clear` should require `requireAdmin` and return 403
 *   for authenticated non-admin users.
 * Update the assertions below to match that Firebase ID token + admin contract.
 */
const jwt = require('jsonwebtoken');
const express = require('express');
const http = require('http');

process.env.JWT_SECRET = process.env.JWT_SECRET || 'test-jwt-secret-for-qa';

const authenticate = require('../api/middleware/auth');
const cryptoRoutes = require('../api/routes/crypto');

function createMockRes() {
  return {
    statusCode: 200,
    body: null,
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(payload) {
      this.body = payload;
      return this;
    },
  };
}

function listen(app) {
  return new Promise((resolve) => {
    const server = http.createServer(app);
    server.listen(0, '127.0.0.1', () => {
      const { port } = server.address();
      resolve({ server, port });
    });
  });
}

async function request(port, { method = 'GET', path, headers = {} }) {
  const response = await fetch(`http://127.0.0.1:${port}${path}`, { method, headers });
  const body = await response.json();
  return { status: response.status, body };
}

describe('auth middleware contract on this stacked branch', () => {
  it('rejects requests with a missing token', () => {
    const req = { headers: {} };
    const res = createMockRes();
    const next = vi.fn();

    authenticate(req, res, next);

    expect(res.statusCode).toBe(401);
    expect(res.body).toEqual({ message: 'No token, authorization denied' });
    expect(next).not.toHaveBeenCalled();
  });

  it('rejects forged or invalid tokens', () => {
    const req = { headers: { authorization: 'Bearer forged.token.value' } };
    const res = createMockRes();
    const next = vi.fn();

    authenticate(req, res, next);

    expect(res.statusCode).toBe(401);
    expect(res.body).toEqual({ message: 'Token is not valid' });
    expect(next).not.toHaveBeenCalled();
  });

  it('accepts a token signed with the configured JWT secret', () => {
    const token = jwt.sign({ uid: 'user-1', email: 'user@example.com' }, process.env.JWT_SECRET);
    const req = { headers: { authorization: `Bearer ${token}` } };
    const res = createMockRes();
    const next = vi.fn();

    authenticate(req, res, next);

    expect(next).toHaveBeenCalledTimes(1);
    expect(req.user.uid).toBe('user-1');
  });

  it('rejects unauthenticated and forged cache-clear requests with 401', async () => {
    const app = express();
    app.use(express.json());
    app.use('/api/crypto', cryptoRoutes);
    const { server, port } = await listen(app);

    try {
      const missing = await request(port, { method: 'POST', path: '/api/crypto/cache/clear' });
      expect(missing.status).toBe(401);

      const forged = await request(port, {
        method: 'POST',
        path: '/api/crypto/cache/clear',
        headers: { Authorization: 'Bearer forged.token.value' },
      });
      expect(forged.status).toBe(401);

      // After PR #1 merges, a valid non-admin Firebase ID token should return 403.
      // On this branch the admin check is still commented out, so a valid JWT is
      // enough to reach the handler. That assertion belongs with PR #1.
      const token = jwt.sign({ uid: 'user-1' }, process.env.JWT_SECRET);
      const authenticated = await request(port, {
        method: 'POST',
        path: '/api/crypto/cache/clear',
        headers: { Authorization: `Bearer ${token}` },
      });
      expect(authenticated.status).toBe(200);
    } finally {
      await new Promise((resolve) => server.close(resolve));
    }
  });
});
