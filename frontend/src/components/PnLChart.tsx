'use client';
import {
  ResponsiveContainer,
  LineChart,
  Line,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
} from 'recharts';
import type { Snapshot } from '@/types';

interface PnLChartProps {
  snapshots: Snapshot[];
}

function formatTime(iso: string): string {
  const d = new Date(iso);
  return d.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', hour12: false });
}

function formatValue(v: number): string {
  return `$${v.toFixed(0)}`;
}

export default function PnLChart({ snapshots }: PnLChartProps) {
  const data = snapshots.map(s => ({
    time: formatTime(s.recorded_at),
    value: s.total_value,
  }));

  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: '100%' }}>
      <div style={{ padding: '4px 10px', borderBottom: '1px solid #21262d', flexShrink: 0 }}>
        <span style={{ fontFamily: "'Barlow Condensed', sans-serif", fontSize: '12px', fontWeight: 700, color: '#6e7681', letterSpacing: '0.08em' }}>
          P&L CHART
        </span>
      </div>
      <div style={{ flex: 1, padding: '4px 0' }}>
        {data.length === 0 ? (
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', height: '100%', color: '#6e7681', fontSize: '12px', fontFamily: "'Barlow Condensed', sans-serif" }}>
            No data yet
          </div>
        ) : (
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={data} margin={{ top: 4, right: 12, left: 4, bottom: 4 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#1e2830" />
              <XAxis
                dataKey="time"
                tick={{ fill: '#6e7681', fontSize: 10, fontFamily: "'IBM Plex Mono', monospace" }}
                tickLine={false}
                axisLine={{ stroke: '#21262d' }}
                interval="preserveStartEnd"
              />
              <YAxis
                tick={{ fill: '#6e7681', fontSize: 10, fontFamily: "'IBM Plex Mono', monospace" }}
                tickLine={false}
                axisLine={false}
                tickFormatter={formatValue}
                width={60}
              />
              <Tooltip
                contentStyle={{
                  backgroundColor: '#0f1923',
                  border: '1px solid #21262d',
                  borderRadius: '4px',
                  color: '#c9d1d9',
                  fontFamily: "'IBM Plex Mono', monospace",
                  fontSize: '12px',
                }}
                labelStyle={{ color: '#6e7681' }}
                // eslint-disable-next-line @typescript-eslint/no-explicit-any
                formatter={(value: any) => [`$${Number(value).toFixed(2)}`, 'Portfolio']}
              />
              <Line
                type="monotone"
                dataKey="value"
                stroke="#ecad0a"
                strokeWidth={2}
                dot={false}
                activeDot={{ r: 3, fill: '#ecad0a' }}
              />
            </LineChart>
          </ResponsiveContainer>
        )}
      </div>
    </div>
  );
}
