import React, { useState, useEffect, useRef } from 'react';
import ReactMarkdown from 'react-markdown';
import { getMessages, sendMessageStream } from '../api.js';
import '../styles/chat.css';

// 预处理 Markdown，修正模型把表格挤成一行的问题
function fixMarkdown(text) {
  if (!text) return text;
  
  return text.split('\n').map(line => {
    // 只处理一行内有超多 | 的情况（正常表格行不会有超过 20 个 |）
    const pipeCount = (line.match(/\|/g) || []).length;
    if (pipeCount < 10) return line;
    
    // 找表头列数：第一组连续的 --- 单元格
    const parts = line.split('|');
    let colCount = 0;
    let foundSep = false;
    for (let i = 1; i < parts.length; i++) {
      if (/^\s*-{3,}\s*$/.test(parts[i])) {
        if (!foundSep) foundSep = true;
        colCount++;
      } else if (foundSep) {
        break;
      }
    }
    
    if (colCount === 0) return line;
    
    // 按 colCount 列拆行，每行 colCount+1 个 |（含首尾）
    const cells = parts.slice(1, -1); // 去掉首尾空字符串
    const rows = [];
    for (let i = 0; i < cells.length; i += colCount) {
      const row = cells.slice(i, i + colCount);
      if (row.length === colCount) {
        rows.push('| ' + row.map(c => c.trim()).join(' | ') + ' |');
      }
    }
    
    return rows.join('\n');
  }).join('\n');
}

function MarkdownContent({ content }) {
  return <ReactMarkdown>{fixMarkdown(content)}</ReactMarkdown>;
}

export default function ChatView({ conversation, user, isOwner, onUpdateTitle, onTogglePublic }) {
  const [messages, setMessages] = useState([]);
  const [input, setInput] = useState('');
  const [streaming, setStreaming] = useState(false);
  const [streamingContent, setStreamingContent] = useState('');
  const messagesEndRef = useRef(null);
  const prevConvIdRef = useRef(null);

  useEffect(() => {
    if (conversation.id !== prevConvIdRef.current) {
      prevConvIdRef.current = conversation.id;
      setMessages([]);
      setStreamingContent('');
      loadMessages();
    }
  }, [conversation.id]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, streamingContent]);

  const loadMessages = async () => {
    try {
      const data = await getMessages(conversation.id, user.id);
      setMessages(data.messages);
    } catch (err) {
      console.error('加载消息失败:', err);
    }
  };

  const handleSend = async () => {
    if (!input.trim() || streaming) return;

    const userMessage = input.trim();
    setInput('');
    setStreaming(true);
    setStreamingContent('');

    // 立即在界面上显示用户消息
    const tempUserMsg = {
      id: Date.now(),
      role: 'user',
      content: userMessage,
      username: user.username,
      created_at: new Date().toISOString(),
    };
    setMessages(prev => [...prev, tempUserMsg]);

    let fullContent = '';

    await sendMessageStream(
      conversation.id,
      userMessage,
      user.id,
      user.username,
      (delta) => {
        fullContent += delta;
        setStreamingContent(fullContent);
      },
      () => {
        // 完成后添加到消息列表
        setMessages(prev => [
          ...prev,
          {
            id: Date.now() + 1,
            role: 'assistant',
            content: fullContent,
            created_at: new Date().toISOString(),
          },
        ]);
        setStreamingContent('');
        setStreaming(false);

        // 如果是第一条消息，用 AI 回复的前 20 个字符更新标题
        if (messages.length === 0 && fullContent && isOwner) {
          const title = fullContent.slice(0, 20).replace(/\n/g, ' ') + (fullContent.length > 20 ? '...' : '');
          onUpdateTitle(conversation, title);
        }
      },
      (error) => {
        console.error('流式错误:', error);
        setStreamingContent('');
        setStreaming(false);
      }
    );
  };

  const handleKeyDown = (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  };

  return (
    <div className="chat-view">
      <div className="chat-header">
        <div className="chat-header-info">
          <h2 className="chat-title">{conversation.title}</h2>
          <div className="chat-header-meta">
            <span className="chat-creator">由 {conversation.creator_name} 创建</span>
            {conversation.is_public ? (
              <span className="chat-visibility public">公开</span>
            ) : (
              <span className="chat-visibility private">私有</span>
            )}
          </div>
        </div>
        {isOwner && (
          <button
            className="visibility-toggle"
            onClick={() => onTogglePublic(conversation)}
          >
            {conversation.is_public ? '设为私有' : '设为公开'}
          </button>
        )}
      </div>

      <div className="chat-messages">
        {messages.map(msg => (
          <div key={msg.id} className={`message ${msg.role}`}>
            <div className="message-avatar">
              {msg.role === 'user' ? (
                <span className="avatar-text">{(msg.username || '用户')[0]}</span>
              ) : (
                <span className="avatar-ai">AI</span>
              )}
            </div>
            <div className="message-body">
              <div className="message-sender">
                {msg.role === 'user' ? (msg.username || '用户') : '项目助手'}
              </div>
              <div className="message-content">
                {msg.role === 'assistant' ? <MarkdownContent content={msg.content} /> : msg.content}
              </div>
            </div>
          </div>
        ))}

        {streaming && !streamingContent && (
          <div className="message assistant">
            <div className="message-avatar">
              <span className="avatar-ai">AI</span>
            </div>
            <div className="message-body">
              <div className="message-sender">项目助手</div>
              <div className="message-thinking">
                <span className="thinking-dot"></span>
                <span className="thinking-dot"></span>
                <span className="thinking-dot"></span>
              </div>
            </div>
          </div>
        )}

        {streamingContent && (
          <div className="message assistant">
            <div className="message-avatar">
              <span className="avatar-ai">AI</span>
            </div>
            <div className="message-body">
              <div className="message-sender">项目助手</div>
              <div className="message-content"><MarkdownContent content={streamingContent} /><span className="cursor-blink">▍</span></div>
            </div>
          </div>
        )}

        <div ref={messagesEndRef} />
      </div>

      {isOwner ? (
        <div className="chat-input-area">
          <div className="chat-input-wrapper">
            <textarea
              className="chat-input"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={handleKeyDown}
              placeholder="输入消息，按 Enter 发送..."
              rows={1}
              disabled={streaming}
            />
            <button
              className="send-btn"
              onClick={handleSend}
              disabled={!input.trim() || streaming}
            >
              {streaming ? (
                <span className="sending-dot">···</span>
              ) : (
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <line x1="22" y1="2" x2="11" y2="13"/>
                  <polygon points="22 2 15 22 11 13 2 9 22 2"/>
                </svg>
              )}
            </button>
          </div>
        </div>
      ) : (
        <div className="chat-readonly-bar">
          你正在查看 {conversation.creator_name} 的公开对话（只读）
        </div>
      )}
    </div>
  );
}
