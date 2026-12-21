import { useEffect, useState } from 'react';
import type { Locale } from '../i18n/types';

/**
 * Speech helpers for AgriChat, using the phone's or browser's built-in speech (no paid service).
 * - Speaking a question uses the Web Speech API's SpeechRecognition. Only Chrome, Edge and Android
 *   have it; in Chrome the audio is sent to Google to be turned into text.
 * - Reading an answer aloud uses speechSynthesis with a voice already on the device.
 */

/** Language tag for speech in the app's language. Languages without their own speech support use the closest one. */
const SPEECH_LANG: Record<Locale, string> = {
  en: 'en-IN', hi: 'hi-IN', bn: 'bn-IN', te: 'te-IN', ta: 'ta-IN', mr: 'mr-IN', ur: 'ur-IN',
  gu: 'gu-IN', kn: 'kn-IN', ml: 'ml-IN', or: 'or-IN', pa: 'pa-IN', as: 'as-IN', ne: 'ne-NP',
  mai: 'hi-IN', sa: 'hi-IN', kok: 'mr-IN', ks: 'ur-IN', sd: 'ur-IN', doi: 'hi-IN', mni: 'bn-IN',
  brx: 'hi-IN', sat: 'hi-IN',
};

export const speechLang = (locale: Locale) => SPEECH_LANG[locale] ?? 'en-IN';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type AnyRecognition = any;

export function getSpeechRecognition(): (new () => AnyRecognition) | null {
  if (typeof window === 'undefined') return null;
  const w = window as unknown as { SpeechRecognition?: new () => AnyRecognition; webkitSpeechRecognition?: new () => AnyRecognition };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

/** The device's voices; they load late in Chrome, so this updates when they arrive. */
export function useVoices(): SpeechSynthesisVoice[] {
  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>(() =>
    typeof window !== 'undefined' && 'speechSynthesis' in window ? window.speechSynthesis.getVoices() : []
  );
  useEffect(() => {
    if (!('speechSynthesis' in window)) return;
    const update = () => setVoices(window.speechSynthesis.getVoices());
    update();
    window.speechSynthesis.addEventListener('voiceschanged', update);
    return () => window.speechSynthesis.removeEventListener('voiceschanged', update);
  }, []);
  return voices;
}

/** A voice for the language (exact match first, then same language in another region), or null. */
export function pickVoice(voices: SpeechSynthesisVoice[], lang: string): SpeechSynthesisVoice | null {
  const norm = (s: string) => s.replace('_', '-').toLowerCase();
  const want = norm(lang);
  const base = want.split('-')[0];
  return (
    voices.find((v) => norm(v.lang) === want) ??
    voices.find((v) => norm(v.lang).split('-')[0] === base) ??
    null
  );
}

/** Plain text for reading aloud: no markdown symbols, tables or links. */
export function toSpeakableText(markdown: string): string {
  return markdown
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .replace(/^\s*\|?\s*:?-{2,}.*$/gm, '')
    .replace(/\|/g, ', ')
    .replace(/[*_`#>~]/g, '')
    .replace(/^\s*[-•]\s+/gm, '')
    .replace(/\s*\n+\s*/g, '. ')
    .replace(/(\.\s*){2,}/g, '. ')
    .replace(/\s{2,}/g, ' ')
    .trim();
}

/**
 * Reads text aloud sentence by sentence (Chrome stops long single utterances part-way).
 * Returns a function that stops it.
 */
export function speak(text: string, voice: SpeechSynthesisVoice, onEnd: () => void): () => void {
  const synth = window.speechSynthesis;
  synth.cancel();
  const sentences = toSpeakableText(text).match(/[^.!?।]+[.!?।]*/g)?.map((s) => s.trim()).filter(Boolean) ?? [];
  if (sentences.length === 0) {
    onEnd();
    return () => {};
  }
  let stopped = false;
  sentences.forEach((s, i) => {
    const u = new SpeechSynthesisUtterance(s);
    u.voice = voice;
    u.lang = voice.lang;
    u.rate = 0.95;
    if (i === sentences.length - 1) u.onend = () => { if (!stopped) onEnd(); };
    u.onerror = () => { if (!stopped) { stopped = true; onEnd(); } };
    synth.speak(u);
  });
  return () => {
    stopped = true;
    synth.cancel();
  };
}
