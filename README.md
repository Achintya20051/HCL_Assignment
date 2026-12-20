# Smart Inventory and Order Management System (Project 01)

A minimalist, modular JavaScript (ES6+) web application built with **Vite** for managing retail products, inventory stock, discounts, and customer orders.

---

## 1. Installation & Commands

```bash
npm install
npm run dev
npm run build
npm run preview
```

---

## 2. Architecture Diagram

```text
index.html (#app)
   └── src/main.js (State, Event Delegation, Render Coordinator)
          ├── src/services/api.js          -> DummyJSON API (fetch + async/await + retry)
          ├── src/services/storage.js      -> LocalStorage (API products, Local products, Orders)
          ├── src/modules/validation.js    -> Numeric conversion, product & stock checks
          ├── src/modules/management.js    -> CRUD, filters, closure discounts, order/invoice engine
          ├── src/modules/dashboard.js     -> KPIs (products, orders, revenue, low-stock alerts)
          ├── src/modules/reports.js       -> Inventory/sales summaries (map, filter, reduce, sort)
          └── src/utils/
                 ├── constants.js          -> API URL, storage keys, tax/discount/stock rules
                 └── helpers.js            -> INR formatting, rounding, IDs, scope/hoisting demo
```

---

## 3. API Details

- **Endpoint:** `https://dummyjson.com/products`
- **Usage:** Initial sample catalog fetched asynchronously on first load (`src/services/api.js`).
- **Separation of Sources:** API records (`smart_inventory_api_products`) and locally created/managed records (`smart_inventory_local_products`, `smart_inventory_orders`) are stored under separate `localStorage` keys (`src/services/storage.js`) so refreshing API data does not overwrite local records.

---

## 4. Documented Test Cases (10 Cases)

| # | Test Input / Action | Expected Behaviour | Observed Result |
| :--- | :--- | :--- | :--- |
| 1 | Negative product price (`-100`) | Reject input with validation error | Pass (`Price must be greater than 0.`) |
| 2 | Order quantity (`6`) exceeds stock (`5`) | Reject order; stock remains unchanged (`5`) | Pass (Rejected; stock stays `5`) |
| 3 | Search for unavailable product (`NonExistentItemXYZ`) | Show no matching results | Pass (`0` results / empty state shown) |
| 4 | API request fails (bad URL / offline) | Show error banner and Retry option | Pass (`{ ok: false, error }` + Retry button) |
| 5 | Delete dynamically added product | Remove only the targeted product | Pass (Targeted product removed) |
| 6 | Refresh browser (`localStorage` persistence) | Restore saved API, local products, and orders | Pass (All 3 keys restored cleanly) |
| 7 | Quantity provided as string (`"2"`, `"1"`, `"1"`) | Validate, convert to `number`, and compute invoice | Pass (`subtotal: 4096`, `finalPayable: 4349.95`) |
| 8 | Two discount calculator instances (`10%` & `20%`) | Maintain independent closure rate & usage count | Pass (Updating instance 2 leaves instance 1 at `10%`) |
| 9 | Blank whitespace quantity (`"   "`) | Reject before `Number("   ")` coerces to `0` | Pass (`Quantity is required.`) |
| 10 | JS fundamentals check (`demonstrateJsFundamentals`) | Show `var` hoisting (`undefined`), TDZ (`ReferenceError`), scope chain | Pass (Exact expected keys returned) |

---

## 5. Common Tasks — AI Integration & Debugging Assessment (Page 7)

### Task A — Asynchronous Programming
- **Bug in original snippet:** `fetch(API_URL)` and `response.json()` both return Promises, so without `await`, `response` is a Promise (calling `response.json()` throws `TypeError`). Also, `fetch()` does not reject on HTTP `404`/`500` errors unless `response.ok` is checked, and network failures need `try/catch`.
- **Corrected implementation:**
  ```js
  async function loadData(apiUrl) {
    try {
      const response = await fetch(apiUrl);
      if (!response.ok) {
        throw new Error(`HTTP error: ${response.status}`);
      }
      const data = await response.json();
      return data;
    } catch (error) {
      console.error('Failed to load data:', error.message);
      throw error;
    }
  }
  ```
- **Execution flow:** `fetch()` initiates the request and pauses `loadData` at `await` without blocking the main thread -> once headers arrive, `response.ok` guards against HTTP errors -> `await response.json()` parses the JSON stream -> `catch` handles both network failures and thrown HTTP errors.

### Task B — Closures and Scope
- **Actual output of original code:** `3`, `3`, `3`.
- **Why:** `var i` is function-scoped to `createHandlers()`, so all three closures share the **same** `i` binding. After the loop finishes (`i === 3`), every `handlers[k]()` reads `3`.
- **Modified code (`0, 1, 2`):**
  ```js
  function createHandlers() {
    const handlers = [];
    for (let i = 0; i < 3; i++) {
      handlers.push(function () {
        return i;
      });
    }
    return handlers;
  }
  ```
- **Explanation:** `let` is **block-scoped**, so JavaScript creates a fresh `i` binding on every loop iteration. Each pushed function forms a **closure** capturing its own iteration's `i`, outputting `0`, `1`, `2`.

