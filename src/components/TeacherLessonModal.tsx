import React, { useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Bookmark,
  Check,
  Copy,
  GraduationCap,
  MapPin,
  Play,
  Plus,
  RotateCcw,
  SlidersHorizontal,
  Trash2,
  X,
} from 'lucide-react';
import {
  buildTeacherLessonRoute,
  createLessonFromPreset,
  deleteTeacherLessonFromStorage,
  getDefaultNodeConfig,
  loadSavedTeacherLessons,
  makeTeacherModule,
  resolveNodeConfig,
  saveTeacherLessonToStorage,
  TEACHER_CAMERA_LABELS,
  TEACHER_CURVE_SHARPNESS_LABELS,
  TEACHER_LESSON_PRESETS,
  TEACHER_MODULE_CATALOG,
  TEACHER_MODULE_MAP,
  TEACHER_PED_SPEED_LABELS,
  TEACHER_ROUNDABOUT_SIZE_LABELS,
  TEACHER_TRAFFIC_LABELS,
  type ResolvedTeacherNodeConfig,
  type TeacherCameraMode,
  type TeacherCurveSharpness,
  type TeacherLessonConfig,
  type TeacherModuleKind,
  type TeacherNodeConfig,
  type TeacherPedestrianSpeed,
  type TeacherRoundaboutSize,
  type TeacherTrafficLevel,
} from '../game/teacherBuilder';
import type { CountryCodeConfig } from '../game/types';

interface TeacherLessonModalProps {
  country: CountryCodeConfig;
  initialLesson: TeacherLessonConfig;
  onStartLesson: (lesson: TeacherLessonConfig) => void;
  onClose: () => void;
}

const CATEGORIES = ['Interseções', 'Curvas e Traçado', 'Prioridade e Peões', 'Manobras e Zonas'] as const;
const TRAFFIC_LEVELS: TeacherTrafficLevel[] = ['none', 'low', 'medium', 'high'];
const CAMERA_MODES: TeacherCameraMode[] = ['chase', 'aerial', 'orbit', 'cockpit'];
const SPEED_OPTIONS = [20, 30, 40, 50, 60, 80] as const;
const ROUNDABOUT_SIZES: TeacherRoundaboutSize[] = ['compact', 'standard', 'large'];
const PED_SPEEDS: TeacherPedestrianSpeed[] = ['slow', 'normal', 'fast'];
const CURVE_SHARPNESSES: TeacherCurveSharpness[] = ['gentle', 'moderate', 'sharp'];

function describeNodeTrafficEffect(kind: TeacherModuleKind, level: TeacherTrafficLevel): string {
  if (kind === 'roundabout') {
    const count = level === 'none' ? 0 : level === 'low' ? 1 : level === 'medium' ? 2 : 3;
    return count === 0
      ? 'Rotunda livre (0 veículos circulantes) para treino inicial de trajetória.'
      : `${count} veículo${count > 1 ? 's' : ''} a circular continuamente dentro da rotunda.`;
  }
  if (kind === 'crossroad_stop') {
    return level === 'none'
      ? 'Cruzamento sem trânsito transversal — foco total na paragem obrigatória.'
      : 'Trânsito transversal ativo a cruzar a interseção durante a aproximação.';
  }
  if (kind === 't_right' || kind === 'crossroad_yield') {
    return level === 'none'
      ? 'Via lateral vazia — ideal para demonstração prévia de posicionamento.'
      : 'Veículo a aproximar-se pela direita para exercitar cedência de passagem.';
  }
  if (kind === 't_left') {
    return level === 'none'
      ? 'Entroncamento sem veículo em espera na via lateral esquerda.'
      : 'Veículo posicionado à esquerda a aguardar entrada na via principal.';
  }
  if (kind === 'crosswalk' || kind === 'school_zone') {
    return level === 'none'
      ? 'Sem travessia de peões automática neste ponto (apenas sinalização).'
      : 'Peão 3D inicia travessia na aproximação para treino de cedência.';
  }
  if (kind === 'curve_right' || kind === 'curve_left' || kind === 'curve_s') {
    return level === 'none'
      ? 'Curva livre sem veículos em sentido contrário — foco total em trajetória e velocidade.'
      : `Tráfego ${TEACHER_TRAFFIC_LABELS[level].toLowerCase()} a acompanhar a curva nos dois sentidos.`;
  }
  return level === 'none'
    ? 'Via sem tráfego AI neste segmento.'
    : `Fluxo rodoviário ${TEACHER_TRAFFIC_LABELS[level].toLowerCase()} na faixa principal e sentido contrário.`;
}

