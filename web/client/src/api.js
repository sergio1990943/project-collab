const API_BASE = '/api';

async function request(path, options = {}) {
  const res = await fetch(`${API_BASE}${path}`, {
    headers: { 'Content-Type': 'application/json', ...options.headers },
    ...options,
  });
  if (!res.ok) {
    const error = await res.json().catch(() => ({ error: '请求失败' }));
    throw new Error(error.error || '请求失败');
  }
  return res.json();
}

// 用户
export const login = (username) =>
  request('/auth/login', { method: 'POST', body: JSON.stringify({ username }) });

// 对话
export const getConversations = (userId) =>
  request(`/conversations?user_id=${userId}`);

export const createConversation = (userId, title, isPublic) =>
  request('/conversations', {
    method: 'POST',
    body: JSON.stringify({ user_id: userId, title, is_public: isPublic }),
  });

export const updateConversation = (id, data) =>
  request(`/conversations/${id}`, {
    method: 'PATCH',
    body: JSON.stringify(data),
  });

export const deleteConversation = (id, userId) =>
  request(`/conversations/${id}?user_id=${userId}`, { method: 'DELETE' });

// 消息
export const getMessages = (conversationId, userId) =>
  request(`/conversations/${conversationId}/messages?user_id=${userId}`);

// 流式发送消息
export async function sendMessageStream(conversationId, content, userId, username, onDelta, onDone, onError) {
  try {
    const res = await fetch(`${API_BASE}/conversations/${conversationId}/messages`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ content, user_id: userId, username }),
    });

    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    let buffer = '';

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;

      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split('\n');
      buffer = lines.pop() || '';

      for (const line of lines) {
        if (line.startsWith('data: ')) {
          try {
            const data = JSON.parse(line.slice(6));
            if (data.type === 'delta') onDelta(data.content);
            else if (data.type === 'done') onDone?.();
            else if (data.type === 'error') onError?.(data.message);
          } catch {}
        }
      }
    }
  } catch (err) {
    onError?.(err.message);
  }
}

// 文件
export const getFiles = () => request('/files');

export const getFileContent = (filename) => request(`/files/${encodeURIComponent(filename)}`);

export const deleteFile = (filename) =>
  request(`/files/${encodeURIComponent(filename)}`, { method: 'DELETE' });

export async function uploadFile(file) {
  const formData = new FormData();
  formData.append('file', file);
  const res = await fetch(`${API_BASE}/files/upload`, { method: 'POST', body: formData });
  if (!res.ok) throw new Error('上传失败');
  return res.json();
}
