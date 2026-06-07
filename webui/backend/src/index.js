// GNS Web UI — Backend Entry Point (v2.0 — CasaOS Clone)
'use strict';

const express    = require('express');
const http       = require('http');
const { Server } = require('socket.io');
const cors       = require('cors');
const helmet     = require('helmet');
const morgan     = require('morgan');
const rateLimit  = require('express-rate-limit');
const path       = require('path');
const fs         = require('fs');

const app    = express();
const server = http.createServer(app);
const io     = new Server(server, {
    cors: { origin: '*', methods: ['GET', 'POST'] }
});

// ── Logging (optional file, always console) ───────────────────
const logDir = '/var/log/gns';
let morganStream = { write: (msg) => process.stdout.write(msg) }; // console fallback
try {
    if (!fs.existsSync(logDir)) fs.mkdirSync(logDir, { recursive: true });
    morganStream = fs.createWriteStream(path.join(logDir, 'access.log'), { flags: 'a' });
} catch { /* WSL or no permission, use console */ }

// ── Middleware ────────────────────────────────────────────────
app.use(helmet({ contentSecurityPolicy: false }));
app.use(cors());
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true }));
app.use(morgan('combined', { stream: morganStream }));

// Rate limiting
const apiLimiter = rateLimit({ windowMs: 15 * 60 * 1000, max: 500, standardHeaders: true, legacyHeaders: false });
app.use('/api/', apiLimiter);
const authLimiter = rateLimit({ windowMs: 15 * 60 * 1000, max: 20 });
app.use('/api/auth/', authLimiter);

// ── API Routes ────────────────────────────────────────────────
app.use('/api/auth',    require('./routes/auth'));
app.use('/api/system',  require('./routes/system'));
app.use('/api/storage', require('./routes/storage'));
app.use('/api/network', require('./routes/network'));
app.use('/api/docker',  require('./routes/docker'));
app.use('/api/users',   require('./routes/users'));
app.use('/api/shares',  require('./routes/shares'));
app.use('/api/apps',    require('./routes/apps'));    // ← App Store
app.use('/api/files',   require('./routes/files'));   // ← File Manager
app.use('/api/events',  require('./routes/events'));  // ← SSE Real-time

// ── Terminal WebSocket ────────────────────────────────────────
require('./routes/terminal')(io);

// ── Healthcheck ───────────────────────────────────────────────
app.get('/health', (req, res) => res.json({ 
    status: 'ok', 
    version: '2.0.0',
    uptime: Math.round(process.uptime()),
    timestamp: new Date().toISOString()
}));

// ── Setup check endpoint ──────────────────────────────────────
app.get('/api/setup/status', (req, res) => {
    const configPath = process.env.GNS_CONFIG || '/etc/gns/config.json';
    const configured = fs.existsSync(configPath);
    res.json({ configured });
});

// ── Serve Frontend (production build) ────────────────────────
const frontendDist = path.join(__dirname, 'public');
if (fs.existsSync(frontendDist)) {
    app.use(express.static(frontendDist));
    app.get('*', (req, res) => {
        res.sendFile(path.join(frontendDist, 'index.html'));
    });
} else {
    app.get('*', (req, res) => {
        if (req.path.startsWith('/api')) return;
        res.send(`
            <html><body style="background:#0a0015;color:#0f0;font-family:monospace;padding:40px">
            <h2>👻 GNS Backend Running!</h2>
            <p>Frontend não compilado. Rode: <code>npm run build</code> no diretório webui/frontend</p>
            <p>API disponível em <a href="/api/apps/store" style="color:#0f0">/api/apps/store</a></p>
            </body></html>
        `);
    });
}

// ── Error Handler ─────────────────────────────────────────────
app.use((err, req, res, _next) => {
    console.error('[GNS ERROR]', err.message);
    res.status(err.status || 500).json({ error: err.message || 'Internal Server Error' });
});

// ── Start ─────────────────────────────────────────────────────
const PORT = process.env.PORT || 8080;
server.listen(PORT, '0.0.0.0', () => {
    console.log(`\n  👻 GNS Web UI v2.0 rodando em http://0.0.0.0:${PORT}`);
    console.log(`  📦 App Store: http://localhost:${PORT}/api/apps/store`);
    console.log(`  📂 Files:     http://localhost:${PORT}/api/files`);
    console.log(`  📡 Events:    http://localhost:${PORT}/api/events\n`);
});
