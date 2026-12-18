import { useState } from 'react';
import { RefreshCw } from 'lucide-react';
import { useTranslation } from '../../i18n/i18nContext';
import { useUpdateProgress, useUpdateReady } from '../../utils/appUpdate';
import { Button } from '../ui/primitives';
import { getOfflineCopy } from './offlineCopy';
import { UpdateProgressBar } from './UpdateProgressBar';

/**
 * "A new version is ready" bar, shown when a newer deploy has taken over this open tab.
 * Reloading is left to the person (never automatic), so nothing they are doing is lost.
 * Sits above the phone bottom nav, and at the bottom corner on desktop.
 */
export function UpdateNotice() {
  const ready = useUpdateReady();
  const progress = useUpdateProgress();
  const [dismissed, setDismissed] = useState(false);
  const { locale } = useTranslation();
  const c = getOfflineCopy(locale);

  // A newer version is downloading: show how far it has got (this is not dismissible; it ends by itself).
  if (!ready && progress) {
    return (
      <div className="fixed z-[60] inset-x-3 bottom-[calc(76px+env(safe-area-inset-bottom))] lg:inset-x-auto lg:right-6 lg:bottom-6 lg:w-[400px] animate-fade-up">
        <div className="rounded-2xl bg-ink text-white px-4 py-3 shadow-lift">
          <UpdateProgressBar progress={progress} c={c} tone="dark" />
        </div>
      </div>
    );
  }
  if (!ready || dismissed) return null;

  return (
    <div
      role="status"
      className="fixed z-[60] inset-x-3 bottom-[calc(76px+env(safe-area-inset-bottom))] lg:inset-x-auto lg:right-6 lg:bottom-6 lg:w-[400px] animate-fade-up"
    >
      <div className="flex items-center gap-3 rounded-2xl bg-ink text-white pl-4 pr-2 py-2 shadow-lift">
        <RefreshCw size={18} className="shrink-0 text-lime" aria-hidden="true" />
        <p className="flex-1 min-w-0 text-[13.5px] leading-snug font-medium">{c.updateReady}</p>
        <button
          type="button"
          onClick={() => setDismissed(true)}
          className="shrink-0 h-9 px-2.5 rounded-xl text-[13px] font-medium text-white/70 hover:text-white"
        >
          {c.updateDismiss}
        </button>
        <Button size="sm" variant="soft" className="shrink-0" onClick={() => window.location.reload()}>
          {c.updateBtn}
        </Button>
      </div>
    </div>
  );
}
