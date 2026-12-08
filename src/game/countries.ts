import type { CountryCodeConfig, CountrySignRule, SignCatalogItem, SignType } from './types';

export const CV_OFFICIAL_PDF_URL = '/assets/aistudio/Manual_C_digo_Estrada_C_8397a7b1.pdf';

const STORAGE_KEY = 'viareal_cplp_countries_v1';
const ACTIVE_COUNTRY_KEY = 'viareal_active_country_v1';

export const ALL_SIGN_TYPES: SignType[] = [
  'STOP',
  'YIELD',
  'PRIORITY_ROAD',
  'ROUNDABOUT',
  'ROUNDABOUT_AHEAD',
  'CROSSROAD',
  'T_JUNCTION_RIGHT',
  'T_JUNCTION_LEFT',
  'CURVE_RIGHT',
  'CURVE_LEFT',
  'CURVE_S',
  'SPEED_30',
  'SPEED_40',
  'SPEED_50',
  'SPEED_60',
  'SPEED_80',
  'SPEED_90',
  'SPEED_100',
  'NO_OVERTAKE',
  'END_NO_OVERTAKE',
  'PEDESTRIAN_CROSSING',
  'SCHOOL_ZONE',
  'ROADWORKS',
  'NO_HORN',
  'MANDATORY_LIGHTS',
  'NO_STOP_PARK',
  'PARKING_END',
];

