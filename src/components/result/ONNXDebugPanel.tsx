import React, { useState } from 'react';
import type { FullAnalysisResult } from '../../models/types';
import { Terminal, ChevronDown, ChevronUp, Copy, Check, Layers, Cpu, Eye, Scan, Search } from 'lucide-react';
import { MOBILENETV3_V2_METADATA } from '../../services/pipeline/diseaseClassifierService';

interface ONNXDebugPanelProps {
  result: FullAnalysisResult;
}

/** Show a documented accuracy, or say plainly that none exists. */
const fmtAcc = (v: number | null | undefined) => (typeof v === 'number' ? `${v}%` : 'Not independently tested');

export const ONNXDebugPanel: React.FC<ONNXDebugPanelProps> = ({ result }) => {
  const [isOpen, setIsOpen] = useState(false);
  const [copied, setCopied] = useState(false);

  const {
    scanId,
    timestamp,
    predictedClassIndex,
    predictedClassName,
    confidence,
    classProbabilities,
    rawLogits,
    pipelineStages,
    classifierInfo,
    secondPrediction,
    topMargin,
    uncertainty
  } = result;

  const activeModelInfo = classifierInfo || MOBILENETV3_V2_METADATA;

  const debugJson = JSON.stringify(
    {
      requestId: scanId,
      timestamp,
      modelArchitecture: activeModelInfo.modelName,
      checkpoint: activeModelInfo.checkpoint,
      benchmarks: {
        plantVillageAccuracy: fmtAcc(activeModelInfo.plantVillageAccuracy),
        plantDocAccuracy: fmtAcc(activeModelInfo.plantDocAccuracy),
        evaluationStatus: activeModelInfo.evaluationStatus ?? 'experimental',
        evaluationNote: activeModelInfo.evaluationNote ?? null
      },
      pipelineFlow: [
        '1. Image Quality Inspection',
        '2. YOLO Leaf Detection (ROI)',
        '3. SAM Leaf Segmentation',
        `4. ${activeModelInfo.modelName} Disease Classification`,
        '5. Confidence Calibration & Softmax',
        '6. LIME Explainability',
        '7. Disease Knowledge & Agronomic Guidance'
      ],
      predictedClassIndex,
      predictedClassName,
      confidence: `${confidence.toFixed(2)}%`,
      topMargin: topMargin !== undefined ? `${topMargin.toFixed(2)} pp` : undefined,
      secondPrediction: secondPrediction ? {
        classIndex: secondPrediction.classIndex,
        className: secondPrediction.className,
        displayName: secondPrediction.displayName,
        probability: `${secondPrediction.probability.toFixed(2)}%`
      } : undefined,
      uncertaintyEvaluation: uncertainty,
      inputShape: activeModelInfo.inputShape,
      rawLogits,
      allClassProbabilities: classProbabilities,
      pipelineStages
    },
    null,
    2
  );

  const handleCopy = () => {
    navigator.clipboard.writeText(debugJson);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className="bg-subtle border border-line rounded-2xl overflow-hidden shadow-lift">
      <button
        onClick={() => setIsOpen(!isOpen)}
        className="w-full p-4 bg-surface hover:bg-surface flex items-center justify-between text-left transition-colors"
      >
        <div className="flex items-center gap-2 text-xs font-mono font-bold text-brand">
          <Terminal className="w-4 h-4 text-brand" />
          <span>AI Pipeline & {activeModelInfo.modelName} Debugger</span>
          <span className="bg-brand-soft text-brand text-[10px] px-2 py-0.5 rounded border border-brand/30">
            {activeModelInfo.checkpoint}
          </span>
        </div>
        <div className="flex items-center gap-2 text-ink-3">
          <span className="text-[11px] font-mono">
            {isOpen ? 'Hide Trace' : 'View Pipeline Architecture & Trace'}
          </span>
          {isOpen ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
        </div>
      </button>

      {isOpen && (
        <div className="p-4 space-y-4 text-xs font-mono text-ink-2 border-t border-line bg-subtle">
          <div className="flex items-center justify-between">
            <span className="text-ink-3 font-bold">Pipeline Architecture & Model Verification:</span>
            <button
              onClick={handleCopy}
              className="flex items-center gap-1 text-[11px] bg-subtle hover:bg-line text-ink-2 px-2.5 py-1 rounded border border-line transition-colors"
            >
              {copied ? <Check className="w-3 h-3 text-brand" /> : <Copy className="w-3 h-3" />}
              <span>{copied ? 'Copied JSON' : 'Copy Evidence'}</span>
            </button>
          </div>

          {/* Model Specs Card */}
          <div className="p-3.5 bg-brand-soft rounded-xl border border-brand/30 space-y-2">
            <div className="flex items-center justify-between flex-wrap gap-2">
              <span className="font-bold text-brand flex items-center gap-1.5">
                <Cpu className="w-3.5 h-3.5 text-brand" />
                Production Baseline Classifier: {activeModelInfo.modelName}
              </span>
              <span className="text-[10px] bg-surface px-2 py-0.5 rounded text-brand border border-brand/30 font-mono">
                {activeModelInfo.checkpoint}
              </span>
            </div>
            {activeModelInfo.evaluationNote && (
              <p className="text-[11px] text-ink-2 leading-relaxed">{activeModelInfo.evaluationNote}</p>
            )}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-[10px] pt-1">
              <div className="bg-surface p-2 rounded border border-line">
                <div className="text-ink-3">Lab photos (PlantVillage):</div>
                <div className="font-bold text-brand text-xs">{fmtAcc(activeModelInfo.plantVillageAccuracy)}</div>
              </div>
              <div className="bg-surface p-2 rounded border border-line">
                <div className="text-ink-3">Field photos (PlantDoc):</div>
                <div className="font-bold text-warn text-xs">{fmtAcc(activeModelInfo.plantDocAccuracy)}</div>
              </div>
              <div className="bg-surface p-2 rounded border border-line">
                <div className="text-ink-3">Tensor Shape:</div>
                <div className="font-bold text-ink-2 text-xs">[1, 3, 224, 224]</div>
              </div>
              <div className="bg-surface p-2 rounded border border-line">
                <div className="text-ink-3">Execution:</div>
                <div className="font-bold text-ink-2 text-xs">Client WASM</div>
              </div>
            </div>
          </div>

          {/* Pipeline Stage Architecture Flow */}
          <div className="space-y-1.5">
            <div className="text-[11px] font-bold text-ink-3">Multi-Stage Pipeline Execution:</div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-[10px]">
              <div className="bg-surface p-2.5 rounded-xl border border-line flex items-center gap-2">
                <Search className="w-4 h-4 text-ink-3 shrink-0" />
                <div>
                  <div className="font-bold text-ink-2">1. Quality Inspection</div>
                  <div className="text-ink-3">Lighting, contrast, focus validator</div>
                </div>
              </div>
              <div className="bg-surface p-2.5 rounded-xl border border-line flex items-center gap-2">
                <Scan className="w-4 h-4 text-brand shrink-0" />
                <div>
                  <div className="font-bold text-ink-2">2. YOLO Leaf Detection</div>
                  <div className="text-ink-3">Bounding box ROI extraction</div>
                </div>
              </div>
              <div className="bg-surface p-2.5 rounded-xl border border-line flex items-center gap-2">
                <Layers className="w-4 h-4 text-info shrink-0" />
                <div>
                  <div className="font-bold text-ink-2">3. SAM Leaf Segmentation</div>
                  <div className="text-ink-3">Leaf contour & shadow isolation</div>
                </div>
              </div>
              <div className="bg-surface p-2.5 rounded-xl border border-line flex items-center gap-2">
                <Cpu className="w-4 h-4 text-brand shrink-0" />
                <div>
                  <div className="font-bold text-ink-2">4. MobileNetV3 V2 Classifier</div>
                  <div className="text-ink-3">10-class PlantVillage tensor inference</div>
                </div>
              </div>
              <div className="bg-surface p-2.5 rounded-xl border border-line flex items-center gap-2">
                <Eye className="w-4 h-4 text-warn shrink-0" />
                <div>
                  <div className="font-bold text-ink-2">5. LIME Explainability</div>
                  <div className="text-ink-3">Superpixel diagnostic heatmaps</div>
                </div>
              </div>
              <div className="bg-surface p-2.5 rounded-xl border border-line flex items-center gap-2">
                <Check className="w-4 h-4 text-brand shrink-0" />
                <div>
                  <div className="font-bold text-ink-2">6. Agronomic Guidance</div>
                  <div className="text-ink-3">Verified pathology & treatments</div>
                </div>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-[11px] bg-surface p-3 rounded-xl border border-line">
            <div><span className="text-ink-3">Request ID:</span> <span className="text-brand font-bold">{scanId}</span></div>
            <div><span className="text-ink-3">Timestamp:</span> <span>{timestamp}</span></div>
            <div><span className="text-ink-3">Top Prediction:</span> <span className="text-brand font-bold">[{predictedClassIndex}] {predictedClassName}</span></div>
            <div>
              <span className="text-ink-3">Top-Two Margin:</span>{' '}
              <span className={topMargin !== undefined && topMargin < 10.0 ? 'text-warn font-bold' : 'text-brand font-bold'}>
                {topMargin !== undefined ? `${topMargin.toFixed(1)} pp` : 'N/A'}
              </span>
            </div>
            {secondPrediction && (
              <div className="sm:col-span-2">
                <span className="text-ink-3">Runner-Up Class:</span>{' '}
                <span className="text-warn font-bold">[{secondPrediction.classIndex}] {secondPrediction.displayName} ({secondPrediction.probability.toFixed(1)}%)</span>
              </div>
            )}
            {uncertainty && (
              <div className="sm:col-span-2">
                <span className="text-ink-3">Uncertainty Status:</span>{' '}
                <span className={uncertainty.isUncertain ? 'text-warn font-bold' : 'text-brand font-bold'}>
                  {uncertainty.isUncertain ? `Uncertain (${uncertainty.reasons.join('; ') || 'Low confidence or narrow margin'})` : 'Confident & Well-Separated'}
                </span>
              </div>
            )}
          </div>

          <div className="space-y-1.5">
            <div className="text-[11px] font-bold text-ink-3">10 Raw Output Logits:</div>
            <pre className="bg-surface p-2.5 rounded-xl border border-line overflow-x-auto text-[10px] text-warn">
              {JSON.stringify(rawLogits, null, 2)}
            </pre>
          </div>

          <div className="space-y-1.5">
            <div className="text-[11px] font-bold text-ink-3">All 10 Softmax Probabilities:</div>
            <div className="bg-surface p-3 rounded-xl border border-line space-y-1.5">
              {classProbabilities.map((item) => (
                <div key={item.classIndex} className="flex items-center justify-between text-[11px]">
                  <span className={item.classIndex === predictedClassIndex ? 'text-brand font-bold' : 'text-ink-3'}>
                    [{item.classIndex}] {item.displayName}
                  </span>
                  <span className={item.classIndex === predictedClassIndex ? 'text-brand font-bold' : 'text-ink-2'}>
                    {item.probability.toFixed(2)}%
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
