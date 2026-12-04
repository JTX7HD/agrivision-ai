/**
 * Copy for the cinematic home story. English and Hindi are written here. Every other language
 * reuses its existing translated strings where an equivalent exists (hero, about, CTA, AI
 * disclaimer) and falls back to English for the new story text.
 *
 * Truthfulness rules for anything added here:
 *  - Describe only what the app does today (see src/services/pipeline/pipelineOrchestrator.ts,
 *    services/agrichat, services/diary, utils/offline.ts).
 *  - Visuals that are not real outputs must carry an "illustration"/"example" label.
 *  - No accuracy figures, testimonials or recovery claims.
 */
import type { Locale } from '../../i18n/types';
import type { TranslationDictionary } from '../../i18n/types';

export interface StageCopy { tag: string; title: string; body: string; detail: string; tech: string }

export interface HomeCopy {
  // 1 — world
  eyebrow: string;
  heroTitle: string;
  heroSub: string;
  scanLeaf: string;
  scrollCue: string;
  heroBridge: string;
  // 2 — problem
  problemTitle: string;
  problemBody: string;
  questions: [string, string, string];
  problemNote: string;
  // 3 — capture
  captureTitle: string;
  captureBody: string;
  captureBridge: string;
  phone: {
    title: string; selectCrop: string; crops: [string, string, string]; capture: string;
    framing: string; check: string; quality: [string, string, string]; qualityOk: string; readyOffline: string;
  };
  illustration: string;
  // 4 — pipeline
  pipelineEyebrow: string;
  pipelineTitle: string;
  stages: [StageCopy, StageCopy, StageCopy, StageCopy, StageCopy];
  leafTag: string;
  candidates: [string, string, string];
  recorded: string;
  resultStatus: string;
  resultName: string;
  resultLevel: string;
  disclaimer: string;
  uncertaintyTitle: string;
  uncertaintyBody: string;
  explainTitle: string;
  explainBody: string;
  climax: string;
  // 5 — action
  actionTitle: string;
  actionBody: string;
  careGroups: { verify: string; manage: string; prevent: string; expert: string };
  expertLine: string;
  carePlanBtn: string;
  carePlanCta: string;
  kbNote: string;
  // 6 — chat
  chatTitle: string;
  chatBody: string;
  chatQ: string;
  chatA: string;
  chatScan: string;
  chatGuideBadge: string;
  chatModes: string;
  chatSource: string;
  chatTopics: [string, string, string, string];
  chatCta: string;
  chatNote: string;
  // 7 — diary
  diaryTitle: string;
  diaryBody: string;
  diaryDays: [{ day: string; title: string; body: string }, { day: string; title: string; body: string }, { day: string; title: string; body: string }];
  diaryChecklist: [string, string, string];
  diaryCompare: string;
  diaryYourPhoto: string;
  diaryCta: string;
  diaryNote: string;
  // 8 — offline
  offlineTitle: string;
  offlineBody: string;
  offlineSteps: [string, string, string, string, string];
  offlineNeedsNet: string;
  noSignal: string;
  // about (strings reused from t.about where translated)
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
  // 9 — finale
  finaleTitle: string;
  finaleBody: string;
  pillars: [{ t: string; d: string }, { t: string; d: string }, { t: string; d: string }];
  exploreChat: string;
  prepareOffline: string;
  pickCrop: string;
  cropNames: { tomato: string; potato: string; chilli: string };
  safety: string;
}

