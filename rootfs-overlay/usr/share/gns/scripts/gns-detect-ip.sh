#!/bin/bash
# GNS IP Detection Script
# /usr/share/gns/scripts/gns-detect-ip.sh
# Detects primary network IP, saves to /run/gns, and announces via mDNS

# Evita que o script pare em caso de erro, para não crachar o systemd no WSL
set +e

FIRST_BOOT=false
if [ ! -f /etc/gns/config.json ]; then
    FIRST_BOOT=true
fi

# Aguarda a interface de rede ficar disponível (máx 30s)
for i in $(seq 1 6); do
    IP=$(hostname -I 2>/dev/null | awk '{print $1}')
    if [ -n "$IP" ] && [ "$IP" != "127.0.0.1" ]; then
        break
    fi
    sleep 5
done

# Fallback se não encontrar IP
IP=${IP:-"127.0.0.1"}

# Criar diretório runtime do GNS
mkdir -p /run/gns
echo "$IP"                    > /run/gns/current-ip
echo "http://$IP"        > /run/gns/webui-url
echo "$(date -Iseconds)"      > /run/gns/started-at

# Anunciar no TTY1
if [ "$FIRST_BOOT" = false ] && [ -w /dev/tty1 ]; then
    {
        clear
        if [ -f /usr/share/gns/ascii/gns_logo.txt ]; then
            cat /usr/share/gns/ascii/gns_logo.txt
        fi
        echo ""
        echo "  ──────────────────────────────────────────────────────────"
        if [ "$IP" = "127.0.0.1" ]; then
            echo "  🌐  GNS Web UI:      http://localhost (Acesse via Port Forward)"
        else
            echo "  🌐  GNS Web UI:      http://$IP (Ou http://localhost via Port Forward)"
        fi
        echo "  💻  SSH / Terminal:  Acesse com suas credenciais"
        echo "  ──────────────────────────────────────────────────────────"
        echo ""
    } > /dev/tty1
fi

# Atualizar hostname e mDNS
hostnamectl set-hostname ghost-nas 2>/dev/null || true

# Reload Avahi para propagar o novo hostname
if systemctl is-active --quiet avahi-daemon; then
    kill -HUP "$(pgrep avahi-daemon | head -1)" 2>/dev/null || true
fi

# Registrar serviço na rede via Avahi (para descoberta automática)
if [ -d /etc/avahi/services ]; then
    cat > /etc/avahi/services/gns-webui.service << EOF
<?xml version="1.0" standalone='no'?>
<!DOCTYPE service-group SYSTEM "avahi-service.dtd">
<service-group>
  <name replace-wildcards="yes">Ghost NAS System - %h</name>
  <service>
    <type>_http._tcp</type>
    <port>80</port>
    <txt-record>path=/</txt-record>
  </service>
</service-group>
EOF
fi

logger -t gns "[GNS] IP detectado: $IP — Web UI em http://$IP"
