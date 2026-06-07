// routes/auth.js — Login / JWT
'use strict';

const router  = require('express').Router();
const jwt     = require('jsonwebtoken');
const bcrypt  = require('bcryptjs');
const crypto  = require('crypto');
const fs      = require('fs');

const CONFIG_PATH = process.env.GNS_CONFIG || '/etc/gns/config.json';
const JWT_SECRET  = process.env.JWT_SECRET  || crypto.randomBytes(32).toString('hex');
const JWT_EXPIRE  = '24h';

function loadConfig() {
    try {
        return JSON.parse(fs.readFileSync(CONFIG_PATH, 'utf8'));
    } catch {
        return null;
    }
}

// POST /api/auth/login
router.post('/login', async (req, res) => {
    const { username, password } = req.body;

    if (!username || !password) {
        return res.status(400).json({ error: 'Usuário e senha são obrigatórios.' });
    }

    const config = loadConfig();
    if (!config) {
        return res.status(503).json({ error: 'Sistema não configurado. Conclua o first boot.' });
    }

    if (username !== config.admin_user) {
        return res.status(401).json({ error: 'Credenciais inválidas.' });
    }

    // Verifica hash SHA-256 (gerado no first boot)
    const hash = crypto.createHash('sha256').update(password).digest('hex');
    if (hash !== config.admin_hash) {
        return res.status(401).json({ error: 'Credenciais inválidas.' });
    }

    const token = jwt.sign(
        { user: username, role: 'admin' },
        JWT_SECRET,
        { expiresIn: JWT_EXPIRE }
    );

    res.json({ token, user: username, role: 'admin' });
});

// POST /api/auth/verify
router.post('/verify', (req, res) => {
    const authHeader = req.headers.authorization;
    if (!authHeader) return res.status(401).json({ valid: false });

    const token = authHeader.split(' ')[1];
    try {
        const decoded = jwt.verify(token, JWT_SECRET);
        res.json({ valid: true, user: decoded.user, role: decoded.role });
    } catch {
        res.status(401).json({ valid: false });
    }
});

module.exports = router;
module.exports.JWT_SECRET = JWT_SECRET;
