import type { MobileFundingEntry, MobileTrade } from './types';

export const FIXED_FX_RATE = 60;
export const USE_PSE_FEES = true;

export const ALLOWED_EXCHANGES = ['PSE', 'NASDAQ', 'NYSE', 'CRYPTO'] as const;

export const SAMPLE_FUNDING: MobileFundingEntry[] = [
  { type: 'DEPOSIT', amount: 100000, currency: 'PHP', source: 'Sample' },
  { type: 'DEPOSIT', amount: 1000, currency: 'USD', source: 'Sample' },
];

export const SAMPLE_TRADES: MobileTrade[] = [
  {
    id: 'sample-1',
    exchange: 'NASDAQ',
    ticker: 'GOOGL',
    type: 'BUY',
    qty: 2,
    price: 250,
    date: '2026-01-10',
    time: '09:30',
  },
  {
    id: 'sample-2',
    exchange: 'PSE',
    ticker: 'SM',
    type: 'BUY',
    qty: 10,
    price: 800,
    date: '2026-01-12',
    time: '10:00',
  },
  {
    id: 'sample-3',
    exchange: 'PSE',
    ticker: 'BDO',
    type: 'BUY',
    qty: 100,
    price: 140,
    date: '2026-01-15',
    time: '10:15',
  },
  {
    id: 'sample-4',
    exchange: 'PSE',
    ticker: 'BDO',
    type: 'SELL',
    qty: 100,
    price: 150,
    date: '2026-01-20',
    time: '14:00',
  },
];

export const SAMPLE_MARKET_PRICES: Record<string, number> = {
  'NASDAQ:GOOGL': 290,
  'PSE:SM': 850,
};
