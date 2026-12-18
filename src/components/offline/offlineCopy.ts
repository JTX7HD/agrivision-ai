/**
 * Copy for the "Offline & install" screen. English and Hindi are written here; every other
 * language falls back to English (same approach as the home page copy).
 * Only describe what the app really does offline (see src/utils/offline.ts and public/sw.js).
 */
import type { Locale } from '../../i18n/types';

export interface OfflineCopy {
  menuLabel: string;
  saveForOffline: string;
  updateReady: string;
  updateBtn: string;
  updateDismiss: string;
  updateDownloading: string;
  updateFiles: (done: number, total: number) => string;
  updatesTitle: string;
  updatesBody: string;
  version: (v: string) => string;
  checkBtn: string;
  checking: string;
  upToDate: string;
  updateFound: string;
  checkOffline: string;
  checkUnsupported: string;
  notifyTitle: string;
  notifyBody: string;
  notifyOn: string;
  notifyOff: string;
  notifyDenied: string;
  notifyNeedsInstall: string;
  notifyUnsupported: string;
  notification: { title: string; body: string };
  eyebrow: string;
  title: string;
  subtitle: string;
  online: string;
  offline: string;
  devNote: string;
  setupTitle: string;
  setupBody: string;
  reload: string;
  cropsTitle: string;
  cropsSub: string;
  downloadAll: string;
  download: string;
  remove: string;
  cancel: string;
  retry: string;
  ready: string;
  notSaved: string;
  downloading: (pct: number) => string;
  aboutSize: (mb: number) => string;
  failed: string;
  needNet: string;
  sharedNote: (mb: number) => string;
  storage: (usedMb: number) => string;
  installTitle: string;
  installBody: string;
  installBtn: string;
  installed: string;
  installIos: [string, string, string];
  installManual: string;
  worksTitle: string;
  works: string[];
  needsTitle: string;
  needs: string[];
}

const en: OfflineCopy = {
  menuLabel: 'Offline, install & updates',
  saveForOffline: 'Save for offline',
  updateReady: 'New version available.',
  updateBtn: 'Update now',
  updateDismiss: 'Later',
  updateDownloading: 'Downloading update',
  updateFiles: (done, total) => `${done} of ${total} files saved`,
  updatesTitle: 'App updates',
  updatesBody: 'New versions install by themselves when you open the app with internet. You can also check now.',
  version: (v) => `Version ${v}`,
  checkBtn: 'Check for updates',
  checking: 'Checking…',
  upToDate: 'You have the latest version.',
  updateFound: 'A new version is ready.',
  checkOffline: 'No internet. Connect and try again.',
  checkUnsupported: 'Update checks work in the published app, not in this development preview.',
  notifyTitle: 'Notify me about updates',
  notifyBody: 'Get a phone notification when a new version is out. The phone finds out while AgriVision is open or in the background; installed apps on Android may also check now and then on their own.',
  notifyOn: 'Notifications on',
  notifyOff: 'Turn on',
  notifyDenied: 'Notifications are blocked for AgriVision. Allow them in your browser’s site settings, then try again.',
  notifyNeedsInstall: 'On iPhone, add AgriVision to your Home Screen first (see “Install the app” above), then turn this on from the installed app.',
  notifyUnsupported: 'This browser can’t show update notifications. The app will still tell you when you open it.',
  notification: { title: 'AgriVision update available', body: 'A new version is ready. Open AgriVision to start using it.' },
  eyebrow: 'Offline',
  title: 'Use AgriVision without internet',
  subtitle: 'Download the crops you grow while you have signal. Then you can scan them in the field with no internet.',
  online: 'Online',
  offline: 'No internet right now',
  devNote: 'Offline downloads work in the published app, not in this development preview.',
  setupTitle: 'Almost ready',
  setupBody: 'Offline support finishes setting up after one reload. Reload once while you have internet.',
  reload: 'Reload',
  cropsTitle: 'Crops for offline scanning',
  cropsSub: 'Each download is saved on this phone. Download over Wi-Fi if you can.',
  downloadAll: 'Download all',
  download: 'Download',
  remove: 'Remove',
  cancel: 'Cancel',
  retry: 'Try again',
  ready: 'Ready offline',
  notSaved: 'Not downloaded',
  downloading: (pct) => `Downloading… ${pct}%`,
  aboutSize: (mb) => `About ${mb} MB`,
  failed: 'The download stopped. Check your connection and try again.',
  needNet: 'Connect to the internet to download.',
  sharedNote: (mb) => `Your first crop also downloads the AI engine and leaf check (about ${mb} MB). All crops share them, so they download only once.`,
  storage: (mb) => `AgriVision is using about ${mb} MB on this phone.`,
  installTitle: 'Install the app',
  installBody: 'Opens from your home screen like a normal app, full screen, even without internet.',
  installBtn: 'Install app',
  installed: 'AgriVision is installed on this device.',
  installIos: ['Tap the Share button in Safari.', 'Choose “Add to Home Screen”.', 'Tap “Add”.'],
  installManual: 'Open your browser menu (⋮) and choose “Install app” or “Add to Home screen”.',
  worksTitle: 'Works without internet',
  works: [
    'Scanning the crops you downloaded',
    'Your saved scans and history',
    'Plant Diary, care plans and reminders',
    'Every screen of the app, after one visit online',
  ],
  needsTitle: 'Needs internet',
  needs: ['Live AgriChat replies', 'Downloading crops and app updates'],
};

