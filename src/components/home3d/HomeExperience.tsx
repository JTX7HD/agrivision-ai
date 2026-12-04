/**
 * Cinematic home page: one continuous, scroll-driven story — "from a single leaf to smarter
 * farming" — told in nine pinned chapters.
 *
 * The tomato, chilli, potato and a tomato leaf are real-time 3D on capable devices: one lazily
 * loaded WebGL canvas eases them between "anchor" slots placed in each chapter. On everything
 * else (reduced motion, Data Saver, weak devices, no WebGL) the same slots show still renders
 * of the same procedural models, and every chapter's text and buttons are unchanged.
 *
 * Scanner, chat, diary and phone visuals are illustrations of the real app and are labelled as
 * such. The only model output shown is a clearly labelled recording of a real scan of the app's
 * sample photo (story/sample.ts).
 */
import React, { Suspense, type ComponentType, lazy, useCallback, useEffect, useState } from 'react';
import type { CropId } from '../../models/types';
import { useTranslation } from '../../i18n/i18nContext';
import { getHomeCopy } from './copy';
import { useRenderTier, type RenderTier } from './capability';
import { StillsVisible } from './story/motion';
import { ChapterCapture, ChapterPipeline, ChapterProblem, ChapterWorld } from './story/chaptersIntro';
import { AboutProject, ChapterAction, ChapterChat, ChapterDiary, ChapterFinale, ChapterOffline } from './story/chaptersOutro';

type View = 'scan' | 'agrichat' | 'diary';

/* ---------------------------------------------------------
   3D canvas (lazy). If the chunk can't load (e.g. first visit
   offline), render nothing and keep the still images.
--------------------------------------------------------- */
type CanvasProps = { tier: 'high' | 'mid'; onReady: () => void; onFail: (reason: string) => void };

function CanvasUnavailable({ onFail }: CanvasProps) {
  useEffect(() => onFail('chunk-load'), [onFail]);
  return null;
}

const ProduceCanvas = lazy<ComponentType<CanvasProps>>(() =>
  import('./ProduceCanvas').catch(() => ({ default: CanvasUnavailable })),
);

class CanvasBoundary extends React.Component<{ onFail: () => void; children: React.ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  componentDidCatch() { this.props.onFail(); }
  render() { return this.state.failed ? null : this.props.children; }
}

export function HomeExperience({
  setView, onPickCrop,
}: { setView: (v: View) => void; onPickCrop: (id: CropId) => void }) {
  const { t, locale } = useTranslation();
  const copy = getHomeCopy(locale, t);
  const detected = useRenderTier();
  const [failed, setFailed] = useState(false);
  const [ready, setReady] = useState(false);
  const tier: RenderTier = failed ? 'static' : detected;

  useEffect(() => { if (tier === 'static') setReady(false); }, [tier]);

  const onReady = useCallback(() => setReady(true), []);
  const onFail = useCallback((reason?: string) => {
    if (reason) console.info(`AgriVision: showing still produce images (${reason}).`);
    setFailed(true);
  }, []);

  const scan = () => setView('scan');
  const toOffline = () => document.getElementById('story-offline')?.scrollIntoView({ behavior: 'smooth', block: 'start' });

  return (
    <StillsVisible.Provider value={tier === 'static' || !ready}>
      <div className="home3d overflow-x-clip" data-render-tier={tier} data-3d-ready={ready ? 'true' : 'false'}>
        {tier !== 'static' && (
          <CanvasBoundary onFail={() => onFail('render-error')}>
            <Suspense fallback={null}>
              <ProduceCanvas tier={tier} onReady={onReady} onFail={onFail} />
            </Suspense>
          </CanvasBoundary>
        )}
        <ChapterWorld copy={copy} onScan={scan} />
        <ChapterProblem copy={copy} />
        <ChapterCapture copy={copy} />
        <ChapterPipeline copy={copy} />
        <ChapterAction copy={copy} onScan={scan} />
        <ChapterChat copy={copy} onOpen={() => setView('agrichat')} />
        <ChapterDiary copy={copy} onOpen={() => setView('diary')} />
        <ChapterOffline copy={copy} />
        <AboutProject copy={copy} />
        <ChapterFinale
          copy={copy}
          onScan={scan}
          onChat={() => setView('agrichat')}
          onOffline={toOffline}
          onPickCrop={onPickCrop}
        />
      </div>
    </StillsVisible.Provider>
  );
}
