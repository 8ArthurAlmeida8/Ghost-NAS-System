#!/bin/bash
# ==============================================================================
#   Ghost NAS System (GNS) — Custom Linux Distribution Builder
#   Este script faz o bootstrap de um Linux customizado, compila a Web UI,
#   injeta o Kernel Low-Latency, otimiza o sistema e gera a ISO final.
#   Requisito: Rodar em uma máquina Linux (ou WSL2) como root.
# ==============================================================================

set -euo pipefail

# --- Configurações da Distribuição ---
CODENAME="noble" # Ubuntu 24.04 LTS
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
WORK_DIR="/root/gns-builder"
ROOTFS="${WORK_DIR}/rootfs"
IMAGE_DIR="${WORK_DIR}/iso-image"
ISO_OUTPUT="/root/ghost-nas-system-custom.iso"

function step() {
    local pct=$1
    local msg=$2
    echo -e "\n\033[1;36m==============================================================================\033[0m"
    echo -e "\033[1;32m  [ PROGRESSO: ${pct}% ] - ${msg}\033[0m"
    echo -e "\033[1;36m==============================================================================\033[0m\n"
}

step 10 "PREPARANDO AMBIENTE DE BUILD (Etapa 1/9)"
rm -rf "$WORK_DIR"
mkdir -p "$ROOTFS" "$IMAGE_DIR/live" "$IMAGE_DIR/boot/grub"

# Instalar ferramentas de bootstrap e empacotamento no host
apt-get update && apt-get install -y \
    debootstrap squashfs-tools xorriso grub-pc-bin \
    grub-efi-amd64-bin mtools binutils git nodejs npm

step 20 "BOOTSTRAP DO LINUX ROOTFS MINIMAL (Etapa 2/9)"
# Cria a base do sistema de arquivos Linux do zero
debootstrap --variant=minbase "$CODENAME" "$ROOTFS" http://archive.ubuntu.com/ubuntu/

step 30 "MODIFICANDO E CONFIGURANDO O SISTEMA VIA CHROOT (Etapa 3/9)"

# Montar diretórios virtuais para o Chroot
mount --bind /dev "$ROOTFS/dev"
mount --bind /run "$ROOTFS/run"
mount -t devpts devpts "$ROOTFS/dev/pts"
mount -t proc proc "$ROOTFS/proc"
mount -t sysfs sysfs "$ROOTFS/sys"

# Script interno que rodará dentro da jaula Linux (Chroot)
cat > "$ROOTFS/tmp/configure-system.sh" << 'CHROOT_SCRIPT'
#!/bin/bash
set -euo pipefail
export DEBIAN_FRONTEND=noninteractive

echo "=== [CHROOT] Configurando Repositórios ==="
cat > /etc/apt/sources.list << EOF
deb http://archive.ubuntu.com/ubuntu/ noble main restricted universe multiverse
deb http://archive.ubuntu.com/ubuntu/ noble-updates main restricted universe multiverse
deb http://security.ubuntu.com/ubuntu/ noble-security main restricted universe multiverse
EOF

apt-get update

echo "=== [CHROOT] Instalando Kernel Low-Latency e Drivers de Armazenamento ==="
# Instalamos um kernel otimizado para NAS (baixa latência e IO scheduling aprimorado)
apt-get install -y --no-install-recommends \
    linux-image-lowlatency \
    linux-headers-lowlatency \
    live-boot \
    systemd-sysv

echo "=== [CHROOT] Instalando Pacotes e Serviços do Ghost NAS ==="
apt-get install -y \
    openssh-server samba wsdd2 docker.io docker-compose-v2 \
    nodejs npm lm-sensors smartmontools vnstat avahi-daemon \
    fail2ban ufw curl git htop net-tools python3 sudo

echo "=== [CHROOT] Aplicando Otimizações de Kernel (sysctl) ==="
# Ajustes de kernel voltados para um servidor de arquivos de alto rendimento
cat > /etc/sysctl.d/99-gns-nas.conf << EOF
# Otimizações de rede
net.core.somaxconn = 1024
net.ipv4.tcp_fastopen = 3
net.ipv4.tcp_congestion_control = bbr
net.core.default_qdisc = fq

# Otimizações de memória e I/O de disco
vm.swappiness = 10
vm.vfs_cache_pressure = 50
vm.dirty_background_ratio = 5
vm.dirty_ratio = 10
EOF

echo "=== [CHROOT] Configurando Usuários de Serviço e Hardening ==="
# Força o hostname para 'ghost-nas' para evitar herdar o nome do seu PC (ex: Llian)
echo "ghost-nas" > /etc/hostname
echo "127.0.0.1 localhost ghost-nas" > /etc/hosts

# Desbloqueia o usuário root com uma senha para permitir o autologin no tty1
echo "root:ghostnas" | chpasswd

# Cria o usuário gns-svc
useradd -r -s /usr/sbin/nologin -G docker gns-svc || true
groupadd -f gns-users

# SSH Hardening
cat > /etc/ssh/sshd_config.d/gns-hardening.conf << EOF
Protocol 2
PermitRootLogin no
MaxAuthTries 3
PasswordAuthentication yes
PubkeyAuthentication yes
X11Forwarding no
AllowTcpForwarding no
EOF

