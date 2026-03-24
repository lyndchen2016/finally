'use client';
import { useEffect, useRef, useState, useCallback } from 'react';
import type { PriceUpdate } from '@/types';

export type ConnectionStatus = 'connected' | 'reconnecting' | 'disconnected';
export type PriceMap = Record<string, PriceUpdate>;
export type SparklineMap = Record<string, number[]>;

const MAX_SPARKLINE_POINTS = 60;

export function usePriceStream() {
  const [prices, setPrices] = useState<PriceMap>({});
  const [sparklines, setSparklines] = useState<SparklineMap>({});
  const [openPrices, setOpenPrices] = useState<Record<string, number>>({});
  const [status, setStatus] = useState<ConnectionStatus>('disconnected');
  const esRef = useRef<EventSource | null>(null);
  const reconnectTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const connect = useCallback(() => {
    if (esRef.current) esRef.current.close();
    setStatus('reconnecting');
    const es = new EventSource('/api/stream/prices');
    esRef.current = es;

    es.onopen = () => setStatus('connected');
    es.onerror = () => {
      setStatus('reconnecting');
      es.close();
      reconnectTimer.current = setTimeout(connect, 3000);
    };
    es.onmessage = (event: MessageEvent) => {
      const batch: Record<string, PriceUpdate> = JSON.parse(event.data);
      setPrices(prev => ({ ...prev, ...batch }));
      setOpenPrices(prev => {
        const next = { ...prev };
        for (const [t, u] of Object.entries(batch)) {
          if (!(t in next)) next[t] = u.price;
        }
        return next;
      });
      setSparklines(prev => {
        const next = { ...prev };
        for (const [t, u] of Object.entries(batch)) {
          const existing = next[t] || [];
          next[t] = [...existing, u.price].slice(-MAX_SPARKLINE_POINTS);
        }
        return next;
      });
    };
  }, []);

  useEffect(() => {
    connect();
    return () => {
      esRef.current?.close();
      if (reconnectTimer.current) clearTimeout(reconnectTimer.current);
    };
  }, [connect]);

  return { prices, sparklines, openPrices, status };
}
