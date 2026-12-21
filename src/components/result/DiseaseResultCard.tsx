import React, { useState } from 'react';
import type { FullAnalysisResult, LimeExplanation, LeafSegmentation } from '../../models/types';
import {
  CheckCircle2, AlertTriangle, Sparkles, ArrowRight, ShieldAlert,
  BookOpen, Sprout, Edit3, Download, Eye, Layers, Loader2, ListChecks, Terminal, Camera, RotateCcw,
  MessageSquare, CalendarPlus, FlaskConical
} from 'lucide-react';
import { ONNXDebugPanel } from './ONNXDebugPanel';
import { CorrectionModal } from './CorrectionModal';
import { downloadDatasetExport } from '../../services/correctionService';
import type { LeafCorrectionRecord } from '../../models/correctionTypes';
import { useTranslation } from '../../i18n/i18nContext';
import { defaultExplainabilityEngine } from '../../services/explainability/limeExplainer';
import { getSAMStatus, defaultLeafSegmenter } from '../../services/pipeline/leafSegmentationService';
import { Button, Card, Disclosure, Eyebrow, Notice, Pill } from '../ui/primitives';
import { cn } from '../ui/styles';
import { confidenceWords, statusFromResult } from '../../utils/assessmentStatus';
import { DiagnosisReportButton } from '../report/DiagnosisReport';
import { ShareResultButton } from '../report/ShareResultButton';
import { getResultCopy } from './resultCopy';
import { useDevMode } from '../../utils/devMode';

interface DiseaseResultCardProps {
  result: FullAnalysisResult;
  onScanAnother: () => void;
  onGoToDashboard: () => void;
  onAskAgriChat?: (result: FullAnalysisResult) => void;
  onCreateCarePlan?: (result: FullAnalysisResult) => void;
}

