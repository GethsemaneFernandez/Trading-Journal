import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  computeMobilePortfolio,
  formatSignedPHP,
  getLocalDateString,
  validateTradeDraft,
} from './portfolio';
import { SAMPLE_FUNDING, SAMPLE_MARKET_PRICES, SAMPLE_TRADES } from './sampleData';
import type { MobileTrade } from './types';

describe('computeMobilePortfolio', () => {
  it('matches required sample totals exactly', () => {
    const summary = computeMobilePortfolio(SAMPLE_TRADES, SAMPLE_FUNDING, SAMPLE_MARKET_PRICES);

    expect(summary.cash).toBeCloseTo(122875.85, 2);
    expect(summary.market).toBeCloseTo(43300.0, 2);
    expect(summary.equity).toBeCloseTo(166175.85, 2);
    expect(summary.realized).toBeCloseTo(899.45, 2);

    const googl = summary.positions.find((p) => p.exchange === 'NASDAQ' && p.ticker === 'GOOGL');
    const sm = summary.positions.find((p) => p.exchange === 'PSE' && p.ticker === 'SM');

    expect(googl).toBeDefined();
    expect(sm).toBeDefined();
    expect(googl!.unrealizedPHP).toBeCloseTo(4800.0, 2);
    expect(sm!.unrealizedPHP).toBeCloseTo(476.4, 2);
  });

  it('keys market prices by exchange+ticker and does not reuse old exchange price after close + rebuy', () => {
    const trades: MobileTrade[] = [
      {
        id: 't1',
        exchange: 'PSE',
        ticker: 'AC',
        type: 'BUY',
        qty: 10,
        price: 500,
        date: '2026-02-01',
        time: '09:30',
      },
      {
        id: 't2',
        exchange: 'PSE',
        ticker: 'AC',
        type: 'SELL',
        qty: 10,
        price: 550,
        date: '2026-02-02',
        time: '10:00',
      },
      {
        id: 't3',
        exchange: 'NASDAQ',
        ticker: 'AC',
        type: 'BUY',
        qty: 1,
        price: 20,
        date: '2026-02-03',
        time: '11:00',
      },
    ];
    const marketPrices = { 'PSE:AC': 999 };
    const summary = computeMobilePortfolio(trades, SAMPLE_FUNDING, marketPrices);
    const ac = summary.positions.find((p) => p.ticker === 'AC');

    expect(ac).toBeDefined();
    expect(ac!.exchange).toBe('NASDAQ');
    expect(ac!.priceKey).toBe('NASDAQ:AC');
    expect(ac!.marketPriceNative).toBe(20);
    expect(ac!.marketValuePHP).toBeCloseTo(20 * 60, 2);
    expect(ac!.unrealizedPHP).toBeCloseTo(0, 2);
  });

  it('formats signed P&L with explicit + or -', () => {
    expect(formatSignedPHP(0)).toBe('+₱0.00');
    expect(formatSignedPHP(4800)).toBe('+₱4,800.00');
    expect(formatSignedPHP(-125.5)).toBe('-₱125.50');
  });
});

