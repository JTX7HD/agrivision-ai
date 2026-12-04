/**
 * Copy for the cinematic home page. English and Hindi are written here; every other
 * language falls back to its existing translated home strings where an equivalent exists
 * (headline, description, steps, crops, CTA) and to English for the new story sections.
 */
import type { Locale } from '../../i18n/types';
import type { TranslationDictionary } from '../../i18n/types';

export interface HomeCopy {
  eyebrow: string;
  heroTitle: string;
  heroSub: string;
  scanLeaf: string;
  seeHow: string;
  trustOnDevice: string;
  trustLanguages: string;
  trustCare: string;
  cropsEyebrow: string;
  cropBlurb: { tomato: string; potato: string; chilli: string };
  scanCrop: (crop: string) => string;
  conditions: (n: number) => string;
  comingSoon: string;
  scannerEyebrow: string;
  scannerTitle: string;
  scannerBody: string;
  scannerStages: [string, string, string];
  illustration: string;
  chatEyebrow: string;
  chatTitle: string;
  chatBody: string;
  chatQ: string;
  chatA: string;
  chatCta: string;
  chatNote: string;
  diaryEyebrow: string;
  diaryTitle: string;
  diaryBody: string;
  diaryDay1: string;
  diaryDay7: string;
  diaryCta: string;
  diaryNote: string;
  offlineEyebrow: string;
  offlineTitle: string;
  offlineBody: string;
  offlineChip: string;
  phoneStatus: string;
  aboutEyebrow: string;
  aboutTitle: string;
  aboutBody: string;
  modelsTitle: string;
  models: { name: string; desc: string }[];
  researchBasis: string;
  researchDesc: string;
  reportTitle: string;
  reportBody: string;
  reportPdf: string;
  reportOnline: string;
  reportSpec: string;
  safety: string;
}

const en: HomeCopy = {
  eyebrow: 'AI crop companion',
  heroTitle: 'Nature Meets Intelligence.',
  heroSub: 'Meet the AI companion helping you understand your crops, care for your plants, and grow with confidence.',
  scanLeaf: 'Scan your leaf',
  seeHow: 'See how it works',
  trustOnDevice: 'Photos are analysed on your phone',
  trustLanguages: '23 languages',
  trustCare: 'Care plans & follow-ups',
  cropsEyebrow: 'Supported crops',
  cropBlurb: {
    tomato: 'Spots, rings and yellowing on tomato leaves, checked early before they spread.',
    potato: 'Blight moves fast in wet weather. Catch the first signs on the leaf.',
    chilli: 'Curling, spotting and discoloured leaves, with a quick second opinion.',
  },
  scanCrop: (crop) => `Scan ${crop}`,
  conditions: (n) => `${n} leaf classes, incl. healthy`,
  comingSoon: 'Coming soon',
  scannerEyebrow: 'AI scanner',
  scannerTitle: 'One photo. A careful second look.',
  scannerBody:
    'AgriVision finds the leaf, looks for disease patterns and tells you how sure it is, including when it is not sure.',
  scannerStages: ['Finding the leaf', 'Looking for patterns', 'Checking confidence'],
  illustration: 'Illustration, not a real result',
  chatEyebrow: 'AgriChat',
  chatTitle: 'Plain answers to your crop questions.',
  chatBody:
    'Ask about symptoms, watering or what to do after a scan. AgriChat explains in plain words, replies in your chosen language when online, and tells you when to talk to an expert.',
  chatQ: 'The lower leaves on my tomato have brown rings. What should I do?',
  chatA:
    'Brown rings on lower leaves can be a sign of early blight. Remove the worst leaves, water at the base, and scan a leaf for a closer look. If it spreads quickly, contact your local agriculture officer.',
  chatCta: 'Open AgriChat',
  chatNote: 'Example conversation',
  diaryEyebrow: 'Plant Diary',
  diaryTitle: 'See how each plant changes over time.',
  diaryBody:
    'Save a scan to a plant, get a reminder to check again, and compare photos side by side to see whether your care is working.',
  diaryDay1: 'Day 1 · first photo',
  diaryDay7: 'Day 7 · your next photo',
  diaryCta: 'Open Plant Diary',
  diaryNote: 'Example layout',
  offlineEyebrow: 'Works offline',
  offlineTitle: 'The AI lives on your phone.',
  offlineBody:
    'After you scan a crop once with internet, its model is saved on your device. Out in the field without signal, you can keep scanning.',
  offlineChip: 'On-device model',
  phoneStatus: 'No signal · scanning still works',
  aboutEyebrow: 'About the project',
  aboutTitle: 'About AgriVision AI',
  aboutBody:
    'AgriVision AI helps farmers identify crop disease early using computer vision, so problems can be treated before they spread.',
  modelsTitle: 'Methodology',
  models: [
    { name: 'YOLO11', desc: 'Locates the leaf within the photo.' },
    { name: 'MobileSAM', desc: 'Separates the leaf from its background.' },
    { name: 'MobileNetV3 · YOLO-cls', desc: 'Crop classifiers that identify the likely condition, on-device.' },
    { name: 'LIME', desc: 'Highlights which parts of the leaf influenced the result.' },
  ],
  researchBasis: 'Research basis (IEEE Access 2025)',
  researchDesc:
    '"Hierarchical Multi-Stage Framework for Robust and Explainable Tomato Leaf Disease Identification." Built as an agricultural decision-support tool for smallholder farmers.',
  reportTitle: 'Project report & technical specification',
  reportBody:
    'The complete 56-page B.Tech capstone report (APJ Abdul Kalam Technological University) covering requirements, architecture, MobileNetV3 / YOLO models, image-quality gating and LIME explainability.',
  reportPdf: 'Report PDF · 3.8 MB',
  reportOnline: 'Read online',
  reportSpec: 'Technical spec (.md)',
  safety: 'Decision support only. For serious or spreading problems, confirm with an agronomist.',
};

