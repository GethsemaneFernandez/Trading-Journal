import { f2, S } from '../../../engine';
import type { MobileTrade } from '../../types';

interface TradesScreenProps {
  trades: MobileTrade[];
}

export function TradesScreen({ trades }: TradesScreenProps) {
  const sorted = trades.slice().sort((a, b) => {
    const aKey = `${a.date}T${a.time || '00:00'}`;
    const bKey = `${b.date}T${b.time || '00:00'}`;
    return bKey.localeCompare(aKey);
  });

  return (
    <main className="screen">
      <header className="screen-header">
        <h1 className="screen-title">Trades</h1>
        <span className="screen-subtitle">{trades.length} total</span>
      </header>

      <section className="stack" aria-label="Trade history">
        {sorted.length === 0 ? (
          <div className="card empty-state">No trades recorded.</div>
        ) : (
          sorted.map((trade) => {
            const isBuy = trade.type === 'BUY';
            const sym = S(trade.exchange);
            return (
              <article key={trade.id} className="card trade-card">
                <div className="trade-left">
                  <div className="ticker-row">
                    <span className={`badge ${isBuy ? 'badge-buy' : 'badge-sell'}`}>
                      {trade.type}
                    </span>
                    <span className="ticker-symbol">{trade.ticker}</span>
                    <span className="badge">{trade.exchange}</span>
                  </div>
                  <div className="trade-date mono">{trade.date}</div>
                </div>

                <div className="trade-right">
                  <div className="trade-detail mono">{trade.qty} shares</div>
                  <div className="trade-date mono">
                    @ {sym}
                    {f2(trade.price)}
                  </div>
                </div>
              </article>
            );
          })
        )}
      </section>
    </main>
  );
}
