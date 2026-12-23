import { useState } from 'react';
import type { FormEvent } from 'react';
import { getLocalDateString, getLocalTimeString, validateTradeDraft } from '../../portfolio';
import { ALLOWED_EXCHANGES } from '../../sampleData';
import type {
  MobilePortfolioSummary,
  MobileTrade,
  TradeDraftSide,
  TradeValidationErrors,
} from '../../types';

interface AddTradeScreenProps {
  trades: MobileTrade[];
  summary: MobilePortfolioSummary;
  onAddTrade: (trade: MobileTrade) => void;
}

export function AddTradeScreen({ trades, summary, onAddTrade }: AddTradeScreenProps) {
  const [exchange, setExchange] = useState<string>('PSE');
  const [ticker, setTicker] = useState<string>('');
  const [side, setSide] = useState<TradeDraftSide>('BUY');
  const [qty, setQty] = useState<string>('');
  const [price, setPrice] = useState<string>('');
  const [date, setDate] = useState<string>(() => getLocalDateString());
  const [errors, setErrors] = useState<TradeValidationErrors>({});

  function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const result = validateTradeDraft(
      { exchange, ticker, side, qty, price, date },
      trades,
      summary,
      getLocalDateString(),
    );

    if (!result.valid || !result.normalized) {
      setErrors(result.errors);
      return;
    }

    setErrors({});
    onAddTrade({
      ...result.normalized,
      id: `trade-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      time: getLocalTimeString(),
    });
  }

  return (
    <main className="screen">
      <header className="screen-header">
        <h1 className="screen-title">Add Trade</h1>
        <span className="screen-subtitle">Session only</span>
      </header>

      <form className="card form" onSubmit={handleSubmit} noValidate>
        {errors.form && (
          <div className="form-error" role="alert">
            {errors.form}
          </div>
        )}

        <div className="field">
          <label className="field-label" htmlFor="trade-exchange">
            Exchange
          </label>
          <select
            id="trade-exchange"
            className={`select${errors.exchange ? ' input-error' : ''}`}
            value={exchange}
            onChange={(e) => setExchange(e.target.value)}
          >
            {ALLOWED_EXCHANGES.map((ex) => (
              <option key={ex} value={ex}>
                {ex}
              </option>
            ))}
          </select>
          {errors.exchange && <span className="error-text">{errors.exchange}</span>}
        </div>

        <div className="field">
          <label className="field-label" htmlFor="trade-ticker">
            Ticker
          </label>
          <input
            id="trade-ticker"
            className={`input${errors.ticker ? ' input-error' : ''}`}
            type="text"
            autoCapitalize="characters"
            autoComplete="off"
            placeholder="e.g. SM, AAPL"
            value={ticker}
            onChange={(e) => setTicker(e.target.value)}
          />
          {errors.ticker && <span className="error-text">{errors.ticker}</span>}
        </div>

        <div className="field">
          <span className="field-label">Side</span>
          <div className="segmented" role="group" aria-label="Trade side">
            <button
              type="button"
              className={`seg-btn${side === 'BUY' ? ' active-buy' : ''}`}
              aria-pressed={side === 'BUY'}
              onClick={() => setSide('BUY')}
            >
              BUY
            </button>
            <button
              type="button"
              className={`seg-btn${side === 'SELL' ? ' active-sell' : ''}`}
              aria-pressed={side === 'SELL'}
              onClick={() => setSide('SELL')}
            >
              SELL
            </button>
          </div>
        </div>

        <div className="field">
          <label className="field-label" htmlFor="trade-qty">
            Quantity
          </label>
          <input
            id="trade-qty"
            className={`input mono${errors.qty ? ' input-error' : ''}`}
            type="text"
            inputMode="decimal"
            placeholder="0"
            value={qty}
            onChange={(e) => setQty(e.target.value)}
          />
          {errors.qty && <span className="error-text">{errors.qty}</span>}
        </div>

        <div className="field">
          <label className="field-label" htmlFor="trade-price">
            Price
          </label>
          <input
            id="trade-price"
            className={`input mono${errors.price ? ' input-error' : ''}`}
            type="text"
            inputMode="decimal"
            placeholder="0.00"
            value={price}
            onChange={(e) => setPrice(e.target.value)}
          />
          {errors.price && <span className="error-text">{errors.price}</span>}
        </div>

        <div className="field">
          <label className="field-label" htmlFor="trade-date">
            Date
          </label>
          <input
            id="trade-date"
            className={`input mono${errors.date ? ' input-error' : ''}`}
            type="date"
            value={date}
            onChange={(e) => setDate(e.target.value)}
          />
          {errors.date && <span className="error-text">{errors.date}</span>}
        </div>

        <button type="submit" className="primary-btn">
          Save Trade
        </button>
      </form>
    </main>
  );
}
