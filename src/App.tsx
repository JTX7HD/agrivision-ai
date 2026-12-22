import React, { useState, useEffect, useRef, useCallback, Suspense, lazy } from "react";
import {
  Camera, Upload, Home, LayoutGrid, ScanLine, History as HistoryIcon,
  ChevronRight, Layers, ArrowRight, Menu, X, RotateCcw,
  MessageSquare, Sprout, Sun, Focus, Leaf, ImagePlus,
  CalendarClock, Cpu, Trash2, AlertTriangle, ArrowLeft, CloudDownload,
} from "lucide-react";
import type { CropId, FullAnalysisResult, ScanItem, PipelineStageStatus } from "./models/types";
import { CROPS_DATA, getCropById } from "./data/cropsData";
import { DISEASES_KNOWLEDGE_BASE } from "./data/diseasesData";
import { analyzeLeafPipeline } from "./services/aiService";
import { APP_UPDATED_MESSAGE, clearModelSessionCache } from "./services/onnx/modelLoader";
import { getReminderStatus } from "./services/diary/plantDiaryService";
import { useScanHistory } from "./hooks/useScanHistory";
import { usePlantDiary } from "./hooks/usePlantDiary";
import { useCameraStream } from "./hooks/useCameraStream";
import { prepareImageForAnalysis } from "./utils/resizeImage";
import { isCropReadyOffline, offlineSupported, OFFLINE_CROPS } from "./utils/offline";
import { DiseaseResultCard } from "./components/result/DiseaseResultCard";
import { PipelineVisualizer } from "./components/analysis/PipelineVisualizer";
import { useDevMode, useDevModeHold } from "./utils/devMode";
import { WeatherRiskCard } from "./components/weather/WeatherRiskCard";
import { FieldCheckView } from "./components/fieldCheck/FieldCheckView";
import { getFieldCheckCopy } from "./components/fieldCheck/fieldCheckCopy";
// Researcher tool: loaded only when developer mode is on, so farmers never download it.
const TrainingControlPanel = lazy(() =>
  import("./components/dashboard/TrainingControlPanel").then((m) => ({ default: m.TrainingControlPanel }))
);
import { AgriChatPanel } from "./components/chat/AgriChatPanel";
import { PlantDiaryPanel } from "./components/diary/PlantDiaryPanel";
import { I18nProvider, useTranslation } from "./i18n/i18nContext";
import { LanguageSelector } from "./components/common/LanguageSelector";
import { HomeExperience } from "./components/home/HomeExperience";
import { OfflinePanel } from "./components/offline/OfflinePanel";
import { DemoPhotosView } from "./components/demo/DemoPhotosView";
import { useSecretDemoTap } from "./components/demo/useSecretDemoTap";
import { UpdateNotice } from "./components/offline/UpdateNotice";
import { getOfflineCopy } from "./components/offline/offlineCopy";
import { validateImageQuality } from "./services/onnx/imageQualityCheck";
import { describePhotoQuality, getPhotoGuidanceCopy, type PhotoGuidance } from "./components/scanner/photoGuidanceCopy";
import { APP_VERSION } from "./utils/appUpdate";
import type { TranslationDictionary } from "./i18n/types";
import {
  Button, Card, Disclosure, Eyebrow, LeafMark, Notice, PageHeader, Pill, SectionTitle, Thumb,
} from "./components/ui/primitives";
import { cn } from "./components/ui/styles";
import { confidenceWords, shortDiseaseName, statusFromScan } from "./utils/assessmentStatus";

/* ---------------------------------------------------------
   ROUTING (hash based, so the browser Back button works)
--------------------------------------------------------- */
const VIEWS = ["home", "dashboard", "scan", "analysis", "results", "agrichat", "diary", "history", "offline", "demo", "field"] as const;
type View = (typeof VIEWS)[number];
type SetView = (v: View) => void;

function readHashView(): View {
  const raw = window.location.hash.replace(/^#\/?/, "");
  return (VIEWS as readonly string[]).includes(raw) ? (raw as View) : "home";
}

function useHashView(): [View, SetView] {
  const [view, setViewState] = useState<View>(readHashView);

  useEffect(() => {
    const onHash = () => setViewState(readHashView());
    window.addEventListener("hashchange", onHash);
    return () => window.removeEventListener("hashchange", onHash);
  }, []);

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: "instant" as ScrollBehavior });
  }, [view]);

  const setView = useCallback<SetView>((v) => {
    if (readHashView() === v) {
      window.scrollTo({ top: 0, behavior: "smooth" });
      return;
    }
    window.location.hash = `/${v}`;
  }, []);

  return [view, setView];
}

type NavItem = { id: View; label: string; icon: React.ComponentType<{ size?: number; strokeWidth?: number; className?: string }> };

function getNavItems(t: TranslationDictionary): NavItem[] {
  return [
    { id: "home", label: t.nav.home, icon: Home },
    { id: "dashboard", label: t.nav.dashboard, icon: LayoutGrid },
    { id: "scan", label: t.nav.scan, icon: ScanLine },
    { id: "agrichat", label: "AgriChat", icon: MessageSquare },
    { id: "diary", label: "Diary", icon: Sprout },
    { id: "history", label: t.nav.history, icon: HistoryIcon },
  ];
}

const isActive = (view: View, id: View) => view === id || (id === "scan" && (view === "results" || view === "analysis"));

/* ---------------------------------------------------------
   NAVIGATION
--------------------------------------------------------- */
function Brand({ onClick }: { onClick: () => void }) {
  return (
    <button onClick={onClick} className="flex items-center gap-2.5 shrink-0" aria-label="LeafSight home">
      <LeafMark size={30} />
      <span className="font-display font-bold text-[17px] tracking-tight text-ink whitespace-nowrap">
        Leaf<span className="text-brand">Sight</span>
      </span>
    </button>
  );
}

