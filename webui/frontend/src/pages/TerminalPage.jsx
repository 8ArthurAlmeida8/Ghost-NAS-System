// pages/TerminalPage.jsx — Terminal web com xterm.js + Socket.IO
import React, { useEffect, useRef } from 'react';
import { Terminal } from '@xterm/xterm';
import { FitAddon } from '@xterm/addon-fit';
import { WebLinksAddon } from '@xterm/addon-web-links';
import { io } from 'socket.io-client';
import { useAuthStore } from '../store/auth';
import '@xterm/xterm/css/xterm.css';

export default function TerminalPage() {
  const termRef    = useRef(null);
  const xtermRef   = useRef(null);
  const socketRef  = useRef(null);
  const fitAddon   = useRef(new FitAddon());
  const { token }  = useAuthStore();

  useEffect(() => {
    if (!termRef.current) return;

    // Inicializar xterm.js
    const term = new Terminal({
      theme: {
        background:  '#0a0e17',
        foreground:  '#e2e8f0',
        cursor:      '#63b3ed',
        cursorAccent:'#0a0e17',
        black:       '#1a202c',
        red:         '#fc8181',
        green:       '#68d391',
        yellow:      '#f6ad55',
        blue:        '#63b3ed',
        magenta:     '#9f7aea',
        cyan:        '#76e4f7',
        white:       '#e2e8f0',
        brightBlack: '#4a5568',
        brightBlue:  '#90cdf4',
      },
      fontFamily:   "'JetBrains Mono', 'Cascadia Code', monospace",
      fontSize:     14,
      lineHeight:   1.4,
      cursorBlink:  true,
      cursorStyle:  'block',
      scrollback:   2000,
      allowProposedApi: true,
    });

    term.loadAddon(fitAddon.current);
    term.loadAddon(new WebLinksAddon());
    term.open(termRef.current);
    fitAddon.current.fit();
    xtermRef.current = term;

    // Conectar ao backend via Socket.IO
    const socket = io('/terminal', {
      auth:  { token },
      query: { cols: term.cols, rows: term.rows },
    });
    socketRef.current = socket;

    socket.on('connect', () => {
      term.writeln('\x1b[1;36m  ██████╗ ███╗   ██╗███████╗\x1b[0m');
      term.writeln('\x1b[1;36m ██╔════╝ ████╗  ██║██╔════╝\x1b[0m');
      term.writeln('\x1b[1;36m ██║  ███╗██╔██╗ ██║███████╗\x1b[0m');
      term.writeln('\x1b[1;36m ██║   ██║██║╚██╗██║╚════██║\x1b[0m');
      term.writeln('\x1b[1;36m ╚██████╔╝██║ ╚████║███████║\x1b[0m');
      term.writeln('\x1b[1;36m  ╚═════╝ ╚═╝  ╚═══╝╚══════╝\x1b[0m');
      term.writeln('');
      term.writeln('\x1b[90m  Ghost NAS System Terminal — Sessão ativa\x1b[0m');
      term.writeln('');
    });

    socket.on('output', data => term.write(data));
    socket.on('exit',   code => {
      term.writeln(`\r\n\x1b[90m[Sessão encerrada — código ${code}]\x1b[0m`);
    });
    socket.on('connect_error', err => {
      term.writeln(`\r\n\x1b[31m[Erro de conexão: ${err.message}]\x1b[0m`);
    });

    term.onData(data => socket.emit('input', data));
    term.onResize(({ cols, rows }) => socket.emit('resize', { cols, rows }));

    // Fit on window resize
    const resizeObserver = new ResizeObserver(() => {
      fitAddon.current.fit();
    });
    if (termRef.current.parentElement) {
      resizeObserver.observe(termRef.current.parentElement);
    }

    return () => {
      socket.disconnect();
      term.dispose();
      resizeObserver.disconnect();
    };
  }, [token]);

  return (
    <div>
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1>Terminal</h1>
          <p className="text-sm text-muted mt-2">Sessão de terminal interativa no servidor GNS</p>
        </div>
        <span className="badge badge-green">● Conectado</span>
      </div>

      <div className="terminal-wrap">
        <div className="terminal-titlebar">
          <div className="terminal-dots">
            <div className="terminal-dot" style={{ background: '#fc8181' }} />
            <div className="terminal-dot" style={{ background: '#f6ad55' }} />
            <div className="terminal-dot" style={{ background: '#68d391' }} />
          </div>
          <span>ghost-nas — bash</span>
        </div>
        <div id="xterm-container" ref={termRef} style={{ minHeight: '500px' }} />
      </div>
    </div>
  );
}
