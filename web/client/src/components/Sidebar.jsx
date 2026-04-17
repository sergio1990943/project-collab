import React from 'react';
import FilePanel from './FilePanel.jsx';
import '../styles/sidebar.css';

export default function Sidebar({
  conversations,
  activeConvId,
  onSelect,
  onNew,
  onDelete,
  onTogglePublic,
  currentUserId,
  sidebarTab,
  onTabChange,
}) {
  const myConversations = conversations.filter(c => c.user_id === currentUserId);
  const publicConversations = conversations.filter(c => c.is_public && c.user_id !== currentUserId);

  return (
    <div className="sidebar">
      <div className="sidebar-tabs">
        <button
          className={`sidebar-tab ${sidebarTab === 'conversations' ? 'active' : ''}`}
          onClick={() => onTabChange('conversations')}
        >
          对话
        </button>
        <button
          className={`sidebar-tab ${sidebarTab === 'files' ? 'active' : ''}`}
          onClick={() => onTabChange('files')}
        >
          知识库
        </button>
      </div>

      {sidebarTab === 'conversations' ? (
        <div className="sidebar-content">
          <button className="new-conv-btn" onClick={onNew}>
            <span>+</span> 新建对话
          </button>

          {myConversations.length > 0 && (
            <div className="conv-section">
              <div className="conv-section-title">我的对话</div>
              {myConversations.map(conv => (
                <ConversationItem
                  key={conv.id}
                  conv={conv}
                  isActive={conv.id === activeConvId}
                  isOwner={true}
                  onSelect={() => onSelect(conv.id)}
                  onDelete={() => onDelete(conv.id)}
                  onTogglePublic={() => onTogglePublic(conv)}
                />
              ))}
            </div>
          )}

          {publicConversations.length > 0 && (
            <div className="conv-section">
              <div className="conv-section-title">他人的公开对话</div>
              {publicConversations.map(conv => (
                <ConversationItem
                  key={conv.id}
                  conv={conv}
                  isActive={conv.id === activeConvId}
                  isOwner={false}
                  onSelect={() => onSelect(conv.id)}
                />
              ))}
            </div>
          )}

          {conversations.length === 0 && (
            <div className="sidebar-empty">还没有对话，点击上方按钮新建</div>
          )}
        </div>
      ) : (
        <FilePanel />
      )}
    </div>
  );
}

function ConversationItem({ conv, isActive, isOwner, onSelect, onDelete, onTogglePublic }) {
  return (
    <div className={`conv-item ${isActive ? 'active' : ''}`} onClick={onSelect}>
      <div className="conv-item-main">
        <span className="conv-title">{conv.title}</span>
        <div className="conv-meta">
          <span className="conv-creator">{conv.creator_name}</span>
          {conv.is_public ? (
            <span className="conv-badge public">公开</span>
          ) : (
            <span className="conv-badge private">私有</span>
          )}
        </div>
      </div>
      {isOwner && (
        <div className="conv-actions" onClick={e => e.stopPropagation()}>
          <button
            className="conv-action-btn"
            onClick={onTogglePublic}
            title={conv.is_public ? '设为私有' : '设为公开'}
          >
            {conv.is_public ? '🔓' : '🔒'}
          </button>
          <button className="conv-action-btn delete" onClick={onDelete} title="删除">
            ×
          </button>
        </div>
      )}
    </div>
  );
}
