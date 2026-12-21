import { useEffect, useState } from 'react';
import { CloudRain, MapPin, RefreshCw } from 'lucide-react';
import { Button, Card } from '../ui/primitives';
import { cn } from '../ui/styles';
import { useTranslation } from '../../i18n/i18nContext';
import type { Locale } from '../../i18n/types';
import { checkLateBlight, forecastUrl, type BlightCheck } from '../../services/weather/blightRisk';

/**
 * Dashboard card: does the coming week's weather favour late blight (tomato, potato)?
 * Location is asked for only when the farmer taps the button, and is kept on this device only,
 * rounded to about 1 km. Weather comes from Open-Meteo (free, no key).
 */
const LOC_KEY = 'agrivision_weather_location';
const CACHE_KEY = 'agrivision_weather_check';
const CACHE_MS = 3 * 60 * 60 * 1000;

interface Copy {
  title: string;
  intro: string;
  checkBtn: string;
  checking: string;
  refresh: string;
  favours: (days: string) => string;
  favoursBody: string;
  watch: string;
  watchBody: string;
  clear: string;
  clearBody: string;
  denied: string;
  failed: string;
  unsupported: string;
  rule: string;
  source: string;
}

const EN: Copy = {
  title: 'Late-blight weather',
  intro: 'See if the coming week’s weather near you favours late blight on tomato and potato.',
  checkBtn: 'Check weather near me',
  checking: 'Checking…',
  refresh: 'Check again',
  favours: (days) => `Weather favours late blight from ${days}`,
  favoursBody: 'Warm, very humid days in a row are expected. Check tomato and potato leaves every day and scan any spots early.',
  watch: 'One humid, warm day ahead',
  watchBody: 'Not yet the two days in a row that favour late blight, but keep an eye on tomato and potato leaves.',
  clear: 'No late-blight weather in the next 7 days',
  clearBody: 'The forecast does not favour late blight this week. Keep checking your plants as usual.',
  denied: 'Location was not allowed. Allow location for this site to check the weather near you.',
  failed: 'Could not get the weather. Check your internet and try again.',
  unsupported: 'This device cannot share its location.',
  rule: 'Uses the Hutton criteria: 2 days in a row with nights of at least 10 °C and 6+ hours of 90 % humidity. A guide, not a forecast of disease.',
  source: 'Weather data: Open-Meteo.com',
};