function TopNav({ view, setView }: { view: View; setView: SetView }) {
  const [open, setOpen] = useState(false);
  const { t, locale } = useTranslation();
  const navItems = getNavItems(t).filter((i) => i.id !== "scan");
  const secretTap = useSecretDemoTap();
  const devHold = useDevModeHold();

  useEffect(() => setOpen(false), [view]);

  return (
    <header className="sticky top-0 z-50 bg-canvas/80 backdrop-blur-xl border-b border-line/70 supports-[backdrop-filter]:bg-canvas/70">
      <div className="max-w-6xl mx-auto px-5 h-16 flex items-center justify-between gap-4">
        <Brand onClick={() => setView("home")} />

        <nav className="hidden lg:flex items-center gap-0.5 p-1 rounded-full bg-surface border border-line" aria-label="Main">
          {navItems.map((item) => {
            const active = isActive(view, item.id);
            return (
              <button
                key={item.id}
                onClick={() => setView(item.id)}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "h-8 px-3.5 rounded-full text-[13px] font-medium transition-colors whitespace-nowrap",
                  active ? "bg-brand text-white" : "text-ink-2 hover:text-ink hover:bg-subtle"
                )}
              >
                {item.label}
              </button>
            );
          })}
        </nav>

        <div className="flex items-center gap-2">
          <LanguageSelector compact />
          <Button size="sm" className="hidden lg:inline-flex" onClick={() => setView("scan")}>
            <Camera size={15} /> {t.nav.scan}
          </Button>
          <button
            className="lg:hidden w-10 h-10 -mr-2 rounded-xl flex items-center justify-center text-ink hover:bg-subtle"
            onClick={() => setOpen((o) => !o)}
            aria-label={open ? "Close menu" : "Open menu"}
            aria-expanded={open}
          >
            {open ? <X size={22} /> : <Menu size={22} />}
          </button>
        </div>
      </div>

      {open && (
        <div className="lg:hidden border-t border-line bg-canvas animate-fade-up">
          <div className="max-w-6xl mx-auto px-5 py-3 grid grid-cols-2 gap-1.5">
            {getNavItems(t).map((item) => {
              const Icon = item.icon;
              const active = isActive(view, item.id);
              return (
                <button
                  key={item.id}
                  onClick={() => setView(item.id)}
                  className={cn(
                    "flex items-center gap-3 h-12 px-3.5 rounded-xl text-sm font-medium text-left",
                    active ? "bg-surface border border-line text-ink" : "text-ink-2 hover:bg-subtle"
                  )}
                >
                  <Icon size={18} className={active ? "text-brand" : "text-ink-3"} />
                  {item.label}
                </button>
              );
            })}
            <button
              onClick={() => setView("offline")}
              aria-current={view === "offline" ? "page" : undefined}
              className={cn(
                "col-span-2 flex items-center gap-3 h-12 px-3.5 rounded-xl text-sm font-medium text-left",
                view === "offline" ? "bg-surface border border-line text-ink" : "text-ink-2 hover:bg-subtle"
              )}
            >
              <CloudDownload size={18} className={view === "offline" ? "text-brand" : "text-ink-3"} />
              {getOfflineCopy(locale).menuLabel}
            </button>
            <p className="col-span-2 px-3.5 pt-1 text-[11.5px] text-ink-3 select-none touch-none" onClick={secretTap} {...devHold}>{getOfflineCopy(locale).version(APP_VERSION)}</p>
          </div>
        </div>
      )}
    </header>
  );
}

function BottomNav({ view, setView }: { view: View; setView: SetView }) {
  const { t } = useTranslation();
  // The story homepage is dark (forest and lime); match it there so the bar doesn't look pasted on.
  const dark = view === "home";
  const all = getNavItems(t);
  const pick = (id: View) => all.find((i) => i.id === id)!;
  const left = [pick("home"), pick("dashboard")];
  const right = [pick("agrichat"), pick("diary")];

  const Item = ({ item }: { item: NavItem }) => {
    const Icon = item.icon;
    const active = isActive(view, item.id);
    return (
      <button
        onClick={() => setView(item.id)}
        aria-current={active ? "page" : undefined}
        className="flex-1 flex flex-col items-center justify-center gap-1 h-full min-w-0"
      >
        <Icon size={21} strokeWidth={active ? 2.3 : 1.8} className={dark ? (active ? "text-lime" : "text-ivory/60") : active ? "text-brand" : "text-ink-3"} />
        <span className={cn("text-[10.5px] font-medium truncate max-w-full px-1", dark ? (active ? "text-lime" : "text-ivory/60") : active ? "text-brand" : "text-ink-3")}>
          {item.label}
        </span>
      </button>
    );
  };

  return (
    <nav
      className={cn("lg:hidden fixed bottom-0 inset-x-0 z-50 backdrop-blur-xl border-t", dark ? "bg-forest/85 border-white/10" : "bg-canvas/90 border-line/80")}
      style={{ paddingBottom: "env(safe-area-inset-bottom)" }}
      aria-label="Quick navigation"
    >
      <div className="max-w-md mx-auto h-16 flex items-stretch px-2">
        {left.map((i) => <Item key={i.id} item={i} />)}
        <div className="flex-1 flex items-center justify-center">
          <button
            onClick={() => setView("scan")}
            aria-label={t.nav.scan}
            className={cn(
              "w-14 h-14 -mt-6 rounded-2xl flex items-center justify-center shadow-lift ring-4 transition-transform active:scale-95",
              dark ? "bg-lime text-forest ring-forest" : cn("text-white ring-canvas", isActive(view, "scan") ? "bg-brand-strong" : "bg-brand")
            )}
          >
            <Camera size={24} />
          </button>
        </div>
        {right.map((i) => <Item key={i.id} item={i} />)}
      </div>
    </nav>
  );
}

function Footer() {
  const secretTap = useSecretDemoTap();
  const devHold = useDevModeHold();
  return (
    <footer className="hidden lg:block border-t border-line mt-8">
      <div className="max-w-6xl mx-auto px-5 py-8 flex items-center justify-between gap-6 text-sm text-ink-3">
        <div className="flex items-center gap-2.5">
          <LeafMark size={22} />
          <span>LeafSight — decision support for farmers. Not a substitute for an agronomist.</span>
        </div>
        <div className="flex items-center gap-5">
          <a href="#/offline" className="hover:text-ink">Offline, install &amp; updates</a>
          <span className="font-mono text-xs select-none" onClick={secretTap} {...devHold}>Version {APP_VERSION}</span>
        </div>
      </div>
    </footer>
  );
}

