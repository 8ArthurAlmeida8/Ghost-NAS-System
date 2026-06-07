// src/pages/FilesPage.jsx — GNS File Manager
import React, { useState, useEffect, useRef } from 'react';
import { useAuthStore } from '../store/auth';

export default function FilesPage() {
  const [currentPath, setCurrentPath] = useState('/');
  const [items, setItems]             = useState([]);
  const [loading, setLoading]         = useState(true);
  const [error, setError]             = useState(null);
  
  // Context menu & selection
  const [selected, setSelected]       = useState(null);
  const [contextMenu, setContextMenu] = useState({ show: false, x: 0, y: 0, item: null });
  const [dragOver, setDragOver]       = useState(false);
  
  const { token } = useAuthStore();
  const fileInputRef = useRef();

  const loadFiles = async (path) => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/files?path=${encodeURIComponent(path)}`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Erro ao carregar arquivos');
      
      setItems(data.items || []);
      setCurrentPath('/' + (data.path || '').replace(/^\//, ''));
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { loadFiles(currentPath); }, [currentPath]);

  // Click outside context menu
  useEffect(() => {
    const handleClick = () => setContextMenu(prev => ({ ...prev, show: false }));
    window.addEventListener('click', handleClick);
    return () => window.removeEventListener('click', handleClick);
  }, []);

  const handleNavigate = (path) => {
    setCurrentPath(path);
    setSelected(null);
  };

  const handleUpDir = () => {
    if (currentPath === '/') return;
    const parts = currentPath.split('/').filter(Boolean);
    parts.pop();
    handleNavigate('/' + parts.join('/'));
  };

  const handleContextMenu = (e, item) => {
    e.preventDefault();
    e.stopPropagation();
    setSelected(item);
    setContextMenu({ show: true, x: e.clientX, y: e.clientY, item });
  };

  const handleDownload = (item) => {
    if (item.type === 'directory') return; // Folders not supported yet
    const url = `/api/files/download?path=${encodeURIComponent(item.path)}&token=${token}`;
    window.open(url, '_blank');
  };

  const handleDelete = async (item) => {
    if (!confirm(`Excluir permanentemente '${item.name}'?`)) return;
    try {
      const res = await fetch(`/api/files?path=${encodeURIComponent(item.path)}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` }
      });
      if (res.ok) loadFiles(currentPath);
      else alert('Erro ao excluir');
    } catch (err) {
      alert(err.message);
    }
  };

  const handleRename = async (item) => {
    const newName = prompt('Novo nome:', item.name);
    if (!newName || newName === item.name) return;
    
    const parts = item.path.split('/');
    parts.pop();
    const newPath = [...parts, newName].join('/');
    
    try {
      const res = await fetch(`/api/files/rename`, {
        method: 'PUT',
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ from: item.path, to: newPath })
      });
      if (res.ok) loadFiles(currentPath);
      else alert('Erro ao renomear');
    } catch (err) {
      alert(err.message);
    }
  };

  const handleMkdir = async () => {
    const name = prompt('Nome da nova pasta:');
    if (!name) return;
    try {
      const res = await fetch(`/api/files/mkdir`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ path: currentPath + '/' + name })
      });
      if (res.ok) loadFiles(currentPath);
      else alert('Erro ao criar pasta');
    } catch (err) {
      alert(err.message);
    }
  };

  const handleUpload = async (files) => {
    if (!files || files.length === 0) return;
    
    for (let i = 0; i < files.length; i++) {
      const formData = new FormData();
      formData.append('file', files[i]);
      
      try {
        await fetch(`/api/files/upload?path=${encodeURIComponent(currentPath)}`, {
          method: 'POST',
          headers: { Authorization: `Bearer ${token}` },
          body: formData
        });
      } catch (err) {
        console.error('Erro no upload', err);
      }
    }
    loadFiles(currentPath);
  };

  const getIcon = (item) => {
    if (item.type === 'directory') return '📁';
    const ext = item.name.split('.').pop().toLowerCase();
    if (['jpg','png','gif','svg','webp'].includes(ext)) return '🖼️';
    if (['mp4','mkv','avi','mov'].includes(ext)) return '🎬';
    if (['mp3','wav','ogg','flac'].includes(ext)) return '🎵';
    if (['zip','tar','gz','rar'].includes(ext)) return '📦';
    if (['pdf','doc','docx','txt','md'].includes(ext)) return '📄';
    if (['js','jsx','css','html','json','yml','yaml','sh'].includes(ext)) return '🧑‍💻';
    return '📝';
  };

  // Breadcrumb generation
  const parts = currentPath.split('/').filter(Boolean);
  
  return (
    <div className="animate-fadein" style={{ height: '100%', display: 'flex', flexDirection: 'column' }}>
      
      {/* Toolbar */}
      <div className="files-toolbar">
        <div className="breadcrumb">
          <span 
            className={`breadcrumb-item ${parts.length === 0 ? 'current' : ''}`}
            onClick={() => handleNavigate('/')}
          >
            Root
          </span>
          {parts.map((part, i) => {
            const isLast = i === parts.length - 1;
            const path = '/' + parts.slice(0, i + 1).join('/');
            return (
              <React.Fragment key={path}>
                <span className="breadcrumb-sep">/</span>
                <span 
                  className={`breadcrumb-item ${isLast ? 'current' : ''}`}
                  onClick={() => !isLast && handleNavigate(path)}
                >
                  {part}
                </span>
              </React.Fragment>
            );
          })}
        </div>
        
        <div className="flex gap-2">
          <button className="btn btn-ghost btn-sm" onClick={handleMkdir}>+ Pasta</button>
          <button className="btn btn-ghost btn-sm" onClick={() => fileInputRef.current?.click()}>+ Arquivo</button>
          <button className="btn btn-ghost btn-sm" onClick={() => loadFiles(currentPath)}>🔄</button>
          <input 
            type="file" 
            ref={fileInputRef} 
            style={{ display: 'none' }} 
            multiple 
            onChange={(e) => handleUpload(e.target.files)} 
          />
        </div>
      </div>

      {/* Upload Zone */}
      <div 
        className={`upload-zone ${dragOver ? 'drag-over' : ''}`}
        onDragOver={(e) => { e.preventDefault(); setDragOver(true); }}
        onDragLeave={(e) => { e.preventDefault(); setDragOver(false); }}
        onDrop={(e) => { e.preventDefault(); setDragOver(false); handleUpload(e.dataTransfer.files); }}
        onClick={() => fileInputRef.current?.click()}
        style={{ padding: '16px', marginBottom: '16px' }}
      >
        <div className="upload-zone-icon">☁️</div>
        <div className="upload-zone-text">Arraste arquivos aqui para fazer upload na pasta atual</div>
      </div>

      {/* Main Area */}
      <div style={{ flex: 1, position: 'relative' }}>
        {loading ? (
          <div className="loading-center">
            <div className="spinner" />
            <span>Lendo diretório...</span>
          </div>
        ) : error ? (
          <div className="alert alert-error">{error}</div>
        ) : (
          <div className="files-grid">
            {currentPath !== '/' && (
              <div className="file-item" onClick={handleUpDir}>
                <div className="file-icon">⤴️</div>
                <div className="file-name">..</div>
              </div>
            )}
            
            {items.map(item => (
              <div 
                key={item.path}
                className={`file-item ${selected === item ? 'selected' : ''}`}
                onClick={() => {
                  if (item.type === 'directory') handleNavigate(item.path);
                  else setSelected(item);
                }}
                onContextMenu={(e) => handleContextMenu(e, item)}
              >
                <div className="file-icon">{getIcon(item)}</div>
                <div className="file-name" title={item.name}>{item.name}</div>
                {item.type !== 'directory' && <div className="file-size">{item.sizeFormatted}</div>}
              </div>
            ))}
            
            {items.length === 0 && currentPath !== '/' && (
              <div style={{ gridColumn: '1 / -1', textAlign: 'center', padding: '40px', color: 'var(--text-muted)' }}>
                Esta pasta está vazia
              </div>
            )}
          </div>
        )}
      </div>

      {/* Context Menu */}
      {contextMenu.show && (
        <div 
          className="context-menu" 
          style={{ left: contextMenu.x, top: contextMenu.y }}
          onClick={(e) => e.stopPropagation()}
        >
          {contextMenu.item?.type !== 'directory' && (
            <div className="context-menu-item" onClick={() => { handleDownload(contextMenu.item); setContextMenu({show:false}); }}>
              ⬇️ Download
            </div>
          )}
          <div className="context-menu-item" onClick={() => { handleRename(contextMenu.item); setContextMenu({show:false}); }}>
            ✏️ Renomear
          </div>
          <div className="context-menu-sep" />
          <div className="context-menu-item danger" onClick={() => { handleDelete(contextMenu.item); setContextMenu({show:false}); }}>
            🗑️ Excluir
          </div>
        </div>
      )}

    </div>
  );
}
