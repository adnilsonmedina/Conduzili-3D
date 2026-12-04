import React, { useState } from 'react';
import { CheckCircle2, FileText, Loader2, Scale, Search, ShieldAlert, X, XCircle } from 'lucide-react';
import { getSignCatalogForCountry } from '../game/countries';
import {
  getRuleCategoryLabel,
  getSignTypesForRuleCategory,
  requestRuleCheck,
  type RuleCheckDecision,
} from '../game/decisionClient';
import type { CountryCodeConfig, SignCategory } from '../game/types';
import { CountryFlagBadge } from './CountryRulesModal';
import { TrafficSignIcon } from './TrafficSignIcon';

interface SignGuideModalProps {
  country: CountryCodeConfig;
  onClose: () => void;
}

type FilterCategory = 'Todos' | SignCategory | 'Verificar Regra';

const CATEGORIES: FilterCategory[] = [
  'Todos',
  'Perigo',
  'Proibição',
  'Obrigação',
  'Informação',
  'Verificar Regra',
];

const EXAMPLE_SCENARIOS = [
  'Posso ultrapassar um veículo junto a uma passadeira se não houver peões?',
  'Ao entrar numa rotunda tenho prioridade sobre quem já lá circula?',
  'Posso circular com máximos acesos quando vem um carro em sentido contrário?',
];

