/**
 * Shared portfolio math and transaction validation.
 * Kept framework-free so totals can be recomputed from any caller.
 */

export function calculateHoldings(transactions) {
  const holdings = {};

  transactions.forEach((transaction) => {
    const { cryptoId, type } = transaction;
    const quantity = Number(transaction.quantity);
    const price = Number(transaction.price);

    if (!cryptoId || !Number.isFinite(quantity) || quantity <= 0 || !Number.isFinite(price) || price < 0) {
      return;
    }

    if (!holdings[cryptoId]) {
      holdings[cryptoId] = {
        quantity: 0,
        averagePrice: 0,
        totalInvested: 0,
        transactions: [],
      };
    }

    holdings[cryptoId].transactions.push(transaction);

    if (type === 'buy') {
      const currentTotal = holdings[cryptoId].quantity * holdings[cryptoId].averagePrice;
      const newTotal = currentTotal + quantity * price;
      holdings[cryptoId].quantity += quantity;
      holdings[cryptoId].averagePrice = newTotal / holdings[cryptoId].quantity;
      holdings[cryptoId].totalInvested += quantity * price;
    } else if (type === 'sell') {
      holdings[cryptoId].quantity -= quantity;
      holdings[cryptoId].totalInvested -= quantity * holdings[cryptoId].averagePrice;

      if (holdings[cryptoId].quantity <= 1e-12) {
        delete holdings[cryptoId];
      }
    }
  });

  return holdings;
}

export function calculatePortfolioMetrics(holdings, marketData) {
  let portfolioValue = 0;
  let totalInvested = 0;

  Object.entries(holdings).forEach(([cryptoId, holding]) => {
    const currentPrice = marketData?.[cryptoId]?.usd || 0;
    portfolioValue += holding.quantity * currentPrice;
    totalInvested += holding.totalInvested;
  });

  const totalPnL = portfolioValue - totalInvested;
  const totalPnLPercentage = totalInvested > 0 ? (totalPnL / totalInvested) * 100 : 0;

  return {
    portfolioValue,
    totalInvested,
    totalPnL,
    totalPnLPercentage,
  };
}

export function recomputePortfolioTotals(transactions, marketData) {
  const holdings = calculateHoldings(transactions);
  const metrics = calculatePortfolioMetrics(holdings, marketData || {});
  return {
    holdings,
    ...metrics,
  };
}

export function validateTransaction(transaction, existingTransactions = [], options = {}) {
  const { ignoreId } = options;
  const quantity = Number(transaction?.quantity);
  const price = Number(transaction?.price);
  const type = transaction?.type;
  const cryptoId = transaction?.cryptoId;

  if (!cryptoId) {
    return { ok: false, error: 'Cryptocurrency is required' };
  }

  if (type !== 'buy' && type !== 'sell') {
    return { ok: false, error: 'Transaction type must be buy or sell' };
  }

  if (!Number.isFinite(quantity) || quantity <= 0) {
    return { ok: false, error: 'Quantity must be greater than 0' };
  }

  if (!Number.isFinite(price) || price < 0) {
    return { ok: false, error: 'Price must be 0 or greater' };
  }

  if (type === 'sell') {
    const relevantTransactions = ignoreId
      ? existingTransactions.filter((item) => item.id !== ignoreId)
      : existingTransactions;
    const holdings = calculateHoldings(relevantTransactions);
    const heldQuantity = holdings[cryptoId]?.quantity || 0;

    if (quantity > heldQuantity + 1e-12) {
      return { ok: false, error: 'Cannot sell more than the current holding quantity' };
    }
  }

  return { ok: true, quantity, price };
}

export const PORTFOLIO_ACTIONS = {
  ADD_TRANSACTION: 'ADD_TRANSACTION',
  UPDATE_TRANSACTION: 'UPDATE_TRANSACTION',
  DELETE_TRANSACTION: 'DELETE_TRANSACTION',
  SET_HOLDINGS: 'SET_HOLDINGS',
  UPDATE_MARKET_DATA: 'UPDATE_MARKET_DATA',
  LOAD_PORTFOLIO: 'LOAD_PORTFOLIO',
  RESET_PORTFOLIO: 'RESET_PORTFOLIO',
};

export const initialPortfolioState = {
  transactions: [],
  holdings: {},
  marketData: {},
  portfolioValue: 0,
  totalInvested: 0,
  totalPnL: 0,
  totalPnLPercentage: 0,
  lastUpdated: null,
};

function withRecomputedTotals(state, transactions, marketData = state.marketData) {
  return {
    ...state,
    transactions,
    marketData,
    ...recomputePortfolioTotals(transactions, marketData),
  };
}

export function portfolioReducer(state, action) {
  switch (action.type) {
    case PORTFOLIO_ACTIONS.ADD_TRANSACTION: {
      const validation = validateTransaction(action.payload, state.transactions);
      if (!validation.ok) {
        return state;
      }

      const newTransactions = [
        ...state.transactions,
        {
          ...action.payload,
          quantity: validation.quantity,
          price: validation.price,
        },
      ];
      return withRecomputedTotals(state, newTransactions);
    }

    case PORTFOLIO_ACTIONS.UPDATE_TRANSACTION: {
      const validation = validateTransaction(action.payload, state.transactions, {
        ignoreId: action.payload.id,
      });
      if (!validation.ok) {
        return state;
      }

      const updatedTransactions = state.transactions.map((transaction) =>
        transaction.id === action.payload.id
          ? {
              ...action.payload,
              quantity: validation.quantity,
              price: validation.price,
            }
          : transaction
      );
      return withRecomputedTotals(state, updatedTransactions);
    }

    case PORTFOLIO_ACTIONS.DELETE_TRANSACTION: {
      const filteredTransactions = state.transactions.filter(
        (transaction) => transaction.id !== action.payload
      );
      return withRecomputedTotals(state, filteredTransactions);
    }

    case PORTFOLIO_ACTIONS.UPDATE_MARKET_DATA: {
      return {
        ...withRecomputedTotals(state, state.transactions, action.payload || {}),
        lastUpdated: new Date(),
      };
    }

    case PORTFOLIO_ACTIONS.LOAD_PORTFOLIO: {
      const loadedTransactions = Array.isArray(action.payload?.transactions)
        ? action.payload.transactions
        : [];
      const loadedMarketData = action.payload?.marketData || state.marketData;
      return {
        ...withRecomputedTotals(
          {
            ...state,
            ...action.payload,
          },
          loadedTransactions,
          loadedMarketData
        ),
      };
    }

    case PORTFOLIO_ACTIONS.RESET_PORTFOLIO:
      return initialPortfolioState;

    default:
      return state;
  }
}

export function shouldPersistPortfolio(hasHydrated) {
  return Boolean(hasHydrated);
}
