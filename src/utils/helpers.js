import { CURRENCY_CODE } from "./constants.js";
export const roundAmount = (value) => Number(Number(value).toFixed(2));
export const formatCurrency = (amount) => {
  const safeNumber = Number(amount) || 0;
  const formatted = safeNumber.toLocaleString('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  return `${CURRENCY_CODE} ${formatted}`;
};
// creating unique local ids
export const generateId = (prefix = 'item') =>
  `${prefix}-${Date.now()}-${Math.floor(Math.random() * 1000)}`;

export function demonstrateJsFundamentals() {
  // 1. var hoisting
  const varBeforeAssign = hoistedVar;
  var hoistedVar = 'var is hoisted as undefined';

  // 2. var (function-scoped) vs let/const (block-scoped)
  if (true) {
    var leakedVar = 'visible outside if-block';
    let blockLet = 'trapped inside if-block';
    const blockConst = 'also trapped';
  }

  // 3. Function declaration (hoisted) vs function expression (TDZ)
  const declarationResult = declaredHelper();
  function declaredHelper() {
    return 'hoisted function declaration works';
  }

  let expressionError = '';
  try {
    expressionHelper();
  } catch (err) {
    expressionError = err.name;
  }
  const expressionHelper = function () {
    return 'function expression works after assignment';
  };

  // 4. Scope chain (inner -> outer -> function scope)
  const storeName = 'Retail Store';
  function outerScope() {
    const department = 'Inventory';
    function innerScope() {
      return `${storeName} - ${department}`;
    }
    return innerScope();
  }

  return {
    varBeforeAssign,
    leakedVar,
    blockLetVisibleOutside: typeof blockLet,
    declarationResult,
    expressionBeforeInit: expressionError,
    expressionAfterInit: expressionHelper(),
    scopeChainResult: outerScope(),
  };
}