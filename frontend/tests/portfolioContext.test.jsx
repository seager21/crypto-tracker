import React, { StrictMode } from 'react';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it } from 'vitest';
import { PortfolioProvider, usePortfolio } from '../src/context/PortfolioContext';
import {
  PORTFOLIO_ACTIONS,
  initialPortfolioState,
  portfolioReducer,
  shouldPersistPortfolio,
  validateTransaction,
  validateTransactionDeletion,
} from '../src/utils/portfolioMath';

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

function PortfolioProbe() {
  const portfolio = usePortfolio();

  return (
    <div>
      <div data-testid="hydrated">{String(portfolio.hasHydrated)}</div>
      <div data-testid="count">{portfolio.transactions.length}</div>
      <div data-testid="value">{portfolio.portfolioValue}</div>
      <div data-testid="invested">{portfolio.totalInvested}</div>
      <button
        type="button"
        onClick={() =>
          portfolio.addTransaction({
            cryptoId: 'bitcoin',
            type: 'buy',
            quantity: 2,
            price: 50,
          })
        }
      >
        Add buy
      </button>
      <button type="button" onClick={() => portfolio.updateMarketData({ bitcoin: { usd: 80 } })}>
        Update market
      </button>
    </div>
  );
}

describe('portfolioMath', () => {
  it('recomputes holdings after add, update, delete, and market data', () => {
    let state = initialPortfolioState;

    state = portfolioReducer(state, {
      type: PORTFOLIO_ACTIONS.ADD_TRANSACTION,
      payload: tx({ id: '1', quantity: 2, price: 100 }),
    });
    expect(state.totalInvested).toBe(200);

    state = portfolioReducer(state, {
      type: PORTFOLIO_ACTIONS.UPDATE_MARKET_DATA,
      payload: { bitcoin: { usd: 125 } },
    });
    expect(state.portfolioValue).toBe(250);

    state = portfolioReducer(state, {
      type: PORTFOLIO_ACTIONS.UPDATE_TRANSACTION,
      payload: tx({ id: '1', quantity: 1, price: 100 }),
    });
    expect(state.holdings.bitcoin.quantity).toBe(1);
    expect(state.portfolioValue).toBe(125);

    state = portfolioReducer(state, {
      type: PORTFOLIO_ACTIONS.DELETE_TRANSACTION,
      payload: '1',
    });
    expect(state.transactions).toHaveLength(0);
  });

  it('rejects negative quantity, negative price, and oversells', () => {
    expect(validateTransaction(tx({ quantity: -2, price: 10 })).ok).toBe(false);
    expect(validateTransaction(tx({ quantity: 2, price: -1 })).ok).toBe(false);

    const existing = [tx({ id: 'buy-1', quantity: 1, price: 10 })];
    expect(
      validateTransaction(tx({ id: 'sell-1', type: 'sell', quantity: 2, price: 11 }), existing).ok
    ).toBe(false);
  });

  it('rejects buy edits and deletes that leave a sell uncovered', () => {
    const history = [
      tx({ id: 'buy-1', quantity: 5, price: 10 }),
      tx({ id: 'sell-1', type: 'sell', quantity: 5, price: 12 }),
      tx({ id: 'buy-2', quantity: 10, price: 11 }),
    ];

    expect(
      validateTransaction(tx({ id: 'buy-1', quantity: 4, price: 10 }), history, {
        ignoreId: 'buy-1',
      }).ok
    ).toBe(false);

    const laterCovered = [
      tx({ id: 'buy-a', quantity: 10, price: 10 }),
      tx({ id: 'sell-a', type: 'sell', quantity: 5, price: 12 }),
      tx({ id: 'buy-b', quantity: 1, price: 11 }),
    ];
    expect(validateTransactionDeletion('buy-a', laterCovered).ok).toBe(false);
  });

  it('does not persist portfolio state before hydration', () => {
    expect(shouldPersistPortfolio(false)).toBe(false);
    expect(shouldPersistPortfolio(true)).toBe(true);
  });
});

describe('PortfolioContext', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('hydrates saved transactions and keeps them under StrictMode', async () => {
    localStorage.setItem(
      'cryptoPortfolio',
      JSON.stringify({
        transactions: [tx({ id: 'saved-1', quantity: 4, price: 25 })],
        marketData: { bitcoin: { usd: 30 } },
      })
    );

    render(
      <StrictMode>
        <PortfolioProvider>
          <PortfolioProbe />
        </PortfolioProvider>
      </StrictMode>
    );

    await waitFor(() => {
      expect(screen.getByTestId('hydrated')).toHaveTextContent('true');
    });
    expect(screen.getByTestId('count')).toHaveTextContent('1');
    expect(screen.getByTestId('invested')).toHaveTextContent('100');

    const saved = JSON.parse(localStorage.getItem('cryptoPortfolio'));
    expect(saved.transactions).toHaveLength(1);
    expect(saved.transactions[0].id).toBe('saved-1');
  });

  it('adds a transaction and updates market value through the provider', async () => {
    const user = userEvent.setup();

    render(
      <PortfolioProvider>
        <PortfolioProbe />
      </PortfolioProvider>
    );

    await waitFor(() => {
      expect(screen.getByTestId('hydrated')).toHaveTextContent('true');
    });

    await user.click(screen.getByRole('button', { name: 'Add buy' }));
    expect(screen.getByTestId('count')).toHaveTextContent('1');
    expect(screen.getByTestId('invested')).toHaveTextContent('100');

    await user.click(screen.getByRole('button', { name: 'Update market' }));
    expect(screen.getByTestId('value')).toHaveTextContent('160');
  });
});
