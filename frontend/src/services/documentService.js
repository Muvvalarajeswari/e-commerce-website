import api from './api';

export async function listDocumentHistory(productId = '') {
  const params = {};
  if (productId && productId.trim()) {
    params.product_id = productId.trim();
  }
  const { data } = await api.get('/documents/history', { params });
  return data;
}

export async function getDocumentVersionHistory(documentId) {
  const { data } = await api.get(`/documents/${encodeURIComponent(documentId)}/history`);
  return data;
}

export async function uploadDocument({ title, category, product_id, file }, onUploadProgress) {
  const formData = new FormData();
  formData.append('title', title);
  formData.append('category', category);
  if (product_id && product_id.trim()) {
    formData.append('product_id', product_id.trim());
  }
  formData.append('file', file);

  const { data } = await api.post('/documents/upload', formData, {
    headers: {
      'Content-Type': 'multipart/form-data',
    },
    onUploadProgress,
  });

  return data;
}
