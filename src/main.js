import './styles.css';
import { DEFAULT_DISCOUNT_RATE, TAX_RATE } from './utils/constants.js';
import { demonstrateJsFundamentals, formatCurrency } from './utils/helpers.js';
import { fetchInitialProducts } from './services/api.js';
import {
  loadApiProducts,
  loadLocalProducts,
  loadOrders,
  saveApiProducts,
  saveLocalProducts,
  saveOrders,
} from './services/storage.js';
import {
  addLocalProduct,
  calculateInvoice,
  confirmOrder,
  createDiscountCalculator,
  deleteProductFromLists,
  escapeHtml,
  filterProducts,
  getAllProducts,
  getCategories,
  renderManagementSection,
  updateProductInLists,
  updateProductStock,
} from './modules/management.js';
import { computeDashboardMetrics, renderDashboardSection } from './modules/dashboard.js';
import { renderReportsSection } from './modules/reports.js';

const appEl = document.querySelector('#app');

// Two independent closure-based discount calculator instances
const standardCalc = createDiscountCalculator(DEFAULT_DISCOUNT_RATE);
const promoCalc = createDiscountCalculator(15);

const state = {
  apiProducts: loadApiProducts(),
  localProducts: loadLocalProducts(),
  orders: loadOrders(),
  filters: { search: '', category: 'all', maxPrice: '', availability: 'all' },
  editingId: null,
  cartItems: [],
  activeCalculatorKey: 'standard',
  feedback: null,
  apiError: null,
  isLoadingApi: false,
};

const getActiveCalculator = () =>
  state.activeCalculatorKey === 'promo' ? promoCalc : standardCalc;

function setFeedback(type, message) {
  state.feedback = { type, message };
}

function handleOrderNotification(order) {
  setFeedback(
    'success',
    `Order ${order.id} confirmed! Final payable: ${formatCurrency(
      order.invoice.finalPayable
    )}.`
  );
}

async function syncApiProducts() {
  state.isLoadingApi = true;
  state.apiError = null;
  render();

  const result = await fetchInitialProducts();
  state.isLoadingApi = false;

  if (!result.ok) {
    state.apiError = result.error;
    render();
    return;
  }

  state.apiProducts = result.products;
  saveApiProducts(state.apiProducts);
  setFeedback('info', `Loaded ${result.products.length} sample products from API.`);
  render();
}

function render() {
  const allProducts = getAllProducts(state.apiProducts, state.localProducts);
  const categories = getCategories(allProducts);
  const filteredProducts = filterProducts(allProducts, state.filters);
  const editingProduct = state.editingId
    ? allProducts.find((p) => p.id === state.editingId) || null
    : null;

  const activeCalc = getActiveCalculator();
  const cartWithPrices = state.cartItems
    .map((item) => {
      const prod = allProducts.find((p) => p.id === item.productId);
      return prod ? { ...item, price: prod.price } : null;
    })
    .filter(Boolean);
  const invoicePreview = calculateInvoice(cartWithPrices, activeCalc, TAX_RATE, false);
  const metrics = computeDashboardMetrics(
    state.apiProducts,
    state.localProducts,
    state.orders
  );

  const apiBanner = state.apiError
    ? `
      <div class="banner banner-error">
        <span>API Error: ${escapeHtml(state.apiError)}</span>
        <button type="button" id="retry-api-btn" class="btn-sm">Retry</button>
      </div>
    `
    : '';

  const feedbackBanner = state.feedback
    ? `
      <div class="banner banner-${state.feedback.type}">
        <span>${escapeHtml(state.feedback.message)}</span>
        <button type="button" id="dismiss-feedback" class="btn-sm">Dismiss</button>
      </div>
    `
    : '';

  appEl.innerHTML = `
    <main class="container">
      <header class="app-header">
        <div>
          <h1>Smart Inventory &amp; Order Management System</h1>
          <span class="muted">Manage products, track stock, and process validated customer orders</span>
        </div>
        <div class="header-actions">
          <button type="button" id="refresh-api-btn" ${
            state.isLoadingApi ? 'disabled' : ''
          }>
            ${state.isLoadingApi ? 'Loading API...' : 'Refresh API Data'}
          </button>
        </div>
      </header>

      ${apiBanner}
      ${feedbackBanner}
      ${renderDashboardSection(metrics)}
      ${renderManagementSection({
        filteredProducts,
        categories,
        filters: state.filters,
        editingProduct,
        cartItems: state.cartItems,
        allProducts,
        invoicePreview,
        activeCalculatorKey: state.activeCalculatorKey,
        standardCalc,
        promoCalc,
      })}
      ${renderReportsSection({ products: allProducts, orders: state.orders })}
    </main>
  `;
}