const CV_SIGNS: Record<SignType, CountrySignRule> = {
  STOP: {
    code: 'B23',
    title: 'Paragem obrigatória na interseção (STOP)',
    category: 'Proibição',
    rule: 'Perante o sinal de paragem obrigatória (STOP), o condutor tem de parar obrigatoriamente antes da linha transversal contínua e ceder passagem a todos os veículos, com ou sem motor, pela esquerda e pela direita.',
    penaltySummary: 'Contraordenação Muito Grave (-18 pts · Coima + Inibição 2 meses a 2 anos).',
  },
  YIELD: {
    code: 'A33a',
    title: 'Aproximação de Estrada com Prioridade (Cedência)',
    category: 'Perigo',
    rule: 'Indica que deve abrandar junto à linha transversal descontínua e ceder passagem a todos os veículos que circulam na via com prioridade ou no interior da rotunda.',
    penaltySummary: 'Contraordenação Grave (-12 pts · Coima + Inibição 1 mês a 1 ano).',
  },
  PRIORITY_ROAD: {
    code: 'D14',
    title: 'Estrada com Prioridade',
    category: 'Informação',
    rule: 'Indica que o condutor tem prioridade de passagem nos sucessivos cruzamentos e entroncamentos até ao sinal de Fim de Estrada com Prioridade. É proibido estacionar nesta via.',
    penaltySummary: 'Mantém prioridade nos cruzamentos seguintes; estacionamento proibido.',
  },
  ROUNDABOUT: {
    code: 'C4',
    title: 'Rotunda (Sentido Giratório Obrigatório)',
    category: 'Obrigação',
    rule: 'Ao entrar na rotunda deve ceder passagem a todos os veículos que nela circulam, contornar a placa central pela direita (anti-horário), não parar/estacionar e ligar pisca direito (E) ao sair.',
    penaltySummary: 'Contraordenação Grave (-12 pts) em contramão ou corte de prioridade; Leve (-4 pts) sem pisca.',
  },
  ROUNDABOUT_AHEAD: {
    code: 'A24a',
    title: 'Interseção com Sentido Giratório',
    category: 'Perigo',
    rule: 'Ao avistar qualquer sinal de perigo, deve circular com velocidade especialmente moderada (≤ 35 km/h) preparando a cedência de passagem na entrada da rotunda.',
    penaltySummary: 'Contraordenação Grave (-8 pts) se exceder a velocidade segura na rotunda.',
  },
  CROSSROAD: {
    code: 'A30',
    title: 'Cruzamento ou Entroncamento (Regra da Direita)',
    category: 'Perigo',
    rule: 'Nos cruzamentos e entroncamentos sem sinalização de prioridade, deve ceder passagem aos veículos motorizados que se apresentem pela DIREITA. É proibido ultrapassar no cruzamento.',
    penaltySummary: 'Contraordenação Grave (-12 pts) por não ceder prioridade ou ultrapassar no cruzamento.',
  },
  T_JUNCTION_RIGHT: {
    code: 'A32b',
    title: 'Entroncamento à Direita',
    category: 'Perigo',
    rule: 'Aproximação de entroncamento pela direita. Circular com velocidade especialmente moderada, respeitar a regra da prioridade à direita se sem sinal e não ultrapassar.',
    penaltySummary: 'Contraordenação Grave (-12 pts) se não ceder passagem ao veículo motorizado da direita.',
  },
  T_JUNCTION_LEFT: {
    code: 'A32a',
    title: 'Entroncamento à Esquerda',
    category: 'Perigo',
    rule: 'Aproximação de entroncamento pela esquerda. Modere a velocidade, vigie veículos em incorporação e não efetue ultrapassagens nem paragens a menos de 5 m.',
    penaltySummary: 'Contraordenação Grave (-8 pts) por velocidade excessiva ou ultrapassagem no entroncamento.',
  },
  CURVE_RIGHT: {
    code: 'A1a',
    title: 'Curva Perigosa à Direita',
    category: 'Perigo',
    rule: 'Indica a aproximação de curva perigosa à direita. Reduza a velocidade antes de entrar na curva, mantenha-se rigorosamente à direita da faixa e não ultrapasse em curvas de visibilidade reduzida.',
    penaltySummary: 'Contraordenação Grave (-12 pts) se invadir a contramão ou circular em excesso de velocidade em curva.',
  },
  CURVE_LEFT: {
    code: 'A1b',
    title: 'Curva Perigosa à Esquerda',
    category: 'Perigo',
    rule: 'Indica a aproximação de curva perigosa à esquerda. Modere a velocidade preventivamente antes do ponto de viragem, acompanhe a trajetória na sua faixa e evite travagens bruscas no ápice.',
    penaltySummary: 'Contraordenação Grave (-12 pts) se cortar a curva invadindo a via contrária.',
  },
  CURVE_S: {
    code: 'A1c',
    title: 'Curva e Contracurva (Sucessão de Curvas)',
    category: 'Perigo',
    rule: 'Indica sucessão de curvas perigosas em sentidos opostos. Reduza a velocidade, mantenha direção progressiva e nunca ultrapasse nem pise a linha longitudinal divisória.',
    penaltySummary: 'Contraordenação Grave (-12 pts) por velocidade excessiva ou invasão de faixa contrária em curvas sucessivas.',
  },
  SPEED_30: {
    code: 'B13 (30)',
    title: 'Proibição de exceder 30 km/h',
    category: 'Proibição',
    rule: 'Limite máximo de 30 km/h aplicável em zonas escolares e áreas de circulação pedonal sensível.',
    penaltySummary: 'Contraordenação Grave (-8 pts) por excesso de velocidade.',
  },
  SPEED_40: {
    code: 'B13 (40)',
    title: 'Proibição de exceder 40 km/h',
    category: 'Proibição',
    rule: 'Limite máximo de 40 km/h em zonas de trabalhos na via ou troços urbanos condicionados.',
    penaltySummary: 'Contraordenação Grave (-8 pts) por excesso de velocidade.',
  },
  SPEED_50: {
    code: 'B13 (50)',
    title: 'Proibição de exceder 50 km/h (Dentro da Localidade)',
    category: 'Proibição',
    rule: 'Segundo o Quadro de Velocidades de Cabo Verde, o limite geral para automóveis ligeiros Dentro da Localidade (DL) é 50 km/h.',
    penaltySummary: 'Contraordenação Grave (-8 pts) se exceder 50 km/h.',
  },
  SPEED_60: {
    code: 'B13 (60)',
    title: 'Proibição de exceder 60 km/h',
    category: 'Proibição',
    rule: 'Velocidade máxima de 60 km/h em troços interurbanos com visibilidade condicionada ou aproximação de localidades.',
    penaltySummary: 'Contraordenação Grave (-8 pts) se exceder 60 km/h.',
  },
  SPEED_80: {
    code: 'B13 (80)',
    title: 'Proibição de exceder 80 km/h',
    category: 'Proibição',
    rule: 'Limite máximo de 80 km/h para ligeiros de mercadorias/pesados fora das localidades ou troços sinalizados.',
    penaltySummary: 'Contraordenação Grave (-8 pts) se exceder 80 km/h.',
  },
  SPEED_90: {
    code: 'B13 (90)',
    title: 'Proibição de exceder 90 km/h (Fora da Localidade)',
    category: 'Proibição',
    rule: 'Segundo o Quadro de Velocidades de Cabo Verde, o limite máximo para automóveis ligeiros de passageiros Fora da Localidade (FL) é 90 km/h.',
    penaltySummary: 'Contraordenação Grave (-8 pts) se exceder 90 km/h.',
  },
  SPEED_100: {
    code: 'B13 (100)',
    title: 'Proibição de exceder 100 km/h (VRAM)',
    category: 'Proibição',
    rule: 'Limite máximo de 100 km/h nas Vias Reservadas a Automóveis e Motociclos (VRAM) segundo o Código de Estrada de Cabo Verde.',
    penaltySummary: 'Contraordenação Grave (-8 pts) se exceder 100 km/h.',
  },
  NO_OVERTAKE: {
    code: 'B14a',
    title: 'Proibição de Ultrapassar',
    category: 'Proibição',
    rule: 'Proibido ultrapassar veículos a motor e proibido pisar ou transpor a linha longitudinal contínua até ao sinal de Fim da Proibição de Ultrapassar.',
    penaltySummary: 'Contraordenação Grave (-12 pts · Coima + Inibição 1 mês a 1 ano).',
  },
  END_NO_OVERTAKE: {
    code: 'B25c',
    title: 'Fim da Proibição de Ultrapassar',
    category: 'Proibição',
    rule: 'Termina a proibição de ultrapassar. A ultrapassagem faz-se pela esquerda com pisca esquerdo prévio (Q), retomando a direita com pisca (E) logo que seguro.',
    penaltySummary: 'Falta Leve (-4 pts) se mudar de via sem sinalizar previamente com pisca.',
  },
  PEDESTRIAN_CROSSING: {
    code: 'D19b',
    title: 'Passagem para Peões (Passadeira)',
    category: 'Informação',
    rule: 'Abrande e ceda sempre passagem aos peões que estejam a atravessar. Proibido ultrapassar na passadeira e proibido parar ou estacionar a menos de 5 m antes.',
    penaltySummary: 'Contraordenação Grave (-12 pts · Coima + Inibição 1 mês a 1 ano) por não ceder passagem ao peão.',
  },
  SCHOOL_ZONE: {
    code: 'A14',
    title: 'Crianças (Zona Escolar)',
    category: 'Perigo',
    rule: 'Sinal de perigo indicando local frequentado por crianças. Circular com velocidade especialmente moderada (≤ 30 km/h) e atenção redobrada.',
    penaltySummary: 'Contraordenação Grave (-8 pts) se exceder 30 km/h na zona escolar.',
  },
  ROADWORKS: {
    code: 'A23',
    title: 'Trabalhos na Via (Sinal Temporário)',
    category: 'Perigo',
    rule: 'Sinalização temporária de fundo amarelo (2.º nível na hierarquia). Reduzir para ≤ 40 km/h; numa via parcialmente obstruída, deve ceder passagem quem tiver de contornar o obstáculo.',
    penaltySummary: 'Contraordenação Grave (-8 pts) por excesso de velocidade ou derrube de sinalização.',
  },
  NO_HORN: {
    code: 'B20',
    title: 'Proibição de Sinais Sonoros (Buzina)',
    category: 'Proibição',
    rule: 'Proibido usar a buzina nesta zona. Segundo o Código de Estrada CV, de noite dentro das localidades é sempre proibido usar sinais sonoros, devendo usar sinais luminosos.',
    penaltySummary: 'Falta Leve (-4 pts) por utilização indevida ou proibida de sinais sonoros.',
  },
  MANDATORY_LIGHTS: {
    code: 'C-Médios',
    title: 'Obrigação de Luzes de Cruzamento (Médios)',
    category: 'Obrigação',
    rule: 'Obrigatório circular com as luzes de cruzamento (médios — tecla L) acesas (iluminam 30 m sem encadear). Usar máximos a encadear trânsito contrário é Contraordenação Muito Grave!',
    penaltySummary: 'Grave (-10 pts) sem médios; Muito Grave (-18 pts) por encadeamento com máximos.',
  },
  NO_STOP_PARK: {
    code: 'B16',
    title: 'Paragem e Estacionamento Proibidos',
    category: 'Proibição',
    rule: 'Proibido parar ou estacionar (também indicado por linha amarela contínua junto ao passeio). Proibido ainda em rotundas, pontes, túneis e a < 5 m de cruzamentos/passadeiras.',
    penaltySummary: 'Falta Leve (-4 pts) a Grave (-8 pts) por paragem/estacionamento em local proibido.',
  },
  PARKING_END: {
    code: 'D1',
    title: 'Estacionamento Autorizado (Meta de Exame)',
    category: 'Informação',
    rule: 'Sinalize à direita (E), encoste junto à berma na baía azul de estacionamento autorizado e imobilize totalmente o veículo para encerrar o exame.',
    penaltySummary: 'Conclui a avaliação prática com relatório completo.',
  },
};

