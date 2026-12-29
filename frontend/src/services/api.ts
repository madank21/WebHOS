import axios from 'axios';

const api = axios.create({
  baseURL: '/api',
  withCredentials: true,
});

api.interceptors.request.use((config) => {
  if (['post', 'put', 'patch', 'delete'].includes(config.method?.toLowerCase() ?? '')) {
    const csrfCookie = document.cookie
      .split('; ')
      .find((cookie) => cookie.startsWith('csrf_token='));
    if (csrfCookie) {
      config.headers['X-CSRF-Token'] = decodeURIComponent(csrfCookie.slice('csrf_token='.length));
    }
  }
  return config;
});

export default api;
