import React from 'react';
import type { SignType } from '../game/types';

interface TrafficSignIconProps {
  type: SignType;
  size?: number;
  className?: string;
  stopText?: 'STOP' | 'PARE';
}

export const TrafficSignIcon: React.FC<TrafficSignIconProps> = ({
  type,
  size = 44,
  className = '',
  stopText = 'STOP',
}) => {
  const renderSpeed = (val: string) => (
    <svg width={size} height={size} viewBox="0 0 64 64" className={className} aria-label={`Limite ${val} km/h`}>
      <circle cx="32" cy="32" r="30" fill="#f8fafc" stroke="#c81e1e" strokeWidth="6" />
      <text
        x="32"
        y={val.length >= 3 ? '38' : '39'}
        textAnchor="middle"
        fill="#0f172a"
        fontSize={val.length >= 3 ? '19' : '24'}
        fontWeight="700"
        fontFamily="Chakra Petch, sans-serif"
      >
        {val}
      </text>
    </svg>
  );

  switch (type) {
    case 'STOP':
      return (
        <svg width={size} height={size} viewBox="0 0 64 64" className={className} aria-label={`Sinal ${stopText}`}>
          <polygon
            points="20,4 44,4 60,20 60,44 44,60 20,60 4,44 4,20"
            fill="#c81e1e"
            stroke="#f8fafc"
            strokeWidth="3"
          />
          <text
            x="32"
            y="38"
            textAnchor="middle"
            fill="#ffffff"
            fontSize="16"
            fontWeight="700"
            fontFamily="Chakra Petch, sans-serif"
          >
            {stopText}
          </text>
        </svg>
      );

    case 'SPEED_30':
      return renderSpeed('30');
    case 'SPEED_40':
      return renderSpeed('40');
    case 'SPEED_50':
      return renderSpeed('50');
    case 'SPEED_60':
      return renderSpeed('60');
    case 'SPEED_80':
      return renderSpeed('80');
    case 'SPEED_90':
      return renderSpeed('90');
    case 'SPEED_100':
      return renderSpeed('100');

    case 'NO_OVERTAKE':
      return (
        <svg width={size} height={size} viewBox="0 0 64 64" className={className} aria-label="Proibido ultrapassar">
          <circle cx="32" cy="32" r="30" fill="#f8fafc" stroke="#c81e1e" strokeWidth="6" />
          <rect x="13" y="29" width="16" height="10" rx="2.5" fill="#c81e1e" />
          <polygon points="15,29 18,22 24,22 27,29" fill="#c81e1e" />
          <rect x="15" y="38" width="3.5" height="4" fill="#c81e1e" />
          <rect x="23.5" y="38" width="3.5" height="4" fill="#c81e1e" />
          <rect x="35" y="29" width="16" height="10" rx="2.5" fill="#0f172a" />
          <polygon points="37,29 40,22 46,22 49,29" fill="#0f172a" />
          <rect x="37" y="38" width="3.5" height="4" fill="#0f172a" />
          <rect x="45.5" y="38" width="3.5" height="4" fill="#0f172a" />
        </svg>
      );

    case 'END_NO_OVERTAKE':
      return (
        <svg width={size} height={size} viewBox="0 0 64 64" className={className} aria-label="Fim de proibição de ultrapassar">
          <circle cx="32" cy="32" r="29" fill="#f8fafc" stroke="#1e293b" strokeWidth="3" />
          <rect x="14" y="30" width="14" height="9" rx="2" fill="#94a3b8" />
          <rect x="36" y="30" width="14" height="9" rx="2" fill="#64748b" />
          <line x1="14" y1="50" x2="50" y2="14" stroke="#0f172a" strokeWidth="3" />
          <line x1="18" y1="54" x2="54" y2="18" stroke="#0f172a" strokeWidth="2.5" />
          <line x1="10" y1="46" x2="46" y2="10" stroke="#0f172a" strokeWidth="2.5" />
        </svg>
      );

    case 'PEDESTRIAN_CROSSING':
      return (
        <svg width={size} height={size} viewBox="0 0 64 64" className={className} aria-label="Passagem para peões">
          <rect x="4" y="4" width="56" height="56" rx="6" fill="#1d4ed8" stroke="#f8fafc" strokeWidth="2.5" />
          <polygon points="32,10 54,52 10,52" fill="#f8fafc" />
          <circle cx="32" cy="24" r="3" fill="#0f172a" />
          <path d="M32 28 L32 38 M32 30 L26 36 M32 30 L38 35 M32 38 L28 46 M32 38 L37 46" stroke="#0f172a" strokeWidth="2.6" strokeLinecap="round" />
          <rect x="18" y="47" width="6" height="3" fill="#0f172a" />
          <rect x="29" y="47" width="6" height="3" fill="#0f172a" />
          <rect x="40" y="47" width="6" height="3" fill="#0f172a" />
        </svg>
      );

    case 'SCHOOL_ZONE':
      return (
        <svg width={size} height={size} viewBox="0 0 64 64" className={className} aria-label="Crianças / Zona Escolar">
          <polygon points="32,6 59,55 5,55" fill="#f8fafc" stroke="#c81e1e" strokeWidth="5" strokeLinejoin="round" />
          <circle cx="27" cy="31" r="2.8" fill="#0f172a" />
          <path d="M27 34 L27 43 M27 36 L22 41 M27 36 L33 40 M27 43 L24 50 M27 43 L30 50" stroke="#0f172a" strokeWidth="2.4" strokeLinecap="round" />
          <circle cx="38" cy="35" r="2.2" fill="#0f172a" />
          <path d="M38 37 L38 44 M38 39 L34 42 M38 44 L36 50 M38 44 L41 50" stroke="#0f172a" strokeWidth="2" strokeLinecap="round" />
        </svg>
      );

    case 'ROADWORKS':
      return (
        <svg width={size} height={size} viewBox="0 0 64 64" className={className} aria-label="Trabalhos na via">
          <polygon points="32,6 59,55 5,55" fill="#facc15" stroke="#c81e1e" strokeWidth="5" strokeLinejoin="round" />
          <path d="M18 50 Q24 40 30 50 Z" fill="#0f172a" />
          <circle cx="36" cy="29" r="3" fill="#0f172a" />
          <path d="M35 33 L32 42 L29 50 M32 42 L39 50 M36 37 L24 48" stroke="#0f172a" strokeWidth="2.5" strokeLinecap="round" />
        </svg>
      );

    case 'YIELD':
      return (
        <svg width={size} height={size} viewBox="0 0 64 64" className={className} aria-label="Cedência de passagem">
          <polygon points="6,10 58,10 32,57" fill="#f8fafc" stroke="#c81e1e" strokeWidth="5.5" strokeLinejoin="round" />
        </svg>
      );

    case 'PRIORITY_ROAD':
      return (
        <svg width={size} height={size} viewBox="0 0 64 64" className={className} aria-label="Estrada com prioridade">
          <polygon points="32,3 61,32 32,61 3,32" fill="#f8fafc" stroke="#0f172a" strokeWidth="2.5" strokeLinejoin="round" />
          <polygon points="32,12 52,32 32,52 12,32" fill="#facc15" stroke="#0f172a" strokeWidth="2" strokeLinejoin="round" />
        </svg>
      );

    case 'ROUNDABOUT':
      return (
        <svg width={size} height={size} viewBox="0 0 64 64" className={className} aria-label="Rotunda">
          <circle cx="32" cy="32" r="30" fill="#1d4ed8" stroke="#f8fafc" strokeWidth="2.5" />
          <g fill="none" stroke="#ffffff" strokeWidth="4.2" strokeLinecap="round">
            <path d="M 32 15 A 17 17 0 0 0 16.5 28" />
            <path d="M 18 42 A 17 17 0 0 0 38 48" />
            <path d="M 48 36 A 17 17 0 0 0 42 18" />
          </g>
          <polygon points="15,32 12,23 21,25" fill="#ffffff" />
          <polygon points="42,46 34,51 35,42" fill="#ffffff" />
          <polygon points="39,15 47,18 40,24" fill="#ffffff" />
        </svg>
      );

    case 'ROUNDABOUT_AHEAD':
      return (
        <svg width={size} height={size} viewBox="0 0 64 64" className={className} aria-label="Interseção com sentido giratório">
          <polygon points="32,6 59,55 5,55" fill="#f8fafc" stroke="#c81e1e" strokeWidth="5" strokeLinejoin="round" />
          <circle cx="32" cy="39" r="9.5" fill="none" stroke="#0f172a" strokeWidth="3.2" strokeDasharray="12 6" />
          <polygon points="22,40 20,34 26,36" fill="#0f172a" />
          <polygon points="40,45 35,48 36,42" fill="#0f172a" />
          <polygon points="34,29 40,31 35,35" fill="#0f172a" />
        </svg>
      );

    case 'CROSSROAD':
      return (
        <svg width={size} height={size} viewBox="0 0 64 64" className={className} aria-label="Cruzamento">
          <polygon points="32,6 59,55 5,55" fill="#f8fafc" stroke="#c81e1e" strokeWidth="5" strokeLinejoin="round" />
          <rect x="29" y="24" width="6" height="25" fill="#0f172a" />
          <rect x="19" y="34" width="26" height="6" fill="#0f172a" />
        </svg>
      );

    case 'T_JUNCTION_RIGHT':
      return (
        <svg width={size} height={size} viewBox="0 0 64 64" className={className} aria-label="Entroncamento à direita">
          <polygon points="32,6 59,55 5,55" fill="#f8fafc" stroke="#c81e1e" strokeWidth="5" strokeLinejoin="round" />
          <rect x="27" y="24" width="6.5" height="25" fill="#0f172a" />
          <rect x="32" y="34" width="14" height="6" fill="#0f172a" />
        </svg>
      );

    case 'T_JUNCTION_LEFT':
      return (
        <svg width={size} height={size} viewBox="0 0 64 64" className={className} aria-label="Entroncamento à esquerda">
          <polygon points="32,6 59,55 5,55" fill="#f8fafc" stroke="#c81e1e" strokeWidth="5" strokeLinejoin="round" />
          <rect x="30.5" y="24" width="6.5" height="25" fill="#0f172a" />
          <rect x="18" y="34" width="14" height="6" fill="#0f172a" />
        </svg>
      );

    case 'CURVE_RIGHT':
      return (
        <svg width={size} height={size} viewBox="0 0 64 64" className={className} aria-label="Curva perigosa à direita">
          <polygon points="32,6 59,55 5,55" fill="#f8fafc" stroke="#c81e1e" strokeWidth="5" strokeLinejoin="round" />
          <path d="M27 49 L27 38 Q27 30 37 28" fill="none" stroke="#0f172a" strokeWidth="5.2" strokeLinecap="round" />
          <polygon points="44,26 35,22 36,33" fill="#0f172a" />
        </svg>
      );

    case 'CURVE_LEFT':
      return (
        <svg width={size} height={size} viewBox="0 0 64 64" className={className} aria-label="Curva perigosa à esquerda">
          <polygon points="32,6 59,55 5,55" fill="#f8fafc" stroke="#c81e1e" strokeWidth="5" strokeLinejoin="round" />
          <path d="M37 49 L37 38 Q37 30 27 28" fill="none" stroke="#0f172a" strokeWidth="5.2" strokeLinecap="round" />
          <polygon points="20,26 29,22 28,33" fill="#0f172a" />
        </svg>
      );

    case 'CURVE_S':
      return (
        <svg width={size} height={size} viewBox="0 0 64 64" className={className} aria-label="Curva e contracurva">
          <polygon points="32,6 59,55 5,55" fill="#f8fafc" stroke="#c81e1e" strokeWidth="5" strokeLinejoin="round" />
          <path d="M26 50 L26 43 C26 38 38 38 38 33 C38 28 29 28 29 24" fill="none" stroke="#0f172a" strokeWidth="4.6" strokeLinecap="round" />
          <polygon points="29,18 24,26 34,26" fill="#0f172a" />
        </svg>
      );

    case 'NO_HORN':
      return (
        <svg width={size} height={size} viewBox="0 0 64 64" className={className} aria-label="Proibição de sinais sonoros">
          <circle cx="32" cy="32" r="30" fill="#f8fafc" stroke="#c81e1e" strokeWidth="6" />
          <polygon points="16,32 38,27 38,37" fill="#0f172a" />
          <ellipse cx="17" cy="32" rx="2.5" ry="7" fill="#0f172a" />
          <circle cx="42" cy="32" r="4.5" fill="#0f172a" />
          <line x1="14" y1="14" x2="50" y2="50" stroke="#c81e1e" strokeWidth="5" />
        </svg>
      );

    case 'MANDATORY_LIGHTS':
      return (
        <svg width={size} height={size} viewBox="0 0 64 64" className={className} aria-label="Obrigação de luzes de cruzamento">
          <circle cx="32" cy="32" r="30" fill="#1d4ed8" stroke="#f8fafc" strokeWidth="2.5" />
          <path d="M36 20 A12 12 0 0 1 36 44 Z" fill="#ffffff" />
          <g stroke="#ffffff" strokeWidth="2.6" strokeLinecap="round">
            <line x1="33" y1="23" x2="17" y2="28" />
            <line x1="33" y1="28" x2="17" y2="33" />
            <line x1="33" y1="33" x2="17" y2="38" />
            <line x1="33" y1="38" x2="17" y2="43" />
          </g>
        </svg>
      );

    case 'NO_STOP_PARK':
      return (
        <svg width={size} height={size} viewBox="0 0 64 64" className={className} aria-label="Paragem e estacionamento proibidos">
          <circle cx="32" cy="32" r="30" fill="#1d4ed8" stroke="#c81e1e" strokeWidth="6" />
          <line x1="15" y1="15" x2="49" y2="49" stroke="#c81e1e" strokeWidth="5.5" />
          <line x1="49" y1="15" x2="15" y2="49" stroke="#c81e1e" strokeWidth="5.5" />
        </svg>
      );

    case 'PARKING_END':
      return (
        <svg width={size} height={size} viewBox="0 0 64 64" className={className} aria-label="Estacionamento autorizado">
          <rect x="4" y="4" width="56" height="56" rx="6" fill="#1d4ed8" stroke="#f8fafc" strokeWidth="3" />
          <text
            x="32"
            y="45"
            textAnchor="middle"
            fill="#ffffff"
            fontSize="36"
            fontWeight="700"
            fontFamily="Chakra Petch, sans-serif"
          >
            P
          </text>
        </svg>
      );
  }
};
