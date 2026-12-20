import { useMemo, useRef, useState } from 'react';
import { Lock, ScanLine } from 'lucide-react';
import type { CropId } from '../../models/types';
import { Button, Card, Notice, PageHeader, Pill } from '../ui/primitives';
import { cn } from '../ui/styles';
import { DEMO_PHOTOS, type DemoPhoto } from './demoPhotos';

/**
 * Hidden gallery of hand-picked demo photos, for showing the app to people.
 * Not in any menu: open it with #/demo, or by tapping the version number 5 times.
 *
 * The passcode only keeps the gallery out of casual view. It is checked in the browser, and the photos
 * are ordinary files under /demo/, so anyone who looks at the app's code or guesses a photo address can see them.
 */
const PASSCODE = '0000';
const UNLOCK_KEY = 'agrivision-demo-unlocked';

const CROP_FILTERS: Array<{ id: CropId | 'all'; label: string }> = [
  { id: 'all', label: 'All' },
  { id: 'tomato', label: 'Tomato' },
  { id: 'potato', label: 'Potato' },
  { id: 'chilli', label: 'Chilli' },
  { id: 'maize', label: 'Maize' },
];

function isUnlocked(): boolean {
  try {
    return sessionStorage.getItem(UNLOCK_KEY) === '1';
  } catch {
    return false;
  }
}

export function DemoPhotosView({ onPick }: { onPick: (photo: DemoPhoto) => void }) {
  const [unlocked, setUnlocked] = useState(isUnlocked);
  return unlocked ? <Gallery onPick={onPick} /> : <PasscodeGate onUnlock={() => setUnlocked(true)} />;
}

function PasscodeGate({ onUnlock }: { onUnlock: () => void }) {
  const [code, setCode] = useState('');
  const [wrong, setWrong] = useState(false);
  const input = useRef<HTMLInputElement>(null);

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (code === PASSCODE) {
      try {
        sessionStorage.setItem(UNLOCK_KEY, '1');
      } catch {
        // private mode: stays unlocked until this screen closes
      }
      onUnlock();
      return;
    }
    setWrong(true);
    setCode('');
    input.current?.focus();
  };

  return (
    <div className="max-w-sm mx-auto px-5 pt-16 sm:pt-24 animate-fade-up">
      <Card className="p-6 sm:p-8 text-center">
        <span className="mx-auto w-12 h-12 rounded-2xl bg-subtle text-ink-2 flex items-center justify-center">
          <Lock size={22} />
        </span>
        <h1 className="mt-4 text-xl font-bold text-ink">Enter passcode</h1>
        <form onSubmit={submit} className="mt-5">
          <input
            ref={input}
            autoFocus
            type="password"
            inputMode="numeric"
            autoComplete="off"
            maxLength={8}
            aria-label="Passcode"
            aria-invalid={wrong}
            value={code}
            onChange={(e) => {
              setCode(e.target.value.replace(/\D/g, ''));
              setWrong(false);
            }}
            className={cn(
              'w-full h-12 rounded-xl border bg-canvas text-center font-mono text-xl tracking-[0.5em] text-ink outline-none focus:border-ink',
              wrong ? 'border-danger' : 'border-line-strong'
            )}
          />
          {wrong && <p className="mt-2 text-[13px] text-danger" role="alert">Wrong passcode. Try again.</p>}
          <Button type="submit" className="mt-4 w-full" disabled={!code}>
            Open
          </Button>
        </form>
      </Card>
    </div>
  );
}

function Gallery({ onPick }: { onPick: (photo: DemoPhoto) => void }) {
  const [crop, setCrop] = useState<CropId | 'all'>('all');
  const photos = useMemo(() => DEMO_PHOTOS.filter((p) => crop === 'all' || p.crop === crop), [crop]);

  return (
    <div className="max-w-5xl mx-auto px-5 pt-8 sm:pt-12 animate-fade-up">
      <PageHeader
        eyebrow="Demo photos"
        title="Photos for showing the app"
        subtitle="Tap a photo to load it into the scanner, then tap “Check this leaf”."
      />

      <Notice tone="warn" title="Hand-picked, not a measure of accuracy" className="mb-6">
        The app got each of these photos right when they were chosen, so please don’t present them as how often it is
        right. In our checks on field photos it was right on 44% of tomato photos and 33% of chilli photos. The maize photos are held-out test photos from China, and the maize model was right on 151 of 200 Common Rust and Northern Leaf Blight test photos. Avoid
        scanning healthy potato leaves on a plain background: the potato model calls them late blight.
      </Notice>

      <div className="flex flex-wrap gap-2 mb-5" role="group" aria-label="Filter by crop">
        {CROP_FILTERS.map((f) => (
          <button
            key={f.id}
            type="button"
            aria-pressed={crop === f.id}
            onClick={() => setCrop(f.id)}
            className={cn(
              'h-9 px-4 rounded-full border text-[13px] font-semibold transition-colors',
              crop === f.id ? 'bg-brand border-brand text-white' : 'bg-surface border-line text-ink-2 hover:border-brand/40'
            )}
          >
            {f.label}
          </button>
        ))}
        <span className="self-center ml-auto text-[13px] text-ink-3">{photos.length} photos</span>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">
        {photos.map((p) => (
          <button
            key={p.url}
            type="button"
            onClick={() => onPick(p)}
            className="group text-left rounded-2xl border border-line bg-surface overflow-hidden hover:border-brand/40 transition-colors"
          >
            <div className="relative aspect-square bg-subtle">
              <img src={p.url} alt={`${p.answer} (${p.crop})`} loading="lazy" className="absolute inset-0 w-full h-full object-cover" />
              <span className="absolute bottom-2 right-2 inline-flex items-center gap-1 h-7 px-2.5 rounded-full bg-ink/85 text-white text-[11.5px] font-semibold opacity-0 group-hover:opacity-100 group-focus-visible:opacity-100 transition-opacity">
                <ScanLine size={13} /> Scan
              </span>
            </div>
            <div className="p-3">
              <p className="text-[13.5px] font-semibold text-ink leading-snug">
                {p.answer}
                <span className="font-normal text-ink-3"> · {p.crop[0].toUpperCase() + p.crop.slice(1)}</span>
              </p>
              <div className="mt-1.5 flex flex-wrap gap-1.5">
                <Pill tone={p.setting === 'outdoor' ? 'brand' : 'neutral'}>{p.setting === 'outdoor' ? 'Field' : 'Lab'}</Pill>
                {p.maySeenInTraining && <Pill tone="warn">May be in training data</Pill>}
              </div>
              <p className="mt-1.5 text-[11px] leading-snug text-ink-3">{p.source}</p>
            </div>
          </button>
        ))}
      </div>
    </div>
  );
}
