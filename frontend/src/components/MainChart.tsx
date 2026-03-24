'use client';
import { useEffect, useRef } from 'react';
import type { PriceMap } from '@/hooks/usePriceStream';

interface MainChartProps {
  ticker: string | null;
  prices: PriceMap;
}

export default function MainChart({ ticker, prices }: MainChartProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const chartRef = useRef<any>(null);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const seriesRef = useRef<any>(null);
  const lastTimeRef = useRef<number>(0);

  useEffect(() => {
    if (!containerRef.current) return;

    let chart: ReturnType<typeof import('lightweight-charts').createChart> | null = null;

    const initChart = async () => {
      const { createChart, LineStyle } = await import('lightweight-charts');

      chart = createChart(containerRef.current!, {
        layout: {
          background: { color: '#0d1117' },
          textColor: '#6e7681',
        },
        grid: {
          vertLines: { color: '#1e2830', style: LineStyle.Dotted },
          horzLines: { color: '#1e2830', style: LineStyle.Dotted },
        },
        crosshair: {
          vertLine: { color: '#30363d' },
          horzLine: { color: '#30363d' },
        },
        rightPriceScale: {
          borderColor: '#21262d',
        },
        timeScale: {
          borderColor: '#21262d',
          timeVisible: true,
          secondsVisible: true,
        },
        width: containerRef.current!.clientWidth,
        height: containerRef.current!.clientHeight,
      });

      const series = chart.addSeries(
        (await import('lightweight-charts')).LineSeries,
        {
          color: '#209dd7',
          lineWidth: 2,
          priceLineVisible: false,
          lastValueVisible: true,
        }
      );

      chartRef.current = chart;
      seriesRef.current = series;

      const resizeObserver = new ResizeObserver(entries => {
        for (const entry of entries) {
          chart?.applyOptions({
            width: entry.contentRect.width,
            height: entry.contentRect.height,
          });
        }
      });
      resizeObserver.observe(containerRef.current!);

      return () => {
        resizeObserver.disconnect();
        chart?.remove();
        chartRef.current = null;
        seriesRef.current = null;
      };
    };

    const cleanup = initChart();
    return () => {
      cleanup.then(fn => fn && fn());
    };
  }, []);

  useEffect(() => {
    if (!ticker || !seriesRef.current) return;

    seriesRef.current.setData([]);
    lastTimeRef.current = 0;

    fetch(`/api/prices/history/${ticker}`)
      .then(r => r.json())
      .then((data: { ticker: string; prices: { price: number; timestamp: string }[] }) => {
        if (!seriesRef.current) return;
        const points = data.prices.map((p: { price: number; timestamp: string }) => ({
          time: Math.floor(new Date(p.timestamp).getTime() / 1000) as unknown as import('lightweight-charts').Time,
          value: p.price,
        }));
        if (points.length > 0) {
          seriesRef.current.setData(points);
          lastTimeRef.current = points[points.length - 1].time as number;
          chartRef.current?.timeScale().fitContent();
        }
      })
      .catch(() => {});
  }, [ticker]);

  useEffect(() => {
    if (!ticker || !seriesRef.current) return;
    const update = prices[ticker];
    if (!update) return;

    const t = Math.floor(update.timestamp);
    if (t > lastTimeRef.current) {
      seriesRef.current.update({
        time: t as unknown as import('lightweight-charts').Time,
        value: update.price,
      });
      lastTimeRef.current = t;
    }
  }, [ticker, prices]);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: '100%' }}>
      <div
        style={{
          padding: '4px 10px',
          borderBottom: '1px solid #21262d',
          display: 'flex',
          alignItems: 'center',
          gap: '10px',
          flexShrink: 0,
        }}
      >
        <span style={{ fontFamily: "'IBM Plex Mono', monospace", fontSize: '13px', fontWeight: 600, color: '#ecad0a' }}>
          {ticker || 'SELECT A TICKER'}
        </span>
        {ticker && prices[ticker] && (
          <>
            <span style={{ fontFamily: "'IBM Plex Mono', monospace", fontSize: '13px', color: '#c9d1d9' }}>
              {prices[ticker].price.toFixed(2)}
            </span>
            <span
              style={{
                fontFamily: "'IBM Plex Mono', monospace",
                fontSize: '12px',
                color: prices[ticker].direction === 'up' ? '#2ea043' : prices[ticker].direction === 'down' ? '#f85149' : '#6e7681',
              }}
            >
              {prices[ticker].direction === 'up' ? '+' : ''}{prices[ticker].change.toFixed(2)} ({prices[ticker].change_percent.toFixed(2)}%)
            </span>
          </>
        )}
      </div>
      <div ref={containerRef} style={{ flex: 1 }} />
    </div>
  );
}
