import { PRODUCTS_API_URL } from '../utils/constants.js';

/**
 * Fetch initial sample products from DummyJSON asynchronously.
 * Checks HTTP response status and catches network/parse failures for retry support.
 */
export async function fetchInitialProducts(url = PRODUCTS_API_URL) {
  try {
    const response = await fetch(url);
    if (!response.ok) {
      throw new Error(`API request failed with status ${response.status}`);
    }

    const data = await response.json();
    const rawList = Array.isArray(data.products) ? data.products : [];

    const products = rawList.map(({ id, title, category, price, stock }) => ({
      id: `api-${id}`,
      title: String(title),
      category: String(category),
      price: Number(price),
      stock: Number(stock),
      source: 'api',
    }));

    return { ok: true, products, error: null };
  } catch (error) {
    return {
      ok: false,
      products: [],
      error: error.message || 'Unable to load products from API.',
    };
  }
}