/* ---------------------------------------------------------
   SHARED PIECES
--------------------------------------------------------- */
const cropLabel = (t: TranslationDictionary, id: string, fallback: string) =>
  t.crops[id as keyof typeof t.crops] || fallback;

function ScanRow({ scan, onClick }: { scan: ScanItem; onClick: () => void }) {
  const status = statusFromScan(scan);
  const date = new Date(scan.timestamp);
  return (
    <button
      onClick={onClick}
      className="w-full flex items-center gap-4 px-4 sm:px-5 py-3.5 text-left hover:bg-subtle/60 transition-colors group"
    >
      <Thumb src={scan.imageUrl} alt={scan.diseaseName} className="w-12 h-12 rounded-xl shrink-0" />
      <div className="min-w-0 flex-1">
        <p className="text-[15px] font-semibold text-ink truncate">{shortDiseaseName(scan.diseaseName, scan.cropName)}</p>
        <p className="text-[13px] text-ink-3 truncate">
          {scan.cropName.replace(/\s*\(.*\)/, "")} · {date.toLocaleDateString(undefined, { month: "short", day: "numeric" })}
          {" · "}
          {confidenceWords(scan.confidence, scan.fullResult?.uncertainty?.isUncertain)}
        </p>
      </div>
      <Pill tone={status.tone} dot className="hidden sm:inline-flex">{status.label}</Pill>
      <span className={cn("sm:hidden w-2 h-2 rounded-full shrink-0", {
        "bg-brand": status.tone === "brand", "bg-warn": status.tone === "warn", "bg-danger": status.tone === "danger",
      })} aria-label={status.label} />
      <ChevronRight size={18} className="text-ink-3 shrink-0 group-hover:translate-x-0.5 transition-transform" />
    </button>
  );
}

function EmptyState({
  icon: Icon, title, body, action,
}: { icon: React.ComponentType<{ size?: number; className?: string }>; title: string; body: string; action?: React.ReactNode }) {
  return (
    <Card className="px-6 py-12 text-center">
      <div className="w-12 h-12 mx-auto rounded-2xl bg-subtle flex items-center justify-center mb-4">
        <Icon size={22} className="text-ink-3" />
      </div>
      <p className="font-semibold text-ink">{title}</p>
      <p className="text-sm text-ink-2 mt-1 max-w-sm mx-auto">{body}</p>
      {action && <div className="mt-5">{action}</div>}
    </Card>
  );
}

/* ---------------------------------------------------------
   DASHBOARD
--------------------------------------------------------- */
function DashboardView({
  setView, scans, onSelectScan, onPickCrop, plantCount, dueCount,
}: {
  setView: SetView;
  scans: ScanItem[];
  onSelectScan: (scan: ScanItem) => void;
  onPickCrop: (id: CropId) => void;
  plantCount: number;
  dueCount: number;
}) {
  const { t } = useTranslation();
  const devMode = useDevMode();
  const needsAttention = scans.filter((s) => statusFromScan(s).kind !== "healthy").length;

  return (
    <div className="max-w-5xl mx-auto px-5 pt-8 sm:pt-12 animate-fade-up">
      <PageHeader title={t.dashboard.title} subtitle={t.dashboard.subtitle} />

      <div className="grid md:grid-cols-[1.4fr_1fr] gap-4 mb-4">
        <button
          onClick={() => setView("scan")}
          className="group relative overflow-hidden text-left rounded-3xl bg-brand p-6 sm:p-7 min-h-[180px] flex flex-col justify-between text-white transition-transform active:scale-[0.99]"
        >
          <div className="absolute -right-10 -bottom-16 w-56 h-56 rounded-full bg-lime/25 blur-2xl" />
          <span className="relative w-12 h-12 rounded-2xl bg-white/15 flex items-center justify-center">
            <Camera size={22} />
          </span>
          <span className="relative flex items-end justify-between gap-4">
            <span>
              <span className="block font-display text-2xl font-bold">{t.dashboard.scanLeaf}</span>
              <span className="block text-sm text-white/75 mt-1">{t.dashboard.scanLeafSub}</span>
            </span>
            <span className="w-10 h-10 rounded-full bg-white text-brand flex items-center justify-center group-hover:translate-x-1 transition-transform">
              <ArrowRight size={18} />
            </span>
          </span>
        </button>

        <div className="grid grid-cols-2 md:grid-cols-1 gap-4">
          <button onClick={() => setView("diary")} className="text-left">
            <Card className="h-full p-5 hover:border-brand/40 transition-colors">
              <div className="flex items-center justify-between">
                <CalendarClock size={20} className="text-ink-2" />
                {dueCount > 0 && <Pill tone="warn" dot>{dueCount} due</Pill>}
              </div>
              <p className="mt-6 font-display text-2xl font-bold text-ink">{plantCount}</p>
              <p className="text-[13px] text-ink-2">{plantCount === 1 ? "plant tracked" : "plants tracked"}</p>
            </Card>
          </button>
          <button onClick={() => setView("agrichat")} className="text-left">
            <Card className="h-full p-5 hover:border-brand/40 transition-colors">
              <MessageSquare size={20} className="text-ink-2" />
              <p className="mt-6 font-semibold text-ink">Ask AgriChat</p>
              <p className="text-[13px] text-ink-2">Questions about symptoms & care</p>
            </Card>
          </button>
        </div>
      </div>

      <WeatherRiskCard />

      <section className="mb-10">
        <SectionTitle title={t.dashboard.selectCropToScan} />
        <div className="flex gap-2.5 overflow-x-auto no-scrollbar -mx-5 px-5 pb-1">
          {CROPS_DATA.filter((c) => c.supported).map((c) => (
            <button
              key={c.id}
              onClick={() => onPickCrop(c.id)}
              className="shrink-0 flex items-center gap-2.5 h-12 pl-2 pr-4 rounded-full bg-surface border border-line hover:border-brand/40 transition-colors"
            >
              <span className="w-8 h-8 rounded-full bg-subtle flex items-center justify-center text-lg">{c.icon}</span>
              <span className="text-sm font-semibold text-ink">{cropLabel(t, c.id, c.name).replace(/\s*\(.*\)/, "")}</span>
            </button>
          ))}
        </div>
      </section>

      <section>
        <SectionTitle
          title={t.dashboard.recentChecks}
          subtitle={scans.length > 0 ? `${scans.length} total · ${needsAttention} needing a look` : undefined}
          action={scans.length > 0 ? (
            <Button variant="ghost" size="sm" onClick={() => setView("history")}>
              {t.dashboard.seeAll} <ChevronRight size={15} />
            </Button>
          ) : undefined}
        />
        {scans.length === 0 ? (
          <EmptyState
            icon={Leaf}
            title={t.history.noHistory}
            body="Your leaf checks will appear here so you can track how each plant is doing."
            action={<Button onClick={() => setView("scan")}><Camera size={16} /> {t.dashboard.scanLeaf}</Button>}
          />
        ) : (
          <Card className="divide-y divide-line overflow-hidden">
            {scans.slice(0, 5).map((s) => <ScanRow key={s.id} scan={s} onClick={() => onSelectScan(s)} />)}
          </Card>
        )}
      </section>

      {devMode && (
        <section className="mt-10">
          <Disclosure
            icon={Cpu}
            title="Model training console"
            subtitle="Developer mode · hold the version number for 3 s to hide"
          >
            <Suspense fallback={<p className="p-4 text-sm text-ink-3">Loading…</p>}>
              <TrainingControlPanel />
            </Suspense>
          </Disclosure>
        </section>
      )}
    </div>
  );
}

