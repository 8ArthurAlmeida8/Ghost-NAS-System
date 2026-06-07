# GNS — Makefile
# Uso: make <target>
# Requer: Ubuntu/Debian, live-build instalado

DISTRO    := noble
ARCH      := amd64
ISO_NAME  := ghost-nas-system-$(shell date +%Y%m%d)-$(ARCH).iso
OVERLAY   := ../rootfs-overlay
SYSTEMD   := ../systemd

.PHONY: all setup build-iso clean install-deps

all: build-iso

## Instalar dependências de build
install-deps:
	sudo apt-get update
	sudo apt-get install -y live-build squashfs-tools xorriso grub-pc-bin grub-efi-amd64-bin

## Inicializar configuração live-build
setup:
	lb config \
		--distribution $(DISTRO) \
		--architectures $(ARCH) \
		--binary-images iso-hybrid \
		--debian-installer live \
		--bootappend-live "boot=live components quiet splash" \
		--mirror-bootstrap http://archive.ubuntu.com/ubuntu/ \
		--mirror-chroot http://archive.ubuntu.com/ubuntu/ \
		--mirror-binary http://archive.ubuntu.com/ubuntu/ \
		--mirror-binary-security http://security.ubuntu.com/ubuntu/ \
		--apt-options "--yes --force-yes"

## Preparar overlay (copia rootfs-overlay para chroot includes)
prepare:
	mkdir -p config/includes.chroot
	cp -r $(OVERLAY)/etc  config/includes.chroot/
	cp -r $(OVERLAY)/usr  config/includes.chroot/
	mkdir -p config/includes.chroot/etc/systemd/system
	cp $(SYSTEMD)/*.service config/includes.chroot/etc/systemd/system/
	chmod +x config/hooks/normal/0100-gns-setup.hook.chroot

## Build completo do ISO
build-iso: setup prepare
	sudo lb build 2>&1 | tee ../build.log
	mv live-image-$(ARCH).hybrid.iso ../$(ISO_NAME)
	sha256sum ../$(ISO_NAME) > ../$(ISO_NAME).sha256
	@echo ""
	@echo "✓ ISO gerado: ../$(ISO_NAME)"
	@echo "✓ SHA256:     ../$(ISO_NAME).sha256"

## Limpar artefatos de build
clean:
	sudo lb clean --purge
	rm -f ../$(ISO_NAME) ../$(ISO_NAME).sha256

## Validar ISO com QEMU (requer qemu-system-x86_64)
test-vm:
	qemu-system-x86_64 \
		-m 2048 \
		-cdrom ../$(ISO_NAME) \
		-boot d \
		-net nic \
		-net user,hostfwd=tcp::8080-:8080,hostfwd=tcp::2222-:22 \
		-enable-kvm 2>/dev/null || \
	qemu-system-x86_64 \
		-m 2048 \
		-cdrom ../$(ISO_NAME) \
		-boot d \
		-net nic \
		-net user,hostfwd=tcp::8080-:8080,hostfwd=tcp::2222-:22
