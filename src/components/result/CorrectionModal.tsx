import React, { useEffect, useState } from 'react';
import {
  X, Check, CheckCircle2,
  Database, Sparkles, AlertCircle, Download
} from 'lucide-react';
import type { FullAnalysisResult } from '../../models/types';
import type { ClassMappingEntry } from '../../services/onnx/classMapper';
import { getCropClassifierAdapter } from '../../services/pipeline/cropAdapters';
import { submitCorrection, downloadDatasetExport } from '../../services/correctionService';
import type { LeafCorrectionRecord } from '../../models/correctionTypes';

interface CorrectionModalProps {
  isOpen: boolean;
  onClose: () => void;
  result: FullAnalysisResult;
  onCorrectionSuccess?: (record: LeafCorrectionRecord) => void;
}

export const CorrectionModal: React.FC<CorrectionModalProps> = ({
  isOpen,
  onClose,
  result,
  onCorrectionSuccess
}) => {
  const {
    imageUrl,
    disease,
    confidence,
    predictedClassIndex,
    predictedClassName,
    primaryLeaf,
    classifierInfo
  } = result;

  const cropId = result.crop.id;
  const cropDisplayName = result.crop.name || 'Crop';
  const adapter = getCropClassifierAdapter(cropId);
  const supportedClasses = adapter.supportedClasses;

  const [selectedClassIndex, setSelectedClassIndex] = useState<number | null>(null);
  const [notes, setNotes] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [errorDetails, setErrorDetails] = useState<string | null>(null);
  const [successRecord, setSuccessRecord] = useState<LeafCorrectionRecord | null>(null);
  const [storageProvider, setStorageProvider] = useState<string | null>(null);
  const [storageWarning, setStorageWarning] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const handleSelectClass = (classIndex: number) => {
    setSelectedClassIndex(classIndex);
    setErrorMsg(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (selectedClassIndex === null) {
      setErrorMsg(`Please select the true, verified ${cropDisplayName} leaf disease class.`);
      return;
    }

    const selectedEntry = supportedClasses.find((c) => c.index === selectedClassIndex);
    if (!selectedEntry) {
      setErrorMsg('Invalid class selection.');
      return;
    }

    setIsSubmitting(true);
    setErrorMsg(null);
    setErrorDetails(null);

    const payload = {
      imageDataUrl: imageUrl,
      correctedClassIndex: selectedEntry.index,
      correctedClassName: selectedEntry.className,
      predictedClassIndex: predictedClassIndex ?? -1,
      predictedClassName: predictedClassName || disease.name,
      confidence: confidence,
      modelVersion: classifierInfo?.version || adapter.modelInfo.version || '2.0.0-ONNX',
      modelCheckpoint: classifierInfo?.checkpoint || adapter.modelInfo.checkpoint || 'best_tomato_mobilenetv3_v2.pth',
      cropId: result.crop.id,
      yoloBox: primaryLeaf?.detection?.box
        ? {
            x: primaryLeaf.detection.box.x,
            y: primaryLeaf.detection.box.y,
            width: primaryLeaf.detection.box.width,
            height: primaryLeaf.detection.box.height,
            confidence: primaryLeaf.detection.confidence
          }
        : undefined,
      notes: notes.trim() || undefined
    };

    const res = await submitCorrection(payload);
    setIsSubmitting(false);

    if (res.success && res.record) {
      setSuccessRecord(res.record);

      let providerName = 'Local Disk Persistent (data/corrections/manifest.json)';
      let warningText: string | null = null;

      if (res.diagnostics?.isCloudConfigured) {
        providerName = 'Vercel Blob + Supabase (Cloud Persistent)';
      } else if (res.diagnostics?.isVercel || res.diagnostics?.isPersistent === false) {
        providerName = 'Vercel Ephemeral Storage (Non-Persistent: Serverless Instance)';
        warningText =
          res.diagnostics?.persistenceWarning ||
          'Running on Vercel Serverless without cloud database credentials. Corrections will NOT persist across serverless instances or redeployments.';
      } else {
        providerName = 'Local Disk Persistent (data/corrections/manifest.json)';
      }

      setStorageProvider(providerName);
      setStorageWarning(warningText);
      onCorrectionSuccess?.(res.record);
    } else {
      setErrorMsg(res.error || 'Failed to save correction to persistent storage.');
      setErrorDetails(res.details || null);
    }
  };

  const handleReset = () => {
    setSuccessRecord(null);
    setSelectedClassIndex(null);
    setNotes('');
    setErrorMsg(null);
    setErrorDetails(null);
    setStorageWarning(null);
    onClose();
  };

  const selectedClass = selectedClassIndex !== null ? supportedClasses.find((c) => c.index === selectedClassIndex) : null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-ink/40 backdrop-blur-sm overflow-y-auto">
      <div className="relative w-full max-w-2xl bg-surface border border-line rounded-3xl shadow-lift overflow-hidden my-8">
        
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-line bg-subtle">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-full bg-brand-soft text-brand flex items-center justify-center">
              <Database className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-base font-bold text-ink tracking-tight">
                Direct Correction Learning
              </h2>
              <p className="text-xs text-ink-3">
                Save verified ground truth to the persistent retraining dataset
              </p>
            </div>
          </div>
          <button
            onClick={handleReset}
            className="p-2 text-ink-3 hover:text-ink rounded-full hover:bg-subtle transition-colors"
            aria-label="Close"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Content Body */}
        <div className="p-6 space-y-6">
          
          {/* Success View */}
          {successRecord ? (
            <div className="space-y-6 py-4 text-center">
              <div className="w-16 h-16 rounded-full bg-brand-soft border border-brand/30 text-brand flex items-center justify-center mx-auto shadow-lg shadow-brand/10 animate-bounce">
                <CheckCircle2 className="w-8 h-8" />
              </div>

              <div className="space-y-2">
                <h3 className="text-xl font-bold text-ink">Correction Stored Successfully!</h3>
                <p className="text-xs text-ink-2 max-w-md mx-auto">
                  {storageWarning ? (
                    <span>The leaf image and label <strong className="text-brand">{selectedClass?.displayName}</strong> have been accepted for training.</span>
                  ) : (
                    <span>The leaf image and label <strong className="text-brand">{selectedClass?.displayName}</strong> have been permanently committed to local persistent storage.</span>
                  )}
                </p>
              </div>

              {/* Warning if on Vercel without persistent cloud DB */}
              {storageWarning && (
                <div className="p-3.5 rounded-xl bg-warn-soft border border-warn/30 text-warn text-xs text-left flex items-start gap-2.5 max-w-lg mx-auto">
                  <AlertCircle className="w-4 h-4 text-warn shrink-0 mt-0.5" />
                  <div className="space-y-1">
                    <p className="font-bold">Serverless Ephemeral Storage Notice</p>
                    <p className="text-[11px] opacity-90 leading-relaxed">{storageWarning}</p>
                  </div>
                </div>
              )}

              {/* Record Summary Box */}
              <div className="bg-subtle border border-line rounded-2xl p-4 max-w-lg mx-auto text-left space-y-2 text-xs font-mono">
                <div className="flex justify-between text-ink-3">
                  <span>Record ID:</span>
                  <span className="text-ink-2 truncate max-w-[240px]">{successRecord.id}</span>
                </div>
                <div className="flex justify-between text-ink-3">
                  <span>Model Predicted:</span>
                  <span className="text-danger font-bold">{predictedClassName} ({confidence.toFixed(1)}%)</span>
                </div>
                <div className="flex justify-between text-ink-3">
                  <span>Corrected Ground Truth:</span>
                  <span className="text-brand font-bold">{selectedClass?.displayName}</span>
                </div>
                <div className="flex justify-between text-ink-3">
                  <span>Storage Engine:</span>
                  <span className={storageWarning ? "text-warn" : "text-info"}>{storageProvider}</span>
                </div>
                <div className="flex justify-between text-ink-3">
                  <span>Retraining Queue:</span>
                  <span className="text-warn">Queued for next {classifierInfo?.modelName || adapter.modelInfo.modelName || 'MobileNetV3'} run</span>
                </div>
              </div>

              {/* Action Buttons */}
              <div className="flex flex-col sm:flex-row gap-3 pt-2 max-w-md mx-auto">
                <button
                  onClick={() => downloadDatasetExport('json')}
                  className="flex-1 py-3 px-4 rounded-xl bg-subtle hover:bg-line text-ink-2 text-xs font-bold border border-line flex items-center justify-center gap-2 transition-colors"
                >
                  <Download className="w-4 h-4 text-brand" />
                  <span>Download Dataset (JSON)</span>
                </button>
                <button
                  onClick={handleReset}
                  className="flex-1 py-3 px-4 rounded-xl bg-brand hover:bg-brand-strong text-white text-xs font-bold transition-colors shadow-md"
                >
                  Done
                </button>
              </div>
            </div>
          ) : (
            /* Correction Input Form */
            <form onSubmit={handleSubmit} className="space-y-5">
              
              {/* Prediction vs Reality Banner */}
              <div className="flex items-center gap-4 p-4 rounded-2xl bg-subtle border border-line">
                <img
                  src={imageUrl}
                  alt="Leaf candidate"
                  className="w-16 h-16 rounded-xl object-cover border border-line shrink-0"
                />
                <div className="min-w-0 flex-1">
                  <div className="text-[11px] text-ink-3 uppercase font-mono tracking-wider">
                    Current Model Prediction
                  </div>
                  <div className="text-sm font-bold text-ink truncate">
                    {disease.name}
                  </div>
                  <div className="text-xs text-warn font-mono mt-0.5">
                    Confidence: {confidence.toFixed(1)}% ({result.confidenceLevel})
                  </div>
                </div>
              </div>

              {/* Class Selection Grid */}
              <div className="space-y-2">
                <label className="text-xs font-bold text-ink-2 uppercase tracking-wider flex items-center justify-between">
                  <span>Select Correct {cropDisplayName} Leaf Label ({supportedClasses.length} Classes)</span>
                  <span className="text-[10px] text-ink-3 font-normal">Click to select</span>
                </label>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-[260px] overflow-y-auto pr-1">
                  {supportedClasses.map((entry: ClassMappingEntry) => {
                    const isSelected = selectedClassIndex === entry.index;
                    const isPredicted = entry.index === predictedClassIndex;

                    return (
                      <button
                        type="button"
                        key={entry.index}
                        onClick={() => handleSelectClass(entry.index)}
                        className={`text-left p-3 rounded-xl border text-xs transition-all flex items-center justify-between gap-2 ${
                          isSelected
                            ? 'bg-brand-soft border-brand/30 text-ink shadow-sm'
                            : 'bg-subtle border-line hover:border-line text-ink-2'
                        }`}
                      >
                        <div className="min-w-0">
                          <div className="font-semibold truncate flex items-center gap-1.5">
                            <span>{entry.displayName}</span>
                            {isPredicted && (
                              <span className="text-[9px] px-1.5 py-0.2 rounded bg-warn-soft text-warn font-mono">
                                Predicted
                              </span>
                            )}
                          </div>
                          <div className="text-[10px] text-ink-3 font-mono truncate">
                            Class #{entry.index}
                          </div>
                        </div>

                        {isSelected ? (
                          <div className="w-5 h-5 rounded-full bg-brand text-white flex items-center justify-center shrink-0">
                            <Check className="w-3.5 h-3.5 stroke-[3]" />
                          </div>
                        ) : (
                          <div className="w-5 h-5 rounded-full border border-line shrink-0" />
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Optional Notes */}
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-ink-3">
                  Correction Notes (Optional)
                </label>
                <input
                  type="text"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="e.g. Verified healthy leaf, lack of necrotic spots or chlorosis"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-subtle border border-line text-xs text-ink placeholder-ink-3 focus:outline-none focus:border-brand/30 transition-colors"
                />
              </div>

              {/* Error Banner */}
              {errorMsg && (
                <div className="p-3.5 rounded-xl bg-danger-soft border border-danger/30 text-danger text-xs flex items-start gap-2.5">
                  <AlertCircle className="w-4 h-4 text-danger shrink-0 mt-0.5" />
                  <div className="space-y-1">
                    <p className="font-bold">{errorMsg}</p>
                    {errorDetails && <p className="text-[11px] opacity-80 font-mono">{errorDetails}</p>}
                  </div>
                </div>
              )}

              {/* Footer Actions */}
              <div className="flex items-center justify-between gap-3 pt-2 border-t border-line">
                <div className="text-[11px] text-ink-3 font-mono flex items-center gap-1.5">
                  <Sparkles className="w-3.5 h-3.5 text-brand" />
                  <span>Exact original image & bounding box preserved</span>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={handleReset}
                    className="px-4 py-2.5 rounded-xl text-xs font-medium text-ink-3 hover:text-ink hover:bg-subtle transition-colors"
                  >
                    Cancel
                  </button>

                  <button
                    type="submit"
                    disabled={isSubmitting || selectedClassIndex === null}
                    className="px-5 py-2.5 rounded-xl bg-brand hover:bg-brand-strong disabled:opacity-50 disabled:cursor-not-allowed text-white font-bold text-xs flex items-center gap-2 transition-all shadow-md shadow-brand/10"
                  >
                    {isSubmitting ? (
                      <>
                        <div className="w-3.5 h-3.5 border-2 border-line border-t-transparent rounded-full animate-spin" />
                        <span>Saving to Dataset...</span>
                      </>
                    ) : (
                      <>
                        <Database className="w-3.5 h-3.5" />
                        <span>Save Correction</span>
                      </>
                    )}
                  </button>
                </div>
              </div>

            </form>
          )}

        </div>

      </div>
    </div>
  );
};
