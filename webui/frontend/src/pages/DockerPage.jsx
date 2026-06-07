// pages/DockerPage.jsx — Gerenciamento de containers Docker
import React, { useEffect, useState } from 'react';
import { api } from '../api/client';

function formatBytes(bytes) {
  if (!bytes) return '0 B';
  const k = 1024, sizes = ['B','KB','MB','GB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return `${(bytes / Math.pow(k, i)).toFixed(1)} ${sizes[i]}`;
}

export default function DockerPage() {
  const [containers, setContainers] = useState([]);
  const [loading,    setLoading]    = useState(true);
  const [action,     setAction]     = useState(null);
  const [error,      setError]      = useState('');

  const fetchContainers = async () => {
    try {
      const data = await api.get('/docker/containers');
      setContainers(data);
    } catch (e) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchContainers();
    const t = setInterval(fetchContainers, 5000);
    return () => clearInterval(t);
  }, []);

  const doAction = async (id, act) => {
    setAction(`${id}-${act}`);
    try {
      await api.post(`/docker/containers/${id}/${act}`);
      await fetchContainers();
    } catch (e) {
      setError(e.message);
    } finally {
      setAction(null);
    }
  };

  const removeContainer = async (id) => {
    if (!confirm('Remover este container?')) return;
    setAction(`${id}-remove`);
    try {
      await api.delete(`/docker/containers/${id}`);
      await fetchContainers();
    } catch (e) {
      setError(e.message);
    } finally {
      setAction(null);
    }
  };

  if (loading) {
    return <div className="loading-center"><span className="spinner" /> Carregando containers...</div>;
  }

  return (
    <div>
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1>Docker</h1>
          <p className="text-sm text-muted mt-2">Gerencie seus containers diretamente pelo painel</p>
        </div>
        <span className="badge badge-blue">{containers.length} containers</span>
      </div>

      {error && <div className="alert alert-error mb-4">{error}</div>}

      <div className="card">
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Nome</th>
                <th>Imagem</th>
                <th>Status</th>
                <th>Portas</th>
                <th>Ações</th>
              </tr>
            </thead>
            <tbody>
              {containers.length === 0 && (
                <tr>
                  <td colSpan={5} style={{ textAlign: 'center', color: 'var(--text-muted)', padding: '32px' }}>
                    Nenhum container encontrado.
                  </td>
                </tr>
              )}
              {containers.map(c => (
                <tr key={c.id}>
                  <td>
                    <span className="font-mono text-sm">{c.name}</span>
                    <div className="text-xs text-muted">{c.id}</div>
                  </td>
                  <td className="text-sm">{c.image}</td>
                  <td>
                    <span className={`badge ${c.state === 'running' ? 'badge-green' : 'badge-red'}`}>
                      {c.state === 'running' ? '● Rodando' : '○ Parado'}
                    </span>
                  </td>
                  <td className="font-mono text-xs text-muted">
                    {c.ports?.filter(p => p.PublicPort).map(p =>
                      `${p.PublicPort}→${p.PrivatePort}`
                    ).join(', ') || '—'}
                  </td>
                  <td>
                    <div className="flex gap-2">
                      {c.state === 'running' ? (
                        <>
                          <button
                            className="btn btn-ghost btn-sm"
                            disabled={action === `${c.id}-stop`}
                            onClick={() => doAction(c.id, 'stop')}
                          >
                            {action === `${c.id}-stop` ? <span className="spinner" style={{ width:12,height:12 }} /> : '⏹ Stop'}
                          </button>
                          <button
                            className="btn btn-ghost btn-sm"
                            disabled={action === `${c.id}-restart`}
                            onClick={() => doAction(c.id, 'restart')}
                          >
                            {action === `${c.id}-restart` ? <span className="spinner" style={{ width:12,height:12 }} /> : '↻ Restart'}
                          </button>
                        </>
                      ) : (
                        <button
                          className="btn btn-success btn-sm"
                          disabled={action === `${c.id}-start`}
                          onClick={() => doAction(c.id, 'start')}
                        >
                          {action === `${c.id}-start` ? <span className="spinner" style={{ width:12,height:12 }} /> : '▶ Start'}
                        </button>
                      )}
                      <button
                        className="btn btn-danger btn-sm"
                        disabled={!!action}
                        onClick={() => removeContainer(c.id)}
                      >
                        🗑
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
