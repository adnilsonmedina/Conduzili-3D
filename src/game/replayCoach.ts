import type { CountryCodeConfig, ReplayCameraPreset, RuleEvent } from './types';

export interface ReplayErrorCoaching {
  category: string;
  whatHappened: string;
  whyItMatters: string;
  howToFixSteps: string[];
  keyRuleSummary: string;
  recommendedCamera: ReplayCameraPreset;
}

function cleanForSpeech(text: string): string {
  return text
    .replace(/≤/g, 'até ')
    .replace(/≥/g, 'pelo menos ')
    .replace(/\s*\([A-Z0-9\s/↓↑←→]+\)/g, '')
    .replace(/\s*\(tecla\s+[A-Z]\)/gi, '')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Formats a concise, natural Portuguese voice-over script for Instrutor Carlos
 * to read automatically when the 3D replay reaches a marked infraction event.
 */
export function buildReplayVoiceScript(
  event: RuleEvent,
  coaching: ReplayErrorCoaching,
): string {
  const topSteps = coaching.howToFixSteps.slice(0, 2).map(cleanForSpeech).join(' ');
  return cleanForSpeech(
    `Atenção neste momento: ${event.title}. ${coaching.whatHappened} Como corrigir: ${topSteps} Regra de ouro: ${coaching.keyRuleSummary}`,
  );
}

/**
 * Generates clear, actionable Portuguese coaching explaining what went wrong
 * at a recorded infraction moment and step-by-step instructions on how to fix it.
 * Never mentions alphanumeric traffic sign codes (only descriptive names).
 */
export function getReplayErrorCoaching(
  event: RuleEvent,
  country: CountryCodeConfig,
): ReplayErrorCoaching {
  const titleLower = event.title.toLowerCase();
  const detailLower = event.detail.toLowerCase();
  const combined = `${titleLower} ${detailLower}`;
  const speedText =
    typeof event.speedKmh === 'number' && typeof event.activeSpeedLimit === 'number'
      ? `Circulava a ${Math.round(event.speedKmh)} km/h numa zona limitada a ${event.activeSpeedLimit} km/h.`
      : event.detail;

  // 1. Semáforo vermelho
  if (combined.includes('semáforo') || combined.includes('luz vermelha')) {
    return {
      category: 'Semáforo e Paragem',
      whatHappened:
        'Ultrapassou a linha de paragem com o semáforo vermelho aceso, sem aguardar pela abertura do sinal verde.',
      whyItMatters: `No Código da Estrada de ${country.name}, avançar um sinal vermelho é uma contraordenação muito grave com risco elevado de colisão lateral em cruzamentos.`,
      howToFixSteps: [
        'Ao ver a luz amarela a aproximar-se, comece logo a travar suavemente (S ou ↓).',
        'Imobilize totalmente o veículo antes da linha transversal branca no pavimento.',
        'Só volte a acelerar quando a luz verde acender e o cruzamento estiver desimpedido.',
      ],
      keyRuleSummary: 'Luz vermelha ou amarela com espaço seguro: pare sempre antes da linha.',
      recommendedCamera: 'chase',
    };
  }

  // 2. Sinal STOP / PARE
  if (combined.includes('stop') || combined.includes('pare') || event.signType === 'STOP') {
    return {
      category: 'Paragem Obrigatória',
      whatHappened: `Não efetuou a imobilização completa antes da linha transversal no sinal de ${country.stopText}.`,
      whyItMatters: `Mesmo quando a via parece vazia, o sinal de ${country.stopText} exige paragem total (0 km/h) antes de avançar.`,
      howToFixSteps: [
        'Reduza gradualmente assim que avistar o sinal octogonal vermelho à direita.',
        'Imobilize o veículo por completo (0 km/h) antes da linha contínua durante cerca de 1 a 2 segundos.',
        'Observe ambos os lados do cruzamento e avance apenas quando não houver trânsito com prioridade.',
      ],
      keyRuleSummary: `No sinal ${country.stopText}, abrandar não basta: é obrigatório parar a 0 km/h.`,
      recommendedCamera: 'chase',
    };
  }

  // 3. Peões na passadeira
  if (
    combined.includes('peão') ||
    combined.includes('passadeira') ||
    event.signType === 'PEDESTRIAN_CROSSING'
  ) {
    return {
      category: 'Peões e Passadeiras',
      whatHappened:
        'Passou sobre a passadeira enquanto um peão já iniciava ou efetuava a travessia, sem ceder passagem.',
      whyItMatters: `Os peões têm prioridade absoluta nas passagens assinaladas em ${country.name}; não ceder passagem é contraordenação grave.`,
      howToFixSteps: [
        'Ao avistar o sinal de passagem para peões ou as listas brancas, tire o pé do acelerador e prepare o travão.',
        'Pare antes da passadeira assim que notar um peão a aproximar-se ou a atravessar.',
        'Aguarde que o peão alcance o passeio em segurança antes de retomar a marcha, e nunca ultrapasse junto a uma passadeira.',
      ],
      keyRuleSummary: 'Peão na passadeira ou prestes a atravessar: pare e deixe concluir a travessia.',
      recommendedCamera: 'chase',
    };
  }

  // 4. Rotunda (sentido contrário, prioridade, velocidade, paragem ou saída sem pisca)
  if (combined.includes('rotunda')) {
    if (combined.includes('sentido contrário') || combined.includes('pela esquerda')) {
      return {
        category: 'Circulação em Rotunda',
        whatHappened:
          'Contornou a placa central da rotunda pela esquerda, entrando em sentido contrário ao fluxo giratório.',
        whyItMatters:
          'Entrar em sentido contrário numa rotunda provoca colisões frontais e configura contraordenação muito grave.',
        howToFixSteps: [
          'Ao aproximar-se da rotunda, mantenha-se encostado à direita e reduza a velocidade.',
          'Contorne sempre a ilha central pela direita (sentido anti-horário).',
          'Ative o pisca direito (E) imediatamente antes da saída que pretende tomar.',
        ],
        keyRuleSummary: 'Contorne sempre a rotunda pela direita, mantendo a ilha à sua esquerda.',
        recommendedCamera: 'aerial',
      };
    }
    if (combined.includes('não cedeu') || combined.includes('passagem')) {
      return {
        category: 'Prioridade na Rotunda',
        whatHappened:
          'Entrou na rotunda sem ceder passagem a um veículo que já circulava no anel giratório.',
        whyItMatters: `Segundo o Código de ${country.name}, quem já circula dentro da rotunda tem sempre prioridade sobre quem pretende entrar.`,
        howToFixSteps: [
          `Reduza para menos de ${country.speeds.roundaboutMax} km/h ao aproximar-se da linha de cedência de passagem.`,
          'Olhe para a esquerda e aguarde caso venha um veículo dentro da rotunda.',
          'Entre apenas com espaço seguro e sinalize a sua saída com o pisca direito (E).',
        ],
        keyRuleSummary: 'Antes de entrar na rotunda, ceda sempre passagem a quem já lá circula.',
        recommendedCamera: 'aerial',
      };
    }
    if (combined.includes('pisca')) {
      return {
        category: 'Sinalização na Rotunda',
        whatHappened: 'Saiu da rotunda sem acionar o indicador de mudança de direção para a direita.',
        whyItMatters:
          'Sinalizar a saída avisa os condutores que aguardam para entrar na rotunda e evita travagens bruscas.',
        howToFixSteps: [
          'Enquanto contorna a placa central, identifique com antecedência a sua saída.',
          'Ligue o pisca direito (tecla E) logo após passar a saída anterior à sua.',
          'Conclua a saída na faixa da direita e confirme que o pisca desliga depois de alinhar.',
        ],
        keyRuleSummary: 'Sinalize sempre a saída da rotunda com o pisca direito (E).',
        recommendedCamera: 'aerial',
      };
    }
    if (combined.includes('paragem')) {
      return {
        category: 'Paragem na Rotunda',
        whatHappened: 'Imobilizou o veículo no interior do anel giratório sem motivo de trânsito.',
        whyItMatters:
          'É proibido parar ou estacionar nas rotundas porque bloqueia o fluxo circular e aumenta o risco de embate traseiro.',
        howToFixSteps: [
          'Mantenha uma marcha fluida e moderada no interior da rotunda.',
          'Se precisar de parar, conclua primeiro a saída da rotunda e procure um local autorizado.',
          'Só pare dentro da rotunda se o trânsito à sua frente estiver efetivamente parado.',
        ],
        keyRuleSummary: 'Mantenha o fluxo contínuo na rotunda; nunca pare sem necessidade.',
        recommendedCamera: 'aerial',
      };
    }
    return {
      category: 'Velocidade em Rotunda',
      whatHappened: `Entrou ou circulou na rotunda acima da velocidade segura recomendada (${country.speeds.roundaboutMax} km/h).`,
      whyItMatters:
        'A velocidade excessiva reduz a capacidade de ceder passagem a veículos e peões na saída da rotunda.',
      howToFixSteps: [
        'Comece a abrandar ainda antes de chegar ao sinal de aproximação de rotunda.',
        `Mantenha a velocidade igual ou inferior a ${country.speeds.roundaboutMax} km/h durante toda a curva.`,
        'Acelere suavemente apenas depois de sair da rotunda e alinhar na faixa correta.',
      ],
      keyRuleSummary: `Rotundas exigem condução moderada: mantenha-se abaixo de ${country.speeds.roundaboutMax} km/h.`,
      recommendedCamera: 'aerial',
    };
  }

  // 5. Prioridade à direita / Cruzamentos e Entroncamentos
  if (
    combined.includes('prioridade') ||
    combined.includes('cruzamento') ||
    combined.includes('entroncamento')
  ) {
    return {
      category: 'Prioridade em Cruzamentos',
      whatHappened:
        'Avançou num cruzamento sem sinalização de prioridade sem ceder passagem ao veículo que se apresentava pela direita.',
      whyItMatters: `Na regra geral do Código de ${country.name}, nos cruzamentos e entroncamentos sem sinalização contrária, tem prioridade quem se apresenta pela direita.`,
      howToFixSteps: [
        'Abrande sempre antes de um cruzamento ou entroncamento para ter tempo de reação.',
        'Verifique primeiro a via da direita antes de atravessar a interseção.',
        'Deixe o veículo da direita passar completamente antes de retomar a marcha.',
      ],
      keyRuleSummary: 'Sem sinalização contrária, ceda sempre passagem a quem vem pela direita.',
      recommendedCamera: 'aerial',
    };
  }

  // 6. Contramão / Invasão de faixa contrária / Berma / Passeio
  if (combined.includes('contramão') || combined.includes('via contrária')) {
    return {
      category: 'Posicionamento na Via',
      whatHappened:
        'Circulou durante demasiado tempo na faixa destinada ao trânsito em sentido contrário.',
      whyItMatters:
        'Circular em contramão fora de uma ultrapassagem autorizada é uma das infrações mais perigosas, com risco direto de colisão frontal.',
      howToFixSteps: [
        'Mantenha o veículo centrado na faixa da direita da faixa de rodagem.',
        'Só utilize a faixa da esquerda para ultrapassar onde a linha central for descontínua e sem trânsito em sentido contrário.',
        'Regresse imediatamente à faixa da direita (com pisca direito E) assim que concluir a ultrapassagem.',
      ],
      keyRuleSummary: 'Circule sempre pela direita; use a esquerda apenas em ultrapassagens seguras.',
      recommendedCamera: 'aerial',
    };
  }

  if (combined.includes('passeio') || combined.includes('berma') || combined.includes('fora')) {
    return {
      category: 'Disciplina de Faixa',
      whatHappened:
        'Saiu dos limites da faixa de rodagem, invadindo a berma ou o passeio reservado aos peões.',
      whyItMatters:
        'O passeio destina-se exclusivamente aos peões e a berma não é uma faixa de circulação.',
      howToFixSteps: [
        'Faça correções suaves no volante (A / D) evitando guinadas bruscas.',
        'Use a linha guia lateral branca como referência para centrar o carro na faixa.',
        'Reduza ligeiramente a velocidade antes de curvas ou desvios para manter controlo total.',
      ],
      keyRuleSummary: 'Mantenha as quatro rodas dentro da faixa de rodagem, respeitando o passeio.',
      recommendedCamera: 'aerial',
    };
  }

  // 7. Ultrapassagem proibida / Linha contínua / Ciclista / Piscas
  if (combined.includes('ciclista') || combined.includes('velocípede')) {
    return {
      category: 'Ultrapassagem de Ciclistas',
      whatHappened:
        'Ultrapassou um ciclista demasiado próximo, sem garantir o afastamento lateral mínimo de segurança (1,5 m).',
      whyItMatters:
        'Os ciclistas são utilizadores vulneráveis e a deslocação de ar ou um pequeno desvio pode causar um acidente grave.',
      howToFixSteps: [
        'Abrande ao aproximar-se do ciclista e confirme que não vem trânsito em sentido contrário.',
        'Ligue o pisca esquerdo (Q) e afaste-se pelo menos 1,5 metros lateralmente.',
        'Só regresse à faixa da direita (com pisca direito E) quando já tiver passado totalmente o ciclista.',
      ],
      keyRuleSummary: 'Ao ultrapassar ciclistas, garanta sempre 1,5 m de afastamento lateral.',
      recommendedCamera: 'aerial',
    };
  }

  if (combined.includes('linha contínua') || combined.includes('ultrapassagem proibida') || combined.includes('ultrapassar')) {
    return {
      category: 'Ultrapassagem e Marcas Rodoviárias',
      whatHappened:
        'Iniciou ou realizou uma ultrapassagem numa zona proibida ou pisando uma linha longitudinal contínua.',
      whyItMatters:
        'Linhas contínuas, passadeiras, curvas e zonas sinalizadas existem onde não há visibilidade ou margem segura para ultrapassar.',
      howToFixSteps: [
        'Observe a sinalização vertical e o traço no pavimento antes de mudar de faixa.',
        'Nunca pise nem transponha a linha longitudinal contínua.',
        'Aguarde pela linha descontínua e pelo sinal de fim de proibição de ultrapassar; só então sinalize à esquerda (Q) e ultrapasse.',
      ],
      keyRuleSummary: 'Linha contínua ou proibição ativa: mantenha-se na sua faixa até ser permitido.',
      recommendedCamera: 'aerial',
    };
  }

  if (combined.includes('pisca') || combined.includes('sinalizar') || combined.includes('retorno à direita')) {
    return {
      category: 'Piscas e Mudança de Via',
      whatHappened: event.detail || 'Mudou de direção, de via ou encostou sem acionar o indicador de direção.',
      whyItMatters:
        'Os piscas comunicam as suas intenções aos restantes condutores e peões com antecedência.',
      howToFixSteps: [
        'Antes de iniciar a manobra, acione o pisca esquerdo (Q) para sair/ultrapassar ou o pisca direito (E) para regressar/encostar.',
        'Olhe pelos espelhos retrovisores para confirmar que a faixa está livre.',
        'Execute a mudança de faixa de forma progressiva e confirme que o indicador desliga no final.',
      ],
      keyRuleSummary: 'Sinalize SEMPRE antes de mudar de faixa, ultrapassar, virar ou estacionar.',
      recommendedCamera: 'chase',
    };
  }

  // 8. Velocidade (excesso, zona escolar, obras)
  if (
    combined.includes('velocidade') ||
    combined.includes('limite') ||
    combined.includes('escolar') ||
    combined.includes('excesso')
  ) {
    return {
      category: 'Controlo de Velocidade',
      whatHappened: speedText,
      whyItMatters: `O excesso de velocidade aumenta drasticamente a distância de travagem e agrava as consequências de qualquer imprevisto em ${country.name}.`,
      howToFixSteps: [
        'Acompanhe o sinal de limite de velocidade exibido no painel superior esquerdo e junto à berma.',
        'Assim que entrar numa localidade, zona escolar ou zona de obras, largue o acelerador (W) e trave suavemente (S).',
        'Mantenha uma margem de 3 a 5 km/h abaixo do limite máximo para evitar ultrapassagens acidentais.',
      ],
      keyRuleSummary: 'Ajuste a velocidade assim que avistar o novo limite — especialmente em zonas escolares e obras.',
      recommendedCamera: 'chase',
    };
  }

  // 9. Luzes / Faróis / Encadeamento
  if (
    combined.includes('faróis') ||
    combined.includes('médios') ||
    combined.includes('máximos') ||
    combined.includes('encadeamento') ||
    combined.includes('luzes')
  ) {
    const isHighBeam = combined.includes('máximos') || combined.includes('encadeamento');
    return {
      category: 'Iluminação e Visibilidade',
      whatHappened: isHighBeam
        ? 'Manteve as luzes de estrada (máximos) acesas ao cruzar-se com outro veículo, provocando encadeamento.'
        : 'Circulou com as luzes desligadas num troço onde o uso de médios é obrigatório ou com luminosidade reduzida.',
      whyItMatters: isHighBeam
        ? 'Encadear condutores em sentido contrário retira-lhes a visibilidade e constitui contraordenação grave/muito grave.'
        : 'Os médios garantem que vê a estrada e é visto por peões e outros veículos ao crepúsculo ou em zonas sinalizadas.',
      howToFixSteps: isHighBeam
        ? [
            'Use a tecla L para comutar de Máximos para Médios assim que avistar um veículo em sentido contrário.',
            'Em vias iluminadas ou dentro das localidades, circule sempre com Médios.',
            'Reserve os Máximos apenas para vias sem iluminação e sem veículos pela frente.',
          ]
        : [
            'Prima a tecla L para ligar as luzes de cruzamento (Médios) sempre que o céu escurecer ou vir o sinal azul de luzes obrigatórias.',
            'Confirme o indicador verde de Médios no painel de instrumentos.',
            'Evite ligar os Máximos ao cruzar-se com outros carros.',
          ],
      keyRuleSummary: 'Use Médios (L) ao crepúsculo e zonas obrigatórias; nunca encadeie com Máximos.',
      recommendedCamera: 'chase',
    };
  }

  // 10. Obras na via / Cones / Colisão
  if (combined.includes('cone') || combined.includes('obras') || combined.includes('colid') || combined.includes('colisão')) {
    return {
      category: 'Segurança e Obstáculos',
      whatHappened: event.detail || 'Houve contacto com sinalização temporária, obstáculo ou outro veículo na via.',
      whyItMatters:
        'A condução defensiva exige antecipar estreitamentos, zonas de obras e travagens de outros veículos.',
      howToFixSteps: [
        `Reduza para velocidade moderada (${country.speeds.roadworks} km/h em zonas de obras) antes de entrar no estreitamento.`,
        'Mantenha folga lateral suficiente em relação a cones, bermas e outros veículos.',
        'Evite desvios bruscos de última hora; antecipe a trajetória olhando longe na estrada.',
      ],
      keyRuleSummary: 'Em zonas de obras ou perigo, abrande cedo e mantenha margem lateral segura.',
      recommendedCamera: 'orbit',
    };
  }

  // 11. Distância de segurança
  if (combined.includes('distância de segurança') || combined.includes('traseira')) {
    return {
      category: 'Distância de Segurança',
      whatHappened:
        'Circulou demasiado colado ao veículo da frente sem margem suficiente para travar em segurança.',
      whyItMatters:
        'Se o veículo da frente travar de emergência por causa de um peão ou semáforo, não terá tempo nem espaço para parar.',
      howToFixSteps: [
        'Largue o acelerador e aumente a separação para pelo menos 2 segundos de distância.',
        'Em velocidades mais altas ou piso com visibilidade reduzida, aumente ainda mais essa folga.',
        'Só se aproxime se tiver visibilidade e permissão legal para iniciar uma ultrapassagem segura.',
      ],
      keyRuleSummary: 'Mantenha sempre espaço livre à frente para conseguir parar em segurança.',
      recommendedCamera: 'chase',
    };
  }

  // 12. Buzina proibida
  if (combined.includes('buzin')) {
    return {
      category: 'Sinais Sonoros',
      whatHappened:
        'Utilizou a buzina numa zona onde os sinais sonoros são proibidos ou sem perigo iminente.',
      whyItMatters: `Nas localidades e zonas de silêncio em ${country.name}, a buzina só pode ser usada em caso de perigo iminente (e é proibida à noite dentro das localidades).`,
      howToFixSteps: [
        'Evite premir a tecla B dentro de localidades, zonas hospitalares/escolares ou ao crepúsculo.',
        'Use a buzina apenas para evitar um acidente iminente.',
        'À noite, substitua o aviso sonoro por breves sinais luminosos quando necessário.',
      ],
      keyRuleSummary: 'Buzina apenas em perigo iminente — nunca em zonas de silêncio ou à noite na cidade.',
      recommendedCamera: 'chase',
    };
  }

  // 13. Estacionamento
  if (combined.includes('estacion')) {
    return {
      category: 'Estacionamento',
      whatHappened: event.detail || 'A manobra de estacionamento não cumpriu todas as regras de sinalização ou alinhamento.',
      whyItMatters:
        'Estacionar fora das marcas ou sem sinalizar dificulta a circulação e pode constituir infração.',
      howToFixSteps: [
        'Ative o pisca direito (E) com antecedência ao aproximar-se da baía de estacionamento.',
        'Abrande para menos de 15 km/h e alinhe o carro paralelo ao passeio dentro das linhas pintadas.',
        'Imobilize completamente o veículo e aguarde a confirmação de estacionamento concluído.',
      ],
      keyRuleSummary: 'Pisca direito (E), velocidade reduzida e alinhamento dentro das linhas da baía.',
      recommendedCamera: 'orbit',
    };
  }

  // Fallback generic guide
  return {
    category: 'Regra de Circulação',
    whatHappened: event.detail || event.title,
    whyItMatters: `O incumprimento desta norma penaliza o exame e aumenta o risco na estrada segundo o Código de ${country.name}.`,
    howToFixSteps: [
      'Observe o sinal e a posição do veículo neste instante do replay.',
      'Antecipe a manobra reduzindo a velocidade e sinalizando com os piscas (Q / E) quando aplicável.',
      'Cumpra integralmente a prioridade e os limites indicados antes de prosseguir.',
    ],
    keyRuleSummary: event.title,
    recommendedCamera: 'chase',
  };
}
