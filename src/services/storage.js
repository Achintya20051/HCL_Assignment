import { STORAGE_KEYS } from '../utils/constants.js';

function readJson(key, fallback = []) {
  if (typeof localStorage === 'undefined') return fallback;
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : fallback;
  } catch {
    return fallback;
  }
}

function writeJson(key, value) {
  if (typeof localStorage === 'undefined') return false;
  try {
    localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}

// API records and local records are persisted under separate keys
export const loadApiProducts = () => readJson(STORAGE_KEYS.API_PRODUCTS, []);
export const saveApiProducts = (products) => writeJson(STORAGE_KEYS.API_PRODUCTS, products);

export const loadLocalProducts = () => readJson(STORAGE_KEYS.LOCAL_PRODUCTS, []);
export const saveLocalProducts = (products) => writeJson(STORAGE_KEYS.LOCAL_PRODUCTS, products);

export const loadOrders = () => readJson(STORAGE_KEYS.ORDERS, []);
export const saveOrders = (orders) => writeJson(STORAGE_KEYS.ORDERS, orders);
