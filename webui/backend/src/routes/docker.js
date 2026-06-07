// routes/docker.js — Gerenciamento de containers Docker
'use strict';

const router   = require('express').Router();
const auth     = require('../middleware/auth');
const Dockerode = require('dockerode');

const docker = new Dockerode({ socketPath: '/var/run/docker.sock' });

// GET /api/docker/containers
router.get('/containers', auth, async (req, res) => {
    try {
        const containers = await docker.listContainers({ all: true });
        const result = containers.map(c => ({
            id:      c.Id.substring(0, 12),
            name:    c.Names[0]?.replace('/', ''),
            image:   c.Image,
            status:  c.Status,
            state:   c.State,
            ports:   c.Ports,
            created: c.Created,
        }));
        res.json(result);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// GET /api/docker/images
router.get('/images', auth, async (req, res) => {
    try {
        const images = await docker.listImages();
        const result = images.map(i => ({
            id:   i.Id.split(':')[1]?.substring(0, 12),
            tags: i.RepoTags,
            size: i.Size,
            created: i.Created,
        }));
        res.json(result);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// POST /api/docker/containers/:id/start
router.post('/containers/:id/start', auth, async (req, res) => {
    try {
        const container = docker.getContainer(req.params.id);
        await container.start();
        res.json({ message: 'Container iniciado.' });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// POST /api/docker/containers/:id/stop
router.post('/containers/:id/stop', auth, async (req, res) => {
    try {
        const container = docker.getContainer(req.params.id);
        await container.stop();
        res.json({ message: 'Container parado.' });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// POST /api/docker/containers/:id/restart
router.post('/containers/:id/restart', auth, async (req, res) => {
    try {
        const container = docker.getContainer(req.params.id);
        await container.restart();
        res.json({ message: 'Container reiniciado.' });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// DELETE /api/docker/containers/:id
router.delete('/containers/:id', auth, async (req, res) => {
    try {
        const container = docker.getContainer(req.params.id);
        await container.remove({ force: true });
        res.json({ message: 'Container removido.' });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// GET /api/docker/containers/:id/logs
router.get('/containers/:id/logs', auth, async (req, res) => {
    try {
        const container = docker.getContainer(req.params.id);
        const logs = await container.logs({
            stdout: true, stderr: true,
            tail: 100, timestamps: true,
        });
        res.type('text').send(logs.toString());
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// GET /api/docker/stats — uso de recursos de todos os containers
router.get('/stats', auth, async (req, res) => {
    try {
        const containers = await docker.listContainers();
        const statsPromises = containers.map(async (c) => {
            const container = docker.getContainer(c.Id);
            const stats = await container.stats({ stream: false });
            const cpuDelta = stats.cpu_stats.cpu_usage.total_usage -
                             stats.precpu_stats.cpu_usage.total_usage;
            const systemDelta = stats.cpu_stats.system_cpu_usage -
                                stats.precpu_stats.system_cpu_usage;
            const cpuPercent = systemDelta > 0
                ? (cpuDelta / systemDelta) * stats.cpu_stats.online_cpus * 100
                : 0;
            const memUsed  = stats.memory_stats.usage ?? 0;
            const memLimit = stats.memory_stats.limit ?? 1;
            return {
                id:         c.Id.substring(0, 12),
                name:       c.Names[0]?.replace('/', ''),
                cpu:        Math.round(cpuPercent * 100) / 100,
                memUsed,
                memLimit,
                memPercent: Math.round((memUsed / memLimit) * 100),
            };
        });
        res.json(await Promise.all(statsPromises));
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

module.exports = router;
