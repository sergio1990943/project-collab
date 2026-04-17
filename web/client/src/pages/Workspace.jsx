import React, { useState, useEffect, useCallback } from 'react';
import Sidebar from '../components/Sidebar.jsx';
import ChatView from '../components/ChatView.jsx';
import EmptyState from '../components/EmptyState.jsx';
import { getConversations, createConversation, deleteConversation, updateConversation } from '../api.js';
import '../styles/workspace.css';

export default function Workspace({ user, onLogout }) {
  const [conversations, setConversations] = useState([]);
  const [activeConvId, setActiveConvId] = useState(null);
  const [sidebarTab, setSidebarTab] = useState('conversations');

  const loadConversations = useCallback(async () => {
    try {
      const data = await getConversations(user.id);
      setConversations(data.conversations);
    } catch (err) {
      console.error('加载对话失败:', err);
    }
  }, [user.id]);

  useEffect(() => {
    loadConversations();
  }, [loadConversations]);

  const handleNewConversation = async () => {
    try {
      const data = await createConversation(user.id, '新对话', false);
      setConversations(prev => [data.conversation, ...prev]);
      setActiveConvId(data.conversation.id);
      setSidebarTab('conversations');
    } catch (err) {
      console.error('创建对话失败:', err);
    }
  };

  const handleDeleteConversation = async (id) => {
    try {
      await deleteConversation(id, user.id);
      setConversations(prev => prev.filter(c => c.id !== id));
      if (activeConvId === id) setActiveConvId(null);
    } catch (err) {
      console.error('删除对话失败:', err);
    }
  };

  const handleTogglePublic = async (conv) => {
    try {
      const data = await updateConversation(conv.id, {
        is_public: !conv.is_public,
        user_id: user.id,
      });
      setConversations(prev =>
        prev.map(c => (c.id === data.conversation.id ? data.conversation : c))
      );
    } catch (err) {
      console.error('更新对话失败:', err);
    }
  };

  const handleUpdateTitle = async (conv, title) => {
    try {
      const data = await updateConversation(conv.id, { title, user_id: user.id });
      setConversations(prev =>
        prev.map(c => (c.id === data.conversation.id ? data.conversation : c))
      );
    } catch (err) {
      console.error('更新标题失败:', err);
    }
  };

  const activeConv = conversations.find(c => c.id === activeConvId);
  const isOwner = activeConv && activeConv.user_id === user.id;

  return (
    <div className="workspace">
      <div className="workspace-header">
        <div className="header-left">
          <svg width="24" height="24" viewBox="0 0 32 32" fill="none">
            <rect width="32" height="32" rx="8" fill="#141413"/>
            <path d="M10 16L14 20L22 12" stroke="#faf9f5" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"/>
          </svg>
          <span className="header-title">项目协同工作空间</span>
        </div>
        <div className="header-right">
          <span className="header-user">{user.username}</span>
          <button className="header-logout" onClick={onLogout}>退出</button>
        </div>
      </div>

      <div className="workspace-body">
        <Sidebar
          conversations={conversations}
          activeConvId={activeConvId}
          onSelect={setActiveConvId}
          onNew={handleNewConversation}
          onDelete={handleDeleteConversation}
          onTogglePublic={handleTogglePublic}
          currentUserId={user.id}
          sidebarTab={sidebarTab}
          onTabChange={setSidebarTab}
        />

        <div className="workspace-main">
          {activeConv ? (
            <ChatView
              conversation={activeConv}
              user={user}
              isOwner={isOwner}
              onUpdateTitle={handleUpdateTitle}
              onTogglePublic={handleTogglePublic}
            />
          ) : (
            <EmptyState onNew={handleNewConversation} />
          )}
        </div>
      </div>
    </div>
  );
}