const hi: OfflineCopy = {
  menuLabel: 'ऑफ़लाइन, इंस्टॉल और अपडेट',
  saveForOffline: 'ऑफ़लाइन के लिए सहेजें',
  updateReady: 'नया संस्करण उपलब्ध है।',
  updateBtn: 'अभी अपडेट करें',
  updateDismiss: 'बाद में',
  updateDownloading: 'अपडेट डाउनलोड हो रहा है',
  updateFiles: (done, total) => `${total} में से ${done} फ़ाइलें सहेजी गईं`,
  updatesTitle: 'ऐप अपडेट',
  updatesBody: 'इंटरनेट रहते ऐप खोलने पर नए संस्करण अपने आप इंस्टॉल हो जाते हैं। आप अभी भी जाँच सकते हैं।',
  version: (v) => `संस्करण ${v}`,
  checkBtn: 'अपडेट जाँचें',
  checking: 'जाँच हो रही है…',
  upToDate: 'आपके पास नया संस्करण है।',
  updateFound: 'नया संस्करण तैयार है।',
  checkOffline: 'इंटरनेट नहीं है। कनेक्ट करके फिर कोशिश करें।',
  checkUnsupported: 'अपडेट जाँच प्रकाशित ऐप में काम करती है, इस डेवलपमेंट प्रीव्यू में नहीं।',
  notifyTitle: 'अपडेट की सूचना दें',
  notifyBody: 'नया संस्करण आने पर फोन पर सूचना पाएँ। एग्रीविज़न खुला या बैकग्राउंड में होने पर फोन को पता चलता है; एंड्रॉइड पर इंस्टॉल ऐप कभी-कभी खुद भी जाँच सकता है।',
  notifyOn: 'सूचनाएँ चालू हैं',
  notifyOff: 'चालू करें',
  notifyDenied: 'एग्रीविज़न के लिए सूचनाएँ बंद हैं। ब्राउज़र की साइट सेटिंग में अनुमति दें, फिर कोशिश करें।',
  notifyNeedsInstall: 'iPhone पर पहले एग्रीविज़न को होम स्क्रीन पर जोड़ें (ऊपर “ऐप इंस्टॉल करें” देखें), फिर इंस्टॉल ऐप से इसे चालू करें।',
  notifyUnsupported: 'यह ब्राउज़र अपडेट सूचनाएँ नहीं दिखा सकता। ऐप खोलने पर आपको फिर भी बताया जाएगा।',
  notification: { title: 'एग्रीविज़न अपडेट उपलब्ध है', body: 'नया संस्करण तैयार है। इसे इस्तेमाल करने के लिए एग्रीविज़न खोलें।' },
  eyebrow: 'ऑफ़लाइन',
  title: 'बिना इंटरनेट एग्रीविज़न चलाएँ',
  subtitle: 'नेटवर्क रहते अपनी फसलें डाउनलोड कर लें। फिर खेत में बिना इंटरनेट भी उन्हें स्कैन कर सकते हैं।',
  online: 'ऑनलाइन',
  offline: 'अभी इंटरनेट नहीं है',
  devNote: 'ऑफ़लाइन डाउनलोड प्रकाशित ऐप में काम करते हैं, इस डेवलपमेंट प्रीव्यू में नहीं।',
  setupTitle: 'लगभग तैयार',
  setupBody: 'ऑफ़लाइन सुविधा एक बार रीलोड करने के बाद पूरी होती है। इंटरनेट रहते एक बार रीलोड करें।',
  reload: 'रीलोड करें',
  cropsTitle: 'ऑफ़लाइन स्कैन के लिए फसलें',
  cropsSub: 'हर डाउनलोड इसी फोन में सहेजा जाता है। हो सके तो वाई-फ़ाई पर डाउनलोड करें।',
  downloadAll: 'सभी डाउनलोड करें',
  download: 'डाउनलोड',
  remove: 'हटाएँ',
  cancel: 'रोकें',
  retry: 'फिर कोशिश करें',
  ready: 'ऑफ़लाइन तैयार',
  notSaved: 'डाउनलोड नहीं हुआ',
  downloading: (pct) => `डाउनलोड हो रहा है… ${pct}%`,
  aboutSize: (mb) => `लगभग ${mb} MB`,
  failed: 'डाउनलोड रुक गया। कनेक्शन जाँचें और फिर कोशिश करें।',
  needNet: 'डाउनलोड के लिए इंटरनेट से जुड़ें।',
  sharedNote: (mb) => `पहली फसल के साथ एआई इंजन और पत्ती जाँच (लगभग ${mb} MB) भी डाउनलोड होते हैं। ये सभी फसलों में साझा हैं, इसलिए एक ही बार डाउनलोड होते हैं।`,
  storage: (mb) => `एग्रीविज़न इस फोन में लगभग ${mb} MB जगह ले रहा है।`,
  installTitle: 'ऐप इंस्टॉल करें',
  installBody: 'होम स्क्रीन से आम ऐप की तरह, पूरी स्क्रीन पर खुलता है, बिना इंटरनेट भी।',
  installBtn: 'ऐप इंस्टॉल करें',
  installed: 'एग्रीविज़न इस डिवाइस पर इंस्टॉल है।',
  installIos: ['Safari में शेयर बटन दबाएँ।', '“Add to Home Screen” चुनें।', '“Add” दबाएँ।'],
  installManual: 'ब्राउज़र मेनू (⋮) खोलें और “Install app” या “Add to Home screen” चुनें।',
  worksTitle: 'बिना इंटरनेट काम करता है',
  works: [
    'डाउनलोड की गई फसलों का स्कैन',
    'आपके सहेजे स्कैन और इतिहास',
    'पौधा डायरी, देखभाल योजना और रिमाइंडर',
    'एक बार ऑनलाइन खोलने के बाद ऐप की हर स्क्रीन',
  ],
  needsTitle: 'इंटरनेट चाहिए',
  needs: ['लाइव एग्रीचैट जवाब', 'फसलें और ऐप अपडेट डाउनलोड करना'],
};

export function getOfflineCopy(locale: Locale): OfflineCopy {
  return locale === 'hi' ? hi : en;
}
