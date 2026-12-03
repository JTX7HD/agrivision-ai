import React from 'react';
import type { PipelineStageStatus, Crop } from '../../models/types';
import { Cpu, CheckCircle2, Loader2, ShieldCheck, Search, Scan, Layers, Eye } from 'lucide-react';
import { useTranslation } from '../../i18n/i18nContext';
import { useModelDownload } from '../../services/onnx/downloadProgress';

interface PipelineVisualizerProps {
  crop: Crop;
  imageUrl: string;
  stages: PipelineStageStatus[];
}

export const PipelineVisualizer: React.FC<PipelineVisualizerProps> = ({
  crop,
  imageUrl,
  stages
}) => {
  const { t } = useTranslation();
  const download = useModelDownload();
  const mb = (b: number) => (b / 1048576).toFixed(1);

  const getStageIcon = (stageId: string) => {
    switch (stageId) {
      case 'quality':
        return Search;
      case 'detection':
      case 'yolo':
      case 'yolo11':
        return Scan;
      case 'segmentation':
      case 'sam':
        return Layers;
      case 'onnx':
      case 'resnet50':
      case 'mobilenetv3':
        return Cpu;
      case 'lime':
        return Eye;
      default:
        return Cpu;
    }
  };

  const getLocalizedStageName = (stage: PipelineStageStatus) => {
    switch (stage.id) {
      case 'quality':
        return t.pipeline.stage1Name;
      case 'detection':
        return t.pipeline.stage2Name;
      case 'segmentation':
        return t.pipeline.stage3Name;
      case 'onnx':
        return t.pipeline.stage4Name;
      case 'lime':
        return t.pipeline.stage5Name;
      default:
        return stage.name;
    }
  };

  const getLocalizedStageDesc = (stage: PipelineStageStatus) => {
    switch (stage.id) {
      case 'quality':
        return t.pipeline.stage1Desc;
      case 'detection':
        return t.pipeline.stage2Desc;
      case 'segmentation':
        return t.pipeline.stage3Desc;
      case 'onnx':
        return t.pipeline.stage4Desc;
      case 'lime':
        return t.pipeline.stage5Desc;
      default:
        return stage.description;
    }
  };

  const doneCount = stages.filter((s) => s.status === 'completed').length;
  const failed = stages.some((s) => s.status === 'failed');
  const progress = Math.round((doneCount / Math.max(1, stages.length)) * 100);
  const stripNumber = (s: string) => s.replace(/^\s*\d+\.\s*/, '');

  return (
    <div className="grid md:grid-cols-[0.9fr_1fr] gap-8 md:gap-12 items-start animate-fade-up">
      {/* Photo under analysis */}
      <div className="relative rounded-3xl overflow-hidden bg-ink aspect-square md:sticky md:top-8">
        <img src={imageUrl} alt="Leaf being checked" className="w-full h-full object-cover opacity-90" />
        {!failed && progress < 100 && (
          <div className="absolute inset-x-0 h-0.5 bg-lime shadow-[0_0_18px_5px_rgb(185_224_122/0.55)] animate-scan" />
        )}
        <div className="absolute top-4 left-4 inline-flex items-center gap-1.5 h-7 px-3 rounded-full bg-white/90 backdrop-blur text-[12px] font-semibold text-ink">
          <span>{crop.icon}</span> {crop.name}
        </div>
      </div>

      {/* Progress */}
      <div>
        <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-ink-3 mb-2">
          {progress < 100 ? `${progress}%` : '100%'}
        </p>
        <h1 className="text-[28px] sm:text-[32px] leading-tight font-bold text-ink">
          {t.pipeline.evaluating.replace('...', '')}
        </h1>
        <p className="mt-2 text-[15px] text-ink-2">This usually takes a few seconds. Keep this screen open.</p>

        {download && (
          <div className="mt-5 rounded-2xl border border-line bg-surface p-4" role="status" aria-live="polite">
            <div className="flex items-baseline justify-between gap-3 text-sm">
              <span className="font-semibold text-ink">Downloading AI model (first time only)</span>
              <span className="font-mono text-ink-2 shrink-0">
                {download.totalBytes ? `${mb(download.loadedBytes)} of ${mb(download.totalBytes)} MB` : `${mb(download.loadedBytes)} MB`}
              </span>
            </div>
            <div className="mt-2 h-1.5 rounded-full bg-subtle overflow-hidden">
              <div
                className={`h-full rounded-full bg-info transition-all duration-200 ${download.totalBytes ? '' : 'animate-pulse w-1/3'}`}
                style={download.totalBytes ? { width: `${Math.min(100, (download.loadedBytes / download.totalBytes) * 100)}%` } : undefined}
              />
            </div>
          </div>
        )}

        <div className="mt-6 h-1.5 rounded-full bg-subtle overflow-hidden">
          <div
            className={`h-full rounded-full transition-all duration-500 ${failed ? 'bg-danger' : 'bg-brand'}`}
            style={{ width: `${Math.max(4, progress)}%` }}
          />
        </div>

        <ol className="mt-8 space-y-1">
          {stages.map((stage) => {
            const Icon = getStageIcon(stage.id);
            const isCompleted = stage.status === 'completed';
            const isRunning = stage.status === 'running';
            const isFailed = stage.status === 'failed';

            return (
              <li
                key={stage.id}
                className={`flex items-start gap-4 p-3 -mx-3 rounded-2xl transition-colors ${isRunning ? 'bg-surface border border-line shadow-soft' : 'border border-transparent'}`}
              >
                <span
                  className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 transition-colors ${
                    isCompleted
                      ? 'bg-brand text-white'
                      : isRunning
                      ? 'bg-brand-soft text-brand'
                      : isFailed
                      ? 'bg-danger-soft text-danger'
                      : 'bg-subtle text-ink-3'
                  }`}
                >
                  {isRunning ? (
                    <Loader2 className="w-[18px] h-[18px] animate-spin" />
                  ) : isCompleted ? (
                    <CheckCircle2 className="w-[18px] h-[18px]" />
                  ) : (
                    <Icon className="w-[18px] h-[18px]" />
                  )}
                </span>
                <div className="min-w-0 flex-1 pt-0.5">
                  <div className="flex items-center justify-between gap-3">
                    <p className={`text-[15px] font-semibold truncate ${isCompleted || isRunning ? 'text-ink' : isFailed ? 'text-danger' : 'text-ink-3'}`}>
                      {stripNumber(getLocalizedStageName(stage))}
                    </p>
                    {isCompleted && stage.durationMs > 0 && (
                      <span className="text-[11px] font-mono text-ink-3 shrink-0">{stage.durationMs} ms</span>
                    )}
                  </div>
                  {(isRunning || isCompleted || isFailed) && (
                    <p className="text-[13px] text-ink-2 mt-0.5 line-clamp-2">
                      {stage.outputSummary || getLocalizedStageDesc(stage)}
                    </p>
                  )}
                  {isCompleted && (
                    <p className="mt-1 inline-flex items-center gap-1 text-[11px] font-mono text-ink-3">
                      <ShieldCheck className="w-3 h-3" /> {stage.modelName}
                    </p>
                  )}
                </div>
              </li>
            );
          })}
        </ol>
      </div>
    </div>
  );
};
