// routes/storage.js — Discos, uso, temperatura HDD/SSD
'use strict';

const router    = require('express').Router();
const auth      = require('../middleware/auth');
const si        = require('systeminformation');
const { exec }  = require('child_process');
const { promisify } = require('util');
const execAsync = promisify(exec);

// GET /api/storage/disks — lista todos os filesystems montados
router.get('/disks', auth, async (req, res) => {
    try {
        const [fsSizes, fsStats, blockDevices] = await Promise.all([
            si.fsSize(),
            si.fsStats(),
            si.blockDevices(),
        ]);

        const disks = fsSizes
            .filter(d => d.mount && !d.mount.startsWith('/sys') && !d.mount.startsWith('/proc'))
            .map(d => ({
                mount:      d.mount,
                type:       d.type,
                size:       d.size,
                used:       d.used,
                available:  d.size - d.used,
                percent:    Math.round((d.used / d.size) * 100) || 0,
                device:     d.fs,
            }));

        res.json(disks);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// GET /api/storage/hdd-temp — temperatura dos HDs via hddtemp
router.get('/hdd-temp', auth, async (req, res) => {
    try {
        const diskLayout = await si.diskLayout();
        const temps = diskLayout.map(d => ({
            device:  d.device,
            name:    d.name,
            type:    d.type,
            size:    d.size,
            celsius: d.temperature ?? null,
        }));
        res.json(temps);
    } catch (err) {
        // Fallback via hddtemp CLI
        try {
            const { stdout } = await execAsync('hddtemp -n /dev/sd? 2>/dev/null || echo ""');
            const temps = stdout.trim().split('\n')
                .filter(Boolean)
                .map((line, i) => ({
                    device:  `/dev/sd${String.fromCharCode(97 + i)}`,
                    celsius: parseFloat(line) || null,
                }));
            res.json(temps);
        } catch {
            res.json([]);
        }
    }
});

// GET /api/storage/io — I/O dos discos em tempo real
router.get('/io', auth, async (req, res) => {
    try {
        const stats = await si.fsStats();
        res.json({
            readSpeed:  stats.rx_sec ?? 0,
            writeSpeed: stats.wx_sec ?? 0,
            reads:      stats.rx     ?? 0,
            writes:     stats.wx     ?? 0,
        });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

module.exports = router;
