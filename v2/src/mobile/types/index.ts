import type { ActivePosition, Exchange, FundingEntry, Trade } from '../../engine';

export type MobileTab = 'home' | 'trades' | 'add';

export type AllowedExchange = 'PSE' | 'NASDAQ' | 'NYSE' | 'CRYPTO';

export type TradeDraftSide = 'BUY' | 'SELL';

export interface MobileTrade extends Trade {
  id: string;
  ticker: string;
  exchange: AllowedExchange;
  type: TradeDraftSide;
  price: number;
  qty: number;
  date: string;
  time: string;
}

export interface MobileFundingEntry extends FundingEntry {
  type: 'DEPOSIT' | 'WITHDRAWAL';
  amount: number;
  currency: 'PHP' | 'USD';
  source: string;
}

export interface MobilePositionView extends ActivePosition {
  priceKey: string;
  marketPriceNative: number;
  marketValuePHP: number;
  unrealizedPHP: number;
}

export interface MobilePortfolioSummary {
  cashPHP: number;
  cashUSD: number;
  cash: number;
  market: number;
  equity: number;
  realized: number;
  positions: MobilePositionView[];
}

export interface TradeFormDraft {
  exchange: Exchange;
  ticker: string;
  side: TradeDraftSide;
  qty: string;
  price: string;
  date: string;
}

export interface TradeValidationErrors {
  exchange?: string;
  ticker?: string;
  qty?: string;
  price?: string;
  date?: string;
  form?: string;
}