const COPY: Partial<Record<Locale, Copy>> = {
  en: EN,
  hi: {
    title: 'झुलसा रोग का मौसम',
    intro: 'देखें कि आपके पास अगले हफ़्ते का मौसम टमाटर और आलू में झुलसा (लेट ब्लाइट) के लिए अनुकूल है या नहीं।',
    checkBtn: 'मेरे पास का मौसम देखें',
    checking: 'देख रहे हैं…',
    refresh: 'फिर से देखें',
    favours: (days) => `${days} से मौसम झुलसा रोग के अनुकूल है`,
    favoursBody: 'लगातार गर्म और बहुत नम दिन आने वाले हैं। टमाटर और आलू की पत्तियाँ रोज़ देखें और कोई धब्बा दिखे तो जल्दी स्कैन करें।',
    watch: 'आगे एक गर्म, नम दिन है',
    watchBody: 'अभी लगातार दो अनुकूल दिन नहीं हैं, पर टमाटर और आलू की पत्तियों पर नज़र रखें।',
    clear: 'अगले 7 दिनों में झुलसा रोग का मौसम नहीं',
    clearBody: 'इस हफ़्ते का मौसम झुलसा रोग के अनुकूल नहीं है। पौधों की जाँच हमेशा की तरह करते रहें।',
    denied: 'लोकेशन की अनुमति नहीं मिली। मौसम देखने के लिए इस साइट को लोकेशन की अनुमति दें।',
    failed: 'मौसम नहीं मिल सका। इंटरनेट जाँचें और फिर कोशिश करें।',
    unsupported: 'यह डिवाइस अपनी लोकेशन नहीं बता सकता।',
    rule: 'हटन मापदंड पर आधारित: लगातार 2 दिन, रात कम से कम 10 °C और 6+ घंटे 90 % नमी। यह एक संकेत है, रोग की भविष्यवाणी नहीं।',
    source: 'मौसम डेटा: Open-Meteo.com',
  },
  ml: {
    title: 'ബ്ലൈറ്റ് രോഗ കാലാവസ്ഥ',
    intro: 'വരുന്ന ആഴ്ചയിലെ കാലാവസ്ഥ തക്കാളിയിലും ഉരുളക്കിഴങ്ങിലും ലേറ്റ് ബ്ലൈറ്റിന് അനുകൂലമാണോ എന്ന് നോക്കുക.',
    checkBtn: 'എന്റെ അടുത്തുള്ള കാലാവസ്ഥ നോക്കുക',
    checking: 'നോക്കുന്നു…',
    refresh: 'വീണ്ടും നോക്കുക',
    favours: (days) => `${days} മുതൽ കാലാവസ്ഥ ലേറ്റ് ബ്ലൈറ്റിന് അനുകൂലം`,
    favoursBody: 'തുടർച്ചയായി ചൂടും വളരെ ഈർപ്പവുമുള്ള ദിവസങ്ങൾ വരുന്നു. തക്കാളി, ഉരുളക്കിഴങ്ങ് ഇലകൾ ദിവസവും നോക്കുക; പാടുകൾ കണ്ടാൽ നേരത്തെ സ്കാൻ ചെയ്യുക.',
    watch: 'ഒരു ചൂടുള്ള, ഈർപ്പമുള്ള ദിവസം വരുന്നു',
    watchBody: 'തുടർച്ചയായ രണ്ട് അനുകൂല ദിവസങ്ങൾ ഇപ്പോഴില്ല, എങ്കിലും തക്കാളി, ഉരുളക്കിഴങ്ങ് ഇലകൾ ശ്രദ്ധിക്കുക.',
    clear: 'അടുത്ത 7 ദിവസം ലേറ്റ് ബ്ലൈറ്റ് കാലാവസ്ഥയില്ല',
    clearBody: 'ഈ ആഴ്ചയിലെ കാലാവസ്ഥ ലേറ്റ് ബ്ലൈറ്റിന് അനുകൂലമല്ല. ചെടികൾ പതിവുപോലെ പരിശോധിക്കുക.',
    denied: 'ലൊക്കേഷൻ അനുവദിച്ചില്ല. കാലാവസ്ഥ നോക്കാൻ ഈ സൈറ്റിന് ലൊക്കേഷൻ അനുവദിക്കുക.',
    failed: 'കാലാവസ്ഥ ലഭിച്ചില്ല. ഇന്റർനെറ്റ് പരിശോധിച്ച് വീണ്ടും ശ്രമിക്കുക.',
    unsupported: 'ഈ ഉപകരണത്തിന് ലൊക്കേഷൻ നൽകാൻ കഴിയില്ല.',
    rule: 'ഹട്ടൺ മാനദണ്ഡം: തുടർച്ചയായി 2 ദിവസം, രാത്രി കുറഞ്ഞത് 10 °C, 6+ മണിക്കൂർ 90 % ഈർപ്പം. ഇതൊരു സൂചന മാത്രം, രോഗപ്രവചനമല്ല.',
    source: 'കാലാവസ്ഥ ഡാറ്റ: Open-Meteo.com',
  },
};

interface Saved {
  at: number;
  check: BlightCheck;
}

function readJson<T>(key: string): T | null {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
}

function dayName(date: string, locale: Locale) {
  try {
    return new Date(`${date}T12:00:00`).toLocaleDateString(locale === 'en' ? 'en-IN' : locale, { weekday: 'long', day: 'numeric', month: 'short' });
  } catch {
    return date;
  }
}

