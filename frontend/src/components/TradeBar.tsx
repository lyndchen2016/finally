'use client';
import { useState } from 'react';

interface TradeBarProps {
  onTradeComplete: () => void;
}

export default function TradeBar({ onTradeComplete }: TradeBarProps) {
  const [ticker, setTicker] = useState('');
  const [quantity, setQuantity] = useState('');
  const [status, setStatus] = useState<{ type: 'success' | 'error'; msg: string } | null>(null);
  const [loading, setLoading] = useState(false);

  const executeTrade = async (side: 'buy' | 'sell') => {
    const t = ticker.trim().toUpperCase();
    const q = parseFloat(quantity);
    if (!t || !q || q <= 0) {
      setStatus({ type: 'error', msg: 'Enter ticker and valid quantity' });
      return;
    }

    setLoading(true);
    setStatus(null);

    try {
      const res = await fetch('/api/portfolio/trade', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ticker: t, quantity: q, side }),
      });
      const data = await res.json();
      if (!res.ok) {
        setStatus({ type: 'error', msg: data.detail || 'Trade failed' });
      } else {
        const price = data.price ?? data.executed_price ?? 0;
        setStatus({
          type: 'success',
          msg: `${side.toUpperCase()} ${q} ${t} @ $${price.toFixed(2)}`,
        });
        setTicker('');
        setQuantity('');
        onTradeComplete();
        setTimeout(() => setStatus(null), 4000);
      }
    } catch {
      setStatus({ type: 'error', msg: 'Network error' });
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      style={{
        backgroundColor: '#0f1923',
        borderBottom: '1px solid #21262d',
        padding: '6px 12px',
        display: 'flex',
        alignItems: 'center',
        gap: '8px',
        flexShrink: 0,
      }}
    >
      <span style={{ fontFamily: "'Barlow Condensed', sans-serif", fontSize: '11px', fontWeight: 700, color: '#6e7681', letterSpacing: '0.08em', flexShrink: 0 }}>
        TRADE
      </span>

      <input
        value={ticker}
        onChange={e => setTicker(e.target.value.toUpperCase())}
        placeholder="TICKER"
        maxLength={10}
        style={{
          width: '80px',
          backgroundColor: '#0d1117',
          border: '1px solid #21262d',
          borderRadius: '3px',
          color: '#c9d1d9',
          padding: '3px 6px',
          fontSize: '12px',
          fontFamily: "'IBM Plex Mono', monospace",
          outline: 'none',
        }}
      />

      <input
        value={quantity}
        onChange={e => setQuantity(e.target.value)}
        placeholder="QTY"
        type="number"
        min="0"
        step="1"
        style={{
          width: '70px',
          backgroundColor: '#0d1117',
          border: '1px solid #21262d',
          borderRadius: '3px',
          color: '#c9d1d9',
          padding: '3px 6px',
          fontSize: '12px',
          fontFamily: "'IBM Plex Mono', monospace",
          outline: 'none',
        }}
      />

      <button
        onClick={() => executeTrade('buy')}
        disabled={loading}
        style={{
          backgroundColor: '#753991',
          border: 'none',
          borderRadius: '3px',
          color: '#ffffff',
          padding: '4px 14px',
          fontSize: '12px',
          fontFamily: "'Barlow Condensed', sans-serif",
          fontWeight: 700,
          letterSpacing: '0.05em',
          cursor: loading ? 'not-allowed' : 'pointer',
          opacity: loading ? 0.6 : 1,
        }}
      >
        BUY
      </button>

      <button
        onClick={() => executeTrade('sell')}
        disabled={loading}
        style={{
          backgroundColor: '#f85149',
          border: 'none',
          borderRadius: '3px',
          color: '#ffffff',
          padding: '4px 14px',
          fontSize: '12px',
          fontFamily: "'Barlow Condensed', sans-serif",
          fontWeight: 700,
          letterSpacing: '0.05em',
          cursor: loading ? 'not-allowed' : 'pointer',
          opacity: loading ? 0.6 : 1,
        }}
      >
        SELL
      </button>

      {status && (
        <span
          style={{
            fontFamily: "'IBM Plex Mono', monospace",
            fontSize: '11px',
            color: status.type === 'success' ? '#2ea043' : '#f85149',
            marginLeft: '4px',
          }}
        >
          {status.msg}
        </span>
      )}
    </div>
  );
}
