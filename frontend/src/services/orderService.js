import api from './api';

export async function getCustomerOrders({ limit = 20, offset = 0 } = {}) {
  const { data } = await api.get('/customer/orders', {
    params: { limit, offset },
  });
  return data;
}

export async function trackCustomerOrder(orderId) {
  const { data } = await api.get(`/customer/orders/${encodeURIComponent(orderId)}/tracking`);
  return data;
}

export async function cancelCustomerOrder(orderId) {
  const { data } = await api.post(`/customer/orders/${encodeURIComponent(orderId)}/cancel`);
  return data;
}

export async function createCustomerOrder({ items, payment_method = 'cod' }) {
  const { data } = await api.post('/customer/orders', {
    payment_method,
    items,
  });
  return data;
}

export async function simulateCustomerPayment(orderId, outcome) {
  const { data } = await api.post(
    `/customer/orders/${encodeURIComponent(orderId)}/simulate-payment`,
    { outcome }
  );
  return data;
}

export async function createReturnRequest(orderId, { reason, comments = null, items }) {
  const { data } = await api.post(
    `/customer/orders/${encodeURIComponent(orderId)}/returns`,
    {
      reason,
      comments,
      items,
    }
  );
  return data;
}

export async function getCustomerReturns() {
  const { data } = await api.get('/customer/returns');
  return data;
}

export async function getCustomerRefunds() {
  const { data } = await api.get('/customer/refunds');
  return data;
}

export async function getCustomerReviews() {
  const { data } = await api.get('/customer/reviews');
  return data;
}

export async function upsertProductReview(productId, { rating, review_text = null }) {
  const { data } = await api.put(
    `/customer/products/${encodeURIComponent(productId)}/review`,
    { rating, review_text }
  );
  return data;
}
