// store/auth.js — Estado global de autenticação (Zustand)
import { create } from 'zustand';

export const useAuthStore = create((set) => ({
  token: localStorage.getItem('gns_token') || null,
  user:  localStorage.getItem('gns_user')  || null,

  login: (token, user) => {
    localStorage.setItem('gns_token', token);
    localStorage.setItem('gns_user',  user);
    set({ token, user });
  },

  logout: () => {
    localStorage.removeItem('gns_token');
    localStorage.removeItem('gns_user');
    set({ token: null, user: null });
  },
}));
