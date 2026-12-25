import React, {
  createContext,
  useContext,
  useReducer,
  useEffect,
  useState,
  useCallback,
} from 'react';
import {
  PORTFOLIO_ACTIONS,
  initialPortfolioState,
  portfolioReducer,
  shouldPersistPortfolio,
  validateTransaction,
  validateTransactionDeletion,
} from '../utils/portfolioMath';

export { portfolioReducer };

// Portfolio context
const PortfolioContext = createContext();

const initialState = initialPortfolioState;

// Portfolio Provider component
export const PortfolioProvider = ({ children }) => {
  const [state, dispatch] = useReducer(portfolioReducer, initialState);
  const [hasHydrated, setHasHydrated] = useState(false);

  // Load portfolio from localStorage on mount
  useEffect(() => {
    const savedPortfolio = localStorage.getItem('cryptoPortfolio');
    if (savedPortfolio) {
      try {
        const portfolioData = JSON.parse(savedPortfolio);
        dispatch({ type: PORTFOLIO_ACTIONS.LOAD_PORTFOLIO, payload: portfolioData });
      } catch (error) {
        console.error('Error loading portfolio from localStorage:', error);
      }
    }
    setHasHydrated(true);
  }, []);

  // Save portfolio to localStorage whenever state changes, but never before hydration.
  // This prevents the initial empty state from overwriting saved data, including under StrictMode.
  useEffect(() => {
    if (!shouldPersistPortfolio(hasHydrated)) {
      return;
    }
    localStorage.setItem('cryptoPortfolio', JSON.stringify(state));
  }, [state, hasHydrated]);

  // Portfolio actions
  const addTransaction = useCallback(
    (transaction) => {
      const validation = validateTransaction(transaction, state.transactions);
      if (!validation.ok) {
        return validation;
      }

      const newTransaction = {
        ...transaction,
        quantity: validation.quantity,
        price: validation.price,
        id: Date.now().toString(),
        timestamp: new Date(),
      };
      dispatch({ type: PORTFOLIO_ACTIONS.ADD_TRANSACTION, payload: newTransaction });
      return { ok: true };
    },
    [state.transactions]
  );

  const updateTransaction = useCallback(
    (transaction) => {
      const validation = validateTransaction(transaction, state.transactions, {
        ignoreId: transaction.id,
      });
      if (!validation.ok) {
        return validation;
      }

      dispatch({
        type: PORTFOLIO_ACTIONS.UPDATE_TRANSACTION,
        payload: {
          ...transaction,
          quantity: validation.quantity,
          price: validation.price,
        },
      });
      return { ok: true };
    },
    [state.transactions]
  );

  const deleteTransaction = useCallback(
    (transactionId) => {
      const deletionCheck = validateTransactionDeletion(transactionId, state.transactions);
      if (!deletionCheck.ok) {
        return deletionCheck;
      }

      dispatch({ type: PORTFOLIO_ACTIONS.DELETE_TRANSACTION, payload: transactionId });
      return { ok: true };
    },
    [state.transactions]
  );

  const updateMarketData = useCallback((marketData) => {
    dispatch({ type: PORTFOLIO_ACTIONS.UPDATE_MARKET_DATA, payload: marketData });
  }, []);

  const resetPortfolio = useCallback(() => {
    dispatch({ type: PORTFOLIO_ACTIONS.RESET_PORTFOLIO });
  }, []);

  // Calculate holding performance for a specific crypto
  const getHoldingPerformance = (cryptoId) => {
    const holding = state.holdings[cryptoId];
    const currentPrice = state.marketData[cryptoId]?.usd || 0;

    if (!holding) return null;

    const currentValue = holding.quantity * currentPrice;
    const pnl = currentValue - holding.totalInvested;
    const pnlPercentage = holding.totalInvested > 0 ? (pnl / holding.totalInvested) * 100 : 0;

    return {
      quantity: holding.quantity,
      averagePrice: holding.averagePrice,
      currentPrice,
      currentValue,
      totalInvested: holding.totalInvested,
      pnl,
      pnlPercentage,
      transactions: holding.transactions,
    };
  };

  // Get portfolio allocation (percentage of each holding)
  const getPortfolioAllocation = () => {
    const allocation = {};

    Object.entries(state.holdings).forEach(([cryptoId, holding]) => {
      const currentPrice = state.marketData[cryptoId]?.usd || 0;
      const holdingValue = holding.quantity * currentPrice;
      const percentage = state.portfolioValue > 0 ? (holdingValue / state.portfolioValue) * 100 : 0;

      allocation[cryptoId] = {
        value: holdingValue,
        percentage,
        quantity: holding.quantity,
      };
    });

    return allocation;
  };

  const value = {
    ...state,
    hasHydrated,
    addTransaction,
    updateTransaction,
    deleteTransaction,
    updateMarketData,
    resetPortfolio,
    getHoldingPerformance,
    getPortfolioAllocation,
  };

  return <PortfolioContext.Provider value={value}>{children}</PortfolioContext.Provider>;
};

// Custom hook to use portfolio context
export const usePortfolio = () => {
  const context = useContext(PortfolioContext);
  if (!context) {
    throw new Error('usePortfolio must be used within a PortfolioProvider');
  }
  return context;
};

export default PortfolioContext;
