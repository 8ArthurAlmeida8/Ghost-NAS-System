#!/bin/bash
# GNS First Boot Setup Script
# /usr/share/gns/scripts/gns-firstboot.sh
# Runs once on first boot via systemd — collects admin credentials

set -e

clear
cat /usr/share/gns/ascii/gns_logo.txt

echo ""
echo "  ╔═══════════════════════════════════════════╗"
echo "  ║     Bem-vindo ao Ghost NAS System (GNS)   ║"
echo "  ║         Configuração Inicial               ║"
echo "  ╚═══════════════════════════════════════════╝"
echo ""
echo "  Este assistente irá configurar seu usuário administrador."
echo "  Estas credenciais serão usadas para o sistema e a Web UI."
echo ""

# --- Escolher se deseja criar um usuário personalizado ou usar o padrão ---
while true; do
    read -p "  → Deseja criar um novo usuário administrador personalizado? [S/n]: " CHOICE
    CHOICE=${CHOICE:-"S"} # Padrão é Sim
    if [[ "$CHOICE" =~ ^[SsNn]$ ]]; then
        break
    fi
    echo "  ✗ Opção inválida. Digite S para Sim ou N para Não."
done

if [[ "$CHOICE" =~ ^[Nn]$ ]]; then
    GNS_USER="admin"
    GNS_PASS="admin1234"
    echo ""
    echo "  ℹ Usando usuário padrão: admin"
    echo "  ℹ Usando senha padrão: admin1234"
else
    # --- Coletar usuário ---
    while true; do
        read -p "  → Nome de usuário admin: " GNS_USER
        if [[ "$GNS_USER" =~ ^[a-z_][a-z0-9_-]{2,31}$ ]]; then
            break
        fi
        echo "  ✗ Nome inválido. Use letras minúsculas, números e hífen (3-32 chars)."
    done

    # --- Coletar senha ---
    while true; do
        read -s -p "  → Senha (mín. 8 caracteres): " GNS_PASS
        echo
        if [ ${#GNS_PASS} -lt 8 ]; then
            echo "  ✗ Senha muito curta. Use pelo menos 8 caracteres."
            continue
        fi
        read -s -p "  → Confirme a senha: " GNS_PASS2
        echo
        if [ "$GNS_PASS" = "$GNS_PASS2" ]; then
            break
        fi
        echo "  ✗ Senhas não coincidem. Tente novamente."
    done
fi

echo ""
echo "  ⟳ Criando usuário do sistema..."

# --- Criar usuário do sistema ---
if id "$GNS_USER" &>/dev/null; then
    echo "  ℹ Usuário '$GNS_USER' já existe. Atualizando senha."
else
    useradd -m -s /bin/bash -G sudo,docker "$GNS_USER"
fi
echo "$GNS_USER:$GNS_PASS" | chpasswd

echo "  ⟳ Configurando credenciais da Web UI..."

# --- Hash SHA-256 para Web UI ---
GNS_HASH=$(node -e "
  const c = require('crypto');
  process.stdout.write(c.createHash('sha256').update(process.argv[1]).digest('hex'));
" "$GNS_PASS")

# --- Salvar configuração ---
mkdir -p /etc/gns
cat > /etc/gns/config.json << CONF
{
  "admin_user": "${GNS_USER}",
  "admin_hash": "${GNS_HASH}",
  "setup_complete": true,
  "created_at": "$(date -Iseconds)"
}
CONF
chmod 600 /etc/gns/config.json
chown root:root /etc/gns/config.json

# --- Configurar Samba para o usuário ---
if command -v smbpasswd &>/dev/null; then
    echo "  ⟳ Configurando compartilhamento Samba..."
    groupadd -f gns-users
    usermod -aG gns-users "$GNS_USER"
    mkdir -p /data/shares/public /data/shares/private
    chmod 777 /data/shares/public
    chown -R "$GNS_USER":gns-users /data/shares/private
    chmod 770 /data/shares/private
    (echo "$GNS_PASS"; echo "$GNS_PASS") | smbpasswd -a "$GNS_USER" -s 2>/dev/null || true
    systemctl restart smbd nmbd 2>/dev/null || true
fi

echo ""
echo "  ✓ Usuário '${GNS_USER}' configurado com sucesso!"
echo ""
echo "  ┌─────────────────────────────────────────────┐"
IP=$(hostname -I | awk '{print $1}')
IP=${IP:-"127.0.0.1"}
if [ "$IP" = "127.0.0.1" ]; then
    echo "  │  Web UI: http://localhost (via Port Forward) "
    echo "  │  SSH:    ssh ${GNS_USER}@localhost -p 2222  "
else
    echo "  │  Web UI: http://$IP (ou http://localhost)   "
    echo "  │  SSH:    ssh ${GNS_USER}@$IP                  "
fi
echo "  └─────────────────────────────────────────────┘"
echo ""

# --- Desabilitar este serviço (roda apenas uma vez) ---
systemctl disable gns-firstboot.service 2>/dev/null || true

# --- Iniciar Web UI ---
systemctl start gns-webui.service 2>/dev/null || true

echo "  Pressione ENTER para continuar..."
read -r
