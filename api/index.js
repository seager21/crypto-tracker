// Import dependencies
const express = require('express');
const cors = require('cors');
const http = require('http');
const path = require('path');
const { Server } = require('socket.io');
const dotenv = require('dotenv');
const authRoutes = require('./routes/auth');
const userRoutes = require('./routes/users');
const cryptoRoutes = require('./routes/crypto');
const newsRoutes = require('./routes/news');
const currencyRoutes = require('./routes/currency');
const cryptoApi = require('./services/cryptoApi');

// Load environment variables
dotenv.config();

const DEFAULT_DEV_ORIGINS = [
  'http://localhost:3000',
  'http://127.0.0.1:3000',
  'http://localhost:4000',
  'http://127.0.0.1:4000',
];

function parseOriginList(value) {
  if (!value || typeof value !== 'string') {
    return [];
  }

  return value
    .split(',')
    .map((origin) => origin.trim().replace(/\/+$/, ''))
    .filter(Boolean);
}

function getAllowedOrigins() {
  const configured = [
    ...parseOriginList(process.env.CORS_ORIGINS),
    ...parseOriginList(process.env.FRONTEND_URL),
  ];

  if (configured.length > 0) {
    return [...new Set(configured)];
  }

  return DEFAULT_DEV_ORIGINS;
}

const allowedOrigins = getAllowedOrigins();

function corsOriginDelegate(origin, callback) {
  // Allow non-browser clients (curl, server-to-server, same-origin navigations)
  if (!origin) {
    callback(null, true);
    return;
  }

  if (allowedOrigins.includes(origin)) {
    callback(null, true);
    return;
  }

  callback(new Error(`Origin ${origin} is not allowed by CORS`));
}

const corsOptions = {
  origin: corsOriginDelegate,
  methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization'],
};

const app = express();
const server = http.createServer(app);
const io = new Server(server, {
  cors: {
    origin: corsOriginDelegate,
    methods: ['GET', 'POST'],
  },
});

const PORT = process.env.PORT || 4000;
const frontendDist = path.join(__dirname, '../frontend/dist');

app.use(cors(corsOptions));
app.use((err, req, res, next) => {
  if (err && typeof err.message === 'string' && err.message.includes('not allowed by CORS')) {
    return res.status(403).json({ error: 'CORS origin denied' });
  }
  next(err);
});
app.use(express.json());

// Add request logging middleware
app.use((req, res, next) => {
  console.log(`📝 ${req.method} request to ${req.url}`);
  next();
});

// Health check endpoint (registered once)
app.get('/api/health', (req, res) => {
  res.status(200).json({ status: 'ok', timestamp: Date.now() });
});

// Add connection keepalive
app.use((req, res, next) => {
  res.set('Connection', 'keep-alive');
  res.set('Keep-Alive', 'timeout=120');
  next();
});

// Serve static files from frontend build
app.use(express.static(frontendDist));

// Routes
app.use('/api/auth', authRoutes);
app.use('/api/users', userRoutes);
app.use('/api/crypto', cryptoRoutes);
app.use('/api/news', newsRoutes);
app.use('/api/currency', currencyRoutes);

const TRACKED_COIN_IDS = [
  'bitcoin',
  'ethereum',
  'cardano',
  'polkadot',
  'chainlink',
  'litecoin',
  'binancecoin',
  'solana',
  'dogecoin',
  'ripple',
  'avalanche-2',
  'polygon',
  'uniswap',
  'cosmos',
  'stellar',
  'filecoin',
  'aave',
  'algorand',
  'vechain',
  'hedera-hashgraph',
  'theta-token',
  'the-sandbox',
];

// Use the cryptoApi service for fetching data
const fetchCryptoData = async () => {
  try {
    console.log('🔄 Attempting to fetch crypto data from service');
    const data = await cryptoApi.getCryptoPrices(TRACKED_COIN_IDS);
    console.log(
      `✅ Crypto data fetched successfully. Got data for ${Object.keys(data).length} coins`
    );
    return data;
  } catch (error) {
    console.error('❌ Failed to fetch crypto data:', error.message);
    return {}; // Return empty object instead of null
  }
};

// Shared Socket.io polling: one interval for all connected clients
const POLL_INTERVAL_MS = 30000;
let connectedClients = 0;
let pollInterval = null;
let latestCryptoData = {};
let pollInFlight = null;

async function refreshAndBroadcastCryptoData() {
  if (pollInFlight) {
    return pollInFlight;
  }

  pollInFlight = (async () => {
    try {
      const data = await fetchCryptoData();
      latestCryptoData = data && typeof data === 'object' ? data : {};
      io.emit('cryptoData', latestCryptoData);
      console.log(`📊 Crypto data broadcast to ${connectedClients} client(s)`);
      return latestCryptoData;
    } catch (error) {
      console.log('❌ Error broadcasting crypto data:', error.message);
      io.emit('cryptoData', {});
      return {};
    } finally {
      pollInFlight = null;
    }
  })();

  return pollInFlight;
}

function startSharedPolling() {
  if (pollInterval) {
    return;
  }

  pollInterval = setInterval(() => {
    refreshAndBroadcastCryptoData();
  }, POLL_INTERVAL_MS);
  console.log('⏱️ Shared crypto polling started');
}

function stopSharedPolling() {
  if (!pollInterval) {
    return;
  }

  clearInterval(pollInterval);
  pollInterval = null;
  console.log('⏱️ Shared crypto polling stopped');
}

io.on('connection', (socket) => {
  connectedClients += 1;
  console.log(`📡 Client connected (${connectedClients} total)`);
  startSharedPolling();

  if (latestCryptoData && Object.keys(latestCryptoData).length > 0) {
    socket.emit('cryptoData', latestCryptoData);
  } else {
    refreshAndBroadcastCryptoData();
  }

  socket.on('requestRefresh', () => {
    console.log('🔄 Manual refresh requested');
    refreshAndBroadcastCryptoData();
  });

  socket.on('disconnect', () => {
    connectedClients = Math.max(0, connectedClients - 1);
    console.log(`📡 Client disconnected (${connectedClients} remaining)`);
    if (connectedClients === 0) {
      stopSharedPolling();
    }
  });
});

// SPA fallback for the built frontend. Keep API routes above this handler.
app.get('/', (req, res) => {
  const indexFile = path.join(frontendDist, 'index.html');
  res.sendFile(indexFile, (err) => {
    if (err) {
      res.send('Crypto Tracking API is running');
    }
  });
});

app.get('*', (req, res, next) => {
  if (req.path.startsWith('/api') || req.path.startsWith('/socket.io')) {
    next();
    return;
  }

  res.sendFile(path.join(frontendDist, 'index.html'), (err) => {
    if (err) {
      next();
    }
  });
});

// Start server (for local testing)
if (process.env.NODE_ENV !== 'vercel') {
  server.listen(PORT, '0.0.0.0', () => {
    console.log(`✅ Server running on port ${PORT}`);
    console.log(`🔗 API available at: http://localhost:${PORT}/api/`);
    console.log(`🌐 Frontend available at: http://localhost:${PORT}/`);
    console.log(`🔒 CORS allowlist: ${allowedOrigins.join(', ')}`);
  });
}

// Export the app for Vercel
module.exports = app;
