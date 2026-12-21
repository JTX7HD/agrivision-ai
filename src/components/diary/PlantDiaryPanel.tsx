import React, { useRef, useState } from 'react';
import { Plus, CheckCircle2, Circle, Camera, AlertTriangle, CalendarPlus, X, Trash2 } from 'lucide-react';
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
  onDeletePlant: (plantId: string) => void;
  onDeleteEntry: (entryId: string) => void;
}

const SUPPORTED_CROPS = CROPS_DATA.filter((c) => c.supported);
const cropName = (id: string) => (SUPPORTED_CROPS.find((c) => c.id === id)?.name ?? id).replace(/\s*\(.*\)/, '');
const shortDate = (iso: string) => new Date(iso).toLocaleDateString(undefined, { day: 'numeric', month: 'short' });

/** Shrinks a photo to at most 640 px so the diary fits in the phone's storage. */
function readPhoto(file: File, done: (dataUrl: string) => void) {
  const reader = new FileReader();
  reader.onloadend = () => {
    if (typeof reader.result !== 'string') return;
    const raw = reader.result;
    const img = new Image();
    img.onload = () => {
      const scale = Math.min(1, 640 / Math.max(img.width, img.height));
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(img.width * scale));
      canvas.height = Math.max(1, Math.round(img.height * scale));
      const ctx = canvas.getContext('2d');
      if (!ctx) return done(raw);
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      done(canvas.toDataURL('image/jpeg', 0.78));
    };
    img.onerror = () => done(raw);
    img.src = raw;
  };
  reader.readAsDataURL(file);
}

