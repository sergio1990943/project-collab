import React, { useState, useEffect, useRef } from 'react';
import { getFiles, uploadFile, deleteFile } from '../api.js';
import '../styles/files.css';

export default function FilePanel() {
  const [files, setFiles] = useState([]);
  const [loading, setLoading] = useState(false);
  const fileInputRef = useRef(null);

  const loadFiles = async () => {
    try {
      const data = await getFiles();
      setFiles(data.files);
    } catch (err) {
      console.error('加载文件失败:', err);
    }
  };

  useEffect(() => {
    loadFiles();
  }, []);

  const handleUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setLoading(true);
    try {
      await uploadFile(file);
      await loadFiles();
    } catch (err) {
      console.error('上传失败:', err);
    } finally {
      setLoading(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleDelete = async (filename) => {
    if (!confirm(`确定删除 "${filename}"？`)) return;
    try {
      await deleteFile(filename);
      await loadFiles();
    } catch (err) {
      console.error('删除失败:', err);
    }
  };

  const formatSize = (bytes) => {
    if (bytes < 1024) return bytes + ' B';
    if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + ' KB';
    return (bytes / (1024 * 1024)).toFixed(1) + ' MB';
  };

  return (
    <div className="file-panel">
      <div className="file-panel-header">
        <input
          ref={fileInputRef}
          type="file"
          onChange={handleUpload}
          style={{ display: 'none' }}
        />
        <button
          className="upload-btn"
          onClick={() => fileInputRef.current?.click()}
          disabled={loading}
        >
          {loading ? '上传中...' : '上传文件'}
        </button>
      </div>

      <div className="file-list">
        {files.length === 0 ? (
          <div className="file-empty">知识库暂无文件</div>
        ) : (
          files.map(file => (
            <div key={file.name} className="file-item">
              <div className="file-info">
                <span className="file-icon">📄</span>
                <div className="file-details">
                  <span className="file-name">{file.name}</span>
                  <span className="file-size">{formatSize(file.size)}</span>
                </div>
              </div>
              <button
                className="file-delete"
                onClick={() => handleDelete(file.name)}
                title="删除"
              >
                ×
              </button>
            </div>
          ))
        )}
      </div>
    </div>
  );
}