describe('validateTradeDraft', () => {
  const summary = computeMobilePortfolio(SAMPLE_TRADES, SAMPLE_FUNDING, SAMPLE_MARKET_PRICES);
  const today = '2026-03-01';

  it('normalizes ticker and accepts a valid BUY', () => {
    const res = validateTradeDraft(
      { exchange: 'PSE', ticker: '  ali ', side: 'BUY', qty: '10', price: '30', date: today },
      SAMPLE_TRADES,
      summary,
      today,
    );
    expect(res.valid).toBe(true);
    expect(res.normalized?.ticker).toBe('ALI');
  });

  it('rejects FOREX, empty ticker, and non-positive or non-finite numbers', () => {
    const forex = validateTradeDraft(
      { exchange: 'FOREX', ticker: 'EURUSD', side: 'BUY', qty: '10', price: '1.1', date: today },
      SAMPLE_TRADES,
      summary,
      today,
    );
    expect(forex.valid).toBe(false);
    expect(forex.errors.exchange).toBeDefined();

    const emptyTicker = validateTradeDraft(
      { exchange: 'PSE', ticker: '   ', side: 'BUY', qty: '10', price: '10', date: today },
      SAMPLE_TRADES,
      summary,
      today,
    );
    expect(emptyTicker.valid).toBe(false);
    expect(emptyTicker.errors.ticker).toBeDefined();

    const badNums = validateTradeDraft(
      { exchange: 'PSE', ticker: 'ALI', side: 'BUY', qty: '0', price: 'Infinity', date: today },
      SAMPLE_TRADES,
      summary,
      today,
    );
    expect(badNums.valid).toBe(false);
    expect(badNums.errors.qty).toBeDefined();
    expect(badNums.errors.price).toBeDefined();
  });

  it('enforces full-position SELL only', () => {
    const partial = validateTradeDraft(
      { exchange: 'PSE', ticker: 'SM', side: 'SELL', qty: '5', price: '850', date: today },
      SAMPLE_TRADES,
      summary,
      today,
    );
    expect(partial.valid).toBe(false);
    expect(partial.errors.qty).toBeDefined();

    const oversell = validateTradeDraft(
      { exchange: 'PSE', ticker: 'SM', side: 'SELL', qty: '11', price: '850', date: today },
      SAMPLE_TRADES,
      summary,
      today,
    );
    expect(oversell.valid).toBe(false);
    expect(oversell.errors.qty).toBeDefined();

    const unheld = validateTradeDraft(
      { exchange: 'PSE', ticker: 'BDO', side: 'SELL', qty: '100', price: '150', date: today },
      SAMPLE_TRADES,
      summary,
      today,
    );
    expect(unheld.valid).toBe(false);
    expect(unheld.errors.form).toBeDefined();

    const fullSell = validateTradeDraft(
      { exchange: 'PSE', ticker: 'SM', side: 'SELL', qty: '10', price: '850', date: today },
      SAMPLE_TRADES,
      summary,
      today,
    );
    expect(fullSell.valid).toBe(true);
  });

  it('rejects SELL on wrong exchange for a held ticker', () => {
    const wrongExchange = validateTradeDraft(
      { exchange: 'NYSE', ticker: 'SM', side: 'SELL', qty: '10', price: '850', date: today },
      SAMPLE_TRADES,
      summary,
      today,
    );
    expect(wrongExchange.valid).toBe(false);
    expect(wrongExchange.errors.exchange).toBe('SM is held on PSE.');

    const rightExchange = validateTradeDraft(
      { exchange: 'PSE', ticker: 'SM', side: 'SELL', qty: '10', price: '850', date: today },
      SAMPLE_TRADES,
      summary,
      today,
    );
    expect(rightExchange.valid).toBe(true);
  });

  it('rejects buying a currently held ticker on a different exchange, allows rebuying closed ticker', () => {
    const conflict = validateTradeDraft(
      { exchange: 'NYSE', ticker: 'SM', side: 'BUY', qty: '1', price: '10', date: today },
      SAMPLE_TRADES,
      summary,
      today,
    );
    expect(conflict.valid).toBe(false);
    expect(conflict.errors.exchange).toBeDefined();

    const closedRebuy = validateTradeDraft(
      { exchange: 'NASDAQ', ticker: 'BDO', side: 'BUY', qty: '1', price: '10', date: today },
      SAMPLE_TRADES,
      summary,
      today,
    );
    expect(closedRebuy.valid).toBe(true);
  });

  it('rejects future dates and dates before ticker latest trade', () => {
    const future = validateTradeDraft(
      { exchange: 'PSE', ticker: 'ALI', side: 'BUY', qty: '10', price: '30', date: '2026-03-02' },
      SAMPLE_TRADES,
      summary,
      today,
    );
    expect(future.valid).toBe(false);
    expect(future.errors.date).toBeDefined();

    const beforeLatest = validateTradeDraft(
      { exchange: 'PSE', ticker: 'SM', side: 'BUY', qty: '1', price: '800', date: '2026-01-11' },
      SAMPLE_TRADES,
      summary,
      today,
    );
    expect(beforeLatest.valid).toBe(false);
    expect(beforeLatest.errors.date).toBeDefined();

    expect(getLocalDateString(new Date(2026, 0, 5, 23, 59))).toBe('2026-01-05');
  });

  it('rejects BUY exceeding cash including PSE fees', () => {
    // cash is 122875.85; gross 122800 + fee 362.26 = 123162.26 > cash
    const tooExpensive = validateTradeDraft(
      { exchange: 'PSE', ticker: 'ALI', side: 'BUY', qty: '1228', price: '100', date: today },
      SAMPLE_TRADES,
      summary,
      today,
    );
    expect(tooExpensive.valid).toBe(false);
    expect(tooExpensive.errors.form).toBeDefined();
  });
});

describe('architecture boundary', () => {
  it('shared/engine/ never imports mobile/', () => {
    const engineDir = path.resolve(__dirname, '../../shared/engine');
    for (const file of fs.readdirSync(engineDir)) {
      if (!file.endsWith('.ts')) continue;
      const content = fs.readFileSync(path.join(engineDir, file), 'utf8');
      expect(/mobile/i.test(content), `shared/engine/${file} must not reference mobile`).toBe(false);
    }
  });
});
