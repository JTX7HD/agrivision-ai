import { useCallback, useEffect, useState } from 'react';
import { CheckCircle2, Download, HardDrive, Loader2, ShieldCheck, Smartphone, Wifi, WifiOff } from 'lucide-react';
import {
  OFFLINE_CROPS, downloadOfflinePack, formatOfflineBytes, getOfflineReadiness, getPackSizeBytes,
  type OfflineCropId, type OfflineDownloadProgress, type OfflineReadiness
} from '../utils/offline';

type InstallEvent = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: string }>;
};

export function OfflineSetupPanel({ onScan }: { onScan: (crop: OfflineCropId) => void }) {
  const [statuses, setStatuses] = useState<Partial<Record<OfflineCropId, OfflineReadiness>>>({});
  const [online, setOnline] = useState(() => navigator.onLine);
  const [includeSam, setIncludeSam] = useState(false);
  const [activeCrop, setActiveCrop] = useState<OfflineCropId | null>(null);
  const [progress, setProgress] = useState<OfflineDownloadProgress | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [storage, setStorage] = useState<{ usage: number; quota: number } | null>(null);
  const [installEvent, setInstallEvent] = useState<InstallEvent | null>(null);

  const refresh = useCallback(async () => {
    const result = await Promise.all(OFFLINE_CROPS.map(async (crop) =>
      [crop.id, await getOfflineReadiness(crop.id, includeSam)] as const
    ));
    setStatuses(Object.fromEntries(result) as Partial<Record<OfflineCropId, OfflineReadiness>>);
    try {
      const estimate = await navigator.storage?.estimate?.();
      if (estimate?.quota) setStorage({ quota: estimate.quota, usage: estimate.usage || 0 });
    } catch {
      // Storage estimates are optional; the real cache check above is authoritative.
    }
  }, [includeSam]);

  useEffect(() => {
    void refresh();
    const update = () => { setOnline(navigator.onLine); void refresh(); };
    window.addEventListener('online', update);
    window.addEventListener('offline', update);
    document.addEventListener('visibilitychange', update);
    navigator.serviceWorker?.addEventListener('controllerchange', update);
    return () => {
      window.removeEventListener('online', update);
      window.removeEventListener('offline', update);
      document.removeEventListener('visibilitychange', update);
      navigator.serviceWorker?.removeEventListener('controllerchange', update);
    };
  }, [refresh]);

  useEffect(() => {
    const capture = (event: Event) => {
      event.preventDefault();
      setInstallEvent(event as InstallEvent);
    };
    window.addEventListener('beforeinstallprompt', capture);
    return () => window.removeEventListener('beforeinstallprompt', capture);
  }, []);

  const prepare = async (crop: OfflineCropId) => {
    setActiveCrop(crop);
    setProgress(null);
    setError(null);
    setSuccess(null);
    try {
      const status = await downloadOfflinePack(crop, includeSam, setProgress);
      if (!status.ready) throw new Error('Offline pack is incomplete.');
      setSuccess(OFFLINE_CROPS.find((c) => c.id === crop)?.name + ' is prepared for offline scans.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to prepare offline pack.');
    } finally {
      setActiveCrop(null);
      await refresh();
    }
  };

  const install = async () => {
    if (!installEvent) return;
    try {
      await installEvent.prompt();
      await installEvent.userChoice;
    } catch {
      setError('Browser installation prompt was unavailable. Use the browser menu to add AgriVision to your home screen.');
    } finally {
      setInstallEvent(null);
    }
  };

  return (
    <div className="max-w-4xl mx-auto px-5 pt-8 sm:pt-12 pb-12 space-y-6 animate-fade-up">
      <header className="space-y-3">
        <div className="flex items-center gap-2 text-brand text-xs uppercase tracking-widest font-bold">
          <WifiOff size={16} /> Offline-first farming
        </div>
        <h1 className="text-[30px] sm:text-[40px] font-bold tracking-tight text-ink">Download for Offline Use</h1>
        <p className="text-ink-2 text-base max-w-2xl">
          Connect once to download your crop AI models, then take leaf photos and run scans directly on your phone without mobile data.
        </p>
      </header>

      <section className="rounded-3xl border border-line bg-surface p-5 sm:p-6 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <span className="flex items-center gap-2 font-semibold text-ink">
            {online ? <Wifi size={20} className="text-brand" /> : <WifiOff size={20} />}
            {online ? 'Internet connection detected' : 'Device appears offline'}
          </span>
          {storage && <span className="text-xs text-ink-2 flex items-center gap-1">
            <HardDrive size={14} /> {formatOfflineBytes(storage.usage)} used of {formatOfflineBytes(storage.quota)} browser quota
          </span>}
        </div>
        <p className="text-sm text-ink-2">
          Download while connected to Wi-Fi. Use this screen to confirm the app, ONNX runtime, and model files are cached.
          Storage may be cleared by your browser, so recheck before visiting a field.
        </p>
        <label className="flex gap-3 items-center cursor-pointer border-t border-line pt-3 text-sm text-ink">
          <input type="checkbox" className="accent-brand w-4 h-4" checked={includeSam}
            disabled={activeCrop !== null} onChange={(e) => setIncludeSam(e.target.checked)} />
          Also download optional MobileSAM leaf-outline models (+{formatOfflineBytes(11018056 + 8742607)})
        </label>
        <p className="text-xs text-ink-3">MobileSAM helps visual explanations. The default disease scan does not need it.</p>
      </section>

      <section className="grid gap-4 md:grid-cols-3" aria-label="Download crop packs">
        {OFFLINE_CROPS.map((crop) => {
          const status = statuses[crop.id];
          const ready = status?.ready ?? false;
          const busy = activeCrop === crop.id;
          return (
            <div key={crop.id} className="rounded-3xl border border-line bg-surface p-5 flex flex-col gap-4">
              <div className="flex items-start justify-between">
                <span className="text-4xl" aria-hidden="true">{crop.emoji}</span>
                {ready ? (
                  <span className="inline-flex items-center gap-1 text-[11px] font-bold text-brand">
                    <CheckCircle2 size={15} /> Ready offline
                  </span>
                ) : <span className="text-[11px] font-medium text-ink-3">Not fully prepared</span>}
              </div>
              <div>
                <h2 className="font-bold text-xl text-ink">{crop.name}</h2>
                <p className="text-sm text-ink-2">
                  Classifier + shared YOLO detector · {formatOfflineBytes(getPackSizeBytes(crop.id, includeSam))}
                </p>
              </div>
              <div className="mt-auto space-y-3">
                {busy && progress && (
                  <div role="status" aria-live="polite" className="space-y-1.5">
                    <div className="flex justify-between text-xs text-ink-2">
                      <span className="truncate max-w-[160px]">{progress.file}</span>
                      <span>{progress.percent}%</span>
                    </div>
                    <div className="h-2 rounded-full bg-subtle overflow-hidden">
                      <div className="bg-brand h-full transition-all" style={{ width: progress.percent + '%' }} />
                    </div>
                  </div>
                )}
                <button
                  type="button"
                  disabled={activeCrop !== null || !online}
                  onClick={() => void prepare(crop.id)}
                  className="w-full h-11 rounded-xl bg-brand text-white text-sm font-semibold flex items-center justify-center gap-2 disabled:opacity-50"
                >
                  {busy ? <Loader2 size={17} className="animate-spin" /> : ready ? <ShieldCheck size={17} /> : <Download size={17} />}
                  {busy ? 'Preparing…' : ready ? 'Verify / repair pack' : 'Download offline pack'}
                </button>
                {ready && (
                  <button type="button" onClick={() => onScan(crop.id)}
                    className="w-full h-10 rounded-xl border border-line text-ink text-sm font-semibold hover:bg-subtle">
                    Scan {crop.name} leaf
                  </button>
                )}
                {!ready && status && (
                  <p className="text-xs text-ink-3">
                    {status.missingModels.length
                      ? status.missingModels.length + ' AI model file(s) need caching'
                      : 'Checking the installed app shell and AI runtime'}
                  </p>
                )}
              </div>
            </div>
          );
        })}
      </section>

      {error && <p role="alert" className="rounded-2xl bg-danger-soft text-danger p-4 text-sm">{error}</p>}
      {success && <p role="status" className="rounded-2xl bg-brand-soft text-brand-ink p-4 text-sm">{success}</p>}

      <section className="rounded-3xl border border-line bg-surface p-5 sm:p-6 space-y-4">
        <div className="flex items-center gap-2">
          <Smartphone size={21} className="text-brand" />
          <h2 className="font-bold text-lg text-ink">Install AgriVision on your phone</h2>
        </div>
        <ol className="list-decimal pl-5 space-y-2 text-sm text-ink-2">
          <li>Open the HTTPS AgriVision website while online.</li>
          <li>Download the offline crop packs you need and confirm they show <strong>Ready offline</strong>.</li>
          <li>On Android Chrome, choose <strong>Install app</strong> or <strong>Add to Home screen</strong> in the browser menu. On iPhone Safari, choose <strong>Share → Add to Home Screen</strong>.</li>
          <li>Open the installed app once while connected, then test a leaf scan with airplane mode enabled.</li>
        </ol>
        {installEvent && (
          <button type="button" onClick={() => void install()}
            className="h-11 px-5 rounded-xl bg-brand text-white text-sm font-semibold">
            Install AgriVision
          </button>
        )}
        <p className="text-xs text-ink-3">
          Offline: scanning, built-in AgriChat guide, and local diary. Internet required: live AI replies, live weather, cloud sync and new downloads.
          Photo/camera permission and available storage are still required. Installing a PWA does not guarantee permanent cache retention.
        </p>
      </section>
    </div>
  );
}
