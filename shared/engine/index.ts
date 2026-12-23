import type {
  ActivePosition,
  AdvancedMetrics,
  CashState,
  Exchange,
  FundingEntry,
  FundingStats,
  Lot,
  PerformanceStats,
  PortfolioResult,
  RiskMetrics,
  RiskPosition,
  SeedTickersMap,
  SimulationBasePosition,
  SimulationLogEntry,
  SimulationResult,
  SimulationStep,
  Trade,
  TradeCycle,
  TradeSide,
  WithdrawalValidationResult,
} from './types';

export type {
  ActivePosition,
  AdvancedMetrics,
  BuyLot,
  CashState,
  ConcentrationEntry,
  Currency,
  Exchange,
  FundingEntry,
  FundingSourceStat,
  FundingStats,
  FundingType,
  Lot,
  PerformanceStats,
  PortfolioResult,
  RiskMetrics,
  RiskPosition,
  SeedTickersMap,
  SellLot,
  SimulationBasePosition,
  SimulationLogEntry,
  SimulationResult,
  SimulationStep,
  Trade,
  TradeCycle,
  TradeSide,
  WithdrawalValidationResult,
} from './types';

export const SEED_TICKERS: SeedTickersMap = {
  PSE: ['AC', 'ALI', 'AP', 'BDO', 'BPI', 'BLOOM', 'DMC', 'DITO', 'EMP', 'FGEN', 'GLO', 'GTCAP', 'ICT', 'JFC', 'JGS', 'LTG', 'MBT', 'MEG', 'MER', 'MPI', 'PGOLD', 'RRHI', 'SECB', 'SM', 'SMPH', 'TEL', 'URC'],
  NASDAQ: ['AAPL', 'AMZN', 'AMD', 'ADBE', 'AVGO', 'GOOGL', 'INTC', 'META', 'MSFT', 'MU', 'NFLX', 'NVDA', 'PYPL', 'QCOM', 'TSLA', 'TXN', 'CRM', 'KLAC', 'LRCX', 'ASML'],
  NYSE: ['BAC', 'BRK.B', 'CVX', 'DIS', 'GE', 'GS', 'HD', 'IBM', 'JNJ', 'JPM', 'KO', 'MA', 'MS', 'PEP', 'PFE', 'PG', 'UNH', 'V', 'WFC', 'WMT', 'XOM'],
  CRYPTO: ['BTC', 'ETH', 'SOL', 'BNB', 'ADA', 'XRP', 'DOGE', 'AVAX', 'DOT', 'MATIC'],
  FOREX: ['EURUSD', 'GBPUSD', 'USDJPY', 'USDPHP', 'AUDUSD', 'USDCAD', 'NZDUSD', 'EURGBP', 'XAUUSD', 'BTCUSD'],
};

export const SOURCES: string[] = ['BPI', 'BDO', 'Wise', 'GCash', 'Maya', 'UnionBank', 'Cash'];

function toNum(v: unknown): number {
  return parseFloat(String(v));
}

export function isUSD(ex?: string): boolean {
  return ex === 'NASDAQ' || ex === 'NYSE';
}

export function isCrypto(ex?: string): boolean {
  return ex === 'CRYPTO';
}

export function isForex(ex?: string): boolean {
  return ex === 'FOREX';
}

export function toPHP(amount: number, exchange?: Exchange, fxRate?: number | string): number {
  const rate = toNum(fxRate) || 60;
  if (isUSD(exchange) || isCrypto(exchange) || isForex(exchange)) return amount * rate;
  return amount;
}

export function calcFee(
  side: TradeSide | undefined,
  price: number | string | undefined,
  qty: number | string | undefined,
  usePse: boolean,
  exchange?: Exchange,
): number {
  const p = Math.max(0, toNum(price) || 0);
  const q = Math.max(0, toNum(qty) || 0);
  const gross = p * q;
  if (!gross || exchange !== 'PSE' || !usePse) return 0;
  const rate = side === 'BUY' ? 0.00295 : 0.00395;
  const fee = gross * rate;
  return fee < 20 ? 20 : fee;
}

