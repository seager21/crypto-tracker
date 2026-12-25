/**
 * Portfolio math is ESM in the frontend. These backend-side tests import the
 * same helpers through a small dynamic import so the reducer contract stays
 * covered even when the frontend Vitest suite is run separately.
 */
const path = require('path');
const { pathToFileURL } = require('url');

async function loadPortfolioMath() {
  const moduleUrl = pathToFileURL(
    path.join(__dirname, '../frontend/src/utils/portfolioMath.js')
  ).href;
  return import(moduleUrl);
}

function tx(overrides) {
  return {
    id: overrides.id,
    cryptoId: 'bitcoin',
    type: 'buy',
    quantity: 1,
    price: 100,
    ...overrides,
  };
}

describe('portfolioMath reducer, calculations, and validation', () => {
  let math;

  beforeAll(async () => {
    math = await loadPortfolioMath();
  });

  it('recomputes totals after add, update, delete, and market data updates', () => {
    const { portfolioReducer, initialPortfolioState, PORTFOLIO_ACTIONS } = math;
    let state = initialPortfolioState;

    state = portfolioReducer(state, {
      type: PORTFOLIO_ACTIONS.ADD_TRANSACTION,
      payload: tx({ id: '1', quantity: 2, price: 100 }),
    });
    expect(state.transactions).toHaveLength(1);
    expect(state.holdings.bitcoin.quantity).toBe(2);
    expect(state.totalInvested).toBe(200);
    expect(state.portfolioValue).toBe(0);

    state = portfolioReducer(state, {
      type: PORTFOLIO_ACTIONS.UPDATE_MARKET_DATA,
      payload: { bitcoin: { usd: 150 } },
    });
    expect(state.portfolioValue).toBe(300);
    expect(state.totalPnL).toBe(100);

    state = portfolioReducer(state, {
      type: PORTFOLIO_ACTIONS.UPDATE_TRANSACTION,
      payload: tx({ id: '1', quantity: 3, price: 100 }),
    });
    expect(state.holdings.bitcoin.quantity).toBe(3);
    expect(state.totalInvested).toBe(300);
    expect(state.portfolioValue).toBe(450);

    state = portfolioReducer(state, {
      type: PORTFOLIO_ACTIONS.DELETE_TRANSACTION,
      payload: '1',
    });
    expect(state.transactions).toHaveLength(0);
    expect(state.holdings.bitcoin).toBeUndefined();
    expect(state.portfolioValue).toBe(0);
    expect(state.totalInvested).toBe(0);
  });

  it('rejects negative quantity and negative price', () => {
    const { validateTransaction, portfolioReducer, initialPortfolioState, PORTFOLIO_ACTIONS } = math;

    expect(validateTransaction(tx({ id: 'n1', quantity: -1, price: 10 })).ok).toBe(false);
    expect(validateTransaction(tx({ id: 'n2', quantity: 1, price: -5 })).ok).toBe(false);
    expect(validateTransaction(tx({ id: 'n3', quantity: 0, price: 10 })).ok).toBe(false);

    const rejectedQty = portfolioReducer(initialPortfolioState, {
      type: PORTFOLIO_ACTIONS.ADD_TRANSACTION,
      payload: tx({ id: 'n1', quantity: -1, price: 10 }),
    });
    const rejectedPrice = portfolioReducer(initialPortfolioState, {
      type: PORTFOLIO_ACTIONS.ADD_TRANSACTION,
      payload: tx({ id: 'n2', quantity: 1, price: -5 }),
    });

    expect(rejectedQty).toBe(initialPortfolioState);
    expect(rejectedPrice).toBe(initialPortfolioState);
  });

  it('rejects selling more than the current holding quantity', () => {
    const { portfolioReducer, initialPortfolioState, PORTFOLIO_ACTIONS, validateTransaction } = math;
    const bought = portfolioReducer(initialPortfolioState, {
      type: PORTFOLIO_ACTIONS.ADD_TRANSACTION,
      payload: tx({ id: 'b1', quantity: 2, price: 50 }),
    });

    const oversell = tx({ id: 's1', type: 'sell', quantity: 3, price: 60 });
    expect(validateTransaction(oversell, bought.transactions).ok).toBe(false);

    const next = portfolioReducer(bought, {
      type: PORTFOLIO_ACTIONS.ADD_TRANSACTION,
      payload: oversell,
    });
    expect(next.transactions).toHaveLength(1);
    expect(next.holdings.bitcoin.quantity).toBe(2);
  });

  it('rejects a buy edit or delete that leaves a later sell uncovered', () => {
    const {
      portfolioReducer,
      initialPortfolioState,
      PORTFOLIO_ACTIONS,
      validateTransaction,
      validateTransactionDeletion,
    } = math;

    let state = initialPortfolioState;
    state = portfolioReducer(state, {
      type: PORTFOLIO_ACTIONS.ADD_TRANSACTION,
      payload: tx({ id: 'buy-1', quantity: 5, price: 10 }),
    });
    state = portfolioReducer(state, {
      type: PORTFOLIO_ACTIONS.ADD_TRANSACTION,
      payload: tx({ id: 'sell-1', type: 'sell', quantity: 5, price: 12 }),
    });
    state = portfolioReducer(state, {
      type: PORTFOLIO_ACTIONS.ADD_TRANSACTION,
      payload: tx({ id: 'buy-2', quantity: 10, price: 11 }),
    });

    const editedBuy = tx({ id: 'buy-1', quantity: 4, price: 10 });
    expect(validateTransaction(editedBuy, state.transactions, { ignoreId: 'buy-1' }).ok).toBe(false);
    const afterEdit = portfolioReducer(state, {
      type: PORTFOLIO_ACTIONS.UPDATE_TRANSACTION,
      payload: editedBuy,
    });
    expect(afterEdit.transactions.find((item) => item.id === 'buy-1').quantity).toBe(5);

    let covered = initialPortfolioState;
    covered = portfolioReducer(covered, {
      type: PORTFOLIO_ACTIONS.ADD_TRANSACTION,
      payload: tx({ id: 'buy-a', quantity: 10, price: 10 }),
    });
    covered = portfolioReducer(covered, {
      type: PORTFOLIO_ACTIONS.ADD_TRANSACTION,
      payload: tx({ id: 'sell-a', type: 'sell', quantity: 5, price: 12 }),
    });
    covered = portfolioReducer(covered, {
      type: PORTFOLIO_ACTIONS.ADD_TRANSACTION,
      payload: tx({ id: 'buy-b', quantity: 1, price: 11 }),
    });

    expect(validateTransactionDeletion('buy-a', covered.transactions).ok).toBe(false);
    const afterDelete = portfolioReducer(covered, {
      type: PORTFOLIO_ACTIONS.DELETE_TRANSACTION,
      payload: 'buy-a',
    });
    expect(afterDelete.transactions.map((item) => item.id)).toEqual(['buy-a', 'sell-a', 'buy-b']);
  });

  it('guards localStorage persistence until hydration finishes', () => {
    expect(math.shouldPersistPortfolio(false)).toBe(false);
    expect(math.shouldPersistPortfolio(true)).toBe(true);
  });
});
