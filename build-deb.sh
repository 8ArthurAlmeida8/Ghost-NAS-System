#!/bin/bash
# ==============================================================================
#   Ghost NAS System (GNS) — Debian Package (.deb) Builder
#   Este script compila a Web UI e empacota tudo em um arquivo .deb portátil
#   que pode ser instalado em qualquer Ubuntu/Xubuntu/Debian existente.
#   Requisito: Rodar em uma máquina Linux (ou WSL2) como root.
# ==============================================================================

set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
WORK_DIR="/root/gns-deb-builder"
PKG_DIR="${WORK_DIR}/gns-package"
DEB_OUTPUT="/root/gns.deb"

function step() {
    local pct=$1
    local msg=$2
    echo -e "\n\033[1;36m==============================================================================\033[0m"
    echo -e "\033[1;32m  [ PROGRESSO: ${pct}% ] - ${msg}\033[0m"
    echo -e "\033[1;36m==============================================================================\033[0m\n"
}

step 10 "PREPARANDO DIRETÓRIOS DO PACOTE DEB"
rm -rf "$WORK_DIR"
mkdir -p "$PKG_DIR/DEBIAN"
mkdir -p "$PKG_DIR/opt/gns/webui"
mkdir -p "$PKG_DIR/etc/systemd/system"
mkdir -p "$PKG_DIR/usr/share/gns/scripts"
mkdir -p "$PKG_DIR/usr/share/gns/ascii"
mkdir -p "$PKG_DIR/usr/local/bin"
mkdir -p "$PKG_DIR/etc/update-motd.d"
mkdir -p "$PKG_DIR/etc/fail2ban/jail.d"

step 30 "COMPILANDO A INTERFACE WEB DO GHOST NAS"
# Instala dependências e compila no próprio host
cd "$SCRIPT_DIR/webui/backend"
npm install --production

cd "$SCRIPT_DIR/webui/frontend"
npm install
npm run build
mkdir -p ../backend/src/public
cp -r dist/* ../backend/src/public/

# Copia a Web UI compilada para a estrutura do pacote
cp -r "$SCRIPT_DIR/webui/backend" "$PKG_DIR/opt/gns/webui/"

step 50 "COPIANDO SCRIPTS, SERVIÇOS E ARQUIVOS DE SISTEMA"
# Copia scripts do overlay
cp -r "$SCRIPT_DIR/rootfs-overlay/usr/share/gns/scripts/"* "$PKG_DIR/usr/share/gns/scripts/"
cp -r "$SCRIPT_DIR/rootfs-overlay/etc/update-motd.d/"* "$PKG_DIR/etc/update-motd.d/"
cp -r "$SCRIPT_DIR/rootfs-overlay/etc/fail2ban/jail.d/"* "$PKG_DIR/etc/fail2ban/jail.d/"

# Copia o comando gns CLI (start, stop, setup, status, logs)
cp "$SCRIPT_DIR/rootfs-overlay/usr/local/bin/gns" "$PKG_DIR/usr/local/bin/gns"

# Copia arquivos do systemd
cp "$SCRIPT_DIR/systemd/"*.service "$PKG_DIR/etc/systemd/system/"

# Copia a arte.txt oficial para a logo
cp "$SCRIPT_DIR/arte.txt" "$PKG_DIR/usr/share/gns/ascii/gns_logo.txt"

# Converte finais de linha de Windows (CRLF) para Linux (LF) para evitar erros no WSL
sed -i 's/\r$//' "$PKG_DIR/usr/share/gns/scripts/"* 2>/dev/null || true
sed -i 's/\r$//' "$PKG_DIR/etc/update-motd.d/"* 2>/dev/null || true
sed -i 's/\r$//' "$PKG_DIR/etc/systemd/system/"*.service 2>/dev/null || true
sed -i 's/\r$//' "$PKG_DIR/usr/local/bin/gns" 2>/dev/null || true

# Garante permissões de execução dos scripts
chmod +x "$PKG_DIR/usr/share/gns/scripts/"*
chmod +x "$PKG_DIR/etc/update-motd.d/"*
chmod +x "$PKG_DIR/usr/local/bin/gns"

step 70 "GERANDO ARQUIVOS DE CONTROLE DO DEBIAN (METADADOS)"
# Cria o arquivo control (especifica dependências do apt)
cat > "$PKG_DIR/DEBIAN/control" << EOF
Package: gns
Version: 1.0.0
Architecture: amd64
Maintainer: Ghost NAS Team <gns@ghostnas.local>
Depends: nodejs, npm, openssh-server, samba, wsdd2, docker.io, docker-compose-v2, lm-sensors, smartmontools, vnstat, avahi-daemon, fail2ban, ufw, curl, git, htop, net-tools, python3, sudo
Description: Ghost NAS System (GNS) - Interface Web premium e gerenciador automatizado de arquivos, redes e containers Docker.
EOF

# Cria o script postinst (roda após a instalação automática)
cat > "$PKG_DIR/DEBIAN/postinst" << 'EOF'
#!/bin/bash
# Não usamos set -e aqui para ser robusto no WSL (sem systemd completo)

echo -e "\n\033[1;35m[GNS] Instalando Ghost NAS System...\033[0m"

# Garante pastas essenciais
mkdir -p /etc/gns
mkdir -p /var/log/gns
mkdir -p /opt/gns/data

# Garante permissão de dono na pasta de trabalho
chown -R root:root /opt/gns 2>/dev/null || true
chmod -R 755 /opt/gns 2>/dev/null || true

# Tenta ativar serviços (funciona em Xubuntu/Ubuntu real, falha silenciosamente no WSL)
systemctl daemon-reload 2>/dev/null || true
systemctl enable gns-ip-detect.service 2>/dev/null || true
systemctl enable gns-webui.service 2>/dev/null || true

# Configuração do Firewall UFW (silencioso se não disponível)
ufw allow 8080/tcp 2>/dev/null || true
ufw allow 80/tcp 2>/dev/null || true

echo -e "\n\033[1;32m[GNS] Instalação concluída!\033[0m"
echo -e "\033[1;33m"
echo "  Para usar o GNS, rode:"
echo ""
echo "    sudo gns start    ← Inicia a interface web"
echo "    sudo gns stop     ← Para o servidor"
echo "    sudo gns status   ← Verifica se está rodando"
echo "    sudo gns logs     ← Ver logs em tempo real"
echo -e "\033[0m"
exit 0
EOF

# Garante permissão no script postinst do debian
chmod 755 "$PKG_DIR/DEBIAN/postinst"

step 90 "EMPACOTANDO E GERANDO ARQUIVO DEB"
dpkg-deb --build "$PKG_DIR" "$DEB_OUTPUT"

step 100 "FINALIZANDO E MOVENDO O PACOTE DEB"
cp "$DEB_OUTPUT" "$SCRIPT_DIR/gns.deb"

echo "=============================================================================="
echo "  ✓ PACOTE DEB GERADO COM SUCESSO!"
echo "  -> Salvo na raiz do projeto em: $SCRIPT_DIR/gns.deb"
echo "  -> Pode ser instalado com: sudo apt install ./gns.deb"
echo "=============================================================================="