/* ---------------------------------------------------------
   SCAN VIEW
--------------------------------------------------------- */
const MAX_UPLOAD_BYTES = 10 * 1024 * 1024;

function ScanView({
  selectedCropId, onSelectCrop, selectedImage, onImageSelected, onStartAnalysis, onOpenOffline,
}: {
  selectedCropId: CropId;
  onSelectCrop: (cropId: CropId) => void;
  selectedImage: string | null;
  onImageSelected: (img: string | null) => void;
  onStartAnalysis: () => void;
  onOpenOffline: () => void;
}) {
  const { t, locale } = useTranslation();
  const oc = getOfflineCopy(locale);
  const fileRef = useRef<HTMLInputElement | null>(null);
  const [fileError, setFileError] = useState<string | null>(null);
  const [dragging, setDragging] = useState(false);
  const { videoRef, isCameraActive, cameraError, startCamera, stopCamera, capturePhoto } = useCameraStream();
  const offlineReady = useOfflineReady(selectedCropId);
  const guidanceCopy = getPhotoGuidanceCopy(locale);
  const [guidance, setGuidance] = useState<PhotoGuidance | null>(null);

  // Check the chosen photo right away (cheap, on-device) so problems are shown before analysis starts.
  useEffect(() => {
    // Built-in sample leaves are known-good; don't warn about their (small) size.
    if (!selectedImage || selectedImage.startsWith("/samples/")) { setGuidance(null); return; }
    let cancelled = false;
    validateImageQuality(selectedImage)
      .then((status) => { if (!cancelled) setGuidance(describePhotoQuality(status, getPhotoGuidanceCopy(locale))); })
      .catch(() => { if (!cancelled) setGuidance(null); });
    return () => { cancelled = true; };
  }, [selectedImage, locale]);

  const readFile = (file: File | undefined) => {
    if (!file) return;
    if (!file.type.startsWith("image/")) return setFileError(t.scan.invalidFormat);
    if (file.size > MAX_UPLOAD_BYTES) return setFileError(t.scan.fileTooLarge);
    setFileError(null);
    prepareImageForAnalysis(file)
      .then(onImageSelected)
      .catch(() => setFileError(t.scan.invalidFormat));
  };

  const handleCapture = () => {
    const photo = capturePhoto();
    if (photo) {
      stopCamera();
      prepareImageForAnalysis(photo).then(onImageSelected).catch(() => onImageSelected(photo));
    }
  };

  const samples = [
    { name: "Tomato", note: "Late blight", crop: "tomato" as CropId, url: "/samples/tomato_sample.jpg" },
    { name: "Potato", note: "Early blight", crop: "potato" as CropId, url: "/samples/potato_sample.jpg" },
    { name: "Chilli", note: "Bacterial spot", crop: "chilli" as CropId, url: "/samples/chilli_sample.jpg" },
    { name: "Maize", note: "Northern leaf blight", crop: "maize" as CropId, url: "/samples/maize_sample.jpg" },
    { name: "Banana", note: "Black Sigatoka", crop: "banana" as CropId, url: "/samples/banana_sample.jpg" },
  ];

  const tips = [
    { icon: Leaf, text: "One leaf, filling the frame" },
    { icon: Sun, text: "Daylight, no harsh shadow" },
    { icon: Focus, text: "Hold steady, keep it sharp" },
  ];

  return (
    <div className="max-w-2xl mx-auto px-5 pt-8 sm:pt-12 animate-fade-up">
      <PageHeader title={t.scan.title} subtitle={t.scan.subtitle} />

      <a
        href="#/field"
        className="mb-8 -mt-2 flex items-center gap-3 rounded-2xl border border-line bg-surface p-3.5 pr-4 hover:border-brand/40"
      >
        <span className="w-10 h-10 shrink-0 rounded-xl bg-brand-soft text-brand flex items-center justify-center"><Layers size={18} /></span>
        <span className="min-w-0 flex-1">
          <span className="block text-sm font-semibold text-ink">{getFieldCheckCopy(locale).entryTitle}</span>
          <span className="block text-[12.5px] text-ink-2">{getFieldCheckCopy(locale).entryBody}</span>
        </span>
        <ChevronRight size={18} className="text-ink-3 shrink-0" />
      </a>

      {/* Step 1 */}
      <section className="mb-8">
        <div className="flex items-start justify-between gap-3">
          <StepLabel n={1} label={t.scan.step1} />
          {offlineReady ? (
            <Pill tone="brand" dot className="mt-0.5">{oc.ready}</Pill>
          ) : (
            offlineSupported() && (OFFLINE_CROPS as string[]).includes(selectedCropId) && (
              <button
                type="button"
                onClick={onOpenOffline}
                className="mt-0.5 inline-flex items-center gap-1.5 h-6 text-[12px] font-semibold text-brand hover:underline underline-offset-4"
              >
                <CloudDownload size={14} /> {oc.saveForOffline}
              </button>
            )
          )}
        </div>
        <div className="grid grid-cols-3 sm:grid-cols-5 gap-2">
          {CROPS_DATA.map((c) => {
            const selected = selectedCropId === c.id;
            return (
              <button
                key={c.id}
                type="button"
                disabled={!c.supported}
                onClick={() => onSelectCrop(c.id)}
                aria-pressed={selected}
                className={cn(
                  "relative flex flex-col items-center gap-1.5 py-3 px-1 rounded-2xl border text-center transition-all",
                  !c.supported && "border-dashed border-line-strong/70 opacity-45 cursor-not-allowed",
                  c.supported && !selected && "bg-surface border-line hover:border-brand/40",
                  selected && "bg-brand border-brand text-white shadow-soft"
                )}
              >
                <span className="text-2xl leading-none">{c.icon}</span>
                <span className={cn("text-[12px] font-semibold truncate max-w-full px-1", selected ? "text-white" : "text-ink")}>
                  {cropLabel(t, c.id, c.name).replace(/\s*\(.*\)/, "")}
                </span>
                {!c.supported && <span className="text-[9.5px] font-semibold text-ink-3 -mt-1">Soon</span>}
              </button>
            );
          })}
        </div>
      </section>

      {/* Step 2 */}
      <section className="mb-6">
        <StepLabel n={2} label={t.scan.step2} />

        {isCameraActive ? (
          <div className="relative rounded-3xl overflow-hidden bg-ink aspect-[4/3]">
            <video ref={videoRef} autoPlay playsInline muted className="w-full h-full object-cover" />
            <div className="absolute inset-6 border-2 border-white/50 rounded-3xl pointer-events-none" />
            <div className="absolute bottom-4 inset-x-0 flex items-center justify-center gap-5">
              <button
                type="button"
                onClick={stopCamera}
                className="w-11 h-11 rounded-full bg-black/50 text-white backdrop-blur flex items-center justify-center"
                aria-label="Close camera"
              >
                <X size={18} />
              </button>
              <button
                type="button"
                onClick={handleCapture}
                className="w-[68px] h-[68px] rounded-full bg-white/30 backdrop-blur flex items-center justify-center active:scale-95 transition-transform"
                aria-label="Take photo"
              >
                <span className="w-14 h-14 rounded-full bg-white" />
              </button>
              <span className="w-11 h-11" />
            </div>
          </div>
        ) : selectedImage ? (
          <div className="relative rounded-3xl overflow-hidden bg-subtle border border-line">
            <img src={selectedImage} alt="Selected leaf" className="w-full max-h-[380px] object-contain mx-auto" />
            <div className="absolute top-3 right-3 flex gap-2">
              <Button size="sm" variant="secondary" className="bg-white/90 backdrop-blur" onClick={() => fileRef.current?.click()}>
                <RotateCcw size={14} /> Change
              </Button>
              <button
                type="button"
                onClick={() => onImageSelected(null)}
                className="w-9 h-9 rounded-xl bg-white/90 backdrop-blur border border-line text-ink flex items-center justify-center hover:text-danger"
                aria-label="Remove photo"
              >
                <X size={16} />
              </button>
            </div>
          </div>
        ) : (
          <div
            role="button"
            tabIndex={0}
            onClick={() => fileRef.current?.click()}
            onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && fileRef.current?.click()}
            onDragOver={(e) => { e.preventDefault(); setDragging(true); }}
            onDragLeave={() => setDragging(false)}
            onDrop={(e) => { e.preventDefault(); setDragging(false); readFile(e.dataTransfer.files?.[0]); }}
            className={cn(
              "rounded-3xl border-2 border-dashed flex flex-col items-center justify-center text-center px-6 py-12 transition-colors",
              dragging ? "border-brand bg-brand-soft/60" : "border-line-strong bg-surface hover:border-brand/40"
            )}
          >
            <span className="w-14 h-14 rounded-2xl bg-brand-soft text-brand flex items-center justify-center mb-4">
              <ImagePlus size={24} />
            </span>
            <p className="font-semibold text-ink">{dragging ? t.scan.dropNotice : t.scan.noPhoto}</p>
            <p className="text-sm text-ink-2 mt-1 max-w-xs">{t.scan.photoAdvice}</p>
          </div>
        )}

        {!isCameraActive && (
          <div className="grid grid-cols-2 gap-2.5 mt-3">
            <Button variant="secondary" size="lg" onClick={startCamera}>
              <Camera size={18} /> {t.scan.openCamera}
            </Button>
            <Button variant="secondary" size="lg" onClick={() => fileRef.current?.click()}>
              <Upload size={18} /> {t.scan.uploadPhoto}
            </Button>
          </div>
        )}

        <input
          ref={fileRef}
          type="file"
          accept="image/*"
          className="hidden"
          onChange={(e) => { readFile(e.target.files?.[0]); e.target.value = ""; }}
        />

        {selectedImage && !isCameraActive && guidance && (
          <Notice tone={guidance.kind === "issue" ? "danger" : "warn"} icon={AlertTriangle} title={guidance.title} className="mt-3">
            <ul className="space-y-1">
              {guidance.messages.map((m) => <li key={m}>{m}</li>)}
            </ul>
            <Button size="sm" variant="secondary" className="mt-3" onClick={() => fileRef.current?.click()}>
              <RotateCcw size={14} /> {guidanceCopy.retake}
            </Button>
          </Notice>
        )}

        {(cameraError || fileError) && (
          <Notice tone="warn" icon={AlertTriangle} className="mt-3">{fileError || cameraError}</Notice>
        )}

        <ul className="mt-4 grid grid-cols-3 gap-2">
          {tips.map((tip) => (
            <li key={tip.text} className="flex flex-col sm:flex-row items-center sm:items-start gap-1.5 sm:gap-2 text-center sm:text-left text-[12px] leading-snug text-ink-2">
              <tip.icon size={15} className="text-brand shrink-0 sm:mt-px" />
              {tip.text}
            </li>
          ))}
        </ul>
      </section>

      {/* Demo samples */}
      <section className="mb-8">
        <Eyebrow className="mb-3">{t.scan.orSelectDemo}</Eyebrow>
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
          {samples.map((s) => {
            const selected = selectedImage === s.url;
            return (
              <button
                key={s.url}
                type="button"
                onClick={() => { onSelectCrop(s.crop); onImageSelected(s.url); setFileError(null); }}
                className={cn(
                  "flex items-center gap-2.5 p-2 rounded-2xl border text-left transition-colors",
                  selected ? "border-brand bg-brand-soft/60 ring-1 ring-brand" : "border-line bg-surface hover:border-brand/40"
                )}
              >
                <img src={s.url} alt={`${s.name} sample`} className="w-11 h-11 rounded-xl object-cover shrink-0" />
                <span className="min-w-0">
                  <span className="block text-[13px] font-semibold text-ink truncate">{cropLabel(t, s.crop, s.name).replace(/\s*\(.*\)/, "")}</span>
                  <span className="block text-[11px] text-ink-3 truncate">{s.note}</span>
                </span>
              </button>
            );
          })}
        </div>
      </section>

      <div className="sticky bottom-[calc(5rem+env(safe-area-inset-bottom))] lg:static z-10">
        <Button
          size="lg"
          className="w-full shadow-lift lg:shadow-none disabled:opacity-100 disabled:bg-subtle disabled:text-ink-3 disabled:shadow-none disabled:border disabled:border-line"
          disabled={!selectedImage}
          onClick={onStartAnalysis}
        >
          <ScanLine size={18} /> {t.scan.checkLeafBtn}
        </Button>
      </div>
    </div>
  );
}

