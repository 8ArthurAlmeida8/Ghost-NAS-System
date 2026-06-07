// src/pages/AppStore.jsx — GNS App Store
import React, { useState, useEffect } from 'react';
import { useAuthStore } from '../store/auth';

const CATEGORIES = ['Todos', 'Media', 'Network', 'Productivity', 'Tools', 'Security', 'Smart Home', 'Monitoring', 'Development'];

export default function AppStore() {
  const [catalog, setCatalog]       = useState([]);
  const [installed, setInstalled]   = useState([]);
  const [filter, setFilter]         = useState('Todos');
  const [loading, setLoading]       = useState(true);
  const [installing, setInstalling] = useState({});
  const { token } = useAuthStore();

  const headers = { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' };

  useEffect(() => {
    Promise.all([
      fetch('/api/apps/store', { headers }).then(r => r.json()),
      fetch('/api/apps/installed', { headers }).then(r => r.json()).catch(() => []),
    ]).then(([cat, inst]) => {
      setCatalog(Array.isArray(cat) ? cat : []);
      setInstalled(Array.isArray(inst) ? inst.map(a => a.appId) : []);
    }).finally(() => setLoading(false));
  }, []);

  // Listen to SSE for install completion
  useEffect(() => {
    const es = new EventSource('/api/events');
    es.addEventListener('app:installed', e => {
      const d = JSON.parse(e.data);
      setInstalled(prev => [...new Set([...prev, d.appId])]);
      setInstalling(prev => { const n = {...prev}; delete n[d.appId]; return n; });
    });
    es.addEventListener('app:removed', e => {
      const d = JSON.parse(e.data);
      setInstalled(prev => prev.filter(id => id !== d.appId));
    });
    es.addEventListener('app:error', e => {
      const d = JSON.parse(e.data);
      setInstalling(prev => { const n = {...prev}; delete n[d.appId]; return n; });
    });
    return () => es.close();
  }, []);

  const handleInstall = async (app) => {
    if (installing[app.id]) return;
    setInstalling(prev => ({ ...prev, [app.id]: true }));
    await fetch('/api/apps/install', {
      method: 'POST',
      headers,
      body: JSON.stringify({ appId: app.id })
    });
    // SSE will update state when done
  };

  const handleRemove = async (app) => {
    if (!confirm(`Remover ${app.name}?`)) return;
    setInstalling(prev => ({ ...prev, [app.id]: true }));
    await fetch(`/api/apps/${app.id}`, { method: 'DELETE', headers });
    setTimeout(() => {
      setInstalling(prev => { const n = {...prev}; delete n[app.id]; return n; });
    }, 3000);
  };

  const filtered = filter === 'Todos' ? catalog : catalog.filter(a => a.category === filter);

  if (loading) return (
    <div className="loading-center">
      <div className="spinner" />
      <span>Carregando catálogo...</span>
    </div>
  );

  return (
    <div className="animate-fadein">
      <div style={{ marginBottom: 8 }}>
        <h2>🛍️ App Store</h2>
        <p style={{ marginTop: 4 }}>Instale apps com um clique via Docker Compose</p>
      </div>

      {/* Filters */}
      <div className="store-filters">
        {CATEGORIES.map(cat => (
          <button
            key={cat}
            className={`store-filter-btn ${filter === cat ? 'active' : ''}`}
            onClick={() => setFilter(cat)}
          >
            {cat}
          </button>
        ))}
      </div>

      {filtered.length === 0 && (
        <div className="loading-center" style={{ height: 160 }}>
          <span>Nenhum app encontrado nesta categoria.</span>
        </div>
      )}

      {/* App grid */}
      <div className="store-grid">
        {filtered.map(app => {
          const isInstalled = installed.includes(app.id);
          const isInstalling = installing[app.id];

          return (
            <div key={app.id} className="store-card">
              <div className="store-card-header">
                <div className="store-card-icon">{app.icon}</div>
                <div className="store-card-meta">
                  <div className="store-card-name">{app.name}</div>
                  <div className="store-card-category">{app.category}</div>
                </div>
              </div>

              <p className="store-card-desc">{app.description}</p>

              <div className="store-card-footer">
                <span className="store-card-port">
                  {app.port ? `Porta :${app.port}` : ''}
                </span>

                {isInstalled ? (
                  <div style={{ display: 'flex', gap: 6 }}>
                    <span className="badge badge-green">✓ Instalado</span>
                    <button
                      className="install-btn"
                      style={{ borderColor: 'var(--danger)', color: 'var(--danger)', background: 'rgba(252,129,129,0.1)' }}
                      onClick={() => handleRemove(app)}
                      disabled={isInstalling}
                    >
                      Remover
                    </button>
                  </div>
                ) : (
                  <button
                    className={`install-btn ${isInstalled ? 'installed' : ''}`}
                    onClick={() => handleInstall(app)}
                    disabled={isInstalling}
                  >
                    {isInstalling ? (
                      <span style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                        <span className="spinner" style={{ width: 12, height: 12 }} />
                        Instalando...
                      </span>
                    ) : '+ Instalar'}
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
