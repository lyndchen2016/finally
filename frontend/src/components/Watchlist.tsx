'use client';
import { useEffect, useRef, useState } from 'react';
import type { WatchlistItem } from '@/types';
import type { PriceMap, SparklineMap } from '@/hooks/usePriceStream';

interface WatchlistProps {
  items: WatchlistItem[];
  prices: PriceMap;
  sparklines: SparklineMap;
  openPrices: Record<string, number>;
  selectedTicker: string | null;
  onSelect: (ticker: string) => void;
  onRefresh: () => void;
}

function Sparkline({ data }: { data: number[] }) {
  if (data.length < 2) return <div style={{ width: 60, height: 20 }} />;

  const min = Math.min(...data);
  const max = Math.max(...data);
  const range = max - min || 1;
  const w = 60;
  const h = 20;

  const points = data
    .map((p, i) => {
      const x = (i / (data.length - 1)) * w;
      const y = h - ((p - min) / range) * h;
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(' ');

  const lastTwo = data.slice(-2);
  const trend = lastTwo.length > 1 && lastTwo[1] >= lastTwo[0];
  const color = trend ? '#2ea043' : '#f85149';

  return (
    <svg width={w} height={h} style={{ flexShrink: 0 }}>
      <polyline
        points={points}
        fill="none"
        stroke={color}
        strokeWidth="1.2"
        strokeLinejoin="round"
        strokeLinecap="round"
      />
    </svg>
  );
}

function WatchlistRow({
  item,
  price,
  sparklineData,
  openPrice,
  isSelected,
  onSelect,
  onRemove,
}: {
  item: WatchlistItem;
  price: number | null;
  sparklineData: number[];
  openPrice: number | null;
  isSelected: boolean;
  onSelect: () => void;
  onRemove: () => void;
}) {
  const [flashClass, setFlashClass] = useState('');
  const prevPriceRef = useRef<number | null>(null);
  const [isHovered, setIsHovered] = useState(false);

  useEffect(() => {
    if (price === null) return;
    const prev = prevPriceRef.current;
    if (prev !== null && prev !== price) {
      const cls = price > prev ? 'flash-up' : 'flash-down';
      setFlashClass(cls);
      const timer = setTimeout(() => setFlashClass(''), 600);
      return () => clearTimeout(timer);
    }
    prevPriceRef.current = price;
  }, [price]);

  useEffect(() => {
    if (price !== null) prevPriceRef.current = price;
  }, [price]);

  const dailyChangePct =
    openPrice && price ? ((price - openPrice) / openPrice) * 100 : null;
  const isUp = dailyChangePct !== null && dailyChangePct >= 0;

  return (
    <div
      className={flashClass}
      onClick={onSelect}
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => setIsHovered(false)}
      style={{
        display: 'flex',
        alignItems: 'center',
        gap: '6px',
        padding: '4px 8px',
        cursor: 'pointer',
        borderLeft: isSelected ? '2px solid #ecad0a' : '2px solid transparent',
        backgroundColor: isSelected ? 'rgba(236, 173, 10, 0.05)' : 'transparent',
        transition: 'background-color 0.15s',
        minHeight: '32px',
        position: 'relative',
      }}
    >
      <span
        style={{
          fontFamily: "'IBM Plex Mono', monospace",
          fontSize: '12px',
          fontWeight: 600,
          color: isSelected ? '#ecad0a' : '#c9d1d9',
          width: '48px',
          flexShrink: 0,
        }}
      >
        {item.ticker}
      </span>

      <span
        style={{
          fontFamily: "'IBM Plex Mono', monospace",
          fontSize: '12px',
          color: '#c9d1d9',
          width: '54px',
          textAlign: 'right',
          flexShrink: 0,
        }}
      >
        {price !== null ? price.toFixed(2) : '---'}
      </span>

      <span
        style={{
          fontFamily: "'IBM Plex Mono', monospace",
          fontSize: '11px',
          color: dailyChangePct === null ? '#6e7681' : isUp ? '#2ea043' : '#f85149',
          width: '52px',
          textAlign: 'right',
          flexShrink: 0,
        }}
      >
        {dailyChangePct !== null
          ? `${isUp ? '+' : ''}${dailyChangePct.toFixed(2)}%`
          : '---'}
      </span>

      <div style={{ flex: 1 }} />

      <Sparkline data={sparklineData} />

      {isHovered && (
        <button
          onClick={e => {
            e.stopPropagation();
            onRemove();
          }}
          style={{
            position: 'absolute',
            right: '4px',
            top: '50%',
            transform: 'translateY(-50%)',
            background: 'rgba(248, 81, 73, 0.2)',
            border: '1px solid #f85149',
            borderRadius: '3px',
            color: '#f85149',
            cursor: 'pointer',
            fontSize: '10px',
            padding: '1px 4px',
            lineHeight: 1,
          }}
        >
          x
        </button>
      )}
    </div>
  );
}

export default function Watchlist({
  items,
  prices,
  sparklines,
  openPrices,
  selectedTicker,
  onSelect,
  onRefresh,
}: WatchlistProps) {
  const [addInput, setAddInput] = useState('');
  const [adding, setAdding] = useState(false);
  const [error, setError] = useState('');

  const handleAdd = async () => {
    const ticker = addInput.trim().toUpperCase();
    if (!ticker) return;
    setAdding(true);
    setError('');
    try {
      const res = await fetch('/api/watchlist', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ticker }),
      });
      if (!res.ok) {
        const data = await res.json();
        setError(data.detail || 'Failed to add');
      } else {
        setAddInput('');
        onRefresh();
      }
    } catch {
      setError('Network error');
    } finally {
      setAdding(false);
    }
  };

  const handleRemove = async (ticker: string) => {
    try {
      await fetch(`/api/watchlist/${ticker}`, { method: 'DELETE' });
      onRefresh();
    } catch {
      // ignore
    }
  };

  return (
    <div
      style={{
        width: '280px',
        flexShrink: 0,
        backgroundColor: '#0f1923',
        borderRight: '1px solid #21262d',
        display: 'flex',
        flexDirection: 'column',
        overflow: 'hidden',
      }}
    >
      <div
        style={{
          padding: '6px 8px',
          borderBottom: '1px solid #21262d',
          display: 'flex',
          alignItems: 'center',
          gap: '8px',
        }}
      >
        <span style={{ fontFamily: "'Barlow Condensed', sans-serif", fontSize: '12px', fontWeight: 700, color: '#6e7681', letterSpacing: '0.08em' }}>
          WATCHLIST
        </span>
        <div style={{ flex: 1 }} />
        <span style={{ fontFamily: "'Barlow Condensed', sans-serif", fontSize: '10px', color: '#6e7681' }}>PRICE</span>
        <span style={{ fontFamily: "'Barlow Condensed', sans-serif", fontSize: '10px', color: '#6e7681', marginLeft: '28px' }}>DAY%</span>
      </div>

      <div style={{ flex: 1, overflowY: 'auto' }}>
        {items.map(item => (
          <WatchlistRow
            key={item.ticker}
            item={item}
            price={prices[item.ticker]?.price ?? item.price}
            sparklineData={sparklines[item.ticker] || []}
            openPrice={openPrices[item.ticker] ?? null}
            isSelected={selectedTicker === item.ticker}
            onSelect={() => onSelect(item.ticker)}
            onRemove={() => handleRemove(item.ticker)}
          />
        ))}
      </div>

      <div
        style={{
          padding: '6px 8px',
          borderTop: '1px solid #21262d',
        }}
      >
        {error && (
          <div style={{ color: '#f85149', fontSize: '11px', marginBottom: '4px', fontFamily: "'IBM Plex Mono', monospace" }}>
            {error}
          </div>
        )}
        <div style={{ display: 'flex', gap: '4px' }}>
          <input
            value={addInput}
            onChange={e => setAddInput(e.target.value.toUpperCase())}
            onKeyDown={e => e.key === 'Enter' && handleAdd()}
            placeholder="Add ticker..."
            maxLength={10}
            style={{
              flex: 1,
              backgroundColor: '#0d1117',
              border: '1px solid #21262d',
              borderRadius: '3px',
              color: '#c9d1d9',
              padding: '4px 6px',
              fontSize: '12px',
              fontFamily: "'IBM Plex Mono', monospace",
              outline: 'none',
            }}
          />
          <button
            onClick={handleAdd}
            disabled={adding}
            style={{
              backgroundColor: '#21262d',
              border: '1px solid #30363d',
              borderRadius: '3px',
              color: '#c9d1d9',
              padding: '4px 8px',
              fontSize: '12px',
              cursor: 'pointer',
              fontFamily: "'Barlow Condensed', sans-serif",
            }}
          >
            ADD
          </button>
        </div>
      </div>
    </div>
  );
}
