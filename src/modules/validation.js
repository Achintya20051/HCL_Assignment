export function parseValidNumber(rawValue,
  { allowZero = false, integerOnly = false, label = 'Value' } = {}
) {
  const text = String(rawValue ?? '').trim();
  if (text === '') {
    return { valid: false, error: `${label} is required.` };
  }

  const num = Number(text);
  if (!Number.isFinite(num)) {
    return { valid: false, error: `${label} must be a valid number.` };
  }
  if (num < 0 || (!allowZero && num === 0)) {
    return {
      valid: false,
      error: `${label} must be ${allowZero ? '0 or greater' : 'greater than 0'}.`,
    };
  }
  if (integerOnly && !Number.isInteger(num)) {
    return { valid: false, error: `${label} must be a whole number.` };
  }

  return { valid: true, value: num };
}
export function validateProductInput({ title = '', category = '', price, stock } = {}) {
  const cleanTitle = String(title).trim();
  const cleanCategory = String(category).trim();

  if (!cleanTitle) {
    return { valid: false, error: 'Product name is required.' };
  }
  if (!cleanCategory) {
    return { valid: false, error: 'Category is required.' };
  }

  const priceCheck = parseValidNumber(price, { allowZero: false, label: 'Price' });
  if (!priceCheck.valid) return priceCheck;

  const stockCheck = parseValidNumber(stock, {
    allowZero: true,
    integerOnly: true,
    label: 'Stock',
  });
  if (!stockCheck.valid) return stockCheck;

  return {
    valid: true,
    data: {
      title: cleanTitle,
      category: cleanCategory,
      price: priceCheck.value,
      stock: stockCheck.value,
    },
  };
}
export function validateOrderQuantity(product, rawQuantity) {
  if (!product) {
    return { valid: false, error: 'Selected product was not found.' };
  }

  const qtyCheck = parseValidNumber(rawQuantity, {
    allowZero: false,
    integerOnly: true,
    label: 'Quantity',
  });
  if (!qtyCheck.valid) return qtyCheck;

  if (qtyCheck.value > product.stock) {
    return {
      valid: false,
      error: `Requested quantity (${qtyCheck.value}) exceeds available stock (${product.stock}).`,
    };
  }

  return { valid: true, value: qtyCheck.value };
}