function cloneSignsWithOverrides(
  base: Record<SignType, CountrySignRule>,
  overrides: Partial<Record<SignType, Partial<CountrySignRule>>>
): Record<SignType, CountrySignRule> {
  const result = {} as Record<SignType, CountrySignRule>;
  for (const key of ALL_SIGN_TYPES) {
    result[key] = { ...base[key], ...(overrides[key] ?? {}) };
  }
  return result;
}

export const DEFAULT_COUNTRIES: CountryCodeConfig[] = [
  {
    id: 'cv',
    code: 'CV',
    name: 'Cabo Verde',
    flagColors: ['#003893', '#ffffff', '#cf2027'],
    manualTitle: 'Manual de Código de Estrada de Cabo Verde (Anexado)',
    manualNotes:
      'Configuração oficial extraída integralmente do Manual de Código de Estrada CV anexado: sinalização rodoviária, Quadro de Velocidades (DL 50 · FL 90 · VRAM 100 · AE 120), Lei do Álcool (0,5 g/l; crime ≥ 1,2 g/l), Hierarquia de 6 níveis, Regras de Iluminação/Buzina e Contraordenações Grave e Muito Grave.',
    manualPdfUrl: CV_OFFICIAL_PDF_URL,
    speechLang: 'pt-PT',
    drivingSide: 'right',
    stopText: 'STOP',
    localityNames: {
      start: 'Praia',
      mid: 'Assomada',
      end: 'Pedra Badejo',
    },
    speeds: {
      urbanDL: 50,
      ruralFL: 90,
      vram: 100,
      highwayAE: 120,
      highwayMin: 40,
      schoolZone: 30,
      roadworks: 40,
      urbanSecondary: 60,
      roundaboutMax: 35,
    },
    rules: {
      alcoholLimitBlood: 0.5,
      alcoholLimitBreath: 0.4,
      alcoholCrimeBlood: 1.2,
      provisionalYears: 3,
      hornForbiddenNightUrban: true,
      hornForbiddenUrbanDayUnlessDanger: true,
      dippedBeamsRequiredAtDusk: true,
      highBeamsDazzleIsVeryGrave: true,
      noOvertakeAtCrosswalksAndJunctions: true,
      noStopInRoundabout: true,
      priorityRightUnsignalized: true,
      yieldToRoundaboutTraffic: true,
      parkingMinDistCrosswalkM: 5,
      parkingMinDistJunctionM: 5,
      parkingMinDistTrafficLightM: 20,
      triangleMinDistM: 30,
      reducedVisibilityM: 50,
      passScore: 70,
      penalties: {
        minor: 4,
        medium: 8,
        grave: 12,
        veryGrave: 18,
      },
      sanctions: {
        graveInhibition: 'Coima + Inibição de conduzir (1 mês a 1 ano)',
        veryGraveInhibition: 'Coima + Inibição de conduzir (2 meses a 2 anos)',
      },
    },
    hierarchy: [
      '1.º Agente Regulador do Trânsito (prevalece sobre todos os sinais e regras)',
      '2.º Sinais Temporários (ex.: Trabalhos na Via de fundo amarelo)',
      '3.º Sinais Luminosos (Semáforos tricolores e intermitentes)',
      '4.º Sinais Verticais (Perigo, Proibição, Obrigação e Informação)',
      '5.º Marcas Rodoviárias (Linhas contínuas, descontínuas, mistas e passadeiras)',
      '6.º Regras Gerais de Trânsito (Circular pela direita e prioridade à direita)',
    ],
    signs: CV_SIGNS,
  },
  {
    id: 'pt',
    code: 'PT',
    name: 'Portugal',
    flagColors: ['#046a38', '#da291c', '#ffcd00'],
    manualTitle: 'Código da Estrada de Portugal (IMT)',
    manualNotes:
      'Regulamento de Sinalização do Trânsito de Portugal: sinalização vertical e marcas rodoviárias, DL 50 km/h, FL 90 km/h, VRAM 100 km/h, AE 120 km/h (mín. 50 km/h), taxa de álcool 0,5 g/l (0,2 g/l recém-encartado).',
    speechLang: 'pt-PT',
    drivingSide: 'right',
    stopText: 'STOP',
    localityNames: {
      start: 'Lisboa',
      mid: 'Évora',
      end: 'Coimbra',
    },
    speeds: {
      urbanDL: 50,
      ruralFL: 90,
      vram: 100,
      highwayAE: 120,
      highwayMin: 50,
      schoolZone: 30,
      roadworks: 40,
      urbanSecondary: 60,
      roundaboutMax: 35,
    },
    rules: {
      alcoholLimitBlood: 0.5,
      alcoholLimitBreath: 0.25,
      alcoholCrimeBlood: 1.2,
      provisionalYears: 3,
      hornForbiddenNightUrban: true,
      hornForbiddenUrbanDayUnlessDanger: true,
      dippedBeamsRequiredAtDusk: true,
      highBeamsDazzleIsVeryGrave: true,
      noOvertakeAtCrosswalksAndJunctions: true,
      noStopInRoundabout: true,
      priorityRightUnsignalized: true,
      yieldToRoundaboutTraffic: true,
      parkingMinDistCrosswalkM: 5,
      parkingMinDistJunctionM: 5,
      parkingMinDistTrafficLightM: 20,
      triangleMinDistM: 30,
      reducedVisibilityM: 50,
      passScore: 70,
      penalties: {
        minor: 4,
        medium: 8,
        grave: 12,
        veryGrave: 18,
      },
      sanctions: {
        graveInhibition: 'Coima + Inibição 1 mês a 1 ano (-2 pts carta)',
        veryGraveInhibition: 'Coima + Inibição 2 meses a 2 anos (-4 pts carta)',
      },
    },
    hierarchy: [
      '1.º Ordens dos Agentes Reguladores de Trânsito',
      '2.º Sinalização Temporária',
      '3.º Sinalização Luminosa (Semáforos)',
      '4.º Sinalização Vertical',
      '5.º Marcas Rodoviárias',
      '6.º Regras Gerais do Código da Estrada',
    ],
    signs: cloneSignsWithOverrides(CV_SIGNS, {
      STOP: { code: 'B2', category: 'Obrigação' },
      YIELD: { code: 'B1', category: 'Obrigação', title: 'Cedência de Passagem' },
      PRIORITY_ROAD: { code: 'B3', category: 'Informação' },
      ROUNDABOUT: { code: 'D4', category: 'Obrigação' },
      ROUNDABOUT_AHEAD: { code: 'A27', category: 'Perigo' },
      CROSSROAD: { code: 'A24', category: 'Perigo' },
      T_JUNCTION_RIGHT: { code: 'A25a', category: 'Perigo' },
      T_JUNCTION_LEFT: { code: 'A25b', category: 'Perigo' },
      SPEED_30: { code: 'C13 (30)' },
      SPEED_40: { code: 'C13 (40)' },
      SPEED_50: { code: 'C13 (50)' },
      SPEED_60: { code: 'C13 (60)' },
      SPEED_80: { code: 'C13 (80)' },
      SPEED_90: { code: 'C13 (90)' },
      SPEED_100: { code: 'C13 (100)' },
      NO_OVERTAKE: { code: 'C14a' },
      END_NO_OVERTAKE: { code: 'C20b' },
      PEDESTRIAN_CROSSING: { code: 'H7' },
      SCHOOL_ZONE: { code: 'A16b' },
      NO_HORN: { code: 'C18' },
      MANDATORY_LIGHTS: { code: 'D16' },
      NO_STOP_PARK: { code: 'C16' },
      PARKING_END: { code: 'H1a' },
    }),
  },
  {
    id: 'br',
    code: 'BR',
    name: 'Brasil',
    flagColors: ['#009739', '#fedd00', '#012169'],
    manualTitle: 'Código de Trânsito Brasileiro (CTB · CONTRAN)',
    manualNotes:
      'Normas do CTB: sinalização de regulamentação, advertência e indicação, placa PARE, vias arteriais 60 km/h, rodovias pista simples 100 km/h (ou 80/90 sinalizado), Lei Seca tolerância zero (0,0 g/l) e PPD de 1 ano.',
    speechLang: 'pt-BR',
    drivingSide: 'right',
    stopText: 'PARE',
    localityNames: {
      start: 'Avenida Paulista',
      mid: 'Rodovia Estadual',
      end: 'Centro Urbano',
    },
    speeds: {
      urbanDL: 60,
      ruralFL: 100,
      vram: 100,
      highwayAE: 110,
      highwayMin: 55,
      schoolZone: 30,
      roadworks: 40,
      urbanSecondary: 60,
      roundaboutMax: 35,
    },
    rules: {
      alcoholLimitBlood: 0.0,
      alcoholLimitBreath: 0.0,
      alcoholCrimeBlood: 0.6,
      provisionalYears: 1,
      hornForbiddenNightUrban: true,
      hornForbiddenUrbanDayUnlessDanger: true,
      dippedBeamsRequiredAtDusk: true,
      highBeamsDazzleIsVeryGrave: true,
      noOvertakeAtCrosswalksAndJunctions: true,
      noStopInRoundabout: true,
      priorityRightUnsignalized: true,
      yieldToRoundaboutTraffic: true,
      parkingMinDistCrosswalkM: 5,
      parkingMinDistJunctionM: 5,
      parkingMinDistTrafficLightM: 15,
      triangleMinDistM: 30,
      reducedVisibilityM: 50,
      passScore: 70,
      penalties: {
        minor: 4,
        medium: 8,
        grave: 12,
        veryGrave: 18,
      },
      sanctions: {
        graveInhibition: 'Infração Grave (5 pontos na CNH + Multa)',
        veryGraveInhibition: 'Infração Gravíssima (7 pontos na CNH + Multa)',
      },
    },
    hierarchy: [
      '1.º Ordens do Agente de Trânsito (prevalecem sobre sinais e normas)',
      '2.º Indicações do Semáforo sobre os demais sinais',
      '3.º Sinais de Trânsito (Verticais e Horizontais) sobre as normas gerais',
      '4.º Normas Gerais de Circulação e Conduta do CTB',
    ],
    signs: cloneSignsWithOverrides(CV_SIGNS, {
      STOP: {
        code: 'R-1',
        title: 'Parada Obrigatória (PARE)',
        rule: 'Sinal de Parada Obrigatória (PARE): imobilize completamente o veículo antes da linha de retenção e dê preferência a todos os veículos e pedestres.',
        penaltySummary: 'Infração Gravíssima (-18 pts · 7 pontos na CNH).',
      },
      YIELD: { code: 'R-2', title: 'Dê a Preferência', category: 'Obrigação' },
      PRIORITY_ROAD: { code: 'A-10', title: 'Via Preferencial' },
      ROUNDABOUT: { code: 'R-33', title: 'Sentido de Circulação na Rotatória' },
      ROUNDABOUT_AHEAD: { code: 'A-12', title: 'Interseção em Círculo (Rotatória)' },
      CROSSROAD: { code: 'A-6', title: 'Cruzamento de Vias (Preferência à Direita)' },
      T_JUNCTION_RIGHT: { code: 'A-7b', title: 'Via Lateral à Direita' },
      T_JUNCTION_LEFT: { code: 'A-7a', title: 'Via Lateral à Esquerda' },
      SPEED_30: { code: 'R-19 (30)', title: 'Velocidade Máxima Permitida 30 km/h' },
      SPEED_40: { code: 'R-19 (40)', title: 'Velocidade Máxima Permitida 40 km/h' },
      SPEED_50: { code: 'R-19 (50)', title: 'Velocidade Máxima Permitida 50 km/h' },
      SPEED_60: { code: 'R-19 (60)', title: 'Velocidade Máxima Permitida 60 km/h (Via Arterial)' },
      SPEED_80: { code: 'R-19 (80)', title: 'Velocidade Máxima Permitida 80 km/h' },
      SPEED_90: { code: 'R-19 (90)', title: 'Velocidade Máxima Permitida 90 km/h' },
      SPEED_100: { code: 'R-19 (100)', title: 'Velocidade Máxima Permitida 100 km/h (Rodovia)' },
      NO_OVERTAKE: { code: 'R-7', title: 'Proibido Ultrapassar' },
      END_NO_OVERTAKE: { code: 'R-7 Fim', title: 'Fim de Proibição de Ultrapassar' },
      PEDESTRIAN_CROSSING: { code: 'A-32b', title: 'Passagem Sinalizada de Pedestres' },
      SCHOOL_ZONE: { code: 'A-33a', title: 'Área Escolar' },
      ROADWORKS: { code: 'A-24', title: 'Obras na Pista' },
      NO_HORN: { code: 'R-20', title: 'Proibido Acionar Buzina ou Sinal Sonoro' },
      MANDATORY_LIGHTS: { code: 'CTB Art. 40', title: 'Uso Obrigatório de Farol Baixo' },
      NO_STOP_PARK: { code: 'R-6c', title: 'Proibido Parar e Estacionar' },
      PARKING_END: { code: 'R-6b', title: 'Estacionamento Regulamentado (Meta)' },
    }),
  },
  {
    id: 'ao',
    code: 'AO',
    name: 'Angola',
    flagColors: ['#cc092f', '#000000', '#ffcb00'],
    manualTitle: 'Código de Estrada de Angola',
    manualNotes:
      'Normas rodoviárias de Angola: velocidade urbana 60 km/h, fora das localidades 90 km/h, autoestrada 120 km/h, prioridade à direita e taxa máxima de álcool 0,6 g/l.',
    speechLang: 'pt-PT',
    drivingSide: 'right',
    stopText: 'STOP',
    localityNames: {
      start: 'Luanda',
      mid: 'Estrada Nacional EN100',
      end: 'Benguela',
    },
    speeds: {
      urbanDL: 60,
      ruralFL: 90,
      vram: 100,
      highwayAE: 120,
      highwayMin: 40,
      schoolZone: 30,
      roadworks: 40,
      urbanSecondary: 60,
      roundaboutMax: 35,
    },
    rules: {
      alcoholLimitBlood: 0.6,
      alcoholLimitBreath: 0.3,
      alcoholCrimeBlood: 1.2,
      provisionalYears: 2,
      hornForbiddenNightUrban: true,
      hornForbiddenUrbanDayUnlessDanger: true,
      dippedBeamsRequiredAtDusk: true,
      highBeamsDazzleIsVeryGrave: true,
      noOvertakeAtCrosswalksAndJunctions: true,
      noStopInRoundabout: true,
      priorityRightUnsignalized: true,
      yieldToRoundaboutTraffic: true,
      parkingMinDistCrosswalkM: 5,
      parkingMinDistJunctionM: 5,
      parkingMinDistTrafficLightM: 20,
      triangleMinDistM: 30,
      reducedVisibilityM: 50,
      passScore: 70,
      penalties: { minor: 4, medium: 8, grave: 12, veryGrave: 18 },
      sanctions: {
        graveInhibition: 'Multa + Inibição de conduzir (1 a 12 meses)',
        veryGraveInhibition: 'Multa + Inibição de conduzir (2 a 24 meses)',
      },
    },
    hierarchy: [
      '1.º Agentes Reguladores de Trânsito',
      '2.º Sinais Temporários',
      '3.º Sinais Luminosos',
      '4.º Sinais Verticais',
      '5.º Marcas Rodoviárias',
      '6.º Regras Gerais do Código de Estrada',
    ],
    signs: cloneSignsWithOverrides(CV_SIGNS, {
      SPEED_60: {
        code: 'C13 (60)',
        title: 'Velocidade Máxima 60 km/h (Dentro da Localidade)',
        rule: 'Limite urbano padrão em Angola de 60 km/h dentro das localidades para automóveis ligeiros.',
      },
    }),
  },
  {
    id: 'mz',
    code: 'MZ',
    name: 'Moçambique',
    flagColors: ['#007168', '#000000', '#fce100'],
    manualTitle: 'Código da Estrada de Moçambique (INATRO)',
    manualNotes:
      'Regulamento moçambicano (SADC): DL 60 km/h, FL 100 km/h, AE 120 km/h, álcool 0,6 g/l. Nota: em Moçambique a circulação real faz-se pela faixa esquerda (simulação adaptada às regras e limites MZ).',
    speechLang: 'pt-PT',
    drivingSide: 'left',
    stopText: 'STOP',
    localityNames: {
      start: 'Maputo',
      mid: 'Estrada Nacional EN1',
      end: 'Matola',
    },
    speeds: {
      urbanDL: 60,
      ruralFL: 100,
      vram: 100,
      highwayAE: 120,
      highwayMin: 40,
      schoolZone: 30,
      roadworks: 40,
      urbanSecondary: 60,
      roundaboutMax: 35,
    },
    rules: {
      alcoholLimitBlood: 0.6,
      alcoholLimitBreath: 0.3,
      alcoholCrimeBlood: 1.2,
      provisionalYears: 2,
      hornForbiddenNightUrban: true,
      hornForbiddenUrbanDayUnlessDanger: true,
      dippedBeamsRequiredAtDusk: true,
      highBeamsDazzleIsVeryGrave: true,
      noOvertakeAtCrosswalksAndJunctions: true,
      noStopInRoundabout: true,
      priorityRightUnsignalized: true,
      yieldToRoundaboutTraffic: true,
      parkingMinDistCrosswalkM: 5,
      parkingMinDistJunctionM: 5,
      parkingMinDistTrafficLightM: 20,
      triangleMinDistM: 30,
      reducedVisibilityM: 50,
      passScore: 70,
      penalties: { minor: 4, medium: 8, grave: 12, veryGrave: 18 },
      sanctions: {
        graveInhibition: 'Multa + Inibição de conduzir (Grave)',
        veryGraveInhibition: 'Multa + Apreensão da carta (Muito Grave)',
      },
    },
    hierarchy: [
      '1.º Agente Regulador de Trânsito (Polícia de Trânsito)',
      '2.º Sinais Temporários',
      '3.º Sinais Luminosos',
      '4.º Sinais Verticais',
      '5.º Marcas Rodoviárias',
      '6.º Regras Gerais do Código da Estrada',
    ],
    signs: cloneSignsWithOverrides(CV_SIGNS, {
      SPEED_60: { code: 'R201 (60)', title: 'Velocidade Máxima 60 km/h (Localidade)' },
      SPEED_100: { code: 'R201 (100)', title: 'Velocidade Máxima 100 km/h (Fora da Localidade)' },
      STOP: { code: 'R1', title: 'Paragem Obrigatória (STOP)' },
      YIELD: { code: 'R2', title: 'Cedência de Passagem' },
    }),
  },
  {
    id: 'st',
    code: 'ST',
    name: 'São Tomé e Príncipe',
    flagColors: ['#12ad2b', '#ffce00', '#d21034'],
    manualTitle: 'Código da Estrada de São Tomé e Príncipe',
    manualNotes:
      'Normas rodoviárias de São Tomé e Príncipe: DL 50 km/h, FL 80 km/h, prioridade à direita, sinalização de matriz Convenção de Viena.',
    speechLang: 'pt-PT',
    drivingSide: 'right',
    stopText: 'STOP',
    localityNames: {
      start: 'São Tomé',
      mid: 'Estrada Nacional',
      end: 'Trindade',
    },
    speeds: {
      urbanDL: 50,
      ruralFL: 80,
      vram: 90,
      highwayAE: 100,
      highwayMin: 40,
      schoolZone: 30,
      roadworks: 40,
      urbanSecondary: 60,
      roundaboutMax: 35,
    },
    rules: {
      alcoholLimitBlood: 0.5,
      alcoholLimitBreath: 0.25,
      alcoholCrimeBlood: 1.2,
      provisionalYears: 2,
      hornForbiddenNightUrban: true,
      hornForbiddenUrbanDayUnlessDanger: true,
      dippedBeamsRequiredAtDusk: true,
      highBeamsDazzleIsVeryGrave: true,
      noOvertakeAtCrosswalksAndJunctions: true,
      noStopInRoundabout: true,
      priorityRightUnsignalized: true,
      yieldToRoundaboutTraffic: true,
      parkingMinDistCrosswalkM: 5,
      parkingMinDistJunctionM: 5,
      parkingMinDistTrafficLightM: 20,
      triangleMinDistM: 30,
      reducedVisibilityM: 50,
      passScore: 70,
      penalties: { minor: 4, medium: 8, grave: 12, veryGrave: 18 },
      sanctions: {
        graveInhibition: 'Coima + Inibição temporária (Grave)',
        veryGraveInhibition: 'Coima + Inibição prolongada (Muito Grave)',
      },
    },
    hierarchy: [
      '1.º Agente Regulador do Trânsito',
      '2.º Sinais Temporários',
      '3.º Sinais Luminosos',
      '4.º Sinais Verticais',
      '5.º Marcas Rodoviárias',
      '6.º Regras Gerais de Trânsito',
    ],
    signs: cloneSignsWithOverrides(CV_SIGNS, {}),
  },
  {
    id: 'gw',
    code: 'GW',
    name: 'Guiné-Bissau',
    flagColors: ['#ce1126', '#fcd116', '#009e49'],
    manualTitle: 'Código da Estrada da Guiné-Bissau',
    manualNotes:
      'Normas rodoviárias da Guiné-Bissau: DL 50 km/h, FL 80 km/h, prioridade à direita e sinalização Convenção de Viena.',
    speechLang: 'pt-PT',
    drivingSide: 'right',
    stopText: 'STOP',
    localityNames: {
      start: 'Bissau',
      mid: 'Estrada Nacional',
      end: 'Bafatá',
    },
    speeds: {
      urbanDL: 50,
      ruralFL: 80,
      vram: 90,
      highwayAE: 100,
      highwayMin: 40,
      schoolZone: 30,
      roadworks: 40,
      urbanSecondary: 60,
      roundaboutMax: 35,
    },
    rules: {
      alcoholLimitBlood: 0.5,
      alcoholLimitBreath: 0.25,
      alcoholCrimeBlood: 1.2,
      provisionalYears: 2,
      hornForbiddenNightUrban: true,
      hornForbiddenUrbanDayUnlessDanger: true,
      dippedBeamsRequiredAtDusk: true,
      highBeamsDazzleIsVeryGrave: true,
      noOvertakeAtCrosswalksAndJunctions: true,
      noStopInRoundabout: true,
      priorityRightUnsignalized: true,
      yieldToRoundaboutTraffic: true,
      parkingMinDistCrosswalkM: 5,
      parkingMinDistJunctionM: 5,
      parkingMinDistTrafficLightM: 20,
      triangleMinDistM: 30,
      reducedVisibilityM: 50,
      passScore: 70,
      penalties: { minor: 4, medium: 8, grave: 12, veryGrave: 18 },
      sanctions: {
        graveInhibition: 'Coima + Inibição (Grave)',
        veryGraveInhibition: 'Coima + Inibição (Muito Grave)',
      },
    },
    hierarchy: [
      '1.º Agente Regulador do Trânsito',
      '2.º Sinais Temporários',
      '3.º Sinais Luminosos',
      '4.º Sinais Verticais',
      '5.º Marcas Rodoviárias',
      '6.º Regras Gerais de Trânsito',
    ],
    signs: cloneSignsWithOverrides(CV_SIGNS, {}),
  },
  {
    id: 'tl',
    code: 'TL',
    name: 'Timor-Leste',
    flagColors: ['#dc241f', '#ffc726', '#000000'],
    manualTitle: 'Código da Estrada de Timor-Leste',
    manualNotes:
      'Normas rodoviárias de Timor-Leste: DL 50 km/h, FL 80 km/h, taxa de álcool 0,5 g/l. Nota: circulação real pela esquerda em Timor-Leste.',
    speechLang: 'pt-PT',
    drivingSide: 'left',
    stopText: 'STOP',
    localityNames: {
      start: 'Díli',
      mid: 'Estrada Nacional',
      end: 'Baucau',
    },
    speeds: {
      urbanDL: 50,
      ruralFL: 80,
      vram: 80,
      highwayAE: 90,
      highwayMin: 40,
      schoolZone: 30,
      roadworks: 40,
      urbanSecondary: 60,
      roundaboutMax: 35,
    },
    rules: {
      alcoholLimitBlood: 0.5,
      alcoholLimitBreath: 0.25,
      alcoholCrimeBlood: 1.2,
      provisionalYears: 2,
      hornForbiddenNightUrban: true,
      hornForbiddenUrbanDayUnlessDanger: true,
      dippedBeamsRequiredAtDusk: true,
      highBeamsDazzleIsVeryGrave: true,
      noOvertakeAtCrosswalksAndJunctions: true,
      noStopInRoundabout: true,
      priorityRightUnsignalized: true,
      yieldToRoundaboutTraffic: true,
      parkingMinDistCrosswalkM: 5,
      parkingMinDistJunctionM: 5,
      parkingMinDistTrafficLightM: 20,
      triangleMinDistM: 30,
      reducedVisibilityM: 50,
      passScore: 70,
      penalties: { minor: 4, medium: 8, grave: 12, veryGrave: 18 },
      sanctions: {
        graveInhibition: 'Coima + Inibição (Grave)',
        veryGraveInhibition: 'Coima + Inibição (Muito Grave)',
      },
    },
    hierarchy: [
      '1.º Agente Regulador do Trânsito',
      '2.º Sinais Temporários',
      '3.º Sinais Luminosos',
      '4.º Sinais Verticais',
      '5.º Marcas Rodoviárias',
      '6.º Regras Gerais de Trânsito',
    ],
    signs: cloneSignsWithOverrides(CV_SIGNS, {}),
  },
];

