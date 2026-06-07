// src/pages/Desktop.jsx — CasaOS-style home screen
import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuthStore } from '../store/auth';
import Dashboard from './Dashboard';
import AppStore from './AppStore';
import FilesPage from './FilesPage';
import TerminalPage from './TerminalPage';
import DockerPage from './DockerPage';
import NetworkPage from './NetworkPage';
import UsersPage from './UsersPage';
import SharesPage from './SharesPage';
import StoragePage from './StoragePage';
import Settings from './Settings';

const APPS = [
  { id: 'dashboard', icon: '⬡', label: 'Dashboard', color: 'blue',   component: Dashboard },
  { id: 'files',     icon: '📂', label: 'Arquivos',  color: 'orange', component: FilesPage },
  { id: 'appstore',  icon: '🛍️', label: 'App Store', color: 'purple', component: AppStore },
  { id: 'docker',    icon: '🐳', label: 'Docker',    color: 'cyan',   component: DockerPage },
  { id: 'terminal',  icon: '⌨️', label: 'Terminal',  color: 'green',  component: TerminalPage },
  { id: 'network',   icon: '🌐', label: 'Rede',      color: 'teal',   component: NetworkPage },
  { id: 'storage',   icon: '💾', label: 'Discos',    color: 'indigo', component: StoragePage },
  { id: 'shares',    icon: '🔗', label: 'Samba',     color: 'pink',   component: SharesPage },
  { id: 'users',     icon: '👤', label: 'Usuários',  color: 'red',    component: UsersPage },
  { id: 'settings',  icon: '⚙️', label: 'Config.',   color: 'orange', component: Settings },
];

function Clock() {
  const [time, setTime] = useState(new Date());
  useEffect(() => {
    const t = setInterval(() => setTime(new Date()), 1000);
    return () => clearInterval(t);
  }, []);
  return (
    <span className="desktop-topbar-clock">
      {time.toLocaleDateString('pt-BR', { weekday: 'short', day: 'numeric', month: 'short' })}
      {' — '}
      {time.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit', second: '2-digit' })}
    </span>
  );
}

// Toast notification system
let _addToast = null;
export function showToast(msg, type = 'info') {
  if (_addToast) _addToast(msg, type);
}

function ToastContainer() {
  const [toasts, setToasts] = useState([]);
  useEffect(() => {
    _addToast = (msg, type) => {
      const id = Date.now();
      setToasts(t => [...t, { id, msg, type }]);
      setTimeout(() => setToasts(t => t.filter(x => x.id !== id)), 4000);
    };
    return () => { _addToast = null; };
  }, []);

  const icons = { success: '✅', error: '❌', info: 'ℹ️' };
  return (
    <div className="toast-container">
      {toasts.map(t => (
        <div key={t.id} className={`toast ${t.type} animate-slideup`}>
          <span>{icons[t.type] || 'ℹ️'}</span>
          <span>{t.msg}</span>
        </div>
      ))}
    </div>
  );
}

export default function Desktop() {
  const [openApp, setOpenApp] = useState(null);
  const { user, logout } = useAuthStore();
  const navigate = useNavigate();

  // Connect to SSE for real-time events
  useEffect(() => {
    const es = new EventSource('/api/events');
    es.addEventListener('app:installed', e => {
      const d = JSON.parse(e.data);
      showToast(`✅ ${d.appId} instalado!`, 'success');
    });
    es.addEventListener('app:removed', e => {
      const d = JSON.parse(e.data);
      showToast(`🗑️ ${d.appId} removido`, 'info');
    });
    es.addEventListener('app:error', e => {
      const d = JSON.parse(e.data);
      showToast(`❌ Erro: ${d.message}`, 'error');
    });
    return () => es.close();
  }, []);

  const handleLogout = () => { logout(); navigate('/login'); };

  const ActiveApp = openApp ? APPS.find(a => a.id === openApp)?.component : null;
  const activeAppDef = openApp ? APPS.find(a => a.id === openApp) : null;

  return (
    <div className="gns-desktop">
      {/* Top bar */}
      <div className="desktop-topbar">
        <div className="desktop-topbar-logo">
          <span className="logo-ghost">👻</span>
          <span>GhostNAS</span>
        </div>
        <Clock />
        <div className="desktop-topbar-user">
          <span>👤 {user}</span>
          <button onClick={handleLogout}>Sair</button>
        </div>
      </div>

      {/* App grid */}
      <div className="desktop-content">
        <div className="app-grid">
          {APPS.map(app => (
            <button
              key={app.id}
              className="app-icon-btn"
              onClick={() => setOpenApp(app.id)}
            >
              <div className={`app-icon-box ${app.color}`}>
                {app.icon}
              </div>
              <span className="app-icon-label">{app.label}</span>
            </button>
          ))}
        </div>
      </div>

      {/* Dock */}
      <div className="desktop-dock">
        {APPS.slice(0, 5).map(app => (
          <button
            key={app.id}
            className="app-icon-btn"
            onClick={() => setOpenApp(app.id)}
            title={app.label}
          >
            <div className={`app-icon-box ${app.color}`} style={{ width: 48, height: 48, borderRadius: 14, fontSize: '1.2rem' }}>
              {app.icon}
            </div>
          </button>
        ))}
        <div className="dock-divider" />
        <button
          className="app-icon-btn"
          onClick={() => setOpenApp('settings')}
          title="Configurações"
        >
          <div className="app-icon-box orange" style={{ width: 48, height: 48, borderRadius: 14, fontSize: '1.2rem' }}>
            ⚙️
          </div>
        </button>
      </div>

      {/* App window modal */}
      {openApp && ActiveApp && (
        <div className="app-window-overlay" onClick={e => e.target === e.currentTarget && setOpenApp(null)}>
          <div className="app-window">
            <div className="app-window-titlebar">
              <span style={{ fontSize: '1rem' }}>{activeAppDef?.icon}</span>
              <span className="app-window-title">{activeAppDef?.label}</span>
              <button className="app-window-close" onClick={() => setOpenApp(null)}>✕</button>
            </div>
            <div className="app-window-body">
              <ActiveApp />
            </div>
          </div>
        </div>
      )}

      <ToastContainer />
    </div>
  );
}
