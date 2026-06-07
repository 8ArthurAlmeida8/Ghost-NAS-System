// routes/apps.js — GNS App Store API
'use strict';

const express = require('express');
const router  = express.Router();
const { exec } = require('child_process');
const path  = require('path');
const fs    = require('fs');

const CATALOG_PATH   = process.env.GNS_APPSTORE_PATH || '/opt/gns/app-store';
const CATALOG_FILE   = path.join(CATALOG_PATH, 'catalog.json');
const APPS_DIR       = path.join(CATALOG_PATH, 'apps');

// ── GET /api/apps/store ───────────────────────────────────────────────────────
router.get('/store', (req, res) => {
    try {
        if (!fs.existsSync(CATALOG_FILE)) {
            return res.json([]);
        }
        const catalog = JSON.parse(fs.readFileSync(CATALOG_FILE, 'utf8'));
        res.json(catalog);
    } catch (err) {
        res.status(500).json({ error: 'Erro ao ler catálogo: ' + err.message });
    }
});

// ── GET /api/apps/installed ───────────────────────────────────────────────────
router.get('/installed', (req, res) => {
    exec(
        `docker ps --filter "label=gns.app=true" --format '{"id":"{{.ID}}","name":"{{.Label "gns.app.name"}}","appId":"{{.Label "gns.app.id"}}","status":"{{.Status}}","image":"{{.Image}}"}'`,
        (err, stdout) => {
            if (err) return res.json([]);
            const apps = stdout.trim().split('\n')
                .filter(Boolean)
                .map(line => { try { return JSON.parse(line); } catch { return null; } })
                .filter(Boolean);
            res.json(apps);
        }
    );
});

// ── POST /api/apps/install ────────────────────────────────────────────────────
router.post('/install', (req, res) => {
    const { appId } = req.body;
    if (!appId) return res.status(400).json({ error: 'appId é obrigatório' });

    const composeFile = path.join(APPS_DIR, appId, 'docker-compose.yml');
    if (!fs.existsSync(composeFile)) {
        return res.status(404).json({ error: `App '${appId}' não encontrado no catálogo` });
    }

    const appDir = path.join(APPS_DIR, appId);

    // Respond immediately, install runs in background
    res.json({ message: `Instalando ${appId}...`, appId });

    // Emit SSE progress events
    const { emitEvent } = require('./events');
    emitEvent('app:progress', { appId, status: 'installing', message: 'Baixando imagem Docker...' });

    exec(`docker compose up -d`, { cwd: appDir }, (err, stdout, stderr) => {
        if (err) {
            emitEvent('app:error', { appId, message: stderr || err.message });
        } else {
            emitEvent('app:installed', { appId, message: `${appId} instalado com sucesso!` });
        }
    });
});

// ── DELETE /api/apps/:appId ───────────────────────────────────────────────────
router.delete('/:appId', (req, res) => {
    const { appId } = req.params;
    const appDir = path.join(APPS_DIR, appId);

    if (!fs.existsSync(path.join(appDir, 'docker-compose.yml'))) {
        return res.status(404).json({ error: 'App não encontrado' });
    }

    res.json({ message: `Removendo ${appId}...` });

    const { emitEvent } = require('./events');
    exec(`docker compose down`, { cwd: appDir }, (err) => {
        if (err) {
            emitEvent('app:error', { appId, message: `Erro ao remover ${appId}` });
        } else {
            emitEvent('app:removed', { appId, message: `${appId} removido com sucesso!` });
        }
    });
});

// ── GET /api/apps/:appId/status ───────────────────────────────────────────────
router.get('/:appId/status', (req, res) => {
    const { appId } = req.params;
    exec(
        `docker ps --filter "label=gns.app.id=${appId}" --format "{{.Status}}"`,
        (err, stdout) => {
            const status = stdout.trim();
            res.json({ appId, running: !!status, status: status || 'stopped' });
        }
    );
});

module.exports = router;