export const TeacherLessonModal: React.FC<TeacherLessonModalProps> = ({
  country,
  initialLesson,
  onStartLesson,
  onClose,
}) => {
  const [lesson, setLesson] = useState<TeacherLessonConfig>(() => ({
    ...initialLesson,
    modules: initialLesson.modules.map((m) => ({
      ...m,
      ...(m.config ? { config: { ...m.config } } : {}),
    })),
  }));
  const [savedLessons, setSavedLessons] = useState<TeacherLessonConfig[]>(() =>
    loadSavedTeacherLessons(),
  );
  const [saveNotice, setSaveNotice] = useState(false);

  // Node Configuration Panel state: null = configuring a new node to insert; string = editing existing module UID
  const [selectedUid, setSelectedUid] = useState<string | null>(null);
  const [draftKind, setDraftKind] = useState<TeacherModuleKind>('roundabout');
  const [draftConfig, setDraftConfig] = useState<ResolvedTeacherNodeConfig>(() =>
    getDefaultNodeConfig('roundabout', country),
  );
  // Insert position: -1 = append at end, 0..N = insert at exact index
  const [insertPosition, setInsertPosition] = useState<number>(-1);

  const previewMeta = useMemo(
    () => buildTeacherLessonRoute(lesson, country),
    [lesson, country],
  );

  const selectedIndex = useMemo(
    () => (selectedUid ? lesson.modules.findIndex((m) => m.uid === selectedUid) : -1),
    [lesson.modules, selectedUid],
  );
  const isEditingExisting = selectedIndex >= 0;

  const activeKind: TeacherModuleKind = isEditingExisting
    ? lesson.modules[selectedIndex].kind
    : draftKind;

  const activeConfig: ResolvedTeacherNodeConfig = useMemo(() => {
    if (isEditingExisting) {
      const mod = lesson.modules[selectedIndex];
      return resolveNodeConfig(mod.kind, mod.config, country);
    }
    return draftConfig;
  }, [isEditingExisting, lesson.modules, selectedIndex, country, draftConfig]);

  const activeCatalogMeta = TEACHER_MODULE_MAP[activeKind];

  // Compute approximate meter coordinate where the new/edited node will sit on the road
  const activeDistanceM = useMemo(() => {
    if (isEditingExisting) {
      return previewMeta.stations[selectedIndex]?.distanceM ?? 140;
    }
    const targetIdx =
      insertPosition < 0 || insertPosition > lesson.modules.length
        ? lesson.modules.length
        : insertPosition;
    let cursorZ = -85;
    for (let i = 0; i < targetIdx; i++) {
      const mod = lesson.modules[i];
      const cfg = resolveNodeConfig(mod.kind, mod.config, country);
      cursorZ -= cfg.spacingM;
    }
    return Math.round(Math.abs(cursorZ - Math.round(draftConfig.spacingM * 0.54)));
  }, [
    isEditingExisting,
    previewMeta.stations,
    selectedIndex,
    insertPosition,
    lesson.modules,
    country,
    draftConfig.spacingM,
  ]);

  const handleSelectKind = (kind: TeacherModuleKind) => {
    if (isEditingExisting) {
      const defaults = getDefaultNodeConfig(kind, country);
      setLesson((prev) => ({
        ...prev,
        modules: prev.modules.map((m, idx) =>
          idx === selectedIndex
            ? {
                ...m,
                kind,
                config: {
                  ...defaults,
                  trafficLevel: activeConfig.trafficLevel,
                  customTitle: activeConfig.customTitle,
                  customGoal: activeConfig.customGoal,
                },
              }
            : m,
        ),
      }));
    } else {
      setDraftKind(kind);
      setDraftConfig(getDefaultNodeConfig(kind, country));
    }
  };

  const updateActiveConfig = (patch: Partial<ResolvedTeacherNodeConfig>) => {
    if (isEditingExisting) {
      const next: ResolvedTeacherNodeConfig = { ...activeConfig, ...patch };
      setLesson((prev) => ({
        ...prev,
        modules: prev.modules.map((m, idx) =>
          idx === selectedIndex ? { ...m, config: next } : m,
        ),
      }));
    } else {
      setDraftConfig((prev) => ({ ...prev, ...patch }));
    }
  };

  const handleResetNodeDefaults = () => {
    const defaults = getDefaultNodeConfig(activeKind, country);
    if (isEditingExisting) {
      setLesson((prev) => ({
        ...prev,
        modules: prev.modules.map((m, idx) =>
          idx === selectedIndex ? { ...m, config: defaults } : m,
        ),
      }));
    } else {
      setDraftConfig(defaults);
    }
  };

  const handleInsertConfiguredNode = () => {
    if (lesson.modules.length >= 12) return;
    const nodeCfg: TeacherNodeConfig = { ...draftConfig };
    const newMod = makeTeacherModule(draftKind, nodeCfg);
    setLesson((prev) => {
      const copy = [...prev.modules];
      if (insertPosition < 0 || insertPosition >= copy.length) {
        copy.push(newMod);
      } else {
        copy.splice(insertPosition, 0, newMod);
      }
      return { ...prev, modules: copy };
    });
    // Reset custom title/goal after inserting so consecutive inserts don't duplicate labels
    setDraftConfig((prev) => ({ ...prev, customTitle: '', customGoal: '' }));
  };

  const handleRemoveModule = (uid: string) => {
    setLesson((prev) => ({
      ...prev,
      modules: prev.modules.filter((m) => m.uid !== uid),
    }));
    if (selectedUid === uid) {
      setSelectedUid(null);
    }
  };

  const handleDuplicateModule = (idx: number) => {
    if (lesson.modules.length >= 12) return;
    setLesson((prev) => {
      const target = prev.modules[idx];
      if (!target) return prev;
      const copy = [...prev.modules];
      copy.splice(idx + 1, 0, makeTeacherModule(target.kind, target.config));
      return { ...prev, modules: copy };
    });
  };

  const handleMoveModule = (idx: number, delta: -1 | 1) => {
    setLesson((prev) => {
      const targetIdx = idx + delta;
      if (targetIdx < 0 || targetIdx >= prev.modules.length) return prev;
      const copy = [...prev.modules];
      const [item] = copy.splice(idx, 1);
      copy.splice(targetIdx, 0, item);
      return { ...prev, modules: copy };
    });
  };

  const handleSaveLesson = () => {
    const cleanTitle = lesson.title.trim() || 'Aula Prática Personalizada';
    const toSave: TeacherLessonConfig = {
      ...lesson,
      id: lesson.id || `lesson-${Date.now().toString(36)}`,
      title: cleanTitle,
    };
    setLesson(toSave);
    setSavedLessons(saveTeacherLessonToStorage(toSave));
    setSaveNotice(true);
    window.setTimeout(() => setSaveNotice(false), 2200);
  };

  const handleDeleteSaved = (id: string) => {
    setSavedLessons(deleteTeacherLessonFromStorage(id));
  };

  const canStart = lesson.modules.length > 0;
  const routeTrafficLabel =
    TEACHER_TRAFFIC_LABELS[previewMeta.route.trafficDensity ?? 'medium'];

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4"
      style={{ backgroundColor: 'rgba(7, 10, 16, 0.90)' }}
      role="dialog"
      aria-modal="true"
      aria-label="Estúdio do Professor — Construtor de Aula Prática 3D"
    >
      <div className="w-full max-w-6xl max-h-[92vh] flex flex-col bg-[#111622] border border-white/12 rounded-xl shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="px-5 sm:px-6 py-4 border-b border-white/10 flex items-center justify-between gap-4 bg-[#0d121d]">
          <div className="min-w-0">
            <div className="flex items-center gap-2 text-xs text-sky-400 font-medium">
              <GraduationCap className="w-4 h-4 shrink-0" />
              <span>Ferramentas do Professor · {country.name}</span>
            </div>
            <h2 className="font-display text-lg sm:text-2xl font-bold text-white mt-0.5">
              Construtor de Aula Prática 3D
            </h2>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar estúdio do professor"
            className="p-2 rounded-lg bg-white/6 hover:bg-white/14 text-slate-300 hover:text-white transition-colors cursor-pointer shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Presets Bar */}
        <div className="px-5 sm:px-6 py-2.5 border-b border-white/10 bg-[#0d111a] flex flex-wrap items-center gap-2">
          <span className="text-xs font-medium text-slate-400 mr-1">Modelos rápidos:</span>
          {TEACHER_LESSON_PRESETS.map((preset) => (
            <button
              key={preset.id}
              type="button"
              onClick={() => {
                setLesson(createLessonFromPreset(preset));
                setSelectedUid(null);
              }}
              title={preset.subtitle}
              className="px-2.5 py-1.5 rounded-lg bg-white/6 hover:bg-sky-500/18 border border-white/10 hover:border-sky-400/40 text-xs font-medium text-slate-200 hover:text-white transition-colors cursor-pointer whitespace-nowrap"
            >
              {preset.title}
            </button>
          ))}
        </div>

        {/* Two-Column Main Workspace */}
        <div className="flex-1 overflow-y-auto grid grid-cols-1 lg:grid-cols-12 divide-y lg:divide-y-0 lg:divide-x divide-white/10">
          {/* Left: Node Configuration Panel (Tipo de Nó · Ponto de Manobra · Tráfego) */}
          <div className="lg:col-span-7 p-5 space-y-5 overflow-y-auto">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <div className="flex items-center gap-2 text-xs font-semibold text-sky-400">
                  <SlidersHorizontal className="w-3.5 h-3.5 shrink-0" />
                  <span>
                    {isEditingExisting
                      ? `A editar Estação #${selectedIndex + 1} no Trajeto`
                      : 'Painel de Configuração de Nó'}
                  </span>
                </div>
                <p className="text-xs text-slate-400 mt-0.5">
                  {isEditingExisting
                    ? 'As alterações de manobra e tráfego aplicam-se automaticamente a esta estação.'
                    : 'Escolha o tipo de nó, ajuste o ponto de manobra e o tráfego local, e insira no trajeto.'}
                </p>
              </div>

              {isEditingExisting ? (
                <button
                  type="button"
                  onClick={() => setSelectedUid(null)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-sky-500/15 hover:bg-sky-500/25 border border-sky-400/40 text-xs font-semibold text-sky-200 transition-colors cursor-pointer whitespace-nowrap"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Novo Nó
                </button>
              ) : (
                <span className="font-mono-num text-xs text-slate-300">
                  Marca estimada: <strong className="text-sky-300">{activeDistanceM} m</strong>
                </span>
              )}
            </div>

            {/* Step 1: Node Type Selector */}
            <div className="p-4 rounded-xl bg-[#0d1320] border border-white/10 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-white">1. Tipo de Nó</span>
                <span className={`text-xs font-semibold ${activeCatalogMeta.accentClass}`}>
                  {activeCatalogMeta.name}
                </span>
              </div>

              <div className="space-y-2.5">
                {CATEGORIES.map((category) => {
                  const items = TEACHER_MODULE_CATALOG.filter((m) => m.category === category);
                  return (
                    <div key={category} className="space-y-1.5">
                      <div className="text-[11px] font-medium text-slate-400">{category}</div>
                      <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5">
                        {items.map((item) => {
                          const isSelected = activeKind === item.kind;
                          return (
                            <button
                              key={item.kind}
                              type="button"
                              onClick={() => handleSelectKind(item.kind)}
                              className={`px-2.5 py-2 rounded-lg text-left border transition-colors cursor-pointer ${
                                isSelected
                                  ? 'bg-sky-500/18 border-sky-400 text-white'
                                  : 'bg-[#090d16] border-white/10 text-slate-300 hover:border-white/25 hover:text-white'
                              }`}
                            >
                              <div className="text-xs font-semibold truncate">{item.shortName}</div>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}
              </div>

              <p className="text-xs text-slate-400 pt-1 border-t border-white/8 leading-relaxed">
                {activeCatalogMeta.description}
              </p>
            </div>

            {/* Step 2: Maneuver Point & Route Positioning */}
            <div className="p-4 rounded-xl bg-[#0d1320] border border-white/10 space-y-4">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-white">
                  2. Ponto de Manobra e Parâmetros da Via
                </span>
                <span className="font-mono-num text-xs text-slate-300">
                  Foco aos <strong className="text-white">{activeDistanceM} m</strong>
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {/* Insert Position (only in insert mode) */}
                {!isEditingExisting && (
                  <div className="sm:col-span-2">
                    <label
                      htmlFor="node-insert-position"
                      className="block text-[11px] font-medium text-slate-400 mb-1"
                    >
                      Posição no Trajeto
                    </label>
                    <select
                      id="node-insert-position"
                      value={insertPosition}
                      onChange={(e) => setInsertPosition(Number(e.target.value))}
                      className="w-full px-3 py-2 rounded-lg bg-[#090d16] border border-white/12 text-xs text-white focus:outline-none focus:border-sky-400"
                    >
                      <option value={-1}>
                        No final do trajeto (Estação #{lesson.modules.length + 1})
                      </option>
                      <option value={0}>No início do trajeto (como Estação #1)</option>
                      {previewMeta.stations.map((st, idx) => (
                        <option key={st.uid} value={idx + 1}>
                          Após Estação #{idx + 1} — {st.title} ({st.distanceM} m)
                        </option>
                      ))}
                    </select>
                  </div>
                )}

                {/* Approach spacing slider */}
                <div>
                  <div className="flex items-center justify-between text-[11px] mb-1">
                    <label htmlFor="node-spacing" className="font-medium text-slate-400">
                      Extensão / Espaçamento do Ponto
                    </label>
                    <span className="font-mono-num font-semibold text-sky-300">
                      {activeConfig.spacingM} m
                    </span>
                  </div>
                  <input
                    id="node-spacing"
                    type="range"
                    min={140}
                    max={280}
                    step={10}
                    value={activeConfig.spacingM}
                    onChange={(e) => updateActiveConfig({ spacingM: Number(e.target.value) })}
                    className="w-full accent-sky-400 cursor-pointer"
                  />
                </div>

                {/* Recommended Teaching Camera */}
                <div>
                  <div className="text-[11px] font-medium text-slate-400 mb-1">
                    Câmara de Demonstração
                  </div>
                  <div className="grid grid-cols-4 p-0.5 rounded-lg bg-[#090d16] border border-white/10">
                    {CAMERA_MODES.map((cam) => (
                      <button
                        key={cam}
                        type="button"
                        onClick={() => updateActiveConfig({ recommendedCamera: cam })}
                        className={`py-1.5 rounded-md text-[11px] font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                          activeConfig.recommendedCamera === cam
                            ? 'bg-sky-500 text-slate-950'
                            : 'text-slate-300 hover:text-white'
                        }`}
                      >
                        {TEACHER_CAMERA_LABELS[cam]}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Speed Limit */}
                <div className="sm:col-span-2">
                  <div className="text-[11px] font-medium text-slate-400 mb-1">
                    Limite de Velocidade na Zona do Nó (km/h)
                  </div>
                  <div className="grid grid-cols-6 gap-1 p-0.5 rounded-lg bg-[#090d16] border border-white/10">
                    {SPEED_OPTIONS.map((spd) => (
                      <button
                        key={spd}
                        type="button"
                        onClick={() => updateActiveConfig({ speedLimitKmh: spd })}
                        className={`py-1.5 rounded-md font-mono-num text-xs font-semibold transition-colors cursor-pointer ${
                          activeConfig.speedLimitKmh === spd
                            ? 'bg-sky-500 text-slate-950'
                            : 'text-slate-300 hover:text-white'
                        }`}
                      >
                        {spd}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Node-specific maneuver parameters */}
                {activeKind === 'roundabout' && (
                  <div className="sm:col-span-2">
                    <div className="text-[11px] font-medium text-slate-400 mb-1">
                      Geometria da Rotunda
                    </div>
                    <div className="grid grid-cols-3 gap-1 p-0.5 rounded-lg bg-[#090d16] border border-white/10">
                      {ROUNDABOUT_SIZES.map((sz) => (
                        <button
                          key={sz}
                          type="button"
                          onClick={() => updateActiveConfig({ roundaboutSize: sz })}
                          className={`py-1.5 rounded-md text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                            activeConfig.roundaboutSize === sz
                              ? 'bg-sky-500 text-slate-950'
                              : 'text-slate-300 hover:text-white'
                          }`}
                        >
                          {TEACHER_ROUNDABOUT_SIZE_LABELS[sz]}
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {activeKind === 'crossroad_signal' && (
                  <>
                    <div>
                      <div className="text-[11px] font-medium text-slate-400 mb-1">
                        Forçar Vermelho na Aproximação
                      </div>
                      <div className="grid grid-cols-2 p-0.5 rounded-lg bg-[#090d16] border border-white/10">
                        <button
                          type="button"
                          onClick={() => updateActiveConfig({ triggerRedOnApproach: true })}
                          className={`py-1.5 rounded-md text-xs font-semibold transition-colors cursor-pointer ${
                            activeConfig.triggerRedOnApproach
                              ? 'bg-sky-500 text-slate-950'
                              : 'text-slate-300 hover:text-white'
                          }`}
                        >
                          Sim (Paragem)
                        </button>
                        <button
                          type="button"
                          onClick={() => updateActiveConfig({ triggerRedOnApproach: false })}
                          className={`py-1.5 rounded-md text-xs font-semibold transition-colors cursor-pointer ${
                            !activeConfig.triggerRedOnApproach
                              ? 'bg-sky-500 text-slate-950'
                              : 'text-slate-300 hover:text-white'
                          }`}
                        >
                          Ciclo Livre
                        </button>
                      </div>
                    </div>
                    <div>
                      <div className="flex items-center justify-between text-[11px] mb-1">
                        <label htmlFor="node-red-sec" className="font-medium text-slate-400">
                          Duração do Vermelho
                        </label>
                        <span className="font-mono-num font-semibold text-sky-300">
                          {activeConfig.redDurationSec.toFixed(1)} s
                        </span>
                      </div>
                      <input
                        id="node-red-sec"
                        type="range"
                        min={3}
                        max={10}
                        step={0.5}
                        value={activeConfig.redDurationSec}
                        onChange={(e) =>
                          updateActiveConfig({ redDurationSec: Number(e.target.value) })
                        }
                        className="w-full accent-sky-400 cursor-pointer"
                      />
                    </div>
                  </>
                )}

                {(activeKind === 't_right' || activeKind === 'crossroad_yield') && (
                  <div className="sm:col-span-2">
                    <div className="text-[11px] font-medium text-slate-400 mb-1">
                      Regra de Prioridade no Ponto
                    </div>
                    <div className="grid grid-cols-2 p-0.5 rounded-lg bg-[#090d16] border border-white/10">
                      <button
                        type="button"
                        onClick={() => updateActiveConfig({ priorityFromRight: true })}
                        className={`py-1.5 rounded-md text-xs font-semibold transition-colors cursor-pointer ${
                          activeConfig.priorityFromRight
                            ? 'bg-sky-500 text-slate-950'
                            : 'text-slate-300 hover:text-white'
                        }`}
                      >
                        Prioridade à Direita (Ceder)
                      </button>
                      <button
                        type="button"
                        onClick={() => updateActiveConfig({ priorityFromRight: false })}
                        className={`py-1.5 rounded-md text-xs font-semibold transition-colors cursor-pointer ${
                          !activeConfig.priorityFromRight
                            ? 'bg-sky-500 text-slate-950'
                            : 'text-slate-300 hover:text-white'
                        }`}
                      >
                        Via Principal Prioritária
                      </button>
                    </div>
                  </div>
                )}

                {(activeKind === 'crosswalk' || activeKind === 'school_zone') && (
                  <>
                    <div>
                      <div className="text-[11px] font-medium text-slate-400 mb-1">
                        Velocidade do Peão
                      </div>
                      <div className="grid grid-cols-3 p-0.5 rounded-lg bg-[#090d16] border border-white/10">
                        {PED_SPEEDS.map((ps) => (
                          <button
                            key={ps}
                            type="button"
                            onClick={() => updateActiveConfig({ pedestrianSpeed: ps })}
                            className={`py-1.5 rounded-md text-xs font-semibold transition-colors cursor-pointer ${
                              activeConfig.pedestrianSpeed === ps
                                ? 'bg-sky-500 text-slate-950'
                                : 'text-slate-300 hover:text-white'
                            }`}
                          >
                            {TEACHER_PED_SPEED_LABELS[ps]}
                          </button>
                        ))}
                      </div>
                    </div>
                    <div>
                      <div className="text-[11px] font-medium text-slate-400 mb-1">
                        Sentido de Travessia
                      </div>
                      <div className="grid grid-cols-2 p-0.5 rounded-lg bg-[#090d16] border border-white/10">
                        <button
                          type="button"
                          onClick={() => updateActiveConfig({ pedestrianDir: -1 })}
                          className={`py-1.5 rounded-md text-xs font-semibold transition-colors cursor-pointer ${
                            activeConfig.pedestrianDir === -1
                              ? 'bg-sky-500 text-slate-950'
                              : 'text-slate-300 hover:text-white'
                          }`}
                        >
                          Dir. → Esq.
                        </button>
                        <button
                          type="button"
                          onClick={() => updateActiveConfig({ pedestrianDir: 1 })}
                          className={`py-1.5 rounded-md text-xs font-semibold transition-colors cursor-pointer ${
                            activeConfig.pedestrianDir === 1
                              ? 'bg-sky-500 text-slate-950'
                              : 'text-slate-300 hover:text-white'
                          }`}
                        >
                          Esq. → Dir.
                        </button>
                      </div>
                    </div>
                  </>
                )}

                {(activeKind === 'curve_right' ||
                  activeKind === 'curve_left' ||
                  activeKind === 'curve_s') && (
                  <>
                    <div>
                      <div className="text-[11px] font-medium text-slate-400 mb-1">
                        Acentuação da Curva
                      </div>
                      <div className="grid grid-cols-3 p-0.5 rounded-lg bg-[#090d16] border border-white/10">
                        {CURVE_SHARPNESSES.map((sh) => (
                          <button
                            key={sh}
                            type="button"
                            onClick={() => updateActiveConfig({ curveSharpness: sh })}
                            className={`py-1.5 rounded-md text-xs font-semibold transition-colors cursor-pointer ${
                              activeConfig.curveSharpness === sh
                                ? 'bg-sky-500 text-slate-950'
                                : 'text-slate-300 hover:text-white'
                            }`}
                          >
                            {TEACHER_CURVE_SHARPNESS_LABELS[sh]}
                          </button>
                        ))}
                      </div>
                    </div>
                    <div>
                      <div className="text-[11px] font-medium text-slate-400 mb-1">
                        Rails Metálicos (Guardrail)
                      </div>
                      <div className="grid grid-cols-2 p-0.5 rounded-lg bg-[#090d16] border border-white/10">
                        <button
                          type="button"
                          onClick={() => updateActiveConfig({ curveGuardrail: true })}
                          className={`py-1.5 rounded-md text-xs font-semibold transition-colors cursor-pointer ${
                            activeConfig.curveGuardrail
                              ? 'bg-sky-500 text-slate-950'
                              : 'text-slate-300 hover:text-white'
                          }`}
                        >
                          Com Guardrail
                        </button>
                        <button
                          type="button"
                          onClick={() => updateActiveConfig({ curveGuardrail: false })}
                          className={`py-1.5 rounded-md text-xs font-semibold transition-colors cursor-pointer ${
                            !activeConfig.curveGuardrail
                              ? 'bg-sky-500 text-slate-950'
                              : 'text-slate-300 hover:text-white'
                          }`}
                        >
                          Sem Guardrail
                        </button>
                      </div>
                    </div>
                  </>
                )}
              </div>
            </div>

            {/* Step 3: Local Traffic & Optional Maneuver Label */}
            <div className="p-4 rounded-xl bg-[#0d1320] border border-white/10 space-y-3">
              <div className="text-xs font-semibold text-white">
                3. Tráfego no Nó e Nota Pedagógica
              </div>

              <div>
                <div className="text-[11px] font-medium text-slate-400 mb-1">
                  Intensidade de Tráfego neste Ponto
                </div>
                <div className="grid grid-cols-4 gap-1 p-0.5 rounded-lg bg-[#090d16] border border-white/10">
                  {TRAFFIC_LEVELS.map((lvl) => (
                    <button
                      key={lvl}
                      type="button"
                      onClick={() => updateActiveConfig({ trafficLevel: lvl })}
                      className={`py-1.5 rounded-md text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                        activeConfig.trafficLevel === lvl
                          ? 'bg-sky-500 text-slate-950'
                          : 'text-slate-300 hover:text-white'
                      }`}
                    >
                      {TEACHER_TRAFFIC_LABELS[lvl]}
                    </button>
                  ))}
                </div>
                <p className="text-[11px] text-slate-400 mt-1.5">
                  {describeNodeTrafficEffect(activeKind, activeConfig.trafficLevel)}
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
                <div>
                  <label
                    htmlFor="node-custom-title"
                    className="block text-[11px] font-medium text-slate-400 mb-1"
                  >
                    Nome do Ponto (opcional)
                  </label>
                  <input
                    id="node-custom-title"
                    type="text"
                    maxLength={42}
                    value={activeConfig.customTitle}
                    onChange={(e) => updateActiveConfig({ customTitle: e.target.value })}
                    placeholder={`Ex.: ${activeCatalogMeta.shortName} Principal`}
                    className="w-full px-2.5 py-1.5 rounded-lg bg-[#090d16] border border-white/12 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-sky-400"
                  />
                </div>
                <div>
                  <label
                    htmlFor="node-custom-goal"
                    className="block text-[11px] font-medium text-slate-400 mb-1"
                  >
                    Instrução da Manobra (opcional)
                  </label>
                  <input
                    id="node-custom-goal"
                    type="text"
                    maxLength={120}
                    value={activeConfig.customGoal}
                    onChange={(e) => updateActiveConfig({ customGoal: e.target.value })}
                    placeholder="Usa objetivo pedagógico padrão se vazio"
                    className="w-full px-2.5 py-1.5 rounded-lg bg-[#090d16] border border-white/12 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-sky-400"
                  />
                </div>
              </div>

              {/* Panel Primary Action */}
              <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-white/10">
                <button
                  type="button"
                  onClick={handleResetNodeDefaults}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-white/6 hover:bg-white/12 text-xs font-medium text-slate-300 hover:text-white transition-colors cursor-pointer whitespace-nowrap"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  Repor Padrões
                </button>

                {isEditingExisting ? (
                  <button
                    type="button"
                    onClick={() => setSelectedUid(null)}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-bold transition-colors cursor-pointer whitespace-nowrap"
                  >
                    <Check className="w-4 h-4" />
                    Concluir Edição da Estação #{selectedIndex + 1}
                  </button>
                ) : (
                  <button
                    type="button"
                    disabled={lesson.modules.length >= 12}
                    onClick={handleInsertConfiguredNode}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-sky-500 hover:bg-sky-400 disabled:opacity-45 text-slate-950 text-xs font-bold transition-colors cursor-pointer disabled:cursor-not-allowed whitespace-nowrap"
                  >
                    <Plus className="w-4 h-4" />
                    Inserir Nó no Trajeto ({lesson.modules.length}/12)
                  </button>
                )}
              </div>
            </div>

            {/* Saved Teacher Lessons */}
            {savedLessons.length > 0 && (
              <div className="pt-2 border-t border-white/10 space-y-2">
                <div className="text-xs font-semibold text-slate-400">
                  Aulas Guardadas ({savedLessons.length})
                </div>
                <div className="space-y-1.5">
                  {savedLessons.map((saved) => (
                    <div
                      key={saved.id}
                      className="flex items-center justify-between gap-2 px-3 py-2 rounded-lg bg-[#0d111a] border border-white/10"
                    >
                      <button
                        type="button"
                        onClick={() => {
                          setLesson({
                            ...saved,
                            modules: saved.modules.map((m) => ({
                              ...m,
                              ...(m.config ? { config: { ...m.config } } : {}),
                            })),
                          });
                          setSelectedUid(null);
                        }}
                        className="text-left min-w-0 flex-1 cursor-pointer"
                      >
                        <div className="text-xs font-semibold text-white truncate">
                          {saved.title}
                        </div>
                        <div className="text-[11px] text-slate-400 truncate">
                          {saved.modules.length} estações · {saved.lanesPerDirection}+
                          {saved.lanesPerDirection} vias
                        </div>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteSaved(saved.id)}
                        title="Remover aula guardada"
                        aria-label="Remover aula guardada"
                        className="p-1.5 rounded-md text-slate-400 hover:text-rose-400 hover:bg-white/6 transition-colors cursor-pointer shrink-0"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Right: Lesson Route Timeline / Sequence */}
          <div className="lg:col-span-5 p-5 flex flex-col gap-4 bg-[#0d121d]">
            <div className="space-y-3">
              <div>
                <label
                  htmlFor="teacher-lesson-title"
                  className="block text-xs font-medium text-slate-400 mb-1"
                >
                  Nome da Aula Prática
                </label>
                <input
                  id="teacher-lesson-title"
                  type="text"
                  maxLength={60}
                  value={lesson.title}
                  onChange={(e) => setLesson((prev) => ({ ...prev, title: e.target.value }))}
                  placeholder="Ex.: Aula Prática de Rotundas"
                  className="w-full px-3 py-2 rounded-lg bg-[#090d16] border border-white/12 text-sm text-white placeholder-slate-500 focus:outline-none focus:border-sky-400"
                />
              </div>

              <div className="flex items-center justify-between gap-3">
                <span className="text-xs font-medium text-slate-400">Largura da Estrada</span>
                <div className="flex items-center p-0.5 rounded-lg bg-[#090d16] border border-white/10">
                  {([1, 2] as const).map((lanes) => (
                    <button
                      key={lanes}
                      type="button"
                      onClick={() => setLesson((prev) => ({ ...prev, lanesPerDirection: lanes }))}
                      className={`px-3 py-1 rounded-md text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                        lesson.lanesPerDirection === lanes
                          ? 'bg-sky-500 text-slate-950'
                          : 'text-slate-300 hover:text-white'
                      }`}
                    >
                      {lanes}+{lanes} Vias
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-400 pt-1.5 border-t border-white/10">
                <span>
                  Nós no Trajeto:{' '}
                  <strong className="text-white tabular-nums">{lesson.modules.length}/12</strong>
                </span>
                <span className="font-mono-num text-slate-300">
                  {(previewMeta.route.lengthM / 1000).toFixed(2)} km · Tráfego {routeTrafficLabel}
                </span>
              </div>
            </div>

            {/* Ordered List of Configured Nodes */}
            <div className="flex-1 overflow-y-auto space-y-2 min-h-[220px]">
              {lesson.modules.length === 0 ? (
                <div className="p-6 rounded-xl border border-dashed border-white/15 text-center text-xs text-slate-400">
                  Configure um tipo de nó no painel à esquerda (rotunda, entroncamento, cruzamento, passadeira ou obras) e clique em &ldquo;Inserir Nó no Trajeto&rdquo;.
                </div>
              ) : (
                lesson.modules.map((mod, idx) => {
                  const station = previewMeta.stations[idx];
                  const isSelected = selectedUid === mod.uid;
                  const meta = TEACHER_MODULE_MAP[mod.kind];
                  return (
                    <div
                      key={mod.uid}
                      onClick={() => setSelectedUid(mod.uid)}
                      role="button"
                      tabIndex={0}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          setSelectedUid(mod.uid);
                        }
                      }}
                      className={`p-3 rounded-xl border transition-colors cursor-pointer flex items-start justify-between gap-2 ${
                        isSelected
                          ? 'bg-[#152036] border-sky-400/75'
                          : 'bg-[#111828] border-white/10 hover:border-white/25'
                      }`}
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2">
                          <span className="font-mono-num text-[11px] font-bold text-sky-400">
                            {String(idx + 1).padStart(2, '0')}.
                          </span>
                          <span className="text-xs font-semibold text-white truncate">
                            {station?.title ?? meta.name}
                          </span>
                        </div>

                        {station && (
                          <div className="flex items-center gap-1.5 text-[11px] text-slate-300 mt-1 font-mono-num">
                            <MapPin className="w-3 h-3 text-sky-400 shrink-0" />
                            <span>
                              {station.distanceM} m · {station.speedLimitKmh} km/h ·{' '}
                              {TEACHER_TRAFFIC_LABELS[station.trafficLevel]} ·{' '}
                              {TEACHER_CAMERA_LABELS[station.recommendedCamera]}
                            </span>
                          </div>
                        )}

                        <p className="text-[11px] text-slate-400 mt-1 leading-snug line-clamp-2">
                          {station?.teachingGoal ?? meta.teachingGoal}
                        </p>
                      </div>

                      <div
                        className="flex items-center gap-0.5 shrink-0"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <button
                          type="button"
                          onClick={() => setSelectedUid(isSelected ? null : mod.uid)}
                          title="Configurar este nó"
                          aria-label="Configurar este nó"
                          className={`p-1 rounded transition-colors cursor-pointer ${
                            isSelected
                              ? 'bg-sky-500/25 text-sky-300'
                              : 'hover:bg-white/10 text-slate-400 hover:text-sky-300'
                          }`}
                        >
                          <SlidersHorizontal className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          disabled={idx === 0}
                          onClick={() => handleMoveModule(idx, -1)}
                          title="Mover para cima"
                          aria-label="Mover estação para cima"
                          className="p-1 rounded hover:bg-white/10 text-slate-400 hover:text-white disabled:opacity-30 cursor-pointer disabled:cursor-not-allowed"
                        >
                          <ArrowUp className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          disabled={idx === lesson.modules.length - 1}
                          onClick={() => handleMoveModule(idx, 1)}
                          title="Mover para baixo"
                          aria-label="Mover estação para baixo"
                          className="p-1 rounded hover:bg-white/10 text-slate-400 hover:text-white disabled:opacity-30 cursor-pointer disabled:cursor-not-allowed"
                        >
                          <ArrowDown className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          disabled={lesson.modules.length >= 12}
                          onClick={() => handleDuplicateModule(idx)}
                          title="Duplicar estação"
                          aria-label="Duplicar estação"
                          className="p-1 rounded hover:bg-white/10 text-slate-400 hover:text-white disabled:opacity-30 cursor-pointer disabled:cursor-not-allowed"
                        >
                          <Copy className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleRemoveModule(mod.uid)}
                          title="Remover"
                          aria-label="Remover estação"
                          className="p-1 rounded hover:bg-rose-500/20 text-slate-400 hover:text-rose-300 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })
              )}
            </div>

            {lesson.modules.length > 0 && (
              <div className="flex items-center justify-between pt-2 border-t border-white/10">
                <button
                  type="button"
                  onClick={() => {
                    setLesson((prev) => ({ ...prev, modules: [] }));
                    setSelectedUid(null);
                  }}
                  className="text-xs font-medium text-slate-400 hover:text-rose-300 transition-colors cursor-pointer"
                >
                  Limpar sequência
                </button>
                <button
                  type="button"
                  onClick={handleSaveLesson}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/8 hover:bg-white/14 border border-white/10 text-xs font-semibold text-slate-100 transition-colors cursor-pointer whitespace-nowrap"
                >
                  {saveNotice ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-emerald-400" />
                      Aula Guardada
                    </>
                  ) : (
                    <>
                      <Bookmark className="w-3.5 h-3.5 text-sky-400" />
                      Guardar Aula
                    </>
                  )}
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Footer Actions */}
        <div className="px-5 sm:px-6 py-4 border-t border-white/10 bg-[#0d111a] flex flex-wrap items-center justify-between gap-3">
          <div className="text-xs text-slate-400">
            Clique em qualquer estação à direita para ajustar manobra e tráfego · Inclui câmaras{' '}
            <span className="text-slate-200 font-medium">Atrás · Aérea · 360° · Interior</span> e{' '}
            <span className="text-slate-200 font-medium">Replay 3D</span>.
          </div>
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2.5 rounded-lg bg-white/6 hover:bg-white/12 text-xs font-semibold text-slate-300 hover:text-white transition-colors cursor-pointer whitespace-nowrap"
            >
              Cancelar
            </button>
            <button
              type="button"
              disabled={!canStart}
              onClick={() => onStartLesson(lesson)}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-sky-500 hover:bg-sky-400 disabled:opacity-45 text-slate-950 text-sm font-bold transition-colors cursor-pointer disabled:cursor-not-allowed whitespace-nowrap"
            >
              <Play className="w-4 h-4 fill-current" />
              Iniciar Aula Prática 3D
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