export const DiseaseResultCard: React.FC<DiseaseResultCardProps> = ({
  result,
  onScanAnother,
  onGoToDashboard,
  onAskAgriChat,
  onCreateCarePlan
}) => {
  const { t, locale } = useTranslation();
  const rc = getResultCopy(locale);
  const devMode = useDevMode();
  const {
    crop,
    disease,
    imageUrl,
    confidence,
    confidenceLabel,
    classProbabilities,
    primaryLeaf,
    secondPrediction,
    topMargin,
    uncertainty
  } = result;

  const yoloBox = primaryLeaf?.detection?.box;
  const yoloConfidence = primaryLeaf?.detection?.confidence ? (primaryLeaf.detection.confidence * 100).toFixed(1) : null;

  const [isCorrectionOpen, setIsCorrectionOpen] = useState(false);
  const [savedCorrection, setSavedCorrection] = useState<LeafCorrectionRecord | null>(null);

  // LIME State
  // Grad-CAM arrives with the scan (tomato, potato); LIME is computed on demand.
  const gradCamExplanation: LimeExplanation | null = result.explanation?.method === 'grad-cam' ? result.explanation : null;
  const [showGradCam, setShowGradCam] = useState(true);
  const [limeExplanation, setLimeExplanation] = useState<LimeExplanation | null>(
    result.explanation && result.explanation.method !== 'grad-cam' ? result.explanation : null
  );
  const [isComputingLime, setIsComputingLime] = useState(false);
  const [limeProgress, setLimeProgress] = useState(0);
  const [limeError, setLimeError] = useState<string | null>(null);
  const [showHeatmap, setShowHeatmap] = useState(true);

  const samStatus = getSAMStatus();

  const handleRunLIME = async () => {
    setIsComputingLime(true);
    setLimeProgress(10);
    setLimeError(null);

    const targetLeafImage = primaryLeaf?.segmentation?.isolatedLeafImageUrl
      || primaryLeaf?.detection?.croppedImageUrl
      || imageUrl;

    try {
      const expl = await defaultExplainabilityEngine.generateDetailedExplanation(
        targetLeafImage,
        result as any,
        result.predictedClassIndex,
        { numPatchesGrid: 4, numSamples: 16 },
        (p) => setLimeProgress(p)
      );
      setLimeExplanation(expl);
      setShowHeatmap(true);
    } catch (err) {
      setLimeError(err instanceof Error ? err.message : String(err));
    } finally {
      setIsComputingLime(false);
    }
  };


  // View mode for leaf photo analysis
  const [viewMode, setViewMode] = useState<'sam_mask' | 'yolo' | 'isolated' | 'original'>('original');
  const [currentSegmentation, setCurrentSegmentation] = useState<LeafSegmentation | undefined>(primaryLeaf?.segmentation);
  const [isInteractiveSegmenting, setIsInteractiveSegmenting] = useState(false);
  const [lastPromptPoint, setLastPromptPoint] = useState<{ x: number; y: number } | null>(null);

  const handleInteractivePrompt = async (e: React.MouseEvent<HTMLDivElement>) => {
    if (viewMode !== 'sam_mask' && viewMode !== 'isolated') return;
    const rect = e.currentTarget.getBoundingClientRect();
    const clickX = (e.clientX - rect.left) / rect.width;
    const clickY = (e.clientY - rect.top) / rect.height;
    setLastPromptPoint({ x: Math.round(clickX * 100), y: Math.round(clickY * 100) });
    setIsInteractiveSegmenting(true);

    try {
      const res = await defaultLeafSegmenter.segmentLeaf(
        imageUrl,
        primaryLeaf?.detection || { id: 'manual', box: { x: 0, y: 0, width: 1, height: 1 }, confidence: 1, label: 'leaf' },
        { x: clickX, y: clickY, isNormalized: true }
      );
      setCurrentSegmentation(res);
    } catch (err) {
      console.error('Interactive MobileSAM segmentation error:', err);
    } finally {
      setIsInteractiveSegmenting(false);
    }
  };

  const handleResetToYOLO = async () => {
    setLastPromptPoint(null);
    setIsInteractiveSegmenting(true);
    try {
      const res = await defaultLeafSegmenter.segmentLeaf(
        imageUrl,
        primaryLeaf?.detection || { id: 'manual', box: { x: 0, y: 0, width: 1, height: 1 }, confidence: 1, label: 'leaf' }
      );
      setCurrentSegmentation(res);
    } catch (err) {
      console.error('Reset to YOLO prompt error:', err);
    } finally {
      setIsInteractiveSegmenting(false);
    }
  };

  // The leaf outline (MobileSAM, ~20 MB) is not computed during the scan; load it the first time
  // someone opens "How the AI decided". Also restores outlines for scans reopened from history.
  const handleTechnicalToggle = (open: boolean) => {
    if (open && primaryLeaf && !currentSegmentation?.maskDataUrl && !isInteractiveSegmenting) {
      void handleResetToYOLO();
    }
  };

  const label = (text: string) => text.replace(/[:：]\s*$/, '');
  const status = statusFromResult(result);
  const isUncertain = Boolean(uncertainty?.isUncertain);
  const isHealthy = status.kind === 'healthy';
  // Potato and chilli models are marked experimental (see docs/AUDIT_MOBILE_CHATBOT_MODELS_2026-12-03.md and docs/eval/potato_tanzania_check.md).
  // Older saved scans have no evaluationStatus, so fall back to the crop.
  const isExperimentalModel = result.classifierInfo?.evaluationStatus
    ? result.classifierInfo.evaluationStatus === 'experimental'
    : crop.id !== 'tomato';
  // The potato model often swaps early and late blight, sometimes above 90% (see POTATO_CONFIDENCE_THRESHOLD).
  const isMaize = crop.id === 'maize';
  const isBanana = crop.id === 'banana';
  const isPotatoBlight = disease.id === 'potato-early-blight' || disease.id === 'potato-late-blight';
  const hasTechnical = Boolean(primaryLeaf || classProbabilities.length > 0);
  const meterTone = status.tone === 'warn' ? 'bg-warn' : status.tone === 'brand' ? 'bg-brand' : 'bg-danger';

  const viewModes: Array<{ id: typeof viewMode; label: string }> = [
    { id: 'original', label: 'Photo' },
    { id: 'sam_mask', label: 'Leaf mask' },
    { id: 'isolated', label: 'Isolated' },
    { id: 'yolo', label: 'Detection' },
  ];

  return (
    <div className="space-y-5 animate-fade-up">
      {/* 1. Summary */}
      <Card as="section" className="overflow-hidden">
        {/* grid-cols-1 (minmax(0,1fr)) stops the column growing to the widest button and pushing the card off small phones. */}
        <div className="grid grid-cols-1 md:grid-cols-[0.85fr_1fr]">
          <div className="relative bg-subtle aspect-[4/3] md:aspect-auto md:min-h-[360px]">
            <img src={imageUrl} alt={`${t.results.imageAnalyzed}: ${crop.name}`} className="absolute inset-0 w-full h-full object-cover" />
            <div className="absolute top-4 left-4 inline-flex items-center gap-1.5 h-7 px-3 rounded-full bg-white/90 backdrop-blur text-[12px] font-semibold text-ink">
              <span>{crop.icon}</span> {crop.name}
            </div>
          </div>

          <div className="min-w-0 p-6 sm:p-8 flex flex-col">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <Eyebrow>{isUncertain ? t.results.uncertainCondition : t.results.diseaseClassification}</Eyebrow>
              <Pill tone={status.tone} dot>{status.label}</Pill>
            </div>

            <h1 className="mt-3 text-[30px] sm:text-[36px] leading-[1.08] font-extrabold text-ink tracking-[-0.02em] break-words">
              {disease.name}
            </h1>
            {disease.scientificName && <p className="mt-1 text-sm italic text-ink-3">{disease.scientificName}</p>}

            <div className="mt-6">
              <div className="flex items-baseline justify-between gap-3 text-sm">
                <span className="font-semibold text-ink">{confidenceWords(confidence, isUncertain)}</span>
                <span className="font-mono text-ink-2">{confidence.toFixed(1)}%</span>
              </div>
              <div className="mt-2 h-2 rounded-full bg-subtle overflow-hidden">
                <div className={cn('h-full rounded-full transition-all duration-700', meterTone)} style={{ width: `${Math.min(100, Math.max(2, confidence))}%` }} />
              </div>
            </div>

            <p className="mt-5 text-[15px] leading-relaxed text-ink-2">{status.hint}</p>

            {/* Buttons sit side by side when they fit and wrap to the next line when they don't, so none can
                stick out of the card on any screen width (or in longer Hindi/Malayalam labels). */}
            <div className="mt-auto pt-6 flex flex-wrap gap-2.5">
              {onCreateCarePlan && (
                <Button size="lg" className="flex-auto" onClick={() => onCreateCarePlan(result)}>
                  <CalendarPlus size={18} /> {rc.startCarePlan}
                </Button>
              )}
              {onAskAgriChat && (
                <Button size="lg" variant="secondary" className="flex-auto" onClick={() => onAskAgriChat(result)}>
                  <MessageSquare size={18} /> {rc.askAgriChat}
                </Button>
              )}
              <DiagnosisReportButton result={result} className="flex-auto" />
              <ShareResultButton result={result} className="flex-auto" />
            </div>
          </div>
        </div>
      </Card>

      {/* 2. Safety notices */}
      {isUncertain && (
        <Card as="section" data-testid="primary-uncertainty-banner" className="p-5 sm:p-6 border-warn/30 bg-warn-soft/60">
          <div className="flex items-start gap-3">
            <AlertTriangle className="w-5 h-5 text-warn shrink-0 mt-0.5" />
            <div className="min-w-0 flex-1">
              <p className="font-semibold text-ink">
                {uncertainty?.isAmbiguous ? t.uncertainty.ambiguousTitle : t.uncertainty.lowConfidenceTitle}
              </p>
              {uncertainty?.isAmbiguous && <p className="mt-1 text-sm font-medium text-ink">{t.uncertainty.closeScores}</p>}
              <p className="mt-1 text-sm text-ink-2 leading-relaxed">{uncertainty?.warningMessage || t.uncertainty.expertAdvice}</p>
              {secondPrediction && (
                <div className="mt-4 grid sm:grid-cols-2 gap-2">
                  {[
                    { label: label(t.results.topConfidence), name: disease.name, p: confidence },
                    { label: label(t.results.runnerUp), name: secondPrediction.displayName, p: secondPrediction.probability },
                  ].map((c) => (
                    <div key={c.label} className="flex items-center justify-between gap-3 p-3 rounded-xl bg-surface border border-line">
                      <div className="min-w-0">
                        <p className="text-[11px] font-semibold uppercase tracking-wide text-ink-3">{c.label}</p>
                        <p className="text-sm font-semibold text-ink truncate">{c.name}</p>
                      </div>
                      <span className="font-mono text-sm text-ink-2">{c.p.toFixed(1)}%</span>
                    </div>
                  ))}
                </div>
              )}
              <div className="mt-4">
                <Button size="sm" variant="secondary" onClick={onScanAnother}>
                  <RotateCcw size={14} /> Retake photo
                </Button>
              </div>
            </div>
          </div>
        </Card>
      )}

      {isExperimentalModel && !isBanana && (
        <Notice tone="warn" icon={FlaskConical} title={`The ${crop.name.split(' (')[0].toLowerCase()} model is still being tested`}>
          In our own checks this model made frequent mistakes, sometimes with high confidence. Treat this result as a
          first guess only, and confirm with your local agriculture officer (KVK) before buying any treatment.
        </Notice>
      )}

      {isMaize && (
        <Notice tone="warn" icon={AlertTriangle} title="This model knows only 6 maize problems">
          <p>
            It can name Common Rust, Gray Leaf Spot, Northern Leaf Blight, Lethal Necrosis, Streak Virus or Healthy. Other
            maize diseases, pests and nutrient problems are not in it, and are often called Common Rust or Northern Leaf
            Blight, sometimes with high confidence. If the leaf does not look like the signs listed below, ask your local
            agriculture officer (KVK). The virus results are checked on fewer kinds of photos than the others, so do not
            pull up plants on this result alone.
          </p>
        </Notice>
      )}

      {isBanana && (
        <Notice tone="warn" icon={AlertTriangle} title="This model knows only 2 banana diseases">
          <p>
            It can name Black Sigatoka, Fusarium (Panama) wilt or Healthy. Other banana problems (other leaf spots, bunchy top,
            Moko or bacterial wilt, nutrient problems, pests) are not in it and may be named as one of these. It was trained
            and tested only on photos from Tanzania, so it has not been proven on other farms and cameras. Fusarium wilt cannot
            be confirmed from a leaf: cut the stem and look for brown streaks inside, and ask your local agriculture officer
            (KVK) before you remove plants.
          </p>
        </Notice>
      )}

      {isPotatoBlight && (
        <Notice tone="warn" icon={AlertTriangle} title="Early and late blight can look alike">
          <p>
            The AI often mixes up these two, sometimes with high confidence. Check the leaf yourself before you treat:
          </p>
          <ul className="mt-2 space-y-1.5 list-disc pl-5">
            <li>
              <strong className="font-semibold text-ink">Early blight:</strong> dark brown, dry spots with rings like a
              target, often with a yellow edge, starting on the oldest, lowest leaves.
            </li>
            <li>
              <strong className="font-semibold text-ink">Late blight:</strong> pale, water-soaked patches that turn
              brown or black, often at leaf tips and edges, sometimes with white fuzz underneath in damp weather. It
              spreads within days.
            </li>
          </ul>
          <p className="mt-2">
            If you are not sure which one it is, ask your local agriculture officer (KVK) before buying a spray, as
            the two are treated differently.
          </p>
        </Notice>
      )}

      {isHealthy && (
        <Notice tone="info" icon={ShieldAlert} title="Looks healthy, but worth a second look">
          If you see spots, yellowing or curling, check again with a clear photo or ask an expert. AI can miss early
          spots, mites under the leaf, or virus mottling in outdoor light, so also check the underside of leaves and
          nearby plants, and take another photo in 2–3 days.
        </Notice>
      )}

      {/* 3. What to do now */}
      {disease.generalManagement.length > 0 && (
        <Card as="section" className="p-6 sm:p-8">
          <div className="flex items-center gap-3 mb-5">
            <span className="w-10 h-10 rounded-xl bg-brand-soft text-brand flex items-center justify-center">
              <ListChecks className="w-5 h-5" />
            </span>
            <div>
              <h2 className="text-xl font-bold text-ink">{t.results.management}</h2>
              <p className="text-sm text-ink-3">{rc.generalGuidance}</p>
            </div>
          </div>
          <ol className="space-y-3">
            {disease.generalManagement.map((action, idx) => (
              <li key={idx} className="flex items-start gap-4">
                <span className="w-7 h-7 rounded-full bg-brand text-white text-[12px] font-bold flex items-center justify-center shrink-0">
                  {idx + 1}
                </span>
                <span className="text-[15px] leading-relaxed text-ink pt-0.5">{action}</span>
              </li>
            ))}
          </ol>
        </Card>
      )}

      {/* 4. Confirm + prevent */}
      {(disease.commonSymptoms.length > 0 || disease.preventativeMeasures.length > 0) && (
        <div className="grid md:grid-cols-2 gap-5">
          {disease.commonSymptoms.length > 0 && (
            <Card as="section" className="p-6">
              <div className="flex items-center gap-2.5 mb-4">
                <Eye className="w-[18px] h-[18px] text-ink-2" />
                <h2 className="text-base font-bold text-ink">{t.results.commonSymptoms}</h2>
              </div>
              <ul className="space-y-2.5">
                {disease.commonSymptoms.map((symptom, idx) => (
                  <li key={idx} className="flex items-start gap-3 text-sm leading-relaxed text-ink-2">
                    <span className="w-1.5 h-1.5 rounded-full bg-ink-3 mt-2 shrink-0" />
                    {symptom}
                  </li>
                ))}
              </ul>
            </Card>
          )}
          {disease.preventativeMeasures.length > 0 && (
            <Card as="section" className="p-6">
              <div className="flex items-center gap-2.5 mb-4">
                <Sprout className="w-[18px] h-[18px] text-ink-2" />
                <h2 className="text-base font-bold text-ink">{rc.preventNextSeason}</h2>
              </div>
              <ul className="space-y-2.5">
                {disease.preventativeMeasures.map((m, idx) => (
                  <li key={idx} className="flex items-start gap-3 text-sm leading-relaxed text-ink-2">
                    <CheckCircle2 className="w-4 h-4 text-brand mt-0.5 shrink-0" />
                    {m}
                  </li>
                ))}
              </ul>
            </Card>
          )}
        </div>
      )}

      {disease.description && (
        <Card as="section" className="p-6">
          <div className="flex items-center gap-2.5 mb-2">
            <BookOpen className="w-[18px] h-[18px] text-ink-2" />
            <h2 className="text-base font-bold text-ink">{t.results.aboutDisease}</h2>
          </div>
          <p className="text-sm leading-relaxed text-ink-2">{disease.description}</p>
        </Card>
      )}

      <Notice tone="neutral" icon={AlertTriangle}>{t.results.aiDisclaimer}</Notice>

      {/* 5. How the AI decided (technical) */}
      {hasTechnical && (
        <Disclosure icon={Layers} onToggle={handleTechnicalToggle} title={rc.howDecided} subtitle={rc.howDecidedSub}>
          <div className="space-y-8">
            {/* Leaf views */}
            {primaryLeaf && (
              <div>
                <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
                  <div className="inline-flex p-1 rounded-full bg-subtle">
                    {viewModes.map((m) => (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => setViewMode(m.id)}
                        className={cn(
                          'h-8 px-3.5 rounded-full text-[13px] font-medium transition-colors',
                          viewMode === m.id ? 'bg-surface text-ink shadow-soft' : 'text-ink-2 hover:text-ink'
                        )}
                      >
                        {m.label}
                      </button>
                    ))}
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {yoloConfidence && <Pill tone="brand">Leaf found · {yoloConfidence}%</Pill>}
                    {currentSegmentation?.areaRatio !== undefined && (
                      <Pill>Leaf area · {(currentSegmentation.areaRatio * 100).toFixed(0)}%</Pill>
                    )}
                  </div>
                </div>

                <div className="relative rounded-2xl overflow-hidden bg-subtle flex items-center justify-center p-2 min-h-[240px]">
                  <div
                    className={cn('relative inline-block max-w-full select-none', (viewMode === 'sam_mask' || viewMode === 'isolated') && 'cursor-crosshair')}
                    onClick={handleInteractivePrompt}
                  >
                    <img
                      src={viewMode === 'isolated' && currentSegmentation?.isolatedLeafImageUrl ? currentSegmentation.isolatedLeafImageUrl : imageUrl}
                      alt="Analysed leaf"
                      className="max-h-[360px] max-w-full block rounded-xl object-contain"
                    />
                    {viewMode === 'sam_mask' && currentSegmentation?.maskDataUrl && (
                      <img src={currentSegmentation.maskDataUrl} alt="" className="absolute inset-0 w-full h-full object-contain pointer-events-none rounded-xl" />
                    )}
                    {viewMode === 'yolo' && yoloBox && (
                      <div
                        className="absolute border-2 border-lime bg-lime/10 pointer-events-none rounded-lg"
                        style={{
                          left: `${Math.max(0, Math.min(100, yoloBox.x * 100))}%`,
                          top: `${Math.max(0, Math.min(100, yoloBox.y * 100))}%`,
                          width: `${Math.max(2, Math.min(100, yoloBox.width * 100))}%`,
                          height: `${Math.max(2, Math.min(100, yoloBox.height * 100))}%`,
                        }}
                      >
                        <span className="absolute -top-6 left-0 bg-lime text-ink font-semibold text-[11px] px-2 py-0.5 rounded-md whitespace-nowrap">
                          Leaf {yoloConfidence ? `${yoloConfidence}%` : ''}
                        </span>
                      </div>
                    )}
                    {lastPromptPoint && (viewMode === 'sam_mask' || viewMode === 'isolated') && (
                      <div
                        className="absolute w-3.5 h-3.5 -ml-1.5 -mt-1.5 rounded-full border-2 border-white bg-brand pointer-events-none animate-ping"
                        style={{ left: `${lastPromptPoint.x}%`, top: `${lastPromptPoint.y}%` }}
                      />
                    )}
                    {isInteractiveSegmenting && (
                      <div className="absolute inset-0 bg-white/50 backdrop-blur-[2px] flex items-center justify-center rounded-xl">
                        <span className="inline-flex items-center gap-2 h-9 px-4 rounded-full bg-surface text-sm text-ink shadow-soft">
                          <Loader2 className="w-4 h-4 animate-spin text-brand" /> Updating mask…
                        </span>
                      </div>
                    )}
                  </div>
                </div>

                <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 text-[12.5px] text-ink-3">
                  <span>
                    {viewMode === 'sam_mask' || viewMode === 'isolated'
                      ? lastPromptPoint
                        ? `Mask point at (${lastPromptPoint.x}%, ${lastPromptPoint.y}%).`
                        : 'Tap the leaf to refine the mask.'
                      : currentSegmentation?.isRealSAM
                      ? 'MobileSAM (TinyViT-5M) isolates the leaf without changing the classifier input.'
                      : samStatus.statusMessage}
                  </span>
                  {lastPromptPoint && (
                    <button type="button" onClick={handleResetToYOLO} className="font-medium text-brand hover:underline">
                      Reset mask
                    </button>
                  )}
                </div>
              </div>
            )}

            {/* Top matches */}
            {classProbabilities.length > 0 && (
              <div>
                <div className="flex items-center justify-between mb-3">
                  <h3 className="text-sm font-bold text-ink">{t.results.topProbabilities}</h3>
                  {topMargin !== undefined && (
                    <span className="text-[12px] font-mono text-ink-3">{t.results.margin} {topMargin.toFixed(1)}</span>
                  )}
                </div>
                <div className="space-y-3">
                  {classProbabilities.slice(0, 3).map((item, idx) => (
                    <div key={item.classIndex}>
                      <div className="flex items-center justify-between text-sm mb-1.5">
                        <span className={cn('truncate', idx === 0 ? 'font-semibold text-ink' : 'text-ink-2')}>{item.displayName}</span>
                        <span className="font-mono text-ink-2">{item.probability.toFixed(1)}%</span>
                      </div>
                      <div className="h-1.5 rounded-full bg-subtle overflow-hidden">
                        <div
                          className={cn('h-full rounded-full', idx === 0 ? 'bg-brand' : 'bg-line-strong')}
                          style={{ width: `${Math.min(100, Math.max(0, item.probability))}%` }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
                <p className="mt-3 text-[12.5px] text-ink-3">
                  {t.results.confidenceLevel} {confidenceLabel} · {result.classifierInfo?.modelName || 'MobileNetV3 classifier'}
                </p>
              </div>
            )}

            {/* Grad-CAM (computed inside the model during the scan) */}
            {gradCamExplanation?.heatmapImageUrl && (
              <div className="mb-6">
                <div className="flex items-center justify-between gap-3 mb-1">
                  <h3 className="text-sm font-bold text-ink">Grad-CAM heatmap</h3>
                  <button onClick={() => setShowGradCam(!showGradCam)} className="text-[12.5px] font-medium text-brand hover:underline">
                    {showGradCam ? 'Hide overlay' : 'Show overlay'}
                  </button>
                </div>
                <p className="text-[13px] text-ink-2 mb-4">
                  Shows which parts of the photo the AI relied on most for this answer. It is worked out from the same
                  model run as the diagnosis, so it matches what the model actually saw (the centre square of your photo).
                </p>
                <div className="grid grid-cols-2 gap-3 mb-4">
                  <figure>
                    <div className="rounded-2xl overflow-hidden bg-subtle aspect-square">
                      <img src={imageUrl} alt="Original leaf" className="w-full h-full object-contain" />
                    </div>
                    <figcaption className="mt-1.5 text-[12px] text-ink-3 text-center">{t.results.imageAnalyzed}</figcaption>
                  </figure>
                  <figure>
                    <div className="rounded-2xl overflow-hidden bg-subtle aspect-square">
                      <img
                        src={showGradCam ? gradCamExplanation.heatmapImageUrl : imageUrl}
                        alt="Grad-CAM heatmap"
                        className={cn('w-full h-full', showGradCam ? 'object-cover' : 'object-contain')}
                      />
                    </div>
                    <figcaption className="mt-1.5 text-[12px] text-ink-3 text-center">{label(t.lime.explainedClass)} {disease.name}</figcaption>
                  </figure>
                </div>
                {gradCamExplanation.topFeatures && gradCamExplanation.topFeatures.length > 0 && (
                  <ul className="divide-y divide-line border border-line rounded-2xl mb-4">
                    {gradCamExplanation.topFeatures.map((feat, idx) => (
                      <li key={idx} className="flex items-center justify-between gap-3 px-4 py-2.5 text-[13px]">
                        <span className="flex items-center gap-2 text-ink-2 min-w-0">
                          <span className="w-2 h-2 rounded-full shrink-0 bg-danger" />
                          <span className="truncate">{feat.description}</span>
                        </span>
                        <span className="font-mono font-semibold text-ink-2">{Math.round(feat.importance * 100)}%</span>
                      </li>
                    ))}
                  </ul>
                )}
                <p className="text-[13px] text-ink-2 mb-2">
                  Red and yellow = strongest influence, blue = little influence. Percentages are relative to the strongest area.
                </p>
                <p className="text-[12px] text-ink-3">
                  Grad-CAM shows where the AI looked, not proof of disease. If the hot areas are on the background,
                  soil or your hand instead of the leaf spots, treat the result with extra caution.
                </p>
              </div>
            )}

            {/* LIME */}
            <div>
              <div className="flex items-center justify-between gap-3 mb-1">
                <h3 className="text-sm font-bold text-ink">{t.lime.title}</h3>
                {limeExplanation?.heatmapImageUrl && (
                  <button onClick={() => setShowHeatmap(!showHeatmap)} className="text-[12.5px] font-medium text-brand hover:underline">
                    {showHeatmap ? 'Hide overlay' : 'Show overlay'}
                  </button>
                )}
              </div>
              <p className="text-[13px] text-ink-2 mb-4">
                {t.lime.description}
                {gradCamExplanation && ' Optional second check: slower, and coarser than the Grad-CAM heatmap above.'}
              </p>

              {limeExplanation?.heatmapImageUrl && (
                <div className="grid grid-cols-2 gap-3 mb-4">
                  <figure>
                    <div className="rounded-2xl overflow-hidden bg-subtle aspect-square">
                      <img src={imageUrl} alt="Original leaf" className="w-full h-full object-contain" />
                    </div>
                    <figcaption className="mt-1.5 text-[12px] text-ink-3 text-center">{t.results.imageAnalyzed}</figcaption>
                  </figure>
                  <figure>
                    <div className="rounded-2xl overflow-hidden bg-subtle aspect-square">
                      <img src={showHeatmap ? limeExplanation.heatmapImageUrl : imageUrl} alt="Explanation heatmap" className="w-full h-full object-contain" />
                    </div>
                    <figcaption className="mt-1.5 text-[12px] text-ink-3 text-center">{label(t.lime.explainedClass)} {disease.name}</figcaption>
                  </figure>
                </div>
              )}

              {limeExplanation?.topFeatures && limeExplanation.topFeatures.length > 0 && (
                <ul className="divide-y divide-line border border-line rounded-2xl mb-4">
                  {limeExplanation.topFeatures.map((feat, idx) => {
                    const pos = feat.importance >= 0;
                    return (
                      <li key={idx} className="flex items-center justify-between gap-3 px-4 py-2.5 text-[13px]">
                        <span className="flex items-center gap-2 text-ink-2 min-w-0">
                          <span className={cn('w-2 h-2 rounded-full shrink-0', pos ? 'bg-brand' : 'bg-danger')} />
                          <span className="truncate">{feat.description}</span>
                        </span>
                        <span className={cn('font-mono font-semibold', pos ? 'text-brand' : 'text-danger')}>
                          {pos ? '+' : ''}{(feat.importance * 100).toFixed(1)}%
                        </span>
                      </li>
                    );
                  })}
                </ul>
              )}

              {limeExplanation?.heatmapImageUrl && <p className="text-[13px] text-ink-2 mb-4">{t.lime.interpretationGuide}</p>}
              {limeExplanation?.summary && <p className="text-[13px] text-ink-2 mb-4">{limeExplanation.summary}</p>}
              {limeError && <Notice tone="danger" className="mb-4">{limeError}</Notice>}

              <Button variant="secondary" size="sm" onClick={handleRunLIME} disabled={isComputingLime}>
                {isComputingLime ? (
                  <><Loader2 className="w-4 h-4 animate-spin" /> {t.lime.computing} {limeProgress}%</>
                ) : limeExplanation?.heatmapImageUrl ? (
                  <><Sparkles className="w-4 h-4" /> {t.lime.recompute}</>
                ) : (
                  <><Eye className="w-4 h-4" /> {t.lime.explainBtn}</>
                )}
              </Button>
              <p className="mt-3 text-[12px] text-ink-3">{t.lime.disclaimer}</p>
            </div>
          </div>
        </Disclosure>
      )}

      {/* 6. Feedback */}
      <Card as="section" className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        {savedCorrection ? (
          <div className="flex items-start gap-3">
            <CheckCircle2 className="w-5 h-5 text-brand shrink-0 mt-0.5" />
            <div>
              <p className="text-sm font-semibold text-ink">{t.results.groundTruthCorrected} {savedCorrection.correctedClassName}</p>
              <p className="text-[13px] text-ink-3">{rc.helpsImprove}</p>
            </div>
          </div>
        ) : (
          <div className="flex items-start gap-3">
            <Edit3 className="w-5 h-5 text-ink-3 shrink-0 mt-0.5" />
            <div>
              <p className="text-sm font-semibold text-ink">{rc.looksWrong}</p>
              <p className="text-[13px] text-ink-3">{t.results.testingNotice}</p>
            </div>
          </div>
        )}
        <Button variant="secondary" size="sm" className="shrink-0" onClick={() => setIsCorrectionOpen(true)}>
          {savedCorrection ? rc.editCorrection : t.results.correctLabel}
        </Button>
      </Card>

      {/* 7. Developer diagnostics (developer mode only) */}
      {devMode && (
        <Disclosure icon={Terminal} title="Developer diagnostics" subtitle="Model runtime, tensors and dataset export">
          <div className="space-y-4">
            <ONNXDebugPanel result={result} />
            <Button variant="secondary" size="sm" onClick={() => downloadDatasetExport('json')}>
              <Download className="w-4 h-4" /> {t.results.exportDataset}
            </Button>
          </div>
        </Disclosure>
      )}

      {/* 8. Navigation */}
      <div className="flex flex-col sm:flex-row gap-2.5 pt-3">
        <Button size="lg" className="sm:flex-1" onClick={onScanAnother}>
          <Camera size={18} /> {t.results.analyzeAnother}
        </Button>
        <Button size="lg" variant="ghost" onClick={onGoToDashboard}>
          {t.results.goToDashboard} <ArrowRight size={17} />
        </Button>
      </div>

      <CorrectionModal
        isOpen={isCorrectionOpen}
        onClose={() => setIsCorrectionOpen(false)}
        result={result}
        onCorrectionSuccess={(record) => setSavedCorrection(record)}
      />
    </div>
  );
};
