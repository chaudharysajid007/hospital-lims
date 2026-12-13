import axios from 'axios';

const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL,
});

api.interceptors.request.use((config) => {
  const token = sessionStorage.getItem('token');
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

api.interceptors.response.use(
  (res) => res,
  (err) => {
    // Too many requests: make sure every page shows a clear message, even if the server sent plain text
    if (err.response?.status === 429 && !err.response.data?.message) {
      err.response.data = { message: 'Too many requests. Please wait a few minutes and try again.' };
    }
    if (err.response?.status === 401 && window.location.pathname !== '/login') {
      sessionStorage.removeItem('token');
      sessionStorage.removeItem('user');
      // Come back to the same page after logging in again
      const here = window.location.pathname + window.location.search;
      window.location.href = '/login?next=' + encodeURIComponent(here);
    }
    return Promise.reject(err);
  }
);

export default api;