export function breakEven(
  totalCostNative: number,
  qty: number,
  exchange?: Exchange,
  usePse?: boolean,
): number {
  if (qty <= 0 || totalCostNative <= 0) return 0;
  if (isForex(exchange)) return totalCostNative / qty;
  const rate = exchange === 'PSE' && usePse ? 0.00395 : 0;
  return totalCostNative / (qty * (1 - rate));
}

interface InternalPosition {
  qty: number;
  totalCostNative: number;
  initialCostNative: number;
  exchange: Exchange;
  ticker: string;
  lots: Lot[];
}

export function calculatePositions(
  rawT: Trade[] | null | undefined,
  rawF: FundingEntry[] | null | undefined,
  usePse: boolean,
  fxRate?: number | string,
): PortfolioResult {
  const trades = Array.isArray(rawT) ? rawT : [];
  const funding = Array.isArray(rawF) ? rawF : [];
  const rate = toNum(fxRate) || 60;
  const cash: CashState = { php: 0, usd: 0 };
  let totalDep = 0;
  let totalWdw = 0;

  funding.forEach((ff) => {
    if (!ff) return;
    const amt = Math.max(0, toNum(ff.amount) || 0);
    const cur = (ff.currency || 'PHP').toUpperCase();
    if (ff.type === 'DEPOSIT') {
      totalDep += cur === 'USD' ? amt * rate : amt;
      if (cur === 'USD') cash.usd += amt;
      else cash.php += amt;
    } else {
      totalWdw += cur === 'USD' ? amt * rate : amt;
      if (cur === 'USD') cash.usd -= amt;
      else cash.php -= amt;
    }
  });

  const positions: Record<string, InternalPosition> = {};
  const cycles: TradeCycle[] = [];
  let realPnLPHP = 0;

  const sorted = trades
    .filter((t) => t && t.ticker && t.price && t.qty)
    .slice()
    .sort((a, b) => {
      return (
        +new Date((a.date || '1970-01-01') + 'T' + (a.time || '00:00')) -
        +new Date((b.date || '1970-01-01') + 'T' + (b.time || '00:00'))
      );
    });

  sorted.forEach((t) => {
    const type = (t.type || '').toUpperCase();
    const ex: Exchange = t.exchange || 'PSE';
    const tk = t.ticker as string;
    const p = toNum(t.price) || 0;
    const q = toNum(t.qty) || 0;
    const fee = calcFee(type, p, q, usePse, ex);

    if (type === 'BUY') {
      const nativeCost = isForex(ex) ? p * q : p * q + fee;
      const phpCost = toPHP(nativeCost, ex, fxRate);
      if (!isForex(ex)) {
        if (isUSD(ex) || isCrypto(ex)) {
          if (cash.usd >= nativeCost) cash.usd -= nativeCost;
          else {
            const delta = nativeCost - cash.usd;
            cash.usd = 0;
            cash.php -= delta * rate;
          }
        } else {
          if (cash.php >= nativeCost) cash.php -= nativeCost;
          else {
            const delta = nativeCost - cash.php;
            cash.php = 0;
            cash.usd -= delta / rate;
          }
        }
      }
      if (!positions[tk]) {
        positions[tk] = { qty: 0, totalCostNative: 0, initialCostNative: 0, exchange: ex, ticker: tk, lots: [] };
        cycles.push({ ticker: tk, exchange: ex, buyCostPHP: 0, sellProceedsPHP: 0, closed: false, win: false });
      }
      positions[tk].qty += q;
      positions[tk].totalCostNative += nativeCost;
      positions[tk].initialCostNative += nativeCost;
      positions[tk].lots.push({
        id: t.id,
        date: t.date,
        type: 'BUY',
        price: p,
        qty: q,
        fee,
        nativeCost,
        phpCost,
      });
      const oc = cycles.filter((c) => c.ticker === tk && !c.closed).pop();
      if (oc && !isForex(ex)) oc.buyCostPHP += phpCost;
    } else if (type === 'SELL') {
      if (!positions[tk] || positions[tk].qty < 0.000001) return;
      let nativeProceeds: number;
      let phpProceeds: number;
      let thisPnLPHP: number;
      if (isForex(ex)) {
        const entryAvg = positions[tk].totalCostNative / positions[tk].qty;
        const pipPnL = (p - entryAvg) * q;
        nativeProceeds = pipPnL;
        phpProceeds = pipPnL * rate;
        thisPnLPHP = phpProceeds;
        cash.usd += pipPnL;
        positions[tk].totalCostNative -= entryAvg * q;
      } else {
        nativeProceeds = p * q - fee;
        phpProceeds = toPHP(nativeProceeds, ex, fxRate);
        const avgNative = positions[tk].totalCostNative / positions[tk].qty;
        const avgPHP = toPHP(avgNative, ex, fxRate);
        thisPnLPHP = phpProceeds - q * avgPHP;
        if (isUSD(ex) || isCrypto(ex)) cash.usd += nativeProceeds;
        else cash.php += phpProceeds;
        positions[tk].totalCostNative -= nativeProceeds;
      }
      realPnLPHP += thisPnLPHP;
      positions[tk].qty -= q;
      positions[tk].lots.push({
        id: t.id,
        date: t.date,
        type: 'SELL',
        price: p,
        qty: q,
        fee,
        nativeProceeds,
        phpProceeds,
        realizedPnLPHP: thisPnLPHP,
      });
      const oc2 = cycles.filter((c) => c.ticker === tk && !c.closed).pop();
      if (oc2 && !isForex(ex)) oc2.sellProceedsPHP += phpProceeds;
      if (positions[tk].qty <= 0.000001) {
        if (oc2) {
          oc2.closed = true;
          oc2.win = isForex(ex) ? thisPnLPHP > 0 : oc2.sellProceedsPHP > oc2.buyCostPHP;
        }
        delete positions[tk];
      }
    }
  });

  const active: ActivePosition[] = Object.values(positions).map((pos) => ({
    ...pos,
    avgNative: pos.totalCostNative / pos.qty,
    totalCostPHP: toPHP(pos.totalCostNative, pos.exchange, fxRate),
    avgPHP: toPHP(pos.totalCostNative / pos.qty, pos.exchange, fxRate),
    initialCostPHP: toPHP(pos.initialCostNative, pos.exchange, fxRate),
    isForex: isForex(pos.exchange),
  }));

  const closed = cycles.filter((c) => c.closed);
  const wins = closed.filter((c) => c.win);
  return {
    cashPHP: cash.php,
    cashUSD: cash.usd,
    cash,
    totalDep,
    totalWdw,
    active,
    realPnLPHP,
    winRate: closed.length ? (wins.length / closed.length) * 100 : 0,
    closed,
    wins,
  };
}

