// routes/network.js — Interfaces, tráfego, velocidade
'use strict';

const router = require('express').Router();
const auth   = require('../middleware/auth');
const si     = require('systeminformation');

// GET /api/network/interfaces
router.get('/interfaces', auth, async (req, res) => {
    try {
        const [ifaces, stats] = await Promise.all([
            si.networkInterfaces(),
            si.networkStats(),
        ]);

        const statsMap = {};
        stats.forEach(s => { statsMap[s.iface] = s; });

        const result = ifaces
            .filter(i => !i.internal)
            .map(i => ({
                name:       i.iface,
                ip4:        i.ip4,
                ip6:        i.ip6,
                mac:        i.mac,
                speed:      i.speed,
                type:       i.type,
                operstate:  i.operstate,
                rx_sec:     statsMap[i.iface]?.rx_sec  ?? 0,
                tx_sec:     statsMap[i.iface]?.tx_sec  ?? 0,
                rx_bytes:   statsMap[i.iface]?.rx_bytes ?? 0,
                tx_bytes:   statsMap[i.iface]?.tx_bytes ?? 0,
            }));

        res.json(result);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// GET /api/network/traffic — snapshot de tráfego em tempo real
router.get('/traffic', auth, async (req, res) => {
    try {
        const stats = await si.networkStats();
        const primary = stats.find(s => !s.iface.startsWith('lo')) || stats[0];
        res.json({
            iface:   primary?.iface,
            rx_sec:  primary?.rx_sec  ?? 0,
            tx_sec:  primary?.tx_sec  ?? 0,
            rx_bytes: primary?.rx_bytes ?? 0,
            tx_bytes: primary?.tx_bytes ?? 0,
        });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// GET /api/network/connections — conexões TCP ativas
router.get('/connections', auth, async (req, res) => {
    try {
        const conns = await si.networkConnections();
        const active = conns
            .filter(c => c.state === 'ESTABLISHED')
            .slice(0, 50)
            .map(c => ({
                protocol: c.protocol,
                localPort:  c.localPort,
                peerAddr:   c.peerAddress,
                peerPort:   c.peerPort,
                pid:        c.pid,
            }));
        res.json(active);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

module.exports = router;