export function WeatherRiskCard() {
  const { locale } = useTranslation();
  const c = COPY[locale] ?? EN;
  const [check, setCheck] = useState<BlightCheck | null>(() => readJson<Saved>(CACHE_KEY)?.check ?? null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const run = async (lat: number, lon: number) => {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(forecastUrl(lat, lon));
      if (!res.ok) throw new Error(String(res.status));
      const data = await res.json();
      const result = checkLateBlight(data.hourly);
      setCheck(result);
      localStorage.setItem(CACHE_KEY, JSON.stringify({ at: Date.now(), check: result } satisfies Saved));
    } catch {
      setError('failed');
    } finally {
      setBusy(false);
    }
  };

  const askLocation = () => {
    if (!('geolocation' in navigator)) return setError('unsupported');
    setBusy(true);
    setError(null);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const loc = { lat: Math.round(pos.coords.latitude * 100) / 100, lon: Math.round(pos.coords.longitude * 100) / 100 };
        localStorage.setItem(LOC_KEY, JSON.stringify(loc));
        run(loc.lat, loc.lon);
      },
      (err) => {
        setBusy(false);
        setError(err.code === err.PERMISSION_DENIED ? 'denied' : 'failed');
      },
      { maximumAge: 60 * 60 * 1000, timeout: 15000 }
    );
  };

  // The farmer already chose to check once: refresh quietly when the saved result is old.
  useEffect(() => {
    const loc = readJson<{ lat: number; lon: number }>(LOC_KEY);
    const saved = readJson<Saved>(CACHE_KEY);
    if (loc && (!saved || Date.now() - saved.at > CACHE_MS) && navigator.onLine) run(loc.lat, loc.lon);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const tone = check?.status === 'favours' ? 'warn' : check?.status === 'watch' ? 'watch' : 'ok';
  const heading =
    check?.status === 'favours' ? c.favours(dayName(check.huttonStarts[0], locale))
    : check?.status === 'watch' ? c.watch
    : check ? c.clear : c.title;
  const body =
    check?.status === 'favours' ? c.favoursBody
    : check?.status === 'watch' ? c.watchBody
    : check ? c.clearBody : c.intro;

  return (
    <Card
      as="section"
      aria-live="polite"
      className={cn(
        'p-5 mb-10',
        check && tone === 'warn' && 'bg-warn-soft border-warn/30',
        check && tone === 'ok' && 'bg-brand-soft border-brand/20'
      )}
    >
      <div className="flex items-start gap-3">
        <span className={cn('w-10 h-10 shrink-0 rounded-2xl flex items-center justify-center', check && tone === 'warn' ? 'bg-warn text-white' : 'bg-brand-soft text-brand')}>
          <CloudRain size={20} />
        </span>
        <div className="min-w-0 flex-1">
          {check && <p className="text-[11px] font-semibold uppercase tracking-wide text-ink-3">{c.title}</p>}
          <h2 className="font-semibold text-ink leading-snug">{heading}</h2>
          <p className="text-sm text-ink-2 mt-1 leading-relaxed">{body}</p>
          {error && <p className="text-sm text-danger mt-2">{c[error as 'denied' | 'failed' | 'unsupported']}</p>}
          <div className="flex flex-wrap items-center gap-3 mt-3">
            <Button size="sm" variant={check ? 'secondary' : 'primary'} onClick={askLocation} disabled={busy}>
              {check ? <RefreshCw size={15} className={busy ? 'animate-spin' : ''} /> : <MapPin size={15} />}
              {busy ? c.checking : check ? c.refresh : c.checkBtn}
            </Button>
          </div>
          <p className="text-[11.5px] text-ink-3 mt-3 leading-relaxed">
            {c.rule}{' '}
            <a href="https://open-meteo.com/" target="_blank" rel="noopener noreferrer" className="underline">{c.source}</a>
          </p>
        </div>
      </div>
    </Card>
  );
}
