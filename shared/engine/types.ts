export type Exchange = 'PSE' | 'NASDAQ' | 'NYSE' | 'CRYPTO' | 'FOREX' | (string & {});

export type TradeSide = 'BUY' | 'SELL' | (string & {});

export type FundingType = 'DEPOSIT' | 'WITHDRAWAL' | (string & {});

export type Currency = 'PHP' | 'USD' | (string & {});

export interface Trade {
  id?: string | number;
  ticker?: string;
  exchange?: Exchange;
  type?: TradeSide;
  price?: number | string;
  qty?: number | string;
  date?: string;
  time?: string;
}

export interface FundingEntry {
  type?: FundingType;
  amount?: number | string;
  currency?: Currency;
  source?: string;
}

export interface CashState {
  php: number;
  usd: number;
}

export interface BuyLot {
  id?: string | number;
  date?: string;
  type: 'BUY';
  price: number;
  qty: number;
  fee: number;
  nativeCost: number;
  phpCost: number;
}

export interface SellLot {
  id?: string | number;
  date?: string;
  type: 'SELL';
  price: number;
  qty: number;
  fee: number;
  nativeProceeds: number;
  phpProceeds: number;
  realizedPnLPHP: number;
}

export type Lot = BuyLot | SellLot;

export interface ActivePosition {
  qty: number;
  totalCostNative: number;
  initialCostNative: number;
  exchange: Exchange;
  ticker: string;
  lots: Lot[];
  avgNative: number;
  totalCostPHP: number;
  avgPHP: number;
  initialCostPHP: number;
  isForex: boolean;
}

export interface TradeCycle {
  ticker: string;
  exchange: Exchange;
  buyCostPHP: number;
  sellProceedsPHP: number;
  closed: boolean;
  win: boolean;
}

export interface PortfolioResult {
  cashPHP: number;
  cashUSD: number;
  cash: CashState;
  totalDep: number;
  totalWdw: number;
  active: ActivePosition[];
  realPnLPHP: number;
  winRate: number;
  closed: TradeCycle[];
  wins: TradeCycle[];
}

export interface PerformanceStats {
  winRate: number;
  bestTk: string;
  worstTk: string;
  bestPnL: number;
  worstPnL: number;
  avgProfit: number;
  totalRealized: number;
  closedCount: number;
}

export interface FundingSourceStat {
  name: string;
  amount: number;
}

export interface FundingStats {
  totalIn: number;
  totalOut: number;
  sources: FundingSourceStat[];
  net: number;
}

export interface RiskPosition {
  ticker: string;
  mvPHP: number;
}

export interface ConcentrationEntry {
  ticker: string;
  share: number;
}

export interface RiskMetrics {
  topConc: ConcentrationEntry;
  concentration: ConcentrationEntry[];
  overConcentrated: ConcentrationEntry[];
}

export interface WithdrawalValidationResult {
  ok: boolean;
  message?: string;
}

export interface SimulationBasePosition {
  ticker: string;
  exchange: Exchange;
  qty: number;
  totalCostNative: number;
}

export interface SimulationStep {
  label?: string;
  side: TradeSide;
  price: number | string;
  qty: number | string;
}

export interface SimulationLogEntry {
  step: string | undefined;
  side: 'BUY' | 'SELL';
  price: number;
  qty: number;
  fee: number;
  newQty: number;
  newAvg: number;
  newCost: number;
  realGL: number | null;
  realGLPHP: number | null;
  ex: Exchange;
}

export interface SimulationResult {
  ex: Exchange;
  qty: number;
  cost: number;
  newAvgNative: number;
  bev: number;
  costPHP: number;
  totalRealGLPHP: number;
  log: SimulationLogEntry[];
}

export interface AdvancedMetrics {
  profitFactor: number;
  maxDrawdown: number;
  avgHoldWin: number;
  avgHoldLoss: number;
  grossProfit: number;
  grossLoss: number;
  totalRealized: number;
  equityPoints: number[];
}

export type SeedTickersMap = {
  PSE: string[];
  NASDAQ: string[];
  NYSE: string[];
  CRYPTO: string[];
  FOREX: string[];
};
