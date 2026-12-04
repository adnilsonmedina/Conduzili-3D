import { DEFAULT_COUNTRIES, getSignCatalogForCountry, speedToSignType } from './countries';
import type { CountryCodeConfig, RouteDefinition, RouteId, SignCatalogItem } from './types';

export const SIGN_CATALOG: SignCatalogItem[] = getSignCatalogForCountry(DEFAULT_COUNTRIES[0]);

export function buildRouteForCountry(
  routeId: RouteId,
  country: CountryCodeConfig
): RouteDefinition {
  const sp = country.speeds;
  const s = country.signs;
  const loc = country.localityNames;

  const dlSign = speedToSignType(sp.urbanDL);
  const flSign = speedToSignType(sp.ruralFL);
  const secSign = speedToSignType(sp.urbanSecondary);
  const schoolSign = speedToSignType(sp.schoolZone);
  const worksSign = speedToSignType(sp.roadworks);

  const labelWithCode = (type: keyof typeof s, customText?: string) =>
    `${customText ?? s[type].title}`;

  if (routeId === 'urban_practice') {
    return {
      id: 'urban_practice',
      name: `Treino Urbano (1+1 Vias) · ${country.name}`,
      subtitle: `1,30 km · 2 faixas · DL ${sp.urbanDL} km/h · Rotunda, Cruzamentos, Entroncamento e Semáforos`,
      lanesPerDirection: 1,
      lengthM: 1300,
      finishZoneZ: -1260,
      zones: [
        {
          startZ: 20,
          endZ: -630,
          limitKmh: sp.urbanDL,
          noOvertake: false,
          zoneName: `${loc.start} · Avenida Urbana`,
          isUrban: true,
        },
        {
          startZ: -630,
          endZ: -860,
          limitKmh: sp.roadworks,
          noOvertake: true,
          zoneName: `${loc.start} · Praça da Rotunda`,
          isUrban: true,
          noHornZone: true,
        },
        {
          startZ: -860,
          endZ: -1350,
          limitKmh: sp.urbanDL,
          noOvertake: false,
          zoneName: `${loc.end} · Chegada`,
          isUrban: true,
        },
      ],
      signs: [
        { id: 'u-dl', type: dlSign, z: -42, side: 'right', speedLimitKmh: sp.urbanDL, label: labelWithCode(dlSign, `Limite ${sp.urbanDL} km/h`) },
        { id: 'u-park-1', type: 'PARKING_END', z: -92, side: 'right', label: labelWithCode('PARKING_END', 'Zona de Estacionamento (Prática)') },
        { id: 'u-ped-1', type: 'PEDESTRIAN_CROSSING', z: -175, side: 'right', label: labelWithCode('PEDESTRIAN_CROSSING', 'Passagem para Peões') },
        { id: 'u-tr-1', type: 'T_JUNCTION_RIGHT', z: -275, side: 'right', label: labelWithCode('T_JUNCTION_RIGHT', 'Entroncamento à Direita') },
        { id: 'u-cross-1', type: 'CROSSROAD', z: -368, side: 'right', label: labelWithCode('CROSSROAD', 'Cruzamento Semaforizado') },
        { id: 'u-cross-stop', type: 'CROSSROAD', z: -512, side: 'right', label: labelWithCode('CROSSROAD', 'Cruzamento com STOP') },
        { id: 'u-stop-1', type: 'STOP', z: -545, side: 'right', label: labelWithCode('STOP', `${country.stopText} Obrigatório`) },
        { id: 'u-no-horn', type: 'NO_HORN', z: -640, side: 'right', label: labelWithCode('NO_HORN', 'Proibição de Sinais Sonoros') },
        { id: 'u-rb-warn', type: 'ROUNDABOUT_AHEAD', z: -692, side: 'right', label: labelWithCode('ROUNDABOUT_AHEAD', 'Aproximação de Rotunda') },
        { id: 'u-rb-yield', type: 'YIELD', z: -726, side: 'right', label: labelWithCode('YIELD', 'Cedência de Passagem') },
        { id: 'u-rb-d4', type: 'ROUNDABOUT', z: -729, side: 'right', label: labelWithCode('ROUNDABOUT', 'Rotunda Central') },
        { id: 'u-dl-end', type: dlSign, z: -870, side: 'right', speedLimitKmh: sp.urbanDL, label: labelWithCode(dlSign, `Limite ${sp.urbanDL} km/h`) },
        { id: 'u-tl-j', type: 'T_JUNCTION_LEFT', z: -895, side: 'right', label: labelWithCode('T_JUNCTION_LEFT', 'Entroncamento à Esquerda') },
        { id: 'u-no-park', type: 'NO_STOP_PARK', z: -1020, side: 'right', label: labelWithCode('NO_STOP_PARK', 'Paragem e Estacionamento Proibidos') },
        { id: 'u-park', type: 'PARKING_END', z: -1240, side: 'right', label: labelWithCode('PARKING_END', 'Estacionamento (Meta)') },
      ],
      crosswalks: [
        {
          id: 'u-cw-1',
          z: -200,
          signZ: -175,
          pedestrianDir: -1,
          pedestrianSpeed: 2.1,
          triggerDist: 75,
        },
      ],
      trafficLights: [
        {
          id: 'u-tl-1',
          z: -395,
          gantryZ: -402,
          cycleOffset: 0,
          greenDuration: 8,
          amberDuration: 2.5,
          redDuration: 5.5,
          triggerRedOnApproach: true,
        },
        {
          id: 'u-tl-2',
          z: -1085,
          gantryZ: -1092,
          cycleOffset: 1,
          greenDuration: 7.5,
          amberDuration: 2.5,
          redDuration: 5.5,
          triggerRedOnApproach: true,
        },
      ],
      stops: [
        {
          id: 'u-stop-1',
          z: -548,
          signZ: -545,
          label: `Cruzamento ${loc.start} (${country.stopText})`,
          hasCrossRoad: true,
        },
      ],
      roadworks: [],
      roundabouts: [
        {
          id: 'u-rb-1',
          centerZ: -750,
          innerRadius: 7.0,
          outerRadius: 16.5,
          label: `Rotunda de ${loc.start}`,
        },
      ],
      junctions: [
        {
          id: 'u-junc-tr-1',
          z: -306,
          kind: 't_right',
          label: 'Entroncamento à Direita (Prioridade da Direita)',
          priorityFromRight: true,
        },
        {
          id: 'u-junc-tl-1',
          z: -926,
          kind: 't_left',
          label: 'Entroncamento à Esquerda',
          priorityFromRight: false,
        },
      ],
      parkingZones: [
        {
          id: 'u-pz-practice-1',
          label: `Baía de Estacionamento · ${loc.start}`,
          centerZ: -112,
          bayCenterX: 5.55,
          bayLength: 9.8,
          bayWidth: 3.1,
          style: 'parallel_layby',
          isFinishBay: false,
          entryTriggerDist: 44,
        },
        {
          id: 'u-pz-finish',
          label: `Estacionamento Final · ${loc.end}`,
          centerZ: -1260,
          bayCenterX: 2.6,
          bayLength: 11.4,
          bayWidth: 3.4,
          style: 'finish_bay',
          isFinishBay: true,
          entryTriggerDist: 48,
        },
      ],
    };
  }

  if (routeId === 'boulevard_multilane') {
    return {
      id: 'boulevard_multilane',
      name: `Avenida Multi-Vias (2+2 Vias) · ${country.name}`,
      subtitle: `1,75 km · 2 vias em cada sentido · Mudanças de via, Passadeiras, Rotunda e Semáforos`,
      lanesPerDirection: 2,
      lengthM: 1750,
      finishZoneZ: -1700,
      zones: [
        {
          startZ: 20,
          endZ: -560,
          limitKmh: sp.urbanDL,
          noOvertake: false,
          zoneName: `${loc.start} · Avenida 2+2 Vias`,
          isUrban: true,
        },
        {
          startZ: -560,
          endZ: -860,
          limitKmh: sp.urbanSecondary,
          noOvertake: false,
          zoneName: `${loc.start} · Corredor Rápido Urbano`,
          isUrban: true,
          hasPriorityRoad: true,
        },
        {
          startZ: -860,
          endZ: -1160,
          limitKmh: sp.roadworks,
          noOvertake: true,
          zoneName: `${loc.mid} · Praça da Rotunda (Linha Contínua)`,
          isUrban: true,
        },
        {
          startZ: -1160,
          endZ: -1800,
          limitKmh: sp.urbanDL,
          noOvertake: false,
          zoneName: `${loc.end} · Avenida Central 2+2`,
          isUrban: true,
        },
      ],
      signs: [
        { id: 'bm-dl', type: dlSign, z: -42, side: 'both', speedLimitKmh: sp.urbanDL, label: labelWithCode(dlSign, `Avenida 2+2 · Limite ${sp.urbanDL} km/h`) },
        { id: 'bm-ped-1', type: 'PEDESTRIAN_CROSSING', z: -185, side: 'both', label: labelWithCode('PEDESTRIAN_CROSSING', 'Passagem para Peões Multi-Vias') },
        { id: 'bm-cross-1', type: 'CROSSROAD', z: -365, side: 'right', label: labelWithCode('CROSSROAD', 'Cruzamento Semaforizado 2+2') },
        { id: 'bm-sec', type: secSign, z: -560, side: 'both', speedLimitKmh: sp.urbanSecondary, label: labelWithCode(secSign, `Limite ${sp.urbanSecondary} km/h`) },
        { id: 'bm-tr-1', type: 'T_JUNCTION_RIGHT', z: -690, side: 'right', label: labelWithCode('T_JUNCTION_RIGHT', 'Entroncamento à Direita') },
        { id: 'bm-no-ov', type: 'NO_OVERTAKE', z: -860, side: 'both', label: labelWithCode('NO_OVERTAKE', 'Linha Contínua · Proibido Mudar para Contramão') },
        { id: 'bm-rb-warn', type: 'ROUNDABOUT_AHEAD', z: -935, side: 'right', label: labelWithCode('ROUNDABOUT_AHEAD', 'Aproximação de Rotunda') },
        { id: 'bm-rb-yield', type: 'YIELD', z: -968, side: 'right', label: labelWithCode('YIELD', 'Cedência de Passagem') },
        { id: 'bm-rb-d4', type: 'ROUNDABOUT', z: -971, side: 'right', label: labelWithCode('ROUNDABOUT', 'Rotunda Central Multi-Vias') },
        { id: 'bm-end-no-ov', type: 'END_NO_OVERTAKE', z: -1160, side: 'right', label: labelWithCode('END_NO_OVERTAKE', 'Fim Linha Contínua') },
        { id: 'bm-dl-2', type: dlSign, z: -1178, side: 'right', speedLimitKmh: sp.urbanDL, label: labelWithCode(dlSign, `Limite ${sp.urbanDL} km/h`) },
        { id: 'bm-ped-2', type: 'PEDESTRIAN_CROSSING', z: -1330, side: 'both', label: labelWithCode('PEDESTRIAN_CROSSING', 'Passadeira Urbana') },
        { id: 'bm-cross-2', type: 'CROSSROAD', z: -1490, side: 'right', label: labelWithCode('CROSSROAD', 'Cruzamento Semaforizado') },
        { id: 'bm-park', type: 'PARKING_END', z: -1680, side: 'right', label: labelWithCode('PARKING_END', 'Estacionamento Final') },
      ],
      crosswalks: [
        { id: 'bm-cw-1', z: -210, signZ: -185, pedestrianDir: -1, pedestrianSpeed: 2.05, triggerDist: 82 },
        { id: 'bm-cw-2', z: -1355, signZ: -1330, pedestrianDir: -1, pedestrianSpeed: 2.1, triggerDist: 82 },
      ],
      trafficLights: [
        { id: 'bm-tl-1', z: -395, gantryZ: -402, cycleOffset: 0, greenDuration: 8, amberDuration: 2.5, redDuration: 5.5, triggerRedOnApproach: true },
        { id: 'bm-tl-2', z: -1520, gantryZ: -1527, cycleOffset: 1.5, greenDuration: 8, amberDuration: 2.5, redDuration: 5.5, triggerRedOnApproach: true },
      ],
      stops: [],
      roadworks: [],
      roundabouts: [
        { id: 'bm-rb-1', centerZ: -992, innerRadius: 7.5, outerRadius: 17.5, label: `Rotunda Multi-Vias · ${loc.mid}` },
      ],
      junctions: [
        { id: 'bm-junc-tr', z: -720, kind: 't_right', label: 'Entroncamento à Direita (2+2)', priorityFromRight: true },
      ],
      parkingZones: [
        {
          id: 'bm-pz-finish',
          label: `Estacionamento Final · ${loc.end}`,
          centerZ: -1700,
          bayCenterX: 5.8,
          bayLength: 11.4,
          bayWidth: 3.4,
          style: 'finish_bay',
          isFinishBay: true,
          entryTriggerDist: 48,
        },
      ],
    };
  }

  if (routeId === 'highway_multilane') {
    const vramSign = speedToSignType(sp.vram);
    return {
      id: 'highway_multilane',
      name: `Via Rápida / Autoestrada (2+2 Vias) · ${country.name}`,
      subtitle: `2,20 km · 4 faixas · Limites ${sp.ruralFL}/${sp.vram} km/h · Ultrapassagens, Obras e Médios`,
      lanesPerDirection: 2,
      lengthM: 2200,
      finishZoneZ: -2140,
      zones: [
        {
          startZ: 20,
          endZ: -380,
          limitKmh: sp.ruralFL,
          noOvertake: false,
          zoneName: `Acesso à Via Rápida · ${sp.ruralFL} km/h`,
          isUrban: false,
          hasPriorityRoad: true,
        },
        {
          startZ: -380,
          endZ: -1240,
          limitKmh: sp.vram,
          noOvertake: false,
          zoneName: `Via Rápida 2+2 Vias · ${sp.vram} km/h`,
          isUrban: false,
          hasPriorityRoad: true,
        },
        {
          startZ: -1240,
          endZ: -1560,
          limitKmh: sp.roadworks,
          noOvertake: true,
          zoneName: 'Obras na Via Rápida · Linha Contínua',
          isUrban: false,
          isRoadworks: true,
          mandatoryLightsZone: true,
        },
        {
          startZ: -1560,
          endZ: -1900,
          limitKmh: sp.ruralFL,
          noOvertake: false,
          zoneName: `Saída de Via Rápida · ${sp.ruralFL} km/h`,
          isUrban: false,
        },
        {
          startZ: -1900,
          endZ: -2260,
          limitKmh: sp.urbanDL,
          noOvertake: false,
          zoneName: `${loc.end} · Chegada Urbana`,
          isUrban: true,
        },
      ],
      signs: [
        { id: 'hw-fl', type: flSign, z: -45, side: 'both', speedLimitKmh: sp.ruralFL, label: labelWithCode(flSign, `Acesso Via Rápida ${sp.ruralFL} km/h`) },
        { id: 'hw-prio', type: 'PRIORITY_ROAD', z: -70, side: 'right', label: labelWithCode('PRIORITY_ROAD', 'Via Prioritária 2+2') },
        { id: 'hw-vram', type: vramSign, z: -380, side: 'both', speedLimitKmh: sp.vram, label: labelWithCode(vramSign, `Via Rápida ${sp.vram} km/h`) },
        { id: 'hw-no-ov', type: 'NO_OVERTAKE', z: -1220, side: 'both', label: labelWithCode('NO_OVERTAKE', 'Proibição de Ultrapassar · Linha Contínua') },
        { id: 'hw-lights', type: 'MANDATORY_LIGHTS', z: -1236, side: 'right', label: labelWithCode('MANDATORY_LIGHTS', 'Médios Obrigatórios (L)') },
        { id: 'hw-rw', type: 'ROADWORKS', z: -1255, side: 'both', label: labelWithCode('ROADWORKS', 'Obras na Via Rápida') },
        { id: 'hw-rw-lim', type: worksSign, z: -1272, side: 'both', speedLimitKmh: sp.roadworks, label: labelWithCode(worksSign, `Limite Obras ${sp.roadworks} km/h`) },
        { id: 'hw-end-ov', type: 'END_NO_OVERTAKE', z: -1560, side: 'right', label: labelWithCode('END_NO_OVERTAKE', 'Fim de Restrições') },
        { id: 'hw-fl-2', type: flSign, z: -1580, side: 'both', speedLimitKmh: sp.ruralFL, label: labelWithCode(flSign, `Limite ${sp.ruralFL} km/h`) },
        { id: 'hw-dl', type: dlSign, z: -1900, side: 'both', speedLimitKmh: sp.urbanDL, label: labelWithCode(dlSign, `Entrada Localidade ${sp.urbanDL} km/h`) },
        { id: 'hw-ped', type: 'PEDESTRIAN_CROSSING', z: -1975, side: 'both', label: labelWithCode('PEDESTRIAN_CROSSING', 'Passadeira na Chegada') },
        { id: 'hw-park', type: 'PARKING_END', z: -2120, side: 'right', label: labelWithCode('PARKING_END', 'Área de Serviço / Meta') },
      ],
      crosswalks: [
        { id: 'hw-cw-1', z: -2002, signZ: -1975, pedestrianDir: -1, pedestrianSpeed: 2.0, triggerDist: 82 },
      ],
      trafficLights: [],
      stops: [],
      roadworks: [
        { id: 'hw-rw-1', startZ: -1290, endZ: -1510, laneBlocked: 'right_shoulder' },
      ],
      roundabouts: [],
      junctions: [],
      parkingZones: [
        {
          id: 'hw-pz-finish',
          label: `Área de Estacionamento · ${loc.end}`,
          centerZ: -2140,
          bayCenterX: 5.8,
          bayLength: 11.4,
          bayWidth: 3.4,
          style: 'finish_bay',
          isFinishBay: true,
          entryTriggerDist: 52,
        },
      ],
    };
  }

  // Full Exam Route (2.45 km) tailored dynamically to active CountryCodeConfig
  return {
    id: 'full_exam',
    name: `Exame Prático Completo (1+1 Vias) · ${country.name}`,
    subtitle: `2,45 km · DL ${sp.urbanDL} / FL ${sp.ruralFL} km/h · Rotundas, Cruzamentos, Entroncamentos e Regras ${country.code}`,
    lanesPerDirection: 1,
    lengthM: 2450,
    finishZoneZ: -2410,
    zones: [
      {
        startZ: 20,
        endZ: -740,
        limitKmh: sp.urbanDL,
        noOvertake: false,
        zoneName: `${loc.start} · Dentro da Localidade`,
        isUrban: true,
      },
      {
        startZ: -740,
        endZ: -940,
        limitKmh: sp.schoolZone,
        noOvertake: true,
        zoneName: `${loc.start} · Zona Escolar (Silêncio)`,
        isUrban: true,
        isSchoolZone: true,
        noHornZone: true,
      },
      {
        startZ: -940,
        endZ: -1120,
        limitKmh: sp.urbanDL,
        noOvertake: true,
        zoneName: `Rotunda Sul · Saída de ${loc.start}`,
        isUrban: true,
      },
      {
        startZ: -1120,
        endZ: -1380,
        limitKmh: sp.ruralFL,
        noOvertake: false,
        zoneName: `Fora da Localidade · Rumo a ${loc.mid}`,
        isUrban: false,
        hasPriorityRoad: true,
      },
      {
        startZ: -1380,
        endZ: -1580,
        limitKmh: sp.urbanSecondary,
        noOvertake: true,
        zoneName: `Troço Linha Contínua · Médios Obrigatórios`,
        isUrban: false,
        mandatoryLightsZone: true,
      },
      {
        startZ: -1580,
        endZ: -1790,
        limitKmh: sp.roadworks,
        noOvertake: true,
        zoneName: 'Obras na Via (Sinal Temporário)',
        isUrban: false,
        isRoadworks: true,
      },
      {
        startZ: -1790,
        endZ: -2060,
        limitKmh: sp.urbanDL,
        noOvertake: false,
        zoneName: `${loc.mid} · Rotunda Norte`,
        isUrban: true,
      },
      {
        startZ: -2060,
        endZ: -2500,
        limitKmh: sp.urbanDL,
        noOvertake: false,
        zoneName: `${loc.end} · Chegada`,
        isUrban: true,
      },
    ],
    signs: [
      { id: 's-start-dl', type: dlSign, z: -45, side: 'right', speedLimitKmh: sp.urbanDL, label: labelWithCode(dlSign, `Limite DL ${sp.urbanDL} km/h`) },
      { id: 's-park-p1', type: 'PARKING_END', z: -92, side: 'right', label: labelWithCode('PARKING_END', 'Zona de Estacionamento (Prática)') },
      { id: 's-ped-1', type: 'PEDESTRIAN_CROSSING', z: -175, side: 'right', label: labelWithCode('PEDESTRIAN_CROSSING', 'Passagem para Peões') },
      { id: 's-tright-1', type: 'T_JUNCTION_RIGHT', z: -278, side: 'right', label: labelWithCode('T_JUNCTION_RIGHT', 'Entroncamento à Direita') },
      { id: 's-cross-tl1', type: 'CROSSROAD', z: -372, side: 'right', label: labelWithCode('CROSSROAD', 'Cruzamento Semaforizado') },
      { id: 's-cross-stop', type: 'CROSSROAD', z: -558, side: 'right', label: labelWithCode('CROSSROAD', `Cruzamento (${country.stopText} à frente)`) },
      { id: 's-stop-1', type: 'STOP', z: -592, side: 'right', label: labelWithCode('STOP', `${country.stopText} Obrigatório`) },
      // Zona Escolar + Proibição de Sinais Sonoros (B20)
      { id: 's-school-warn', type: 'SCHOOL_ZONE', z: -722, side: 'right', label: labelWithCode('SCHOOL_ZONE', 'Crianças / Zona Escolar') },
      { id: 's-school-lim', type: schoolSign, z: -740, side: 'right', speedLimitKmh: sp.schoolZone, label: labelWithCode(schoolSign, `Limite ${sp.schoolZone} km/h`) },
      { id: 's-no-horn-1', type: 'NO_HORN', z: -756, side: 'right', label: labelWithCode('NO_HORN', 'Proibido Buzinar') },
      { id: 's-tleft-1', type: 'T_JUNCTION_LEFT', z: -855, side: 'right', label: labelWithCode('T_JUNCTION_LEFT', 'Entroncamento à Esquerda') },
      // Rotunda Sul
      { id: 's-rb1-warn', type: 'ROUNDABOUT_AHEAD', z: -972, side: 'right', label: labelWithCode('ROUNDABOUT_AHEAD', 'Aproximação de Rotunda') },
      { id: 's-rb1-yield', type: 'YIELD', z: -1006, side: 'right', label: labelWithCode('YIELD', 'Cedência de Passagem') },
      { id: 's-rb1-c4', type: 'ROUNDABOUT', z: -1009, side: 'right', label: labelWithCode('ROUNDABOUT', 'Rotunda · Sentido Giratório') },
      // Fora da Localidade (CV: 90 km/h!) + Estrada com Prioridade (D14)
      { id: 's-fl-lim', type: flSign, z: -1120, side: 'right', speedLimitKmh: sp.ruralFL, label: labelWithCode(flSign, `Fora da Localidade ${sp.ruralFL} km/h`) },
      { id: 's-prio-rd', type: 'PRIORITY_ROAD', z: -1138, side: 'right', label: labelWithCode('PRIORITY_ROAD', 'Estrada com Prioridade') },
      { id: 's-park-p2', type: 'PARKING_END', z: -1240, side: 'right', label: labelWithCode('PARKING_END', 'Estacionamento de Descanso') },
      // Proibição de ultrapassar (B14a) + Obrigação de Médios + Limite secundário (60)
      { id: 's-no-over', type: 'NO_OVERTAKE', z: -1380, side: 'both', label: labelWithCode('NO_OVERTAKE', 'Proibição de Ultrapassar') },
      { id: 's-sec-lim', type: secSign, z: -1396, side: 'right', speedLimitKmh: sp.urbanSecondary, label: labelWithCode(secSign, `Limite ${sp.urbanSecondary} km/h`) },
      { id: 's-mand-lights', type: 'MANDATORY_LIGHTS', z: -1414, side: 'right', label: labelWithCode('MANDATORY_LIGHTS', 'Médios Obrigatórios (Tecla L)') },
      // Obras na Via (A23) + 40 km/h
      { id: 's-work-warn', type: 'ROADWORKS', z: -1562, side: 'right', label: labelWithCode('ROADWORKS', 'Trabalhos na Via') },
      { id: 's-work-lim', type: worksSign, z: -1580, side: 'right', speedLimitKmh: sp.roadworks, label: labelWithCode(worksSign, `Limite ${sp.roadworks} km/h`) },
      // Fim Proibição (B25c) + Rotunda Norte
      { id: 's-end-no-over', type: 'END_NO_OVERTAKE', z: -1790, side: 'right', label: labelWithCode('END_NO_OVERTAKE', 'Fim Proibição Ultrapassar') },
      { id: 's-dl-norte', type: dlSign, z: -1805, side: 'right', speedLimitKmh: sp.urbanDL, label: labelWithCode(dlSign, `Entrada ${loc.mid} · ${sp.urbanDL} km/h`) },
      { id: 's-rb2-warn', type: 'ROUNDABOUT_AHEAD', z: -1850, side: 'right', label: labelWithCode('ROUNDABOUT_AHEAD', 'Aproximação de Rotunda') },
      { id: 's-rb2-yield', type: 'YIELD', z: -1881, side: 'right', label: labelWithCode('YIELD', 'Cedência de Passagem') },
      { id: 's-rb2-c4', type: 'ROUNDABOUT', z: -1884, side: 'right', label: labelWithCode('ROUNDABOUT', 'Rotunda Norte') },
      // Cruzamento com Cedência (A33a)
      { id: 's-cross-yield-a', type: 'CROSSROAD', z: -2028, side: 'right', label: labelWithCode('CROSSROAD', 'Cruzamento com Cedência') },
      { id: 's-cross-yield-b', type: 'YIELD', z: -2053, side: 'right', label: labelWithCode('YIELD', 'Cedência de Passagem') },
      // Proibido Parar/Estacionar (B16) + Passadeira + Semáforo + Meta (D1)
      { id: 's-no-stop-park', type: 'NO_STOP_PARK', z: -2110, side: 'right', label: labelWithCode('NO_STOP_PARK', 'Paragem e Estacionamento Proibidos') },
      { id: 's-ped-2', type: 'PEDESTRIAN_CROSSING', z: -2142, side: 'right', label: labelWithCode('PEDESTRIAN_CROSSING', 'Passagem para Peões') },
      { id: 's-cross-tl2', type: 'CROSSROAD', z: -2225, side: 'right', label: labelWithCode('CROSSROAD', 'Cruzamento Semaforizado') },
      { id: 's-park-end', type: 'PARKING_END', z: -2390, side: 'right', label: labelWithCode('PARKING_END', 'Estacionamento Autorizado (Meta)') },
    ],
    crosswalks: [
      {
        id: 'cw-1',
        z: -200,
        signZ: -175,
        pedestrianDir: -1,
        pedestrianSpeed: 2.15,
        triggerDist: 76,
      },
      {
        id: 'cw-2',
        z: -2166,
        signZ: -2142,
        pedestrianDir: -1,
        pedestrianSpeed: 2.05,
        triggerDist: 78,
      },
    ],
    trafficLights: [
      {
        id: 'tl-1',
        z: -405,
        gantryZ: -412,
        cycleOffset: 0,
        greenDuration: 8,
        amberDuration: 2.5,
        redDuration: 6.0,
        triggerRedOnApproach: true,
      },
      {
        id: 'tl-2',
        z: -2255,
        gantryZ: -2262,
        cycleOffset: 2.5,
        greenDuration: 7.5,
        amberDuration: 2.5,
        redDuration: 5.5,
        triggerRedOnApproach: true,
      },
    ],
    stops: [
      {
        id: 'stop-1',
        z: -595,
        signZ: -592,
        label: `Cruzamento Principal ${loc.start} (${country.stopText})`,
        hasCrossRoad: true,
      },
    ],
    roadworks: [
      {
        id: 'rw-1',
        startZ: -1605,
        endZ: -1755,
        laneBlocked: 'right_shoulder',
      },
    ],
    roundabouts: [
      {
        id: 'rb-1',
        centerZ: -1030,
        innerRadius: 7.0,
        outerRadius: 16.5,
        label: `Rotunda Sul de ${loc.start}`,
      },
      {
        id: 'rb-2',
        centerZ: -1905,
        innerRadius: 7.0,
        outerRadius: 16.5,
        label: `Rotunda Norte de ${loc.mid}`,
      },
    ],
    junctions: [
      {
        id: 'junc-tr-1',
        z: -310,
        kind: 't_right',
        label: 'Entroncamento à Direita',
        priorityFromRight: true,
      },
      {
        id: 'junc-tl-1',
        z: -890,
        kind: 't_left',
        label: 'Entroncamento à Esquerda',
        priorityFromRight: false,
      },
      {
        id: 'junc-cy-1',
        z: -2068,
        kind: 'crossroad_yield',
        label: 'Cruzamento com Cedência de Passagem',
        priorityFromRight: true,
      },
    ],
    parkingZones: [
      {
        id: 'pz-practice-1',
        label: `Baía de Estacionamento · ${loc.start}`,
        centerZ: -112,
        bayCenterX: 5.55,
        bayLength: 9.8,
        bayWidth: 3.1,
        style: 'parallel_layby',
        isFinishBay: false,
        entryTriggerDist: 44,
      },
      {
        id: 'pz-practice-2',
        label: `Baía de Estacionamento · ${loc.mid}`,
        centerZ: -1260,
        bayCenterX: 5.55,
        bayLength: 9.8,
        bayWidth: 3.1,
        style: 'parallel_layby',
        isFinishBay: false,
        entryTriggerDist: 46,
      },
      {
        id: 'pz-finish',
        label: `Estacionamento Final · ${loc.end}`,
        centerZ: -2410,
        bayCenterX: 2.6,
        bayLength: 11.4,
        bayWidth: 3.4,
        style: 'finish_bay',
        isFinishBay: true,
        entryTriggerDist: 48,
      },
    ],
  };
}

export const ROUTES: Record<Exclude<RouteId, 'teacher_custom'>, RouteDefinition> = {
  full_exam: buildRouteForCountry('full_exam', DEFAULT_COUNTRIES[0]),
  urban_practice: buildRouteForCountry('urban_practice', DEFAULT_COUNTRIES[0]),
  boulevard_multilane: buildRouteForCountry('boulevard_multilane', DEFAULT_COUNTRIES[0]),
  highway_multilane: buildRouteForCountry('highway_multilane', DEFAULT_COUNTRIES[0]),
};
