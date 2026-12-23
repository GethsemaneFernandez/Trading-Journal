import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { describe, expect, it } from 'vitest';
import * as port from '@engine';

type AnyEngine = Record<string, unknown> & {
  SEED_TICKERS: unknown;
  SOURCES: unknown;
  isUSD: (ex?: string) => boolean;
  isCrypto: (ex?: string) => boolean;
  isForex: (ex?: string) => boolean;
  toPHP: (amount: number, exchange?: string, fxRate?: number | string) => number;
  calcFee: (side: string, price: number | string, qty: number | string, usePse: boolean, exchange?: string) => number;
  breakEven: (totalCostNative: number, qty: number, exchange?: string, usePse?: boolean) => number;
  calculatePositions: (rawT: unknown, rawF: unknown, usePse: boolean, fxRate?: number | string) => Record<string, unknown>;
  getPerformanceStats: (closed: unknown) => Record<string, unknown>;
  getFundingStats: (funding: unknown) => Record<string, unknown>;
  getRiskMetrics: (enriched: unknown, totalMVPHP: number) => Record<string, unknown>;
  validateWithdrawal: (amount: unknown, currency: string | undefined, cashState: unknown) => Record<string, unknown>;
  runSimulation: (
    baseTk: string,
    enriched: unknown,
    steps: unknown,
    usePse: boolean,
    fxRate?: number | string,
    onError?: (msg: string) => void,
  ) => Record<string, unknown> | null;
  getAdvancedMetrics: (trades: unknown, funding: unknown, fxRate?: number | string) => Record<string, unknown>;
  f0: (v: unknown) => string;
  f2: (v: unknown) => string;
  f4: (v: unknown) => string;
  f5: (v: unknown) => string;
  pct: (v: unknown) => string;
  sgn: (v: number) => string;
  S: (ex?: string) => string;
};

function loadLegacyEngine(): AnyEngine {
  const enginePath = path.resolve(__dirname, '../../current_hosted_version/engine.js');
  const code = fs.readFileSync(enginePath, 'utf8');
  const sandboxWindow: Record<string, unknown> = {};
  const context = vm.createContext({
    window: sandboxWindow,
    localStorage: {
      getItem: () => null,
      setItem: () => undefined,
      removeItem: () => undefined,
    },
    fetch: () => Promise.reject(new Error('fetch stubbed in parity test')),
    Date,
    Math,
    Object,
    Array,
    JSON,
    Number,
    String,
    Promise,
    parseFloat,
    encodeURIComponent,
  });
  vm.runInContext(code, context, { filename: 'engine.js' });
  return sandboxWindow.BasicEngine as AnyEngine;
}

const legacy = loadLegacyEngine();

// Normalize across vm realms so deep equality matches plain objects/arrays
function norm<T>(v: T): T {
  return JSON.parse(JSON.stringify(v)) as T;
}

