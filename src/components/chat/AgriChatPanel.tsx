import React, { useState, useEffect, useRef } from 'react';
import {
  MessageSquare, Send, RotateCcw, Trash2, AlertTriangle,
  BookOpen, Loader2, ShieldAlert
} from 'lucide-react';
import type { FullAnalysisResult } from '../../models/types';
import { useTranslation } from '../../i18n/i18nContext';
import {
  buildScanContextFromResult,
  getAgriChatUiStrings,
  sendAgriChatMessage,
  type AgriChatMessage
} from '../../services/agrichat/agrichatService';
import { ChatMarkdown } from './ChatMarkdown';
import { DISEASES_KNOWLEDGE_BASE } from '../../data/diseasesData';

const CHAT_STORAGE_KEY = 'agrivision_agrichat_history_v1';

interface AgriChatPanelProps {
  latestScan?: FullAnalysisResult | null;
  initialPrompt?: string | null;
  onClearInitialPrompt?: () => void;
}

export const AgriChatPanel: React.FC<AgriChatPanelProps> = ({
  latestScan,
  initialPrompt,
  onClearInitialPrompt
}) => {
  const { locale } = useTranslation();
  const strings = getAgriChatUiStrings(locale);

  const [messages, setMessages] = useState<AgriChatMessage[]>(() => {
    try {
      const saved = localStorage.getItem(CHAT_STORAGE_KEY);
      if (saved) return JSON.parse(saved);
    } catch {
      // ignore storage errors
    }
    return [];
  });
  const [input, setInput] = useState('');
  const [attachScan, setAttachScan] = useState<boolean>(Boolean(latestScan));
  const [isLoading, setIsLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [lastMode, setLastMode] = useState<'live-api' | 'offline-kb'>('offline-kb');
  const [lastFailedPrompt, setLastFailedPrompt] = useState<string | null>(null);
  const feedRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    try {
      localStorage.setItem(CHAT_STORAGE_KEY, JSON.stringify(messages.slice(-40)));
    } catch {
      // ignore storage errors
    }
  }, [messages]);

  useEffect(() => {
    if (latestScan) setAttachScan(true);
  }, [latestScan]);

  useEffect(() => {
    if (initialPrompt && initialPrompt.trim()) {
      setInput(initialPrompt);
      onClearInitialPrompt?.();
    }
  }, [initialPrompt, onClearInitialPrompt]);

  useEffect(() => {
    const el = feedRef.current;
    if (el) el.scrollTo({ top: el.scrollHeight, behavior: 'smooth' });
  }, [messages, isLoading]);

  const scanContext = attachScan ? buildScanContextFromResult(latestScan) : null;

  const handleSend = async (overrideText?: string, isRetry = false) => {
    const text = (overrideText ?? input).trim();
    if (!text || isLoading) return;

    setErrorMsg(null);
    setLastFailedPrompt(null);
    if (!overrideText) setInput('');

    let nextMessages = messages;
    if (!isRetry) {
      const userMsg: AgriChatMessage = {
        id: `u-${Date.now()}`,
        role: 'user',
        content: text,
        timestamp: new Date().toISOString()
      };
      nextMessages = [...messages, userMsg];
      setMessages(nextMessages);
    }
    setIsLoading(true);

    try {
      const res = await sendAgriChatMessage({
        messages: nextMessages.map((m) => ({ role: m.role, content: m.content })),
        scanContext,
        locale
      });

      setLastMode(res.mode);
      const botMsg: AgriChatMessage = {
        id: `a-${Date.now()}`,
        role: 'assistant',
        content: res.reply,
        timestamp: new Date().toISOString(),
        mode: res.mode,
        citations: res.citations
      };
      setMessages((prev) => [...prev, botMsg]);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to reach AgriChat.');
      setLastFailedPrompt(text);
    } finally {
      setIsLoading(false);
    }
  };

  const quickPrompts = latestScan
    ? [
        `What symptoms should I verify for ${latestScan.disease.name}?`,
        `What safe management and prevention steps apply to ${latestScan.crop.name}?`,
        'When should I escalate this to an agricultural extension officer?'
      ]
    : [
        'How do I distinguish Tomato Late Blight from Early Blight?',
        'What preventative steps reduce Septoria Leaf Spot?',
        'How do I photograph a leaf for a clearer AI assessment?'
      ];

  return (
    <div className="max-w-3xl mx-auto px-5 pt-8 sm:pt-12 space-y-4 animate-fade-up">
      {/* Header */}
      <header className="flex flex-wrap items-end justify-between gap-4 mb-4">
        <div className="min-w-0">
          <h1 className="text-[28px] sm:text-[34px] leading-[1.1] font-bold text-ink">{strings.title}</h1>
          <p className="mt-2 text-[15px] text-ink-2">{strings.subtitle}</p>
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          <span
            className={`inline-flex items-center gap-1.5 h-6 px-2.5 rounded-full text-[11.5px] font-semibold ${
              lastMode === 'live-api' ? 'bg-brand-soft text-brand-ink' : 'bg-subtle text-ink-2'
            }`}
          >
            <span className={`w-1.5 h-1.5 rounded-full ${lastMode === 'live-api' ? 'bg-brand' : 'bg-ink-3'}`} />
            {lastMode === 'live-api' ? strings.liveBadge : strings.offlineBadge}
          </span>
          {messages.length > 0 && (
            <button
              type="button"
              onClick={() => setMessages([])}
              className="inline-flex items-center gap-1.5 h-8 px-3 rounded-xl text-[13px] font-medium text-ink-2 hover:text-ink hover:bg-subtle"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>{strings.clearLabel}</span>
            </button>
          )}
        </div>
      </header>

      {/* Optional Latest Scan Context Toggle */}
      {latestScan && (
        <label className="flex items-center gap-3 rounded-2xl border border-line bg-surface p-3 pr-4 cursor-pointer">
          <img src={latestScan.imageUrl} alt="" className="w-11 h-11 rounded-xl object-cover shrink-0" />
          <span className="min-w-0 flex-1">
            <span className="block text-[12px] text-ink-3">{strings.attachScanLabel}</span>
            <span className="block text-sm font-semibold text-ink truncate">
              {latestScan.disease.name} · {latestScan.confidence.toFixed(0)}%
              {latestScan.uncertainty?.isUncertain && (
                <span className="ml-2 inline-flex items-center gap-1 text-[11.5px] font-semibold text-warn">
                  <AlertTriangle className="w-3 h-3" /> Uncertain
                </span>
              )}
            </span>
          </span>
          <input
            type="checkbox"
            checked={attachScan}
            onChange={(e) => setAttachScan(e.target.checked)}
            className="w-5 h-5 accent-brand shrink-0"
          />
        </label>
      )}

      {/* Conversation Feed */}
      <div ref={feedRef} className="rounded-3xl border border-line bg-surface min-h-[360px] max-h-[min(560px,calc(100vh-380px))] overflow-y-auto p-4 sm:p-5 space-y-4">
        {messages.length === 0 ? (
          <div className="py-10 text-center space-y-5">
            <div className="w-12 h-12 mx-auto rounded-2xl bg-brand-soft text-brand flex items-center justify-center"><MessageSquare className="w-5 h-5" /></div>
            <p className="text-sm text-ink-2">
              Ask a question below or pick a suggested prompt to query the curated AgriVision knowledge base:
            </p>
            <div className="flex flex-wrap justify-center gap-2">
              {quickPrompts.map((qp) => (
                <button
                  key={qp}
                  type="button"
                  onClick={() => handleSend(qp)}
                  className="px-4 py-2.5 rounded-2xl text-[13px] font-medium bg-surface hover:border-brand/40 text-ink border border-line transition-colors text-left"
                >
                  {qp}
                </button>
              ))}
            </div>
          </div>
        ) : (
          messages.map((msg) => (
            <div
              key={msg.id}
              className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}
            >
              <div
                className={`max-w-[85%] rounded-3xl px-4 py-3 space-y-2 ${
                  msg.role === 'user'
                    ? 'bg-brand text-white rounded-br-lg'
                    : 'bg-subtle text-ink rounded-bl-lg'
                }`}
              >
                <div className="leading-relaxed text-[14px]">
                  {msg.role === 'assistant' ? <ChatMarkdown text={msg.content} /> : <span className="whitespace-pre-line">{msg.content}</span>}
                </div>
                {msg.citations && msg.citations.length > 0 && (
                  <div className="pt-2 border-t border-line space-y-1.5">
                    {msg.citations.map((cit) => {
                      // Links come from the app's own knowledge base, never from the server response.
                      const sources = DISEASES_KNOWLEDGE_BASE[cit.id]?.sources ?? [];
                      return (
                        <div key={cit.id} className="text-[11px] text-ink-2 leading-snug">
                          <span className="inline-flex items-center gap-1 font-medium text-ink">
                            <BookOpen className="w-3 h-3 text-brand" />
                            {cit.title} ({cit.scientificName})
                          </span>
                          {sources.length > 0 ? (
                            sources.map((src) => (
                              <div key={src.url} className="pl-4">
                                Source:{' '}
                                <a href={src.url} target="_blank" rel="noopener noreferrer" className="underline text-brand">
                                  {src.publisher}, {src.title}
                                </a>{' '}
                                ({src.published}; checked {src.checked})
                              </div>
                            ))
                          ) : (
                            <div className="pl-4">Source check pending: not yet compared with a published guide.</div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          ))
        )}

        {isLoading && (
          <div className="flex items-center gap-2 text-xs text-ink-2 px-2">
            <Loader2 className="w-4 h-4 animate-spin text-brand" />
            <span>Retrieving curated pathology guidance...</span>
          </div>
        )}
      </div>

      {/* Error & Retry */}
      {errorMsg && (
        <div className="rounded-2xl bg-danger-soft p-3 flex items-center justify-between gap-3 text-sm text-danger">
          <div className="flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span>{errorMsg}</span>
          </div>
          {lastFailedPrompt && (
            <button
              type="button"
              onClick={() => handleSend(lastFailedPrompt, true)}
              className="px-3 py-1 rounded-lg bg-danger text-white font-semibold flex items-center gap-1 cursor-pointer"
            >
              <RotateCcw className="w-3 h-3" /> {strings.retryLabel}
            </button>
          )}
        </div>
      )}

      {/* Input Form */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          handleSend();
        }}
        className="flex gap-2"
      >
        <input
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder={strings.placeholder}
          maxLength={1200}
          className="flex-1 min-w-0 h-12 rounded-2xl border border-line bg-surface px-4 text-[15px] text-ink placeholder:text-ink-3 focus:outline-none focus:border-brand focus:ring-4 focus:ring-brand/10"
        />
        <button
          type="submit"
          disabled={!input.trim() || isLoading}
          className="h-12 px-5 rounded-2xl bg-brand hover:bg-brand-strong disabled:opacity-40 text-white font-semibold text-sm flex items-center gap-1.5"
        >
          <Send className="w-4 h-4" />
          <span className="hidden sm:inline">{strings.sendLabel}</span>
        </button>
      </form>

      {/* Safety Disclaimer */}
      <div className="px-1 text-[12px] text-ink-3 flex items-start gap-2">
        <ShieldAlert className="w-3.5 h-3.5 shrink-0 mt-0.5" />
        <span>{strings.disclaimer}</span>
      </div>
    </div>
  );
};
