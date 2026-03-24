'use client';
import type { ConnectionStatus } from '@/hooks/usePriceStream';

interface HeaderProps {
  status: ConnectionStatus;
  totalValue: number;
  cashBalance: number;
}

const statusColors: Record<ConnectionStatus, string> = {
  connected: '#2ea043',
  reconnecting: '#ecad0a',
  disconnected: '#f85149',
};

const statusLabels: Record<ConnectionStatus, string> = {
  connected: 'LIVE',
  reconnecting: 'RECONNECTING',
  disconnected: 'DISCONNECTED',
};

export default function Header({ status, totalValue, cashBalance }: HeaderProps) {
  const dotColor = statusColors[status];
  const isPulsing = status === 'reconnecting';

  return (
    <header
      style={{
        backgroundColor: '#0f1923',
        borderBottom: '1px solid #21262d',
        height: '40px',
        display: 'flex',
        alignItems: 'center',
        padding: '0 16px',
        gap: '16px',
        flexShrink: 0,
      }}
    >
      <span
        style={{
          color: '#ecad0a',
          fontFamily: "'Barlow Condensed', sans-serif",
          fontWeight: 700,
          fontSize: '18px',
          letterSpacing: '0.1em',
        }}
      >
        FINALLY
      </span>

      <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
        <div
          className={isPulsing ? 'pulse-dot' : ''}
          style={{
            width: '8px',
            height: '8px',
            borderRadius: '50%',
            backgroundColor: dotColor,
            flexShrink: 0,
          }}
        />
        <span style={{ color: '#6e7681', fontSize: '11px', fontFamily: "'IBM Plex Mono', monospace" }}>
          {statusLabels[status]}
        </span>
      </div>

      <div style={{ flex: 1 }} />

      <div style={{ display: 'flex', gap: '24px', alignItems: 'center' }}>
        <div style={{ textAlign: 'right' }}>
          <span style={{ color: '#6e7681', fontSize: '11px', fontFamily: "'Barlow Condensed', sans-serif", marginRight: '6px' }}>
            PORTFOLIO
          </span>
          <span style={{ color: '#c9d1d9', fontSize: '14px', fontFamily: "'IBM Plex Mono', monospace", fontWeight: 600 }}>
            ${totalValue.toFixed(2)}
          </span>
        </div>
        <div style={{ width: '1px', height: '20px', backgroundColor: '#21262d' }} />
        <div style={{ textAlign: 'right' }}>
          <span style={{ color: '#6e7681', fontSize: '11px', fontFamily: "'Barlow Condensed', sans-serif", marginRight: '6px' }}>
            CASH
          </span>
          <span style={{ color: '#ecad0a', fontSize: '14px', fontFamily: "'IBM Plex Mono', monospace", fontWeight: 600 }}>
            ${cashBalance.toFixed(2)}
          </span>
        </div>
      </div>
    </header>
  );
}
