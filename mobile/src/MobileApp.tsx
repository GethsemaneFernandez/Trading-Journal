import { useMemo, useState } from 'react';
import { computeMobilePortfolio } from './portfolio';
import { SAMPLE_FUNDING, SAMPLE_MARKET_PRICES, SAMPLE_TRADES } from './sampleData';
import type { MobileFundingEntry, MobileTab, MobileTrade } from './types';
import { Banner } from './ui/components/Banner';
import { TabBar } from './ui/components/TabBar';
import { AddTradeScreen } from './ui/screens/AddTradeScreen';
import { HomeScreen } from './ui/screens/HomeScreen';
import { TradesScreen } from './ui/screens/TradesScreen';
import './ui/styles.css';

export function MobileApp() {
  const [tab, setTab] = useState<MobileTab>('home');
  const [trades, setTrades] = useState<MobileTrade[]>(SAMPLE_TRADES);
  const [funding] = useState<MobileFundingEntry[]>(SAMPLE_FUNDING);

  const summary = useMemo(
    () => computeMobilePortfolio(trades, funding, SAMPLE_MARKET_PRICES),
    [trades, funding],
  );

  function handleAddTrade(nextTrade: MobileTrade) {
    setTrades((prev) => prev.concat([nextTrade]));
    setTab('home');
  }

  return (
    <div className="app-shell">
      <Banner />
      {tab === 'home' && <HomeScreen summary={summary} />}
      {tab === 'trades' && <TradesScreen trades={trades} />}
      {tab === 'add' && (
        <AddTradeScreen trades={trades} summary={summary} onAddTrade={handleAddTrade} />
      )}
      <TabBar active={tab} onChange={setTab} />
    </div>
  );
}