export const SignGuideModal: React.FC<SignGuideModalProps> = ({ country, onClose }) => {
  const [filter, setFilter] = useState<FilterCategory>('Todos');
  const [scenarioInput, setScenarioInput] = useState('');
  const [ruleChecking, setRuleChecking] = useState(false);
  const [ruleResult, setRuleResult] = useState<RuleCheckDecision | null>(null);
  const [ruleError, setRuleError] = useState<string | null>(null);

  const catalog = getSignCatalogForCountry(country);

  const items =
    filter === 'Todos' || filter === 'Verificar Regra'
      ? catalog
      : catalog.filter((item) => item.category === filter);

  const matchedRuleSigns = ruleResult
    ? catalog.filter((item) =>
        getSignTypesForRuleCategory(ruleResult.ruleCategory.choice).includes(item.type),
      )
    : [];

  const runRuleVerification = async (rawQuestion?: string) => {
    const q = (rawQuestion ?? scenarioInput).trim();
    if (q.length < 6) {
      setRuleError('Escreva uma situação de trânsito para verificar no Código de Estrada.');
      return;
    }
    setScenarioInput(q);
    setRuleChecking(true);
    setRuleError(null);
    try {
      const res = await requestRuleCheck(q, country);
      setRuleResult(res);
    } catch (err: unknown) {
      setRuleError(
        err instanceof Error ? err.message : 'Não foi possível verificar esta regra agora.',
      );
      setRuleResult(null);
    } finally {
      setRuleChecking(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      style={{ backgroundColor: 'rgba(7, 10, 16, 0.84)' }}
      role="dialog"
      aria-modal="true"
      aria-label={`Manual de Sinais e Regras de Trânsito — ${country.name}`}
    >
      <div className="w-full max-w-4xl max-h-[88vh] flex flex-col bg-[#111622] border border-white/12 rounded-xl shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between gap-4 px-6 py-5 border-b border-white/10">
          <div className="min-w-0">
            <div className="flex items-center gap-2.5">
              <CountryFlagBadge colors={country.flagColors} code={country.code} size="sm" />
              <span className="text-xs font-semibold text-sky-400 truncate">
                {country.manualTitle}
              </span>
            </div>
            <h2 className="font-display text-xl font-bold text-slate-100 tracking-tight mt-1">
              Manual de Sinais e Regras · {country.name}
            </h2>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {country.manualPdfUrl && (
              <a
                href={country.manualPdfUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-white/8 hover:bg-white/14 text-slate-200 transition-colors"
              >
                <FileText className="w-3.5 h-3.5" />
                PDF Oficial
              </a>
            )}
            <button
              onClick={onClose}
              className="p-2 rounded-lg text-slate-400 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
              aria-label="Fechar manual"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Category filter bar */}
        <div className="flex items-center gap-1.5 px-6 py-3 border-b border-white/10 bg-[#0d111a] overflow-x-auto">
          {CATEGORIES.map((cat) => (
            <button
              key={cat}
              onClick={() => setFilter(cat)}
              className={`px-3.5 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                filter === cat
                  ? 'bg-sky-500 text-slate-950'
                  : 'text-slate-300 hover:bg-white/8 hover:text-white'
              }`}
            >
              {cat}
            </button>
          ))}
        </div>

        {/* Sign Grid OR Interactive Traffic Code Scenario Verifier */}
        <div className="flex-1 overflow-y-auto p-6">
          {filter === 'Verificar Regra' ? (
            <div className="space-y-5">
              <div className="rounded-xl bg-[#161c2b] border border-white/10 p-4">
                <div className="flex items-center gap-2 text-sm font-semibold text-white">
                  <Scale className="w-4 h-4 text-sky-400 shrink-0" />
                  <span>Verificador em Tempo Real · Código de Estrada ({country.name})</span>
                </div>
                <p className="text-xs text-slate-400 mt-1">
                  Descreva uma manobra ou dúvida rodoviária para obter uma decisão calibrada
                  (permitido ou proibido, gravidade legal e sinais aplicáveis).
                </p>

                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    void runRuleVerification();
                  }}
                  className="mt-3 flex flex-col sm:flex-row gap-2"
                >
                  <input
                    type="text"
                    value={scenarioInput}
                    onChange={(e) => setScenarioInput(e.target.value)}
                    placeholder="Ex.: Posso parar no interior de uma rotunda para deixar um passageiro?"
                    maxLength={320}
                    className="flex-1 px-3.5 py-2 rounded-lg bg-[#0c111b] border border-white/15 text-sm text-white placeholder:text-slate-500 focus:border-sky-400 focus:outline-none"
                  />
                  <button
                    type="submit"
                    disabled={ruleChecking}
                    className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-lg bg-sky-500 hover:bg-sky-400 disabled:opacity-60 text-slate-950 text-xs font-bold transition-colors cursor-pointer whitespace-nowrap"
                  >
                    {ruleChecking ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <Search className="w-4 h-4" />
                    )}
                    Verificar Regra
                  </button>
                </form>

                <div className="mt-3 flex flex-wrap gap-1.5">
                  {EXAMPLE_SCENARIOS.map((example) => (
                    <button
                      key={example}
                      type="button"
                      onClick={() => void runRuleVerification(example)}
                      className="text-left text-[11px] px-2.5 py-1 rounded-md bg-white/[0.05] hover:bg-white/[0.11] border border-white/10 text-slate-300 hover:text-white transition-colors cursor-pointer"
                    >
                      {example}
                    </button>
                  ))}
                </div>

                {ruleError && (
                  <div className="mt-3 rounded-lg bg-rose-500/12 border border-rose-400/30 px-3 py-2 text-xs text-rose-200">
                    {ruleError}
                  </div>
                )}
              </div>

              {ruleResult && (
                <div className="space-y-4">
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div
                      className={`rounded-xl p-4 border ${
                        ruleResult.maneuverAllowed.yes
                          ? 'bg-emerald-500/10 border-emerald-400/35'
                          : 'bg-rose-500/10 border-rose-400/35'
                      }`}
                    >
                      <div className="text-[11px] text-slate-400">Decisão Calibrada</div>
                      <div className="flex items-center gap-2 mt-1">
                        {ruleResult.maneuverAllowed.yes ? (
                          <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0" />
                        ) : (
                          <XCircle className="w-5 h-5 text-rose-400 shrink-0" />
                        )}
                        <span
                          className={`font-display text-lg font-bold ${
                            ruleResult.maneuverAllowed.yes ? 'text-emerald-300' : 'text-rose-300'
                          }`}
                        >
                          {ruleResult.maneuverAllowed.yes ? 'Permitido' : 'Proibido'}
                        </span>
                      </div>
                      <div className="text-[11px] font-mono-num text-slate-300 mt-1">
                        Confiança: {Math.round(ruleResult.maneuverAllowed.confidence * 100)}%
                      </div>
                    </div>

                    <div className="rounded-xl p-4 bg-[#161c2b] border border-white/10">
                      <div className="text-[11px] text-slate-400">Enquadramento Legal</div>
                      <div className="flex items-center gap-2 mt-1">
                        <ShieldAlert
                          className={`w-5 h-5 shrink-0 ${
                            ruleResult.legalRisk.normalized >= 0.65
                              ? 'text-rose-400'
                              : ruleResult.legalRisk.normalized >= 0.3
                                ? 'text-amber-300'
                                : 'text-emerald-400'
                          }`}
                        />
                        <span className="text-sm font-semibold text-white">
                          {ruleResult.legalRisk.topLabel}
                        </span>
                      </div>
                      <div className="text-[11px] text-slate-400 mt-1">
                        {ruleResult.engine === 'laya-verified'
                          ? 'Motor Laya · Dupla Verificação'
                          : ruleResult.engine === 'laya'
                            ? 'Motor Laya'
                            : 'Motor Sistema 1'}
                      </div>
                    </div>

                    <div className="rounded-xl p-4 bg-[#161c2b] border border-white/10">
                      <div className="text-[11px] text-slate-400">Área do Código de Estrada</div>
                      <div className="text-sm font-semibold text-sky-300 mt-1.5">
                        {getRuleCategoryLabel(ruleResult.ruleCategory.choice)}
                      </div>
                      <div className="text-[11px] font-mono-num text-slate-400 mt-1">
                        Relevância: {Math.round(ruleResult.ruleCategory.confidence * 100)}%
                      </div>
                    </div>
                  </div>

                  {ruleResult.legalBasis && (
                    <div className="rounded-xl bg-sky-500/[0.08] border border-sky-400/25 px-4 py-3 text-xs text-slate-200 leading-relaxed">
                      <span className="font-semibold text-sky-300">Fundamento no Código de Estrada: </span>
                      {ruleResult.legalBasis}
                    </div>
                  )}

                  {matchedRuleSigns.length > 0 && (
                    <div>
                      <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-400 mb-3">
                        Sinais e Regras Relacionados ({country.name})
                      </h3>
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                        {matchedRuleSigns.map((item) => (
                          <div
                            key={item.type}
                            className="flex items-start gap-3.5 p-3.5 rounded-lg bg-[#161c2b] border border-sky-400/20"
                          >
                            <div className="shrink-0 pt-0.5">
                              <TrafficSignIcon
                                type={item.type}
                                size={48}
                                stopText={country.stopText}
                              />
                            </div>
                            <div className="min-w-0 flex-1">
                              <div className="text-xs text-sky-400 font-semibold">
                                {item.category}
                              </div>
                              <h4 className="text-sm font-semibold text-slate-100 mt-0.5">
                                {item.title}
                              </h4>
                              <p className="text-xs text-slate-300 leading-relaxed mt-1">
                                {item.rule}
                              </p>
                              <p className="text-xs text-amber-300/90 mt-1.5">
                                {item.penaltySummary}
                              </p>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {items.map((item) => (
                <div
                  key={item.type}
                  className="flex items-start gap-4 p-4 rounded-lg bg-[#161c2b] border border-white/8"
                >
                  <div className="shrink-0 pt-0.5">
                    <TrafficSignIcon type={item.type} size={52} stopText={country.stopText} />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2 text-xs text-slate-400">
                      <span className="text-sky-400 font-semibold">{item.category}</span>
                    </div>
                    <h3 className="text-sm font-semibold text-slate-100 mt-1">{item.title}</h3>
                    <p className="text-xs text-slate-300 leading-relaxed mt-1.5">{item.rule}</p>
                    <p className="text-xs text-amber-300/90 mt-2">{item.penaltySummary}</p>
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* Country-Specific Key Rules Evaluated */}
          <div className="mt-6 pt-5 border-t border-white/10">
            <h3 className="text-sm font-semibold text-slate-100">
              Regras Essenciais Avaliadas ({country.name})
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mt-3 text-xs text-slate-300">
              <div className="p-3.5 rounded-lg bg-[#161c2b] border border-white/8">
                <div className="font-semibold text-slate-100">Iluminação (Tecla L)</div>
                <p className="mt-1 leading-relaxed text-slate-400">
                  Médios obrigatórios ao anoitecer e no sinal de Obrigação de Luzes de Cruzamento. Usar máximos a encadear outros veículos é Contraordenação Muito Grave.
                </p>
              </div>
              <div className="p-3.5 rounded-lg bg-[#161c2b] border border-white/8">
                <div className="font-semibold text-slate-100">Sinais Sonoros (Tecla B / H)</div>
                <p className="mt-1 leading-relaxed text-slate-400">
                  Proibido buzinar nas zonas de Proibição de Sinais Sonoros e à noite dentro das localidades (substituir por luzes). De dia, apenas perigo iminente.
                </p>
              </div>
              <div className="p-3.5 rounded-lg bg-[#161c2b] border border-white/8">
                <div className="font-semibold text-slate-100">Quadro de Velocidades</div>
                <p className="mt-1 leading-relaxed text-slate-400">
                  DL: {country.speeds.urbanDL} km/h · FL: {country.speeds.ruralFL} km/h · VRAM: {country.speeds.vram} km/h · AE: {country.speeds.highwayAE} km/h (mín. {country.speeds.highwayMin} km/h).
                </p>
              </div>
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="flex items-center justify-end px-6 py-4 border-t border-white/10 bg-[#0d111a]">
          <button
            onClick={onClose}
            className="px-5 py-2 text-sm font-semibold rounded-lg bg-sky-500 text-slate-950 hover:bg-sky-400 transition-colors cursor-pointer whitespace-nowrap"
          >
            Entendido
          </button>
        </div>
      </div>
    </div>
  );
};