// Event delegation for clicks
appEl.addEventListener('click', (event) => {
  const target = event.target;

  if (target.id === 'refresh-api-btn' || target.id === 'retry-api-btn') {
    syncApiProducts();
    return;
  }
  if (target.id === 'dismiss-feedback') {
    state.feedback = null;
    render();
    return;
  }
  if (target.id === 'cancel-edit') {
    state.editingId = null;
    render();
    return;
  }
  if (target.id === 'apply-discount-rate') {
    const rateInput = appEl.querySelector('#discount-rate-input');
    const result = getActiveCalculator().setRate(rateInput.value);
    if (!result.ok) {
      setFeedback('error', result.error);
    } else {
      setFeedback('info', `Discount rule updated to ${result.rate}%.`);
    }
    render();
    return;
  }
  if (target.id === 'confirm-order-btn') {
    const result = confirmOrder({
      apiProducts: state.apiProducts,
      localProducts: state.localProducts,
      cartItems: state.cartItems,
      discountCalculator: getActiveCalculator(),
      onOrderComplete: handleOrderNotification,
    });

    if (!result.ok) {
      setFeedback('error', result.error);
      render();
      return;
    }

    state.apiProducts = result.apiProducts;
    state.localProducts = result.localProducts;
    state.orders = [...state.orders, result.order];
    state.cartItems = [];
    saveApiProducts(state.apiProducts);
    saveLocalProducts(state.localProducts);
    saveOrders(state.orders);
    render();
    return;
  }

  const actionBtn = target.closest('[data-action]');
  if (!actionBtn) return;

  const row = actionBtn.closest('tr[data-id]');
  if (!row) return;
  const { id } = row.dataset;
  const { action } = actionBtn.dataset;

  if (action === 'edit') {
    state.editingId = id;
    state.feedback = null;
    render();
    return;
  }

  if (action === 'delete') {
    const next = deleteProductFromLists(state.apiProducts, state.localProducts, id);
    state.apiProducts = next.apiProducts;
    state.localProducts = next.localProducts;
    state.cartItems = state.cartItems.filter((item) => item.productId !== id);
    if (state.editingId === id) state.editingId = null;
    saveApiProducts(state.apiProducts);
    saveLocalProducts(state.localProducts);
    setFeedback('info', 'Product deleted.');
    render();
    return;
  }

  if (action === 'update-stock') {
    const stockInput = row.querySelector('.stock-input');
    const result = updateProductStock(
      state.apiProducts,
      state.localProducts,
      id,
      stockInput.value
    );
    if (!result.ok) {
      setFeedback('error', result.error);
      render();
      return;
    }
    state.apiProducts = result.apiProducts;
    state.localProducts = result.localProducts;
    saveApiProducts(state.apiProducts);
    saveLocalProducts(state.localProducts);
    setFeedback('success', 'Stock updated.');
    render();
    return;
  }

  if (action === 'add-to-order') {
    const existing = state.cartItems.find((item) => item.productId === id);
    if (existing) {
      existing.quantity = String((Number(existing.quantity) || 0) + 1);
    } else {
      state.cartItems = [...state.cartItems, { productId: id, quantity: '1' }];
    }
    state.feedback = null;
    render();
    return;
  }

  if (action === 'remove-cart') {
    state.cartItems = state.cartItems.filter((item) => item.productId !== id);
    render();
  }
});

