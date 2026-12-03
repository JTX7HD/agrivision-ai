import React, { useState, useEffect } from 'react';
import {
  Cpu, Database, Download, RotateCcw,
  Sparkles, CheckCircle2, AlertTriangle, ShieldCheck,
  ExternalLink, Layers, Play
} from 'lucide-react';
import { downloadDatasetExport } from '../../services/correctionService';

interface TrainingStatusData {
  activeModel: {
    version: string;
    checkpoint_name: string;
    is_active: boolean;
    pv_accuracy: number;
    plantdoc_accuracy: number;
    total_training_samples?: number;
    total_corrections_used?: number;
  };
  untrainedCorrectionsCount: number;
  totalCorrectionsCount: number;
  readyForRetraining: boolean;
  minRecommendedBatch: number;
  modelHistory: Array<{
    version: string;
    checkpoint_name: string;
    pv_accuracy: number;
    plantdoc_accuracy: number;
    is_active: boolean;
    status: string;
    regression_notes?: string;
    created_at?: string;
  }>;
  diagnostics?: {
    isCloudConfigured: boolean;
    mode: string;
    missingCredentials: string[];
  };
}

export const TrainingControlPanel: React.FC = () => {
  const [data, setData] = useState<TrainingStatusData | null>(null);
  const [loading, setLoading] = useState(true);
  const [batchThreshold, setBatchThreshold] = useState(5);
  const [isRetrainModalOpen, setIsRetrainModalOpen] = useState(false);
  const [rollbackSuccess, setRollbackSuccess] = useState<string | null>(null);

  const fetchStatus = async () => {
    try {
      setLoading(true);
      const res = await fetch('/api/training/status');
      if (res.ok) {
        const json = await res.json();
        setData(json);
      }
    } catch (e) {
      console.error('Failed to load training status:', e);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchStatus();
  }, []);

  const handleRollback = async (targetVersion: string) => {
    const confirm = window.confirm(`Rollback active model to ${targetVersion}?`);
    if (!confirm) return;

    try {
      const res = await fetch('/api/training/status', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-training-secret': 'agrivision_secret_admin_token_change_in_production'
        },
        body: JSON.stringify({ action: 'rollback', targetVersion })
      });
      if (res.ok) {
        setRollbackSuccess(`Successfully rolled back active model to ${targetVersion}`);
        fetchStatus();
      }
    } catch (err) {
      console.error('Rollback failed:', err);
    }
  };

  const isReady = (data?.untrainedCorrectionsCount ?? 0) >= batchThreshold;

  return (
    <div className="bg-surface border border-line rounded-3xl p-6 shadow-soft space-y-6">
      
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-line pb-5">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-2xl bg-brand-soft text-brand flex items-center justify-center">
            <Cpu className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-lg font-bold text-ink tracking-tight flex items-center gap-2">
              <span>Direct Correction Learning & Training Control</span>
              <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-brand-soft text-brand border border-brand/30">
                Phase 2
              </span>
              {loading && (
                <span className="w-3 h-3 rounded-full border-2 border-brand/30 border-t-transparent animate-spin shrink-0" />
              )}
            </h2>
            <p className="text-xs text-ink-3">
              Autonomous dataset curation, PyTorch MobileNetV3 retraining & regression guard
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={() => downloadDatasetExport('json')}
            className="px-3 py-2 rounded-xl bg-subtle hover:bg-line text-ink-2 text-xs font-semibold border border-line flex items-center gap-1.5 transition-colors"
          >
            <Download className="w-3.5 h-3.5 text-brand" />
            <span>Export JSON</span>
          </button>
          <button
            onClick={() => downloadDatasetExport('csv')}
            className="px-3 py-2 rounded-xl bg-subtle hover:bg-line text-ink-2 text-xs font-semibold border border-line flex items-center gap-1.5 transition-colors"
          >
            <Download className="w-3.5 h-3.5 text-info" />
            <span>Export CSV</span>
          </button>
        </div>
      </div>

      {rollbackSuccess && (
        <div className="p-3.5 rounded-xl bg-brand-soft border border-brand/30 text-brand text-xs flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-brand shrink-0" />
          <span>{rollbackSuccess}</span>
        </div>
      )}

      {/* Grid: Active Model & Corrections Queue */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        
        {/* Active Production Model Card */}
        <div className="p-5 rounded-2xl bg-subtle border border-line space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold text-ink-3 uppercase tracking-wider flex items-center gap-1.5">
              <ShieldCheck className="w-3.5 h-3.5 text-brand" />
              Active Production Model
            </span>
            <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-brand-soft text-brand border border-brand/30">
              Active in Browser
            </span>
          </div>

          <div>
            <div className="text-xl font-black text-ink font-mono">
              {data?.activeModel?.version || '2.0.0-ONNX'}
            </div>
            <div className="text-xs text-ink-3 font-mono mt-0.5">
              Checkpoint: {data?.activeModel?.checkpoint_name || 'best_tomato_mobilenetv3_v2.pth'}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2 pt-2 border-t border-line font-mono text-xs">
            <div className="bg-surface p-2.5 rounded-xl border border-line">
              <span className="text-ink-3 text-[10px] block">PlantVillage Benchmark</span>
              <strong className="text-brand text-sm">{data?.activeModel?.pv_accuracy != null ? `${data.activeModel.pv_accuracy}%` : "—"}</strong>
            </div>
            <div className="bg-surface p-2.5 rounded-xl border border-line">
              <span className="text-ink-3 text-[10px] block">PlantDoc In-Field Acc</span>
              <strong className="text-warn text-sm">{data?.activeModel?.plantdoc_accuracy != null ? `${data.activeModel.plantdoc_accuracy}%` : "—"}</strong>
            </div>
          </div>
        </div>

        {/* Retraining Dataset Queue */}
        <div className="p-5 rounded-2xl bg-subtle border border-line space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold text-ink-3 uppercase tracking-wider flex items-center gap-1.5">
              <Database className="w-3.5 h-3.5 text-info" />
              Dataset Corrections Queue
            </span>
            <div className="flex items-center gap-1.5 text-xs text-ink-3">
              <span className="text-[10px]">Batch Threshold:</span>
              <select
                value={batchThreshold}
                onChange={(e) => setBatchThreshold(Number(e.target.value))}
                className="bg-surface border border-line rounded px-1.5 py-0.5 text-xs text-ink"
              >
                <option value={1}>1 correction</option>
                <option value={5}>5 corrections</option>
                <option value={10}>10 corrections</option>
                <option value={25}>25 corrections</option>
              </select>
            </div>
          </div>

          <div className="flex items-baseline justify-between">
            <div>
              <div className="text-2xl font-black text-info font-mono">
                {data?.untrainedCorrectionsCount ?? 0}
              </div>
              <p className="text-xs text-ink-3">
                New approved corrections pending retraining
              </p>
            </div>

            <span className={`px-2.5 py-1 rounded-full text-xs font-bold border ${
              isReady
                ? 'bg-brand-soft text-brand border-brand/30'
                : 'bg-subtle text-ink-3 border-line'
            }`}>
              {isReady ? 'Batch Threshold Met' : `Need ${Math.max(0, batchThreshold - (data?.untrainedCorrectionsCount ?? 0))} more`}
            </span>
          </div>

          <div className="pt-2">
            <button
              onClick={() => setIsRetrainModalOpen(true)}
              className="w-full py-2.5 px-4 rounded-xl bg-gradient-to-r from-brand to-brand hover:from-brand hover:to-brand-strong text-white font-bold text-xs flex items-center justify-center gap-2 shadow-md shadow-brand/10 transition-all active:scale-[0.99]"
            >
              <Play className="w-4 h-4 fill-slate-950" />
              <span>Launch PyTorch Retraining Workflow</span>
            </button>
          </div>
        </div>

      </div>

      {/* Model Registry & Rollback History */}
      <div className="space-y-3">
        <h3 className="text-xs font-bold text-ink-3 uppercase tracking-wider flex items-center gap-2">
          <Layers className="w-4 h-4 text-brand" />
          <span>Model Registry & Candidate Evaluation History</span>
        </h3>

        <div className="overflow-x-auto rounded-2xl border border-line bg-subtle">
          <table className="w-full text-left text-xs text-ink-2">
            <thead className="bg-surface text-[10px] uppercase font-mono text-ink-3 border-b border-line">
              <tr>
                <th className="p-3">Model Version</th>
                <th className="p-3">Checkpoint</th>
                <th className="p-3">PlantVillage</th>
                <th className="p-3">PlantDoc</th>
                <th className="p-3">Regression Guard</th>
                <th className="p-3">Status</th>
                <th className="p-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line font-mono">
              {(data?.modelHistory || []).map((m, idx) => (
                <tr key={idx} className="hover:bg-surface transition-colors">
                  <td className="p-3 font-bold text-ink">{m.version}</td>
                  <td className="p-3 text-ink-3 truncate max-w-[160px]">{m.checkpoint_name}</td>
                  <td className="p-3 text-brand">{m.pv_accuracy}%</td>
                  <td className="p-3 text-warn">{m.plantdoc_accuracy}%</td>
                  <td className="p-3">
                    {m.status === 'rejected' ? (
                      <span className="text-danger flex items-center gap-1 text-[11px]">
                        <AlertTriangle className="w-3.5 h-3.5" />
                        Regression Rejected
                      </span>
                    ) : (
                      <span className="text-brand flex items-center gap-1 text-[11px]">
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        No Regression
                      </span>
                    )}
                  </td>
                  <td className="p-3">
                    {m.is_active ? (
                      <span className="px-2 py-0.5 rounded-full bg-brand-soft text-brand border border-brand/30 text-[10px] font-bold">
                        ACTIVE
                      </span>
                    ) : (
                      <span className="text-ink-3 text-[11px] uppercase">
                        {m.status}
                      </span>
                    )}
                  </td>
                  <td className="p-3 text-right">
                    {!m.is_active && m.status !== 'rejected' && (
                      <button
                        onClick={() => handleRollback(m.version)}
                        className="px-2.5 py-1 rounded-lg bg-subtle hover:bg-line text-ink-2 border border-line text-[11px] font-sans flex items-center gap-1 inline-flex transition-colors"
                      >
                        <RotateCcw className="w-3 h-3 text-warn" />
                        <span>Rollback</span>
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Retrain Action Modal */}
      {isRetrainModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-subtle backdrop-blur-sm">
          <div className="bg-surface border border-line rounded-3xl p-6 max-w-xl w-full space-y-5 shadow-lift">
            <div className="flex items-center justify-between border-b border-line pb-3">
              <h3 className="text-base font-bold text-ink flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-brand" />
                <span>PyTorch Retraining Workflow (Google Colab)</span>
              </h3>
              <button
                onClick={() => setIsRetrainModalOpen(false)}
                className="text-ink-3 hover:text-ink"
              >
                ✕
              </button>
            </div>

            <div className="space-y-3 text-xs text-ink-2">
              <p>
                To preserve production stability and avoid serverless execution limits, PyTorch fine-tuning runs on GPU in Google Colab.
              </p>

              <div className="bg-subtle p-4 rounded-xl border border-line space-y-2.5">
                <div className="flex items-center gap-2 font-bold text-ink">
                  <span className="w-5 h-5 rounded-full bg-brand text-white flex items-center justify-center text-[10px]">1</span>
                  <span>Export Ground Truth Dataset</span>
                </div>
                <p className="text-ink-3 pl-7">
                  All newly corrected leaf photos and labels are exported via <code>/api/corrections/export</code>.
                </p>

                <div className="flex items-center gap-2 font-bold text-ink pt-1">
                  <span className="w-5 h-5 rounded-full bg-brand text-white flex items-center justify-center text-[10px]">2</span>
                  <span>Execute Colab Notebook</span>
                </div>
                <p className="text-ink-3 pl-7">
                  Fine-tunes <code>best_tomato_mobilenetv3_v2.pth</code>, verifies candidate against validation benchmark, and exports <code>tomato_mobilenetv3_candidate.onnx</code>.
                </p>

                <div className="flex items-center gap-2 font-bold text-ink pt-1">
                  <span className="w-5 h-5 rounded-full bg-brand text-white flex items-center justify-center text-[10px]">3</span>
                  <span>Automated Regression Evaluation</span>
                </div>
                <p className="text-ink-3 pl-7">
                  The candidate is tested. If it regresses, it is automatically rejected. If it passes, it updates the model registry.
                </p>
              </div>
            </div>

            <div className="flex items-center justify-end gap-3 pt-2 border-t border-line">
              <button
                onClick={() => setIsRetrainModalOpen(false)}
                className="px-4 py-2 rounded-xl text-xs font-medium text-ink-3 hover:text-ink"
              >
                Close
              </button>
              <a
                href="https://colab.research.google.com/"
                target="_blank"
                rel="noreferrer"
                className="px-5 py-2.5 rounded-xl bg-brand hover:bg-brand-strong text-white font-bold text-xs flex items-center gap-1.5 shadow-md shadow-brand/10"
              >
                <span>Open in Google Colab</span>
                <ExternalLink className="w-3.5 h-3.5" />
              </a>
            </div>
          </div>
        </div>
      )}

    </div>
  );
};
