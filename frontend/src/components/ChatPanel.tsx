'use client';
import { useState, useRef, useEffect } from 'react';
import type { ChatMessage, TradeAction, WatchlistChangeAction } from '@/types';

interface ChatPanelProps {
  messages: ChatMessage[];
  onNewMessage: (msg: ChatMessage) => void;
}

function TradesBadge({ trades }: { trades: TradeAction[] }) {
  if (!trades || trades.length === 0) return null;
  return (
    <div style={{ marginTop: '6px', display: 'flex', flexDirection: 'column', gap: '3px' }}>
      {trades.map((t, i) => (
        <div
          key={i}
          style={{
            backgroundColor: t.error ? 'rgba(248,81,73,0.1)' : 'rgba(46,160,67,0.1)',
            border: `1px solid ${t.error ? '#f85149' : '#2ea043'}`,
            borderRadius: '3px',
            padding: '2px 6px',
            fontSize: '11px',
            fontFamily: "'IBM Plex Mono', monospace",
            color: t.error ? '#f85149' : '#2ea043',
          }}
        >
          {t.error
            ? `FAILED: ${t.side?.toUpperCase()} ${t.quantity} ${t.ticker} — ${t.error}`
            : `${t.side?.toUpperCase()} ${t.quantity} ${t.ticker}${t.price ? ` @ $${t.price.toFixed(2)}` : ''}`}
        </div>
      ))}
    </div>
  );
}

function WatchlistBadge({ changes }: { changes: WatchlistChangeAction[] }) {
  if (!changes || changes.length === 0) return null;
  return (
    <div style={{ marginTop: '4px', display: 'flex', flexWrap: 'wrap', gap: '3px' }}>
      {changes.map((c, i) => (
        <div
          key={i}
          style={{
            backgroundColor: 'rgba(32,157,215,0.1)',
            border: '1px solid #209dd7',
            borderRadius: '3px',
            padding: '2px 6px',
            fontSize: '11px',
            fontFamily: "'IBM Plex Mono', monospace",
            color: '#209dd7',
          }}
        >
          {c.action?.toUpperCase()} {c.ticker}
        </div>
      ))}
    </div>
  );
}