/** Whether the selected crop can be scanned without internet (checked against the real caches). */
function useOfflineReady(cropId: CropId): boolean {
  const [ready, setReady] = useState(false);
  useEffect(() => {
    let alive = true;
    setReady(false);
    isCropReadyOffline(cropId).then((ok) => alive && setReady(ok));
    return () => {
      alive = false;
    };
  }, [cropId]);
  return ready;
}

function StepLabel({ n, label }: { n: number; label: string }) {
  const text = label.replace(/^(Step\s*\d+\s*:\s*)/i, "");
  return (
    <div className="flex items-center gap-2.5 mb-3">
      <span className="w-6 h-6 rounded-full bg-brand text-white text-[11px] font-bold flex items-center justify-center">{n}</span>
      <span className="text-sm font-semibold text-ink">{text}</span>
    </div>
  );
}

/* ---------------------------------------------------------
   ANALYSIS VIEW
--------------------------------------------------------- */
/** Placeholder stages shown until the pipeline reports real ones; kept crop-neutral so no other crop's model name flashes up. */
function initialStages(cropName: string): PipelineStageStatus[] {
  return [
    { id: "quality", name: "1. Photo quality and leaf check", modelName: "Quality check", description: "Checking light, focus and that the photo shows a leaf...", status: "idle", durationMs: 0 },
    { id: "detection", name: "2. Leaf detection", modelName: "YOLO11n leaf detector", description: "Finding the leaf in the photo...", status: "idle", durationMs: 0 },
    { id: "segmentation", name: "3. Leaf segmentation", modelName: "MobileSAM (optional)", description: "Separating the leaf from the background...", status: "idle", durationMs: 0 },
    { id: "onnx", name: `4. ${cropName} disease check`, modelName: `${cropName} classifier`, description: "Comparing the leaf with known diseases...", status: "idle", durationMs: 0 },
    { id: "lime", name: "5. Explainability (Grad-CAM / LIME)", modelName: "Heatmap", description: "Showing which parts of the leaf the AI looked at...", status: "idle", durationMs: 0 },
  ];
}