const hi: HomeCopy = {
  ...en,
  eyebrow: 'एआई फसल साथी',
  heroTitle: 'प्रकृति और बुद्धिमत्ता का मेल।',
  heroSub: 'आपका एआई साथी, जो आपकी फसल को समझने, पौधों की देखभाल करने और भरोसे के साथ खेती करने में मदद करता है।',
  scanLeaf: 'अपनी पत्ती स्कैन करें',
  seeHow: 'देखें यह कैसे काम करता है',
  trustOnDevice: 'फोटो की जाँच आपके फोन पर ही होती है',
  trustLanguages: '23 भाषाएँ',
  trustCare: 'देखभाल योजना और फॉलो-अप',
  cropsEyebrow: 'समर्थित फसलें',
  cropBlurb: {
    tomato: 'टमाटर की पत्तियों पर धब्बे, छल्ले और पीलापन, फैलने से पहले ही पहचानें।',
    potato: 'नमी में झुलसा रोग तेज़ी से फैलता है। पत्ती पर शुरुआती लक्षण पकड़ें।',
    chilli: 'मुड़ती, धब्बेदार और बदरंग पत्तियों पर तुरंत दूसरी राय।',
  },
  scanCrop: (crop) => `${crop} स्कैन करें`,
  conditions: (n) => `${n} पत्ती वर्ग, स्वस्थ सहित`,
  comingSoon: 'जल्द आ रहा है',
  scannerEyebrow: 'एआई स्कैनर',
  scannerTitle: 'एक फोटो। ध्यान से दूसरी नज़र।',
  scannerBody: 'एग्रीविज़न पत्ती ढूँढता है, रोग के पैटर्न देखता है और बताता है कि वह कितना निश्चित है, और कब निश्चित नहीं है।',
  scannerStages: ['पत्ती ढूँढना', 'पैटर्न देखना', 'भरोसा जाँचना'],
  illustration: 'केवल चित्रण, असली परिणाम नहीं',
  chatTitle: 'फसल से जुड़े सवालों के सीधे जवाब।',
  chatBody: 'लक्षण, सिंचाई या स्कैन के बाद क्या करें, पूछें। एग्रीचैट सरल शब्दों में समझाता है, ऑनलाइन होने पर आपकी चुनी भाषा में जवाब देता है, और बताता है कि कब विशेषज्ञ से बात करनी चाहिए।',
  chatQ: 'मेरे टमाटर की निचली पत्तियों पर भूरे छल्ले हैं। क्या करूँ?',
  chatA: 'निचली पत्तियों पर भूरे छल्ले अगेती झुलसा का संकेत हो सकते हैं। सबसे खराब पत्तियाँ हटाएँ, जड़ के पास पानी दें और ध्यान से देखने के लिए एक पत्ती स्कैन करें। तेज़ी से फैले तो अपने कृषि अधिकारी से संपर्क करें।',
  chatCta: 'एग्रीचैट खोलें',
  chatNote: 'उदाहरण बातचीत',
  diaryEyebrow: 'पौधा डायरी',
  diaryTitle: 'देखें हर पौधा समय के साथ कैसे बदलता है।',
  diaryBody: 'स्कैन को पौधे से जोड़ें, दोबारा जाँचने का रिमाइंडर पाएँ, और फोटो की तुलना करके देखें कि देखभाल असर कर रही है या नहीं।',
  diaryDay1: 'दिन 1 · पहली फोटो',
  diaryDay7: 'दिन 7 · आपकी अगली फोटो',
  diaryCta: 'पौधा डायरी खोलें',
  diaryNote: 'उदाहरण लेआउट',
  offlineEyebrow: 'बिना इंटरनेट भी',
  offlineTitle: 'एआई आपके फोन में रहता है।',
  offlineBody: 'इंटरनेट के साथ किसी फसल को एक बार स्कैन करने के बाद उसका मॉडल आपके फोन में सहेज लिया जाता है। खेत में नेटवर्क न हो तब भी स्कैन कर सकते हैं।',
  offlineChip: 'फोन पर चलने वाला मॉडल',
  phoneStatus: 'नेटवर्क नहीं · स्कैन फिर भी चालू',
  aboutEyebrow: 'परियोजना के बारे में',
  models: [
    { name: 'YOLO11', desc: 'फोटो में पत्ती की जगह ढूँढता है।' },
    { name: 'MobileSAM', desc: 'पत्ती को उसकी पृष्ठभूमि से अलग करता है।' },
    { name: 'MobileNetV3 · YOLO-cls', desc: 'फसल वर्गीकरण मॉडल, जो फोन पर ही संभावित स्थिति पहचानते हैं।' },
    { name: 'LIME', desc: 'दिखाता है कि पत्ती के किन हिस्सों ने परिणाम को प्रभावित किया।' },
  ],
  reportTitle: 'परियोजना रिपोर्ट और तकनीकी विवरण',
  reportPdf: 'रिपोर्ट PDF · 3.8 MB',
  reportOnline: 'ऑनलाइन पढ़ें',
  reportSpec: 'तकनीकी विवरण (.md)',
  safety: 'यह केवल निर्णय में सहायता है। गंभीर या फैलती समस्या के लिए कृषि विशेषज्ञ से पुष्टि करें।',
};

/** For languages without bespoke copy, reuse their existing translated hero/CTA strings. */
function fromDictionary(t: TranslationDictionary): HomeCopy {
  return {
    ...en,
    heroTitle: t.home.heroTitle,
    heroSub: t.home.heroDesc,
    scanLeaf: t.home.scanCropBtn,
    seeHow: t.home.howItWorksBtn,
    cropsEyebrow: t.home.supportedCropsTitle,
    scanCrop: () => t.home.scanCropBtn,
    // Closest existing translated caution; the new illustration labels stay English for now.
    safety: t.results.aiDisclaimer,
  };
}

/** The About background strings already exist, translated, in every locale. */
function withAbout(copy: HomeCopy, t: TranslationDictionary): HomeCopy {
  return {
    ...copy,
    aboutTitle: t.about.title,
    aboutBody: t.about.desc,
    modelsTitle: t.about.methodology,
    researchBasis: t.about.researchBasis,
    researchDesc: t.about.researchDesc,
  };
}

export function getHomeCopy(locale: Locale, t: TranslationDictionary): HomeCopy {
  if (locale === 'en') return en;
  return withAbout(locale === 'hi' ? hi : fromDictionary(t), t);
}
