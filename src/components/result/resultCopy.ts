/**
 * Short result-screen labels in English, Hindi and Malayalam; other languages fall back to English.
 * The longer crop warnings stay in English until they can be checked by a native speaker,
 * because a wrong translation of safety advice is worse than none.
 */
import type { Locale } from '../../i18n/types';

export interface ResultCopy {
  startCarePlan: string;
  askAgriChat: string;
  generalGuidance: string;
  preventNextSeason: string;
  howDecided: string;
  howDecidedSub: string;
  looksWrong: string;
  helpsImprove: string;
  editCorrection: string;
}

const EN: ResultCopy = {
  startCarePlan: 'Start care plan',
  askAgriChat: 'Ask AgriChat',
  generalGuidance: 'General guidance. Ask a local extension officer before using any chemical.',
  preventNextSeason: 'Prevent it next season',
  howDecided: 'How the AI decided',
  howDecidedSub: 'Leaf detection, top matches and visual explanation',
  looksWrong: 'Does this look wrong?',
  helpsImprove: 'This will help improve the next model update.',
  editCorrection: 'Edit correction',
};

const COPY: Partial<Record<Locale, ResultCopy>> = {
  en: EN,
  hi: {
    startCarePlan: 'देखभाल योजना शुरू करें',
    askAgriChat: 'AgriChat से पूछें',
    generalGuidance: 'सामान्य सलाह। कोई भी रसायन इस्तेमाल करने से पहले स्थानीय कृषि अधिकारी से पूछें।',
    preventNextSeason: 'अगले मौसम में इससे बचें',
    howDecided: 'AI ने कैसे तय किया',
    howDecidedSub: 'पत्ती की पहचान, सबसे मिलते नतीजे और चित्र से समझाना',
    looksWrong: 'क्या यह गलत लग रहा है?',
    helpsImprove: 'इससे अगले मॉडल को बेहतर बनाने में मदद मिलेगी।',
    editCorrection: 'सुधार बदलें',
  },
  ml: {
    startCarePlan: 'പരിചരണ പദ്ധതി തുടങ്ങുക',
    askAgriChat: 'AgriChat-നോട് ചോദിക്കുക',
    generalGuidance: 'പൊതുവായ നിർദേശം. ഏതെങ്കിലും രാസവസ്തു ഉപയോഗിക്കും മുമ്പ് പ്രാദേശിക കൃഷി ഓഫീസറോട് ചോദിക്കുക.',
    preventNextSeason: 'അടുത്ത സീസണിൽ തടയാൻ',
    howDecided: 'AI എങ്ങനെ തീരുമാനിച്ചു',
    howDecidedSub: 'ഇല കണ്ടെത്തൽ, മികച്ച പൊരുത്തങ്ങൾ, ചിത്ര വിശദീകരണം',
    looksWrong: 'ഇത് തെറ്റാണെന്ന് തോന്നുന്നുണ്ടോ?',
    helpsImprove: 'ഇത് അടുത്ത മോഡൽ മെച്ചപ്പെടുത്താൻ സഹായിക്കും.',
    editCorrection: 'തിരുത്തൽ മാറ്റുക',
  },
};

export const getResultCopy = (locale: Locale): ResultCopy => COPY[locale] ?? EN;
