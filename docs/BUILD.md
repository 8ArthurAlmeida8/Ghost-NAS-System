# Ghost NAS System (GNS) — Build Guide

## Visão Geral

O GNS é um sistema operacional NAS baseado em **Ubuntu Server 24.04 LTS** com:

- ISO bootável com instalador automático (Subiquity)
- Logo ASCII no console após login
- Script de first boot interativo (usuário/senha)
- Web UI moderna (React + Node.js) acessível em `http://<ip>:8080`
- Terminal web integrado (xterm.js)
- Gerenciamento Docker, Samba, Usuários
- Hardening de segurança completo

---

## Estrutura do Projeto

```
gns-build/
├── iso-build/          # Configuração do live-build e Makefile
├── rootfs-overlay/     # Arquivos injetados no sistema (scripts, configs)
├── webui/
│   ├── backend/        # Node.js + Express (API + Terminal WebSocket)
│   └── frontend/       # React 18 + Vite (UI)
├── systemd/            # Units systemd (.service)
└── docs/               # Esta documentação
```

---

## Pré-requisitos (no Ubuntu/Debian)

```bash
sudo apt install live-build squashfs-tools xorriso \
                 grub-pc-bin grub-efi-amd64-bin
```

---

## Build do ISO

```bash
cd iso-build/

# Instalar dependências
make install-deps

# Buildar o ISO completo
make build-iso

# Testar em VM com QEMU
make test-vm
```

O ISO será gerado em `ghost-nas-system-YYYYMMDD-amd64.iso`.

---

## Desenvolvimento da Web UI

### Backend

```bash
cd webui/backend
npm install
npm run dev       # Porta 8080
```

### Frontend

```bash
cd webui/frontend
npm install
npm run dev       # Porta 3000 (proxy → :8080)
```

Abra `http://localhost:3000` no navegador.

---

## Deploy no NAS (após instalar o ISO)

```bash
# Copiar webui para o servidor
scp -r webui/ admin@ghost-nas:/opt/gns/webui

# No servidor NAS
cd /opt/gns/webui/backend  && npm install --production
cd /opt/gns/webui/frontend && npm install && npm run build
cp -r dist/ ../backend/frontend/dist

# Reiniciar serviço
systemctl restart gns-webui
```

---

## Acesso

| Serviço | Endereço |
|---------|----------|
| Web UI | `http://ghost-nas.local:8080` |
| SSH | `ssh admin@ghost-nas.local` |
| Samba | `\\ghost-nas\NAS-Share` (Windows) |
| mDNS | `ping ghost-nas.local` |

---

## Mapeamento de Drive no Windows

```cmd
net use Z: \\ghost-nas\NAS-Share
# ou share privado com autenticação:
net use Z: \\ghost-nas\NAS-Private /user:seu-usuario
```

---

## Segurança

- SSH: root desabilitado, máx. 3 tentativas
- Firewall: UFW ativo (portas 22, 8080, 445 na LAN)
- Fail2ban: proteção SSH + Web UI + Samba
- Docker: sem exposição TCP do socket
- Web UI: JWT 24h + rate limiting

---

## Checklist de Testes

```
[ ] Boot BIOS/UEFI em VM
[ ] ASCII art no console
[ ] First boot: cria usuário/senha
[ ] Web UI: login + dashboard
[ ] Samba: visível no Windows
[ ] Terminal web: bash funcional
[ ] Docker: start/stop de container
[ ] UFW: ufw status verbose
[ ] Fail2ban: fail2ban-client status
```