const card = 'rounded-3xl border border-line bg-surface p-5 sm:p-6';
const btnPrimary = 'inline-flex items-center justify-center gap-1.5 h-10 px-4 rounded-xl bg-brand text-white text-[13px] font-semibold hover:bg-brand-strong disabled:opacity-40';
const btnSecondary = 'inline-flex items-center justify-center gap-1.5 h-10 px-4 rounded-xl bg-surface border border-line text-ink text-[13px] font-semibold hover:border-brand/40';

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
  onAddDiaryEntry,
  onDeletePlant,
  onDeleteEntry
}) => {
  const [showNewForm, setShowNewForm] = useState(false);
  const [newName, setNewName] = useState('');
  const [newCrop, setNewCrop] = useState<CropId>('tomato');
  const [photo, setPhoto] = useState('');
  const [note, setNote] = useState('');
  const fileRef = useRef<HTMLInputElement>(null);

  const activePlantId = selectedPlantId && profiles.some((p) => p.id === selectedPlantId)
    ? selectedPlantId
    : profiles[0]?.id || null;
  const activePlant = profiles.find((p) => p.id === activePlantId) || null;
  // Plans and entries are stored newest first.
  const plans = carePlans.filter((cp) => cp.plantId === activePlantId);
  const plan = plans[0];
  const olderPlans = plans.slice(1);
  const plantEntries = entries.filter((e) => e.plantId === activePlantId);
  const withPhotos = plantEntries.filter((e) => e.photoUrl);
  const first = withPhotos[withPhotos.length - 1];
  const latest = withPhotos[0];

  const latestScanSaved = Boolean(latestScan && entries.some((e) => e.scanId && e.scanId === latestScan.scanId));

  const createPlant = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim()) return;
    const created = onCreateProfile({ name: newName.trim(), cropId: newCrop, location: '', notes: '' });
    onSelectPlant(created.id);
    setNewName('');
    setShowNewForm(false);
  };

  const saveFollowUp = () => {
    if (!activePlantId || (!photo && !note.trim())) return;
    onAddDiaryEntry({ plantId: activePlantId, photoUrl: photo, notes: note.trim() || 'Follow-up photo' });
    setPhoto('');
    setNote('');
  };

  const newPlantForm = (
    <form onSubmit={createPlant} className={`${card} space-y-4`}>
      <div className="flex items-center justify-between">
        <h2 className="text-base font-bold text-ink">New plant</h2>
        {profiles.length > 0 && (
          <button type="button" onClick={() => setShowNewForm(false)} aria-label="Close" className="w-8 h-8 rounded-lg flex items-center justify-center text-ink-2 hover:bg-subtle">
            <X className="w-4 h-4" />
          </button>
        )}
      </div>
      <input
        type="text"
        required
        autoFocus
        placeholder="Name, e.g. Tomatoes by the well"
        value={newName}
        onChange={(e) => setNewName(e.target.value)}
        className="w-full h-11 rounded-xl border border-line bg-surface px-3.5 text-sm text-ink placeholder:text-ink-3 focus:outline-none focus:border-brand focus:ring-4 focus:ring-brand/10"
      />
      <div className="flex flex-wrap gap-2">
        {SUPPORTED_CROPS.map((c) => (
          <button
            key={c.id}
            type="button"
            onClick={() => setNewCrop(c.id)}
            className={`h-9 px-3.5 rounded-full text-[13px] font-semibold border transition-colors ${
              newCrop === c.id ? 'bg-brand border-brand text-white' : 'bg-surface border-line text-ink hover:border-brand/40'
            }`}
          >
            {cropName(c.id)}
          </button>
        ))}
      </div>
      <button type="submit" className={`${btnPrimary} w-full sm:w-auto`}>Save plant</button>
    </form>
  );

  return (
    <div className="max-w-2xl mx-auto px-5 pt-8 sm:pt-12 space-y-5 animate-fade-up">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-[28px] sm:text-[34px] leading-[1.1] font-bold text-ink">Plant diary</h1>
          <p className="mt-2 text-[15px] text-ink-2">Follow each plant's care steps and see if it is getting better.</p>
        </div>
        {profiles.length > 0 && !showNewForm && (
          <button type="button" onClick={() => setShowNewForm(true)} className={btnSecondary}>
            <Plus className="w-4 h-4" /> New plant
          </button>
        )}
      </header>

      {storageError && (
        <div className="rounded-xl bg-warn-soft p-3 text-sm text-warn flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          <span>{storageError}</span>
        </div>
      )}

      {latestScan && !latestScanSaved && (
        <button
          type="button"
          onClick={() => onCreateFromScan(latestScan, activePlantId || undefined)}
          className="w-full flex items-center gap-3 rounded-2xl border border-line bg-surface p-3 pr-4 text-left hover:border-brand/40"
        >
          <img src={latestScan.imageUrl} alt="" className="w-11 h-11 rounded-xl object-cover shrink-0" />
          <span className="min-w-0 flex-1">
            <span className="block text-[12px] text-ink-3">Latest scan</span>
            <span className="block text-sm font-semibold text-ink truncate">{latestScan.disease.name}</span>
          </span>
          <span className="text-[13px] font-semibold text-brand shrink-0">
            {activePlant ? `Add to ${activePlant.name}` : 'Start care plan'}
          </span>
        </button>
      )}

      {(showNewForm || profiles.length === 0) && newPlantForm}

      {profiles.length === 0 && !latestScan && (
        <p className="text-center text-sm text-ink-2">Or check a leaf first, then tap &ldquo;Start care plan&rdquo; on the result.</p>
      )}

      {profiles.length > 1 && (
        <div className="flex gap-2 overflow-x-auto pb-1 -mx-1 px-1">
          {profiles.map((p) => (
            <button
              key={p.id}
              type="button"
              onClick={() => onSelectPlant(p.id)}
              className={`h-9 px-4 rounded-full text-[13px] font-semibold border whitespace-nowrap transition-colors ${
                p.id === activePlantId ? 'bg-brand border-brand text-white' : 'bg-surface text-ink border-line hover:border-brand/40'
              }`}
            >
              {p.name}
            </button>
          ))}
        </div>
      )}

      {activePlant && (
        <>
          {/* Plant, reminder and care steps */}
          <section className={`${card} space-y-4`}>
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <h2 className="text-lg font-bold text-ink truncate">{activePlant.name}</h2>
                <p className="text-[13px] text-ink-2">
                  {cropName(activePlant.cropId)}
                  {plan ? ` · ${plan.diseaseName}` : ''}
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  if (window.confirm(`Delete "${activePlant.name}"? Its care steps and photos will be removed too. This can't be undone.`)) {
                    onDeletePlant(activePlant.id);
                  }
                }}
                aria-label={`Delete ${activePlant.name}`}
                title="Delete plant"
                className="w-9 h-9 shrink-0 rounded-xl border border-line flex items-center justify-center text-ink-2 hover:text-danger hover:border-danger/40 hover:bg-danger-soft"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            </div>

            {!plan ? (
              <p className="text-sm text-ink-2">
                No care steps yet. Check a leaf of this plant and tap &ldquo;Start care plan&rdquo;.
              </p>
            ) : (
              <>
                {(() => {
                  const reminder = getReminderStatus(plan.nextCheckAt);
                  return (
                    <div className={`rounded-2xl p-3 flex flex-wrap items-center gap-x-3 gap-y-2 ${reminder.isDue ? 'bg-warn-soft' : 'bg-brand-soft/60'}`}>
                      <span className={`text-sm font-semibold flex-1 min-w-[10rem] ${reminder.isDue ? 'text-warn' : 'text-brand-ink'}`}>
                        {reminder.isDue ? 'Time to check this plant' : reminder.label}
                      </span>
                      {reminder.isDue && (
                        <button type="button" onClick={() => onUpdateReminder(plan.id, plan.reminderIntervalDays)} className="h-8 px-3 rounded-lg bg-brand text-white text-[12px] font-semibold hover:bg-brand-strong">
                          Checked today
                        </button>
                      )}
                      <label className="flex items-center gap-1.5 text-[12px] text-ink-2">
                        Every
                        <select
                          value={plan.reminderIntervalDays}
                          onChange={(e) => onUpdateReminder(plan.id, Number(e.target.value))}
                          className="h-8 rounded-lg border border-line bg-surface px-1.5 text-[12px] font-semibold text-ink"
                        >
                          {[2, 3, 7].map((d) => <option key={d} value={d}>{d} days</option>)}
                        </select>
                      </label>
                      <button
                        type="button"
                        onClick={() => downloadReminderIcs(plan, activePlant.name)}
                        aria-label="Add the next check to your phone calendar"
                        title="Add to phone calendar"
                        className="h-8 w-8 rounded-lg border border-line bg-surface flex items-center justify-center text-ink hover:bg-subtle"
                      >
                        <CalendarPlus className="w-4 h-4" />
                      </button>
                    </div>
                  );
                })()}

                {plan.isUncertain && (
                  <p className="text-[12.5px] text-warn flex items-start gap-2">
                    <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                    The scan was not sure. Take a clearer photo or ask your KVK before buying any treatment.
                  </p>
                )}

                <div>
                  <p className="text-[12px] font-semibold text-ink-3 mb-1">
                    Care steps · {plan.tasks.filter((t) => t.completed).length} of {plan.tasks.length} done
                  </p>
                  <ul className="divide-y divide-line">
                    {plan.tasks.map((task) => (
                      <li key={task.id}>
                        <button type="button" onClick={() => onToggleTask(plan.id, task.id)} className="w-full text-left flex items-start gap-3 py-2.5 text-sm text-ink">
                          {task.completed
                            ? <CheckCircle2 className="w-5 h-5 text-brand shrink-0" />
                            : <Circle className="w-5 h-5 text-ink-3 shrink-0" />}
                          <span className={task.completed ? 'line-through text-ink-3' : ''}>{task.label}</span>
                        </button>
                      </li>
                    ))}
                  </ul>
                </div>

                {olderPlans.length > 0 && (
                  <details className="text-[13px] text-ink-2">
                    <summary className="cursor-pointer font-semibold">Earlier care plans ({olderPlans.length})</summary>
                    <ul className="mt-2 space-y-1">
                      {olderPlans.map((op) => (
                        <li key={op.id}>
                          {shortDate(op.createdAt)} · {op.diseaseName} · {op.tasks.filter((t) => t.completed).length}/{op.tasks.length} done
                        </li>
                      ))}
                    </ul>
                  </details>
                )}
              </>
            )}
          </section>

          {/* Progress: first photo next to the latest one */}
          {first && latest && first.id !== latest.id && (
            <section className={`${card} space-y-3`}>
              <h2 className="text-base font-bold text-ink">Is it getting better?</h2>
              <div className="grid grid-cols-2 gap-3">
                {[{ label: 'First', e: first }, { label: 'Latest', e: latest }].map(({ label, e }) => (
                  <figure key={label} className="space-y-1.5">
                    <img src={e.photoUrl} alt={`${label} photo`} className="w-full aspect-square object-cover rounded-2xl border border-line" />
                    <figcaption className="text-[12px] text-ink-2">
                      <span className="font-semibold text-ink">{label}</span> · {shortDate(e.createdAt)}
                    </figcaption>
                  </figure>
                ))}
              </div>
            </section>
          )}

          {/* Add a follow-up */}
          <section className={`${card} space-y-3`}>
            <h2 className="text-base font-bold text-ink">Add a follow-up</h2>
            <input
              ref={fileRef}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) readPhoto(file, setPhoto);
                e.target.value = '';
              }}
            />
            <div className="flex gap-3 items-start">
              {photo ? (
                <div className="relative shrink-0">
                  <img src={photo} alt="New follow-up" className="w-20 h-20 rounded-xl object-cover border border-line" />
                  <button type="button" onClick={() => setPhoto('')} aria-label="Remove photo" className="absolute -top-2 -right-2 w-6 h-6 rounded-full bg-ink text-white flex items-center justify-center">
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              ) : (
                <button type="button" onClick={() => fileRef.current?.click()} className="w-20 h-20 shrink-0 rounded-xl border border-dashed border-line-strong flex flex-col items-center justify-center gap-1 text-[11px] font-semibold text-ink-2 hover:border-brand/40">
                  <Camera className="w-5 h-5" />
                  Photo
                </button>
              )}
              <textarea
                rows={3}
                placeholder="What changed? e.g. fewer spots on new leaves"
                value={note}
                onChange={(e) => setNote(e.target.value)}
                className="flex-1 min-w-0 rounded-xl border border-line bg-surface p-3 text-sm text-ink placeholder:text-ink-3 focus:outline-none focus:border-brand focus:ring-4 focus:ring-brand/10"
              />
            </div>
            <button type="button" onClick={saveFollowUp} disabled={!photo && !note.trim()} className={btnPrimary}>
              Save follow-up
            </button>
          </section>

          {/* History */}
          {plantEntries.length > 0 && (
            <section className="space-y-2">
              <h2 className="text-[13px] font-semibold text-ink-3 px-1">History</h2>
              {plantEntries.map((entry) => (
                <div key={entry.id} className="rounded-2xl border border-line bg-surface p-3 flex gap-3 items-center">
                  {entry.photoUrl ? (
                    <img src={entry.photoUrl} alt="" className="w-14 h-14 rounded-xl object-cover border border-line shrink-0" />
                  ) : (
                    <div className="w-14 h-14 rounded-xl bg-subtle shrink-0" />
                  )}
                  <div className="min-w-0 flex-1 text-[13px]">
                    <p className="font-semibold text-ink">
                      {shortDate(entry.createdAt)}
                      {entry.assessmentLabel ? ` · ${entry.assessmentLabel}` : ''}
                    </p>
                    <p className="text-ink-2 line-clamp-2">{entry.notes}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      if (window.confirm('Delete this diary entry? This can\'t be undone.')) onDeleteEntry(entry.id);
                    }}
                    aria-label="Delete this entry"
                    title="Delete entry"
                    className="w-8 h-8 shrink-0 rounded-lg flex items-center justify-center text-ink-3 hover:text-danger hover:bg-danger-soft"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              ))}
            </section>
          )}
        </>
      )}
    </div>
  );
};
