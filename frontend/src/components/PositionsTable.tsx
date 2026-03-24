'use client';
import type { Position } from '@/types';

interface PositionsTableProps {
  positions: Position[];
}

const th: React.CSSProperties = {
  fontFamily: "'Barlow Condensed', sans-serif",
  fontSize: '11px',
  fontWeight: 700,
  color: '#6e7681',
  letterSpacing: '0.06em',
  padding: '4px 8px',
  textAlign: 'right',
  borderBottom: '1px solid #21262d',
  whiteSpace: 'nowrap',
};

const thLeft: React.CSSProperties = { ...th, textAlign: 'left' };

const td: React.CSSProperties = {
  fontFamily: "'IBM Plex Mono', monospace",
  fontSize: '12px',
  color: '#c9d1d9',
  padding: '3px 8px',
  textAlign: 'right',
  borderBottom: '1px solid rgba(33,38,45,0.5)',
  whiteSpace: 'nowrap',
};

const tdLeft: React.CSSProperties = { ...td, textAlign: 'left', fontWeight: 600 };

export default function PositionsTable({ positions }: PositionsTableProps) {
  const visiblePositions = positions.filter(p => p.quantity > 0);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: '100%' }}>
      <div style={{ padding: '4px 10px', borderBottom: '1px solid #21262d', flexShrink: 0 }}>
        <span style={{ fontFamily: "'Barlow Condensed', sans-serif", fontSize: '12px', fontWeight: 700, color: '#6e7681', letterSpacing: '0.08em' }}>
          POSITIONS
        </span>
      </div>
      <div style={{ flex: 1, overflowY: 'auto' }}>
        {visiblePositions.length === 0 ? (
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', height: '60px', color: '#6e7681', fontSize: '12px', fontFamily: "'Barlow Condensed', sans-serif" }}>
            No open positions
          </div>
        ) : (
          <table style={{ width: '100%', borderCollapse: 'collapse' }}>
            <thead>
              <tr>
                <th style={thLeft}>TICKER</th>
                <th style={th}>QTY</th>
                <th style={th}>AVG COST</th>
                <th style={th}>PRICE</th>
                <th style={th}>P&L $</th>
                <th style={th}>P&L %</th>
              </tr>
            </thead>
            <tbody>
              {visiblePositions.map(pos => {
                const isUp = pos.unrealized_pnl >= 0;
                const pnlColor = isUp ? '#2ea043' : '#f85149';
                return (
                  <tr key={pos.ticker}>
                    <td style={{ ...tdLeft, color: '#ecad0a' }}>{pos.ticker}</td>
                    <td style={td}>{pos.quantity.toFixed(pos.quantity % 1 === 0 ? 0 : 2)}</td>
                    <td style={td}>{pos.avg_cost.toFixed(2)}</td>
                    <td style={td}>{pos.current_price.toFixed(2)}</td>
                    <td style={{ ...td, color: pnlColor }}>
                      {isUp ? '+' : ''}{pos.unrealized_pnl.toFixed(2)}
                    </td>
                    <td style={{ ...td, color: pnlColor }}>
                      {isUp ? '+' : ''}{pos.pnl_pct.toFixed(2)}%
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}
