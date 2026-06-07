// pages/NetworkPage.jsx
import React, { useEffect, useState } from 'react';
import { api } from '../api/client';

function formatBytes(b) {
  if (!b) return '0 B'; const k=1024,s=['B','KB','MB','GB'];
  const i=Math.floor(Math.log(b)/Math.log(k));
  return `${(b/Math.pow(k,i)).toFixed(1)} ${s[i]}`;
}
function formatSpeed(bps) { return `${formatBytes(bps)}/s`; }

export default function NetworkPage() {
  const [ifaces,  setIfaces]  = useState([]);
  const [traffic, setTraffic] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetch = async () => {
      try {
        const [i, t] = await Promise.all([
          api.get('/network/interfaces'),
          api.get('/network/traffic'),
        ]);
        setIfaces(i); setTraffic(t);
      } finally { setLoading(false); }
    };
    fetch();
    const t = setInterval(fetch, 3000);
    return () => clearInterval(t);
  }, []);

  if (loading) return <div className="loading-center"><span className="spinner" /> Carregando...</div>;

  return (
    <div>
      <div className="flex items-center justify-between mb-6">
        <div><h1>Rede</h1><p className="text-sm text-muted mt-2">Interfaces e tráfego em tempo real</p></div>
      </div>

      {traffic && (
        <div className="stat-grid mb-6">
          <div className="stat-card">
            <div className="stat-icon">⬇️</div>
            <div className="stat-label">Download</div>
            <div className="stat-value" style={{ color:'var(--accent-3)', fontSize:'1.6rem' }}>{formatSpeed(traffic.rx_sec)}</div>
            <div className="stat-sub">Total: {formatBytes(traffic.rx_bytes)}</div>
          </div>
          <div className="stat-card">
            <div className="stat-icon">⬆️</div>
            <div className="stat-label">Upload</div>
            <div className="stat-value" style={{ color:'var(--accent-2)', fontSize:'1.6rem' }}>{formatSpeed(traffic.tx_sec)}</div>
            <div className="stat-sub">Total: {formatBytes(traffic.tx_bytes)}</div>
          </div>
          <div className="stat-card">
            <div className="stat-icon">🔌</div>
            <div className="stat-label">Interface Ativa</div>
            <div className="stat-value" style={{ color:'var(--accent)', fontSize:'1.4rem' }}>{traffic.iface || '—'}</div>
          </div>
        </div>
      )}

      <div className="card">
        <div className="card-header"><span className="card-title">Interfaces de Rede</span></div>
        <div className="table-wrap">
          <table>
            <thead>
              <tr><th>Interface</th><th>IP</th><th>MAC</th><th>Estado</th><th>⬇ RX</th><th>⬆ TX</th></tr>
            </thead>
            <tbody>
              {ifaces.map((i, idx) => (
                <tr key={idx}>
                  <td className="font-mono text-sm">{i.name}</td>
                  <td className="font-mono text-sm">{i.ip4 || '—'}</td>
                  <td className="font-mono text-xs text-muted">{i.mac}</td>
                  <td>
                    <span className={`badge ${i.operstate === 'up' ? 'badge-green' : 'badge-red'}`}>
                      {i.operstate === 'up' ? '● Ativo' : '○ Inativo'}
                    </span>
                  </td>
                  <td className="text-success">{formatSpeed(i.rx_sec)}</td>
                  <td className="text-accent">{formatSpeed(i.tx_sec)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
