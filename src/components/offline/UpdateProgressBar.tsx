import { Download } from 'lucide-react';
import { cn } from '../ui/styles';
import type { UpdateProgress } from '../../utils/appUpdate';
import type { OfflineCopy } from './offlineCopy';

/**
 * Progress bar for an app update that is downloading. The numbers are real: the service worker reports
 * each file it saves (files, not bytes, so the bar can move unevenly when files differ in size).
 */
export function UpdateProgressBar({ progress, c, tone = 'light', className }: {
  progress: UpdateProgress; c: OfflineCopy; tone?: 'light' | 'dark'; className?: string;
}) {
  const dark = tone === 'dark';
  return (
    <div className={cn('min-w-0', className)} role="status">
      <div className="flex items-center justify-between gap-3 text-[13px] font-medium">
        <span className={cn('inline-flex items-center gap-1.5', dark ? 'text-white' : 'text-ink')}>
          <Download size={14} className={dark ? 'text-lime' : 'text-brand'} aria-hidden="true" /> {c.updateDownloading}
        </span>
        <span className={cn('tabular-nums', dark ? 'text-white/70' : 'text-ink-3')}>{progress.percent}%</span>
      </div>
      <div
        role="progressbar"
        aria-label={c.updateDownloading}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={progress.percent}
        aria-valuetext={c.updateFiles(progress.done, progress.total)}
        className={cn('mt-2 h-2 w-full rounded-full overflow-hidden', dark ? 'bg-white/15' : 'bg-line')}
      >
        <div
          className={cn('h-full rounded-full transition-[width] duration-300 ease-out', dark ? 'bg-lime' : 'bg-brand')}
          style={{ width: `${progress.percent}%` }}
        />
      </div>
      <p className={cn('mt-1.5 text-[12px]', dark ? 'text-white/60' : 'text-ink-3')}>{c.updateFiles(progress.done, progress.total)}</p>
    </div>
  );
}
