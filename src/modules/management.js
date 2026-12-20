import {
  DEFAULT_DISCOUNT_RATE,
  LOW_STOCK_THRESHOLD,
  TAX_RATE,
} from '../utils/constants.js';
import { formatCurrency, generateId, roundAmount } from '../utils/helpers.js';
import {
  parseValidNumber,
  validateOrderQuantity,
  validateProductInput,
} from './validation.js';

export const escapeHtml = (text) =>
  String(text ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');

// Combine local and API sources without mutating either source array
export const getAllProducts = (apiProducts = [], localProducts = []) => [
  ...localProducts,
  ...apiProducts,
];

export const getStockStatus = (stock) => {
  if (stock <= 0) return 'out-of-stock';
  if (stock <= LOW_STOCK_THRESHOLD) return 'low-stock';
  return 'in-stock';
};

export function addLocalProduct(localProducts, input) {
  const check = validateProductInput(input);
  if (!check.valid) return { ok: false, error: check.error };

  const product = {
    id: generateId('prod'),
    ...check.data,
    source: 'local',
  };
  return { ok: true, product, localProducts: [product, ...localProducts] };
}

export function updateProductInLists(apiProducts, localProducts, id, input) {
  const check = validateProductInput(input);
  if (!check.valid) return { ok: false, error: check.error };

  const applyUpdate = (list) =>
    list.map((item) => (item.id === id ? { ...item, ...check.data } : item));

  const inLocal = localProducts.some((item) => item.id === id);
  const inApi = apiProducts.some((item) => item.id === id);
  if (!inLocal && !inApi) {
    return { ok: false, error: 'Product not found.' };
  }

  return {
    ok: true,
    localProducts: inLocal ? applyUpdate(localProducts) : localProducts,
    apiProducts: inApi ? applyUpdate(apiProducts) : apiProducts,
  };
}

export function updateProductStock(apiProducts, localProducts, id, rawStock) {
  const stockCheck = parseValidNumber(rawStock, {
    allowZero: true,
    integerOnly: true,
    label: 'Stock',
  });
  if (!stockCheck.valid) return { ok: false, error: stockCheck.error };

  const applyStock = (list) =>
    list.map((item) => (item.id === id ? { ...item, stock: stockCheck.value } : item));

  return {
    ok: true,
    localProducts: applyStock(localProducts),
    apiProducts: applyStock(apiProducts),
  };
}

export function deleteProductFromLists(apiProducts, localProducts, id) {
  return {
    localProducts: localProducts.filter((item) => item.id !== id),
    apiProducts: apiProducts.filter((item) => item.id !== id),
  };
}

export const getCategories = (products = []) =>
  [...new Set(products.map(({ category }) => category))].sort((a, b) =>
    a.localeCompare(b)
  );

export function filterProducts(
  products = [],
  { search = '', category = 'all', maxPrice = '', availability = 'all' } = {}
) {
  const query = search.trim().toLowerCase();
  const parsedMax = String(maxPrice).trim() !== '' ? Number(maxPrice) : null;

  return [...products]
    .filter(({ title, category: itemCategory, price, stock }) => {
      if (query && !title.toLowerCase().includes(query)) return false;
      if (category !== 'all' && itemCategory !== category) return false;
      if (parsedMax !== null && Number.isFinite(parsedMax) && price > parsedMax) {
        return false;
      }
      if (availability !== 'all' && getStockStatus(stock) !== availability) {
        return false;
      }
      return true;
    })
    .sort((a, b) => a.title.localeCompare(b.title));
}

/**
 * Closure-based discount calculator with private per-instance state.
 */
export function createDiscountCalculator(initialRate = DEFAULT_DISCOUNT_RATE) {
  let rate = Number(initialRate);
  if (!Number.isFinite(rate) || rate < 0 || rate > 100) {
    rate = DEFAULT_DISCOUNT_RATE;
  }
  let appliedCount = 0;

  return {
    getRate: () => rate,
    setRate: (nextRate) => {
      const check = parseValidNumber(nextRate, { allowZero: true, label: 'Discount %' });
      if (!check.valid || check.value > 100) {
        return { ok: false, error: 'Discount must be between 0 and 100.' };
      }
      rate = check.value;
      return { ok: true, rate };
    },
    calculate: (subtotal, trackUsage = true) => {
      const safeSubtotal = roundAmount(Number(subtotal) || 0);
      const discountAmount = roundAmount((safeSubtotal * rate) / 100);
      if (trackUsage && safeSubtotal > 0) {
        appliedCount += 1;
      }
      return { rate, discountAmount };
    },
    getUsageCount: () => appliedCount,
  };
}

export function calculateInvoice(
  items = [],
  discountCalculator,
  taxRate = TAX_RATE,
  trackUsage = false
) {
  const subtotal = roundAmount(
    items.reduce((sum, { price, quantity }) => sum + Number(price) * Number(quantity), 0)
  );
  const { rate: discountRate, discountAmount } = discountCalculator.calculate(
    subtotal,
    trackUsage
  );
  const taxableAmount = roundAmount(subtotal - discountAmount);
  const taxAmount = roundAmount((taxableAmount * taxRate) / 100);
  const finalPayable = roundAmount(taxableAmount + taxAmount);

  return {
    subtotal,
    discountRate,
    discountAmount,
    taxableAmount,
    taxRate,
    taxAmount,
    finalPayable,
  };
}

export function processRetailOrder(
  products,
  cartItems,
  discountPercent = DEFAULT_DISCOUNT_RATE
) {
  if (!Array.isArray(products) || !Array.isArray(cartItems) || !cartItems.length) {
    return { ok: false, error: 'Add at least one item to create an order.' };
  }

  const discountCheck = parseValidNumber(discountPercent, {
    allowZero: true,
    label: 'Discount %',
  });
  if (!discountCheck.valid) {
    return { ok: false, error: discountCheck.error };
  }
  if (discountCheck.value > 100) {
    return { ok: false, error: 'Discount must be between 0 and 100.' };
  }

  const validatedItems = [];
  const quantitiesByProduct = new Map();
  const productsById = new Map();

  for (const item of cartItems) {
    const product = products.find((p) => p.id === item.productId);
    const check = validateOrderQuantity(product, item.quantity);
    if (!check.valid) return { ok: false, error: check.error };

    validatedItems.push({
      productId: product.id,
      title: product.title,
      price: product.price,
      quantity: check.value,
      amount: roundAmount(product.price * check.value),
    });
    quantitiesByProduct.set(
      product.id,
      (quantitiesByProduct.get(product.id) ?? 0) + check.value
    );
    productsById.set(product.id, product);
  }

  for (const [productId, quantity] of quantitiesByProduct) {
    const check = validateOrderQuantity(productsById.get(productId), quantity);
    if (!check.valid) return { ok: false, error: check.error };
  }

  const deductions = quantitiesByProduct;
  const updatedProducts = products.map((product) =>
    deductions.has(product.id)
      ? { ...product, stock: product.stock - deductions.get(product.id) }
      : product
  );
  const discountCalculator = createDiscountCalculator(discountCheck.value);

  return {
    ok: true,
    products: updatedProducts,
    items: validatedItems,
    invoice: calculateInvoice(validatedItems, discountCalculator, TAX_RATE),
  };
}

export function confirmOrder({
  apiProducts,
  localProducts,
  cartItems,
  discountCalculator,
  onOrderComplete,
}) {
  const allProducts = getAllProducts(apiProducts, localProducts);
  const result = processRetailOrder(
    allProducts,
    cartItems,
    discountCalculator.getRate()
  );
  if (!result.ok) return result;

  // Keep the existing calculator usage count in sync with completed orders.
  discountCalculator.calculate(result.invoice.subtotal, true);

  const nextLocal = result.products.slice(0, localProducts.length);
  const nextApi = result.products.slice(localProducts.length);

  const order = {
    id: generateId('ord'),
    createdAt: new Date().toISOString(),
    items: result.items,
    invoice: result.invoice,
  };

  if (typeof onOrderComplete === 'function') {
    onOrderComplete(order);
  }

  return {
    ok: true,
    order,
    apiProducts: nextApi,
    localProducts: nextLocal,
  };
}

export function renderManagementSection({
  filteredProducts,
  categories,
  filters,
  editingProduct,
  cartItems,
  allProducts,
  invoicePreview,
  activeCalculatorKey,
  standardCalc,
  promoCalc,
}) {
  const categoryOptions = categories
    .map(
      (cat) =>
        `<option value="${escapeHtml(cat)}" ${
          filters.category === cat ? 'selected' : ''
        }>${escapeHtml(cat)}</option>`
    )
    .join('');

  const productRows = filteredProducts.length
    ? filteredProducts
        .map(({ id, title, category, price, stock, source }) => {
          const status = getStockStatus(stock);
          const statusLabel =
            status === 'out-of-stock'
              ? 'Out of Stock'
              : status === 'low-stock'
                ? 'Low Stock'
                : 'In Stock';

          return `
            <tr data-id="${escapeHtml(id)}">
              <td>
                <strong>${escapeHtml(title)}</strong>
                <span class="badge badge-${source}">${source === 'local' ? 'Local' : 'API'}</span>
              </td>
              <td>${escapeHtml(category)}</td>
              <td>${formatCurrency(price)}</td>
              <td>
                <input
                  type="number"
                  min="0"
                  step="1"
                  class="stock-input"
                  value="${stock}"
                  aria-label="Stock for ${escapeHtml(title)}"
                />
                <button type="button" class="btn-sm" data-action="update-stock">Save</button>
              </td>
              <td><span class="badge badge-${status}">${statusLabel}</span></td>
              <td class="actions-cell">
                <button type="button" class="btn-sm" data-action="add-to-order" ${
                  stock <= 0 ? 'disabled' : ''
                }>+ Order</button>
                <button type="button" class="btn-sm" data-action="edit">Edit</button>
                <button type="button" class="btn-sm btn-danger" data-action="delete">Delete</button>
              </td>
            </tr>
          `;
        })
        .join('')
    : `<tr><td colspan="6" class="empty-state">No matching products found.</td></tr>`;

  const cartRows = cartItems.length
    ? cartItems
        .map((item) => {
          const product = allProducts.find((p) => p.id === item.productId);
          if (!product) return '';
          const qtyNum = Number(item.quantity) || 0;
          return `
            <tr data-id="${escapeHtml(product.id)}">
              <td>${escapeHtml(product.title)} (Avail: ${product.stock})</td>
              <td>${formatCurrency(product.price)}</td>
              <td>
                <input
                  type="text"
                  class="qty-input"
                  value="${escapeHtml(item.quantity)}"
                  data-action="change-qty"
                  aria-label="Order quantity for ${escapeHtml(product.title)}"
                />
              </td>
              <td>${formatCurrency(product.price * qtyNum)}</td>
              <td>
                <button type="button" class="btn-sm btn-danger" data-action="remove-cart">Remove</button>
              </td>
            </tr>
          `;
        })
        .join('')
    : `<tr><td colspan="5" class="empty-state">Select "+ Order" on products above to build an order.</td></tr>`;

  return `
    <div class="grid-two">
      <section class="card">
        <h2>${editingProduct ? 'Edit Product' : 'Add Product'}</h2>
        <form id="product-form" novalidate>
          <div class="form-row">
            <label>Name <input type="text" name="title" value="${escapeHtml(
              editingProduct?.title ?? ''
            )}" required /></label>
            <label>Category <input type="text" name="category" value="${escapeHtml(
              editingProduct?.category ?? ''
            )}" required /></label>
          </div>
          <div class="form-row">
            <label>Price (${'INR'}) <input type="number" step="0.01" name="price" value="${
              editingProduct?.price ?? ''
            }" required /></label>
            <label>Stock <input type="number" step="1" name="stock" value="${
              editingProduct?.stock ?? ''
            }" required /></label>
          </div>
          <div class="form-actions">
            <button type="submit" class="btn-primary">${
              editingProduct ? 'Update Product' : 'Add Product'
            }</button>
            ${
              editingProduct
                ? '<button type="button" id="cancel-edit" class="btn-secondary">Cancel</button>'
                : ''
            }
          </div>
        </form>
      </section>

      <section class="card">
        <h2>Create Order &amp; Invoice</h2>
        <div class="discount-bar">
          <label>
            Discount Instance:
            <select id="discount-instance">
              <option value="standard" ${
                activeCalculatorKey === 'standard' ? 'selected' : ''
              }>Standard (${standardCalc.getRate()}% | used ${standardCalc.getUsageCount()}x)</option>
              <option value="promo" ${
                activeCalculatorKey === 'promo' ? 'selected' : ''
              }>Promo (${promoCalc.getRate()}% | used ${promoCalc.getUsageCount()}x)</option>
            </select>
          </label>
          <label>
            Rate (%):
            <input type="number" id="discount-rate-input" min="0" max="100" step="1" value="${
              activeCalculatorKey === 'standard'
                ? standardCalc.getRate()
                : promoCalc.getRate()
            }" />
          </label>
          <button type="button" id="apply-discount-rate" class="btn-sm">Update Rule</button>
        </div>

        <div class="table-wrap">
          <table>
            <thead>
              <tr><th>Product</th><th>Price</th><th>Qty</th><th>Amount</th><th>Action</th></tr>
            </thead>
            <tbody id="cart-tbody">${cartRows}</tbody>
          </table>
        </div>

        <div class="invoice-box">
          <p>Subtotal: <strong>${formatCurrency(invoicePreview.subtotal)}</strong></p>
          <p>Discount (${invoicePreview.discountRate}%): <strong>-${formatCurrency(
            invoicePreview.discountAmount
          )}</strong></p>
          <p>Tax (${invoicePreview.taxRate}% after discount): <strong>${formatCurrency(
            invoicePreview.taxAmount
          )}</strong></p>
          <p class="invoice-total">Final Payable: <strong>${formatCurrency(
            invoicePreview.finalPayable
          )}</strong></p>
          <button type="button" id="confirm-order-btn" class="btn-primary">Confirm Order</button>
        </div>
      </section>
    </div>

    <section class="card">
      <div class="section-header">
        <h2>Products &amp; Inventory (${filteredProducts.length})</h2>
      </div>
      <div class="filters-bar" id="filters-bar">
        <input type="search" id="filter-search" placeholder="Search by product name..." value="${escapeHtml(
          filters.search
        )}" />
        <select id="filter-category">
          <option value="all">All Categories</option>
          ${categoryOptions}
        </select>
        <input type="number" id="filter-max-price" min="0" placeholder="Max price" value="${escapeHtml(
          filters.maxPrice
        )}" />
        <select id="filter-availability">
          <option value="all" ${filters.availability === 'all' ? 'selected' : ''}>All Stock</option>
          <option value="in-stock" ${
            filters.availability === 'in-stock' ? 'selected' : ''
          }>In Stock</option>
          <option value="low-stock" ${
            filters.availability === 'low-stock' ? 'selected' : ''
          }>Low Stock (&le; ${LOW_STOCK_THRESHOLD})</option>
          <option value="out-of-stock" ${
            filters.availability === 'out-of-stock' ? 'selected' : ''
          }>Out of Stock</option>
        </select>
      </div>

      <div class="table-wrap">
        <table>
          <thead>
            <tr>
              <th>Product</th>
              <th>Category</th>
              <th>Price</th>
              <th>Stock</th>
              <th>Status</th>
              <th>Actions</th>
            </tr>
          </thead>
          <tbody id="products-tbody">${productRows}</tbody>
        </table>
      </div>
    </section>
  `;
}
