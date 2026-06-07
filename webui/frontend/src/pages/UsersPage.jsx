// pages/UsersPage.jsx
import React, { useEffect, useState } from 'react';
import { api } from '../api/client';

export default function UsersPage() {
  const [users,   setUsers]   = useState([]);
  const [loading, setLoading] = useState(true);
  const [modal,   setModal]   = useState(null); // 'create' | 'password'
  const [form,    setForm]    = useState({ username:'', password:'', confirm:'' });
  const [selected,setSelected]= useState(null);
  const [error,   setError]   = useState('');
  const [success, setSuccess] = useState('');
  const [saving,  setSaving]  = useState(false);

  const fetchUsers = async () => {
    try { setUsers(await api.get('/users')); }
    finally { setLoading(false); }
  };

  useEffect(() => { fetchUsers(); }, []);

  const openCreate = () => { setForm({ username:'',password:'',confirm:'' }); setError(''); setModal('create'); };
  const openPass   = (u)  => { setSelected(u); setForm({ password:'',confirm:'' }); setError(''); setModal('password'); };
  const closeModal = ()   => { setModal(null); setError(''); setSuccess(''); };

  const createUser = async (e) => {
    e.preventDefault(); setError('');
    if (form.password !== form.confirm) return setError('Senhas não coincidem.');
    setSaving(true);
    try {
      await api.post('/users', { username: form.username, password: form.password });
      setSuccess(`Usuário '${form.username}' criado!`);
      await fetchUsers();
      setTimeout(closeModal, 1500);
    } catch (err) { setError(err.message); }
    finally { setSaving(false); }
  };

  const changePassword = async (e) => {
    e.preventDefault(); setError('');
    if (form.password !== form.confirm) return setError('Senhas não coincidem.');
    setSaving(true);
    try {
      await api.put(`/users/${selected}/password`, { password: form.password });
      setSuccess('Senha alterada com sucesso!');
      setTimeout(closeModal, 1500);
    } catch (err) { setError(err.message); }
    finally { setSaving(false); }
  };

  const deleteUser = async (username) => {
    if (!confirm(`Remover usuário '${username}'?`)) return;
    try { await api.delete(`/users/${username}`); await fetchUsers(); }
    catch (err) { setError(err.message); }
  };

  if (loading) return <div className="loading-center"><span className="spinner" /> Carregando...</div>;

  return (
    <div>
      <div className="flex items-center justify-between mb-6">
        <div><h1>Usuários</h1><p className="text-sm text-muted mt-2">Gerencie usuários do sistema e Samba</p></div>
        <button id="btn-create-user" className="btn btn-primary" onClick={openCreate}>+ Novo Usuário</button>
      </div>

      {error   && <div className="alert alert-error">{error}</div>}
      {success && <div className="alert alert-success">{success}</div>}

      <div className="card">
        <div className="table-wrap">
          <table>
            <thead><tr><th>Usuário</th><th>Home</th><th>Ações</th></tr></thead>
            <tbody>
              {users.map((u, i) => (
                <tr key={i}>
                  <td>
                    <div className="flex items-center gap-2">
                      <div style={{
                        width:30, height:30, borderRadius:'50%',
                        background:'linear-gradient(135deg,var(--accent),var(--accent-2))',
                        display:'flex', alignItems:'center', justifyContent:'center',
                        fontSize:'0.8rem', fontWeight:700, color:'#fff',
                        flexShrink:0,
                      }}>
                        {u.username[0]?.toUpperCase()}
                      </div>
                      <div>
                        <div className="text-sm font-mono">{u.username}</div>
                        {u.fullname && <div className="text-xs text-muted">{u.fullname}</div>}
                      </div>
                    </div>
                  </td>
                  <td className="font-mono text-xs text-muted">{u.home}</td>
                  <td>
                    <div className="flex gap-2">
                      <button className="btn btn-ghost btn-sm" onClick={() => openPass(u.username)}>🔑 Senha</button>
                      <button className="btn btn-danger btn-sm" onClick={() => deleteUser(u.username)}>🗑</button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Modal Criar Usuário */}
      {modal === 'create' && (
        <div className="modal-overlay" onClick={e => e.target === e.currentTarget && closeModal()}>
          <div className="modal animate-slideup">
            <div className="modal-header">
              <h3 className="modal-title">Novo Usuário</h3>
              <button className="modal-close" onClick={closeModal}>✕</button>
            </div>
            {error   && <div className="alert alert-error">{error}</div>}
            {success && <div className="alert alert-success">{success}</div>}
            <form onSubmit={createUser}>
              <div className="form-group">
                <label className="form-label">Nome de usuário</label>
                <input className="form-input" value={form.username}
                  onChange={e => setForm(f => ({ ...f, username: e.target.value }))}
                  placeholder="ex: joao" required />
              </div>
              <div className="form-group">
                <label className="form-label">Senha</label>
                <input className="form-input" type="password" value={form.password}
                  onChange={e => setForm(f => ({ ...f, password: e.target.value }))}
                  placeholder="Mínimo 8 caracteres" required />
              </div>
              <div className="form-group">
                <label className="form-label">Confirmar Senha</label>
                <input className="form-input" type="password" value={form.confirm}
                  onChange={e => setForm(f => ({ ...f, confirm: e.target.value }))}
                  placeholder="Repita a senha" required />
              </div>
              <div className="modal-footer">
                <button type="button" className="btn btn-ghost" onClick={closeModal}>Cancelar</button>
                <button type="submit" className="btn btn-primary" disabled={saving}>
                  {saving ? <span className="spinner" /> : 'Criar Usuário'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal Alterar Senha */}
      {modal === 'password' && (
        <div className="modal-overlay" onClick={e => e.target === e.currentTarget && closeModal()}>
          <div className="modal animate-slideup">
            <div className="modal-header">
              <h3 className="modal-title">Alterar Senha — {selected}</h3>
              <button className="modal-close" onClick={closeModal}>✕</button>
            </div>
            {error   && <div className="alert alert-error">{error}</div>}
            {success && <div className="alert alert-success">{success}</div>}
            <form onSubmit={changePassword}>
              <div className="form-group">
                <label className="form-label">Nova Senha</label>
                <input className="form-input" type="password" value={form.password}
                  onChange={e => setForm(f => ({ ...f, password: e.target.value }))}
                  placeholder="Mínimo 8 caracteres" required />
              </div>
              <div className="form-group">
                <label className="form-label">Confirmar Nova Senha</label>
                <input className="form-input" type="password" value={form.confirm}
                  onChange={e => setForm(f => ({ ...f, confirm: e.target.value }))}
                  placeholder="Repita a senha" required />
              </div>
              <div className="modal-footer">
                <button type="button" className="btn btn-ghost" onClick={closeModal}>Cancelar</button>
                <button type="submit" className="btn btn-primary" disabled={saving}>
                  {saving ? <span className="spinner" /> : 'Salvar'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
