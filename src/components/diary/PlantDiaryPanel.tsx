import React, { useState, useEffect } from 'react';
import {
  Sprout, Plus, CheckSquare, Square, CalendarClock,
  Camera, ArrowLeftRight, AlertTriangle, CheckCircle2
} from 'lucide-react';
import type { CropId, FullAnalysisResult } from '../../models/types';
import { CROPS_DATA } from '../../data/cropsData';
import { getReminderStatus, type CarePlan, type DiaryEntry, type PlantProfile } from '../../services/diary/plantDiaryService';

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
    <div className="max-w-5xl mx-auto px-4 py-6 space-y-6">
      {/* Header */}
      <div className="rounded-2xl border border-[#E4DABF] bg-[#F0E9D8] p-5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-xl bg-[#28421F] text-[#FAF7EF] flex items-center justify-center shrink-0">
            <Sprout className="w-5 h-5" />
          </div>
          <div>
            <h1 className="text-xl font-bold text-[#28271F]">Smart Care Plans &amp; Plant Diary</h1>
            <p className="text-xs text-[#5A5647] mt-0.5">
              Track plant plots, follow reviewed non-prescriptive care checklists, and compare follow-up leaf photos.
            </p>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          {latestScan && (
            <button
              type="button"
              onClick={() => onCreateFromScan(latestScan, activePlantId || undefined)}
              className="px-3.5 py-2 rounded-xl bg-[#5C7A3F] hover:bg-[#28421F] text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>Link Latest Scan ({latestScan.disease.name})</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => setShowNewForm((s) => !s)}
            className="px-3.5 py-2 rounded-xl bg-[#28421F] text-[#FAF7EF] text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>New Plant Profile</span>
          </button>
        </div>
      </div>

      {/* Storage Warning */}
      {storageError && (
        <div className="rounded-xl border border-amber-300 bg-amber-50 p-3 text-xs text-amber-900 flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          <span>{storageError}</span>
        </div>
      )}

      {/* Create Plant Profile Form */}
      {showNewForm && (
        <form onSubmit={handleCreateProfile} className="rounded-2xl border border-[#E4DABF] bg-white p-5 space-y-3">
          <h2 className="text-sm font-bold text-[#28271F]">Create Plant Profile</h2>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <input
              type="text"
              required
              placeholder="Plant / Plot Name (e.g. Bed A Tomato)"
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              className="rounded-xl border border-[#E4DABF] px-3 py-2 text-sm text-[#28271F]"
            />
            <select
              value={newCrop}
              onChange={(e) => setNewCrop(e.target.value as CropId)}
              className="rounded-xl border border-[#E4DABF] px-3 py-2 text-sm text-[#28271F]"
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
              className="rounded-xl border border-[#E4DABF] px-3 py-2 text-sm text-[#28271F]"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowNewForm(false)}
              className="px-3 py-1.5 rounded-lg text-xs text-[#5A5647] cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-1.5 rounded-lg bg-[#28421F] text-[#FAF7EF] text-xs font-semibold cursor-pointer"
            >
              Save Profile
            </button>
          </div>
        </form>
      )}

      {/* Profile Selector Tabs */}
      {profiles.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-[#E4DABF] bg-white p-8 text-center text-sm text-[#5A5647]">
          No plant profiles yet. Create a plant profile above or click &ldquo;Create Care Plan &amp; Diary Entry&rdquo; after any scan.
        </div>
      ) : (
        <div className="space-y-6">
          <div className="flex flex-wrap gap-2">
            {profiles.map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => onSelectPlant(p.id)}
                className={`px-3.5 py-2 rounded-xl text-xs font-semibold border transition-colors cursor-pointer ${
                  p.id === activePlantId
                    ? 'bg-[#28421F] text-[#FAF7EF] border-[#28421F]'
                    : 'bg-white text-[#28271F] border-[#E4DABF] hover:bg-[#F0E9D8]'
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
                <h2 className="text-base font-bold text-[#28271F] flex items-center gap-2">
                  <CalendarClock className="w-4 h-4 text-[#5C7A3F]" />
                  <span>Care Plans for {activePlant.name}</span>
                </h2>
                {plantPlans.length === 0 ? (
                  <div className="rounded-2xl border border-[#E4DABF] bg-white p-5 text-xs text-[#5A5647]">
                    No care plans linked to this plant yet. Run a scan and click &ldquo;Create Care Plan&rdquo; to populate reviewed guidance.
                  </div>
                ) : (
                  plantPlans.map((cp) => {
                    const reminder = getReminderStatus(cp.nextCheckAt);
                    return (
                      <div key={cp.id} className="rounded-2xl border border-[#E4DABF] bg-white p-5 space-y-3">
                        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#F0E9D8] pb-3">
                          <div>
                            <h3 className="text-sm font-bold text-[#28271F]">{cp.diseaseName}</h3>
                            <p className="text-[11px] text-[#5A5647]">
                              Created {new Date(cp.createdAt).toLocaleDateString()}
                            </p>
                          </div>
                          <span
                            className={`px-2.5 py-0.5 rounded-full text-[11px] font-semibold border ${
                              reminder.isDue
                                ? 'bg-amber-100 text-amber-900 border-amber-300'
                                : 'bg-emerald-100 text-emerald-900 border-emerald-300'
                            }`}
                          >
                            {reminder.label}
                          </span>
                        </div>

                        {cp.isUncertain && (
                          <div className="p-2.5 rounded-xl bg-amber-50 border border-amber-200 text-[11px] text-amber-900 flex items-start gap-2">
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
                                className="w-full text-left flex items-start gap-2.5 text-xs text-[#28271F] cursor-pointer"
                              >
                                {task.completed ? (
                                  <CheckSquare className="w-4 h-4 text-[#5C7A3F] shrink-0 mt-0.5" />
                                ) : (
                                  <Square className="w-4 h-4 text-[#8A6A45] shrink-0 mt-0.5" />
                                )}
                                <span className={task.completed ? 'line-through opacity-60' : ''}>
                                  {task.label}
                                </span>
                              </button>
                            </li>
                          ))}
                        </ul>

                        <div className="pt-2 border-t border-[#F0E9D8] flex items-center justify-between text-[11px] text-[#5A5647]">
                          <span>Monitoring reminder:</span>
                          <div className="flex gap-1.5">
                            {[2, 3, 7].map((d) => (
                              <button
                                key={d}
                                type="button"
                                onClick={() => onUpdateReminder(cp.id, d)}
                                className={`px-2 py-0.5 rounded border cursor-pointer ${
                                  cp.reminderIntervalDays === d
                                    ? 'bg-[#28421F] text-white border-[#28421F]'
                                    : 'bg-[#FAF7EF] text-[#28271F] border-[#E4DABF]'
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
                <h2 className="text-base font-bold text-[#28271F] flex items-center gap-2">
                  <Camera className="w-4 h-4 text-[#5C7A3F]" />
                  <span>Follow-Up Diary &amp; Photo Comparison</span>
                </h2>

                {/* Log Follow-up Form */}
                <form onSubmit={handleAddFollowUp} className="rounded-2xl border border-[#E4DABF] bg-white p-4 space-y-3">
                  <label className="block text-xs font-semibold text-[#28271F]">Log Follow-Up Observation</label>
                  <input
                    type="file"
                    accept="image/*"
                    onChange={handlePhotoUpload}
                    className="block w-full text-xs text-[#5A5647]"
                  />
                  <textarea
                    rows={2}
                    placeholder="Notes (e.g., removed lower leaves, fewer spots on new growth)..."
                    value={followUpNotes}
                    onChange={(e) => setFollowUpNotes(e.target.value)}
                    className="w-full rounded-xl border border-[#E4DABF] p-2.5 text-xs text-[#28271F]"
                  />
                  <button
                    type="submit"
                    className="px-4 py-2 rounded-xl bg-[#28421F] text-[#FAF7EF] text-xs font-semibold cursor-pointer"
                  >
                    Save Diary Entry
                  </button>
                </form>

                {/* Side-by-Side Photo Comparison */}
                {plantEntries.length >= 2 && leftEntry && rightEntry && (
                  <div className="rounded-2xl border border-[#E4DABF] bg-white p-4 space-y-3">
                    <div className="flex items-center gap-2 text-xs font-bold text-[#28271F]">
                      <ArrowLeftRight className="w-4 h-4 text-[#5C7A3F]" />
                      <span>Side-by-Side Follow-Up Comparison</span>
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
                            className="w-full rounded-lg border border-[#E4DABF] px-2 py-1 text-[11px]"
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
                              className="w-full h-36 object-cover rounded-xl border border-[#E4DABF]"
                            />
                          )}
                          <p className="text-[11px] text-[#5A5647]">{side.entry.notes}</p>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* Timeline */}
                <div className="space-y-2.5">
                  {plantEntries.map((entry) => (
                    <div key={entry.id} className="rounded-xl border border-[#E4DABF] bg-[#FAF7EF] p-3 flex gap-3 items-start">
                      {entry.photoUrl && (
                        <img
                          src={entry.photoUrl}
                          alt="Diary"
                          className="w-16 h-16 rounded-lg object-cover border border-[#E4DABF] shrink-0"
                        />
                      )}
                      <div className="text-xs space-y-1">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="font-bold text-[#28271F]">
                            {new Date(entry.createdAt).toLocaleString()}
                          </span>
                          {entry.assessmentLabel && (
                            <span className="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-900 text-[10px] font-semibold flex items-center gap-1">
                              <CheckCircle2 className="w-3 h-3" /> {entry.assessmentLabel}
                            </span>
                          )}
                        </div>
                        <p className="text-[#5A5647]">{entry.notes}</p>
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
