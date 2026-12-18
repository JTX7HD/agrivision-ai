import { useCallback, useEffect, useRef, useState } from 'react';
import { Check, CloudDownload, Download, RotateCcw, Share, Smartphone, Trash2, Wifi, WifiOff, X } from 'lucide-react';
import { useTranslation } from '../../i18n/i18nContext';
import { Button, Card, Notice, PageHeader, Pill, SectionTitle } from '../ui/primitives';
import { cn } from '../ui/styles';
import {
  OFFLINE_CROPS, type OfflineCropId, cropOwnBytes, downloadCropForOffline, sharedBytes, isCropReadyOffline,
  offlineSupported, offlineWorkerActive, removeCropFromOffline, storageUsage,
} from '../../utils/offline';
import { promptInstall, useInstallState } from '../../utils/installPrompt';
import { getOfflineCopy, type OfflineCopy } from './offlineCopy';
import { UpdatesCard } from './UpdatesCard';

const MB = 1024 * 1024;
const CROP_IMAGE: Record<OfflineCropId, string> = {
  tomato: '/home3d/tomato.webp',
  potato: '/home3d/potato.webp',
  chilli: '/home3d/chilli.webp',
  maize: '/home3d/leaf.webp', // no maize photo yet: generic leaf picture
  banana: '/home3d/leaf.webp', // no banana photo yet: generic leaf picture
};

type CropStatus =
  | { kind: 'checking' }
  | { kind: 'ready' }
  | { kind: 'missing' }
  | { kind: 'downloading'; pct: number }
  | { kind: 'failed' };

function useOnline(): boolean {
  const [online, setOnline] = useState(() => navigator.onLine);
  useEffect(() => {
    const on = () => setOnline(true);
    const off = () => setOnline(false);
    window.addEventListener('online', on);
    window.addEventListener('offline', off);
    return () => {
      window.removeEventListener('online', on);
      window.removeEventListener('offline', off);
    };
  }, []);
  return online;
}

