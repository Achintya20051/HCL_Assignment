import { LOW_STOCK_THRESHOLD } from '../utils/constants.js';
import { formatCurrency, roundAmount } from '../utils/helpers.js';
import { escapeHtml, getAllProducts } from './management.js';

export function computeDashboardMetrics(apiProducts = [], localProducts = [], orders = []) {
  const allProducts = getAllProducts(apiProducts, localProducts);
  const totalRevenue = roundAmount(
    orders.reduce((sum, order) => sum + (order.invoice?.finalPayable || 0), 0)
  );
  const lowStockItems = allProducts
    .filter(({ stock }) => stock <= LOW_STOCK_THRESHOLD)
    .sort((a, b) => a.stock - b.stock);

  return {
    totalProducts: allProducts.length,
    apiCount: apiProducts.length,
    localCount: localProducts.length,
    totalOrders: orders.length,
    totalRevenue,
    lowStockItems,
  };
}

export function renderDashboardSection(metrics) {
  const { totalProducts, apiCount, localCount, totalOrders, totalRevenue, lowStockItems } =
    metrics;

  const alertTags = lowStockItems.length
    ? lowStockItems
        .slice(0, 8)
        .map(
          ({ title, stock }) =>
            `<span class="badge ${
              stock <= 0 ? 'badge-out-of-stock' : 'badge-low-stock'
            }">${escapeHtml(title)}: ${stock} left</span>`
        )
        .join('')
    : '<span class="muted">All products have healthy stock levels.</span>';

  return `
    <section class="dashboard-grid">
      <div class="kpi-card">
        <span class="kpi-label">Total Products</span>
        <strong class="kpi-value">${totalProducts}</strong>
        <span class="kpi-sub">API: ${apiCount} | Local: ${localCount}</span>
      </div>
      <div class="kpi-card">
        <span class="kpi-label">Total Orders</span>
        <strong class="kpi-value">${totalOrders}</strong>
        <span class="kpi-sub">Confirmed orders</span>
      </div>
      <div class="kpi-card">
        <span class="kpi-label">Total Revenue</span>
        <strong class="kpi-value">${formatCurrency(totalRevenue)}</strong>
        <span class="kpi-sub">Includes discount &amp; tax</span>
      </div>
      <div class="kpi-card">
        <span class="kpi-label">Low / Out-of-Stock Alerts</span>
        <strong class="kpi-value ${lowStockItems.length ? 'text-warn' : ''}">${
          lowStockItems.length
        }</strong>
        <span class="kpi-sub">Stock &le; ${LOW_STOCK_THRESHOLD}</span>
      </div>
    </section>

    <section class="card alerts-strip">
      <strong>Low-Stock Alerts:</strong>
      <div class="alerts-list">${alertTags}</div>
    </section>
  `;
}
