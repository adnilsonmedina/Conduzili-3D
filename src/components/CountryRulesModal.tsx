import React, { useRef, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  Check,
  CheckCircle2,
  Download,
  FileText,
  Globe,
  Loader2,
  Plus,
  RotateCcw,
  Save,
  ShieldCheck,
  Sliders,
  Trash2,
  Upload,
  X,
  XCircle,
} from 'lucide-react';
import {
  ALL_SIGN_TYPES,
  createBlankCustomCountry,
  getDefaultCountryById,
  parseImportedCountryJson,
} from '../game/countries';
import { requestLayaPing, type LayaPingResult } from '../game/decisionClient';
import type { CountryCodeConfig, SignType } from '../game/types';
import { TrafficSignIcon } from './TrafficSignIcon';

interface CountryRulesModalProps {
  countries: CountryCodeConfig[];
  activeCountry: CountryCodeConfig;
  initialTab?: 'select' | 'submit' | 'reference' | 'diagnostics';
  onSelectCountry: (countryId: string) => void;
  onSaveCountry: (country: CountryCodeConfig, activateImmediately: boolean) => void;
  onDeleteCountry: (countryId: string) => void;
  onResetCountry: (countryId: string) => void;
  onClose: () => void;
}

export const CountryFlagBadge: React.FC<{
  colors: [string, string, string];
  code: string;
  size?: 'sm' | 'md';
}> = ({ colors, code, size = 'md' }) => (
  <div
    className={`inline-flex items-center gap-1.5 rounded border border-white/15 bg-[#0b1019] shrink-0 ${
      size === 'sm' ? 'px-1.5 py-0.5' : 'px-2 py-1'
    }`}
  >
    <span className="inline-flex w-4 h-3 rounded-[2px] overflow-hidden border border-white/15 shrink-0">
      <span className="flex-1 h-full" style={{ backgroundColor: colors[0] }} />
      <span className="flex-1 h-full" style={{ backgroundColor: colors[1] }} />
      <span className="flex-1 h-full" style={{ backgroundColor: colors[2] }} />
    </span>
    <span className="font-mono-num text-[11px] font-bold text-slate-100 leading-none">{code}</span>
  </div>
);

