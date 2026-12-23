import { calcFee, calculatePositions, toPHP } from '../engine';
import type { Exchange, FundingEntry, Trade } from '../engine';
import { ALLOWED_EXCHANGES, FIXED_FX_RATE, SAMPLE_MARKET_PRICES, USE_PSE_FEES } from './sampleData';
import type {
  AllowedExchange,
  MobilePortfolioSummary,
  MobilePositionView,
  MobileTrade,
  TradeFormDraft,
  TradeValidationErrors,
} from './types';

export function makePriceKey(exchange: Exchange, ticker: string): string {
  return `${exchange}:${ticker.trim().toUpperCase()}`;
}

export function getLocalDateString(now: Date = new Date()): string {
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getLocalTimeString(now: Date = new Date()): string {
  const hh = String(now.getHours()).padStart(2, '0');
  const mm = String(now.getMinutes()).padStart(2, '0');
  return `${hh}:${mm}`;
}

function tradeTimestamp(t: Trade): string {
  return `${t.date || '1970-01-01'}T${t.time || '00:00'}`;
}

export function getLatestBuyPrice(trades: Trade[], exchange: Exchange, ticker: string): number {
  const key = makePriceKey(exchange, ticker);
  let latestTs = '';
  let latestPrice = 0;
  for (const t of trades) {
    if (!t || (t.type || '').toUpperCase() !== 'BUY' || !t.ticker) continue;
    const tKey = makePriceKey(t.exchange || 'PSE', t.ticker);
    if (tKey !== key) continue;
    const ts = tradeTimestamp(t);
    if (ts >= latestTs) {
      latestTs = ts;
      latestPrice = Number(t.price) || 0;
    }
  }
  return latestPrice;
}

export function computeMobilePortfolio(
  trades: Trade[],
  funding: FundingEntry[],
  marketPrices: Record<string, number> = SAMPLE_MARKET_PRICES,
): MobilePortfolioSummary {
  const port = calculatePositions(trades, funding, USE_PSE_FEES, FIXED_FX_RATE);
  const cash = port.cashPHP + port.cashUSD * FIXED_FX_RATE;

  let market = 0;
  const positions: MobilePositionView[] = port.active.map((pos) => {
    const priceKey = makePriceKey(pos.exchange, pos.ticker);
    const marketPriceNative =
      Object.prototype.hasOwnProperty.call(marketPrices, priceKey)
        ? marketPrices[priceKey]
        : getLatestBuyPrice(trades, pos.exchange, pos.ticker);
    const marketValuePHP = toPHP(marketPriceNative * pos.qty, pos.exchange, FIXED_FX_RATE);
    const unrealizedPHP = marketValuePHP - pos.totalCostPHP;
    market += marketValuePHP;
    return {
      ...pos,
      priceKey,
      marketPriceNative,
      marketValuePHP,
      unrealizedPHP,
    };
  });

  return {
    cashPHP: port.cashPHP,
    cashUSD: port.cashUSD,
    cash,
    market,
    equity: cash + market,
    realized: port.realPnLPHP,
    positions,
  };
}

function isAllowedExchange(ex: string): ex is AllowedExchange {
  return (ALLOWED_EXCHANGES as readonly string[]).includes(ex);
}

export function getLatestTradeDateForTicker(trades: Trade[], ticker: string): string | null {
  const normalized = ticker.trim().toUpperCase();
  let latest: string | null = null;
  for (const t of trades) {
    if (!t || !t.ticker || !t.date) continue;
    if (t.ticker.trim().toUpperCase() !== normalized) continue;
    if (latest === null || t.date > latest) latest = t.date;
  }
  return latest;
}

export function validateTradeDraft(
  draft: TradeFormDraft,
  trades: Trade[],
  summary: MobilePortfolioSummary,
  todayLocal: string = getLocalDateString(),
): { valid: boolean; errors: TradeValidationErrors; normalized?: Omit<MobileTrade, 'id' | 'time'> } {
  const errors: TradeValidationErrors = {};
  const exchange = draft.exchange.trim().toUpperCase();
  const ticker = draft.ticker.trim().toUpperCase();
  const qty = Number(draft.qty);
  const price = Number(draft.price);
  const date = draft.date.trim();

  if (!isAllowedExchange(exchange)) {
    errors.exchange = 'Select PSE, NASDAQ, NYSE, or CRYPTO.';
  }

  if (!ticker) {
    errors.ticker = 'Ticker is required.';
  }

  if (!draft.qty.trim() || !Number.isFinite(qty) || qty <= 0) {
    errors.qty = 'Quantity must be a positive number.';
  }

  if (!draft.price.trim() || !Number.isFinite(price) || price <= 0) {
    errors.price = 'Price must be a positive number.';
  }

  if (!date || !/^\d{4}-\d{2}-\d{2}$/.test(date)) {
    errors.date = 'Enter a valid date.';
  } else if (date > todayLocal) {
    errors.date = 'Date cannot be in the future.';
  } else if (ticker) {
    const latestDate = getLatestTradeDateForTicker(trades, ticker);
    if (latestDate !== null && date < latestDate) {
      errors.date = `Date cannot be before ${latestDate}.`;
    }
  }

  const held = ticker ? summary.positions.find((p) => p.ticker.toUpperCase() === ticker) : undefined;

  if (draft.side === 'SELL') {
    if (ticker && !held) {
      errors.form = `You do not hold ${ticker}.`;
    } else if (held) {
      if (isAllowedExchange(exchange) && held.exchange !== exchange) {
        errors.exchange = `${ticker} is held on ${held.exchange}.`;
      }
      if (!errors.qty && Math.abs(qty - held.qty) > 1e-9) {
        errors.qty = `SELL must equal full held quantity (${held.qty}).`;
      }
    }
  } else {
    if (held && isAllowedExchange(exchange) && held.exchange !== exchange) {
      errors.exchange = `${ticker} is currently held on ${held.exchange}.`;
    }
    if (isAllowedExchange(exchange) && !errors.qty && !errors.price) {
      const fee = calcFee('BUY', price, qty, USE_PSE_FEES, exchange);
      const costPHP = toPHP(price * qty + fee, exchange, FIXED_FX_RATE);
      if (costPHP > summary.cash + 1e-9) {
        errors.form = 'Insufficient cash for this BUY including fees.';
      }
    }
  }

  const valid = Object.keys(errors).length === 0;
  if (!valid || !isAllowedExchange(exchange)) {
    return { valid: false, errors };
  }

  return {
    valid: true,
    errors,
    normalized: {
      exchange,
      ticker,
      type: draft.side,
      qty,
      price,
      date,
    },
  };
}

export function formatPHP(value: number): string {
  const abs = Math.abs(value).toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  return `${value < 0 ? '-' : ''}₱${abs}`;
}

export function formatSignedPHP(value: number): string {
  const abs = Math.abs(value).toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  const sign = value >= 0 ? '+' : '-';
  return `${sign}₱${abs}`;
}