export const runPortfolio = calculatePositions;
export const runMockPortfolio = calculatePositions;

export function getPerformanceStats(closed: TradeCycle[]): PerformanceStats {
  if (!closed.length) {
    return {
      winRate: 0,
      bestTk: '—',
      worstTk: '—',
      bestPnL: 0,
      worstPnL: 0,
      avgProfit: 0,
      totalRealized: 0,
      closedCount: 0,
    };
  }
  let tr = 0;
  let best: { tk: string; pnl: number } | null = null;
  let worst: { tk: string; pnl: number } | null = null;
  closed.forEach((c) => {
    const pnl = c.sellProceedsPHP - c.buyCostPHP;
    tr += pnl;
    if (best === null || pnl > best.pnl) best = { tk: c.ticker, pnl };
    if (worst === null || pnl < worst.pnl) worst = { tk: c.ticker, pnl };
  });
  const bestEntry = best as { tk: string; pnl: number } | null;
  const worstEntry = worst as { tk: string; pnl: number } | null;
  return {
    winRate: (closed.filter((c) => c.win).length / closed.length) * 100,
    bestTk: bestEntry ? bestEntry.tk : '—',
    worstTk: worstEntry ? worstEntry.tk : '—',
    bestPnL: bestEntry ? bestEntry.pnl : 0,
    worstPnL: worstEntry ? worstEntry.pnl : 0,
    avgProfit: tr / closed.length,
    totalRealized: tr,
    closedCount: closed.length,
  };
}