function MessageBubble({ msg }: { msg: ChatMessage }) {
  const isUser = msg.role === 'user';
  return (
    <div
      style={{
        display: 'flex',
        justifyContent: isUser ? 'flex-end' : 'flex-start',
        marginBottom: '10px',
        padding: '0 8px',
      }}
    >
      <div
        style={{
          maxWidth: '90%',
          backgroundColor: isUser ? 'rgba(32,157,215,0.15)' : '#0f1923',
          border: `1px solid ${isUser ? '#209dd7' : '#21262d'}`,
          borderRadius: '6px',
          padding: '8px 10px',
        }}
      >
        <div
          style={{
            fontSize: '12px',
            fontFamily: "'Barlow Condensed', sans-serif",
            color: '#c9d1d9',
            lineHeight: 1.5,
            whiteSpace: 'pre-wrap',
            wordBreak: 'break-word',
          }}
        >
          {msg.content}
        </div>
        {msg.actions && (
          <>
            <TradesBadge trades={msg.actions.trades} />
            <WatchlistBadge changes={msg.actions.watchlist_changes} />
          </>
        )}
        <div
          style={{
            marginTop: '4px',
            fontSize: '10px',
            fontFamily: "'IBM Plex Mono', monospace",
            color: '#6e7681',
            textAlign: isUser ? 'right' : 'left',
          }}
        >
          {new Date(msg.created_at).toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', hour12: false })}
        </div>
      </div>
    </div>
  );
}

export default function ChatPanel({ messages, onNewMessage }: ChatPanelProps) {
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const bottomRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, loading]);

  const sendMessage = async () => {
    const content = input.trim();
    if (!content || loading) return;
    setInput('');
    setLoading(true);

    const userMsg: ChatMessage = {
      id: Date.now().toString(),
      role: 'user',
      content,
      actions: null,
      created_at: new Date().toISOString(),
    };
    onNewMessage(userMsg);

    try {
      const res = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ message: content }),
      });
      const data = await res.json();
      const assistantMsg: ChatMessage = {
        id: data.id || (Date.now() + 1).toString(),
        role: 'assistant',
        content: data.content || data.message || '',
        actions: data.actions || null,
        created_at: data.created_at || new Date().toISOString(),
      };
      onNewMessage(assistantMsg);
    } catch {
      onNewMessage({
        id: (Date.now() + 1).toString(),
        role: 'assistant',
        content: 'Sorry, I encountered an error. Please try again.',
        actions: null,
        created_at: new Date().toISOString(),
      });
    } finally {
      setLoading(false);
      inputRef.current?.focus();
    }
  };

  return (
    <div
      style={{
        width: '360px',
        flexShrink: 0,
        backgroundColor: '#0f1923',
        borderLeft: '1px solid #21262d',
        display: 'flex',
        flexDirection: 'column',
        overflow: 'hidden',
      }}
    >
      <div style={{ padding: '6px 10px', borderBottom: '1px solid #21262d', flexShrink: 0 }}>
        <span style={{ fontFamily: "'Barlow Condensed', sans-serif", fontSize: '12px', fontWeight: 700, color: '#6e7681', letterSpacing: '0.08em' }}>
          AI ASSISTANT
        </span>
        <span style={{ fontFamily: "'Barlow Condensed', sans-serif", fontSize: '10px', color: '#209dd7', marginLeft: '8px' }}>
          FinAlly
        </span>
      </div>

      <div style={{ flex: 1, overflowY: 'auto', padding: '8px 0' }}>
        {messages.length === 0 && (
          <div style={{ padding: '16px 12px', color: '#6e7681', fontSize: '12px', fontFamily: "'Barlow Condensed', sans-serif", textAlign: 'center' }}>
            Ask me about your portfolio, request analysis, or tell me to execute trades.
          </div>
        )}
        {messages.map(msg => (
          <MessageBubble key={msg.id} msg={msg} />
        ))}
        {loading && (
          <div style={{ display: 'flex', justifyContent: 'flex-start', padding: '0 8px', marginBottom: '10px' }}>
            <div style={{ backgroundColor: '#0d1117', border: '1px solid #21262d', borderRadius: '6px', padding: '10px 14px' }}>
              <div style={{ display: 'flex', gap: '4px', alignItems: 'center' }}>
                {[0, 1, 2].map(i => (
                  <div
                    key={i}
                    style={{
                      width: '6px',
                      height: '6px',
                      borderRadius: '50%',
                      backgroundColor: '#209dd7',
                      animation: `pulse-dot 1.2s ease-in-out ${i * 0.2}s infinite`,
                    }}
                  />
                ))}
              </div>
            </div>
          </div>
        )}
        <div ref={bottomRef} />
      </div>

      <div
        style={{
          padding: '8px',
          borderTop: '1px solid #21262d',
          display: 'flex',
          gap: '6px',
          flexShrink: 0,
        }}
      >
        <input
          ref={inputRef}
          value={input}
          onChange={e => setInput(e.target.value)}
          onKeyDown={e => e.key === 'Enter' && !e.shiftKey && sendMessage()}
          placeholder="Ask FinAlly..."
          disabled={loading}
          style={{
            flex: 1,
            backgroundColor: '#0d1117',
            border: '1px solid #21262d',
            borderRadius: '4px',
            color: '#c9d1d9',
            padding: '6px 8px',
            fontSize: '13px',
            fontFamily: "'Barlow Condensed', sans-serif",
            outline: 'none',
          }}
        />
        <button
          onClick={sendMessage}
          disabled={loading || !input.trim()}
          style={{
            backgroundColor: loading || !input.trim() ? '#30363d' : '#753991',
            border: 'none',
            borderRadius: '4px',
            color: '#ffffff',
            padding: '6px 12px',
            fontSize: '12px',
            fontFamily: "'Barlow Condensed', sans-serif",
            fontWeight: 700,
            letterSpacing: '0.05em',
            cursor: loading || !input.trim() ? 'not-allowed' : 'pointer',
            transition: 'background-color 0.15s',
          }}
        >
          SEND
        </button>
      </div>
    </div>
  );
}
