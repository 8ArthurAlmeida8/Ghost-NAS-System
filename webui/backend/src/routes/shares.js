// routes/shares.js — Gerenciamento de shares Samba
'use strict';

const router    = require('express').Router();
const auth      = require('../middleware/auth');
const fs        = require('fs');
const path      = require('path');
const { exec }  = require('child_process');
const { promisify } = require('util');
const execAsync = promisify(exec);

const SHARES_BASE  = '/data/shares';
const SAMBA_CONF   = '/etc/samba/smb.conf';

// GET /api/shares — lista os shares atuais
router.get('/', auth, async (req, res) => {
    try {
        const entries = fs.readdirSync(SHARES_BASE, { withFileTypes: true });
        const shares = entries
            .filter(e => e.isDirectory())
            .map(e => {
                const fullPath = path.join(SHARES_BASE, e.name);
                const stat     = fs.statSync(fullPath);
                const { stdout } = require('child_process')
                    .execSync(`du -sb "${fullPath}" 2>/dev/null || echo "0"`)
                    .toString().trim().split(/\s+/);
                return {
                    name:    e.name,
                    path:    fullPath,
                    size:    parseInt(stdout) || 0,
                    created: stat.birthtime,
                };
            });
        res.json(shares);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// POST /api/shares — cria novo share
router.post('/', auth, async (req, res) => {
    const { name, isPublic = true } = req.body;

    if (!name || !/^[a-zA-Z0-9_-]+$/.test(name)) {
        return res.status(400).json({ error: 'Nome de share inválido.' });
    }

    const sharePath = path.join(SHARES_BASE, name);

    if (fs.existsSync(sharePath)) {
        return res.status(409).json({ error: 'Share já existe.' });
    }

    try {
        fs.mkdirSync(sharePath, { recursive: true });
        fs.chmodSync(sharePath, isPublic ? 0o777 : 0o770);

        // Append ao smb.conf
        const shareBlock = `
[${name}]
   comment = GNS Share — ${name}
   path = ${sharePath}
   browseable = yes
   read only = no
   guest ok = ${isPublic ? 'yes' : 'no'}
   ${isPublic ? '' : 'valid users = @gns-users'}
   create mask = 0664
   directory mask = 0775
`;
        fs.appendFileSync(SAMBA_CONF, shareBlock);
        await execAsync('systemctl reload smbd');

        res.status(201).json({ message: `Share '${name}' criado em ${sharePath}` });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// DELETE /api/shares/:name — remove share do Samba (não apaga arquivos)
router.delete('/:name', auth, async (req, res) => {
    const { name } = req.params;

    // Proteger shares padrão
    if (name === 'public' || name === 'private') {
        return res.status(403).json({ error: 'Não é possível remover os shares padrão.' });
    }

    try {
        // Remover bloco do smb.conf
        let conf = fs.readFileSync(SAMBA_CONF, 'utf8');
        const regex = new RegExp(`\\[${name}\\][^\\[]*`, 'gs');
        conf = conf.replace(regex, '');
        fs.writeFileSync(SAMBA_CONF, conf);
        await execAsync('systemctl reload smbd');

        res.json({ message: `Share '${name}' removido do Samba. Arquivos preservados.` });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

module.exports = router;
