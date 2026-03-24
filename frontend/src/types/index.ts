export interface PriceUpdate {
  ticker: string;
  price: number;
  previous_price: number;
  timestamp: number;
  change: number;
  change_percent: number;
  direction: 'up' | 'down' | 'flat';
}

export interface WatchlistItem {
  ticker: string;
  added_at: string;
  price: number | null;
  previous_price: number | null;
  change_direction: string | null;
  change_percent: number | null;
}

export interface Position {
  ticker: string;
  quantity: number;
  avg_cost: number;
  current_price: number;
  unrealized_pnl: number;
  pnl_pct: number;
}

export interface Portfolio {
  cash_balance: number;
  equity_value: number;
  total_value: number;
  positions: Position[];
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  actions: { trades: TradeAction[]; watchlist_changes: WatchlistChangeAction[] } | null;
  created_at: string;
}

export interface TradeAction {
  ticker: string;
  side: string;
  quantity: number;
  price?: number;
  error?: string;
}

export interface WatchlistChangeAction {
  ticker: string;
  action: string;
  success?: boolean;
  error?: string;
}

export interface PricePoint {
  price: number;
  timestamp: string;
}

export interface Snapshot {
  total_value: number;
  recorded_at: string;
}
