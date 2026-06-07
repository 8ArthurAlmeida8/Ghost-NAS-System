// routes/events.js — GNS SSE (Server-Sent Events)
'use strict';

const express = require('express');
const router  = express.Router();

// Set of active SSE clients
const clients = new Set();

// ── Emit event to ALL connected clients ──────────────────────────────────────
function emitEvent(event, data) {
    const payload = `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`;
    for (const client of clients) {
        try { client.write(payload); } catch { clients.delete(client); }
    }
}

// ── GET /api/events ───────────────────────────────────────────────────────────
router.get('/', (req, res) => {
    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.flushHeaders();

    // Send initial connection confirmation
    res.write(`event: connected\ndata: ${JSON.stringify({ message: 'GNS SSE conectado' })}\n\n`);

    clients.add(res);

    // Keep alive ping every 30s
    const ping = setInterval(() => {
        try { res.write(`:ping\n\n`); } catch { clearInterval(ping); }
    }, 30000);

    req.on('close', () => {
        clients.delete(res);
        clearInterval(ping);
    });
});

// ── Periodic system stats broadcast ──────────────────────────────────────────
let statsInterval = null;
function startStatsEmitter() {
    if (statsInterval) return;
    try {
        const si = require('systeminformation');
        statsInterval = setInterval(async () => {
            if (clients.size === 0) return;
            try {
                const [cpu, mem, disk] = await Promise.all([
                    si.currentLoad(),
                    si.mem(),
                    si.fsSize()
                ]);
                emitEvent('system:stats', {
                    cpu: Math.round(cpu.currentLoad),
                    ram: {
                        used: Math.round(mem.active / 1024 / 1024),
                        total: Math.round(mem.total / 1024 / 1024)
                    },
                    disk: disk.slice(0, 3).map(d => ({
                        fs: d.fs,
                        used: Math.round(d.used / 1024 / 1024 / 1024 * 10) / 10,
                        size: Math.round(d.size / 1024 / 1024 / 1024 * 10) / 10
                    }))
                });
            } catch { /* ignore */ }
        }, 3000);
    } catch { /* systeminformation not installed */ }
}
startStatsEmitter();

module.exports = router;
module.exports.emitEvent = emitEvent;