export function getFundingStats(funding?: FundingEntry[] | null): FundingStats {
  const sm: Record<string, number> = {};
  let tin = 0;
  let tout = 0;
  (funding || []).forEach((f) => {
    if (!f) return;
    const a = toNum(f.amount) || 0;
    const s = f.source || 'Unknown';
    if (f.type === 'DEPOSIT') {
      tin += a;
      sm[s] = (sm[s] || 0) + a;
    } else {
      tout += a;
    }
  });
  const srcs = Object.keys(sm)
    .map((k) => ({ name: k, amount: sm[k] }))
    .sort((a, b) => b.amount - a.amount);
  return { totalIn: tin, totalOut: tout, sources: srcs, net: tin - tout };
}

export function getRiskMetrics(enriched: RiskPosition[] | null | undefined, totalMVPHP: number): RiskMetrics {
  const conc = (enriched || [])
    .map((p) => ({ ticker: p.ticker, share: totalMVPHP > 0 ? (p.mvPHP / totalMVPHP) * 100 : 0 }))
    .sort((a, b) => b.share - a.share);
  return {
    topConc: conc[0] || { ticker: '—', share: 0 },
    concentration: conc,
    overConcentrated: conc.filter((c) => c.share > 30),
  };
}

export function f0(v: unknown): string {
  return (toNum(v) || 0).toLocaleString('en-US', { maximumFractionDigits: 0 });
}

export function f2(v: unknown): string {
  return (toNum(v) || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

export function f4(v: unknown): string {
  return (toNum(v) || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 4 });
}

export function f5(v: unknown): string {
  return (toNum(v) || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 5 });
}

export function pct(v: unknown): string {
  return (toNum(v) || 0).toFixed(2) + '%';
}

export function sgn(v: number): string {
  return v >= 0 ? '+' : '';
}

export function S(ex?: string): string {
  return isUSD(ex) || isCrypto(ex) || isForex(ex) ? '$' : '₱';
}

export function validateWithdrawal(
  amount: number | string,
  currency: string | undefined,
  cashState: Partial<CashState>,
): WithdrawalValidationResult {
  const amt = toNum(amount) || 0;
  if (amt <= 0) return { ok: false, message: 'Withdrawal amount must be positive.' };
  const cur = (currency || 'PHP').toUpperCase();
  const avail = cur === 'USD' ? cashState.usd || 0 : cashState.php || 0;
  if (amt > avail) {
    return {
      ok: false,
      message: 'Insufficient ' + cur + '. Available: ' + (cur === 'PHP' ? '₱' : '$') + f2(avail),
    };
  }
  return { ok: true };
}

export function runSimulation(
  baseTk: string,
  enriched: SimulationBasePosition[],
  steps: SimulationStep[],
  usePse: boolean,
  fxRate?: number | string,
  onError?: (msg: string) => void,
): SimulationResult | null {
  let base: SimulationBasePosition | null = null;
  for (let i = 0; i < enriched.length; i++) {
    if (enriched[i].ticker === baseTk) {
      base = enriched[i];
      break;
    }
  }
  const ex: Exchange = base ? base.exchange : 'PSE';
  let qty = base ? base.qty : 0;
  let cost = base ? base.totalCostNative : 0;
  let totalRealGLPHP = 0;
  const log: SimulationLogEntry[] = [];
  const rate = toNum(fxRate) || 60;

  for (let si = 0; si < steps.length; si++) {
    const step = steps[si];
    const fee = calcFee(step.side, step.price, step.qty, usePse, ex);
    const sp = toNum(step.price);
    const sq = toNum(step.qty);

    if (step.side === 'BUY') {
      const nc = isForex(ex) ? sp * sq : sp * sq + fee;
      cost += nc;
      qty += sq;
      log.push({
        step: step.label,
        side: 'BUY',
        price: sp,
        qty: sq,
        fee,
        newQty: qty,
        newAvg: qty > 0 ? cost / qty : 0,
        newCost: cost,
        realGL: null,
        realGLPHP: null,
        ex,
      });
    } else {
      if (sq > qty + 0.000001) {
        if (typeof onError === 'function') onError('Sim: cannot sell more than owned');
        return null;
      }
      let natGL: number;
      let phpGL: number;
      if (isForex(ex)) {
        const entryAvg = qty > 0 ? cost / qty : 0;
        natGL = (sp - entryAvg) * sq;
        phpGL = natGL * rate;
        cost -= entryAvg * sq;
      } else {
        const proceeds = sp * sq - fee;
        const avgAt = qty > 0 ? cost / qty : 0;
        natGL = proceeds - sq * avgAt;
        phpGL = toPHP(natGL, ex, fxRate);
        cost -= proceeds;
      }
      totalRealGLPHP += phpGL;
      qty -= sq;
      if (qty < 0.000001) {
        qty = 0;
        cost = Math.max(0, cost);
      }
      log.push({
        step: step.label,
        side: 'SELL',
        price: sp,
        qty: sq,
        fee,
        newQty: qty,
        newAvg: qty > 0 ? cost / qty : 0,
        newCost: cost,
        realGL: natGL,
        realGLPHP: phpGL,
        ex,
      });
    }
  }

  return {
    ex,
    qty,
    cost,
    newAvgNative: qty > 0 ? cost / qty : 0,
    bev: breakEven(cost, qty, ex, usePse),
    costPHP: toPHP(cost, ex, fxRate),
    totalRealGLPHP,
    log,
  };
}

