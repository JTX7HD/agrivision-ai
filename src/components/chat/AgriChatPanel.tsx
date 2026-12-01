import React, { useState, useEffect, useRef } from 'react';
import {
  MessageSquare, Send, RotateCcw, Trash2, AlertTriangle,
  BookOpen, CheckCircle2, Loader2, ShieldAlert
} from 'lucide-react';
import type { FullAnalysisResult } from '../../models/types';
import { useTranslation } from '../../i18n/i18nContext';
import {
  buildScanContextFromResult,
  getAgriChatUiStrings,
  sendAgriChatMessage,
  type AgriChatMessage
} from '../../services/agrichat/agrichatService';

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
  const endRef = useRef<HTMLDivElement>(null);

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
    endRef.current?.scrollIntoView({ behavior: 'smooth' });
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
    <div className="max-w-4xl mx-auto px-4 py-6 space-y-4">
      {/* Header */}
      <div className="rounded-2xl border p-5 bg-[#F0E9D8] border-[#E4DABF] flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-xl bg-[#28421F] text-[#FAF7EF] flex items-center justify-center shrink-0">
            <MessageSquare className="w-5 h-5" />
          </div>
          <div>
            <h1 className="text-xl font-bold text-[#28271F]">{strings.title}</h1>
            <p className="text-xs text-[#5A5647] mt-0.5">{strings.subtitle}</p>
          </div>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <span
            className={`px-2.5 py-1 rounded-full text-[11px] font-semibold border ${
              lastMode === 'live-api'
                ? 'bg-emerald-100 text-emerald-900 border-emerald-300'
                : 'bg-amber-100 text-amber-900 border-amber-300'
            }`}
          >
            {lastMode === 'live-api' ? strings.liveBadge : strings.offlineBadge}
          </span>
          {messages.length > 0 && (
            <button
              type="button"
              onClick={() => setMessages([])}
              className="px-2.5 py-1 rounded-lg text-xs font-medium text-[#5A5647] hover:text-[#28271F] border border-[#E4DABF] bg-[#FAF7EF] flex items-center gap-1 cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>{strings.clearLabel}</span>
            </button>
          )}
        </div>
      </div>

      {/* Optional Latest Scan Context Toggle */}
      {latestScan && (
        <div className="rounded-xl border border-[#E4DABF] bg-[#FAF7EF] p-3.5 flex flex-wrap items-center justify-between gap-3">
          <label className="flex items-center gap-2.5 text-xs font-semibold text-[#28271F] cursor-pointer">
            <input
              type="checkbox"
              checked={attachScan}
              onChange={(e) => setAttachScan(e.target.checked)}
              className="w-4 h-4 accent-[#28421F]"
            />
            <span>{strings.attachScanLabel}:</span>
            <span className="text-[#28421F]">
              {latestScan.crop.name} — {latestScan.disease.name} ({latestScan.confidence.toFixed(1)}%)
            </span>
          </label>
          {latestScan.uncertainty?.isUncertain ? (
            <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-amber-100 text-amber-900 border border-amber-300 flex items-center gap-1">
              <AlertTriangle className="w-3 h-3" /> Uncertain AI Assessment
            </span>
          ) : (
            <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-100 text-emerald-900 border border-emerald-300 flex items-center gap-1">
              <CheckCircle2 className="w-3 h-3" /> {latestScan.confidenceLevel}
            </span>
          )}
        </div>
      )}

      {/* Conversation Feed */}
      <div className="rounded-2xl border border-[#E4DABF] bg-white min-h-[340px] max-h-[520px] overflow-y-auto p-4 space-y-4">
        {messages.length === 0 ? (
          <div className="py-8 text-center space-y-4">
            <p className="text-sm text-[#5A5647]">
              Ask a question below or pick a suggested prompt to query the curated AgriVision knowledge base:
            </p>
            <div className="flex flex-wrap justify-center gap-2">
              {quickPrompts.map((qp) => (
                <button
                  key={qp}
                  type="button"
                  onClick={() => handleSend(qp)}
                  className="px-3 py-2 rounded-xl text-xs font-medium bg-[#F0E9D8] hover:bg-[#E4DABF] text-[#28271F] border border-[#E4DABF] transition-colors cursor-pointer text-left"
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
                className={`max-w-[85%] rounded-2xl px-4 py-3 text-sm space-y-2 ${
                  msg.role === 'user'
                    ? 'bg-[#28421F] text-[#FAF7EF]'
                    : 'bg-[#F0E9D8] text-[#28271F] border border-[#E4DABF]'
                }`}
              >
                <div className="whitespace-pre-line leading-relaxed text-xs sm:text-sm">
                  {msg.content}
                </div>
                {msg.citations && msg.citations.length > 0 && (
                  <div className="pt-2 border-t border-[#E4DABF] flex flex-wrap gap-1.5">
                    {msg.citations.map((cit) => (
                      <span
                        key={cit.id}
                        className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-[#FAF7EF] border border-[#E4DABF] text-[10px] font-medium text-[#28421F]"
                      >
                        <BookOpen className="w-3 h-3 text-[#5C7A3F]" />
                        {cit.title} ({cit.scientificName})
                      </span>
                    ))}
                  </div>
                )}
              </div>
            </div>
          ))
        )}

        {isLoading && (
          <div className="flex items-center gap-2 text-xs text-[#5A5647] px-2">
            <Loader2 className="w-4 h-4 animate-spin text-[#28421F]" />
            <span>Retrieving curated pathology guidance...</span>
          </div>
        )}
        <div ref={endRef} />
      </div>

      {/* Error & Retry */}
      {errorMsg && (
        <div className="rounded-xl border border-red-300 bg-red-50 p-3 flex items-center justify-between gap-3 text-xs text-red-900">
          <div className="flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span>{errorMsg}</span>
          </div>
          {lastFailedPrompt && (
            <button
              type="button"
              onClick={() => handleSend(lastFailedPrompt, true)}
              className="px-3 py-1 rounded-lg bg-red-800 text-white font-semibold flex items-center gap-1 cursor-pointer"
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
          className="flex-1 rounded-xl border border-[#E4DABF] bg-white px-4 py-3 text-sm text-[#28271F] focus:outline-none focus:ring-2 focus:ring-[#28421F]"
        />
        <button
          type="submit"
          disabled={!input.trim() || isLoading}
          className="px-5 py-3 rounded-xl bg-[#28421F] hover:bg-[#1C2F16] disabled:opacity-50 text-[#FAF7EF] font-semibold text-sm flex items-center gap-1.5 cursor-pointer"
        >
          <Send className="w-4 h-4" />
          <span className="hidden sm:inline">{strings.sendLabel}</span>
        </button>
      </form>

      {/* Safety Disclaimer */}
      <div className="rounded-xl border border-[#E4DABF] bg-[#FAF7EF] p-3 text-[11px] text-[#5A5647] flex items-start gap-2">
        <ShieldAlert className="w-4 h-4 text-[#8A6A45] shrink-0 mt-0.5" />
        <span>{strings.disclaimer}</span>
      </div>
    </div>
  );
};
