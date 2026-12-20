import React, { useState, useEffect } from 'react';
import {
  Plus, CheckSquare, Square, CalendarClock,
  Camera, ArrowLeftRight, AlertTriangle, CheckCircle2
} from 'lucide-react';
import type { CropId, FullAnalysisResult } from '../../models/types';
import { CROPS_DATA } from '../../data/cropsData';
import { downloadReminderIcs, getReminderStatus, type CarePlan, type DiaryEntry, type PlantProfile } from '../../services/diary/plantDiaryService';

interface PlantDiaryPanelProps {
  profiles: PlantProfile[];
  carePlans: CarePlan[];
  entries: DiaryEntry[];
  latestScan?: FullAnalysisResult | null;
  selectedPlantId?: string | null;
  storageError?: string | null;
  onSelectPlant: (plantId: string) => void;
  onCreateProfile: (data: { name: string; cropId: CropId; location: string; notes: string }) => PlantProfile;
  onCreateFromScan: (result: FullAnalysisResult, existingPlantId?: string) => void;
  onToggleTask: (planId: string, taskId: string) => void;
  onUpdateReminder: (planId: string, days: number) => void;
  onAddDiaryEntry: (data: { plantId: string; photoUrl: string; notes: string }) => void;
}

export const PlantDiaryPanel: React.FC<PlantDiaryPanelProps> = ({
  profiles,
  carePlans,
  entries,
  latestScan,
  selectedPlantId,
  storageError,
  onSelectPlant,
  onCreateProfile,
  onCreateFromScan,
  onToggleTask,
  onUpdateReminder,
  onAddDiaryEntry
}) => {
  const [newName, setNewName] = useState('');
  const [newCrop, setNewCrop] = useState<CropId>('tomato');
  const [newLocation, setNewLocation] = useState('');
  const [showNewForm, setShowNewForm] = useState(profiles.length === 0);

  const [followUpNotes, setFollowUpNotes] = useState('');
  const [followUpPhoto, setFollowUpPhoto] = useState<string>('');
  const [compareLeftId, setCompareLeftId] = useState<string>('');
  const [compareRightId, setCompareRightId] = useState<string>('');

  const activePlantId = selectedPlantId && profiles.some((p) => p.id === selectedPlantId)
    ? selectedPlantId
    : profiles[0]?.id || null;

  const activePlant = profiles.find((p) => p.id === activePlantId) || null;
  const plantPlans = carePlans.filter((cp) => cp.plantId === activePlantId);
  const plantEntries = entries.filter((e) => e.plantId === activePlantId);

  const entryIdsKey = plantEntries.map((e) => e.id).join(',');
  useEffect(() => {
    const ids = entryIdsKey ? entryIdsKey.split(',') : [];
    if (ids.length >= 2) {
      setCompareLeftId((prev) => (ids.includes(prev) ? prev : ids[ids.length - 1]));
      setCompareRightId((prev) => (ids.includes(prev) ? prev : ids[0]));
    } else {
      setCompareLeftId('');
      setCompareRightId('');
    }
  }, [activePlantId, entryIdsKey]);

  const handlePhotoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onloadend = () => {
      if (typeof reader.result !== 'string') return;
      const rawDataUrl = reader.result;
      const img = new Image();
      img.onload = () => {
        const maxDim = 640;
        const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.round(img.width * scale));
        canvas.height = Math.max(1, Math.round(img.height * scale));
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
          setFollowUpPhoto(canvas.toDataURL('image/jpeg', 0.78));
        } else {
          setFollowUpPhoto(rawDataUrl);
        }
      };
      img.onerror = () => setFollowUpPhoto(rawDataUrl);
      img.src = rawDataUrl;
    };
    reader.readAsDataURL(file);
  };

  const handleCreateProfile = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim()) return;
    const created = onCreateProfile({ name: newName, cropId: newCrop, location: newLocation, notes: '' });
    onSelectPlant(created.id);
    setNewName('');
    setNewLocation('');
    setShowNewForm(false);
  };

  const handleAddFollowUp = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activePlantId || (!followUpPhoto && !followUpNotes.trim())) return;
    onAddDiaryEntry({
      plantId: activePlantId,
      photoUrl: followUpPhoto || plantEntries[0]?.photoUrl || '',
      notes: followUpNotes || 'Follow-up observation logged.'
    });
    setFollowUpNotes('');
    setFollowUpPhoto('');
  };

  const leftEntry = plantEntries.find((e) => e.id === compareLeftId);
  const rightEntry = plantEntries.find((e) => e.id === compareRightId);

  return (
    <div className="max-w-5xl mx-auto px-5 pt-8 sm:pt-12 space-y-6 animate-fade-up">
      {/* Header */}
      <header className="flex flex-wrap items-end justify-between gap-4 mb-2">
        <div className="min-w-0 max-w-2xl">
          <h1 className="text-[28px] sm:text-[34px] leading-[1.1] font-bold text-ink">Plant diary</h1>
          <p className="mt-2 text-[15px] text-ink-2">
            Track each plant or plot, tick off care steps, and compare photos over time to see if it is getting better.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {latestScan && (
            <button
              type="button"
              onClick={() => onCreateFromScan(latestScan, activePlantId || undefined)}
              className="inline-flex items-center gap-1.5 h-10 px-4 rounded-xl bg-surface border border-line text-ink text-[13px] font-semibold hover:border-brand/40 max-w-full"
            >
              <Plus className="w-4 h-4 shrink-0" />
              <span className="truncate">Add latest scan · {latestScan.disease.name}</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => setShowNewForm((s) => !s)}
            className="inline-flex items-center gap-1.5 h-10 px-4 rounded-xl bg-brand text-white text-[13px] font-semibold hover:bg-brand-strong"
          >
            <Plus className="w-4 h-4" />
            <span>New plant</span>
          </button>
        </div>
      </header>

      {/* Storage Warning */}
      {storageError && (
        <div className="rounded-xl border border-transparent bg-warn-soft p-3 text-sm text-warn flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          <span>{storageError}</span>
        </div>
      )}

      {/* Create Plant Profile Form */}
      {showNewForm && (
        <form onSubmit={handleCreateProfile} className="rounded-3xl border border-line bg-surface p-5 sm:p-6 space-y-4">
          <h2 className="text-base font-bold text-ink">New plant</h2>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <input
              type="text"
              required
              placeholder="Plant / Plot Name (e.g. Bed A Tomato)"
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              className="h-11 rounded-xl border border-line bg-surface px-3.5 text-sm text-ink placeholder:text-ink-3 focus:outline-none focus:border-brand focus:ring-4 focus:ring-brand/10"
            />
            <select
              value={newCrop}
              onChange={(e) => setNewCrop(e.target.value as CropId)}
              className="h-11 rounded-xl border border-line bg-surface px-3.5 text-sm text-ink placeholder:text-ink-3 focus:outline-none focus:border-brand focus:ring-4 focus:ring-brand/10"
            >
              {CROPS_DATA.filter((c) => c.supported).map((c) => (
                <option key={c.id} value={c.id}>{c.name}</option>
              ))}
            </select>
            <input
              type="text"
              placeholder="Location (e.g. North Greenhouse)"
              value={newLocation}
              onChange={(e) => setNewLocation(e.target.value)}
              className="h-11 rounded-xl border border-line bg-surface px-3.5 text-sm text-ink placeholder:text-ink-3 focus:outline-none focus:border-brand focus:ring-4 focus:ring-brand/10"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowNewForm(false)}
              className="h-10 px-4 rounded-xl text-[13px] font-medium text-ink-2 hover:bg-subtle"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="h-10 px-4 rounded-xl bg-brand text-white text-[13px] font-semibold hover:bg-brand-strong"
            >
              Save plant
            </button>
          </div>
        </form>
      )}

      {/* Profile Selector Tabs */}
      {profiles.length === 0 ? (
        <div className="rounded-3xl border border-dashed border-line-strong p-10 text-center text-sm text-ink-2">
          No plants yet. Add one above, or tap &ldquo;Start care plan&rdquo; after checking a leaf.
        </div>
      ) : (
        <div className="space-y-6">
          <div className="flex flex-wrap gap-2">
            {profiles.map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => onSelectPlant(p.id)}
                className={`h-10 px-4 rounded-full text-[13px] font-semibold border transition-colors ${
                  p.id === activePlantId
                    ? 'bg-brand border-brand text-white'
                    : 'bg-surface text-ink border-line hover:border-brand/40'
                }`}
              >
                {p.name} · <span className="opacity-75 capitalize">{p.cropId}</span>
              </button>
            ))}
          </div>

          {activePlant && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              {/* Care Plans Column */}
              <div className="space-y-4">
                <h2 className="text-base font-bold text-ink flex items-center gap-2">
                  <CalendarClock className="w-4 h-4 text-brand" />
                  <span>Care plans for {activePlant.name}</span>
                </h2>
                {plantPlans.length === 0 ? (
                  <div className="rounded-3xl border border-line bg-surface p-5 text-sm text-ink-2">
                    No care plan for this plant yet. Check a leaf and tap &ldquo;Start care plan&rdquo; to add guided steps.
                  </div>
                ) : (
                  plantPlans.map((cp) => {
                    const reminder = getReminderStatus(cp.nextCheckAt);
                    return (
                      <div key={cp.id} className="rounded-3xl border border-line bg-surface p-5 sm:p-6 space-y-4">
                        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line pb-3">
                          <div>
                            <h3 className="text-sm font-bold text-ink">{cp.diseaseName}</h3>
                            <p className="text-[11px] text-ink-2">
                              Created {new Date(cp.createdAt).toLocaleDateString()}
                            </p>
                          </div>
                          <span
                            className={`px-2.5 py-0.5 rounded-full text-[11px] font-semibold border ${
                              reminder.isDue
                                ? 'bg-warn-soft text-warn border-transparent'
                                : 'bg-brand-soft text-brand-ink border-transparent'
                            }`}
                          >
                            {reminder.label}
                          </span>
                        </div>

                        {cp.isUncertain && (
                          <div className="p-2.5 rounded-xl bg-warn-soft text-[12px] text-warn flex items-start gap-2">
                            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                            <span>Linked scan was flagged uncertain. Prioritize re-imaging or expert review before chemical action.</span>
                          </div>
                        )}

                        <ul className="space-y-2">
                          {cp.tasks.map((task) => (
                            <li key={task.id}>
                              <button
                                type="button"
                                onClick={() => onToggleTask(cp.id, task.id)}
                                className="w-full text-left flex items-start gap-3 text-sm text-ink py-1"
                              >
                                {task.completed ? (
                                  <CheckSquare className="w-4 h-4 text-brand shrink-0 mt-0.5" />
                                ) : (
                                  <Square className="w-4 h-4 text-ink-3 shrink-0 mt-0.5" />
                                )}
                                <span className={task.completed ? 'line-through opacity-60' : ''}>
                                  {task.label}
                                </span>
                              </button>
                            </li>
                          ))}
                        </ul>

                        <div className="flex flex-wrap gap-2">
                          <button
                            type="button"
                            onClick={() => downloadReminderIcs(cp, activePlant.name)}
                            className="h-8 px-3 rounded-lg border border-line bg-surface text-[12px] font-semibold text-ink hover:bg-subtle"
                          >
                            Add next check to phone calendar
                          </button>
                          {reminder.isDue && (
                            <button
                              type="button"
                              onClick={() => onUpdateReminder(cp.id, cp.reminderIntervalDays)}
                              className="h-8 px-3 rounded-lg bg-brand text-[12px] font-semibold text-white hover:bg-brand-strong"
                            >
                              Checked today, remind me again in {cp.reminderIntervalDays}d
                            </button>
                          )}
                        </div>

                        <div className="pt-2 border-t border-line flex items-center justify-between text-[11px] text-ink-2">
                          <span>Monitoring reminder:</span>
                          <div className="flex gap-1.5">
                            {[2, 3, 7].map((d) => (
                              <button
                                key={d}
                                type="button"
                                onClick={() => onUpdateReminder(cp.id, d)}
                                className={`h-7 px-2.5 rounded-lg border text-[12px] font-semibold ${
                                  cp.reminderIntervalDays === d
                                    ? 'bg-brand border-brand text-white'
                                    : 'bg-surface text-ink border-line'
                                }`}
                              >
                                {d}d
                              </button>
                            ))}
                          </div>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>

              {/* Follow-Up Diary & Photo Comparison Column */}
              <div className="space-y-4">
                <h2 className="text-base font-bold text-ink flex items-center gap-2">
                  <Camera className="w-4 h-4 text-brand" />
                  <span>Follow-ups and photo comparison</span>
                </h2>

                {/* Log Follow-up Form */}
                <form onSubmit={handleAddFollowUp} className="rounded-3xl border border-line bg-surface p-5 space-y-3">
                  <label className="block text-sm font-semibold text-ink">Log a follow-up</label>
                  <input
                    type="file"
                    accept="image/*"
                    onChange={handlePhotoUpload}
                    className="block w-full text-[13px] text-ink-2 file:mr-3 file:h-9 file:px-3.5 file:rounded-xl file:border-0 file:bg-subtle file:text-ink file:font-semibold hover:file:bg-line"
                  />
                  <textarea
                    rows={2}
                    placeholder="Notes (e.g., removed lower leaves, fewer spots on new growth)..."
                    value={followUpNotes}
                    onChange={(e) => setFollowUpNotes(e.target.value)}
                    className="w-full rounded-xl border border-line bg-surface p-3 text-sm text-ink placeholder:text-ink-3 focus:outline-none focus:border-brand focus:ring-4 focus:ring-brand/10"
                  />
                  <button
                    type="submit"
                    className="h-10 px-4 rounded-xl bg-brand text-white text-[13px] font-semibold hover:bg-brand-strong"
                  >
                    Save follow-up
                  </button>
                </form>

                {/* Side-by-Side Photo Comparison */}
                {plantEntries.length >= 2 && leftEntry && rightEntry && (
                  <div className="rounded-3xl border border-line bg-surface p-5 space-y-3">
                    <div className="flex items-center gap-2 text-sm font-bold text-ink">
                      <ArrowLeftRight className="w-4 h-4 text-brand" />
                      <span>Compare two follow-ups side by side</span>
                    </div>
                    <div className="grid grid-cols-2 gap-3">
                      {[
                        { label: 'Earlier', entry: leftEntry, setId: setCompareLeftId, val: compareLeftId },
                        { label: 'Later', entry: rightEntry, setId: setCompareRightId, val: compareRightId }
                      ].map((side) => (
                        <div key={side.label} className="space-y-1.5">
                          <select
                            value={side.val}
                            onChange={(e) => side.setId(e.target.value)}
                            className="w-full rounded-lg border border-line px-2 py-1 text-[11px]"
                          >
                            {plantEntries.map((pe) => (
                              <option key={pe.id} value={pe.id}>
                                {new Date(pe.createdAt).toLocaleDateString()} — {pe.assessmentLabel || 'Follow-up'}
                              </option>
                            ))}
                          </select>
                          {side.entry.photoUrl && (
                            <img
                              src={side.entry.photoUrl}
                              alt={side.label}
                              className="w-full h-36 object-cover rounded-xl border border-line"
                            />
                          )}
                          <p className="text-[11px] text-ink-2">{side.entry.notes}</p>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* Timeline */}
                <div className="space-y-2.5">
                  {plantEntries.map((entry) => (
                    <div key={entry.id} className="rounded-2xl border border-line bg-surface p-3 flex gap-3 items-start">
                      {entry.photoUrl && (
                        <img
                          src={entry.photoUrl}
                          alt="Diary"
                          className="w-16 h-16 rounded-lg object-cover border border-line shrink-0"
                        />
                      )}
                      <div className="text-[13px] space-y-1 min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="font-bold text-ink">
                            {new Date(entry.createdAt).toLocaleString()}
                          </span>
                          {entry.assessmentLabel && (
                            <span className="px-2 py-0.5 rounded-full bg-brand-soft text-brand-ink text-[10px] font-semibold flex items-center gap-1">
                              <CheckCircle2 className="w-3 h-3" /> {entry.assessmentLabel}
                            </span>
                          )}
                        </div>
                        <p className="text-ink-2">{entry.notes}</p>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