export const CountryRulesModal: React.FC<CountryRulesModalProps> = ({
  countries,
  activeCountry,
  initialTab = 'select',
  onSelectCountry,
  onSaveCountry,
  onDeleteCountry,
  onResetCountry,
  onClose,
}) => {
  const [tab, setTab] = useState<'select' | 'submit' | 'reference' | 'diagnostics'>(initialTab);
  const [draft, setDraft] = useState<CountryCodeConfig>(() => structuredClone(activeCountry));
  const [statusMsg, setStatusMsg] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);
  const [signSearch, setSignSearch] = useState('');
  const [pingLoading, setPingLoading] = useState(false);
  const [pingResult, setPingResult] = useState<LayaPingResult | null>(null);
  const [pingError, setPingError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const handleRunLayaPing = async () => {
    setPingLoading(true);
    setPingError(null);
    try {
      const res = await requestLayaPing();
      setPingResult(res);
    } catch (err: unknown) {
      setPingResult(null);
      setPingError(
        err instanceof Error ? err.message : 'Não foi possível concluir o teste de ligação.',
      );
    } finally {
      setPingLoading(false);
    }
  };

  const openEditorFor = (country: CountryCodeConfig) => {
    setDraft(structuredClone(country));
    setStatusMsg(null);
    setTab('submit');
  };

  const handleCreateNew = () => {
    const fresh = createBlankCustomCountry('Novo País CPLP', 'NP');
    setDraft(fresh);
    setStatusMsg({
      kind: 'ok',
      text: 'Modelo criado. Preencha o nome, velocidades, regras e códigos de sinais e clique em Submeter e Aplicar.',
    });
    setTab('submit');
  };

  const handleSaveDraft = () => {
    if (!draft.name.trim() || !draft.code.trim()) {
      setStatusMsg({ kind: 'err', text: 'Indique o nome e a sigla (código) do país.' });
      return;
    }
    const saved: CountryCodeConfig = {
      ...structuredClone(draft),
      name: draft.name.trim(),
      code: draft.code.trim().toUpperCase().slice(0, 3),
      customSubmitted: true,
    };
    onSaveCountry(saved, true);
    setStatusMsg({
      kind: 'ok',
      text: `Regras e sinais de ${saved.name} submetidos e aplicados automaticamente ao simulador 3D.`,
    });
  };

  const handleExportJson = () => {
    const blob = new Blob([JSON.stringify(draft, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `codigo_estrada_${draft.code.toLowerCase()}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleImportFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = parseImportedCountryJson(String(reader.result ?? ''));
        setDraft(parsed);
        onSaveCountry(parsed, true);
        setStatusMsg({
          kind: 'ok',
          text: `Pacote "${parsed.name}" importado e ativado com sucesso!`,
        });
      } catch (err) {
        setStatusMsg({
          kind: 'err',
          text: err instanceof Error ? err.message : 'Não foi possível ler o ficheiro JSON.',
        });
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const updateSpeed = (key: keyof CountryCodeConfig['speeds'], raw: string) => {
    const num = Math.max(10, Math.min(160, Number(raw) || 0));
    setDraft((prev) => ({
      ...prev,
      speeds: { ...prev.speeds, [key]: num },
    }));
  };

  const updateSignField = (
    type: SignType,
    field: 'code' | 'title' | 'rule' | 'penaltySummary',
    value: string
  ) => {
    setDraft((prev) => ({
      ...prev,
      signs: {
        ...prev.signs,
        [type]: {
          ...prev.signs[type],
          [field]: value,
        },
      },
    }));
  };

  const filteredSigns = ALL_SIGN_TYPES.filter((st) => {
    if (!signSearch.trim()) return true;
    const q = signSearch.toLowerCase();
    const s = draft.signs[st];
    return (
      s.code.toLowerCase().includes(q) ||
      s.title.toLowerCase().includes(q) ||
      s.category.toLowerCase().includes(q)
    );
  });

  const isBuiltIn = Boolean(getDefaultCountryById(draft.id));

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      style={{ backgroundColor: 'rgba(7, 10, 16, 0.88)' }}
      role="dialog"
      aria-modal="true"
      aria-label="Países da Língua Portuguesa e Gestão de Regras"
    >
      <div className="w-full max-w-5xl max-h-[90vh] flex flex-col bg-[#111622] border border-white/12 rounded-xl shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between gap-4 px-6 py-4 border-b border-white/10">
          <div className="min-w-0">
            <div className="flex items-center gap-2 text-xs text-sky-400 font-semibold">
              <Globe className="w-3.5 h-3.5" />
              <span>Códigos de Estrada da Língua Portuguesa (CPLP)</span>
            </div>
            <h2 className="font-display text-xl font-bold text-white mt-0.5 truncate">
              Escolher País ou Submeter Regras e Sinais
            </h2>
          </div>
          <button
            onClick={onClose}
            className="p-2 rounded-lg text-slate-400 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
            aria-label="Fechar janela de países"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Navigation Tabs */}
        <div className="flex items-center justify-between gap-2 px-6 py-2.5 border-b border-white/10 bg-[#0d111a] overflow-x-auto">
          <div className="flex items-center gap-1.5">
            <button
              onClick={() => {
                setStatusMsg(null);
                setTab('select');
              }}
              className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-md text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                tab === 'select'
                  ? 'bg-sky-500 text-slate-950'
                  : 'text-slate-300 hover:bg-white/8 hover:text-white'
              }`}
            >
              <Globe className="w-3.5 h-3.5" />
              Países Disponíveis ({countries.length})
            </button>
            <button
              onClick={() => {
                setDraft(structuredClone(activeCountry));
                setStatusMsg(null);
                setTab('submit');
              }}
              className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-md text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                tab === 'submit'
                  ? 'bg-sky-500 text-slate-950'
                  : 'text-slate-300 hover:bg-white/8 hover:text-white'
              }`}
            >
              <Sliders className="w-3.5 h-3.5" />
              Submeter / Editar Regras e Sinais
            </button>
            <button
              onClick={() => {
                setStatusMsg(null);
                setTab('reference');
              }}
              className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-md text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                tab === 'reference'
                  ? 'bg-sky-500 text-slate-950'
                  : 'text-slate-300 hover:bg-white/8 hover:text-white'
              }`}
            >
              <FileText className="w-3.5 h-3.5" />
              Quadro Oficial · {activeCountry.name}
            </button>
            <button
              onClick={() => {
                setStatusMsg(null);
                setTab('diagnostics');
              }}
              className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-md text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                tab === 'diagnostics'
                  ? 'bg-sky-500 text-slate-950'
                  : 'text-slate-300 hover:bg-white/8 hover:text-white'
              }`}
            >
              <Activity className="w-3.5 h-3.5" />
              Diagnóstico Laya
            </button>
          </div>

          <button
            onClick={handleCreateNew}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold bg-emerald-500/15 border border-emerald-400/40 text-emerald-300 hover:bg-emerald-500/25 transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <Plus className="w-3.5 h-3.5" />
            Submeter Novo País
          </button>
        </div>

        {/* Status Feedback Banner */}
        {statusMsg && (
          <div
            className={`px-6 py-2.5 text-xs font-medium border-b border-white/10 ${
              statusMsg.kind === 'ok'
                ? 'bg-emerald-500/12 text-emerald-200'
                : 'bg-rose-500/15 text-rose-200'
            }`}
          >
            {statusMsg.text}
          </div>
        )}

        {/* TAB 1: SELECT COUNTRY */}
        {tab === 'select' && (
          <div className="flex-1 overflow-y-auto p-6">
            <p className="text-xs text-slate-300 mb-4 leading-relaxed">
              Ao escolher um país, o simulador aplica automaticamente o respetivo quadro de velocidades (DL, FL, VRAM, AE), os códigos e regras dos sinais de trânsito, as sanções e as instruções do Instrutor Carlos.
            </p>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
              {countries.map((c) => {
                const isActive = c.id === activeCountry.id;
                const isCustomOnly = !getDefaultCountryById(c.id);
                return (
                  <div
                    key={c.id}
                    className={`p-4 rounded-xl border transition-colors ${
                      isActive
                        ? 'bg-sky-500/10 border-sky-400/60'
                        : 'bg-[#161c2b] border-white/10 hover:border-white/20'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <CountryFlagBadge colors={c.flagColors} code={c.code} />
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <h3 className="text-sm font-bold text-white truncate">{c.name}</h3>
                            {c.customSubmitted && (
                              <span className="text-[10px] font-semibold text-amber-300">
                                · Personalizado
                              </span>
                            )}
                          </div>
                          <div className="text-[11px] text-slate-400 truncate">{c.manualTitle}</div>
                        </div>
                      </div>
                      {isActive && (
                        <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-sky-300 shrink-0">
                          <Check className="w-3.5 h-3.5" />
                          Ativo
                        </span>
                      )}
                    </div>

                    <div className="grid grid-cols-4 gap-2 mt-3 pt-3 border-t border-white/8 text-center">
                      <div>
                        <div className="text-[10px] text-slate-400">DL</div>
                        <div className="font-mono-num text-xs font-bold text-white">
                          {c.speeds.urbanDL} km/h
                        </div>
                      </div>
                      <div>
                        <div className="text-[10px] text-slate-400">FL</div>
                        <div className="font-mono-num text-xs font-bold text-white">
                          {c.speeds.ruralFL} km/h
                        </div>
                      </div>
                      <div>
                        <div className="text-[10px] text-slate-400">AE</div>
                        <div className="font-mono-num text-xs font-bold text-white">
                          {c.speeds.highwayAE} km/h
                        </div>
                      </div>
                      <div>
                        <div className="text-[10px] text-slate-400">Álcool</div>
                        <div className="font-mono-num text-xs font-bold text-amber-300">
                          {c.rules.alcoholLimitBlood.toFixed(1)} g/l
                        </div>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 mt-3 pt-3 border-t border-white/8">
                      <div className="text-[11px] text-slate-400">
                        Paragem Obrigatória: <span className="text-slate-200 font-semibold">{c.stopText}</span> ·
                        Circulação: <span className="text-slate-200">{c.drivingSide === 'left' ? 'Via Esquerda' : 'Via Direita'}</span>
                      </div>

                      <div className="flex items-center gap-1.5">
                        {c.manualPdfUrl && (
                          <a
                            href={c.manualPdfUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-[11px] font-medium bg-white/6 hover:bg-white/12 text-slate-200 transition-colors"
                          >
                            <FileText className="w-3 h-3" />
                            PDF
                          </a>
                        )}
                        <button
                          onClick={() => openEditorFor(c)}
                          className="px-2.5 py-1 rounded-md text-[11px] font-medium bg-white/8 hover:bg-white/15 text-slate-200 transition-colors cursor-pointer"
                        >
                          Editar
                        </button>
                        {isCustomOnly && (
                          <button
                            onClick={() => onDeleteCountry(c.id)}
                            title="Remover país personalizado"
                            className="p-1 rounded-md bg-rose-500/15 hover:bg-rose-500/25 text-rose-300 transition-colors cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                        {!isActive && (
                          <button
                            onClick={() => {
                              onSelectCountry(c.id);
                              setStatusMsg({
                                kind: 'ok',
                                text: `Código de Estrada de ${c.name} ativado automaticamente.`,
                              });
                            }}
                            className="px-3 py-1 rounded-md text-[11px] font-semibold bg-sky-500 hover:bg-sky-400 text-slate-950 transition-colors cursor-pointer"
                          >
                            Selecionar
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* TAB 2: SUBMIT / EDIT RULES & SIGNS */}
        {tab === 'submit' && (
          <div className="flex-1 overflow-y-auto p-6 space-y-6">
            {/* Import / Export Toolbar */}
            <div className="flex flex-wrap items-center justify-between gap-3 p-4 rounded-xl bg-[#161c2b] border border-white/10">
              <div>
                <div className="text-sm font-semibold text-white">
                  Submeter Regras e Sinais ({draft.name})
                </div>
                <p className="text-xs text-slate-400 mt-0.5">
                  Edite os campos abaixo ou importe um ficheiro JSON com todas as regras e sinais de qualquer país lusófono.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".json,application/json"
                  onChange={handleImportFile}
                  className="hidden"
                />
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-white/8 hover:bg-white/14 text-slate-100 border border-white/12 cursor-pointer"
                >
                  <Upload className="w-3.5 h-3.5" />
                  Importar JSON
                </button>
                <button
                  type="button"
                  onClick={handleExportJson}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-white/8 hover:bg-white/14 text-slate-100 border border-white/12 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  Exportar JSON
                </button>
                {isBuiltIn && (
                  <button
                    type="button"
                    onClick={() => {
                      onResetCountry(draft.id);
                      const def = getDefaultCountryById(draft.id);
                      if (def) setDraft(structuredClone(def));
                      setStatusMsg({ kind: 'ok', text: `Regras oficiais de ${draft.name} repostas.` });
                    }}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-amber-500/12 hover:bg-amber-500/20 text-amber-200 border border-amber-400/30 cursor-pointer"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    Repor Padrão
                  </button>
                )}
              </div>
            </div>

            {/* Section 1: Country Identity */}
            <div className="space-y-3">
              <h3 className="text-xs font-semibold text-sky-400 uppercase tracking-wider">
                1. Identificação do País e Localidades
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                <label className="sm:col-span-2 block">
                  <span className="text-xs text-slate-300">Nome do País</span>
                  <input
                    type="text"
                    value={draft.name}
                    onChange={(e) => setDraft({ ...draft, name: e.target.value })}
                    className="mt-1 w-full px-3 py-2 rounded-lg bg-[#0c1018] border border-white/12 text-sm text-white focus:border-sky-400 focus:outline-none"
                  />
                </label>
                <label className="block">
                  <span className="text-xs text-slate-300">Sigla (ISO)</span>
                  <input
                    type="text"
                    maxLength={3}
                    value={draft.code}
                    onChange={(e) => setDraft({ ...draft, code: e.target.value.toUpperCase() })}
                    className="mt-1 w-full px-3 py-2 rounded-lg bg-[#0c1018] border border-white/12 text-sm font-mono-num text-white focus:border-sky-400 focus:outline-none"
                  />
                </label>
                <label className="block">
                  <span className="text-xs text-slate-300">Sinal de Paragem</span>
                  <select
                    value={draft.stopText}
                    onChange={(e) =>
                      setDraft({ ...draft, stopText: e.target.value as 'STOP' | 'PARE' })
                    }
                    className="mt-1 w-full px-3 py-2 rounded-lg bg-[#0c1018] border border-white/12 text-sm text-white focus:border-sky-400 focus:outline-none"
                  >
                    <option value="STOP">STOP</option>
                    <option value="PARE">PARE (CTB Brasil)</option>
                  </select>
                </label>
                <label className="sm:col-span-2 block">
                  <span className="text-xs text-slate-300">Título do Manual / Legislação</span>
                  <input
                    type="text"
                    value={draft.manualTitle}
                    onChange={(e) => setDraft({ ...draft, manualTitle: e.target.value })}
                    className="mt-1 w-full px-3 py-2 rounded-lg bg-[#0c1018] border border-white/12 text-sm text-white focus:border-sky-400 focus:outline-none"
                  />
                </label>
                <label className="block">
                  <span className="text-xs text-slate-300">Localidade Inicial</span>
                  <input
                    type="text"
                    value={draft.localityNames.start}
                    onChange={(e) =>
                      setDraft({
                        ...draft,
                        localityNames: { ...draft.localityNames, start: e.target.value },
                      })
                    }
                    className="mt-1 w-full px-3 py-2 rounded-lg bg-[#0c1018] border border-white/12 text-sm text-white focus:border-sky-400 focus:outline-none"
                  />
                </label>
                <label className="block">
                  <span className="text-xs text-slate-300">Localidade Final</span>
                  <input
                    type="text"
                    value={draft.localityNames.end}
                    onChange={(e) =>
                      setDraft({
                        ...draft,
                        localityNames: { ...draft.localityNames, end: e.target.value },
                      })
                    }
                    className="mt-1 w-full px-3 py-2 rounded-lg bg-[#0c1018] border border-white/12 text-sm text-white focus:border-sky-400 focus:outline-none"
                  />
                </label>
              </div>
            </div>

            {/* Section 2: Speed Limits Table */}
            <div className="space-y-3 pt-4 border-t border-white/10">
              <h3 className="text-xs font-semibold text-sky-400 uppercase tracking-wider">
                2. Quadro de Velocidades Máximas (km/h)
              </h3>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                {(
                  [
                    { key: 'urbanDL', label: 'Dentro Localidade (DL)' },
                    { key: 'ruralFL', label: 'Fora Localidade (FL)' },
                    { key: 'vram', label: 'Via Reservada (VRAM)' },
                    { key: 'highwayAE', label: 'Autoestrada (AE)' },
                    { key: 'highwayMin', label: 'Mínimo Autoestrada' },
                    { key: 'schoolZone', label: 'Zona Escolar' },
                    { key: 'roadworks', label: 'Zona de Obras' },
                    { key: 'roundaboutMax', label: 'Máx. na Rotunda' },
                  ] as const
                ).map(({ key, label }) => (
                  <label key={key} className="block">
                    <span className="text-xs text-slate-300">{label}</span>
                    <input
                      type="number"
                      min={10}
                      max={150}
                      step={5}
                      value={draft.speeds[key]}
                      onChange={(e) => updateSpeed(key, e.target.value)}
                      className="mt-1 w-full px-3 py-2 rounded-lg bg-[#0c1018] border border-white/12 text-sm font-mono-num text-white focus:border-sky-400 focus:outline-none"
                    />
                  </label>
                ))}
              </div>
            </div>

            {/* Section 3: Legal Rules, Alcohol & Sanctions */}
            <div className="space-y-3 pt-4 border-t border-white/10">
              <h3 className="text-xs font-semibold text-sky-400 uppercase tracking-wider">
                3. Regras de Condução, Lei do Álcool e Contraordenações
              </h3>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <label className="block">
                  <span className="text-xs text-slate-300">Álcool Sangue (g/l)</span>
                  <input
                    type="number"
                    step="0.1"
                    min="0"
                    max="1"
                    value={draft.rules.alcoholLimitBlood}
                    onChange={(e) =>
                      setDraft({
                        ...draft,
                        rules: { ...draft.rules, alcoholLimitBlood: Number(e.target.value) || 0 },
                      })
                    }
                    className="mt-1 w-full px-3 py-2 rounded-lg bg-[#0c1018] border border-white/12 text-sm font-mono-num text-white"
                  />
                </label>
                <label className="block">
                  <span className="text-xs text-slate-300">Crime Álcool (g/l)</span>
                  <input
                    type="number"
                    step="0.1"
                    min="0.2"
                    max="2"
                    value={draft.rules.alcoholCrimeBlood}
                    onChange={(e) =>
                      setDraft({
                        ...draft,
                        rules: { ...draft.rules, alcoholCrimeBlood: Number(e.target.value) || 1.2 },
                      })
                    }
                    className="mt-1 w-full px-3 py-2 rounded-lg bg-[#0c1018] border border-white/12 text-sm font-mono-num text-white"
                  />
                </label>
                <label className="block">
                  <span className="text-xs text-slate-300">Carta Provisória (anos)</span>
                  <input
                    type="number"
                    min="1"
                    max="5"
                    value={draft.rules.provisionalYears}
                    onChange={(e) =>
                      setDraft({
                        ...draft,
                        rules: { ...draft.rules, provisionalYears: Number(e.target.value) || 3 },
                      })
                    }
                    className="mt-1 w-full px-3 py-2 rounded-lg bg-[#0c1018] border border-white/12 text-sm font-mono-num text-white"
                  />
                </label>
                <label className="block">
                  <span className="text-xs text-slate-300">Nota Mínima Exame</span>
                  <input
                    type="number"
                    min="50"
                    max="95"
                    value={draft.rules.passScore}
                    onChange={(e) =>
                      setDraft({
                        ...draft,
                        rules: { ...draft.rules, passScore: Number(e.target.value) || 70 },
                      })
                    }
                    className="mt-1 w-full px-3 py-2 rounded-lg bg-[#0c1018] border border-white/12 text-sm font-mono-num text-white"
                  />
                </label>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-2">
                {(
                  [
                    {
                      key: 'hornForbiddenNightUrban',
                      label: 'Proibir buzina à noite dentro das localidades (usar luzes)',
                    },
                    {
                      key: 'dippedBeamsRequiredAtDusk',
                      label: 'Médios obrigatórios ao anoitecer / crepúsculo',
                    },
                    {
                      key: 'highBeamsDazzleIsVeryGrave',
                      label: 'Encadeamento por máximos = Contraordenação Muito Grave',
                    },
                    {
                      key: 'noOvertakeAtCrosswalksAndJunctions',
                      label: 'Proibir ultrapassagem em passadeiras e cruzamentos',
                    },
                    {
                      key: 'noStopInRoundabout',
                      label: 'Proibir paragem e estacionamento nas rotundas',
                    },
                    {
                      key: 'priorityRightUnsignalized',
                      label: 'Prioridade à direita nos cruzamentos sem sinal',
                    },
                  ] as const
                ).map(({ key, label }) => (
                  <label
                    key={key}
                    className="flex items-center gap-2.5 p-2.5 rounded-lg bg-[#0c1018] border border-white/10 cursor-pointer"
                  >
                    <input
                      type="checkbox"
                      checked={draft.rules[key]}
                      onChange={(e) =>
                        setDraft({
                          ...draft,
                          rules: { ...draft.rules, [key]: e.target.checked },
                        })
                      }
                      className="accent-sky-500 w-4 h-4 shrink-0"
                    />
                    <span className="text-xs text-slate-200">{label}</span>
                  </label>
                ))}
              </div>
            </div>

            {/* Section 4: Editable Road Signs Catalog */}
            <div className="space-y-3 pt-4 border-t border-white/10">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-xs font-semibold text-sky-400 uppercase tracking-wider">
                  4. Sinais de Trânsito do País ({ALL_SIGN_TYPES.length} sinais)
                </h3>
                <input
                  type="text"
                  placeholder="Filtrar nome ou regra do sinal..."
                  value={signSearch}
                  onChange={(e) => setSignSearch(e.target.value)}
                  className="px-3 py-1.5 rounded-lg bg-[#0c1018] border border-white/12 text-xs text-white w-60 focus:border-sky-400 focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-1 gap-2.5">
                {filteredSigns.map((signType) => {
                  const s = draft.signs[signType];
                  return (
                    <div
                      key={signType}
                      className="flex flex-col sm:flex-row items-start gap-3 p-3 rounded-lg bg-[#161c2b] border border-white/8"
                    >
                      <div className="shrink-0 pt-1">
                        <TrafficSignIcon type={signType} size={42} stopText={draft.stopText} />
                      </div>
                      <div className="flex-1 w-full grid grid-cols-1 sm:grid-cols-12 gap-2">
                        <input
                          type="text"
                          value={s.title}
                          onChange={(e) => updateSignField(signType, 'title', e.target.value)}
                          placeholder="Designação do sinal"
                          className="sm:col-span-12 px-2.5 py-1.5 rounded bg-[#0c1018] border border-white/12 text-xs font-semibold text-white"
                        />
                        <input
                          type="text"
                          value={s.rule}
                          onChange={(e) => updateSignField(signType, 'rule', e.target.value)}
                          placeholder="Regra oficial aplicada no simulador"
                          className="sm:col-span-12 px-2.5 py-1.5 rounded bg-[#0c1018] border border-white/10 text-xs text-slate-300"
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        )}

        {/* TAB 3: OFFICIAL REFERENCE SHEET (CV MANUAL TABLES) */}
        {tab === 'reference' && (
          <div className="flex-1 overflow-y-auto p-6 space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-3 p-4 rounded-xl bg-[#161c2b] border border-white/10">
              <div className="flex items-center gap-3">
                <CountryFlagBadge colors={activeCountry.flagColors} code={activeCountry.code} />
                <div>
                  <h3 className="text-base font-bold text-white">{activeCountry.manualTitle}</h3>
                  <p className="text-xs text-slate-300 mt-0.5 max-w-2xl leading-relaxed">
                    {activeCountry.manualNotes}
                  </p>
                </div>
              </div>
              {activeCountry.manualPdfUrl && (
                <a
                  href={activeCountry.manualPdfUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold bg-sky-500 hover:bg-sky-400 text-slate-950 transition-colors"
                >
                  <FileText className="w-3.5 h-3.5" />
                  Abrir Manual PDF Original
                </a>
              )}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
              {/* Hierarchy */}
              <div className="p-4 rounded-xl bg-[#161c2b] border border-white/10">
                <h4 className="text-sm font-bold text-white mb-2.5">
                  Hierarquia dos Sinais de Trânsito
                </h4>
                <ol className="space-y-1.5 text-xs text-slate-300">
                  {activeCountry.hierarchy.map((item, i) => (
                    <li
                      key={i}
                      className="px-3 py-2 rounded-lg bg-[#0d121d] border border-white/6 leading-relaxed"
                    >
                      {item}
                    </li>
                  ))}
                </ol>
              </div>

              {/* Speed Table & Sanctions */}
              <div className="space-y-4">
                <div className="p-4 rounded-xl bg-[#161c2b] border border-white/10">
                  <h4 className="text-sm font-bold text-white mb-2.5">
                    Quadro de Velocidade Máximo (Ligeiro de Passageiros)
                  </h4>
                  <div className="grid grid-cols-2 gap-2 text-xs">
                    <div className="p-2.5 rounded-lg bg-[#0d121d] border border-white/6 flex justify-between">
                      <span className="text-slate-400">Dentro Localidade (DL)</span>
                      <span className="font-mono-num font-bold text-white">{activeCountry.speeds.urbanDL} km/h</span>
                    </div>
                    <div className="p-2.5 rounded-lg bg-[#0d121d] border border-white/6 flex justify-between">
                      <span className="text-slate-400">Fora Localidade (FL)</span>
                      <span className="font-mono-num font-bold text-white">{activeCountry.speeds.ruralFL} km/h</span>
                    </div>
                    <div className="p-2.5 rounded-lg bg-[#0d121d] border border-white/6 flex justify-between">
                      <span className="text-slate-400">Via Reservada (VRAM)</span>
                      <span className="font-mono-num font-bold text-white">{activeCountry.speeds.vram} km/h</span>
                    </div>
                    <div className="p-2.5 rounded-lg bg-[#0d121d] border border-white/6 flex justify-between">
                      <span className="text-slate-400">Autoestrada (AE)</span>
                      <span className="font-mono-num font-bold text-white">
                        {activeCountry.speeds.highwayAE} km/h (mín. {activeCountry.speeds.highwayMin})
                      </span>
                    </div>
                  </div>
                </div>

                <div className="p-4 rounded-xl bg-[#161c2b] border border-white/10 space-y-2 text-xs">
                  <h4 className="text-sm font-bold text-white">
                    Contraordenações, Álcool e Carta Provisória
                  </h4>
                  <div className="p-2.5 rounded-lg bg-[#0d121d] border border-white/6 text-slate-300">
                    <span className="font-semibold text-amber-300">Contraordenação Grave: </span>
                    {activeCountry.rules.sanctions.graveInhibition}
                  </div>
                  <div className="p-2.5 rounded-lg bg-[#0d121d] border border-white/6 text-slate-300">
                    <span className="font-semibold text-rose-300">Contraordenação Muito Grave: </span>
                    {activeCountry.rules.sanctions.veryGraveInhibition}
                  </div>
                  <div className="p-2.5 rounded-lg bg-[#0d121d] border border-white/6 text-slate-300">
                    <span className="font-semibold text-sky-300">Lei do Álcool: </span>
                    Limite {activeCountry.rules.alcoholLimitBlood.toFixed(1)} g/l sangue ({activeCountry.rules.alcoholLimitBreath.toFixed(2)} mg/l ar expirado). Igual ou superior a {activeCountry.rules.alcoholCrimeBlood.toFixed(1)} g/l é crime.
                  </div>
                  <div className="p-2.5 rounded-lg bg-[#0d121d] border border-white/6 text-slate-300">
                    <span className="font-semibold text-white">Carta Provisória ({activeCountry.rules.provisionalYears} anos): </span>
                    Caduca se for aplicada sanção de inibição de conduzir por contraordenação grave/muito grave ou crime.
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* TAB 4: LAYA / COOLIFY SERVER DIAGNOSTICS */}
        {tab === 'diagnostics' && (
          <div className="flex-1 overflow-y-auto p-6 space-y-5">
            <div className="rounded-xl bg-[#161c2b] border border-white/10 p-5">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                  <div className="flex items-center gap-2 text-sm font-bold text-white">
                    <Activity className="w-4 h-4 text-sky-400 shrink-0" />
                    <span>Diagnóstico de Ligação · Servidor Laya (Coolify)</span>
                  </div>
                  <p className="text-xs text-slate-400 mt-1.5 leading-relaxed max-w-2xl">
                    Executa um teste <span className="text-slate-200 font-medium">ping</span> a
                    partir do servidor da aplicação usando as credenciais atualmente configuradas (
                    <code className="font-mono-num text-sky-300">LAYA_API_URL</code> e{' '}
                    <code className="font-mono-num text-sky-300">LAYA_API_KEY</code>) para validar
                    acessibilidade, autenticação e proteção do endpoint.
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => void handleRunLayaPing()}
                  disabled={pingLoading}
                  className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-sky-500 hover:bg-sky-400 disabled:opacity-60 text-slate-950 text-xs font-bold transition-colors cursor-pointer whitespace-nowrap shrink-0"
                >
                  {pingLoading ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Activity className="w-4 h-4" />
                  )}
                  {pingLoading ? 'A testar servidor...' : 'Testar Ligação Laya (Ping)'}
                </button>
              </div>

              {pingError && (
                <div className="mt-4 rounded-lg bg-rose-500/12 border border-rose-400/35 px-4 py-3 flex items-start gap-2.5 text-xs text-rose-200">
                  <XCircle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
                  <span>{pingError}</span>
                </div>
              )}

              {pingResult && (
                <div className="mt-5 space-y-4">
                  <div
                    className={`rounded-xl p-4 border flex items-start gap-3 ${
                      pingResult.ok && pingResult.unauthBlocked !== false
                        ? 'bg-emerald-500/10 border-emerald-400/35 text-emerald-100'
                        : pingResult.ok
                          ? 'bg-amber-500/10 border-amber-400/35 text-amber-100'
                          : 'bg-rose-500/10 border-rose-400/35 text-rose-100'
                    }`}
                  >
                    {pingResult.ok && pingResult.unauthBlocked !== false ? (
                      <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0 mt-0.5" />
                    ) : pingResult.ok ? (
                      <AlertTriangle className="w-5 h-5 text-amber-400 shrink-0 mt-0.5" />
                    ) : (
                      <XCircle className="w-5 h-5 text-rose-400 shrink-0 mt-0.5" />
                    )}
                    <div className="min-w-0">
                      <div className="text-sm font-bold">{pingResult.message}</div>
                      {pingResult.detail && (
                        <p className="text-xs opacity-90 mt-1 leading-relaxed">
                          {pingResult.detail}
                        </p>
                      )}
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                    <div className="rounded-lg bg-[#0d121d] border border-white/10 p-3">
                      <div className="text-[11px] text-slate-400">Variáveis no Servidor</div>
                      <div className="text-xs font-semibold text-white mt-1">
                        {pingResult.configured ? 'LAYA_API_URL definido' : 'LAYA_API_URL em falta'}
                      </div>
                      <div className="text-[11px] text-slate-400 mt-0.5">
                        {pingResult.hasApiKey ? 'LAYA_API_KEY presente' : 'LAYA_API_KEY não definido'}
                      </div>
                    </div>

                    <div className="rounded-lg bg-[#0d121d] border border-white/10 p-3">
                      <div className="text-[11px] text-slate-400">Endpoint /health</div>
                      <div
                        className={`text-xs font-semibold font-mono-num mt-1 ${
                          pingResult.healthStatus === 200 ? 'text-emerald-300' : 'text-amber-300'
                        }`}
                      >
                        {pingResult.healthStatus !== null
                          ? `HTTP ${pingResult.healthStatus}`
                          : 'Sem resposta'}
                      </div>
                      <div className="text-[11px] text-slate-400 mt-0.5">
                        Tempo total: {pingResult.latencyMs} ms
                      </div>
                    </div>

                    <div className="rounded-lg bg-[#0d121d] border border-white/10 p-3">
                      <div className="text-[11px] text-slate-400">Autenticação /v1/systemone</div>
                      <div
                        className={`text-xs font-semibold font-mono-num mt-1 ${
                          pingResult.authStatus === 200 ? 'text-emerald-300' : 'text-rose-300'
                        }`}
                      >
                        {pingResult.authStatus !== null
                          ? `HTTP ${pingResult.authStatus}`
                          : 'Falha de ligação'}
                      </div>
                      <div className="text-[11px] text-slate-400 mt-0.5">
                        {pingResult.authStatus === 200
                          ? 'Credenciais válidas'
                          : 'Verificar URL / chave'}
                      </div>
                    </div>

                    <div className="rounded-lg bg-[#0d121d] border border-white/10 p-3">
                      <div className="text-[11px] text-slate-400">Segurança &amp; Fallback</div>
                      <div
                        className={`text-xs font-semibold mt-1 flex items-center gap-1.5 ${
                          pingResult.unauthBlocked
                            ? 'text-emerald-300'
                            : pingResult.unauthBlocked === false
                              ? 'text-amber-300'
                              : 'text-slate-300'
                        }`}
                      >
                        <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
                        {pingResult.unauthBlocked
                          ? 'Sem chave: bloqueado (401)'
                          : pingResult.unauthBlocked === false
                            ? 'Sem proteção de chave'
                            : 'Não verificado'}
                      </div>
                      <div className="text-[11px] text-slate-400 mt-0.5">
                        Fallback gemini-decision-1:{' '}
                        {pingResult.fallbackReady ? 'Ativo' : 'Indisponível'}
                      </div>
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>
        )}

        {/* Footer */}
        <div className="flex items-center justify-between gap-3 px-6 py-3.5 border-t border-white/10 bg-[#0d111a]">
          <div className="text-xs text-slate-400">
            País ativo no simulador:{' '}
            <span className="text-white font-semibold">{activeCountry.name}</span> ({activeCountry.code})
          </div>
          <div className="flex items-center gap-2">
            {tab === 'submit' && (
              <button
                type="button"
                onClick={handleSaveDraft}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 transition-colors cursor-pointer"
              >
                <Save className="w-3.5 h-3.5" />
                Submeter e Aplicar Regras
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs font-semibold rounded-lg bg-white/10 hover:bg-white/16 text-white transition-colors cursor-pointer"
            >
              Fechar
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
