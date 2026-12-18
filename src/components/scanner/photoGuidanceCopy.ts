/**
 * Messages shown right after a photo is chosen, before analysis: why a photo will be rejected, or what would
 * make the result better. English and Hindi are written here; every other language falls back to English
 * (same approach as src/components/offline/offlineCopy.ts). Codes come from src/services/onnx/imageQualityCheck.ts.
 */
import type { Locale } from '../../i18n/types';
import type { ImageQualityIssue, ImageQualityStatus, ImageQualityWarning } from '../../models/types';

export interface PhotoGuidanceCopy {
  issueTitle: string;
  warnTitle: string;
  retake: string;
  issues: Record<ImageQualityIssue, string>;
  warnings: Record<ImageQualityWarning, string>;
}

const en: PhotoGuidanceCopy = {
  issueTitle: 'This photo is unlikely to work',
  warnTitle: 'You can continue, but a better photo helps',
  retake: 'Retake photo',
  issues: {
    dark: 'The photo is too dark. Move into daylight or shade the leaf from harsh sun, then try again.',
    bright: 'The photo is washed out. Avoid flash and glare, then try again.',
    blank: 'The photo looks blank. Fill the frame with one leaf and try again.',
    blurry: 'The photo is blurry. Hold the phone steady, tap the leaf to focus, and try again.',
    notPlant: 'This does not look like a plant leaf. Take a close-up of one leaf, filling most of the frame, and try again.',
    invalid: 'This file could not be read as a photo. Choose another one.',
  },
  warnings: {
    dim: 'It is quite dim. Daylight gives the most reliable result.',
    glare: 'There is a lot of glare. Tilt the leaf away from direct sun.',
    soft: 'It is a little soft. Hold steady and tap the leaf to focus.',
    lowResolution: 'The photo is small. Take it closer to the leaf, or use the full-size camera photo.',
  },
};

const hi: PhotoGuidanceCopy = {
  issueTitle: 'इस फोटो से सही नतीजा आने की संभावना कम है',
  warnTitle: 'आप आगे बढ़ सकते हैं, लेकिन बेहतर फोटो से मदद मिलती है',
  retake: 'फोटो दोबारा लें',
  issues: {
    dark: 'फोटो बहुत अँधेरी है। दिन की रोशनी में जाएँ या पत्ती को तेज धूप से बचाएँ, फिर दोबारा लें।',
    bright: 'फोटो बहुत चमकीली है। फ्लैश और चमक से बचें, फिर दोबारा लें।',
    blank: 'फोटो खाली लग रही है। फ्रेम में एक पत्ती भरकर दोबारा लें।',
    blurry: 'फोटो धुंधली है। फोन को स्थिर रखें, पत्ती पर टैप करके फोकस करें और दोबारा लें।',
    notPlant: 'यह पौधे की पत्ती जैसी नहीं लगती। एक पत्ती की पास से फोटो लें, जिसमें पत्ती ज़्यादातर फ्रेम भर दे, और दोबारा लें।',
    invalid: 'यह फ़ाइल फोटो के रूप में नहीं पढ़ी जा सकी। कोई दूसरी चुनें।',
  },
  warnings: {
    dim: 'रोशनी काफी कम है। दिन की रोशनी में सबसे भरोसेमंद नतीजा मिलता है।',
    glare: 'बहुत चमक है। पत्ती को सीधी धूप से हटाकर झुकाएँ।',
    soft: 'फोटो थोड़ी धुंधली है। फोन स्थिर रखें और पत्ती पर टैप करके फोकस करें।',
    lowResolution: 'फोटो छोटी है। पत्ती के और पास से लें, या कैमरे की पूरी साइज़ वाली फोटो चुनें।',
  },
};

export function getPhotoGuidanceCopy(locale: Locale): PhotoGuidanceCopy {
  return locale === 'hi' ? hi : en;
}

export interface PhotoGuidance {
  kind: 'issue' | 'warning';
  title: string;
  messages: string[];
}

/** Turns a quality result into what to show, or null when the photo looks fine. */
export function describePhotoQuality(status: ImageQualityStatus, copy: PhotoGuidanceCopy): PhotoGuidance | null {
  if (!status.isSuitable) {
    const code = status.issueCode;
    return {
      kind: 'issue',
      title: copy.issueTitle,
      messages: [code ? copy.issues[code] : status.issueDescription || copy.issues.invalid],
    };
  }
  if (status.warnings?.length) {
    return { kind: 'warning', title: copy.warnTitle, messages: status.warnings.map((w) => copy.warnings[w]) };
  }
  return null;
}