export function getAdvancedMetrics(
  trades: Trade[] | null | undefined,
  funding: FundingEntry[] | null | undefined,
  fxRate?: number | string,
): AdvancedMetrics {
  let gp = 0;
  let gl = 0;
  const hw: number[] = [];
  const hl: number[] = [];
  const pm: Record<string, { qty: number; costPHP: number }> = {};
  const od: Record<string, string> = {};
  let re = 0;

  (funding || []).forEach((f) => {
    re += (f.type === 'DEPOSIT' ? 1 : -1) * (toNum(f.amount) || 0);
  });

  const eq: number[] = [re];
  const sorted = (trades || [])
    .filter((t) => t.ticker && t.price && t.qty)
    .slice()
    .sort((a, b) => ((a.date || '') + (a.time || '')).localeCompare((b.date || '') + (b.time || '')));

  sorted.forEach((t) => {
    const tk = t.ticker as string;
    const ex: Exchange = t.exchange || 'PSE';
    const p = toNum(t.price) || 0;
    const q = toNum(t.qty) || 0;
    const f = calcFee(t.type, p, q, true, ex);
    if (t.type === 'BUY') {
      if (!pm[tk]) {
        pm[tk] = { qty: 0, costPHP: 0 };
        od[tk] = t.date || '';
      }
      pm[tk].qty += q;
      pm[tk].costPHP += toPHP(p * q + f, ex, fxRate);
    } else if (t.type === 'SELL' && pm[tk] && pm[tk].qty > 0) {
      const avg = pm[tk].costPHP / pm[tk].qty;
      const pnl = toPHP(p * q - f, ex, fxRate) - avg * q;
      if (pnl >= 0) gp += pnl;
      else gl += pnl;
      if (od[tk] && t.date) {
        const d = Math.max(0, Math.round((+new Date(t.date) - +new Date(od[tk])) / 86400000));
        if (pnl >= 0) hw.push(d);
        else hl.push(d);
      }
      re += pnl;
      eq.push(re);
      pm[tk].qty -= q;
      pm[tk].costPHP -= avg * q;
      if (pm[tk].qty <= 0) {
        delete pm[tk];
        delete od[tk];
      }
    }
  });

  let peak = 0;
  let mdd = 0;
  eq.forEach((v) => {
    if (v > peak) peak = v;
    if (peak > 0) {
      const d = ((peak - v) / peak) * 100;
      if (d > mdd) mdd = d;
    }
  });

  const avgA = (a: number[]) => (a.length ? a.reduce((s, v) => s + v, 0) / a.length : 0);
  return {
    profitFactor: gl !== 0 ? gp / Math.abs(gl) : gp > 0 ? 999 : 1,
    maxDrawdown: mdd,
    avgHoldWin: avgA(hw),
    avgHoldLoss: avgA(hl),
    grossProfit: gp,
    grossLoss: gl,
    totalRealized: gp + gl,
    equityPoints: eq,
  };
}
