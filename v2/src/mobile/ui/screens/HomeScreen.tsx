import { formatPHP, formatSignedPHP } from '../../portfolio';
import type { MobilePortfolioSummary } from '../../types';
import { PositionCard } from '../components/PositionCard';
import { StatCard } from '../components/StatCard';

interface HomeScreenProps {
  summary: MobilePortfolioSummary;
}

export function HomeScreen({ summary }: HomeScreenProps) {
  const realizedTone = summary.realized >= 0 ? 'gain' : 'loss';

  return (
    <main className="screen">
      <header className="screen-header">
        <h1 className="screen-title">Home</h1>
        <span className="screen-subtitle">PHP · FX 60</span>
      </header>

      <section className="hero-card" aria-label="Total equity">
        <div className="stat-label">Equity</div>
        <div className="hero-value mono">{formatPHP(summary.equity)}</div>
      </section>

      <section className="stat-grid" aria-label="Portfolio summary">
        <StatCard label="Cash" value={formatPHP(summary.cash)} />
        <StatCard label="Market Value" value={formatPHP(summary.market)} />
        <StatCard
          label="Realized P&L"
          value={formatSignedPHP(summary.realized)}
          tone={realizedTone}
          wide
        />
      </section>

      <h2 className="section-heading">Positions ({summary.positions.length})</h2>
      <section className="stack" aria-label="Open positions">
        {summary.positions.length === 0 ? (
          <div className="card empty-state">No open positions.</div>
        ) : (
          summary.positions.map((pos) => (
            <PositionCard key={pos.priceKey} position={pos} />
          ))
        )}
      </section>
    </main>
  );
}