# Configuração do Firewall UFW
ufw default deny incoming
ufw default allow outgoing
ufw allow 22/tcp
ufw allow 80/tcp
ufw allow from 192.168.0.0/16 to any port 445
ufw allow 5353/udp
ufw allow 3702/udp
# Habilita no boot
echo "yes" | ufw enable

# Integrar o assistente de primeiro boot no bashrc do root (para rodar no autologin do tty1)
cat >> /root/.bashrc << 'EOF'
if [ ! -f /etc/gns/config.json ]; then
    /usr/share/gns/scripts/gns-firstboot.sh
fi
EOF

CHROOT_SCRIPT

# Executa as modificações internas no Linux customizado
chmod +x "$ROOTFS/tmp/configure-system.sh"
chroot "$ROOTFS" /bin/bash /tmp/configure-system.sh
rm -f "$ROOTFS/tmp/configure-system.sh"

step 50 "COMPILANDO E EMBUTINDO A WEB UI NO ROOTFS (Etapa 4/9)"
# Vamos copiar os arquivos da Web UI que desenvolvemos e pré-compilar dentro do rootfs
mkdir -p "$ROOTFS/opt/gns/webui"
cp -r "$SCRIPT_DIR/webui/"* "$ROOTFS/opt/gns/webui/"

# Instalar dependências e buildar o frontend React estaticamente
chroot "$ROOTFS" bash -c "
    cd /opt/gns/webui/backend && npm install --production
    cd /opt/gns/webui/frontend && npm install && npm run build
    cp -r dist/ ../backend/src/public/
"

# Injetar os scripts e systemd do Ghost NAS que criamos
cp -r "$SCRIPT_DIR/rootfs-overlay/"* "$ROOTFS/"
cp "$SCRIPT_DIR/systemd/"*.service "$ROOTFS/etc/systemd/system/"

# Copiar a arte.txt da raiz como a logo oficial do GNS
mkdir -p "$ROOTFS/usr/share/gns/ascii"
cp "$SCRIPT_DIR/arte.txt" "$ROOTFS/usr/share/gns/ascii/gns_logo.txt"

# Habilitar os serviços GNS para subirem automaticamente no boot do sistema customizado
chroot "$ROOTFS" bash -c "
    systemctl enable gns-ip-detect.service
    systemctl enable gns-webui.service
    systemctl enable docker
    systemctl enable smbd
    systemctl enable wsdd2
    systemctl enable avahi-daemon
"

step 60 "DESMONTAGEM E LIMPEZA DO ROOTFS (Etapa 5/9)"
umount -lf "$ROOTFS/dev/pts" || true
umount -lf "$ROOTFS/dev" || true
umount -lf "$ROOTFS/run" || true
umount -lf "$ROOTFS/proc" || true
umount -lf "$ROOTFS/sys" || true

# Limpar caches de pacotes para reduzir tamanho da ISO
chroot "$ROOTFS" apt-get clean
rm -rf "$ROOTFS/var/lib/apt/lists/"*

step 70 "COMPACTANDO SISTEMA DE ARQUIVOS PARA SQUASHFS (Etapa 6/9)"
mksquashfs "$ROOTFS" "$IMAGE_DIR/live/filesystem.squashfs" -noappend -comp xz

step 80 "PREPARANDO O BOOTLOADER GRUB CUSTOMIZADO (Etapa 7/9)"
# Extrair o kernel e initrd do chroot para a área de boot da ISO
cp "$ROOTFS/boot/vmlinuz-"* "$IMAGE_DIR/live/vmlinuz"
cp "$ROOTFS/boot/initrd.img-"* "$IMAGE_DIR/live/initrd"

# Criar a tela de boot grub customizada do Ghost NAS
cat > "$IMAGE_DIR/boot/grub/grub.cfg" << 'EOF'
set default="0"
set timeout=5

insmod all_video
font=unicode

menuentry "Ghost NAS System (GNS) - Live OS & Install" {
    linux /live/vmlinuz boot=live components console=tty1 ---
    initrd /live/initrd
}

menuentry "Ghost NAS System (GNS) - Verbose Debug Mode" {
    linux /live/vmlinuz boot=live components verbose nosplash console=tty1 ---
    initrd /live/initrd
}

menuentry "Ghost NAS System (GNS) - Safe Graphics Mode (nomodeset)" {
    linux /live/vmlinuz boot=live components nomodeset console=tty1 ---
    initrd /live/initrd
}
EOF

step 90 "GERANDO A IMAGEM ISO FINAL (Etapa 8/9)"
grub-mkrescue -o "$ISO_OUTPUT" "$IMAGE_DIR"

step 100 "COPIANDO A ISO PARA A RAIZ DO WINDOWS (Etapa 9/9)"
mkdir -p "/mnt/c/gns-nas"
cp "$ISO_OUTPUT" "/mnt/c/gns-nas/ghost-nas-system-custom.iso"

echo "=============================================================================="
echo "  ✓ COMPILADO COM SUCESSO!"
echo "  -> ISO criada na raiz do Windows em: C:\gns-nas\ghost-nas-system-custom.iso"
echo "  -> Kernel Customizado: Low-Latency com BBR ativado"
echo "  -> Web UI embutida diretamente no squashfs raiz"
echo "=============================================================================="