// Form submit for Add / Edit Product
appEl.addEventListener('submit', (event) => {
  if (event.target.id !== 'product-form') return;
  event.preventDefault();

  const formData = new FormData(event.target);
  const input = {
    title: formData.get('title'),
    category: formData.get('category'),
    price: formData.get('price'),
    stock: formData.get('stock'),
  };

  if (state.editingId) {
    const result = updateProductInLists(
      state.apiProducts,
      state.localProducts,
      state.editingId,
      input
    );
    if (!result.ok) {
      setFeedback('error', result.error);
      render();
      return;
    }
    state.apiProducts = result.apiProducts;
    state.localProducts = result.localProducts;
    state.editingId = null;
    saveApiProducts(state.apiProducts);
    saveLocalProducts(state.localProducts);
    setFeedback('success', 'Product updated.');
    render();
    return;
  }

  const result = addLocalProduct(state.localProducts, input);
  if (!result.ok) {
    setFeedback('error', result.error);
    render();
    return;
  }
  state.localProducts = result.localProducts;
  saveLocalProducts(state.localProducts);
  setFeedback('success', `Added "${result.product.title}".`);
  render();
});

// Change & input events for filters, cart quantities, and discount instance
appEl.addEventListener('change', (event) => {
  const { id } = event.target;
  if (id === 'filter-category') {
    state.filters.category = event.target.value;
    render();
  } else if (id === 'filter-availability') {
    state.filters.availability = event.target.value;
    render();
  } else if (id === 'discount-instance') {
    state.activeCalculatorKey = event.target.value;
    render();
  }
});

appEl.addEventListener('input', (event) => {
  const target = event.target;
  if (target.id === 'filter-search' || target.id === 'filter-max-price') {
    state.filters.search = appEl.querySelector('#filter-search')?.value ?? '';
    state.filters.maxPrice = appEl.querySelector('#filter-max-price')?.value ?? '';
    const focusId = target.id;
    const cursor = target.selectionStart;
    render();
    const restored = appEl.querySelector(`#${focusId}`);
    if (restored) {
      restored.focus();
      if (typeof cursor === 'number' && restored.type !== 'number') {
        restored.setSelectionRange(cursor, cursor);
      }
    }
    return;
  }

  if (target.dataset.action === 'change-qty') {
    const row = target.closest('tr[data-id]');
    if (!row) return;
    const item = state.cartItems.find((i) => i.productId === row.dataset.id);
    if (item) {
      item.quantity = target.value;
    }
    const allProducts = getAllProducts(state.apiProducts, state.localProducts);
    const prod = allProducts.find((p) => p.id === row.dataset.id);
    const lineAmountCell = row.children[3];
    if (prod && lineAmountCell) {
      lineAmountCell.textContent = formatCurrency(
        prod.price * (Number(target.value) || 0)
      );
    }
    const cartWithPrices = state.cartItems
      .map((c) => {
        const p = allProducts.find((x) => x.id === c.productId);
        return p ? { ...c, price: p.price } : null;
      })
      .filter(Boolean);
    const preview = calculateInvoice(cartWithPrices, getActiveCalculator(), TAX_RATE, false);
    const invoiceBox = appEl.querySelector('.invoice-box');
    if (invoiceBox) {
      const strongs = invoiceBox.querySelectorAll('strong');
      if (strongs.length >= 4) {
        strongs[0].textContent = formatCurrency(preview.subtotal);
        strongs[1].textContent = `-${formatCurrency(preview.discountAmount)}`;
        strongs[2].textContent = formatCurrency(preview.taxAmount);
        strongs[3].textContent = formatCurrency(preview.finalPayable);
      }
    }
  }
});

// Boot app & run JS fundamentals utility check cleanly
demonstrateJsFundamentals();
render();
if (state.apiProducts.length === 0) {
  syncApiProducts();
}
