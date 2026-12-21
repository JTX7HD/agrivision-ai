import React, { useRef, useState } from 'react';
import { Camera, ImagePlus, X, Loader2, MessageSquare, RotateCcw, AlertTriangle, CheckCircle2, HelpCircle, Ban } from 'lucide-react';
import type { CropId, FullAnalysisResult } from '../../models/types';
import { CROPS_DATA } from '../../data/cropsData';
import { analyzeLeafPipeline } from '../../services/aiService';
import { useTranslation } from '../../i18n/i18nContext';
import { Button, Card, PageHeader } from '../ui/primitives';
import { cn } from '../ui/styles';
import { MAX_FIELD_PHOTOS, MIN_CONFIDENT_PHOTOS, summariseField, type FieldPhotoOutcome, type FieldVerdict } from '../../services/fieldCheck/fieldVerdict';
import { getFieldCheckCopy } from './fieldCheckCopy';

/**
 * Field check: several leaf photos of one crop, each run through the normal scan (quality check, leaf check,
 * disease model), then one summary. Full-size photos stay in memory; only a small summary is saved.
 */
const STORE_KEY = 'agrivision_field_checks_v1';
const MIN_PHOTOS = MIN_CONFIDENT_PHOTOS;

interface PhotoItem {
  id: string;
  dataUrl: string;
  outcome?: FieldPhotoOutcome;
  result?: FullAnalysisResult;
}

interface SavedCheck {
  id: string;
  at: string;
  cropId: CropId;
  verdict: FieldVerdict;
  thumbs: string[];
}

const isHealthyId = (id: string) => id.endsWith('healthy');

function readFile(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result));
    r.onerror = reject;
    r.readAsDataURL(file);
  });
}

function thumbnail(dataUrl: string, size = 96): Promise<string> {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      const c = document.createElement('canvas');
      c.width = size; c.height = size;
      const ctx = c.getContext('2d');
      if (!ctx) return resolve('');
      const s = Math.min(img.width, img.height);
      ctx.drawImage(img, (img.width - s) / 2, (img.height - s) / 2, s, s, 0, 0, size, size);
      resolve(c.toDataURL('image/jpeg', 0.7));
    };
    img.onerror = () => resolve('');
    img.src = dataUrl;
  });
}

function loadSaved(): SavedCheck[] {
  try {
    return JSON.parse(localStorage.getItem(STORE_KEY) || '[]');
  } catch {
    return [];
  }
}

