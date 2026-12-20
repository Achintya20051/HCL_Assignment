import { formatCurrency, roundAmount } from '../utils/helpers.js';
import { escapeHtml } from './management.js';

export function buildInventorySummary(products = []) {
  const byCategory = products.reduce((acc, { category, stock, price }) => {
    const key = category || 'Uncategorized';
    if (!acc[key]) {
      acc[key] = { category: key, count: 0, units: 0, value: 0 };
    }
    acc[key].count += 1;
    acc[key].units += Number(stock);
    acc[key].value = roundAmount(acc[key].value + Number(price) * Number(stock));
    return acc;
  }, {});

  return Object.values(byCategory).sort((a, b) => b.value - a.value);
}

export function buildSalesSummary(orders = []) {
  const byProduct = orders.reduce((acc, order) => {
    for (const { productId, title, quantity, amount } of order.items || []) {
      if (!acc[productId]) {
        acc[productId] = { title, unitsSold: 0, revenue: 0 };
      }
      acc[productId].unitsSold += Number(quantity);
      acc[productId].revenue = roundAmount(acc[productId].revenue + Number(amount));
    }
    return acc;
  }, {});

  return Object.values(byProduct).sort((a, b) => b.revenue - a.revenue);
}

export function renderReportsSection({ products = [], orders = [] }) {
  const categorySummary = buildInventorySummary(products);
  const salesSummary = buildSalesSummary(orders);

  const categoryRows = categorySummary.length
    ? categorySummary
        .map(
          ({ category, count, units, value }) => `
            <tr>
              <td>${escapeHtml(category)}</td>
              <td>${count}</td>
              <td>${units}</td>
              <td>${formatCurrency(value)}</td>
            </tr>
          `
        )
        .join('')
    : '<tr><td colspan="4" class="empty-state">No inventory data available.</td></tr>';

  const orderRows = orders.length
    ? [...orders]
        .reverse()
        .map(({ id, createdAt, items, invoice }) => {
          const itemList = items
            .map((i) => `${escapeHtml(i.title)} x${i.quantity}`)
            .join(', ');
          return `
            <tr>
              <td><code>${escapeHtml(id)}</code></td>
              <td>${new Date(createdAt).toLocaleString()}</td>
              <td>${itemList}</td>
              <td>${formatCurrency(invoice.subtotal)}</td>
              <td>-${formatCurrency(invoice.discountAmount)} (${invoice.discountRate}%)</td>
              <td>${formatCurrency(invoice.taxAmount)} (${invoice.taxRate}%)</td>
              <td><strong>${formatCurrency(invoice.finalPayable)}</strong></td>
            </tr>
          `;
        })
        .join('')
    : '<tr><td colspan="7" class="empty-state">No orders confirmed yet.</td></tr>';

  const topSoldList = salesSummary.length
    ? salesSummary
        .slice(0, 5)
        .map(
          ({ title, unitsSold, revenue }) =>
            `<li>${escapeHtml(title)} — ${unitsSold} units (${formatCurrency(revenue)})</li>`
        )
        .join('')
    : '<li class="muted">No sales recorded yet.</li>';

  return `
    <div class="grid-two">
      <section class="card">
        <h2>Inventory Summary by Category</h2>
        <div class="table-wrap">
          <table>
            <thead>
              <tr><th>Category</th><th>Products</th><th>Units</th><th>Stock Value</th></tr>
            </thead>
            <tbody>${categoryRows}</tbody>
          </table>
        </div>
      </section>

      <section class="card">
        <h2>Top Sold Products</h2>
        <ol class="top-list">${topSoldList}</ol>
      </section>
    </div>

    <section class="card">
      <h2>Order History &amp; Invoices (${orders.length})</h2>
      <div class="table-wrap">
        <table>
          <thead>
            <tr>
              <th>Order ID</th>
              <th>Date</th>
              <th>Items</th>
              <th>Subtotal</th>
              <th>Discount</th>
              <th>Tax</th>
              <th>Final Payable</th>
            </tr>
          </thead>
          <tbody>${orderRows}</tbody>
        </table>
      </div>
    </section>
  `;
}
