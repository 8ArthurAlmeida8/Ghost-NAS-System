// pages/Dashboard.jsx — Painel principal com stats em tempo real
import React, { useEffect, useState, useRef } from 'react';
import { api } from '../api/client';
import {
  Chart as ChartJS, CategoryScale, LinearScale,
  PointElement, LineElement, Filler, Tooltip
} from 'chart.js';
import { Line } from 'react-chartjs-2';

ChartJS.register(CategoryScale, LinearScale, PointElement, LineElement, Filler, Tooltip);

function formatBytes(bytes) {
  if (!bytes) return '0 B';
  const k = 1024, sizes = ['B','KB','MB','GB','TB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return `${(bytes / Math.pow(k, i)).toFixed(1)} ${sizes[i]}`;
}

function formatUptime(seconds) {
  if (!seconds) return '—';
  const d = Math.floor(seconds / 86400);
  const h = Math.floor((seconds % 86400) / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  return d > 0 ? `${d}d ${h}h ${m}m` : h > 0 ? `${h}h ${m}m` : `${m}m`;
}

function getProgressClass(pct) {
  if (pct >= 90) return 'danger';
  if (pct >= 70) return 'warning';
  return 'ok';
}

function MiniChart({ data, color }) {
  const labels = data.map(() => '');
  const chartData = {
    labels,
    datasets: [{
      data,
      borderColor: color,
      backgroundColor: color + '22',
      fill: true,
      tension: 0.4,
      pointRadius: 0,
      borderWidth: 2,
    }],
  };
  const options = {
    responsive: true,
    maintainAspectRatio: false,
    plugins: { tooltip: { enabled: false } },
    scales: {
      x: { display: false },
      y: { display: false, min: 0, max: 100 },
    },
  };
  return <div className="chart-container"><Line data={chartData} options={options} /></div>;
}

export default function Dashboard() {
  const [info,       setInfo]       = useState(null);
  const [disks,      setDisks]      = useState([]);
  const [cpuHistory, setCpuHistory] = useState(Array(30).fill(0));
  const [ramHistory, setRamHistory] = useState(Array(30).fill(0));
  const [loading,    setLoading]    = useState(true);
  const timerRef = useRef();

  const fetchData = async () => {
    try {
      const [sysInfo, storageDisks] = await Promise.all([
        api.get('/system/info'),
        api.get('/storage/disks'),
      ]);
      setInfo(sysInfo);
      setDisks(storageDisks);
      setCpuHistory(h => [...h.slice(1), sysInfo.cpu.usage]);
      setRamHistory(h => [...h.slice(1), sysInfo.memory.percent]);
    } catch (e) {
      console.error('[Dashboard]', e.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
    timerRef.current = setInterval(fetchData, 3000);
    return () => clearInterval(timerRef.current);
  }, []);

  if (loading) {
    return (
      <div className="loading-center">
        <span className="spinner" /> Carregando dados do sistema...
      </div>
    );
  }

  const mainDisk = disks.find(d => d.mount === '/') || disks[0];

  return (
    <div>
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1>Dashboard</h1>
          <p className="text-sm text-muted mt-2">{info?.os} · {info?.hostname}</p>
        </div>
        <span className="badge badge-blue">Uptime: {formatUptime(info?.uptime)}</span>
      </div>

      {/* ── Stat Cards ── */}
      <div className="stat-grid">
        <div className="stat-card">
          <div className="stat-icon">🔥</div>
          <div className="stat-label">CPU</div>
          <div className="stat-value" style={{ color: 'var(--accent)' }}>{info?.cpu?.usage ?? 0}%</div>
          <div className="stat-sub">{info?.cpu?.cores} cores</div>
          <div className="progress-bar">
            <div
              className={`progress-fill ${getProgressClass(info?.cpu?.usage)}`}
              style={{ width: `${info?.cpu?.usage ?? 0}%` }}
            />
          </div>
        </div>

        <div className="stat-card">
          <div className="stat-icon">🧠</div>
          <div className="stat-label">Memória RAM</div>
          <div className="stat-value" style={{ color: 'var(--accent-2)' }}>
            {info?.memory?.percent ?? 0}%
          </div>
          <div className="stat-sub">
            {formatBytes(info?.memory?.used)} / {formatBytes(info?.memory?.total)}
          </div>
          <div className="progress-bar">
            <div
              className={`progress-fill ${getProgressClass(info?.memory?.percent)}`}
              style={{ width: `${info?.memory?.percent ?? 0}%` }}
            />
          </div>
        </div>

        <div className="stat-card">
          <div className="stat-icon">🌡️</div>
          <div className="stat-label">Temp. CPU</div>
          <div
            className="stat-value"
            style={{ color: (info?.temperature?.cpu ?? 0) > 70 ? 'var(--danger)' : 'var(--accent-3)' }}
          >
            {info?.temperature?.cpu ? `${info.temperature.cpu.toFixed(1)}°C` : 'N/D'}
          </div>
          <div className="stat-sub">
            {(info?.temperature?.cpu ?? 0) > 70 ? '⚠ Alta temperatura' : 'Normal'}
          </div>
        </div>

        <div className="stat-card">
          <div className="stat-icon">💾</div>
          <div className="stat-label">Armazenamento</div>
          <div className="stat-value" style={{ color: 'var(--warning)' }}>
            {mainDisk ? `${mainDisk.percent}%` : '—'}
          </div>
          <div className="stat-sub">
            {mainDisk ? `${formatBytes(mainDisk.used)} / ${formatBytes(mainDisk.size)}` : 'Sem dados'}
          </div>
          {mainDisk && (
            <div className="progress-bar">
              <div
                className={`progress-fill ${getProgressClass(mainDisk.percent)}`}
                style={{ width: `${mainDisk.percent}%` }}
              />
            </div>
          )}
        </div>
      </div>

      {/* ── Gráficos ── */}
      <div className="grid-2">
        <div className="card">
          <div className="card-header">
            <span className="card-title">CPU — Histórico</span>
            <span className="badge badge-blue">{info?.cpu?.usage ?? 0}%</span>
          </div>
          <MiniChart data={cpuHistory} color="var(--accent)" />
        </div>

        <div className="card">
          <div className="card-header">
            <span className="card-title">RAM — Histórico</span>
            <span className="badge badge-blue">{info?.memory?.percent ?? 0}%</span>
          </div>
          <MiniChart data={ramHistory} color="var(--accent-2)" />
        </div>
      </div>

      {/* ── Discos ── */}
      {disks.length > 0 && (
        <div className="card mt-6">
          <div className="card-header">
            <span className="card-title">Volumes Montados</span>
            <span className="badge badge-blue">{disks.length} volumes</span>
          </div>
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Ponto de Montagem</th>
                  <th>Dispositivo</th>
                  <th>Tipo</th>
                  <th>Total</th>
                  <th>Usado</th>
                  <th>Livre</th>
                  <th>Uso</th>
                </tr>
              </thead>
              <tbody>
                {disks.map((d, i) => (
                  <tr key={i}>
                    <td className="font-mono text-sm">{d.mount}</td>
                    <td className="font-mono text-sm text-muted">{d.device}</td>
                    <td><span className="badge badge-blue">{d.type}</span></td>
                    <td>{formatBytes(d.size)}</td>
                    <td>{formatBytes(d.used)}</td>
                    <td className="text-success">{formatBytes(d.available)}</td>
                    <td style={{ minWidth: '120px' }}>
                      <div className="flex items-center gap-2">
                        <div className="progress-bar" style={{ flex: 1, margin: 0 }}>
                          <div
                            className={`progress-fill ${getProgressClass(d.percent)}`}
                            style={{ width: `${d.percent}%` }}
                          />
                        </div>
                        <span className="text-xs text-muted">{d.percent}%</span>
                      </div>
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