export const FieldCheckView: React.FC<{ initialCrop?: CropId; onAskAgriChat: (result: FullAnalysisResult) => void }> = ({
  initialCrop,
  onAskAgriChat,
}) => {
  const { locale } = useTranslation();
  const c = getFieldCheckCopy(locale);
  const crops = CROPS_DATA.filter((x) => x.supported);
  const [cropId, setCropId] = useState<CropId>(initialCrop && crops.some((x) => x.id === initialCrop) ? initialCrop : 'tomato');
  const [photos, setPhotos] = useState<PhotoItem[]>([]);
  const [running, setRunning] = useState<number | null>(null);
  const [verdict, setVerdict] = useState<FieldVerdict | null>(null);
  const [saved, setSaved] = useState<SavedCheck[]>(loadSaved);
  const fileRef = useRef<HTMLInputElement>(null);
  const cameraRef = useRef<HTMLInputElement>(null);

  const addFiles = async (files: FileList | null) => {
    if (!files) return;
    const room = MAX_FIELD_PHOTOS - photos.length;
    const picked = Array.from(files).filter((f) => f.type.startsWith('image/')).slice(0, room);
    const urls = await Promise.all(picked.map(readFile));
    setVerdict(null);
    setPhotos((prev) => [...prev, ...urls.map((dataUrl, i) => ({ id: `p-${Date.now()}-${i}`, dataUrl }))].slice(0, MAX_FIELD_PHOTOS));
  };

  const runAll = async () => {
    const outcomes: FieldPhotoOutcome[] = [];
    const done: PhotoItem[] = [];
    for (let i = 0; i < photos.length; i++) {
      setRunning(i + 1);
      const p = photos[i];
      let item: PhotoItem;
      try {
        const result = await analyzeLeafPipeline(p.dataUrl, cropId);
        const outcome: FieldPhotoOutcome = {
          rejected: false,
          diseaseId: result.disease.id,
          diseaseName: result.disease.name,
          isHealthy: isHealthyId(result.disease.id),
          uncertain: Boolean(result.uncertainty?.isUncertain),
          confidence: result.confidence,
        };
        item = { ...p, outcome, result };
      } catch (err) {
        item = { ...p, outcome: { rejected: true, rejectReason: err instanceof Error ? err.message : String(err) } };
      }
      outcomes.push(item.outcome!);
      done.push(item);
      setPhotos([...done, ...photos.slice(i + 1)]);
    }
    setRunning(null);
    const v = summariseField(outcomes);
    setVerdict(v);
    const thumbs = (await Promise.all(done.map((d) => thumbnail(d.dataUrl)))).filter(Boolean);
    const entry: SavedCheck = { id: `field-${Date.now()}`, at: new Date().toISOString(), cropId, verdict: v, thumbs };
    const next = [entry, ...loadSaved()].slice(0, 5);
    try {
      localStorage.setItem(STORE_KEY, JSON.stringify(next));
    } catch {
      // storage full: keep the result on screen only
    }
    setSaved(next);
  };

  const reset = () => {
    setPhotos([]);
    setVerdict(null);
  };

  const top = verdict?.diseases[0];
  const topResult = top ? photos.find((p) => p.result?.disease.id === top.diseaseId && !p.outcome?.uncertain)?.result : undefined;
  const cropLabel = (id: CropId) => crops.find((x) => x.id === id)?.name.replace(/\s*\(.*\)/, '') ?? id;

  return (
    <div className="max-w-2xl mx-auto px-5 pt-8 sm:pt-12 space-y-5 animate-fade-up">
      <PageHeader title={c.title} subtitle={c.subtitle} />

      {!verdict && (
        <Card className="p-5 sm:p-6 space-y-5">
          <div>
            <p className="text-[13px] font-semibold text-ink-2 mb-2">{c.pickCrop}</p>
            <div className="flex flex-wrap gap-2">
              {crops.map((x) => (
                <button
                  key={x.id}
                  type="button"
                  disabled={running !== null}
                  onClick={() => setCropId(x.id)}
                  className={cn(
                    'h-9 px-3.5 rounded-full text-[13px] font-semibold border transition-colors',
                    cropId === x.id ? 'bg-brand border-brand text-white' : 'bg-surface border-line text-ink hover:border-brand/40'
                  )}
                >
                  {x.icon} {cropLabel(x.id)}
                </button>
              ))}
            </div>
          </div>

          <input ref={fileRef} type="file" accept="image/*" multiple className="hidden" onChange={(e) => { addFiles(e.target.files); e.target.value = ''; }} />
          <input ref={cameraRef} type="file" accept="image/*" capture="environment" className="hidden" onChange={(e) => { addFiles(e.target.files); e.target.value = ''; }} />

          <div className="grid grid-cols-4 sm:grid-cols-5 gap-2">
            {photos.map((p, i) => (
              <div key={p.id} className="relative aspect-square">
                <img src={p.dataUrl} alt="" className={cn('w-full h-full object-cover rounded-xl border border-line', running !== null && running <= i && 'opacity-50')} />
                {running === i + 1 && (
                  <span className="absolute inset-0 flex items-center justify-center"><Loader2 className="w-6 h-6 text-white animate-spin drop-shadow" /></span>
                )}
                {running === null && (
                  <button type="button" aria-label={c.remove} onClick={() => setPhotos((prev) => prev.filter((x) => x.id !== p.id))} className="absolute -top-1.5 -right-1.5 w-6 h-6 rounded-full bg-ink text-white flex items-center justify-center">
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            ))}
            {photos.length < MAX_FIELD_PHOTOS && running === null && (
              <button type="button" onClick={() => fileRef.current?.click()} className="aspect-square rounded-xl border border-dashed border-line-strong flex flex-col items-center justify-center gap-1 text-[11px] font-semibold text-ink-2 hover:border-brand/40">
                <ImagePlus className="w-5 h-5" /> {c.addPhotos}
              </button>
            )}
          </div>

          <p className="text-[12.5px] text-ink-3">{c.photosChosen(photos.length, MAX_FIELD_PHOTOS)} · {c.tip}</p>

          <div className="flex flex-wrap gap-2.5">
            <Button variant="secondary" onClick={() => cameraRef.current?.click()} disabled={running !== null || photos.length >= MAX_FIELD_PHOTOS}>
              <Camera size={16} /> {c.takePhoto}
            </Button>
            <Button onClick={runAll} disabled={running !== null || photos.length < MIN_PHOTOS} className="flex-1 sm:flex-none">
              {running !== null ? <><Loader2 size={16} className="animate-spin" /> {c.checking(running, photos.length)}</> : c.checkAll(photos.length)}
            </Button>
          </div>
          {photos.length > 0 && photos.length < MIN_PHOTOS && <p className="text-[12.5px] text-ink-3">{c.needMore(MIN_PHOTOS)}</p>}
        </Card>
      )}

      {verdict && (
        <>
          <Card
            as="section"
            aria-live="polite"
            className={cn(
              'p-5 sm:p-6',
              verdict.kind === 'disease-found' && 'bg-warn-soft border-warn/30',
              verdict.kind === 'all-healthy' && 'bg-brand-soft border-brand/20'
            )}
          >
            <p className="text-[11px] font-semibold uppercase tracking-wide text-ink-3">{c.title} · {cropLabel(cropId)}</p>
            <h2 className="text-xl font-bold text-ink mt-1 leading-snug">
              {verdict.kind === 'disease-found' && top
                ? c.verdictDisease(top.diseaseName, top.photos, verdict.total)
                : verdict.kind === 'all-healthy'
                  ? c.allHealthy(verdict.confident)
                  : c.notEnough}
            </h2>
            {verdict.kind === 'not-enough' && <p className="text-sm text-ink-2 mt-1">{c.notEnoughBody}</p>}
            {verdict.diseases.length > 1 && (
              <p className="text-sm text-ink-2 mt-1">
                {c.alsoSeen}: {verdict.diseases.slice(1).map((d) => `${d.diseaseName} (${d.photos})`).join(', ')}
              </p>
            )}
            <p className="text-[13px] text-ink-2 mt-2">{c.counts(verdict.healthy, verdict.unclear, verdict.rejected)}</p>
            <p className="text-[12px] text-ink-3 mt-2">{c.photoCountNote}</p>
          </Card>

          {topResult && topResult.disease.generalManagement.length > 0 && (
            <Card as="section" className="p-5 sm:p-6">
              <h3 className="text-base font-bold text-ink mb-3">{c.whatToDo}: {topResult.disease.name}</h3>
              <ol className="space-y-2 list-decimal pl-5 text-sm text-ink-2 leading-relaxed">
                {topResult.disease.generalManagement.slice(0, 4).map((s, i) => <li key={i}>{s}</li>)}
              </ol>
              <Button variant="secondary" size="sm" className="mt-4" onClick={() => onAskAgriChat(topResult)}>
                <MessageSquare size={15} /> {c.askAgriChat}
              </Button>
            </Card>
          )}

          <Card as="section" className="divide-y divide-line overflow-hidden">
            {photos.map((p) => {
              const o = p.outcome;
              const tag = !o ? '' : o.rejected ? c.refused : o.uncertain ? c.notSure : o.isHealthy ? c.healthy : o.diseaseName;
              const Icon = !o ? HelpCircle : o.rejected ? Ban : o.uncertain ? HelpCircle : o.isHealthy ? CheckCircle2 : AlertTriangle;
              return (
                <div key={p.id} className="flex items-center gap-3 p-3">
                  <img src={p.dataUrl} alt="" className="w-12 h-12 rounded-lg object-cover border border-line shrink-0" />
                  <div className="min-w-0 flex-1 text-[13px]">
                    <p className="font-semibold text-ink flex items-center gap-1.5">
                      <Icon className={cn('w-4 h-4 shrink-0', o?.rejected || o?.uncertain ? 'text-ink-3' : o?.isHealthy ? 'text-brand' : 'text-warn')} />
                      <span className="truncate">{tag}</span>
                    </p>
                    <p className="text-ink-3 truncate">
                      {o?.rejected ? o.rejectReason : o?.uncertain ? `${o.diseaseName} · ${Math.round(o.confidence ?? 0)}%` : `${Math.round(o?.confidence ?? 0)}%`}
                    </p>
                  </div>
                </div>
              );
            })}
          </Card>

          <p className="text-[12px] text-ink-3">{c.aiNote}</p>
          <Button variant="secondary" onClick={reset}><RotateCcw size={16} /> {c.scanAgain}</Button>
        </>
      )}

      {!verdict && running === null && saved.length > 0 && (
        <section className="space-y-2">
          <h2 className="text-[13px] font-semibold text-ink-3 px-1">{c.earlier}</h2>
          {saved.map((s) => (
            <div key={s.id} className="rounded-2xl border border-line bg-surface p-3 flex items-center gap-3">
              <div className="flex -space-x-3 shrink-0">
                {s.thumbs.slice(0, 3).map((t, i) => <img key={i} src={t} alt="" className="w-9 h-9 rounded-lg border-2 border-surface object-cover" />)}
              </div>
              <div className="min-w-0 text-[13px]">
                <p className="font-semibold text-ink truncate">
                  {s.verdict.kind === 'disease-found' && s.verdict.diseases[0]
                    ? c.verdictDisease(s.verdict.diseases[0].diseaseName, s.verdict.diseases[0].photos, s.verdict.total)
                    : s.verdict.kind === 'all-healthy' ? c.allHealthy(s.verdict.confident) : c.notEnough}
                </p>
                <p className="text-ink-3">{cropLabel(s.cropId)} · {new Date(s.at).toLocaleDateString(undefined, { day: 'numeric', month: 'short' })}</p>
              </div>
            </div>
          ))}
        </section>
      )}
    </div>
  );
};