const en: HomeCopy = {
  eyebrow: 'AgriVision AI',
  heroTitle: 'Every Leaf Has a Story.',
  heroSub: 'Discover the intelligence behind healthier crops.',
  scanLeaf: 'Scan a leaf',
  scrollCue: 'Scroll to see how it works',
  heroBridge: 'But what happens when a leaf starts showing signs of trouble?',

  problemTitle: 'Small Symptoms. Big Questions.',
  problemBody: 'Discoloration, spots and unusual patterns can be difficult to interpret.',
  questions: ['Disease?', 'Nutrient deficiency?', 'Environmental stress?'],
  problemNote: 'A photo can’t answer every one of these questions. It can be a good place to start.',

  captureTitle: 'One Photo. A Starting Point.',
  captureBody: 'Choose your crop, then capture or upload a clear photo of one leaf to begin an AI assessment.',
  captureBridge: 'Now, the intelligence begins.',
  phone: {
    title: 'Check a leaf',
    selectCrop: 'Select crop',
    crops: ['Tomato', 'Potato', 'Chilli'],
    capture: 'Capture or upload image',
    framing: 'Centre the affected leaf and avoid shadows or high glare.',
    check: 'Check this leaf',
    quality: ['Lighting', 'Contrast', 'Sharpness'],
    qualityOk: 'Photo looks usable',
    readyOffline: 'Ready offline',
  },
  illustration: 'Illustration of the app, not a live result',

  pipelineEyebrow: 'How the AI works',
  pipelineTitle: 'Behind Every Assessment, Layers of Intelligence.',
  stages: [
    {
      tag: 'A', tech: 'Image quality check',
      title: 'Is the photo usable?',
      body: 'First, we check whether the image is suitable for analysis.',
      detail: 'Lighting, contrast and sharpness are checked on your phone. A photo that is too dark, flat or blurry is stopped with a request to retake it.',
    },
    {
      tag: 'B', tech: 'YOLO11 leaf detector',
      title: 'Find the leaf',
      body: 'Next, YOLO helps locate the leaf within the photograph.',
      detail: 'If no leaf is found, the scan stops and asks for a closer photo of a single leaf.',
    },
    {
      tag: 'C', tech: 'MobileSAM · on request',
      title: 'See its outline',
      body: 'MobileSAM can help visualise the leaf’s shape and boundaries.',
      detail: 'It runs only when you open “How the AI decided” on a result. It isn’t part of every scan, and the disease model doesn’t use the outline.',
    },
    {
      tag: 'D', tech: 'MobileNetV3 / YOLO-cls · ONNX Runtime Web',
      title: 'Look for disease patterns',
      body: 'An on-device neural network evaluates patterns associated with supported crop conditions.',
      detail: 'Each crop has its own trained model. It looks at the whole photo, resized to 224 × 224, and runs in your browser with ONNX Runtime Web, so the photo isn’t uploaded for this step.',
    },
    {
      tag: 'E', tech: 'Confidence · Grad-CAM · LIME on request',
      title: 'Explain, and admit doubt',
      body: 'You see the likely condition, how sure the model is, and the next closest match.',
      detail: 'When the top matches are close or the score is low, the app says it isn’t sure and suggests a retake or an expert.',
    },
  ],
  leafTag: 'leaf',
  candidates: ['Most likely', 'Next closest', 'Other conditions'],
  recorded: 'Recorded from a real scan of the app’s sample photo. Not a live result.',
  resultStatus: 'Needs attention',
  resultName: 'Tomato Late Blight',
  resultLevel: 'Likely · 81.4%',
  disclaimer: 'Important: This is an AI model prediction, not a confirmed diagnosis.',
  uncertaintyTitle: 'When it isn’t sure',
  uncertaintyBody: 'Close scores or a low top score trigger an “uncertain” notice instead of a confident answer.',
  explainTitle: 'Why it said that',
  explainBody: 'For tomato and potato, a Grad-CAM heatmap from the same model run shows which areas influenced the result. LIME is available as a slower second check.',
  climax: 'AI provides clues. Good decisions require context.',

  actionTitle: 'Understanding Is Just the Beginning.',
  actionBody: 'Explore possible causes, practical prevention steps, and what to verify next.',
  careGroups: { verify: 'Symptoms to verify', manage: 'General management', prevent: 'Prevention', expert: 'When to ask an expert' },
  expertLine: 'Before using any chemical, or if the problem spreads quickly, contact your local agriculture officer (KVK).',
  carePlanBtn: 'Start care plan',
  carePlanCta: 'Scan a leaf to start a care plan',
  kbNote: 'Guidance text shown here is the app’s real guide entry for the recorded result above.',

  chatTitle: 'Questions Don’t Stop at the Scan.',
  chatBody: 'Meet AgriChat, your agricultural AI companion. Attach a scan and ask what to check next.',
  chatQ: 'What should I check if my tomato leaves have these spots?',
  chatA: 'Several conditions can cause leaf spotting. Check the pattern, which leaves are affected, and your growing conditions before deciding on next steps.',
  chatScan: 'Attached scan',
  chatGuideBadge: 'Guide mode · answers from the AgriVision guide',
  chatModes: 'Without a live AI connection, AgriChat answers from the built-in guide. With one, replies are written fresh, still grounded in the same guide, and in your language.',
  chatSource: 'Source',
  chatTopics: ['Symptoms to look for', 'What to do next', 'Prevention', 'When to call the KVK'],
  chatCta: 'Open AgriChat',
  chatNote: 'Example conversation',

  diaryTitle: 'Every Plant Has a Journey.',
  diaryBody: 'Track observations, revisit care plans, and follow changes over time.',
  diaryDays: [
    { day: 'Day 1', title: 'First observation', body: 'The scan is saved to the plant with its result and a care plan.' },
    { day: 'Day 4', title: 'Follow-up photo', body: 'A reminder asks you to check again: in 3 days, or 2 if the result was uncertain.' },
    { day: 'Day 7', title: 'Notes and monitoring', body: 'Add notes, tick off care tasks and compare photos side by side.' },
  ],
  diaryChecklist: [
    'Inspect leaf undersides and neighbouring plants',
    'Water at the base instead of overhead',
    'Capture a follow-up photo to compare',
  ],
  diaryCompare: 'Compare photos',
  diaryYourPhoto: 'Your next photo',
  diaryCta: 'Open Plant Diary',
  diaryNote: 'Example entries, not a real plant’s history',

  offlineTitle: 'Intelligence That Travels With You.',
  offlineBody: 'Scan a crop once while connected. Its model is saved on your phone, so you can keep scanning in the field without internet.',
  offlineSteps: [
    'Scan each crop once while online. Its AI model is saved on your device.',
    'Look for “Ready offline” on the scan page.',
    'Add AgriVision to your home screen from your browser menu.',
    'Out of signal, open it and scan with the saved model.',
    'Scans and diary entries are saved on this device.',
  ],
  offlineNeedsNet: 'Still needs internet: live AgriChat replies and the first download of each crop’s model.',
  noSignal: 'No signal',

  aboutEyebrow: 'About the project',
  aboutTitle: 'About AgriVision AI',
  aboutBody: 'AgriVision AI helps farmers identify crop disease early using computer vision, so problems can be treated before they spread.',
  modelsTitle: 'Methodology',
  models: [
    { name: 'YOLO11', desc: 'Locates the leaf within the photo.' },
    { name: 'MobileSAM', desc: 'Separates the leaf from its background.' },
    { name: 'MobileNetV3 · YOLO-cls', desc: 'Crop classifiers that identify the likely condition, on-device.' },
    { name: 'LIME', desc: 'Highlights which parts of the leaf influenced the result.' },
  ],
  researchBasis: 'Research basis (IEEE Access 2025)',
  researchDesc: '"Hierarchical Multi-Stage Framework for Robust and Explainable Tomato Leaf Disease Identification." Built as an agricultural decision-support tool for smallholder farmers.',
  reportTitle: 'Project report & technical specification',
  reportBody: 'The complete 56-page B.Tech capstone report (APJ Abdul Kalam Technological University) covering requirements, architecture, MobileNetV3 / YOLO models, image-quality gating and LIME explainability.',
  reportPdf: 'Report PDF · 3.8 MB',
  reportOnline: 'Read online',
  reportSpec: 'Technical spec (.md)',

  finaleTitle: 'Grow With Intelligence.',
  finaleBody: 'One connected experience for understanding crops, exploring guidance, and tracking plant health.',
  pillars: [
    { t: 'Scan', d: 'A clear photo, checked on your phone.' },
    { t: 'Understand', d: 'Likely conditions, confidence and guidance.' },
    { t: 'Monitor', d: 'Diary, reminders and photo comparisons.' },
  ],
  exploreChat: 'Explore AgriChat',
  prepareOffline: 'Prepare for offline use',
  pickCrop: 'Or start with a crop:',
  cropNames: { tomato: 'Tomato', potato: 'Potato', chilli: 'Chilli' },
  safety: 'Decision support only. For serious or spreading problems, confirm with an agronomist.',
};

