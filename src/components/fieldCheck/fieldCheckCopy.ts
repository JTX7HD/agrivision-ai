/** Field check text: English, Hindi and Malayalam; other languages fall back to English. */
import type { Locale } from '../../i18n/types';

export interface FieldCheckCopy {
  title: string;
  subtitle: string;
  pickCrop: string;
  addPhotos: string;
  takePhoto: string;
  photosChosen: (n: number, max: number) => string;
  tip: string;
  remove: string;
  checkAll: (n: number) => string;
  checking: (i: number, n: number) => string;
  needMore: (min: number) => string;
  verdictDisease: (disease: string, n: number, total: number) => string;
  alsoSeen: string;
  allHealthy: (n: number) => string;
  notEnough: string;
  notEnoughBody: string;
  counts: (healthy: number, unclear: number, rejected: number) => string;
  photoCountNote: string;
  whatToDo: string;
  askAgriChat: string;
  scanAgain: string;
  notSure: string;
  refused: string;
  healthy: string;
  earlier: string;
  aiNote: string;
  entryTitle: string;
  entryBody: string;
}

const EN: FieldCheckCopy = {
  title: 'Field check',
  subtitle: 'Photograph several leaves from different plants. One result can mislead; several give a clearer picture.',
  pickCrop: 'Which crop?',
  addPhotos: 'Add photos',
  takePhoto: 'Take photo',
  photosChosen: (n, max) => `${n} of up to ${max} photos`,
  tip: 'Tip: pick 5–10 leaves from different plants, including ones that look sick.',
  remove: 'Remove',
  checkAll: (n) => `Check ${n} photo${n === 1 ? '' : 's'}`,
  checking: (i, n) => `Checking photo ${i} of ${n}…`,
  needMore: (min) => `Add at least ${min} photos.`,
  verdictDisease: (d, n, total) => `${d} in ${n} of ${total} photos`,
  alsoSeen: 'Also seen',
  allHealthy: (n) => `No disease found in ${n} clear photos`,
  notEnough: 'Not enough clear results',
  notEnoughBody: 'Too few photos gave a clear answer. Take sharper photos of single leaves in daylight and check again.',
  counts: (h, u, r) => `${h} healthy · ${u} not sure · ${r} not usable`,
  photoCountNote: 'These counts are photos you chose, not a measure of how much of the field is affected.',
  whatToDo: 'What to do',
  askAgriChat: 'Ask AgriChat',
  scanAgain: 'New field check',
  notSure: 'Not sure',
  refused: 'Not usable',
  healthy: 'Healthy',
  earlier: 'Earlier field checks',
  aiNote: 'AI assessment, not a confirmed diagnosis. Confirm with your local agriculture officer (KVK) before treating.',
  entryTitle: 'Checking a whole field?',
  entryBody: 'Field check: photograph 3–10 leaves from different plants and get one summary.',
};

const HI: FieldCheckCopy = {
  title: 'खेत जाँच',
  subtitle: 'अलग-अलग पौधों की कई पत्तियों की फ़ोटो लें। एक नतीजा गलत हो सकता है; कई फ़ोटो से साफ़ तस्वीर मिलती है।',
  pickCrop: 'कौन सी फसल?',
  addPhotos: 'फ़ोटो जोड़ें',
  takePhoto: 'फ़ोटो लें',
  photosChosen: (n, max) => `${max} में से ${n} फ़ोटो`,
  tip: 'सुझाव: अलग-अलग पौधों की 5–10 पत्तियाँ चुनें, बीमार दिखने वाली भी।',
  remove: 'हटाएँ',
  checkAll: (n) => `${n} फ़ोटो जाँचें`,
  checking: (i, n) => `${n} में से फ़ोटो ${i} जाँच रहे हैं…`,
  needMore: (min) => `कम से कम ${min} फ़ोटो जोड़ें।`,
  verdictDisease: (d, n, total) => `${total} में से ${n} फ़ोटो में ${d}`,
  alsoSeen: 'यह भी दिखा',
  allHealthy: (n) => `${n} साफ़ फ़ोटो में कोई रोग नहीं मिला`,
  notEnough: 'साफ़ नतीजे काफ़ी नहीं',
  notEnoughBody: 'बहुत कम फ़ोटो से साफ़ जवाब मिला। दिन की रोशनी में एक-एक पत्ती की साफ़ फ़ोटो लेकर फिर जाँचें।',
  counts: (h, u, r) => `${h} स्वस्थ · ${u} पक्का नहीं · ${r} काम की नहीं`,
  photoCountNote: 'ये गिनती आपकी चुनी फ़ोटो की है, खेत का कितना हिस्सा प्रभावित है इसका माप नहीं।',
  whatToDo: 'क्या करें',
  askAgriChat: 'AgriChat से पूछें',
  scanAgain: 'नई खेत जाँच',
  notSure: 'पक्का नहीं',
  refused: 'काम की नहीं',
  healthy: 'स्वस्थ',
  earlier: 'पिछली खेत जाँचें',
  aiNote: 'यह AI का आकलन है, पक्का निदान नहीं। इलाज से पहले अपने स्थानीय कृषि अधिकारी (KVK) से पुष्टि करें।',
  entryTitle: 'पूरा खेत जाँचना है?',
  entryBody: 'खेत जाँच: अलग-अलग पौधों की 3–10 पत्तियों की फ़ोटो लें और एक सारांश पाएँ।',
};

