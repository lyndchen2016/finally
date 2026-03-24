'use client';
import { Treemap, ResponsiveContainer, Tooltip } from 'recharts';
import type { Position } from '@/types';

interface PortfolioHeatmapProps {
  positions: Position[];
}

function pnlColor(pnl: number): string {
  if (pnl > 5) return '#1a7f37';
  if (pnl > 2) return '#2ea043';
  if (pnl > 0) return '#3fb950';
  if (pnl < -5) return '#b91c1c';
  if (pnl < -2) return '#dc2626';
  if (pnl < 0) return '#f85149';
  return '#30363d';
}

interface TreemapContentProps {
  x?: number;
  y?: number;
  width?: number;
  height?: number;
  ticker?: string;
  pnl_pct?: number;
}

function CustomContent(props: TreemapContentProps) {
  const { x = 0, y = 0, width = 0, height = 0, ticker, pnl_pct } = props;
  const color = pnlColor(pnl_pct ?? 0);
  const isUp = (pnl_pct ?? 0) >= 0;

  if (width < 30 || height < 20) return null;

  return (
    <g>
      <rect x={x + 1} y={y + 1} width={width - 2} height={height - 2} fill={color} rx={2} />
      {width > 45 && height > 28 && (
        <>
          <text
            x={x + width / 2}
            y={y + height / 2 - 6}
            textAnchor="middle"
            fill="#ffffff"
            fontSize={Math.min(13, width / 4)}
            fontFamily="'IBM Plex Mono', monospace"
            fontWeight="600"
          >
            {ticker}
          </text>
          <text
            x={x + width / 2}
            y={y + height / 2 + 8}
            textAnchor="middle"
            fill="rgba(255,255,255,0.8)"
            fontSize={Math.min(10, width / 5)}
            fontFamily="'IBM Plex Mono', monospace"
          >
            {isUp ? '+' : ''}{(pnl_pct ?? 0).toFixed(2)}%
          </text>
        </>
      )}
    </g>
  );
}

export default function PortfolioHeatmap({ positions }: PortfolioHeatmapProps) {
  const activePositions = positions.filter(p => p.quantity > 0);

  const data = activePositions.map(p => ({
    name: p.ticker,
    size: p.quantity * p.current_price,
    ticker: p.ticker,
    pnl_pct: p.pnl_pct,
  }));

  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: '100%' }}>
      <div style={{ padding: '4px 10px', borderBottom: '1px solid #21262d', flexShrink: 0 }}>
        <span style={{ fontFamily: "'Barlow Condensed', sans-serif", fontSize: '12px', fontWeight: 700, color: '#6e7681', letterSpacing: '0.08em' }}>
          PORTFOLIO HEATMAP
        </span>
      </div>
      <div style={{ flex: 1 }}>
        {data.length === 0 ? (
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', height: '100%', color: '#6e7681', fontSize: '12px', fontFamily: "'Barlow Condensed', sans-serif" }}>
            No positions
          </div>
        ) : (
          <ResponsiveContainer width="100%" height="100%">
            <Treemap
              data={data}
              dataKey="size"
              // eslint-disable-next-line @typescript-eslint/no-explicit-any
              content={<CustomContent {...({} as any)} />}
            >
              <Tooltip
                contentStyle={{
                  backgroundColor: '#0f1923',
                  border: '1px solid #21262d',
                  borderRadius: '4px',
                  fontFamily: "'IBM Plex Mono', monospace",
                  fontSize: '12px',
                }}
                // eslint-disable-next-line @typescript-eslint/no-explicit-any
                formatter={(value: any, name: any) => [`$${Number(value).toFixed(2)}`, name]}
              />
            </Treemap>
          </ResponsiveContainer>
        )}
      </div>
    </div>
  );
}