export function OfflinePanel() {
  const { t, locale } = useTranslation();
  const c = getOfflineCopy(locale);
  const online = useOnline();
  const supported = offlineSupported();
  const [workerActive, setWorkerActive] = useState(offlineWorkerActive);
  const [status, setStatus] = useState<Record<OfflineCropId, CropStatus>>(
    () => Object.fromEntries(OFFLINE_CROPS.map((id) => [id, { kind: 'checking' }])) as Record<OfflineCropId, CropStatus>,
  );
  const [usedMb, setUsedMb] = useState<number | null>(null);
  const aborts = useRef(new Map<OfflineCropId, AbortController>());
  const busy = Object.values(status).some((s) => s.kind === 'downloading');

  const refresh = useCallback(async () => {
    const next = {} as Record<OfflineCropId, CropStatus>;
    for (const id of OFFLINE_CROPS) next[id] = (await isCropReadyOffline(id)) ? { kind: 'ready' } : { kind: 'missing' };
    setStatus((prev) => {
      const merged = { ...next };
      // Don't overwrite a download in progress or a failure message.
      for (const id of OFFLINE_CROPS) if (prev[id].kind === 'downloading' || prev[id].kind === 'failed') merged[id] = prev[id];
      return merged;
    });
    const usage = await storageUsage();
    setUsedMb(usage ? Math.round(usage.usedBytes / MB) : null);
  }, []);

  useEffect(() => {
    if (!supported) return;
    refresh();
    const onControl = () => {
      setWorkerActive(offlineWorkerActive());
      refresh();
    };
    navigator.serviceWorker.addEventListener('controllerchange', onControl);
    const aborters = aborts.current;
    return () => {
      navigator.serviceWorker.removeEventListener('controllerchange', onControl);
      aborters.forEach((a) => a.abort());
    };
  }, [supported, refresh]);

  const download = async (id: OfflineCropId) => {
    const ac = new AbortController();
    aborts.current.set(id, ac);
    setStatus((s) => ({ ...s, [id]: { kind: 'downloading', pct: 0 } }));
    try {
      await downloadCropForOffline(
        id,
        ({ loadedBytes, totalBytes }) => {
          const pct = totalBytes > 0 ? Math.min(99, Math.floor((loadedBytes / totalBytes) * 100)) : 0;
          setStatus((s) => ({ ...s, [id]: { kind: 'downloading', pct } }));
        },
        ac.signal,
      );
      setStatus((s) => ({ ...s, [id]: (ac.signal.aborted ? { kind: 'missing' } : { kind: 'ready' }) }));
    } catch {
      setStatus((s) => ({ ...s, [id]: ac.signal.aborted ? { kind: 'missing' } : { kind: 'failed' } }));
    } finally {
      aborts.current.delete(id);
      refresh();
    }
  };

  const downloadAll = async () => {
    // One at a time: shared files are saved by the first crop and skipped by the rest.
    for (const id of OFFLINE_CROPS) {
      if (status[id].kind !== 'ready') await download(id);
    }
  };

  const remove = async (id: OfflineCropId) => {
    await removeCropFromOffline(id);
    setStatus((s) => ({ ...s, [id]: { kind: 'missing' } }));
    refresh();
  };

  const cropName = (id: OfflineCropId) => t.crops[id] ?? id;
  const allReady = OFFLINE_CROPS.every((id) => status[id].kind === 'ready');
  const canDownload = supported && workerActive && online;

  return (
    <div className="max-w-2xl mx-auto px-5 pt-8 sm:pt-12 animate-fade-up">
      <PageHeader eyebrow={c.eyebrow} title={c.title} subtitle={c.subtitle} />

      <p className={cn('mb-6 -mt-4 inline-flex items-center gap-2 text-[13px] font-medium', online ? 'text-brand' : 'text-warn')} role="status">
        {online ? <Wifi size={15} /> : <WifiOff size={15} />} {online ? c.online : c.offline}
      </p>

      {!supported && <Notice tone="info" className="mb-6">{c.devNote}</Notice>}
      {supported && !workerActive && (
        <Notice tone="warn" title={c.setupTitle} className="mb-6">
          <p>{c.setupBody}</p>
          <Button size="sm" variant="secondary" className="mt-3" onClick={() => window.location.reload()}>
            <RotateCcw size={14} /> {c.reload}
          </Button>
        </Notice>
      )}

      {/* Crops */}
      <section className="mb-8">
        <SectionTitle title={c.cropsTitle} subtitle={c.cropsSub} />
        <Card className="divide-y divide-line overflow-hidden">
          {OFFLINE_CROPS.map((id) => (
            <CropRow
              key={id}
              c={c}
              name={cropName(id)}
              image={CROP_IMAGE[id]}
              sizeMb={Math.round(cropOwnBytes(id) / MB)}
              status={status[id]}
              canDownload={canDownload && !busy}
              onDownload={() => download(id)}
              onCancel={() => aborts.current.get(id)?.abort()}
              onRemove={() => remove(id)}
            />
          ))}
        </Card>
        {!allReady && (
          <Button onClick={downloadAll} disabled={!canDownload || busy} className="mt-3 w-full sm:w-auto">
            <CloudDownload size={17} /> {c.downloadAll}
          </Button>
        )}
        <p className="mt-3 text-[12.5px] leading-relaxed text-ink-3">{c.sharedNote(Math.round(sharedBytes() / MB))}</p>
        {supported && !online && <p className="mt-1 text-[12.5px] text-warn">{c.needNet}</p>}
        {usedMb !== null && usedMb > 0 && <p className="mt-1 text-[12.5px] text-ink-3">{c.storage(usedMb)}</p>}
      </section>

      <InstallCard c={c} />

      <UpdatesCard c={c} />

      {/* What works offline */}
      <section className="mb-10 grid sm:grid-cols-2 gap-3">
        <Card className="p-5">
          <p className="text-sm font-bold text-ink mb-3">{c.worksTitle}</p>
          <ul className="space-y-2">
            {c.works.map((w) => (
              <li key={w} className="flex gap-2 text-[13.5px] leading-snug text-ink-2"><Check size={15} className="mt-0.5 shrink-0 text-brand" /> {w}</li>
            ))}
          </ul>
        </Card>
        <Card className="p-5">
          <p className="text-sm font-bold text-ink mb-3">{c.needsTitle}</p>
          <ul className="space-y-2">
            {c.needs.map((w) => (
              <li key={w} className="flex gap-2 text-[13.5px] leading-snug text-ink-2"><Wifi size={15} className="mt-0.5 shrink-0 text-ink-3" /> {w}</li>
            ))}
          </ul>
        </Card>
      </section>
    </div>
  );
}

