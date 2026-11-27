import api from './api';

export async function loginCustomer({ identifier, password }) {
  const { data } = await api.post('/auth/login', { identifier, password });
  return data;
}

export async function loginAdmin({ identifier, password }) {
  const { data } = await api.post('/admin/login', { identifier, password });
  return data;
}

export async function getMyProfile() {
  const { data } = await api.get('/auth/me');
  return data;
}

export async function requestRegistrationOtp({ username, email }) {
  const { data } = await api.post('/auth/register/request-otp', { username, email });
  return data;
}

export async function verifyRegistrationOtp({ email, otp }) {
  const { data } = await api.post('/auth/register/verify-otp', { email, otp });
  return data;
}

export async function completeRegistration({ email, password, confirm_password }) {
  const { data } = await api.post('/auth/register/complete', {
    email,
    password,
    confirm_password,
  });
  return data;
}

export async function requestPasswordResetOtp({ email }) {
  const { data } = await api.post('/auth/forgot-password/request-otp', { email });
  return data;
}

export async function verifyPasswordResetOtp({ email, otp }) {
  const { data } = await api.post('/auth/forgot-password/verify-otp', { email, otp });
  return data;
}

export async function resetPassword({ email, new_password, confirm_password }) {
  const { data } = await api.post('/auth/forgot-password/reset', {
    email,
    new_password,
    confirm_password,
  });
  return data;
}
