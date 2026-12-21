import React, { useState } from 'react';
import { Share2 } from 'lucide-react';
import type { FullAnalysisResult } from '../../models/types';
import { useTranslation } from '../../i18n/i18nContext';
import type { Locale } from '../../i18n/types';
import { Button } from '../ui/primitives';

/**
 * "Share": sends the photo, result and first care steps to WhatsApp or any other app.
 * Phones use the system share sheet (with the photo where the browser allows files); elsewhere it
 * opens WhatsApp with the text only, because a wa.me link cannot carry a photo.
 */
interface Copy {
  share: string;
  heading: string;
  crop: string;
  result: string;
  confidence: string;
  unclear: string;
  steps: string;
  disclaimer: string;
}

const EN: Copy = {
  share: 'Share',
  heading: 'AgriVision AI leaf check',
  crop: 'Crop',
  result: 'Result',
  confidence: 'Confidence',
  unclear: 'The result is not clear: please check the leaf again or ask an expert.',
  steps: 'What to do',
  disclaimer: 'AI assessment, not a confirmed diagnosis. Please confirm with your local agriculture officer (KVK).',
};

const COPY: Partial<Record<Locale, Copy>> = {
  en: EN,
  hi: {
    share: 'शेयर करें',
    heading: 'AgriVision AI पत्ती जाँच',
    crop: 'फसल',
    result: 'नतीजा',
    confidence: 'भरोसा',
    unclear: 'नतीजा साफ़ नहीं है: पत्ती दोबारा जाँचें या किसी विशेषज्ञ से पूछें।',
    steps: 'क्या करें',
    disclaimer: 'यह AI का आकलन है, पक्का निदान नहीं। अपने स्थानीय कृषि अधिकारी (KVK) से पुष्टि करें।',
  },
  ml: {
    share: 'ഷെയർ ചെയ്യുക',
    heading: 'AgriVision AI ഇല പരിശോധന',
    crop: 'വിള',
    result: 'ഫലം',
    confidence: 'ഉറപ്പ്',
    unclear: 'ഫലം വ്യക്തമല്ല: ഇല വീണ്ടും പരിശോധിക്കുക അല്ലെങ്കിൽ വിദഗ്ധനോട് ചോദിക്കുക.',
    steps: 'ചെയ്യേണ്ടത്',
    disclaimer: 'ഇത് AI വിലയിരുത്തലാണ്, ഉറപ്പായ രോഗനിർണയമല്ല. പ്രാദേശിക കൃഷി ഓഫീസറോട് (KVK) ഉറപ്പാക്കുക.',
  },
};

export function buildShareText(result: FullAnalysisResult, c: Copy = EN, appUrl = 'https://agrivision-sepia.vercel.app'): string {
  const lines = [
    `🌿 ${c.heading}`,
    `${c.crop}: ${result.crop.name}`,
    `${c.result}: ${result.disease.name}`,
    `${c.confidence}: ${result.confidence.toFixed(0)}%`,
  ];
  if (result.uncertainty?.isUncertain) lines.push(`⚠️ ${c.unclear}`);
  const steps = (result.disease.generalManagement ?? []).map((s) => s.trim()).filter(Boolean).slice(0, 3);
  if (steps.length) lines.push('', `${c.steps}:`, ...steps.map((s) => `• ${s}`));
  lines.push('', c.disclaimer, appUrl);
  return lines.join('\n');
}

async function photoFile(url: string): Promise<File | null> {
  try {
    const blob = await (await fetch(url)).blob();
    const type = blob.type || 'image/jpeg';
    return new File([blob], `leaf-check.${type.split('/')[1] || 'jpg'}`, { type });
  } catch {
    return null;
  }
}

export const ShareResultButton: React.FC<{ result: FullAnalysisResult; className?: string }> = ({ result, className }) => {
  const { locale } = useTranslation();
  const c = COPY[locale] ?? EN;
  const [busy, setBusy] = useState(false);

  const share = async () => {
    const text = buildShareText(result, c);
    setBusy(true);
    try {
      if (navigator.share) {
        const file = result.imageUrl ? await photoFile(result.imageUrl) : null;
        const withPhoto = file && navigator.canShare?.({ files: [file] }) ? { files: [file] } : {};
        try {
          await navigator.share({ title: c.heading, text, ...withPhoto });
          return;
        } catch (err) {
          if ((err as DOMException)?.name === 'AbortError') return; // the farmer closed the share sheet
        }
      }
      window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, '_blank', 'noopener,noreferrer');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Button size="lg" variant="secondary" className={className} onClick={share} disabled={busy}>
      <Share2 size={18} /> {c.share}
    </Button>
  );
};
