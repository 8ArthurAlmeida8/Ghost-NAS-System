// routes/system.js — CPU, RAM, Temperatura, Uptime
'use strict';

const router    = require('express').Router();
const auth      = require('../middleware/auth');
const si        = require('systeminformation');
const { exec }  = require('child_process');
const { promisify } = require('util');
const execAsync = promisify(exec);

// GET /api/system/info — snapshot completo do sistema
router.get('/info', auth, async (req, res) => {
    try {
        const [cpu, mem, time, osInfo, temp] = await Promise.all([
            si.currentLoad(),
            si.mem(),
            si.time(),
            si.osInfo(),
            si.cpuTemperature(),
        ]);

        res.json({
            cpu: {
                usage:       Math.round(cpu.currentLoad),
                cores:       cpu.cpus.length,
                perCore:     cpu.cpus.map(c => Math.round(c.load)),
            },
            memory: {
                total:       mem.total,
                used:        mem.used,
                free:        mem.free,
                percent:     Math.round((mem.used / mem.total) * 100),
            },
            temperature: {
                cpu:         temp.main ?? 0,
                cores:       temp.cores ?? [],
            },
            uptime:      time.uptime,
            os:          `${osInfo.distro} ${osInfo.release}`,
            hostname:    osInfo.hostname,
        });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// GET /api/system/cpu-history — últimas leituras (mantidas em memória)
const CPU_HISTORY_MAX = 60;
const cpuHistory = [];

setInterval(async () => {
    try {
        const load = await si.currentLoad();
        cpuHistory.push({
            ts:    Date.now(),
            value: Math.round(load.currentLoad),
        });
        if (cpuHistory.length > CPU_HISTORY_MAX) cpuHistory.shift();
    } catch { /* silently ignore */ }
}, 2000);

router.get('/cpu-history', auth, (req, res) => {
    res.json(cpuHistory);
});

// POST /api/system/reboot  (admin only)
router.post('/reboot', auth, async (req, res) => {
    if (req.user.role !== 'admin') {
        return res.status(403).json({ error: 'Permissão negada.' });
    }
    res.json({ message: 'Reiniciando em 3 segundos...' });
    setTimeout(() => execAsync('systemctl reboot').catch(() => {}), 3000);
});

// POST /api/system/shutdown  (admin only)
router.post('/shutdown', auth, async (req, res) => {
    if (req.user.role !== 'admin') {
        return res.status(403).json({ error: 'Permissão negada.' });
    }
    res.json({ message: 'Desligando em 3 segundos...' });
    setTimeout(() => execAsync('systemctl poweroff').catch(() => {}), 3000);
});

module.exports = router;
