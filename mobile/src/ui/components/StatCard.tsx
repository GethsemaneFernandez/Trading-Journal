interface StatCardProps {
  label: string;
  value: string;
  tone?: 'default' | 'gain' | 'loss';
  wide?: boolean;
}

export function StatCard({ label, value, tone = 'default', wide = false }: StatCardProps) {
  const toneClass = tone === 'gain' ? 'gain' : tone === 'loss' ? 'loss' : '';
  return (
    <div className={`card stat-card${wide ? ' stat-card-wide' : ''}`}>
      <span className="stat-label">{label}</span>
      <span className={`stat-value mono ${toneClass}`}>{value}</span>
    </div>
  );
}
