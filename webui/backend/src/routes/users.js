// routes/users.js — Gerenciamento de usuários do sistema
'use strict';

const router    = require('express').Router();
const auth      = require('../middleware/auth');
const crypto    = require('crypto');
const fs        = require('fs');
const { exec }  = require('child_process');
const { promisify } = require('util');
const execAsync = promisify(exec);

const CONFIG_PATH = process.env.GNS_CONFIG || '/etc/gns/config.json';

function loadConfig() {
    return JSON.parse(fs.readFileSync(CONFIG_PATH, 'utf8'));
}
function saveConfig(cfg) {
    fs.writeFileSync(CONFIG_PATH, JSON.stringify(cfg, null, 2), { mode: 0o600 });
}

// GET /api/users — lista usuários do sistema (grupo gns-users)
router.get('/', auth, async (req, res) => {
    try {
        const { stdout } = await execAsync(
            "getent passwd | awk -F: '$3 >= 1000 && $1 != \"nobody\" {print $1\"|\"$5\"|\"$6}'"
        );
        const users = stdout.trim().split('\n')
            .filter(Boolean)
            .map(line => {
                const [username, fullname, home] = line.split('|');
                return { username, fullname: fullname || '', home };
            });
        res.json(users);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// POST /api/users — cria novo usuário
router.post('/', auth, async (req, res) => {
    const { username, password, groups = [] } = req.body;

    if (!username || !password) {
        return res.status(400).json({ error: 'username e password são obrigatórios.' });
    }
    if (!/^[a-z_][a-z0-9_-]{2,31}$/.test(username)) {
        return res.status(400).json({ error: 'Nome de usuário inválido.' });
    }
    if (password.length < 8) {
        return res.status(400).json({ error: 'Senha deve ter ao menos 8 caracteres.' });
    }

    try {
        await execAsync(`useradd -m -s /bin/bash ${username}`);
        await execAsync(`echo "${username}:${password}" | chpasswd`);
        await execAsync(`usermod -aG gns-users ${username}`);

        for (const group of groups) {
            await execAsync(`usermod -aG ${group} ${username}`).catch(() => {});
        }

        // Adicionar ao Samba
        await execAsync(
            `(echo "${password}"; echo "${password}") | smbpasswd -a ${username} -s`
        ).catch(() => {});

        res.status(201).json({ message: `Usuário '${username}' criado com sucesso.` });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// PUT /api/users/:username/password — altera senha
router.put('/:username/password', auth, async (req, res) => {
    const { username } = req.params;
    const { password } = req.body;

    if (!password || password.length < 8) {
        return res.status(400).json({ error: 'Senha inválida (mín. 8 chars).' });
    }

    try {
        await execAsync(`echo "${username}:${password}" | chpasswd`);
        await execAsync(
            `(echo "${password}"; echo "${password}") | smbpasswd -a ${username} -s`
        ).catch(() => {});

        // Se for o admin, atualiza o config.json
        const config = loadConfig();
        if (username === config.admin_user) {
            config.admin_hash = crypto.createHash('sha256').update(password).digest('hex');
            saveConfig(config);
        }

        res.json({ message: 'Senha alterada com sucesso.' });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// DELETE /api/users/:username
router.delete('/:username', auth, async (req, res) => {
    const { username } = req.params;
    const config = loadConfig();

    if (username === config.admin_user) {
        return res.status(403).json({ error: 'Não é possível remover o usuário admin principal.' });
    }

    try {
        await execAsync(`smbpasswd -x ${username}`).catch(() => {});
        await execAsync(`userdel -r ${username}`);
        res.json({ message: `Usuário '${username}' removido.` });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

module.exports = router;
