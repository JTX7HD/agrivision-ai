/**
 * Plant diary text. English, Hindi and Malayalam are written here; other languages fall back to
 * English (the same approach as the home page and offline screens).
 */
import type { Locale } from '../../i18n/types';

export interface DiaryCopy {
  title: string;
  subtitle: string;
  newPlant: string;
  close: string;
  namePlaceholder: string;
  savePlant: string;
  latestScan: string;
  addTo: (plant: string) => string;
  startCarePlan: string;
  checkFirst: string;
  deletePlant: string;
  deletePlantConfirm: (plant: string) => string;
  noSteps: string;
  timeToCheck: string;
  nextCheckIn: (days: number) => string;
  checkedToday: string;
  every: string;
  days: (n: number) => string;
  addToCalendar: string;
  addToCalendarLong: string;
  notSure: string;
  careSteps: (done: number, total: number) => string;
  earlierPlans: (n: number) => string;
  done: string;
  gettingBetter: string;
  first: string;
  latest: string;
  photoOf: (label: string) => string;
  addFollowUp: string;
  newFollowUp: string;
  removePhoto: string;
  photo: string;
  notePlaceholder: string;
  saveFollowUp: string;
  followUpPhoto: string;
  history: string;
  deleteEntry: string;
  deleteEntryLong: string;
  deleteEntryConfirm: string;
}

const EN: DiaryCopy = {
  title: 'Plant diary',
  subtitle: "Follow each plant's care steps and see if it is getting better.",
  newPlant: 'New plant',
  close: 'Close',
  namePlaceholder: 'Name, e.g. Tomatoes by the well',
  savePlant: 'Save plant',
  latestScan: 'Latest scan',
  addTo: (p) => `Add to ${p}`,
  startCarePlan: 'Start care plan',
  checkFirst: 'Or check a leaf first, then tap “Start care plan” on the result.',
  deletePlant: 'Delete plant',
  deletePlantConfirm: (p) => `Delete "${p}"? Its care steps and photos will be removed too. This can't be undone.`,
  noSteps: 'No care steps yet. Check a leaf of this plant and tap “Start care plan”.',
  timeToCheck: 'Time to check this plant',
  nextCheckIn: (d) => `Next check in ${d} day${d === 1 ? '' : 's'}`,
  checkedToday: 'Checked today',
  every: 'Every',
  days: (n) => `${n} days`,
  addToCalendar: 'Add to phone calendar',
  addToCalendarLong: 'Add the next check to your phone calendar',
  notSure: 'The scan was not sure. Take a clearer photo or ask your KVK before buying any treatment.',
  careSteps: (d, t) => `Care steps · ${d} of ${t} done`,
  earlierPlans: (n) => `Earlier care plans (${n})`,
  done: 'done',
  gettingBetter: 'Is it getting better?',
  first: 'First',
  latest: 'Latest',
  photoOf: (l) => `${l} photo`,
  addFollowUp: 'Add a follow-up',
  newFollowUp: 'New follow-up',
  removePhoto: 'Remove photo',
  photo: 'Photo',
  notePlaceholder: 'What changed? e.g. fewer spots on new leaves',
  saveFollowUp: 'Save follow-up',
  followUpPhoto: 'Follow-up photo',
  history: 'History',
  deleteEntry: 'Delete entry',
  deleteEntryLong: 'Delete this entry',
  deleteEntryConfirm: "Delete this diary entry? This can't be undone.",
};

const HI: DiaryCopy = {
  title: 'पौधा डायरी',
  subtitle: 'हर पौधे की देखभाल के कदम देखें और जानें कि वह ठीक हो रहा है या नहीं।',
  newPlant: 'नया पौधा',
  close: 'बंद करें',
  namePlaceholder: 'नाम, जैसे कुएँ के पास के टमाटर',
  savePlant: 'पौधा सेव करें',
  latestScan: 'पिछला स्कैन',
  addTo: (p) => `${p} में जोड़ें`,
  startCarePlan: 'देखभाल योजना शुरू करें',
  checkFirst: 'या पहले एक पत्ती जाँचें, फिर नतीजे पर “देखभाल योजना शुरू करें” दबाएँ।',
  deletePlant: 'पौधा हटाएँ',
  deletePlantConfirm: (p) => `"${p}" हटाएँ? इसके देखभाल कदम और फ़ोटो भी हट जाएँगे। यह वापस नहीं होगा।`,
  noSteps: 'अभी कोई देखभाल कदम नहीं। इस पौधे की पत्ती जाँचें और “देखभाल योजना शुरू करें” दबाएँ।',
  timeToCheck: 'इस पौधे को जाँचने का समय',
  nextCheckIn: (d) => `अगली जाँच ${d} दिन में`,
  checkedToday: 'आज जाँच लिया',
  every: 'हर',
  days: (n) => `${n} दिन`,
  addToCalendar: 'फ़ोन कैलेंडर में जोड़ें',
  addToCalendarLong: 'अगली जाँच फ़ोन कैलेंडर में जोड़ें',
  notSure: 'स्कैन पक्का नहीं था। कोई दवा ख़रीदने से पहले साफ़ फ़ोटो लें या अपने KVK से पूछें।',
  careSteps: (d, t) => `देखभाल कदम · ${t} में से ${d} पूरे`,
  earlierPlans: (n) => `पिछली देखभाल योजनाएँ (${n})`,
  done: 'पूरे',
  gettingBetter: 'क्या पौधा ठीक हो रहा है?',
  first: 'पहली',
  latest: 'नई',
  photoOf: (l) => `${l} फ़ोटो`,
  addFollowUp: 'नई जाँच जोड़ें',
  newFollowUp: 'नई जाँच',
  removePhoto: 'फ़ोटो हटाएँ',
  photo: 'फ़ोटो',
  notePlaceholder: 'क्या बदला? जैसे नई पत्तियों पर कम धब्बे',
  saveFollowUp: 'जाँच सेव करें',
  followUpPhoto: 'जाँच की फ़ोटो',
  history: 'इतिहास',
  deleteEntry: 'एंट्री हटाएँ',
  deleteEntryLong: 'यह एंट्री हटाएँ',
  deleteEntryConfirm: 'यह डायरी एंट्री हटाएँ? यह वापस नहीं होगा।',
};

