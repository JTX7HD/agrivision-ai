import React, { useState, useEffect, useRef } from 'react';
import {
  MessageSquare, Send, RotateCcw, Trash2, AlertTriangle,
  BookOpen, ShieldAlert, Square, Mic, Volume2
} from 'lucide-react';
import type { FullAnalysisResult } from '../../models/types';
import { useTranslation } from '../../i18n/i18nContext';
import {
  buildScanContextFromResult,
  getAgriChatUiStrings,
  sendAgriChatMessage,
  type AgriChatMessage
} from '../../services/agrichat/agrichatService';
import { getSpeechRecognition, pickVoice, speak, speechLang, useVoices } from '../../utils/speech';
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
  const [streamText, setStreamText] = useState('');
  const abortRef = useRef<AbortController | null>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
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
  }, [messages, isLoading, streamText]);

  const scanContext = attachScan ? buildScanContextFromResult(latestScan) : null;

  // Voice: speak a question, and hear answers read aloud (only where the device supports it).
  const lang = speechLang(locale);
  const voice = pickVoice(useVoices(), lang);
  const Recognition = getSpeechRecognition();
  const [listening, setListening] = useState(false);
  const [speakingId, setSpeakingId] = useState<string | null>(null);
  const recognitionRef = useRef<any>(null);
  const stopSpeakingRef = useRef<(() => void) | null>(null);
  const sendRef = useRef<(text: string) => void>(() => {});

  const stopSpeaking = () => {
    stopSpeakingRef.current?.();
    stopSpeakingRef.current = null;
    setSpeakingId(null);
  };

  useEffect(() => () => {
    stopSpeakingRef.current?.();
    recognitionRef.current?.abort?.();
  }, []);

  const toggleSpeak = (msg: AgriChatMessage) => {
    if (speakingId === msg.id) return stopSpeaking();
    if (!voice) return;
    stopSpeaking();
    setSpeakingId(msg.id);
    stopSpeakingRef.current = speak(msg.content, voice, () => setSpeakingId((id) => (id === msg.id ? null : id)));
  };

  const toggleListening = () => {
    if (!Recognition) return;
    if (listening) {
      recognitionRef.current?.stop();
      return;
    }
    stopSpeaking();
    const rec = new Recognition();
    rec.lang = lang;
    rec.interimResults = true;
    rec.continuous = false;
    rec.maxAlternatives = 1;
    let finalText = '';
    rec.onresult = (event: any) => {
      let heard = '';
      for (let i = 0; i < event.results.length; i++) {
        heard += event.results[i][0].transcript;
        if (event.results[i].isFinal) finalText = heard;
      }
      setInput(heard);
    };
    rec.onerror = (event: any) => {
      if (event?.error === 'not-allowed' || event?.error === 'service-not-allowed') {
        setErrorMsg('Microphone access is blocked. Allow the microphone for this site in your browser settings.');
      } else if (event?.error === 'network') {
        setErrorMsg('Voice input needs an internet connection.');
      }
    };
    rec.onend = () => {
      setListening(false);
      recognitionRef.current = null;
      if (finalText.trim()) sendRef.current(finalText.trim());
    };
    recognitionRef.current = rec;
    setErrorMsg(null);
    setListening(true);
    try {
      rec.start();
    } catch {
      setListening(false);
    }
  };

  const handleSend = async (overrideText?: string, isRetry = false) => {
    const text = (overrideText ?? input).trim();
    if (!text || isLoading) return;
    stopSpeaking();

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
    setStreamText('');
    const controller = new AbortController();
    abortRef.current = controller;

    try {
      const res = await sendAgriChatMessage({
        messages: nextMessages,
        scanContext,
        locale,
        onDelta: setStreamText,
        signal: controller.signal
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
      if (!controller.signal.aborted) {
        setErrorMsg(err instanceof Error ? err.message : 'Failed to reach AgriChat.');
        setLastFailedPrompt(text);
      }
    } finally {
      abortRef.current = null;
      setStreamText('');
      setIsLoading(false);
      inputRef.current?.focus();
    }
  };

  sendRef.current = (text: string) => {
    setInput('');
    handleSend(text);
  };

  // Follow-up ideas under the last answer, based on what the farmer was talking about.
  const lastAnswer = [...messages].reverse().find((m) => m.role === 'assistant');
  const topic = lastAnswer?.citations?.[0]?.title;
  const followUps = !isLoading && lastAnswer && messages[messages.length - 1]?.role === 'assistant'
    ? topic
      ? [`How do I prevent ${topic}?`, `What does ${topic} look like?`, 'How do I take a better leaf photo?']
      : ['What diseases affect tomato?', 'Early blight vs late blight?', 'How do I take a better leaf photo?']
    : [];

  const quickPrompts = latestScan
    ? [
        `What should I do about ${latestScan.disease.name}?`,
        `How sure is the AI about this result?`,
        `How do I stop ${latestScan.disease.name} next season?`
      ]
    : [
        'Early blight vs late blight: how do I tell them apart?',
        'What diseases affect banana?',
        'How do I take a good leaf photo?'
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
              Ask anything about your crop's leaves, or start with one of these:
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
                {msg.role === 'assistant' && voice && (
                  <button
                    type="button"
                    onClick={() => toggleSpeak(msg)}
                    aria-label={speakingId === msg.id ? 'Stop reading' : 'Read this answer aloud'}
                    className={`inline-flex items-center gap-1.5 h-7 px-2.5 rounded-full text-[12px] font-semibold border transition-colors ${
                      speakingId === msg.id ? 'bg-brand border-brand text-white' : 'bg-surface border-line text-ink-2 hover:border-brand/40'
                    }`}
                  >
                    {speakingId === msg.id ? <Square className="w-3 h-3 fill-current" /> : <Volume2 className="w-3.5 h-3.5" />}
                    {speakingId === msg.id ? 'Stop' : 'Listen'}
                  </button>
                )}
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
          <div className="flex justify-start">
            <div className="max-w-[85%] rounded-3xl rounded-bl-lg px-4 py-3 bg-subtle text-ink leading-relaxed text-[14px]">
              {streamText ? (
                <ChatMarkdown text={streamText} />
              ) : (
                <span className="flex items-center gap-1 h-5" aria-label="AgriChat is typing">
                  {[0, 1, 2].map((i) => (
                    <span
                      key={i}
                      className="w-1.5 h-1.5 rounded-full bg-ink-3 animate-bounce"
                      style={{ animationDelay: `${i * 120}ms` }}
                    />
                  ))}
                </span>
              )}
            </div>
          </div>
        )}

        {followUps.length > 0 && (
          <div className="flex flex-wrap gap-2 pt-1">
            {followUps.map((f) => (
              <button
                key={f}
                type="button"
                onClick={() => handleSend(f)}
                className="px-3 py-1.5 rounded-full text-[12.5px] font-medium bg-surface border border-line text-ink hover:border-brand/40 transition-colors"
              >
                {f}
              </button>
            ))}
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
        {Recognition && (
          <button
            type="button"
            onClick={toggleListening}
            disabled={isLoading}
            aria-label={listening ? 'Stop listening' : 'Speak your question'}
            title={listening ? 'Stop listening' : 'Speak your question'}
            className={`h-12 w-12 shrink-0 rounded-2xl flex items-center justify-center self-end border transition-colors disabled:opacity-40 ${
              listening ? 'bg-danger border-danger text-white animate-pulse' : 'bg-surface border-line text-ink hover:border-brand/40'
            }`}
          >
            <Mic className="w-5 h-5" />
          </button>
        )}
        <textarea
          ref={inputRef}
          rows={1}
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={(e) => {
            // Enter sends; Shift+Enter starts a new line.
            if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
              e.preventDefault();
              handleSend();
            }
          }}
          placeholder={strings.placeholder}
          maxLength={1200}
          className="flex-1 min-w-0 min-h-12 max-h-32 resize-none rounded-2xl border border-line bg-surface px-4 py-3 text-[15px] leading-6 text-ink placeholder:text-ink-3 focus:outline-none focus:border-brand focus:ring-4 focus:ring-brand/10"
        />
        {isLoading ? (
          <button
            type="button"
            onClick={() => abortRef.current?.abort()}
            className="h-12 px-5 rounded-2xl bg-surface border border-line hover:bg-subtle text-ink font-semibold text-sm flex items-center gap-1.5 self-end"
          >
            <Square className="w-3.5 h-3.5 fill-current" />
            <span className="hidden sm:inline">Stop</span>
          </button>
        ) : (
          <button
            type="submit"
            disabled={!input.trim()}
            className="h-12 px-5 rounded-2xl bg-brand hover:bg-brand-strong disabled:opacity-40 text-white font-semibold text-sm flex items-center gap-1.5 self-end"
          >
            <Send className="w-4 h-4" />
            <span className="hidden sm:inline">{strings.sendLabel}</span>
          </button>
        )}
      </form>

      {/* Safety Disclaimer */}
      <div className="px-1 text-[12px] text-ink-3 flex items-start gap-2">
        <ShieldAlert className="w-3.5 h-3.5 shrink-0 mt-0.5" />
        <span>{strings.disclaimer}</span>
      </div>
    </div>
  );
};
