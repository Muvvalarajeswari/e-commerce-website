import api from './api';

export async function listProducts({ category = '', search = '', limit = 50, offset = 0 } = {}) {
  const params = { limit, offset };
  if (category && category.trim()) params.category = category.trim();
  if (search && search.trim()) params.search = search.trim();

  const { data } = await api.get('/products', { params });
  return data;
}

export async function getProductById(productId) {
  const { data } = await api.get(`/products/${encodeURIComponent(productId)}`);
  return data;
}

export async function getProductReviews(productId) {
  const { data } = await api.get(`/products/${encodeURIComponent(productId)}/reviews`);
  return data;
}
