import { useEffect, useState } from 'react';
import { Bell, BellRing, Check, Loader2, RefreshCw, WifiOff } from 'lucide-react';
import { Button, Card } from '../ui/primitives';
import { cn } from '../ui/styles';
import {
  APP_VERSION, checkForUpdates, isUpdateNotifyOn, setUpdateNotify, updateNotifySupport,
  useUpdateProgress, useUpdateReady, type UpdateCheckResult,
} from '../../utils/appUpdate';
import type { OfflineCopy } from './offlineCopy';
import { UpdateProgressBar } from './UpdateProgressBar';

/** "App updates" on the Offline, install & updates screen: version, a manual check, and opt-in notifications. */
export function UpdatesCard({ c }: { c: OfflineCopy }) {
  const updateReady = useUpdateReady();
  const progress = useUpdateProgress();
  const [check, setCheck] = useState<UpdateCheckResult | 'checking' | null>(null);
  const support = updateNotifySupport();
  const [notifyOn, setNotifyOn] = useState(false);
  const [notifyBusy, setNotifyBusy] = useState(false);
  const [denied, setDenied] = useState(() => support === 'supported' && Notification.permission === 'denied');

  useEffect(() => {
    let alive = true;
    isUpdateNotifyOn().then((on) => alive && setNotifyOn(on));
    return () => {
      alive = false;
    };
  }, []);

  const runCheck = async () => {
    setCheck('checking');
    setCheck(await checkForUpdates());
  };

  const toggleNotify = async () => {
    setNotifyBusy(true);
    try {
      const result = await setUpdateNotify(!notifyOn, c.notification);
      setNotifyOn(result === 'on');
      setDenied(result === 'denied');
    } finally {
      setNotifyBusy(false);
    }
  };

  // An update found here, or earlier by the app (even if its bar was dismissed with "Later").
  const available = updateReady || check === 'available';

  return (
    <section className="mb-8" aria-labelledby="app-updates-title">
      <Card className="p-5">
        <div className="flex gap-4 items-start">
          <span className="w-11 h-11 rounded-2xl bg-brand-soft text-brand flex items-center justify-center shrink-0">
            <RefreshCw size={20} />
          </span>
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-baseline justify-between gap-x-3">
              <p id="app-updates-title" className="font-bold text-ink">{c.updatesTitle}</p>
              <p className="text-[12px] text-ink-3 font-mono">{c.version(APP_VERSION)}</p>
            </div>
            <p className="mt-1 text-[13.5px] leading-relaxed text-ink-2">{c.updatesBody}</p>

            {progress && !available && <UpdateProgressBar progress={progress} c={c} className="mt-3" />}

            <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-2" role="status">
              {available ? (
                <>
                  <Button size="sm" onClick={() => window.location.reload()}>
                    <RefreshCw size={15} /> {c.updateBtn}
                  </Button>
                  <span className="text-[13px] font-medium text-brand">{c.updateFound}</span>
                </>
              ) : (
                <>
                  <Button size="sm" variant="secondary" onClick={runCheck} disabled={check === 'checking'}>
                    {check === 'checking' ? <Loader2 size={15} className="animate-spin" /> : <RefreshCw size={15} />}
                    {check === 'checking' ? c.checking : c.checkBtn}
                  </Button>
                  {check === 'up-to-date' && (
                    <span className="inline-flex items-center gap-1.5 text-[13px] font-medium text-brand"><Check size={15} /> {c.upToDate}</span>
                  )}
                  {check === 'offline' && (
                    <span className="inline-flex items-center gap-1.5 text-[13px] text-warn"><WifiOff size={15} /> {c.checkOffline}</span>
                  )}
                  {check === 'unsupported' && <span className="text-[13px] text-ink-3">{c.checkUnsupported}</span>}
                </>
              )}
            </div>
          </div>
        </div>

        {/* Opt-in notifications */}
        <div className="mt-5 pt-5 border-t border-line flex gap-4 items-start">
          <span className={cn('w-11 h-11 rounded-2xl flex items-center justify-center shrink-0', notifyOn ? 'bg-brand text-white' : 'bg-subtle text-ink-3')}>
            {notifyOn ? <BellRing size={20} /> : <Bell size={20} />}
          </span>
          <div className="min-w-0 flex-1">
            <p className="font-bold text-ink">{c.notifyTitle}</p>
            <p className="mt-1 text-[13.5px] leading-relaxed text-ink-2">{c.notifyBody}</p>
            {support === 'supported' && (
              <>
                <button
                  type="button"
                  role="switch"
                  aria-checked={notifyOn}
                  onClick={toggleNotify}
                  disabled={notifyBusy}
                  className="mt-3 inline-flex items-center gap-3 disabled:opacity-60"
                >
                  <span className={cn('relative w-11 h-6 rounded-full transition-colors', notifyOn ? 'bg-brand' : 'bg-line-strong')}>
                    <span className={cn('absolute top-0.5 w-5 h-5 rounded-full bg-white shadow transition-[left]', notifyOn ? 'left-[22px]' : 'left-0.5')} />
                  </span>
                  <span className="text-[13.5px] font-semibold text-ink">{notifyOn ? c.notifyOn : c.notifyOff}</span>
                </button>
                {denied && <p className="mt-2 text-[13px] text-warn">{c.notifyDenied}</p>}
              </>
            )}
            {support === 'needs-install' && <p className="mt-2 text-[13px] text-ink-3">{c.notifyNeedsInstall}</p>}
            {support === 'unsupported' && <p className="mt-2 text-[13px] text-ink-3">{c.notifyUnsupported}</p>}
          </div>
        </div>
      </Card>
    </section>
  );
}
