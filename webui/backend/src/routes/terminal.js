// routes/terminal.js — Terminal web via xterm.js + node-pty + Socket.IO
'use strict';

const pty = require('node-pty');
const jwt = require('jsonwebtoken');
const { JWT_SECRET } = require('./auth');

module.exports = function registerTerminal(io) {
    const ns = io.of('/terminal');

    ns.use((socket, next) => {
        // Autenticação via token no handshake
        const token = socket.handshake.auth?.token;
        if (!token) return next(new Error('Autenticação necessária.'));
        try {
            socket.user = jwt.verify(token, JWT_SECRET);
            next();
        } catch {
            next(new Error('Token inválido.'));
        }
    });

    ns.on('connection', (socket) => {
        console.log(`[GNS Terminal] Sessão iniciada: ${socket.user.user}`);

        // Spawn shell como o usuário autenticado (não root)
        const shell = pty.spawn('login', ['-f', socket.user.user], {
            name:  'xterm-256color',
            cols:   socket.handshake.query.cols  ? parseInt(socket.handshake.query.cols)  : 80,
            rows:   socket.handshake.query.rows  ? parseInt(socket.handshake.query.rows)  : 30,
            cwd:   `/home/${socket.user.user}`,
            env:   {
                ...process.env,
                TERM:     'xterm-256color',
                HOME:     `/home/${socket.user.user}`,
                USER:     socket.user.user,
                LANG:     'pt_BR.UTF-8',
                SHELL:    '/bin/bash',
            },
        });

        // Shell → cliente
        shell.onData((data) => socket.emit('output', data));

        // Saída do processo
        shell.onExit(({ exitCode }) => {
            console.log(`[GNS Terminal] Sessão encerrada: ${socket.user.user} (exit ${exitCode})`);
            socket.emit('exit', exitCode);
            socket.disconnect();
        });

        // Cliente → shell
        socket.on('input', (data) => {
            if (typeof data === 'string') shell.write(data);
        });

        // Redimensionamento do terminal
        socket.on('resize', ({ cols, rows }) => {
            if (cols > 0 && rows > 0) {
                shell.resize(Math.min(cols, 300), Math.min(rows, 100));
            }
        });

        // Desconexão
        socket.on('disconnect', () => {
            console.log(`[GNS Terminal] Cliente desconectou: ${socket.user.user}`);
            try { shell.kill(); } catch { /* já encerrado */ }
        });
    });
};
