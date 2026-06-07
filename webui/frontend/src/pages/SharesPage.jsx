// pages/SharesPage.jsx
import React, { useEffect, useState } from 'react';
import { api } from '../api/client';

function formatBytes(b) {
  if (!b) return '0 B'; const k=1024,s=['B','KB','MB','GB','TB'];
  const i=Math.floor(Math.log(Math.max(b,1))/Math.log(k));
  return `${(b/Math.pow(k,i)).toFixed(1)} ${s[i]}`;
}

export default function SharesPage() {
  const [shares,  setShares]  = useState([]);
  const [loading, setLoading] = useState(true);
  const [modal,   setModal]   = useState(false);
  const [form,    setForm]    = useState({ name: '', isPublic: true });
  const [error,   setError]   = useState('');
  const [success, setSuccess] = useState('');
  const [saving,  setSaving]  = useState(false);

  const fetchShares = async () => {
    try { setShares(await api.get('/shares')); }
    finally { setLoading(false); }
  };

  useEffect(() => { fetchShares(); }, []);

  const createShare = async (e) => {
    e.preventDefault(); setError('');
    setSaving(true);
    try {
      await api.post('/shares', form);
      setSuccess(`Share '${form.name}' criado!`);
      await fetchShares();
      setTimeout(() => { setModal(false); setSuccess(''); }, 1500);
    } catch (err) { setError(err.message); }
    finally { setSaving(false); }
  };

  const deleteShare = async (name) => {
    if (!confirm(`Remover share '${name}' do Samba?\n(Arquivos não serão apagados)`)) return;
    try { await api.delete(`/shares/${name}`); await fetchShares(); }
    catch (err) { setError(err.message); }
  };

  if (loading) return <div className="loading-center"><span className="spinner" /> Carregando...</div>;

  return (
    <div>
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1>Compartilhamentos</h1>
          <p className="text-sm text-muted mt-2">Pastas compartilhadas via Samba (SMB) na sua rede</p>
        </div>
        <button id="btn-create-share" className="btn btn-primary" onClick={() => { setModal(true); setError(''); setSuccess(''); setForm({ name:'', isPublic:true }); }}>
          + Novo Share
        </button>
      </div>

      {error   && <div className="alert alert-error">{error}</div>}
      {success && <div className="alert alert-success">{success}</div>}

      <div className="alert alert-info mb-4">
        💡 Para mapear no Windows: <code>\\ghost-nas\NAS-Share</code> ou <code>net use Z: \\ghost-nas\NAS-Share</code>
      </div>

      <div className="card">
        <div className="table-wrap">
          <table>
            <thead><tr><th>Nome</th><th>Caminho</th><th>Tamanho</th><th>Acesso</th><th>Ações</th></tr></thead>
            <tbody>
              {shares.length === 0 && (
                <tr>
                  <td colSpan={5} style={{ textAlign:'center', color:'var(--text-muted)', padding:'32px' }}>
                    Nenhum share encontrado.
                  </td>
                </tr>
              )}
              {shares.map((s, i) => (
                <tr key={i}>
                  <td>
                    <div className="flex items-center gap-2">
                      <span style={{ fontSize:'1.2rem' }}>📁</span>
                      <span className="font-mono text-sm">{s.name}</span>
                    </div>
                  </td>
                  <td className="font-mono text-xs text-muted">{s.path}</td>
                  <td>{formatBytes(s.size)}</td>
                  <td>
                    {s.name === 'public'
                      ? <span className="badge badge-green">Público</span>
                      : <span className="badge badge-yellow">Privado</span>}
                  </td>
                  <td>
                    <button className="btn btn-danger btn-sm" onClick={() => deleteShare(s.name)}>🗑 Remover</button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {modal && (
        <div className="modal-overlay" onClick={e => e.target === e.currentTarget && setModal(false)}>
          <div className="modal animate-slideup">
            <div className="modal-header">
              <h3 className="modal-title">Novo Compartilhamento</h3>
              <button className="modal-close" onClick={() => setModal(false)}>✕</button>
            </div>
            {error   && <div className="alert alert-error">{error}</div>}
            {success && <div className="alert alert-success">{success}</div>}
            <form onSubmit={createShare}>
              <div className="form-group">
                <label className="form-label">Nome do Share</label>
                <input className="form-input" value={form.name}
                  onChange={e => setForm(f => ({ ...f, name: e.target.value }))}
                  placeholder="ex: filmes" required />
              </div>
              <div className="form-group">
                <label className="form-label">Tipo de Acesso</label>
                <div className="flex gap-4 mt-2">
                  <label className="flex items-center gap-2" style={{ cursor:'pointer' }}>
                    <input type="radio" name="access" checked={form.isPublic}
                      onChange={() => setForm(f => ({ ...f, isPublic: true }))} />
                    <span className="text-sm">Público (sem senha)</span>
                  </label>
                  <label className="flex items-center gap-2" style={{ cursor:'pointer' }}>
                    <input type="radio" name="access" checked={!form.isPublic}
                      onChange={() => setForm(f => ({ ...f, isPublic: false }))} />
                    <span className="text-sm">Privado (gns-users)</span>
                  </label>
                </div>
              </div>
              <div className="modal-footer">
                <button type="button" className="btn btn-ghost" onClick={() => setModal(false)}>Cancelar</button>
                <button type="submit" className="btn btn-primary" disabled={saving}>
                  {saving ? <span className="spinner" /> : 'Criar Share'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