describe('engine parity vs current_hosted_version/engine.js', () => {
  it('matches exported constants and omitted symbols', () => {
    expect(port.SEED_TICKERS).toEqual(norm(legacy.SEED_TICKERS));
    expect(port.SOURCES).toEqual(norm(legacy.SOURCES));

    expect('K' in port).toBe(false);
    expect('toYahooForex' in port).toBe(false);
    expect('toYahooCrypto' in port).toBe(false);
    expect('toYahooPSE' in port).toBe(false);
    expect('fetchPrices' in port).toBe(false);
    expect('PIE_COLORS' in port).toBe(false);
    expect('G' in port).toBe(false);
  });

  it('matches exchange helpers, fees, and breakEven', () => {
    for (const ex of ['PSE', 'NASDAQ', 'NYSE', 'CRYPTO', 'FOREX', 'OTHER', undefined]) {
      expect(port.isUSD(ex)).toBe(legacy.isUSD(ex));
      expect(port.isCrypto(ex)).toBe(legacy.isCrypto(ex));
      expect(port.isForex(ex)).toBe(legacy.isForex(ex));
      expect(port.S(ex)).toBe(legacy.S(ex));
      expect(port.toPHP(123.45, ex, 58)).toBe(legacy.toPHP(123.45, ex, 58));
      expect(port.toPHP(123.45, ex, 0)).toBe(legacy.toPHP(123.45, ex, 0));
      expect(port.breakEven(10000, 100, ex, true)).toBe(legacy.breakEven(10000, 100, ex, true));
      expect(port.breakEven(10000, 100, ex, false)).toBe(legacy.breakEven(10000, 100, ex, false));
    }
    expect(port.breakEven(0, 100, 'PSE', true)).toBe(legacy.breakEven(0, 100, 'PSE', true));
    expect(port.breakEven(1000, 0, 'PSE', true)).toBe(legacy.breakEven(1000, 0, 'PSE', true));

    // PSE fees: minimum PHP 20 and percentage above threshold
    expect(port.calcFee('BUY', 10, 100, true, 'PSE')).toBe(legacy.calcFee('BUY', 10, 100, true, 'PSE'));
    expect(port.calcFee('BUY', 100, 1000, true, 'PSE')).toBe(legacy.calcFee('BUY', 100, 1000, true, 'PSE'));
    expect(port.calcFee('SELL', 10, 100, true, 'PSE')).toBe(legacy.calcFee('SELL', 10, 100, true, 'PSE'));
    expect(port.calcFee('SELL', 100, 1000, true, 'PSE')).toBe(legacy.calcFee('SELL', 100, 1000, true, 'PSE'));
    expect(port.calcFee('BUY', 100, 1000, false, 'PSE')).toBe(legacy.calcFee('BUY', 100, 1000, false, 'PSE'));
    expect(port.calcFee('BUY', 100, 10, true, 'NASDAQ')).toBe(legacy.calcFee('BUY', 100, 10, true, 'NASDAQ'));
    expect(port.calcFee('SELL', 1.1, 10000, true, 'FOREX')).toBe(legacy.calcFee('SELL', 1.1, 10000, true, 'FOREX'));
  });

  it('matches buy, partial sell, and full close with PSE fees', () => {
    const funding = [{ type: 'DEPOSIT', amount: 50000, currency: 'PHP', source: 'BPI' }];
    const trades = [
      { id: 't1', ticker: 'AC', exchange: 'PSE', type: 'BUY', price: 600, qty: 50, date: '2026-01-02', time: '10:00' },
      { id: 't2', ticker: 'AC', exchange: 'PSE', type: 'SELL', price: 650, qty: 20, date: '2026-01-05', time: '11:00' },
      { id: 't3', ticker: 'AC', exchange: 'PSE', type: 'SELL', price: 640, qty: 30, date: '2026-01-10', time: '14:00' },
    ];
    expect(norm(port.calculatePositions(trades, funding, true, 58))).toEqual(
      norm(legacy.calculatePositions(trades, funding, true, 58)),
    );
  });

  it('matches oversell behavior', () => {
    const funding = [{ type: 'DEPOSIT', amount: 10000, currency: 'PHP', source: 'BDO' }];
    const trades = [
      { id: 'o1', ticker: 'BDO', exchange: 'PSE', type: 'BUY', price: 100, qty: 10, date: '2026-02-01', time: '09:30' },
      { id: 'o2', ticker: 'BDO', exchange: 'PSE', type: 'SELL', price: 120, qty: 25, date: '2026-02-02', time: '10:00' },
    ];
    expect(norm(port.calculatePositions(trades, funding, false, 60))).toEqual(
      norm(legacy.calculatePositions(trades, funding, false, 60)),
    );
  });

  it('matches USD/PHP cash spillover in both directions', () => {
    const fxRate = 58;
    // USD buy spilling into PHP
    const f1 = [
      { type: 'DEPOSIT', amount: 100, currency: 'USD', source: 'Wise' },
      { type: 'DEPOSIT', amount: 20000, currency: 'PHP', source: 'BPI' },
    ];
    const t1 = [
      { id: 'u1', ticker: 'AAPL', exchange: 'NASDAQ', type: 'BUY', price: 200, qty: 1, date: '2026-03-01', time: '09:30' },
    ];
    expect(norm(port.calculatePositions(t1, f1, true, fxRate))).toEqual(
      norm(legacy.calculatePositions(t1, f1, true, fxRate)),
    );

    // PHP buy spilling into USD
    const f2 = [
      { type: 'DEPOSIT', amount: 1000, currency: 'PHP', source: 'GCash' },
      { type: 'DEPOSIT', amount: 500, currency: 'USD', source: 'Wise' },
    ];
    const t2 = [
      { id: 'p1', ticker: 'SM', exchange: 'PSE', type: 'BUY', price: 800, qty: 5, date: '2026-03-02', time: '10:00' },
    ];
    expect(norm(port.calculatePositions(t2, f2, true, fxRate))).toEqual(
      norm(legacy.calculatePositions(t2, f2, true, fxRate)),
    );
  });

  it('matches forex, crypto, deposits, and withdrawals', () => {
    const funding = [
      { type: 'DEPOSIT', amount: 1000, currency: 'USD', source: 'Wise' },
      { type: 'DEPOSIT', amount: 30000, currency: 'PHP', source: 'Maya' },
      { type: 'WITHDRAWAL', amount: 200, currency: 'USD', source: 'Wise' },
      { type: 'WITHDRAWAL', amount: 5000, currency: 'PHP', source: 'Maya' },
    ];
    const trades = [
      { id: 'c1', ticker: 'BTC', exchange: 'CRYPTO', type: 'BUY', price: 40000, qty: 0.01, date: '2026-04-01', time: '08:00' },
      { id: 'c2', ticker: 'BTC', exchange: 'CRYPTO', type: 'SELL', price: 45000, qty: 0.005, date: '2026-04-03', time: '12:00' },
      { id: 'f1', ticker: 'EURUSD', exchange: 'FOREX', type: 'BUY', price: 1.08, qty: 10000, date: '2026-04-02', time: '09:00' },
      { id: 'f2', ticker: 'EURUSD', exchange: 'FOREX', type: 'SELL', price: 1.09, qty: 10000, date: '2026-04-04', time: '15:00' },
    ];
    const pRes = port.calculatePositions(trades, funding, true, 56);
    const lRes = legacy.calculatePositions(trades, funding, true, 56);
    expect(norm(pRes)).toEqual(norm(lRes));

    expect(norm(port.getPerformanceStats(pRes.closed))).toEqual(norm(legacy.getPerformanceStats(lRes.closed)));
    expect(norm(port.getFundingStats(funding))).toEqual(norm(legacy.getFundingStats(funding)));
    expect(norm(port.getAdvancedMetrics(trades, funding, 56))).toEqual(norm(legacy.getAdvancedMetrics(trades, funding, 56)));
  });

  it('matches risk metrics, withdrawal validation, simulation, and formatters', () => {
    const enriched = [
      { ticker: 'AC', exchange: 'PSE', qty: 100, totalCostNative: 50000, mvPHP: 60000 },
      { ticker: 'AAPL', exchange: 'NASDAQ', qty: 2, totalCostNative: 400, mvPHP: 24000 },
    ];
    expect(norm(port.getRiskMetrics(enriched, 84000))).toEqual(norm(legacy.getRiskMetrics(enriched, 84000)));

    expect(norm(port.validateWithdrawal(500, 'PHP', { php: 1000, usd: 10 }))).toEqual(
      norm(legacy.validateWithdrawal(500, 'PHP', { php: 1000, usd: 10 })),
    );
    expect(norm(port.validateWithdrawal(500, 'USD', { php: 1000, usd: 10 }))).toEqual(
      norm(legacy.validateWithdrawal(500, 'USD', { php: 1000, usd: 10 })),
    );
    expect(norm(port.validateWithdrawal(0, 'PHP', { php: 1000, usd: 10 }))).toEqual(
      norm(legacy.validateWithdrawal(0, 'PHP', { php: 1000, usd: 10 })),
    );

    const steps = [
      { label: 'Add', side: 'BUY', price: 480, qty: 50 },
      { label: 'Trim', side: 'SELL', price: 550, qty: 80 },
    ];
    expect(norm(port.runSimulation('AC', enriched, steps, true, 58))).toEqual(
      norm(legacy.runSimulation('AC', enriched, steps, true, 58)),
    );

    let portErr = '';
    let legacyErr = '';
    expect(
      port.runSimulation('AC', enriched, [{ label: 'TooMuch', side: 'SELL', price: 500, qty: 999 }], true, 58, (m) => {
        portErr = m;
      }),
    ).toBeNull();
    expect(
      legacy.runSimulation('AC', enriched, [{ label: 'TooMuch', side: 'SELL', price: 500, qty: 999 }], true, 58, (m) => {
        legacyErr = m;
      }),
    ).toBeNull();
    expect(portErr).toBe(legacyErr);

    expect(port.f0(1234.56)).toBe(legacy.f0(1234.56));
    expect(port.f2(1234.5)).toBe(legacy.f2(1234.5));
    expect(port.f4(1.23456)).toBe(legacy.f4(1.23456));
    expect(port.f5(1.234567)).toBe(legacy.f5(1.234567));
    expect(port.pct(12.345)).toBe(legacy.pct(12.345));
    expect(port.sgn(5)).toBe(legacy.sgn(5));
    expect(port.sgn(-5)).toBe(legacy.sgn(-5));
  });
});