### Task C — Type Coercion
- **Incorrect business result:** `"2" + "3"` evaluates to `"23"` (string concatenation) because the `+` operator concatenates whenever either operand is a string.
- **Corrected code:**
  ```js
  const quantity = Number('2');
  const additionalQuantity = Number('3');
  if (!Number.isFinite(quantity) || !Number.isFinite(additionalQuantity)) {
    throw new Error('Quantities must be valid numbers.');
  }
  const total = quantity + additionalQuantity; // 5
  ```

### Task D — AI Verification Report
- **AI Assistance Disclosure:** GitHub Copilot was used in VS Code to generate the initial `processRetailOrder` implementation in `src/modules/management.js`, and AI assistance was used to review, test, and refine edge cases. All bugs were verified and fixed using Node verification checks and Vite builds.
- **Original Prompt (GitHub Copilot):**
  > *"Write a JavaScript function processRetailOrder(products, cartItems, discountPercent) for a retail inventory app that validates stock, calculates subtotal, applies discount, adds 18% tax after discount, and deducts stock."*
- **Generated Code (Copilot Initial Draft — Buggy Portion):**
  ```js
  export function processRetailOrder(products, cartItems, discountPercent) {
    if (!Array.isArray(products) || !Array.isArray(cartItems) || !cartItems.length) {
      return { ok: false, error: 'Add at least one item to create an order.' };
    }
    const discountCheck = parseValidNumber(discountPercent, {
      allowZero: true,
      label: 'Discount %',
    });
    if (!discountCheck.valid || discountCheck.value > 100) {
      return { ok: false, error: 'Discount must be between 0 and 100.' };
    }
    // ... rest of validation, invoice, and stock deduction
  }
  ```
- **Identified Bugs / Limitations:**
  1. `discountPercent` had no default value (`DEFAULT_DISCOUNT_RATE`), so calling `processRetailOrder(products, cartItems)` without a 3rd argument failed instead of applying the default 10% discount.
  2. Combining `!discountCheck.valid || discountCheck.value > 100` swallowed `discountCheck.error`, reporting `'Discount must be between 0 and 100.'` even when the input was non-numeric (`'abc'`) or missing (`undefined`).
  3. Calling `confirmOrder` through `processRetailOrder` also created a temporary calculator inside `processRetailOrder` and ran `discountCalculator.calculate(...)` again in `confirmOrder` to increment usage count (and Copilot noted in its reasoning that duplicate IDs across sources would map by `id`).
- **Corrected Code (`src/modules/management.js`):**
  ```js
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
    // ... combined-quantity validation, stock deduction, and invoice calculation
  }
  ```
- **Input / Expected / Actual Test Results:**
  | Test Input | Expected | Actual (Before Fix) | Actual (After Fix) |
  | :--- | :--- | :--- | :--- |
  | `processRetailOrder(list, [{ productId, quantity: '2' }])` (omitted discount) | Apply default `10%`, `finalPayable: 1697.08`, stock `3` | `{ ok: false, error: 'Discount must be between 0 and 100.' }` | `{ ok: true, discountRate: 10, finalPayable: 1697.08, newStock: 3 }` |
  | `processRetailOrder(list, [{ productId, quantity: '2' }], 'abc')` | `{ ok: false, error: 'Discount % must be a valid number.' }` | `{ ok: false, error: 'Discount must be between 0 and 100.' }` | `{ ok: false, error: 'Discount % must be a valid number.' }` |
  | Duplicate lines `'2'` + `'4'` against stock `5` | Reject combined `6 > 5`, keep stock `5` | Rejected (`Requested quantity (6) exceeds available stock (5).`) | Rejected (`Requested quantity (6) exceeds available stock (5).`), stock stays `5` |
  | Page 2 Sample Order (`799*2 + 999*1 + 1499*1`, 10% disc, 18% tax) | `finalPayable: 4349.95` | `finalPayable: 4349.95` | `finalPayable: 4349.95` |
- **Async & Closure Verification:**
  - **Async (`src/services/api.js`):** `fetchInitialProducts('http://127.0.0.1:1/bad-endpoint')` returned `{ ok: false, products: [], error: 'fetch failed' }`; live DummyJSON fetch returned `30` normalized products (`ok: true`).
  - **Closure (`src/modules/management.js`):** Two instances (`standardCalc` at `10%`, `promoCalc` at `15%`) maintained independent `rate` and `appliedCount` state (`standardCalc.getUsageCount() === 1`, `promoCalc.getRate() === 25` after updating promo only).

---

## 6. Deployment & Screenshots

- **GitHub Repository:** https://github.com/Achintya20051/HCL_Assignment
- **Live Deployment (Vercel):** https://hcl-assignment-wine.vercel.app/

### Screenshots

**Dashboard & Order Confirmation**
![Dashboard](public/assets/dashboard.png)

**Products & Inventory (API + Local)**
![Products](public/assets/products.png)

**Order & Invoice Calculation**
![Order and Invoice](public/assets/order-invoice.png)

**Inventory Summary & Order History**
![Reports](public/assets/reports.png)