export function getDefaultCountryById(id: string): CountryCodeConfig | undefined {
  return DEFAULT_COUNTRIES.find((c) => c.id === id);
}

/**
 * Loads all built-in CPLP countries merged with any user-submitted or customized packs from localStorage.
 */
export function loadCountries(): CountryCodeConfig[] {
  const map = new Map<string, CountryCodeConfig>();
  for (const c of DEFAULT_COUNTRIES) {
    map.set(c.id, structuredClone(c));
  }
  if (typeof window !== 'undefined') {
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as CountryCodeConfig[];
        if (Array.isArray(parsed)) {
          for (const item of parsed) {
            if (item && typeof item.id === 'string' && item.speeds && item.rules && item.signs) {
              // Ensure all sign types exist (fill missing from CV defaults)
              const mergedSigns = cloneSignsWithOverrides(CV_SIGNS, item.signs);
              map.set(item.id, { ...item, signs: mergedSigns });
            }
          }
        }
      }
    } catch {
      // Ignore corrupt localStorage
    }
  }
  return Array.from(map.values());
}

export function saveCountries(countries: CountryCodeConfig[]): void {
  if (typeof window === 'undefined') return;
  try {
    // Only persist customized or newly submitted entries
    const toStore = countries.filter(
      (c) => c.customSubmitted || !DEFAULT_COUNTRIES.some((d) => d.id === c.id)
    );
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(toStore));
  } catch {
    // Ignore storage quota errors
  }
}

