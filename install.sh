#!/usr/bin/bash
#
#           Ghost NAS System (GNS) Installer
#   GitHub: https://github.com/ghost-nas/gns
#   Requires: bash, curl, docker, node, npm
#
#   Usage:
#       $ curl -fsSL https://raw.githubusercontent.com/<user>/gns/main/install.sh | bash
#         or
#       $ wget -qO- https://raw.githubusercontent.com/<user>/gns/main/install.sh | bash
#

clear
echo -e "\e[0m\c"

echo '
   ______               __  _   _   ___   _____
  / ____/  ____   ___  / _|| \ | | / _ \ / ____|
 | |  __  / __ \ /   \| |_ |  \| || |_| | (___  
 | | |_ || |  | |  ,  |  _|| . ` ||  _  |\___ \ 
 | |__| || |__| |  |\  | |  | |\  || | | |____) |
  \_____/ \____/ |_| \_|_|  |_| \_||_| |_|_____/ 
                                       
   --- Ghost NAS System by YOU ---
'

export PATH=/usr/sbin:$PATH
export DEBIAN_FRONTEND=noninteractive

set -e

###############################################################################
# GLOBALS
###############################################################################

((EUID)) && sudo_cmd="sudo"

# shellcheck source=/dev/null
source /etc/os-release 2>/dev/null || true

readonly MINIMUM_DISK_SIZE_GB="5"
readonly MINIMUM_MEMORY="400"
readonly GNS_INSTALL_PATH="/opt/gns"
readonly GNS_CONFIG_PATH="/etc/gns"
readonly GNS_LOG_PATH="/var/log/gns"
readonly GNS_DATA_PATH="/opt/gns/data"
readonly GNS_APPSTORE_PATH="/opt/gns/app-store"
readonly GNS_UNINSTALL_PATH="/usr/local/bin/gns-uninstall"
readonly GNS_CLI_PATH="/usr/local/bin/gns"
readonly GNS_PID_FILE="/tmp/gns.pid"
readonly GNS_VERSION="1.0.0"

PHYSICAL_MEMORY=$(LC_ALL=C free -m | awk '/Mem:/ { print $2 }' 2>/dev/null || echo "999")
FREE_DISK_BYTES=$(LC_ALL=C df -P / | tail -n 1 | awk '{print $4}' 2>/dev/null || echo "99999999")
FREE_DISK_GB=$((FREE_DISK_BYTES / 1024 / 1024))

LSB_DIST=$( ([ -n "${ID_LIKE}" ] && echo "${ID_LIKE}") || ([ -n "${ID}" ] && echo "${ID}") || echo "unknown")
DIST=$(echo "${ID:-unknown}")
UNAME_M="$(uname -m)"
UNAME_U="$(uname -s)"

GNS_PORT=8080
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]:-install.sh}")" 2>/dev/null && pwd || pwd)"

# COLORS
readonly COLOUR_RESET='\e[0m'
readonly C_GREEN='\e[38;5;82m'
readonly C_BOLD='\e[1m'
readonly C_GREY='\e[90m'
readonly C_RED='\e[91m'
readonly C_YELLOW='\e[33m'
readonly C_CYAN='\e[96m'

readonly LINE="${C_GREEN}──────────────────────────────────────────────────────${COLOUR_RESET}"
readonly BULLET="${C_GREEN}  ●${COLOUR_RESET}"

trap 'onCtrlC' INT
onCtrlC() {
    echo -e "${COLOUR_RESET}"
    exit 1
}

###############################################################################
# HELPERS
###############################################################################

Show() {
    if   (($1 == 0)); then echo -e "${C_GREY}[${COLOUR_RESET}${C_GREEN}  OK  ${COLOUR_RESET}${C_GREY}]${COLOUR_RESET} $2"
    elif (($1 == 1)); then echo -e "${C_GREY}[${COLOUR_RESET}${C_RED}FAILED${COLOUR_RESET}${C_GREY}]${COLOUR_RESET} $2"; exit 1
    elif (($1 == 2)); then echo -e "${C_GREY}[${COLOUR_RESET}${C_CYAN} INFO ${COLOUR_RESET}${C_GREY}]${COLOUR_RESET} $2"
    elif (($1 == 3)); then echo -e "${C_GREY}[${COLOUR_RESET}${C_YELLOW}NOTICE${COLOUR_RESET}${C_GREY}]${COLOUR_RESET} $2"
    fi
}

###############################################################################
# CHECKS
###############################################################################

Check_Arch() {
    case $UNAME_M in
        *aarch64*) TARGET_ARCH="arm64" ;;
        *64*)      TARGET_ARCH="amd64" ;;
        *armv7*)   TARGET_ARCH="arm-7" ;;
        *) Show 1 "Arquitetura não suportada: $UNAME_M"; exit 1 ;;
    esac
    Show 0 "Arquitetura detectada: ${C_BOLD}$UNAME_M${COLOUR_RESET} (${TARGET_ARCH})"
}

Check_OS() {
    if [[ $UNAME_U == *Linux* ]]; then
        Show 0 "Sistema operacional: ${C_BOLD}$UNAME_U${COLOUR_RESET}"
    else
        Show 1 "GNS só funciona no Linux."
        exit 1
    fi
}

Check_Distribution() {
    case $LSB_DIST in
        *debian*|*ubuntu*|*raspbian*) Show 0 "Distribuição: ${C_BOLD}${DIST}${COLOUR_RESET}" ;;
        *)
            Show 3 "Distribuição '${DIST}' não testada. Pode funcionar mesmo assim."
            ;;
    esac
}

Check_Memory() {
    if [[ "${PHYSICAL_MEMORY}" -lt "${MINIMUM_MEMORY}" ]]; then
        Show 3 "RAM disponível (${PHYSICAL_MEMORY}MB) está abaixo do recomendado (${MINIMUM_MEMORY}MB)."
    else
        Show 0 "RAM: ${C_BOLD}${PHYSICAL_MEMORY}MB${COLOUR_RESET} disponível."
    fi
}

Check_Disk() {
    if [[ "${FREE_DISK_GB}" -lt "${MINIMUM_DISK_SIZE_GB}" ]]; then
        Show 3 "Espaço em disco (${FREE_DISK_GB}GB) abaixo do recomendado (${MINIMUM_DISK_SIZE_GB}GB)."
        read -p "  Continuar mesmo assim? [s/N]: " yn < /dev/tty
        [[ "$yn" =~ ^[Ss]$ ]] || { Show 1 "Instalação cancelada."; exit 1; }
    else
        Show 0 "Disco: ${C_BOLD}${FREE_DISK_GB}GB${COLOUR_RESET} livres."
    fi
}

Check_Port() {
    # Returns 0 if port is free, 1 if in use
    if command -v netstat &>/dev/null; then
        netstat -an 2>/dev/null | grep -q ":$1 " && echo "1" || echo "0"
    elif command -v ss &>/dev/null; then
        ss -an 2>/dev/null | grep -q ":$1 " && echo "1" || echo "0"
    else
        echo "0"
    fi
}

Find_Free_Port() {
    for PORT in 8080 3000 3001 8000 8888 9000; do
        if [[ $(Check_Port "$PORT") == "0" ]]; then
            GNS_PORT=$PORT
            Show 0 "Porta disponível encontrada: ${C_BOLD}${GNS_PORT}${COLOUR_RESET}"
            return
        fi
    done
    Show 3 "Nenhuma porta padrão livre encontrada. Usando 8080 mesmo assim."
    GNS_PORT=8080
}

Get_All_IPs() {
    # Get all physical network interface IPs
    if command -v ip &>/dev/null; then
        ip -4 addr show | grep -oP '(?<=inet\s)\d+(\.\d+){3}' | grep -v '127.0.0.1' || true
    elif command -v ifconfig &>/dev/null; then
        ifconfig | grep "inet " | awk '{print $2}' | grep -v '127.0.0.1' || true
    fi
}

###############################################################################
# INSTALL DEPENDENCIES
###############################################################################

Install_Node() {
    if command -v node &>/dev/null; then
        NODE_VERSION=$(node --version 2>/dev/null | cut -d'v' -f2 | cut -d'.' -f1)
        if [[ "${NODE_VERSION}" -ge 18 ]]; then
            Show 0 "Node.js ${C_BOLD}$(node --version)${COLOUR_RESET} já instalado."
            return
        fi
    fi

    Show 2 "Instalando Node.js 20 LTS..."
    if command -v apt-get &>/dev/null; then
        ${sudo_cmd} curl -fsSL https://deb.nodesource.com/setup_20.x | ${sudo_cmd} bash - 2>/dev/null
        ${sudo_cmd} apt-get install -y nodejs 2>/dev/null
    elif command -v dnf &>/dev/null; then
        ${sudo_cmd} dnf install -y nodejs npm 2>/dev/null
    elif command -v pacman &>/dev/null; then
        ${sudo_cmd} pacman -S --noconfirm nodejs npm 2>/dev/null
    fi
    Show 0 "Node.js instalado: ${C_BOLD}$(node --version 2>/dev/null)${COLOUR_RESET}"
}

Install_Docker() {
    if command -v docker &>/dev/null; then
        Show 0 "Docker ${C_BOLD}$(docker --version 2>/dev/null | awk '{print $3}' | tr -d ',')${COLOUR_RESET} já instalado."
        return
    fi
    Show 2 "Instalando Docker..."
    ${sudo_cmd} curl -fsSL https://get.docker.com | bash 2>/dev/null
    Show 0 "Docker instalado com sucesso."
}

Apply_Docker_API_Override() {
    Show 2 "Aplicando compatibilidade de API do Docker..."
    local override_dir="/etc/systemd/system/docker.service.d"
    ${sudo_cmd} mkdir -p "${override_dir}" 2>/dev/null || true
    ${sudo_cmd} tee "${override_dir}/override.conf" > /dev/null 2>/dev/null << 'EOF' || true
[Service]
Environment=DOCKER_MIN_API_VERSION=1.24
EOF
    ${sudo_cmd} systemctl daemon-reload 2>/dev/null || true
    ${sudo_cmd} systemctl restart docker 2>/dev/null || true
    Show 0 "Docker API override aplicado."
}

Install_Dependencies() {
    Show 2 "Instalando dependências do sistema..."
    local DEPS=('curl' 'wget' 'net-tools' 'samba' 'smartmontools' 'htop' 'unzip')

    if command -v apt-get &>/dev/null; then
        ${sudo_cmd} apt-get update -qq 2>/dev/null || true
        for dep in "${DEPS[@]}"; do
            ${sudo_cmd} apt-get install -y -qq "$dep" 2>/dev/null || true
        done
    elif command -v dnf &>/dev/null; then
        for dep in "${DEPS[@]}"; do
            ${sudo_cmd} dnf install -y "$dep" 2>/dev/null || true
        done
    fi
    Show 0 "Dependências instaladas."
}

###############################################################################
# SETUP
###############################################################################

Setup_Directories() {
    Show 2 "Criando estrutura de diretórios..."
    ${sudo_cmd} mkdir -p "${GNS_INSTALL_PATH}"
    ${sudo_cmd} mkdir -p "${GNS_CONFIG_PATH}"
    ${sudo_cmd} mkdir -p "${GNS_LOG_PATH}"
    ${sudo_cmd} mkdir -p "${GNS_DATA_PATH}"
    ${sudo_cmd} mkdir -p "${GNS_APPSTORE_PATH}/catalog"
    ${sudo_cmd} mkdir -p "/opt/gns/data/shares/public"
    ${sudo_cmd} mkdir -p "/opt/gns/data/shares/private"
    Show 0 "Diretórios criados."
}

Install_GNS_Files() {
    Show 2 "Instalando arquivos do GNS..."

    # Se estiver rodando localmente (developer mode)
    if [[ -d "${SCRIPT_DIR}/webui" ]]; then
        Show 2 "Arquivos locais encontrados. Copiando..."
        ${sudo_cmd} cp -r "${SCRIPT_DIR}/webui/backend" "${GNS_INSTALL_PATH}/webui-backend"
        
        if [[ -d "${SCRIPT_DIR}/webui/frontend/dist" ]]; then
            ${sudo_cmd} cp -r "${SCRIPT_DIR}/webui/frontend/dist" "${GNS_INSTALL_PATH}/webui-backend/src/public"
        else
            Show 3 "Compilando frontend (isso pode demorar 1-2 minutos)..."
            cd "${SCRIPT_DIR}/webui/frontend" && npm install --silent && npm run build
            ${sudo_cmd} cp -r dist "${GNS_INSTALL_PATH}/webui-backend/src/public"
        fi

        [[ -d "${SCRIPT_DIR}/app-store" ]] && ${sudo_cmd} cp -r "${SCRIPT_DIR}/app-store/." "${GNS_APPSTORE_PATH}/"
        [[ -f "${SCRIPT_DIR}/arte.txt" ]] && { ${sudo_cmd} mkdir -p /usr/share/gns/ascii; ${sudo_cmd} cp "${SCRIPT_DIR}/arte.txt" /usr/share/gns/ascii/gns_logo.txt; }
    else
        # Rodando via curl | bash
        Show 2 "Baixando GNS do GitHub..."
        local TMP_CLONE="/tmp/gns-clone"
        ${sudo_cmd} rm -rf "$TMP_CLONE"
        
        # Mude esta URL para o seu repositório real quando for publicar!
        local GITHUB_REPO="https://github.com/8ArthurAlmeida8/Ghost-NAS-System.git" 
        
        if command -v git &>/dev/null; then
            git clone -q "$GITHUB_REPO" "$TMP_CLONE" || { Show 1 "Erro ao clonar repositório. O GNS_REPO está correto?"; exit 1; }
        else
            Show 1 "Git não instalado. Instale o Git e tente novamente."
            exit 1
        fi

        Show 2 "Compilando arquivos..."
        ${sudo_cmd} cp -r "$TMP_CLONE/webui/backend" "${GNS_INSTALL_PATH}/webui-backend"
        
        cd "$TMP_CLONE/webui/frontend"
        npm install --silent && npm run build
        ${sudo_cmd} cp -r dist "${GNS_INSTALL_PATH}/webui-backend/src/public"

        [[ -d "$TMP_CLONE/app-store" ]] && ${sudo_cmd} cp -r "$TMP_CLONE/app-store/." "${GNS_APPSTORE_PATH}/"
        [[ -f "$TMP_CLONE/arte.txt" ]] && { ${sudo_cmd} mkdir -p /usr/share/gns/ascii; ${sudo_cmd} cp "$TMP_CLONE/arte.txt" /usr/share/gns/ascii/gns_logo.txt; }
        
        ${sudo_cmd} rm -rf "$TMP_CLONE"
    fi

    Show 0 "Arquivos do GNS instalados em ${GNS_INSTALL_PATH}."
}

Install_NPM_Deps() {
    Show 2 "Instalando dependências Node.js do GNS..."
    cd "${GNS_INSTALL_PATH}/webui-backend" 2>/dev/null || \
    cd "${GNS_INSTALL_PATH}/webui/backend" 2>/dev/null || true

    if [[ -f "package.json" ]]; then
        npm install --production --silent 2>/dev/null || npm install --production 2>/dev/null
        Show 0 "Dependências Node.js instaladas."
    else
        Show 3 "package.json não encontrado. Pulando npm install."
    fi
}

Setup_Config() {
    Show 2 "Configurando GNS..."

    # Write gateway config
    ${sudo_cmd} tee "${GNS_CONFIG_PATH}/gateway.ini" > /dev/null << EOF
[server]
port = ${GNS_PORT}
host = 0.0.0.0

[paths]
data = ${GNS_DATA_PATH}
appstore = ${GNS_APPSTORE_PATH}
logs = ${GNS_LOG_PATH}
EOF

    # Save port for CLI use
    echo "${GNS_PORT}" | ${sudo_cmd} tee "${GNS_CONFIG_PATH}/port" > /dev/null

    Show 0 "Configuração salva em ${GNS_CONFIG_PATH}/gateway.ini"
}

Generate_Manifest() {
    Show 2 "Gerando manifest de desinstalação..."
    ${sudo_cmd} mkdir -p /var/lib/gns
    {
        echo "${GNS_CLI_PATH}"
        echo "${GNS_UNINSTALL_PATH}"
        echo "${GNS_INSTALL_PATH}"
        echo "${GNS_CONFIG_PATH}"
        echo "${GNS_LOG_PATH}"
        echo "/usr/share/gns"
        echo "/etc/systemd/system/gns-webui.service"
        echo "/etc/systemd/system/gns-ip-detect.service"
    } | ${sudo_cmd} tee /var/lib/gns/manifest > /dev/null
    Show 0 "Manifest salvo em /var/lib/gns/manifest"
}

Install_CLI() {
    Show 2 "Instalando comando 'gns'..."
    if [[ -f "${SCRIPT_DIR}/rootfs-overlay/usr/local/bin/gns" ]]; then
        ${sudo_cmd} cp "${SCRIPT_DIR}/rootfs-overlay/usr/local/bin/gns" "${GNS_CLI_PATH}"
    else
        # Inline minimal CLI
        ${sudo_cmd} tee "${GNS_CLI_PATH}" > /dev/null << 'GNSCLI'
#!/bin/bash
GNS_PID_FILE="/tmp/gns.pid"
GNS_PORT=$(cat /etc/gns/port 2>/dev/null || echo "8080")
GNS_ENTRY=$(ls /opt/gns/webui-backend/src/index.js /opt/gns/webui/backend/src/index.js 2>/dev/null | head -1)
GNS_LOGO="/usr/share/gns/ascii/gns_logo.txt"

_start() {
    if [ -f "$GNS_PID_FILE" ] && kill -0 "$(cat $GNS_PID_FILE)" 2>/dev/null; then
        echo "  ⚠  GNS já está rodando! Acesse: http://localhost:${GNS_PORT}"; return
    fi
    mkdir -p /var/log/gns
    [ -f "$GNS_LOGO" ] && cat "$GNS_LOGO"
    echo "  ──────────────────────────────────────────────────"
    echo "  🌐  GNS Web UI: http://localhost:${GNS_PORT}"
    echo "  ──────────────────────────────────────────────────"
    PORT="$GNS_PORT" NODE_ENV=production node "$GNS_ENTRY" >> /var/log/gns/server.log 2>&1 &
    echo $! > "$GNS_PID_FILE"
    sleep 2
    kill -0 "$(cat $GNS_PID_FILE)" 2>/dev/null && echo "  ✓ GNS iniciado! Abra: http://localhost:${GNS_PORT}" || { echo "  ✗ Falha ao iniciar. Veja: gns logs"; rm -f "$GNS_PID_FILE"; }
}
_stop() {
    [ -f "$GNS_PID_FILE" ] && kill "$(cat $GNS_PID_FILE)" 2>/dev/null && rm -f "$GNS_PID_FILE" && echo "  ✓ GNS parado." || echo "  ℹ GNS não estava rodando."
}
case "${1:-help}" in
    start)   _start ;;
    stop)    _stop ;;
    restart) _stop; sleep 1; _start ;;
    status)  [ -f "$GNS_PID_FILE" ] && kill -0 "$(cat $GNS_PID_FILE)" 2>/dev/null && echo "  ✅ GNS RODANDO — http://localhost:${GNS_PORT}" || echo "  ❌ GNS PARADO" ;;
    logs)    tail -f /var/log/gns/server.log ;;
    setup)   sudo rm -f /etc/gns/config.json; node -e "
        const r=require('readline').createInterface({input:process.stdin,output:process.stdout});
        r.question('  → Usuário admin [admin]: ',u=>{u=u||'admin';r.question('  → Senha (min 8 chars): ',p=>{
        const h=require('crypto').createHash('sha256').update(p).digest('hex');
        require('fs').writeFileSync('/etc/gns/config.json',JSON.stringify({admin_user:u,admin_hash:h,setup_complete:true,created_at:new Date().toISOString()},null,2));
        console.log('  ✓ Configurado! Rode: gns start');r.close();});});
    " ;;
    uninstall) ${GNS_UNINSTALL_PATH} ;;
    *) echo -e "\n  GNS — Comandos:\n\n    gns start     Liga o servidor\n    gns stop      Para o servidor\n    gns restart   Reinicia\n    gns status    Mostra status\n    gns setup     Configura usuário\n    gns logs      Ver logs\n    gns uninstall Remove o GNS\n" ;;
esac
GNSCLI
    fi
    ${sudo_cmd} sed -i 's/\r$//' "${GNS_CLI_PATH}"
    ${sudo_cmd} chmod +x "${GNS_CLI_PATH}"
    Show 0 "Comando 'gns' instalado em ${GNS_CLI_PATH}"
}

Install_Uninstaller() {
    Show 2 "Instalando script de desinstalação..."
    ${sudo_cmd} tee "${GNS_UNINSTALL_PATH}" > /dev/null << 'EOF'
#!/bin/bash
echo ""
echo "  ⚠  Isso vai REMOVER o GNS completamente do seu sistema."
read -p "  Tem certeza? [s/N]: " yn
[[ "$yn" =~ ^[Ss]$ ]] || { echo "  Cancelado."; exit 0; }

# Stop GNS
/usr/local/bin/gns stop 2>/dev/null || true

# Remove files from manifest
if [ -f /var/lib/gns/manifest ]; then
    while IFS= read -r line; do
        [ -f "$line" ] && rm -f "$line"
        [ -d "$line" ] && rm -rf "$line"
    done < /var/lib/gns/manifest
fi

# Remove systemd services
systemctl disable gns-webui.service gns-ip-detect.service 2>/dev/null || true
rm -f /etc/systemd/system/gns-*.service
systemctl daemon-reload 2>/dev/null || true

# Remove remaining dirs
rm -rf /opt/gns /etc/gns /var/log/gns /var/lib/gns /usr/share/gns /tmp/gns.pid

echo ""
echo "  ✓ GNS removido com sucesso. Até logo! 👻"
echo ""
EOF
    ${sudo_cmd} chmod +x "${GNS_UNINSTALL_PATH}"
    Show 0 "Desinstalador instalado em ${GNS_UNINSTALL_PATH}"
}

Setup_Systemd() {
    if ! command -v systemctl &>/dev/null || ! systemctl list-units &>/dev/null 2>&1; then
        Show 3 "Systemd não disponível (WSL?). Serviços não serão registrados automaticamente."
        Show 2 "Use 'gns start' para iniciar manualmente."
        return
    fi

    Show 2 "Configurando serviços do sistema..."
    ${sudo_cmd} tee /etc/systemd/system/gns-webui.service > /dev/null << EOF
[Unit]
Description=GNS Web UI
After=network-online.target
Wants=network-online.target

[Service]
ExecStart=${GNS_CLI_PATH} start
ExecStop=${GNS_CLI_PATH} stop
Restart=on-failure
RestartSec=10

[Install]
WantedBy=multi-user.target
EOF
    ${sudo_cmd} systemctl daemon-reload 2>/dev/null || true
    ${sudo_cmd} systemctl enable gns-webui.service 2>/dev/null || true
    Show 0 "Serviço systemd configurado."
}

###############################################################################
# SETUP WIZARD
###############################################################################

Run_Setup_Wizard() {
    if [[ -f "${GNS_CONFIG_PATH}/config.json" ]]; then
        Show 2 "Configuração existente encontrada. Pulando wizard."
        return
    fi

    echo ""
    echo -e "${LINE}"
    echo -e "${C_BOLD}  Configuração Inicial do GNS${COLOUR_RESET}"
    echo -e "${LINE}"
    echo ""

    while true; do
        read -p "  → Nome de usuário admin [admin]: " GNS_USER < /dev/tty
        GNS_USER="${GNS_USER:-admin}"
        [[ "$GNS_USER" =~ ^[a-zA-Z][a-zA-Z0-9_-]{1,31}$ ]] && break
        echo "  ✗ Nome inválido. Use letras e números (mín. 2 chars)."
    done

    while true; do
        read -s -p "  → Senha (mín. 8 caracteres): " GNS_PASS < /dev/tty; echo ""
        [[ ${#GNS_PASS} -ge 8 ]] && break
        echo "  ✗ Senha muito curta."
    done

    while true; do
        read -s -p "  → Confirme a senha: " GNS_PASS2 < /dev/tty; echo ""
        [[ "$GNS_PASS" == "$GNS_PASS2" ]] && break
        echo "  ✗ Senhas não coincidem."
    done

    GNS_HASH=$(node -e "const c=require('crypto');process.stdout.write(c.createHash('sha256').update(process.argv[1]).digest('hex'));" "$GNS_PASS" 2>/dev/null)

    ${sudo_cmd} tee "${GNS_CONFIG_PATH}/config.json" > /dev/null << CONF
{
  "admin_user": "${GNS_USER}",
  "admin_hash": "${GNS_HASH}",
  "setup_complete": true,
  "created_at": "$(date -Iseconds)",
  "version": "${GNS_VERSION}"
}
CONF
    ${sudo_cmd} chmod 600 "${GNS_CONFIG_PATH}/config.json"
    Show 0 "Usuário '${GNS_USER}' configurado com sucesso!"
}

###############################################################################
# WELCOME BANNER
###############################################################################

Welcome_Banner() {
    echo ""
    echo -e "${LINE}"
    echo -e "${C_BOLD}  GNS v${GNS_VERSION} instalado com sucesso!${COLOUR_RESET}"
    echo -e "${LINE}"

    ALL_IPS=$(Get_All_IPs)
    if [[ -n "$ALL_IPS" ]]; then
        while IFS= read -r ip; do
            echo -e "${BULLET} http://${ip}:${GNS_PORT}"
        done <<< "$ALL_IPS"
    fi
    echo -e "${BULLET} http://localhost:${GNS_PORT} ${C_GREY}(WSL/local)${COLOUR_RESET}"

    echo -e "${LINE}"
    echo ""
    echo -e "  ${C_CYAN}Comandos úteis:${COLOUR_RESET}"
    echo -e "    ${C_BOLD}gns start${COLOUR_RESET}      Liga o servidor GNS"
    echo -e "    ${C_BOLD}gns stop${COLOUR_RESET}       Para o servidor GNS"
    echo -e "    ${C_BOLD}gns status${COLOUR_RESET}     Verifica o status"
    echo -e "    ${C_BOLD}gns logs${COLOUR_RESET}       Ver logs em tempo real"
    echo -e "    ${C_BOLD}gns-uninstall${COLOUR_RESET}  Remove o GNS"
    echo ""
    echo -e "${LINE}"
    echo ""
}

###############################################################################
# MAIN
###############################################################################

echo -e "${LINE}"
echo -e "${C_BOLD}  Iniciando instalação do Ghost NAS System v${GNS_VERSION}${COLOUR_RESET}"
echo -e "${LINE}"
echo ""

# Step 1: System checks
Show 2 "Verificando sistema..."
Check_Arch
Check_OS
Check_Distribution
Check_Memory
Check_Disk
Find_Free_Port

# Step 2: Install deps
Install_Dependencies
Install_Node
Install_Docker
Apply_Docker_API_Override

# Step 3: Setup GNS
Setup_Directories
Install_GNS_Files
Install_NPM_Deps
Setup_Config
Generate_Manifest
Install_CLI
Install_Uninstaller
Setup_Systemd

# Step 4: Setup wizard
Run_Setup_Wizard

# Step 5: Welcome
Welcome_Banner

# Step 6: Start
Show 2 "Iniciando GNS..."
"${GNS_CLI_PATH}" start
