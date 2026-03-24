'use client';
import dynamic from 'next/dynamic';
import { useState, useEffect, useCallback } from 'react';
import { usePriceStream } from '@/hooks/usePriceStream';
import Header from '@/components/Header';
import Watchlist from '@/components/Watchlist';
import TradeBar from '@/components/TradeBar';
import PnLChart from '@/components/PnLChart';
import PortfolioHeatmap from '@/components/PortfolioHeatmap';
import PositionsTable from '@/components/PositionsTable';
import ChatPanel from '@/components/ChatPanel';
import type { WatchlistItem, Portfolio, Snapshot, ChatMessage } from '@/types';

const MainChart = dynamic(() => import('@/components/MainChart'), { ssr: false });

export default function Page() {
  const { prices, sparklines, openPrices, status } = usePriceStream();

  const [watchlist, setWatchlist] = useState<WatchlistItem[]>([]);
  const [portfolio, setPortfolio] = useState<Portfolio>({
    cash_balance: 10000,
    equity_value: 0,
    total_value: 10000,
    positions: [],
  });
  const [selectedTicker, setSelectedTicker] = useState<string | null>(null);
  const [snapshots, setSnapshots] = useState<Snapshot[]>([]);
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>([]);

  const loadWatchlist = useCallback(async () => {
    try {
      const res = await fetch('/api/watchlist');
      if (res.ok) {
        const data = await res.json();
        const items: WatchlistItem[] = data.watchlist ?? data.tickers ?? [];
        setWatchlist(items);
        if (items.length > 0 && !selectedTicker) {
          setSelectedTicker(items[0].ticker);
        }
      }
    } catch { /* ignore */ }
  }, [selectedTicker]);

  const loadPortfolio = useCallback(async () => {
    try {
      const res = await fetch('/api/portfolio');
      if (res.ok) setPortfolio(await res.json());
    } catch { /* ignore */ }
  }, []);

  const loadHistory = useCallback(async () => {
    try {
      const res = await fetch('/api/portfolio/history');
      if (res.ok) {
        const data = await res.json();
        setSnapshots(data.snapshots ?? data);
      }
    } catch { /* ignore */ }
  }, []);

  const loadChatHistory = useCallback(async () => {
    try {
      const res = await fetch('/api/chat/history');
      if (res.ok) {
        const data = await res.json();
        setChatMessages(data.messages ?? data);
      }
    } catch { /* ignore */ }
  }, []);

  useEffect(() => {
    loadWatchlist();
    loadPortfolio();
    loadHistory();
    loadChatHistory();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // Refresh portfolio history periodically
  useEffect(() => {
    const interval = setInterval(() => {
      loadPortfolio();
      loadHistory();
    }, 30000);
    return () => clearInterval(interval);
  }, [loadPortfolio, loadHistory]);

  const handleTradeComplete = useCallback(() => {
    loadPortfolio();
    loadHistory();
  }, [loadPortfolio, loadHistory]);

  const handleNewMessage = useCallback((msg: ChatMessage) => {
    setChatMessages(prev => [...prev, msg]);
    // After assistant message that may include trades, refresh portfolio
    if (msg.role === 'assistant') {
      setTimeout(() => {
        loadPortfolio();
        loadHistory();
        loadWatchlist();
      }, 500);
    }
  }, [loadPortfolio, loadHistory, loadWatchlist]);

  // Derive live portfolio value from prices
  const liveEquity = portfolio.positions.reduce((sum, pos) => {
    const livePrice = prices[pos.ticker]?.price ?? pos.current_price;
    return sum + pos.quantity * livePrice;
  }, 0);
  const liveTotalValue = portfolio.cash_balance + liveEquity;

  // Inject live prices into positions for table
  const livePositions = portfolio.positions.map(pos => {
    const livePrice = prices[pos.ticker]?.price ?? pos.current_price;
    const pnl = (livePrice - pos.avg_cost) * pos.quantity;
    const pnlPct = pos.avg_cost > 0 ? ((livePrice - pos.avg_cost) / pos.avg_cost) * 100 : 0;
    return { ...pos, current_price: livePrice, unrealized_pnl: pnl, pnl_pct: pnlPct };
  });

  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: '100vh', overflow: 'hidden', backgroundColor: '#0d1117' }}>
      <Header
        status={status}
        totalValue={liveTotalValue}
        cashBalance={portfolio.cash_balance}
      />

      {/* Main content area */}
      <div style={{ flex: 1, display: 'flex', overflow: 'hidden' }}>
        {/* Left: Watchlist */}
        <Watchlist
          items={watchlist}
          prices={prices}
          sparklines={sparklines}
          openPrices={openPrices}
          selectedTicker={selectedTicker}
          onSelect={setSelectedTicker}
          onRefresh={loadWatchlist}
        />

        {/* Center: Main workspace */}
        <div style={{ flex: 1, display: 'flex', flexDirection: 'column', overflow: 'hidden', minWidth: 0 }}>
          {/* Trade bar */}
          <TradeBar onTradeComplete={handleTradeComplete} />

          {/* Main chart */}
          <div style={{ height: '260px', flexShrink: 0, borderBottom: '1px solid #21262d' }}>
            <MainChart ticker={selectedTicker} prices={prices} />
          </div>

          {/* Heatmap + P&L row */}
          <div style={{ height: '180px', display: 'flex', flexShrink: 0, borderBottom: '1px solid #21262d' }}>
            <div style={{ flex: 1, borderRight: '1px solid #21262d', overflow: 'hidden' }}>
              <PortfolioHeatmap positions={livePositions} />
            </div>
            <div style={{ flex: 1, overflow: 'hidden' }}>
              <PnLChart snapshots={snapshots} />
            </div>
          </div>

          {/* Positions table */}
          <div style={{ flex: 1, overflow: 'hidden' }}>
            <PositionsTable positions={livePositions} />
          </div>
        </div>

        {/* Right: Chat */}
        <ChatPanel
          messages={chatMessages}
          onNewMessage={handleNewMessage}
        />
      </div>
    </div>
  );
}