export function loadActiveCountryId(): string {
  if (typeof window !== 'undefined') {
    try {
      const stored = window.localStorage.getItem(ACTIVE_COUNTRY_KEY);
      if (stored) return stored;
    } catch {
      // Ignore
    }
  }
  return 'cv'; // Cabo Verde (Manual Oficial Anexado) is the default!
}

export function saveActiveCountryId(id: string): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(ACTIVE_COUNTRY_KEY, id);
  } catch {
    // Ignore
  }
}

export function getSignCatalogForCountry(country: CountryCodeConfig): SignCatalogItem[] {
  return ALL_SIGN_TYPES.map((type) => ({
    type,
    ...country.signs[type],
  }));
}

export function speedToSignType(kmh: number): SignType {
  if (kmh <= 30) return 'SPEED_30';
  if (kmh <= 40) return 'SPEED_40';
  if (kmh <= 50) return 'SPEED_50';
  if (kmh <= 60) return 'SPEED_60';
  if (kmh <= 80) return 'SPEED_80';
  if (kmh <= 90) return 'SPEED_90';
  return 'SPEED_100';
}

export function createBlankCustomCountry(name: string, code: string): CountryCodeConfig {
  const base = structuredClone(DEFAULT_COUNTRIES[0]);
  const cleanId = `custom_${code.toLowerCase().replace(/[^a-z0-9]/g, '')}_${Date.now().toString(36)}`;
  return {
    ...base,
    id: cleanId,
    code: code.toUpperCase().slice(0, 3) || 'XX',
    name: name.trim() || 'Novo País Lusófono',
    flagColors: ['#0ea5e9', '#f8fafc', '#10b981'],
    manualTitle: `Manual de Código de Estrada — ${name.trim() || 'Personalizado'}`,
    manualNotes: 'Regras e sinais submetidos manualmente pelo utilizador/instrutor.',
    manualPdfUrl: undefined,
    customSubmitted: true,
    localityNames: {
      start: 'Centro Urbano',
      mid: 'Estrada Nacional',
      end: 'Avenida Central',
    },
  };
}

