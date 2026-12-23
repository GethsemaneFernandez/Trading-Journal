import { f0, f2, S } from '../../../engine';
import { formatPHP, formatSignedPHP } from '../../portfolio';
import type { MobilePositionView } from '../../types';

interface PositionCardProps {
  position: MobilePositionView;
}

export function PositionCard({ position }: PositionCardProps) {
  const isGain = position.unrealizedPHP >= 0;
  const sym = S(position.exchange);

  return (
    <article className="card position-card">
      <div className="position-top">
        <div className="ticker-row">
          <span className="ticker-symbol">{position.ticker}</span>
          <span className="badge">{position.exchange}</span>
        </div>
        <div className={`position-pnl mono ${isGain ? 'gain' : 'loss'}`}>
          {formatSignedPHP(position.unrealizedPHP)}
        </div>
      </div>

      <div className="position-meta">
        <div>
          <div className="meta-label">Qty</div>
          <div className="meta-value mono">{f0(position.qty)}</div>
        </div>
        <div>
          <div className="meta-label">Price</div>
          <div className="meta-value mono">
            {sym}
            {f2(position.marketPriceNative)}
          </div>
        </div>
        <div>
          <div className="meta-label">Value</div>
          <div className="meta-value mono">{formatPHP(position.marketValuePHP)}</div>
        </div>
      </div>
    </article>
  );
}