const hi: HomeCopy = {
  ...en,
  eyebrow: 'एग्रीविज़न एआई',
  heroTitle: 'हर पत्ती की एक कहानी होती है।',
  heroSub: 'स्वस्थ फसलों के पीछे की समझ को जानें।',
  scanLeaf: 'पत्ती स्कैन करें',
  scrollCue: 'देखने के लिए नीचे स्क्रॉल करें',
  heroBridge: 'लेकिन जब किसी पत्ती पर परेशानी के निशान दिखने लगें, तब क्या?',

  problemTitle: 'छोटे लक्षण। बड़े सवाल।',
  problemBody: 'रंग बदलना, धब्बे और अजीब पैटर्न समझना अक्सर मुश्किल होता है।',
  questions: ['रोग?', 'पोषक तत्वों की कमी?', 'मौसम या वातावरण का तनाव?'],
  problemNote: 'हर सवाल का जवाब एक फोटो से नहीं मिल सकता। पर शुरुआत के लिए यह अच्छी जगह है।',

  captureTitle: 'एक फोटो। एक शुरुआत।',
  captureBody: 'अपनी फसल चुनें, फिर एक पत्ती की साफ़ फोटो लें या अपलोड करें और एआई जाँच शुरू करें।',
  captureBridge: 'अब, एआई का काम शुरू होता है।',
  phone: {
    title: 'पत्ती की जाँच',
    selectCrop: 'फसल चुनें',
    crops: ['टमाटर', 'आलू', 'मिर्च'],
    capture: 'फोटो लें या अपलोड करें',
    framing: 'प्रभावित पत्ती को बीच में रखें, छाया और तेज़ चमक से बचें।',
    check: 'इस पत्ती की जाँच करें',
    quality: ['रोशनी', 'कंट्रास्ट', 'स्पष्टता'],
    qualityOk: 'फोटो उपयोग लायक है',
    readyOffline: 'ऑफ़लाइन तैयार',
  },
  illustration: 'ऐप का चित्रण, असली परिणाम नहीं',

  pipelineEyebrow: 'एआई कैसे काम करता है',
  pipelineTitle: 'हर जाँच के पीछे, समझ की कई परतें।',
  stages: [
    { tag: 'A', tech: 'फोटो गुणवत्ता जाँच', title: 'क्या फोटो काम की है?', body: 'सबसे पहले हम देखते हैं कि फोटो जाँच के लायक है या नहीं।', detail: 'रोशनी, कंट्रास्ट और स्पष्टता आपके फोन पर ही जाँची जाती है। बहुत अँधेरी, फीकी या धुँधली फोटो पर दोबारा फोटो लेने को कहा जाता है।' },
    { tag: 'B', tech: 'YOLO11 पत्ती पहचान', title: 'पत्ती ढूँढना', body: 'फिर YOLO फोटो में पत्ती की जगह ढूँढने में मदद करता है।', detail: 'अगर पत्ती नहीं मिलती, तो स्कैन रुक जाता है और एक पत्ती की नज़दीकी फोटो माँगी जाती है।' },
    { tag: 'C', tech: 'MobileSAM · माँगने पर', title: 'पत्ती की रूपरेखा', body: 'MobileSAM पत्ती का आकार और किनारे दिखाने में मदद कर सकता है।', detail: 'यह तभी चलता है जब आप परिणाम पर “एआई ने कैसे तय किया” खोलते हैं। यह हर स्कैन का हिस्सा नहीं है, और रोग मॉडल इस रूपरेखा का उपयोग नहीं करता।' },
    { tag: 'D', tech: 'MobileNetV3 / YOLO-cls · ONNX Runtime Web', title: 'रोग के पैटर्न देखना', body: 'फोन पर चलने वाला न्यूरल नेटवर्क समर्थित फसल स्थितियों से जुड़े पैटर्न जाँचता है।', detail: 'हर फसल का अपना प्रशिक्षित मॉडल है। यह पूरी फोटो को 224 × 224 आकार में देखता है और ONNX Runtime Web से आपके ब्राउज़र में चलता है, इसलिए इस चरण के लिए फोटो अपलोड नहीं होती।' },
    { tag: 'E', tech: 'भरोसा · Grad-CAM · माँगने पर LIME', title: 'समझाना, और संदेह मानना', body: 'आपको संभावित स्थिति, मॉडल कितना निश्चित है, और अगला सबसे नज़दीकी मिलान दिखता है।', detail: 'जब शीर्ष मिलान पास-पास हों या स्कोर कम हो, तो ऐप बताता है कि वह निश्चित नहीं है और दोबारा फोटो या विशेषज्ञ की सलाह सुझाता है।' },
  ],
  leafTag: 'पत्ती',
  candidates: ['सबसे संभावित', 'अगला नज़दीकी', 'अन्य स्थितियाँ'],
  recorded: 'ऐप की नमूना फोटो के असली स्कैन से दर्ज। लाइव परिणाम नहीं।',
  resultStatus: 'ध्यान देने की ज़रूरत',
  resultName: 'टमाटर का पछेती झुलसा (Late Blight)',
  resultLevel: 'संभावित · 81.4%',
  disclaimer: 'महत्वपूर्ण: यह एआई मॉडल का अनुमान है, पक्की पहचान नहीं।',
  uncertaintyTitle: 'जब यह निश्चित न हो',
  uncertaintyBody: 'पास-पास के स्कोर या कम शीर्ष स्कोर पर पक्के जवाब की जगह “अनिश्चित” सूचना दिखती है।',
  explainTitle: 'ऐसा क्यों कहा',
  explainBody: 'टमाटर और आलू के लिए, उसी मॉडल रन से बना Grad-CAM हीटमैप दिखाता है कि किन हिस्सों ने परिणाम को प्रभावित किया। LIME एक धीमी दूसरी जाँच के रूप में उपलब्ध है।',
  climax: 'एआई संकेत देता है। अच्छे फ़ैसलों के लिए संदर्भ ज़रूरी है।',

  actionTitle: 'समझ तो बस शुरुआत है।',
  actionBody: 'संभावित कारण, बचाव के व्यावहारिक कदम, और आगे क्या जाँचना है, देखें।',
  careGroups: { verify: 'जाँचने लायक लक्षण', manage: 'सामान्य प्रबंधन', prevent: 'बचाव', expert: 'विशेषज्ञ से कब पूछें' },
  expertLine: 'कोई भी रसायन इस्तेमाल करने से पहले, या समस्या तेज़ी से फैले तो, अपने स्थानीय कृषि अधिकारी (KVK) से संपर्क करें।',
  carePlanBtn: 'देखभाल योजना शुरू करें',
  carePlanCta: 'देखभाल योजना के लिए पत्ती स्कैन करें',
  kbNote: 'यहाँ दिखाई गई सलाह ऊपर दर्ज परिणाम के लिए ऐप की असली गाइड प्रविष्टि है।',

  chatTitle: 'स्कैन के बाद भी सवाल रहते हैं।',
  chatBody: 'मिलिए एग्रीचैट से, आपका कृषि एआई साथी। स्कैन जोड़ें और पूछें कि आगे क्या जाँचें।',
  chatQ: 'अगर मेरे टमाटर की पत्तियों पर ऐसे धब्बे हैं तो मुझे क्या जाँचना चाहिए?',
  chatA: 'पत्तियों पर धब्बे कई कारणों से हो सकते हैं। अगला कदम तय करने से पहले धब्बों का पैटर्न, कौन-सी पत्तियाँ प्रभावित हैं, और खेत की स्थितियाँ जाँचें।',
  chatScan: 'जुड़ा हुआ स्कैन',
  chatGuideBadge: 'गाइड मोड · एग्रीविज़न गाइड से जवाब',
  chatModes: 'लाइव एआई कनेक्शन के बिना एग्रीचैट अंदर बनी गाइड से जवाब देता है। कनेक्शन होने पर जवाब नए लिखे जाते हैं, उसी गाइड पर आधारित, और आपकी भाषा में।',
  chatSource: 'स्रोत',
  chatTopics: ['किन लक्षणों को देखें', 'आगे क्या करें', 'बचाव', 'KVK को कब बुलाएँ'],
  chatCta: 'एग्रीचैट खोलें',
  chatNote: 'उदाहरण बातचीत',

  diaryTitle: 'हर पौधे का अपना सफ़र होता है।',
  diaryBody: 'निरीक्षण दर्ज करें, देखभाल योजना दोबारा देखें, और समय के साथ बदलाव पर नज़र रखें।',
  diaryDays: [
    { day: 'दिन 1', title: 'पहला निरीक्षण', body: 'स्कैन अपने परिणाम और देखभाल योजना के साथ पौधे में सहेजा जाता है।' },
    { day: 'दिन 4', title: 'फॉलो-अप फोटो', body: 'रिमाइंडर दोबारा जाँचने को कहता है: 3 दिन में, या परिणाम अनिश्चित हो तो 2 दिन में।' },
    { day: 'दिन 7', title: 'नोट्स और निगरानी', body: 'नोट्स जोड़ें, देखभाल के काम पूरे करें और फोटो की तुलना करें।' },
  ],
  diaryChecklist: ['पत्तियों के नीचे और आसपास के पौधे देखें', 'ऊपर से नहीं, जड़ के पास पानी दें', 'तुलना के लिए फॉलो-अप फोटो लें'],
  diaryCompare: 'फोटो की तुलना',
  diaryYourPhoto: 'आपकी अगली फोटो',
  diaryCta: 'पौधा डायरी खोलें',
  diaryNote: 'उदाहरण प्रविष्टियाँ, किसी असली पौधे का इतिहास नहीं',

  offlineTitle: 'समझ जो आपके साथ चलती है।',
  offlineBody: 'इंटरनेट रहते किसी फसल को एक बार स्कैन करें। उसका मॉडल आपके फोन में सहेजा जाता है, ताकि खेत में बिना इंटरनेट भी स्कैन कर सकें।',
  offlineSteps: [
    'हर फसल को एक बार ऑनलाइन स्कैन करें। उसका एआई मॉडल आपके फोन में सहेजा जाता है।',
    'स्कैन पेज पर “ऑफ़लाइन तैयार” देखें।',
    'ब्राउज़र मेनू से एग्रीविज़न को होम स्क्रीन पर जोड़ें।',
    'नेटवर्क न हो तब भी खोलें और सहेजे मॉडल से स्कैन करें।',
    'स्कैन और डायरी प्रविष्टियाँ इसी फोन में सहेजी जाती हैं।',
  ],
  offlineNeedsNet: 'इंटरनेट अब भी चाहिए: लाइव एग्रीचैट जवाब और हर फसल के मॉडल का पहला डाउनलोड।',
  noSignal: 'नेटवर्क नहीं',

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

  finaleTitle: 'समझ के साथ उगाएँ।',
  finaleBody: 'फसल समझने, सलाह देखने और पौधों की सेहत पर नज़र रखने का एक जुड़ा हुआ अनुभव।',
  pillars: [
    { t: 'स्कैन', d: 'साफ़ फोटो, आपके फोन पर जाँची गई।' },
    { t: 'समझें', d: 'संभावित स्थितियाँ, भरोसा और सलाह।' },
    { t: 'निगरानी', d: 'डायरी, रिमाइंडर और फोटो तुलना।' },
  ],
  exploreChat: 'एग्रीचैट देखें',
  prepareOffline: 'ऑफ़लाइन उपयोग की तैयारी',
  pickCrop: 'या किसी फसल से शुरू करें:',
  cropNames: { tomato: 'टमाटर', potato: 'आलू', chilli: 'मिर्च' },
  safety: 'यह केवल निर्णय में सहायता है। गंभीर या फैलती समस्या के लिए कृषि विशेषज्ञ से पुष्टि करें।',
};

/** Languages without bespoke copy reuse their existing translated hero, CTA and caution strings. */
function fromDictionary(t: TranslationDictionary): HomeCopy {
  const crop = (id: 'tomato' | 'potato' | 'chilli', fb: string) =>
    (t.crops[id as keyof typeof t.crops] || fb).replace(/\s*\(.*\)/, '');
  return {
    ...en,
    heroTitle: t.home.heroTitle,
    heroSub: t.home.heroDesc,
    scanLeaf: t.home.scanCropBtn,
    disclaimer: t.results.aiDisclaimer,
    safety: t.results.aiDisclaimer,
    cropNames: { tomato: crop('tomato', 'Tomato'), potato: crop('potato', 'Potato'), chilli: crop('chilli', 'Chilli') },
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
