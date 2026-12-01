import api from './api';

export async function listAdminCustomers({ limit = 50, offset = 0 } = {}) {
  const { data } = await api.get('/admin/customers', {
    params: { limit, offset },
  });
  return data;
}

export async function listAdminOrders({ limit = 50, offset = 0 } = {}) {
  const { data } = await api.get('/admin/orders', {
    params: { limit, offset },
  });
  return data;
}

export async function createAdminOrderShipment(orderId, { courier_name, tracking_number, estimated_delivery = null }) {
  const { data } = await api.post(`/admin/orders/${encodeURIComponent(orderId)}/shipment`, {
    courier_name,
    tracking_number,
    estimated_delivery,
  });
  return data;
}

export async function updateAdminShipmentStatus(shipmentId, shipmentStatus) {
  const { data } = await api.patch(`/admin/shipments/${encodeURIComponent(shipmentId)}`, {
    shipment_status: shipmentStatus,
  });
  return data;
}

export async function listAdminReturns({ limit = 50, offset = 0 } = {}) {
  const { data } = await api.get('/admin/returns', {
    params: { limit, offset },
  });
  return data;
}

export async function approveAdminReturn(returnId) {
  const { data } = await api.patch(`/admin/returns/${encodeURIComponent(returnId)}/approve`);
  return data;
}

export async function rejectAdminReturn(returnId, reason) {
  const { data } = await api.patch(`/admin/returns/${encodeURIComponent(returnId)}/reject`, {
    reason,
  });
  return data;
}

export async function completeAdminReturn(returnId) {
  const { data } = await api.patch(`/admin/returns/${encodeURIComponent(returnId)}/complete`);
  return data;
}

export async function inspectAdminReturn(returnId, { resellable, note = null }) {
  const { data } = await api.patch(`/admin/returns/${encodeURIComponent(returnId)}/inspect`, {
    resellable,
    note,
  });
  return data;
}

export async function createAdminReturnRefund(returnId) {
  const { data } = await api.post(`/admin/returns/${encodeURIComponent(returnId)}/refund`);
  return data;
}

export async function listAdminRefunds({ limit = 50, offset = 0 } = {}) {
  const { data } = await api.get('/admin/refunds', {
    params: { limit, offset },
  });
  return data;
}

export async function processAdminRefund(refundId, paymentReference) {
  const { data } = await api.patch(
    `/admin/refunds/${encodeURIComponent(refundId)}/process`,
    null,
    { params: { payment_reference: paymentReference } }
  );
  return data;
}

export async function failAdminRefund(refundId, reason) {
  const { data } = await api.patch(
    `/admin/refunds/${encodeURIComponent(refundId)}/fail`,
    null,
    { params: { reason } }
  );
  return data;
}

export async function listAdminProducts({ limit = 100, offset = 0 } = {}) {
  const { data } = await api.get('/admin/products', {
    params: { limit, offset },
  });
  return data;
}

export async function createAdminProduct(payload) {
  const { data } = await api.post('/admin/products', payload);
  return data;
}

export async function updateAdminProduct(productId, payload) {
  const { data } = await api.patch(
    `/admin/products/${encodeURIComponent(productId)}`,
    payload
  );
  return data;
}

export async function uploadAdminProductsCsv(file, onUploadProgress) {
  const formData = new FormData();
  formData.append('file', file);

  const { data } = await api.post('/admin/products/upload-csv', formData, {
    headers: {
      'Content-Type': 'multipart/form-data',
    },
    onUploadProgress,
  });

  return data;
}
