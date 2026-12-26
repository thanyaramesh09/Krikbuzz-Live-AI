import React, { useEffect, useRef, useState } from 'react';
import { Send, Sparkles, X } from 'lucide-react';
import type { AuthUser, ChatMessageDTO } from '../shared/types';

interface Props {
  matchId: string;
  messages: ChatMessageDTO[];
  token: string | null;
  user: AuthUser | null;
  onRequireAuth: () => void;
  compact?: boolean;
}

export const ChatTab: React.FC<Props> = ({ matchId, messages, token, user, onRequireAuth, compact = false }) => {
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [digest, setDigest] = useState<string | null>(null);
  const [digestBusy, setDigestBusy] = useState(false);
  const bottomRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }, [messages.length]);

  const sendMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token) {
      onRequireAuth();
      return;
    }
    const clean = text.trim();
    if (!clean) return;
    setSending(true);
    setError(null);
    try {
      const res = await fetch(`/api/matches/${encodeURIComponent(matchId)}/chat`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ text: clean }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(
          res.status === 429
            ? `Rate limit: ${data.error}`
            : res.status === 422
            ? `Moderation blocked: ${data.error}`
            : data.error || 'Could not send message.'
        );
        return;
      }
      setText('');
    } catch {
      setError('Connection error while sending message.');
    } finally {
      setSending(false);
    }
  };

  const loadDigest = async () => {
    setDigestBusy(true);
    try {
      const res = await fetch(`/api/matches/${encodeURIComponent(matchId)}/chat/digest`);
      const d = await res.json();
      setDigest(d.digest || 'No recent chat yet.');
    } catch {
      setDigest('Could not load chat digest.');
    } finally {
      setDigestBusy(false);
    }
  };

  return (
    <section
      aria-label="Live fan chat"
      className={`rounded-2xl bg-white dark:bg-[#131C2A] border border-slate-200 dark:border-slate-800 flex flex-col ${
        compact ? 'h-[480px]' : 'min-h-[460px] max-h-[640px]'
      }`}
    >
      <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2 shrink-0">
        <div>
          <h3 className="text-sm font-semibold">Fan Chat</h3>
          <p className="text-[11px] text-slate-500 dark:text-slate-400">Moderated · 5 msgs / 10s</p>
        </div>
        <button
          type="button"
          onClick={loadDigest}
          disabled={digestBusy}
          className="min-h-[36px] px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 flex items-center gap-1 cursor-pointer"
        >
          <Sparkles className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
          {digestBusy ? 'Reading…' : 'Digest'}
        </button>
      </div>

      {digest && (
        <div className="mx-3 mt-3 p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-900/50 text-xs text-emerald-950 dark:text-emerald-100 flex items-start justify-between gap-2 shrink-0">
          <p className="leading-relaxed">{digest}</p>
          <button
            type="button"
            onClick={() => setDigest(null)}
            aria-label="Close digest"
            className="p-0.5 opacity-70 hover:opacity-100 cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      <div className="flex-1 overflow-y-auto px-4 py-3 space-y-3 thin-scroll">
        {messages.length === 0 ? (
          <p className="text-center text-xs text-slate-500 dark:text-slate-400 py-10">
            No messages yet. Kick off the match banter!
          </p>
        ) : (
          messages.map((m) => {
            const isMine = user?.id === m.userId;
            return (
              <div key={m.id} className="text-sm">
                <div className="flex items-baseline gap-2">
                  <span
                    className={`text-xs font-semibold ${
                      m.userRole === 'admin'
                        ? 'text-amber-700 dark:text-amber-400'
                        : isMine
                        ? 'text-emerald-700 dark:text-emerald-400'
                        : 'text-slate-800 dark:text-slate-200'
                    }`}
                  >
                    {m.userName}
                    {m.userRole === 'admin' ? ' · Admin' : ''}
                  </span>
                  <span className="text-[11px] font-mono text-slate-400 tabular-nums">
                    {new Date(m.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                  </span>
                </div>
                <p className="text-sm text-slate-700 dark:text-slate-200 break-words leading-snug mt-0.5">
                  {m.text}
                </p>
              </div>
            );
          })
        )}
        <div ref={bottomRef} />
      </div>

      <form onSubmit={sendMessage} className="p-3 border-t border-slate-200 dark:border-slate-800 shrink-0 space-y-2">
        {error && (
          <p role="alert" className="text-xs font-medium text-rose-700 dark:text-rose-300 bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900/60 rounded-lg px-2.5 py-2">
            {error}
          </p>
        )}
        <div className="flex items-center gap-2">
          <input
            type="text"
            value={text}
            maxLength={280}
            onChange={(e) => setText(e.target.value)}
            placeholder={user ? 'React to the match…' : 'Sign in to chat…'}
            aria-label="Chat message"
            className="flex-1 min-w-0 min-h-[44px] px-3.5 rounded-xl text-sm bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 focus:outline-none focus:ring-2 focus:ring-emerald-500"
          />
          <button
            type="submit"
            disabled={sending}
            aria-label="Send message"
            className="min-h-[44px] min-w-[44px] rounded-xl bg-[#0E7C53] hover:bg-[#0B6644] text-white flex items-center justify-center transition-colors disabled:opacity-60 shrink-0 cursor-pointer"
          >
            <Send className="w-4 h-4" />
          </button>
        </div>
      </form>
    </section>
  );
};
