// src/pages/Settings.jsx — GNS Settings
import React, { useState, useEffect } from 'react';
import { useAuthStore } from '../store/auth';

export default function Settings() {
  const [sysInfo, setSysInfo] = useState(null);
  const { token } = useAuthStore();

  useEffect(() => {
    fetch('/api/system/info', { headers: { Authorization: `Bearer ${token}` } })
      .then(r => r.json())
      .then(setSysInfo)
      .catch(() => {});
  }, [token]);

  return (
    <div className="animate-fadein">
      <div style={{ marginBottom: 24 }}>
        <h2>⚙️ Configurações</h2>
      </div>

      <div className="settings-sections">
        
        {/* System Info */}
        <div className="settings-section">
          <div className="settings-section-header">Informações do Sistema</div>
          {sysInfo ? (
            <>
              <div className="settings-row">
                <span className="settings-row-label">Hostname</span>
                <span className="settings-row-value">{sysInfo.hostname}</span>
              </div>
              <div className="settings-row">
                <span className="settings-row-label">OS</span>
                <span className="settings-row-value">{sysInfo.os}</span>
              </div>
              <div className="settings-row">
                <span className="settings-row-label">Kernel</span>
                <span className="settings-row-value">{sysInfo.kernel}</span>
              </div>
              <div className="settings-row">
                <span className="settings-row-label">Uptime</span>
                <span className="settings-row-value">{sysInfo.uptime}</span>
              </div>
            </>
          ) : (
            <div className="settings-row">
              <span className="settings-row-value">Carregando...</span>
            </div>
          )}
        </div>

        {/* Network */}
        <div className="settings-section">
          <div className="settings-section-header">Rede</div>
          <div className="settings-row">
            <span className="settings-row-label">Porta do Painel Web</span>
            <span className="settings-row-value">{window.location.port || '80'}</span>
          </div>
        </div>

        {/* About */}
        <div className="settings-section">
          <div className="settings-section-header">Sobre o GhostNAS</div>
          <div className="settings-row">
            <span className="settings-row-label">Versão</span>
            <span className="settings-row-value">v2.0.0 (CasaOS Clone)</span>
          </div>
          <div className="settings-row" style={{ justifyContent: 'center' }}>
            <a href="https://github.com/ghost-nas/gns" target="_blank" rel="noreferrer" className="btn btn-ghost btn-sm">
              🐙 Ver no GitHub
            </a>
          </div>
        </div>

      </div>
    </div>
  );
}