describe('pinned legacy bugs (do not fix in parity port)', () => {
  it('Bug A: partial sells overstate realized P&L (1500 vs correct 1000) in calculatePositions and runSimulation', () => {
    const funding = [{ type: 'DEPOSIT', amount: 1000, currency: 'PHP', source: 'BPI' }];
    const trades = [
      { id: 'b1', ticker: 'TEST', exchange: 'PSE', type: 'BUY', price: 10, qty: 100, date: '2026-05-01', time: '09:00' },
      { id: 's1', ticker: 'TEST', exchange: 'PSE', type: 'SELL', price: 20, qty: 50, date: '2026-05-02', time: '09:00' },
      { id: 's2', ticker: 'TEST', exchange: 'PSE', type: 'SELL', price: 20, qty: 50, date: '2026-05-03', time: '09:00' },
    ];
    const portRes = port.calculatePositions(trades, funding, false, 60);
    const legacyRes = legacy.calculatePositions(trades, funding, false, 60);
    expect(portRes.realPnLPHP).toBe(1500);
    expect(legacyRes.realPnLPHP).toBe(1500);

    const simSteps = [
      { label: 'Buy 100 @ 10', side: 'BUY', price: 10, qty: 100 },
      { label: 'Sell 50 @ 20', side: 'SELL', price: 20, qty: 50 },
      { label: 'Sell 50 @ 20', side: 'SELL', price: 20, qty: 50 },
    ];
    const portSim = port.runSimulation('TEST', [], simSteps, false, 60);
    const legacySim = legacy.runSimulation('TEST', [], simSteps, false, 60);
    expect(portSim?.totalRealGLPHP).toBe(1500);
    expect(legacySim?.totalRealGLPHP).toBe(1500);
  });

  it('Bug B: forex P&L is assumed to be USD for USDJPY, USDPHP, USDCAD, and EURGBP', () => {
    const fxRate = 58;
    const cases = [
      { ticker: 'USDJPY', entry: 150, exit: 151, qty: 1000 },
      { ticker: 'USDPHP', entry: 56, exit: 57, qty: 1000 },
      { ticker: 'USDCAD', entry: 1.35, exit: 1.36, qty: 1000 },
      { ticker: 'EURGBP', entry: 0.85, exit: 0.86, qty: 1000 },
    ];
    for (const c of cases) {
      const trades = [
        { id: `${c.ticker}-b`, ticker: c.ticker, exchange: 'FOREX', type: 'BUY', price: c.entry, qty: c.qty, date: '2026-06-01', time: '09:00' },
        { id: `${c.ticker}-s`, ticker: c.ticker, exchange: 'FOREX', type: 'SELL', price: c.exit, qty: c.qty, date: '2026-06-02', time: '09:00' },
      ];
      const expectedRawDiff = (c.exit - c.entry) * c.qty;
      const portRes = port.calculatePositions(trades, [], false, fxRate);
      const legacyRes = legacy.calculatePositions(trades, [], false, fxRate);
      expect(portRes.cashUSD).toBeCloseTo(expectedRawDiff, 8);
      expect(portRes.realPnLPHP).toBeCloseTo(expectedRawDiff * fxRate, 8);
      expect(norm(portRes)).toEqual(norm(legacyRes));
    }
  });
});

describe('engine purity', () => {
  it('does not reference React, window, document, localStorage, fetch, or mobile', () => {
    const engineDir = path.resolve(__dirname, '../../shared/engine');
    const files = ['index.ts', 'types.ts'];
    const forbidden = /\b(react|window|document|localStorage|fetch|mobile)\b/i;
    for (const f of files) {
      const src = fs.readFileSync(path.resolve(engineDir, f), 'utf8');
      expect(forbidden.test(src), `Forbidden token found in ${f}`).toBe(false);
    }
  });
});