function CropRow({
  c, name, image, sizeMb, status, canDownload, onDownload, onCancel, onRemove,
}: {
  c: OfflineCopy; name: string; image: string; sizeMb: number; status: CropStatus; canDownload: boolean;
  onDownload: () => void; onCancel: () => void; onRemove: () => void;
}) {
  return (
    <div className="flex items-center gap-3 p-4">
      <img src={image} alt="" className="w-12 h-12 object-contain shrink-0" />
      <div className="min-w-0 flex-1">
        <p className="font-semibold text-ink truncate">{name}</p>
        <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-[12.5px] text-ink-3">
          {status.kind === 'ready' && <Pill tone="brand" dot>{c.ready}</Pill>}
          {status.kind === 'missing' && <span>{c.notSaved} · {c.aboutSize(sizeMb)}</span>}
          {status.kind === 'downloading' && <span className="text-ink-2 font-medium">{c.downloading(status.pct)}</span>}
          {status.kind === 'failed' && <span className="text-danger">{c.failed}</span>}
        </div>
        {status.kind === 'downloading' && (
          <div className="mt-2 h-1.5 rounded-full bg-subtle overflow-hidden" role="progressbar" aria-valuenow={status.pct} aria-valuemin={0} aria-valuemax={100} aria-label={name}>
            <div className="h-full bg-brand transition-[width] duration-200" style={{ width: `${status.pct}%` }} />
          </div>
        )}
      </div>
      <div className="shrink-0">
        {status.kind === 'ready' && (
          <Button size="sm" variant="ghost" onClick={onRemove} aria-label={`${c.remove} ${name}`}>
            <Trash2 size={15} /> <span className="hidden sm:inline">{c.remove}</span>
          </Button>
        )}
        {(status.kind === 'missing' || status.kind === 'failed') && (
          <Button size="sm" variant="secondary" onClick={onDownload} disabled={!canDownload}>
            <Download size={15} /> {status.kind === 'failed' ? c.retry : c.download}
          </Button>
        )}
        {status.kind === 'downloading' && (
          <Button size="sm" variant="ghost" onClick={onCancel}>
            <X size={15} /> {c.cancel}
          </Button>
        )}
      </div>
    </div>
  );
}

function InstallCard({ c }: { c: OfflineCopy }) {
  const install = useInstallState();
  return (
    <section className="mb-8">
      <Card className="p-5 flex gap-4 items-start">
        <span className="w-11 h-11 rounded-2xl bg-brand-soft text-brand flex items-center justify-center shrink-0">
          <Smartphone size={20} />
        </span>
        <div className="min-w-0 flex-1">
          <p className="font-bold text-ink">{c.installTitle}</p>
          {install.kind === 'installed' ? (
            <p className="mt-1 text-[13.5px] text-brand font-medium inline-flex items-center gap-1.5"><Check size={15} /> {c.installed}</p>
          ) : (
            <>
              <p className="mt-1 text-[13.5px] leading-relaxed text-ink-2">{c.installBody}</p>
              {install.kind === 'available' && (
                <Button size="sm" className="mt-3" onClick={() => promptInstall()}>
                  <Download size={15} /> {c.installBtn}
                </Button>
              )}
              {install.kind === 'ios' && (
                <ol className="mt-3 space-y-1.5 text-[13.5px] text-ink-2">
                  {c.installIos.map((step, i) => (
                    <li key={step} className="flex gap-2 items-start">
                      <span className="w-5 h-5 rounded-full bg-ink text-white text-[11px] font-bold flex items-center justify-center shrink-0 mt-0.5">{i + 1}</span>
                      <span className="inline-flex items-center gap-1.5">{step}{i === 0 && <Share size={14} className="text-ink-3" />}</span>
                    </li>
                  ))}
                </ol>
              )}
              {install.kind === 'unavailable' && <p className="mt-2 text-[13px] text-ink-3">{c.installManual}</p>}
            </>
          )}
        </div>
      </Card>
    </section>
  );
}
