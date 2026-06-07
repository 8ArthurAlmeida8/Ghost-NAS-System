// routes/files.js — GNS File Manager API
'use strict';

const express = require('express');
const router  = express.Router();
const fs      = require('fs');
const path    = require('path');

const BASE_PATH = process.env.GNS_DATA_PATH || '/opt/gns/data';

function safePath(reqPath) {
    // Prevent path traversal
    const resolved = path.resolve(BASE_PATH, (reqPath || '').replace(/^\/+/, ''));
    if (!resolved.startsWith(BASE_PATH)) throw new Error('Caminho inválido');
    return resolved;
}

function formatSize(bytes) {
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1048576) return `${(bytes / 1024).toFixed(1)} KB`;
    if (bytes < 1073741824) return `${(bytes / 1048576).toFixed(1)} MB`;
    return `${(bytes / 1073741824).toFixed(2)} GB`;
}

// ── GET /api/files?path=/ ─────────────────────────────────────────────────────
router.get('/', (req, res) => {
    try {
        const target = safePath(req.query.path || '/');
        if (!fs.existsSync(target)) return res.status(404).json({ error: 'Caminho não encontrado' });

        const stat = fs.statSync(target);
        if (!stat.isDirectory()) return res.status(400).json({ error: 'Não é um diretório' });

        const items = fs.readdirSync(target).map(name => {
            const fullPath = path.join(target, name);
            try {
                const s = fs.statSync(fullPath);
                return {
                    name,
                    type: s.isDirectory() ? 'directory' : 'file',
                    size: s.isDirectory() ? null : s.size,
                    sizeFormatted: s.isDirectory() ? null : formatSize(s.size),
                    modified: s.mtime.toISOString(),
                    path: path.relative(BASE_PATH, fullPath)
                };
            } catch { return null; }
        }).filter(Boolean).sort((a, b) => {
            if (a.type === b.type) return a.name.localeCompare(b.name);
            return a.type === 'directory' ? -1 : 1;
        });

        res.json({
            path: path.relative(BASE_PATH, target) || '/',
            items
        });
    } catch (err) {
        res.status(400).json({ error: err.message });
    }
});

// ── GET /api/files/download?path=... ──────────────────────────────────────────
router.get('/download', (req, res) => {
    try {
        const target = safePath(req.query.path || '');
        if (!fs.existsSync(target)) return res.status(404).json({ error: 'Arquivo não encontrado' });
        res.download(target);
    } catch (err) {
        res.status(400).json({ error: err.message });
    }
});

// ── POST /api/files/upload?path=... ──────────────────────────────────────────
router.post('/upload', (req, res) => {
    try {
        const targetDir = safePath(req.query.path || '/');
        if (!fs.existsSync(targetDir)) fs.mkdirSync(targetDir, { recursive: true });

        // Use multer for file handling
        const multer = require('multer');
        const upload = multer({
            storage: multer.diskStorage({
                destination: (req, file, cb) => cb(null, targetDir),
                filename:    (req, file, cb) => cb(null, file.originalname)
            })
        }).single('file');

        upload(req, res, (err) => {
            if (err) return res.status(500).json({ error: err.message });
            res.json({ message: 'Upload concluído', file: req.file?.originalname });
        });
    } catch (err) {
        res.status(400).json({ error: err.message });
    }
});

// ── DELETE /api/files?path=... ────────────────────────────────────────────────
router.delete('/', (req, res) => {
    try {
        const target = safePath(req.query.path || '');
        if (!fs.existsSync(target)) return res.status(404).json({ error: 'Não encontrado' });

        const stat = fs.statSync(target);
        if (stat.isDirectory()) {
            fs.rmSync(target, { recursive: true, force: true });
        } else {
            fs.unlinkSync(target);
        }
        res.json({ message: 'Removido com sucesso' });
    } catch (err) {
        res.status(400).json({ error: err.message });
    }
});

// ── POST /api/files/mkdir ─────────────────────────────────────────────────────
router.post('/mkdir', (req, res) => {
    try {
        const target = safePath(req.body.path || '');
        fs.mkdirSync(target, { recursive: true });
        res.json({ message: 'Pasta criada' });
    } catch (err) {
        res.status(400).json({ error: err.message });
    }
});

// ── PUT /api/files/rename ─────────────────────────────────────────────────────
router.put('/rename', (req, res) => {
    try {
        const from = safePath(req.body.from || '');
        const to   = safePath(req.body.to   || '');
        if (!fs.existsSync(from)) return res.status(404).json({ error: 'Arquivo não encontrado' });
        fs.renameSync(from, to);
        res.json({ message: 'Renomeado com sucesso' });
    } catch (err) {
        res.status(400).json({ error: err.message });
    }
});

module.exports = router;