const ML: FieldCheckCopy = {
  title: 'വയൽ പരിശോധന',
  subtitle: 'വ്യത്യസ്ത ചെടികളിൽ നിന്ന് പല ഇലകളുടെ ഫോട്ടോ എടുക്കുക. ഒരു ഫലം തെറ്റാകാം; പലത് വ്യക്തമായ ചിത്രം നൽകും.',
  pickCrop: 'ഏത് വിള?',
  addPhotos: 'ഫോട്ടോ ചേർക്കുക',
  takePhoto: 'ഫോട്ടോ എടുക്കുക',
  photosChosen: (n, max) => `${max}-ൽ ${n} ഫോട്ടോ`,
  tip: 'നിർദേശം: വ്യത്യസ്ത ചെടികളിൽ നിന്ന് 5–10 ഇലകൾ എടുക്കുക, രോഗം തോന്നുന്നവയും.',
  remove: 'നീക്കുക',
  checkAll: (n) => `${n} ഫോട്ടോ പരിശോധിക്കുക`,
  checking: (i, n) => `${n}-ൽ ${i}-ാം ഫോട്ടോ പരിശോധിക്കുന്നു…`,
  needMore: (min) => `കുറഞ്ഞത് ${min} ഫോട്ടോ ചേർക്കുക.`,
  verdictDisease: (d, n, total) => `${total}-ൽ ${n} ഫോട്ടോയിൽ ${d}`,
  alsoSeen: 'ഇതും കണ്ടു',
  allHealthy: (n) => `${n} വ്യക്തമായ ഫോട്ടോയിൽ രോഗം കണ്ടില്ല`,
  notEnough: 'വ്യക്തമായ ഫലങ്ങൾ പോരാ',
  notEnoughBody: 'വളരെ കുറച്ച് ഫോട്ടോകൾക്ക് മാത്രമേ വ്യക്തമായ ഫലം കിട്ടിയുള്ളൂ. പകൽ വെളിച്ചത്തിൽ ഓരോ ഇലയുടെയും വ്യക്തമായ ഫോട്ടോ എടുത്ത് വീണ്ടും പരിശോധിക്കുക.',
  counts: (h, u, r) => `${h} ആരോഗ്യമുള്ളവ · ${u} ഉറപ്പില്ല · ${r} ഉപയോഗിക്കാനാവില്ല`,
  photoCountNote: 'ഇത് നിങ്ങൾ തിരഞ്ഞെടുത്ത ഫോട്ടോകളുടെ എണ്ണമാണ്, വയലിന്റെ എത്ര ഭാഗം ബാധിച്ചു എന്നതിന്റെ അളവല്ല.',
  whatToDo: 'ചെയ്യേണ്ടത്',
  askAgriChat: 'AgriChat-നോട് ചോദിക്കുക',
  scanAgain: 'പുതിയ വയൽ പരിശോധന',
  notSure: 'ഉറപ്പില്ല',
  refused: 'ഉപയോഗിക്കാനാവില്ല',
  healthy: 'ആരോഗ്യമുള്ളത്',
  earlier: 'മുൻ വയൽ പരിശോധനകൾ',
  aiNote: 'ഇത് AI വിലയിരുത്തലാണ്, ഉറപ്പായ രോഗനിർണയമല്ല. ചികിത്സയ്ക്ക് മുമ്പ് പ്രാദേശിക കൃഷി ഓഫീസറോട് (KVK) ഉറപ്പാക്കുക.',
  entryTitle: 'വയൽ മുഴുവൻ പരിശോധിക്കണോ?',
  entryBody: 'വയൽ പരിശോധന: വ്യത്യസ്ത ചെടികളിൽ നിന്ന് 3–10 ഇലകളുടെ ഫോട്ടോ എടുത്ത് ഒരു സംഗ്രഹം നേടുക.',
};

const COPY: Partial<Record<Locale, FieldCheckCopy>> = { en: EN, hi: HI, ml: ML };
export const getFieldCheckCopy = (locale: Locale): FieldCheckCopy => COPY[locale] ?? EN;