const ML: DiaryCopy = {
  title: 'ചെടി ഡയറി',
  subtitle: 'ഓരോ ചെടിയുടെയും പരിചരണ ഘട്ടങ്ങൾ പിന്തുടരുക, അത് മെച്ചപ്പെടുന്നുണ്ടോ എന്ന് കാണുക.',
  newPlant: 'പുതിയ ചെടി',
  close: 'അടയ്ക്കുക',
  namePlaceholder: 'പേര്, ഉദാ. കിണറിനടുത്തുള്ള തക്കാളി',
  savePlant: 'ചെടി സേവ് ചെയ്യുക',
  latestScan: 'അവസാന സ്കാൻ',
  addTo: (p) => `${p}-ലേക്ക് ചേർക്കുക`,
  startCarePlan: 'പരിചരണ പദ്ധതി തുടങ്ങുക',
  checkFirst: 'അല്ലെങ്കിൽ ആദ്യം ഒരു ഇല പരിശോധിച്ച്, ഫലത്തിൽ “പരിചരണ പദ്ധതി തുടങ്ങുക” അമർത്തുക.',
  deletePlant: 'ചെടി നീക്കം ചെയ്യുക',
  deletePlantConfirm: (p) => `"${p}" നീക്കം ചെയ്യണോ? അതിന്റെ പരിചരണ ഘട്ടങ്ങളും ഫോട്ടോകളും പോകും. ഇത് തിരികെ കിട്ടില്ല.`,
  noSteps: 'ഇതുവരെ പരിചരണ ഘട്ടങ്ങളില്ല. ഈ ചെടിയുടെ ഇല പരിശോധിച്ച് “പരിചരണ പദ്ധതി തുടങ്ങുക” അമർത്തുക.',
  timeToCheck: 'ഈ ചെടി പരിശോധിക്കാൻ സമയമായി',
  nextCheckIn: (d) => `അടുത്ത പരിശോധന ${d} ദിവസത്തിനുള്ളിൽ`,
  checkedToday: 'ഇന്ന് പരിശോധിച്ചു',
  every: 'ഓരോ',
  days: (n) => `${n} ദിവസം`,
  addToCalendar: 'ഫോൺ കലണ്ടറിൽ ചേർക്കുക',
  addToCalendarLong: 'അടുത്ത പരിശോധന ഫോൺ കലണ്ടറിൽ ചേർക്കുക',
  notSure: 'സ്കാൻ ഉറപ്പില്ല. മരുന്ന് വാങ്ങും മുമ്പ് വ്യക്തമായ ഫോട്ടോ എടുക്കുക അല്ലെങ്കിൽ KVK-യോട് ചോദിക്കുക.',
  careSteps: (d, t) => `പരിചരണ ഘട്ടങ്ങൾ · ${t}-ൽ ${d} പൂർത്തിയായി`,
  earlierPlans: (n) => `മുൻ പരിചരണ പദ്ധതികൾ (${n})`,
  done: 'പൂർത്തിയായി',
  gettingBetter: 'ചെടി മെച്ചപ്പെടുന്നുണ്ടോ?',
  first: 'ആദ്യം',
  latest: 'പുതിയത്',
  photoOf: (l) => `${l} ഫോട്ടോ`,
  addFollowUp: 'തുടർ പരിശോധന ചേർക്കുക',
  newFollowUp: 'പുതിയ തുടർ പരിശോധന',
  removePhoto: 'ഫോട്ടോ നീക്കുക',
  photo: 'ഫോട്ടോ',
  notePlaceholder: 'എന്ത് മാറി? ഉദാ. പുതിയ ഇലകളിൽ കുറവ് പാടുകൾ',
  saveFollowUp: 'സേവ് ചെയ്യുക',
  followUpPhoto: 'തുടർ പരിശോധന ഫോട്ടോ',
  history: 'ചരിത്രം',
  deleteEntry: 'എൻട്രി നീക്കുക',
  deleteEntryLong: 'ഈ എൻട്രി നീക്കുക',
  deleteEntryConfirm: 'ഈ ഡയറി എൻട്രി നീക്കം ചെയ്യണോ? ഇത് തിരികെ കിട്ടില്ല.',
};

const COPY: Partial<Record<Locale, DiaryCopy>> = { en: EN, hi: HI, ml: ML };

export function getDiaryCopy(locale: Locale): DiaryCopy {
  return COPY[locale] ?? EN;
}