export function parseImportedCountryJson(jsonText: string): CountryCodeConfig {
  const parsed = JSON.parse(jsonText) as Partial<CountryCodeConfig>;
  if (!parsed || typeof parsed !== 'object' || !parsed.name || !parsed.code) {
    throw new Error('JSON inválido: é obrigatório indicar pelo menos "name" e "code".');
  }
  const base = structuredClone(DEFAULT_COUNTRIES[0]);
  const mergedSigns = parsed.signs
    ? cloneSignsWithOverrides(CV_SIGNS, parsed.signs)
    : base.signs;

  return {
    ...base,
    ...parsed,
    id:
      parsed.id && typeof parsed.id === 'string'
        ? parsed.id
        : `custom_${parsed.code.toLowerCase().replace(/[^a-z0-9]/g, '')}_${Date.now().toString(36)}`,
    code: String(parsed.code).toUpperCase().slice(0, 3),
    name: String(parsed.name),
    flagColors:
      Array.isArray(parsed.flagColors) && parsed.flagColors.length === 3
        ? (parsed.flagColors as [string, string, string])
        : base.flagColors,
    speeds: { ...base.speeds, ...(parsed.speeds ?? {}) },
    rules: {
      ...base.rules,
      ...(parsed.rules ?? {}),
      penalties: { ...base.rules.penalties, ...(parsed.rules?.penalties ?? {}) },
      sanctions: { ...base.rules.sanctions, ...(parsed.rules?.sanctions ?? {}) },
    },
    localityNames: { ...base.localityNames, ...(parsed.localityNames ?? {}) },
    hierarchy: Array.isArray(parsed.hierarchy) && parsed.hierarchy.length > 0 ? parsed.hierarchy : base.hierarchy,
    signs: mergedSigns,
    customSubmitted: true,
  };
}
