import React, { useState } from 'react';
import { Send, Mic, MicOff, ChevronDown, ChevronUp, Volume2, VolumeX, CheckCircle2, ShieldAlert } from 'lucide-react';
import type { AskResponseDTO } from '../shared/types';

interface Props {
  matchId: string;
  onJumpToSeq: (seq: number) => void;
  compact?: boolean;
}

interface QaItem extends AskResponseDTO {
  id: number;
  question: string;
}

const SAMPLE_QUESTIONS = [
  'Who is the top scorer?',
  'What is the current score?',
  'How was the last over?',
  'Who has the most wickets?',
  'Who will win?',
];

export const AskTab: React.FC<Props> = ({ matchId, onJumpToSeq, compact = false }) => {
  const [question, setQuestion] = useState('');
  const [history, setHistory] = useState<QaItem[]>([]);
  const [busy, setBusy] = useState(false);
  const [listening, setListening] = useState(false);
  const [readAloud, setReadAloud] = useState(false);
  const [expandedId, setExpandedId] = useState<number | null>(null);
  const [voiceNote, setVoiceNote] = useState<string | null>(null);

  const ask = async (rawQ: string) => {
    const q = rawQ.trim();
    if (!q || busy) return;
    setBusy(true);
    setQuestion('');
    setVoiceNote(null);
    try {
      const res = await fetch(`/api/matches/${encodeURIComponent(matchId)}/ask`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ question: q }),
      });
      const data: AskResponseDTO = await res.json();
      const item: QaItem = {
        ...data,
        id: Date.now(),
        question: q,
      };
      setHistory((prev) => [item, ...prev].slice(0, 12));
      setExpandedId(item.id);
      if (readAloud && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel();
        const utter = new SpeechSynthesisUtterance(data.answer);
        window.speechSynthesis.speak(utter);
      }
    } catch {
      setHistory((prev) => [
        {
          id: Date.now(),
          question: q,
          answer: 'Could not reach the match Q&A service. Please retry.',
          intent: 'error',
          grounded: false,
          sources: [],
        },
        ...prev,
      ]);
    } finally {
      setBusy(false);
    }
  };

  const toggleVoice = () => {
    const w = window as unknown as {
      SpeechRecognition?: new () => {
        lang: string;
        interimResults: boolean;
        onresult: (e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void;
        onerror: () => void;
        onend: () => void;
        start: () => void;
      };
      webkitSpeechRecognition?: new () => {
        lang: string;
        interimResults: boolean;
        onresult: (e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void;
        onerror: () => void;
        onend: () => void;
        start: () => void;
      };
    };
    const SR = w.SpeechRecognition || w.webkitSpeechRecognition;
    if (!SR) {
      setVoiceNote('Voice input is not supported in this browser. Type your question below.');
      return;
    }
    try {
      const rec = new SR();
      rec.lang = 'en-IN';
      rec.interimResults = false;
      setListening(true);
      setVoiceNote('Listening… ask about score, top scorer, or last over.');
      rec.onresult = (e) => {
        const transcript = e.results?.[0]?.[0]?.transcript || '';
        setListening(false);
        if (transcript) void ask(transcript);
      };
      rec.onerror = () => {
        setListening(false);
        setVoiceNote('Could not capture audio. Please type your question.');
      };
      rec.onend = () => setListening(false);
      rec.start();
    } catch {
      setListening(false);
      setVoiceNote('Voice capture unavailable. Type your question below.');
    }
  };

  return (
    <section
      aria-label="Ask the match"
      className="rounded-2xl bg-white dark:bg-[#131C2A] border border-slate-200 dark:border-slate-800 p-4 sm:p-5 space-y-4"
    >
      <div className="flex items-start justify-between gap-2">
        <div>
          <h3 className="text-base font-semibold">Ask the Match</h3>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Every number comes straight from stored ball data. Unsupported predictions are refused.
          </p>
        </div>
        {!compact && (
          <button
            type="button"
            onClick={() => setReadAloud((v) => !v)}
            aria-pressed={readAloud}
            title={readAloud ? 'Read answers aloud: On' : 'Read answers aloud: Off'}
            className={`min-h-[40px] min-w-[40px] rounded-xl border flex items-center justify-center transition-colors cursor-pointer ${
              readAloud
                ? 'bg-emerald-600 border-emerald-600 text-white'
                : 'border-slate-300 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
            }`}
          >
            {readAloud ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
          </button>
        )}
      </div>

      {/* Prompt input + Voice button */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void ask(question);
        }}
        className="flex items-center gap-2"
      >
        <input
          type="text"
          value={question}
          onChange={(e) => setQuestion(e.target.value)}
          placeholder="Ask about score, top scorer, last over…"
          aria-label="Ask a question about the live match"
          className="flex-1 min-w-0 min-h-[44px] px-3.5 rounded-xl text-sm bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 focus:outline-none focus:ring-2 focus:ring-emerald-500"
        />
        <button
          type="button"
          onClick={toggleVoice}
          aria-label="Ask by voice"
          title="Ask by voice"
          className={`min-h-[44px] min-w-[44px] rounded-xl border flex items-center justify-center transition-colors shrink-0 cursor-pointer ${
            listening
              ? 'bg-rose-600 border-rose-600 text-white'
              : 'border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800'
          }`}
        >
          {listening ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
        </button>
        <button
          type="submit"
          disabled={busy}
          aria-label="Submit question"
          className="min-h-[44px] min-w-[44px] rounded-xl bg-[#0E7C53] hover:bg-[#0B6644] text-white flex items-center justify-center transition-colors disabled:opacity-60 shrink-0 cursor-pointer"
        >
          <Send className="w-4 h-4" />
        </button>
      </form>

      {voiceNote && <p className="text-xs text-slate-500 dark:text-slate-400">{voiceNote}</p>}

      {/* Quick suggestions */}
      <div className="flex flex-wrap gap-1.5">
        {SAMPLE_QUESTIONS.map((sq) => (
          <button
            key={sq}
            type="button"
            onClick={() => void ask(sq)}
            className="min-h-[36px] px-3 rounded-lg bg-slate-100 dark:bg-slate-800/80 hover:bg-slate-200 dark:hover:bg-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 transition-colors cursor-pointer"
          >
            {sq}
          </button>
        ))}
      </div>

      {/* Answers list with Explainable "How I know this" sources */}
      <div className="space-y-3 pt-2">
        {history.length === 0 ? (
          <p className="text-xs text-slate-500 dark:text-slate-400 text-center py-6">
            Tap a quick question above or ask anything about the live match stats.
          </p>
        ) : (
          history.map((item) => {
            const isOpen = expandedId === item.id;
            return (
              <div
                key={item.id}
                className="p-4 rounded-xl bg-slate-50 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-800 space-y-2"
              >
                <p className="text-xs font-medium text-slate-500 dark:text-slate-400">{item.question}</p>
                <div className="flex items-start gap-2">
                  {item.grounded ? (
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                  ) : (
                    <ShieldAlert className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
                  )}
                  <p className="text-sm text-slate-900 dark:text-slate-100 leading-relaxed font-medium">
                    {item.answer}
                  </p>
                </div>

                {item.sources.length > 0 && (
                  <div className="pt-1">
                    <button
                      type="button"
                      onClick={() => setExpandedId(isOpen ? null : item.id)}
                      className="text-xs font-medium text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white flex items-center gap-1 cursor-pointer"
                    >
                      {isOpen ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                      How I know this
                    </button>
                    {isOpen && (
                      <div className="mt-2 pt-2 border-t border-slate-200 dark:border-slate-800 grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                        {item.sources.map((src, i) => (
                          <div key={i} className="flex items-center justify-between gap-2">
                            <span className="text-slate-500 dark:text-slate-400">{src.label}</span>
                            {src.seq ? (
                              <button
                                type="button"
                                onClick={() => onJumpToSeq(src.seq!)}
                                className="font-mono font-semibold text-emerald-700 dark:text-emerald-400 hover:underline tabular-nums cursor-pointer"
                              >
                                {src.value}
                              </button>
                            ) : (
                              <span className="font-mono font-semibold text-slate-800 dark:text-slate-200 tabular-nums">
                                {src.value}
                              </span>
                            )}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>
    </section>
  );
};
