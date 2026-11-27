import api from './api';

export async function sendChatMessage({ question, product_id = null }) {
  const payload = { question };
  if (product_id && product_id.trim()) {
    payload.product_id = product_id.trim();
  }
  const { data } = await api.post('/chat', payload);
  return data;
}

export async function getChatHistory({ limit = 20, offset = 0 } = {}) {
  const { data } = await api.get('/chat/history', {
    params: { limit, offset },
  });
  return data;
}

export async function checkBackendHealth() {
  const { data } = await api.get('/health', { timeout: 5000 });
  return data;
}
