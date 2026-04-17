import React from 'react';
import '../styles/empty.css';

export default function EmptyState({ onNew }) {
  return (
    <div className="empty-state">
      <div className="empty-icon">
        <svg width="48" height="48" viewBox="0 0 48 48" fill="none">
          <rect x="4" y="8" width="40" height="32" rx="6" stroke="#e8e6dc" strokeWidth="2"/>
          <path d="M16 22h16M16 28h10" stroke="#b0aea5" strokeWidth="2" strokeLinecap="round"/>
        </svg>
      </div>
      <h2>开始一段新对话</h2>
      <p>与 AI 助手协作，管理项目知识库</p>
      <button className="empty-btn" onClick={onNew}>新建对话</button>
    </div>
  );
}
