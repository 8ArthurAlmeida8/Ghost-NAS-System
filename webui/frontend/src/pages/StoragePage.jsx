// pages/StoragePage.jsx
import React, { useEffect, useState } from 'react';
import { api } from '../api/client';

function formatBytes(bytes) {
  if (!bytes) return '0 B';
  const k = 1024, s = ['B','KB','MB','GB','TB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return `${(bytes / Math.pow(k, i)).toFixed(1)} ${s[i]}`;
}

function getClass(pct) {
  if (pct >= 90) return 'danger'; if (pct >= 70) return 'warning'; return 'ok';
}

export default function StoragePage() {
  const [disks,    setDisks]   = useState([]);
  const [hddTemps, setTemps]   = useState([]);
  const [loading,  setLoading] = useState(true);

  useEffect(() => {
    const fetch = async () => {
      try {
        const [d, t] = await Promise.all([
          api.get('/storage/disks'),
          api.get('/storage/hdd-temp'),
        ]);
        setDisks(d); setTemps(t);
      } finally { setLoading(false); }
    };
    fetch();
    const t = setInterval(fetch, 5000);
    return () => clearInterval(t);
  }, []);

  if (loading) return <div className="loading-center"><span className="spinner" /> Carregando...</div>;

  return (
    <div>
      <div className="flex items-center justify-between mb-6">
        <div><h1>Armazenamento</h1><p className="text-sm text-muted mt-2">Volumes, uso e temperatura dos discos</p></div>
        <span className="badge badge-blue">{disks.length} volumes</span>
      </div>

      <div className="stat-grid mb-6">
        {disks.map((d, i) => (
          <div key={i} className="stat-card">
            <div className="stat-icon">💾</div>
            <div className="stat-label">{d.mount}</div>
            <div className="stat-value" style={{ color: 'var(--accent)', fontSize: '1.5rem' }}>
              {formatBytes(d.used)}
            </div>
            <div className="stat-sub">de {formatBytes(d.size)} ({d.percent}%)</div>
            <div className="progress-bar">
              <div className={`progress-fill ${getClass(d.percent)}`} style={{ width: `${d.percent}%` }} />
            </div>
          </div>
        ))}
      </div>

      {hddTemps.length > 0 && (
        <div className="card">
          <div className="card-header"><span className="card-title">Temperatura dos Discos</span></div>
          <div className="table-wrap">
            <table>
              <thead><tr><th>Dispositivo</th><th>Modelo</th><th>Tipo</th><th>Tamanho</th><th>Temperatura</th></tr></thead>
              <tbody>
                {hddTemps.map((d, i) => (
                  <tr key={i}>
                    <td className="font-mono text-sm">{d.device}</td>
                    <td className="text-sm">{d.name || '—'}</td>
                    <td><span className="badge badge-blue">{d.type || '—'}</span></td>
                    <td>{d.size ? formatBytes(d.size) : '—'}</td>
                    <td>
                      {d.celsius != null
                        ? <span className={d.celsius > 50 ? 'text-danger' : d.celsius > 40 ? 'text-sm' : 'text-success'}>
                            {d.celsius.toFixed(1)}°C
                          </span>
                        : <span className="text-muted">N/D</span>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