function AnalysisView({
  selectedImage, cropId, onDone, onCancel,
}: {
  selectedImage: string;
  cropId: CropId;
  onDone: (result: FullAnalysisResult) => void;
  onCancel: () => void;
}) {
  const crop = getCropById(cropId);
  const [stages, setStages] = useState<PipelineStageStatus[]>(() => initialStages(crop.name));
  const [analysisError, setAnalysisError] = useState<string | null>(null);
  const [retryCount, setRetryCount] = useState(0);

  // Keep the latest callback without re-running the pipeline when the parent re-renders.
  const onDoneRef = useRef(onDone);
  useEffect(() => { onDoneRef.current = onDone; }, [onDone]);

  useEffect(() => {
    let isSubscribed = true;
    let doneTimer: ReturnType<typeof setTimeout> | undefined;
    setStages(initialStages(getCropById(cropId).name));

    analyzeLeafPipeline(selectedImage, cropId, (updatedStage) => {
      if (!isSubscribed) return;
      setStages((prev) => {
        const index = prev.findIndex((s) => s.id === updatedStage.id);
        if (index === -1) return [...prev, updatedStage];
        const next = [...prev];
        next[index] = { ...updatedStage };
        return next;
      });
    })
      .then((result) => {
        if (isSubscribed) doneTimer = setTimeout(() => onDoneRef.current(result), 400);
      })
      .catch((err) => {
        if (!isSubscribed) return;
        setAnalysisError(err instanceof Error ? err.message : "Analysis failed. Please select a clearer leaf photo.");
      });

    return () => {
      isSubscribed = false;
      if (doneTimer) clearTimeout(doneTimer);
    };
  }, [selectedImage, cropId, retryCount]);

  if (analysisError) {
    // A new version was deployed while this tab was open; retrying can't work, only a reload can.
    const appUpdated = analysisError.includes(APP_UPDATED_MESSAGE);
    return (
      <div className="max-w-md mx-auto px-5 pt-16 text-center animate-fade-up">
        <div className="w-14 h-14 rounded-2xl bg-warn-soft text-warn flex items-center justify-center mx-auto mb-5">
          <AlertTriangle size={26} />
        </div>
        <h2 className="text-2xl font-bold text-ink">{appUpdated ? 'LeafSight was just updated' : "We couldn't check this photo"}</h2>
        <p className="mt-3 text-[15px] text-ink-2 leading-relaxed">{appUpdated ? 'Reload the page to get the latest version, then choose your photo again. Your saved scans and diary are not affected.' : analysisError}</p>
        <div className="mt-8 flex flex-col sm:flex-row gap-2.5 justify-center">
          {appUpdated ? (
            <Button onClick={() => window.location.reload()}>
              <RotateCcw size={16} /> Reload
            </Button>
          ) : (
          <Button
            onClick={() => {
              clearModelSessionCache();
              setAnalysisError(null);
              setRetryCount((c) => c + 1);
            }}
          >
            <RotateCcw size={16} /> Try again
          </Button>
          )}
          <Button variant="secondary" onClick={onCancel}>Use another photo</Button>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-4xl mx-auto px-5 pt-6 sm:pt-10">
      <button onClick={onCancel} className="mb-6 inline-flex items-center gap-1.5 text-sm font-medium text-ink-2 hover:text-ink">
        <ArrowLeft size={16} /> Cancel
      </button>
      <PipelineVisualizer crop={crop} imageUrl={selectedImage} stages={stages} />
    </div>
  );
}

/* ---------------------------------------------------------
   RESULTS VIEW
--------------------------------------------------------- */
function ResultsView({
  result, setView, onAskAgriChat, onCreateCarePlan,
}: {
  result: FullAnalysisResult | null;
  setView: SetView;
  onAskAgriChat?: (result: FullAnalysisResult) => void;
  onCreateCarePlan?: (result: FullAnalysisResult) => void;
}) {
  const { t } = useTranslation();

  if (!result) {
    return (
      <div className="max-w-xl mx-auto px-5 pt-16">
        <EmptyState
          icon={ScanLine}
          title="No result to show"
          body="Check a leaf to see the AI assessment and what to do next."
          action={<Button onClick={() => setView("scan")}><Camera size={16} /> {t.nav.scan}</Button>}
        />
      </div>
    );
  }

  return (
    <div className="max-w-5xl mx-auto px-5 pt-6 sm:pt-10">
      <DiseaseResultCard
        result={result}
        onScanAnother={() => setView("scan")}
        onGoToDashboard={() => setView("dashboard")}
        onAskAgriChat={onAskAgriChat}
        onCreateCarePlan={onCreateCarePlan}
      />
    </div>
  );
}

/* ---------------------------------------------------------
   HISTORY VIEW
--------------------------------------------------------- */
function HistoryView({
  scans, onSelectScan, onClear, setView,
}: {
  scans: ScanItem[];
  onSelectScan: (scan: ScanItem) => void;
  onClear: () => void;
  setView: SetView;
}) {
  const { t } = useTranslation();
  const [filter, setFilter] = useState<"all" | "attention" | "healthy">("all");

  const filtered = scans.filter((s) => {
    const kind = statusFromScan(s).kind;
    if (filter === "healthy") return kind === "healthy";
    if (filter === "attention") return kind !== "healthy";
    return true;
  });

  // Group by calendar day
  const groups = filtered.reduce<Record<string, ScanItem[]>>((acc, s) => {
    const key = new Date(s.timestamp).toLocaleDateString(undefined, { weekday: "long", month: "long", day: "numeric" });
    (acc[key] ||= []).push(s);
    return acc;
  }, {});

  return (
    <div className="max-w-3xl mx-auto px-5 pt-8 sm:pt-12 animate-fade-up">
      <PageHeader
        title={t.history.title}
        subtitle={t.history.subtitle}
        actions={scans.length > 0 ? (
          <Button
            variant="ghost"
            size="sm"
            onClick={() => window.confirm("Delete all saved scans from this device? This cannot be undone.") && onClear()}
          >
            <Trash2 size={14} /> Clear
          </Button>
        ) : undefined}
      />

      {scans.length === 0 ? (
        <EmptyState
          icon={HistoryIcon}
          title={t.history.noHistory}
          body="Every leaf you check is saved on this device."
          action={<Button onClick={() => setView("scan")}><Camera size={16} /> {t.nav.scan}</Button>}
        />
      ) : (
        <>
          <div className="inline-flex p-1 rounded-full bg-surface border border-line mb-6">
            {([["all", "All"], ["attention", "Needs a look"], ["healthy", "Healthy"]] as const).map(([id, label]) => (
              <button
                key={id}
                onClick={() => setFilter(id)}
                className={cn(
                  "h-8 px-4 rounded-full text-[13px] font-medium transition-colors",
                  filter === id ? "bg-brand text-white" : "text-ink-2 hover:text-ink"
                )}
              >
                {label}
              </button>
            ))}
          </div>
          {filtered.length === 0 ? (
            <p className="text-sm text-ink-3 py-8 text-center">Nothing here yet.</p>
          ) : (
            <div className="space-y-6">
              {Object.entries(groups).map(([day, items]) => (
                <section key={day}>
                  <Eyebrow className="mb-2 px-1">{day}</Eyebrow>
                  <Card className="divide-y divide-line overflow-hidden">
                    {items.map((s) => <ScanRow key={s.id} scan={s} onClick={() => onSelectScan(s)} />)}
                  </Card>
                </section>
              ))}
            </div>
          )}
        </>
      )}
    </div>
  );
}

/* ---------------------------------------------------------
   ROOT APPLICATION
--------------------------------------------------------- */
function legacyResultFromScan(scan: ScanItem): FullAnalysisResult {
  const known = Object.values(DISEASES_KNOWLEDGE_BASE).find(
    (d) => d.cropId === scan.cropId && d.name.toLowerCase() === scan.diseaseName.toLowerCase()
  );
  return {
    scanId: scan.id,
    timestamp: scan.timestamp,
    crop: getCropById(scan.cropId),
    predictedClassIndex: -1,
    predictedClassName: scan.diseaseName,
    disease: known ?? {
      id: /healthy/i.test(scan.diseaseName) ? `${scan.cropId}-healthy` : `${scan.cropId}-saved-scan`,
      cropId: scan.cropId,
      name: scan.diseaseName,
      scientificName: scan.scientificName,
      description: scan.summary,
      commonSymptoms: [],
      generalManagement: [],
      preventativeMeasures: [],
    },
    imageUrl: scan.imageUrl,
    pipelineStages: [],
    confidence: scan.confidence,
    confidenceLevel: scan.confidenceLevel || "Moderate",
    confidenceLabel: "Saved scan",
    classProbabilities: [],
    rawLogits: [],
    imageQuality: { isSuitable: true },
    isMockPrediction: false,
  };
}

function LeafSightAppContent() {
  const [view, setView] = useHashView();
  const [selectedCropId, setSelectedCropId] = useState<CropId>("tomato");
  const [selectedImage, setSelectedImage] = useState<string | null>(null);
  const [activeResult, setActiveResult] = useState<FullAnalysisResult | null>(null);

  const { scans, addScanFromResult, clearHistory } = useScanHistory();
  const diary = usePlantDiary();
  const [selectedPlantId, setSelectedPlantId] = useState<string | null>(null);
  const [chatInitialPrompt, setChatInitialPrompt] = useState<string | null>(null);

  // A refreshed /#/analysis has no image to analyse — send the user back to the scan step.
  useEffect(() => {
    if (view === "analysis" && !selectedImage) setView("scan");
  }, [view, selectedImage, setView]);

  const pickCrop = (id: CropId) => {
    setSelectedCropId(id);
    setView("scan");
  };

  const handleAnalysisDone = useCallback((result: FullAnalysisResult) => {
    setActiveResult(result);
    addScanFromResult(result);
    window.location.replace(`#/results`);
  }, [addScanFromResult]);

  const handleSelectScan = (scan: ScanItem) => {
    setActiveResult(scan.fullResult ?? legacyResultFromScan(scan));
    setView("results");
  };

  const latestResult = activeResult ?? scans[0]?.fullResult ?? null;
  const dueCount = diary.carePlans.filter((cp) => getReminderStatus(cp.nextCheckAt).isDue).length;
  const showChrome = view !== "analysis";
  // The story homepage has its own header and footer.
  const showSiteBars = showChrome && view !== "home";

  return (
    <div className="min-h-screen flex flex-col bg-canvas">
      {showSiteBars && <TopNav view={view} setView={setView} />}

      <main className={cn("flex-1", view === "home" ? "" : showChrome ? "pb-safe-nav lg:pb-16" : "pb-16")}>
        {view === "home" && (
          <HomeExperience
            setView={setView}
            onPickCrop={pickCrop}
            onTryPhoto={(url, crop) => {
              setSelectedCropId(crop);
              setSelectedImage(url);
              setView("scan");
            }}
          />
        )}
        {view === "dashboard" && (
          <DashboardView
            setView={setView}
            scans={scans}
            onSelectScan={handleSelectScan}
            onPickCrop={pickCrop}
            plantCount={diary.profiles.length}
            dueCount={dueCount}
          />
        )}
        {view === "scan" && (
          <ScanView
            selectedCropId={selectedCropId}
            onSelectCrop={setSelectedCropId}
            selectedImage={selectedImage}
            onImageSelected={setSelectedImage}
            onOpenOffline={() => setView("offline")}
            onStartAnalysis={() => {
              if (!selectedImage) return;
              setActiveResult(null);
              setView("analysis");
            }}
          />
        )}
        {view === "analysis" && selectedImage && (
          <AnalysisView
            selectedImage={selectedImage}
            cropId={selectedCropId}
            onDone={handleAnalysisDone}
            onCancel={() => window.location.replace("#/scan")}
          />
        )}
        {view === "results" && (
          <ResultsView
            result={latestResult}
            setView={setView}
            onAskAgriChat={(res) => {
              setChatInitialPrompt(`What should I check and do about ${res.disease.name}?`);
              setView("agrichat");
            }}
            onCreateCarePlan={(res) => {
              const { profile } = diary.createFromScan(res, selectedPlantId || undefined);
              setSelectedPlantId(profile.id);
              setView("diary");
            }}
          />
        )}
        {view === "agrichat" && (
          <AgriChatPanel
            latestScan={latestResult}
            initialPrompt={chatInitialPrompt}
            onClearInitialPrompt={() => setChatInitialPrompt(null)}
          />
        )}
        {view === "diary" && (
          <PlantDiaryPanel
            profiles={diary.profiles}
            carePlans={diary.carePlans}
            entries={diary.entries}
            latestScan={latestResult}
            selectedPlantId={selectedPlantId}
            storageError={diary.storageError}
            onSelectPlant={setSelectedPlantId}
            onCreateProfile={diary.createProfile}
            onCreateFromScan={(res, plantId) => {
              const { profile } = diary.createFromScan(res, plantId);
              setSelectedPlantId(profile.id);
            }}
            onToggleTask={diary.toggleCareTask}
            onUpdateReminder={diary.updateReminderInterval}
            onAddDiaryEntry={diary.addDiaryEntry}
            onDeletePlant={(plantId) => {
              diary.deletePlant(plantId);
              if (selectedPlantId === plantId) setSelectedPlantId(null);
            }}
            onDeleteEntry={diary.deleteEntry}
          />
        )}
        {view === "field" && (
          <FieldCheckView
            initialCrop={selectedCropId}
            onAskAgriChat={(res) => {
              setChatInitialPrompt(`What should I check and do about ${res.disease.name}?`);
              setView("agrichat");
            }}
          />
        )}
        {view === "offline" && <OfflinePanel />}
        {view === "demo" && (
          <DemoPhotosView
            onPick={(photo) => {
              setSelectedCropId(photo.crop);
              setSelectedImage(photo.url);
              setView("scan");
            }}
          />
        )}
        {view === "history" && (
          <HistoryView scans={scans} onSelectScan={handleSelectScan} onClear={clearHistory} setView={setView} />
        )}
      </main>

      {showSiteBars && <Footer />}
      {showChrome && <BottomNav view={view} setView={setView} />}
      {showChrome && <UpdateNotice />}
    </div>
  );
}

export default function LeafSightAI() {
  return (
    <I18nProvider>
      <LeafSightAppContent />
    </I18nProvider>
  );
}
