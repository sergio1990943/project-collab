import React, { useState } from 'react';
import { login } from '../api.js';
import '../styles/login.css';

export default function LoginPage({ onLogin }) {
  const [username, setUsername] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!username.trim()) return;

    setLoading(true);
    setError('');
    try {
      const data = await login(username.trim());
      onLogin(data.user);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="login-page">
      <div className="login-card">
        <div className="login-header">
          <div className="login-logo">
            <svg width="32" height="32" viewBox="0 0 32 32" fill="none">
              <rect width="32" height="32" rx="8" fill="#141413"/>
              <path d="M10 16L14 20L22 12" stroke="#faf9f5" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"/>
            </svg>
          </div>
          <h1>项目协同工作空间</h1>
          <p className="login-subtitle">多人与 AI 协作的共享工作区</p>
        </div>

        <form onSubmit={handleSubmit} className="login-form">
          <div className="input-group">
            <label htmlFor="username">输入你的名字</label>
            <input
              id="username"
              type="text"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              placeholder="例如：张三"
              maxLength={20}
              autoFocus
              disabled={loading}
            />
          </div>

          {error && <div className="login-error">{error}</div>}

          <button type="submit" className="login-btn" disabled={loading || !username.trim()}>
            {loading ? '进入中...' : '进入工作空间'}
          </button>
        </form>

        <p className="login-hint">
          不同的名字代表不同的身份，可以体验多人协作功能
        </p>
      </div>
    </div>
  );
}
