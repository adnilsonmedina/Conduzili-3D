# Guia de Arquitetura e Integração — Simulador 3D (Three.js) ↔ App Flutter + Supabase

> **Documento de contexto técnico para o Agente de IA no Antigravity IDE.**
> Este documento descreve integralmente a arquitetura deste simulador 3D de condução (React + TypeScript + Three.js), os seus contratos de dados, APIs públicas do motor 3D e o plano técnico completo para integrá-lo num **app Flutter existente (Material Design + `shadcn_ui` mobile)** partilhando o **mesmo banco de dados Supabase** como fonte única de verdade.

---

## 1. Visão Geral do Objetivo

O utilizador já possui um **app Flutter** de ensino de Código da Estrada (com Material Design + `shadcn_ui` mobile e Supabase). A arquitetura pretendida é:

1. **Flutter é o app principal e o dono da experiência:**
   * Login/autenticação de alunos, professores e escolas via **Supabase Auth**.
   * Toda a interface de gestão (menus, regras por país, biblioteca de sinais, aulas do professor, desafios entre alunos da escola, ranking Top 10, recompensas/XP, relatório final) é renderizada **nativamente em Flutter (Material + `shadcn_ui`)**.
   * O Flutter regista todos os resultados, eventos de infrações, duelos, aulas e recompensas no **Supabase**.
2. **Este projeto (Three.js) atua como Motor 3D Embebido (`Embed / Engine Mode`):**
   * Corre dentro do Flutter via `flutter_inappwebview` (servido por `InAppLocalhostServer` a partir de assets compilados `dist/`, ou via URL HTTPS própria).
   * Em modo embed (`?embed=1`), oculta menus/modais React e apresenta **apenas o mundo 3D, controlos táteis mobile, HUD mínimo de condução e o player de Replay 3D**.
   * **Não possui base de dados própria isolada:** recebe em tempo de execução as **regras de trânsito por país**, os **sinais rodoviários (incluindo códigos, regras e opcionalmente imagens/texturas do Supabase Storage)** e os **percursos/aulas** enviados pelo Flutter (ou lidos diretamente do mesmo Supabase).
3. **Supabase é a Fonte Única de Verdade (Single Source of Truth):**
   * Alterar um limite de velocidade, um sinal, uma penalização ou criar uma aula prática no Supabase/Flutter reflete-se **automaticamente** tanto no estudo teórico do Flutter quanto nas estradas 3D do simulador.

---

## 2. Inventário Técnico deste Repositório (Simulador 3D)

**Stack atual:** React 19 + TypeScript + Vite 8 + Three.js 0.187 + Tailwind CSS 4 + Express (`server.ts` apenas para endpoints locais de demonstração em memória/ficheiro que serão substituídos pelo Supabase).

### 2.1. Núcleo do Motor 3D (`src/game/`) — **MANTER E EMBEBER**

| Ficheiro | Responsabilidade | Ação na Integração |
| :--- | :--- | :--- |
| `src/game/TrafficWorldEngine.ts` | Motor 3D principal (~10.000 linhas): renderização WebGL, física do veículo, curvas C², colisões carro-carro/edifícios/rails, trânsito AI (carros, autocarros, camiões, motas, bicicletas), semáforos inteligentes, peões em passadeiras e passeios, rotundas 3D, entroncamentos, polícia/multas/reboque, gravação e reprodução de **Replay 3D** frame-a-frame e avaliação de regras em tempo real. | **Manter intacto.** Expor via Ponte JS (`window.ViaRealBridge`) e adicionar perfil opcional de performance mobile (`dpr <= 1.5`). |
| `src/game/roadSpline.ts` | Geometria procedural C² contínua de estradas curvas (`sweep_right`, `sweep_left`, `arc_right`, `arc_left`, `s_right_left`, `s_left_right`), asfalto, passeios extrudidos, rails metálicos W-beam e placas refletoras de balizamento (chevrons). | **Manter intacto.** |
| `src/game/models.ts` | Modelos 3D procedurais (carro do aluno com interior/volante/piscas, veículos AI, polícia, reboque, peões articulados, sinais 3D, semáforos, edifícios, árvores, rotundas, cones). | **Manter.** Opcionalmente aceitar `Texture` externa carregada de `image_url` nos sinais. |
| `src/game/textures.ts` | Gerador procedural de texturas PBR (asfalto, passeios, relva, marcas rodoviárias, faces dos 27 tipos de sinais). | **Expandir** para permitir override de textura de qualquer `SignType` via `image_url` do Supabase Storage (com fallback para o desenho procedural). |
| `src/game/ParkingAssistant3D.ts` | Assistente 3D luminoso no chão para estacionamento paralelo e meta final. | **Manter intacto.** |
| `src/game/CanvasFallbackRenderer.ts` | Fallback 2D caso um dispositivo não suporte WebGL. | **Manter intacto.** |
| `src/game/audio.ts` | Motor de som procedural Web Audio API (motor RPM, piscas, travagem, buzinas, sirene, colisão). | **Manter.** Garantir desbloqueio de `AudioContext` no primeiro toque mobile. |
| `src/game/types.ts` | Todos os contratos TypeScript (`CountryCodeConfig`, `RouteDefinition`, `RoadCurveSegment`, `SignType`, `RuleEvent`, `HudSnapshot`, `ReplaySnapshot`, etc.). | **Usar como contrato canónico** entre Dart (Flutter), Supabase e TypeScript. |
| `src/game/routes.ts` | 4 percursos base (`full_exam`, `urban_practice`, `boulevard_multilane`, `highway_multilane`) com curvas C² e sinais adaptados dinamicamente ao `CountryCodeConfig`. | **Manter** como percursos padrão; também aceita rotas vindas do Supabase. |
| `src/game/teacherBuilder.ts` | Construtor de aulas práticas por nós (`roundabout`, `crossroad_signal`, `crossroad_stop`, `crossroad_yield`, `t_right`, `t_left`, `curve_right`, `curve_left`, `curve_s`, `crosswalk`, `school_zone`, `roadworks`, `no_overtake_lights`, `parking_bay`). Compila `TeacherLessonConfig` → `RouteDefinition` + `BuiltTeacherStation[]`. | **Partilhar lógica:** o Flutter guarda `TeacherLessonConfig` (JSONB) no Supabase e envia para o motor 3D compilar a estrada com `buildTeacherLessonRoute()`. |
| `src/game/replayCoach.ts` | Gera explicação estruturada (`whatHappened`, `whyItMatters`, `howToFixSteps`, `keyRuleSummary`) e o texto de voz (`buildReplayVoiceScript`) para cada erro no Replay. | **Manter** e encaminhar o script de voz para o Flutter (`flutter_tts`). |
| `src/game/instructor.ts` | Instrutor virtual em tempo real ("Instrutor Carlos") com fila de prioridade de 4 níveis (LOW, NORMAL, HIGH, EMERGENCY). | **Adaptar saída de voz:** em modo embed, delegar `speak(text, lang)` para o Flutter (`flutter_tts`) em vez de `window.speechSynthesis`. |
| `src/game/countries.ts` | Configurações iniciais de países (Cabo Verde, Portugal, Brasil, Angola, Moçambique, etc.) e mapeamento de 27 `SignType`. | **Usar apenas como fallback/seed** para popular o Supabase; em produção os dados vêm do Supabase. |
| `src/game/competition.ts` | Lógica de comparação de duelos (`evaluateLocalDuelWinner`), XP, patentes (`DRIVER_RANKS`), 10 conquistas (`REWARD_BADGES`) e helpers de API. | **Migrar persistência para Supabase** (lógica de pontuação/desempate pode ser replicada em Dart ou Postgres RPC). |

### 2.2. Componentes UI React (`src/components/`) — **O QUE MANTER vs. MIGRAR PARA FLUTTER**

* **Manter no WebView (em modo embed):**
  * `VisualDrivingControls.tsx` — evoluir para controlos táteis mobile confortáveis (pedais, direção, piscas, luzes, buzina, câmara).
  * `ParkingAssistantHud.tsx` — guia visual de alinhamento durante o estacionamento.
  * `ReplayHudOverlay.tsx` — controlos do Replay 3D (timeline com marcadores de erro, velocidade 0.25x–2x, câmaras Atrás/Aérea/360°/Interior, explicação do erro).
  * `PoliceOverlay.tsx` — overlay curto de multa/paragem policial durante a simulação.
  * `InstructorAvatarCard.tsx` — legenda discreta da instrução falada em tempo real.
* **Substituir por ecrãs nativos Flutter (Material + `shadcn_ui`):**
  * `CountryRulesModal.tsx` → Gestão/seleção de país e regras no Flutter (lido do Supabase).
  * `SignGuideModal.tsx` → Guia de sinais já existente no Flutter (lido do Supabase).
  * `TeacherLessonModal.tsx` → Construtor de aulas práticas do professor em Flutter (grava `TeacherLessonConfig` JSONB no Supabase).
  * `ChallengeHubModal.tsx` & `DuelComparisonModal.tsx` → Desafios entre alunos da escola no Flutter + Supabase Realtime/queries.
  * `LeaderboardRewardsModal.tsx` → Ranking Top 10 da escola/global e recompensas/medalhas no Flutter.
  * `ExamReportModal.tsx` → Relatório final nativo no Flutter (com botão **"Rever Erros em Replay 3D"** que reabre o WebView direto no modo Replay!).

---

## 3. API Pública já Pronta no `TrafficWorldEngine`

O motor 3D **já expõe quase tudo o que o Flutter precisa** sem precisar reescrever lógica interna:

```ts
// Configuração de País, Regras, Percurso e Ambiente
engine.setCountryConfig(country: CountryCodeConfig): void;
engine.setSessionMode(mode: 'exam' | 'guided'): void;
engine.applyTimeOfDay(tod: 'morning' | 'golden' | 'dusk'): void;
engine.setPoliceModeEnabled(enabled: boolean): void;
engine.setParkingAssistEnabled(enabled: boolean): void;
engine.setInstructorSeated(visible: boolean): void;
engine.setMuted(muted: boolean): void;

// Carregamento e Execução de Rotas / Aulas do Professor
engine.loadRoute(routeId: RouteId): void;
engine.loadCustomRoute(route: RouteDefinition): void;
engine.startDriving(routeId?: RouteId): void;
engine.startDrivingCustomRoute(route: RouteDefinition): void;
engine.teleportToRoadZ(targetZ: number): void; // Teleporte instantâneo do professor para qualquer estação
engine.togglePause(): void;
engine.returnToMenu(): void;

// Controlos Táteis e Condução (já existem no engine!)
engine.setTouchControl(control: 'up' | 'down' | 'left' | 'right', active: boolean): void;
engine.toggleLeftBlinker(): void;
engine.toggleRightBlinker(): void;
engine.toggleHazardLights(): void;
engine.cycleHeadlights(): void;
engine.setHeadlightMode(mode: 'off' | 'dipped' | 'high'): void;
engine.triggerHorn(active: boolean): void;
engine.setCameraMode(mode: 'chase' | 'aerial' | 'orbit' | 'cockpit' | 'hood'): void;
engine.cycleCameraMode(): void;
engine.dismissPoliceFine(): void;

// Modo Replay 3D (com câmaras Atrás, Aérea, 360° e Interior + salto para erros)
engine.enterReplay(focusEventId?: string, returnPhase?: 'finished' | 'paused'): boolean;
engine.exitReplay(target?: 'return' | 'menu'): void;
engine.setReplayPlaying(playing: boolean): void;
engine.toggleReplayPlaying(): void;
engine.seekReplay(timeSec: number): void;
engine.jumpToReplayError(eventId: string, pauseAtError?: boolean): void;
engine.setReplaySpeed(rate: 0.25 | 0.5 | 1 | 2): void;
engine.setReplayCameraPreset(preset: 'chase' | 'aerial' | 'orbit' | 'cockpit'): void;
engine.setReplayAutoPauseOnErrors(enabled: boolean): void;
engine.getReplaySnapshot(): ReplaySnapshot;
```

---

## 4. Contrato da Ponte JavaScript (`Flutter ↔ Simulador 3D`)

Para desacoplar o motor 3D da UI React, criar um módulo `src/bridge/flutterBridge.ts` ativado quando a URL tiver `?embed=1` (ou quando `window.flutter_inappwebview` existir).

### 4.1. Mensagens `Flutter → Simulador 3D`

O Flutter chama `window.ViaRealBridge.dispatch(action)` via `controller.evaluateJavascript(...)`:

```ts
export type FlutterToSimCommand =
  | {
      type: 'INIT_SESSION';
      payload: {
        student: {
          userId: string;
          displayName: string;
          schoolId?: string;
          role: 'student' | 'teacher' | 'admin';
        };
        /** Regras, limites e sinais montados a partir do Supabase */
        countryConfig: CountryCodeConfig;
        /** Opcional: URLs de imagens do Supabase Storage para substituir faces de sinais 3D */
        customSignImageUrls?: Partial<Record<SignType, string>>;
        /** Usar um percurso built-in OU uma aula do professor OU uma RouteDefinition completa */
        routeSource:
          | { kind: 'builtin'; routeId: 'full_exam' | 'urban_practice' | 'boulevard_multilane' | 'highway_multilane' }
          | { kind: 'teacher_lesson'; lesson: TeacherLessonConfig }
          | { kind: 'custom_route'; route: RouteDefinition };
        sessionMode: 'exam' | 'guided';
        timeOfDay?: 'morning' | 'golden' | 'dusk';
        policeEnabled?: boolean;
        mobilePerformanceMode?: boolean;
        /** Se definido, identifica uma tentativa de desafio/duelo */
        duelContext?: {
          duelId: string;
          challengeCode?: string;
          opponentName?: string;
          role: 'challenger' | 'opponent';
        };
        autoStart?: boolean;
      };
    }
  | { type: 'PAUSE' }
  | { type: 'RESUME' }
  | { type: 'RESTART' }
  | { type: 'ENTER_REPLAY'; payload?: { focusEventId?: string } }
  | { type: 'EXIT_REPLAY' }
  | { type: 'SET_CAMERA'; payload: { mode: CameraMode } }
  | { type: 'TELEPORT_TO_STATION'; payload: { targetZ: number; camera?: ReplayCameraPreset } }
  | { type: 'SET_MUTED'; payload: { muted: boolean } }
  | { type: 'DISPOSE' };
```

### 4.2. Eventos `Simulador 3D → Flutter`

O simulador envia eventos via `window.flutter_inappwebview.callHandler('ViaRealEvent', payload)` (com fallback `window.parent.postMessage` para Web):

```ts
export type SimToFlutterEvent =
  | { type: 'ENGINE_READY'; payload: { webglSupported: boolean; version: string } }
  | { type: 'SESSION_STARTED'; payload: { routeId: string; routeName: string; totalLengthM: number; stations?: BuiltTeacherStation[] } }
  | {
      /** Flutter deve ler em voz alta via flutter_tts (muito mais fiável que Web Speech em WebView) */
      type: 'SPEAK_TEXT';
      payload: {
        text: string;
        lang: string; // ex: 'pt-PT', 'pt-BR'
        priority: 'low' | 'normal' | 'high' | 'emergency';
        source: 'instructor' | 'replay_coach' | 'police';
        interrupt?: boolean;
      };
    }
  | { type: 'STOP_SPEECH' }
  | {
      /** Emitido em tempo real sempre que ocorre uma infração ou cumprimento de regra */
      type: 'RULE_EVENT';
      payload: { event: RuleEvent; currentScore: number };
    }
  | {
      /** Emitido ao terminar o percurso ou ao ser desqualificado — Flutter persiste no Supabase! */
      type: 'SESSION_COMPLETED';
      payload: {
        routeId: string;
        routeName: string;
        countryId: string;
        countryCode: string;
        sessionMode: DrivingSessionMode;
        score: number;
        passed: boolean;
        disqualifiedReason: string | null;
        elapsedSec: number;
        distanceM: number;
        counts: HudSnapshot['counts'];
        events: RuleEvent[];
        replayAvailable: boolean;
        duelContext?: { duelId: string; challengeCode?: string; role: 'challenger' | 'opponent' };
      };
    }
  | { type: 'REPLAY_STATE_CHANGED'; payload: ReplaySnapshot }
  | { type: 'REQUEST_EXIT' };
```

---

## 5. Esquema Supabase Partilhado (Fonte Única de Verdade)

> **Nota para o Agente do Antigravity IDE:**
> Antes de criar qualquer tabela, **inspecione primeiro o esquema Supabase já existente no projeto Flutter** (migrations, models Dart, repositórios). **Reutilize** as tabelas já existentes (`profiles`, `schools`, `countries`, `traffic_signs` ou equivalentes) adicionando apenas as colunas em falta com `ALTER TABLE ... ADD COLUMN IF NOT EXISTS`, e crie apenas as tabelas novas necessárias para o simulador 3D, aulas práticas, sessões, duelos e ranking.

### 5.1. Os 27 `sign_type` suportados nativamente pelo Motor 3D

Qualquer tabela de sinais no Supabase deve ter uma coluna `sim_sign_type` (nullable) que mapeia para o sinal 3D correspondente (e opcionalmente `image_url` no Supabase Storage para desenhar placas personalizadas):

`STOP`, `SPEED_30`, `SPEED_40`, `SPEED_50`, `SPEED_60`, `SPEED_80`, `SPEED_90`, `SPEED_100`, `NO_OVERTAKE`, `END_NO_OVERTAKE`, `PEDESTRIAN_CROSSING`, `SCHOOL_ZONE`, `ROADWORKS`, `YIELD`, `PRIORITY_ROAD`, `ROUNDABOUT`, `ROUNDABOUT_AHEAD`, `CROSSROAD`, `T_JUNCTION_RIGHT`, `T_JUNCTION_LEFT`, `CURVE_RIGHT`, `CURVE_LEFT`, `CURVE_S`, `NO_HORN`, `MANDATORY_LIGHTS`, `NO_STOP_PARK`, `PARKING_END`.

### 5.2. Modelo SQL de Referência (Multi-Escola + Regras Dinâmicas + Competição)

```sql
-- 1. Escolas de Condução (opcional se o app Flutter já tiver tabela de escolas)
create table if not exists public.schools (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  country_code text not null default 'CV',
  created_at timestamptz not null default now()
);

-- 2. Perfis (ligar ao auth.users já existente no Flutter)
-- Se 'profiles' já existir, adicionar apenas as colunas em falta!
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  school_id uuid references public.schools(id) on delete set null,
  full_name text not null,
  role text not null default 'student' check (role in ('student', 'teacher', 'admin')),
  country_code text not null default 'CV',
  xp integer not null default 0,
  stars integer not null default 0,
  runs_completed integer not null default 0,
  perfect_runs integer not null default 0,
  duels_played integer not null default 0,
  duels_won integer not null default 0,
  total_compliant integer not null default 0,
  total_distance_m integer not null default 0,
  clean_streak integer not null default 0,
  best_score integer not null default 0,
  unlocked_badges text[] not null default '{}',
  updated_at timestamptz not null default now()
);

-- 3. Países e Regras de Trânsito (fonte única para Flutter + Simulador 3D)
create table if not exists public.sim_countries (
  id text primary key,                        -- ex: 'cv', 'pt', 'br', 'ao', 'mz'
  code text not null unique,                  -- 'CV', 'PT', 'BR'
  name text not null,
  flag_colors text[] not null default '{"#003893","#ffffff","#cf2027"}',
  speech_lang text not null default 'pt-PT',
  driving_side text not null default 'right' check (driving_side in ('right', 'left')),
  stop_text text not null default 'STOP' check (stop_text in ('STOP', 'PARE')),
  manual_title text not null,
  manual_notes text not null default '',
  manual_pdf_url text,
  locality_names jsonb not null default '{"start":"Centro","mid":"Avenida","end":"Meta"}',
  speeds jsonb not null,                      -- Estrutura exata de CountrySpeedLimits
  rules jsonb not null,                       -- Estrutura exata de CountryRuleSet
  hierarchy text[] not null default '{}',
  is_active boolean not null default true,
  updated_at timestamptz not null default now()
);

-- 4. Sinais de Trânsito por País (usados no estudo teórico Flutter E na estrada 3D)
create table if not exists public.sim_country_signs (
  id uuid primary key default gen_random_uuid(),
  country_id text not null references public.sim_countries(id) on delete cascade,
  sign_type text not null,                    -- Um dos 27 SignType (ou custom)
  code text not null,                         -- ex: 'B23', 'A1a', 'R-1'
  title text not null,
  category text not null check (category in ('Perigo', 'Proibição', 'Obrigação', 'Informação')),
  rule text not null,
  penalty_summary text not null default '',
  image_url text,                             -- Opcional: PNG/SVG no Supabase Storage para textura 3D
  unique (country_id, sign_type)
);

-- 5. Aulas Práticas criadas por Professores (construtor de nós)
create table if not exists public.teacher_lessons (
  id uuid primary key default gen_random_uuid(),
  school_id uuid references public.schools(id) on delete cascade,
  teacher_id uuid not null references public.profiles(id) on delete cascade,
  country_id text not null references public.sim_countries(id),
  title text not null,
  lanes_per_direction smallint not null default 1 check (lanes_per_direction in (1, 2)),
  modules jsonb not null,                     -- Array de TeacherLessonModule (roundabout, curve_right, etc.)
  is_published boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 6. Registo de Sessões Práticas / Exames 3D
create table if not exists public.sim_practice_sessions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  school_id uuid references public.schools(id) on delete set null,
  country_id text not null references public.sim_countries(id),
  route_id text not null,                     -- 'full_exam', 'urban_practice', 'teacher_custom', etc.
  route_name text not null,
  teacher_lesson_id uuid references public.teacher_lessons(id) on delete set null,
  session_mode text not null check (session_mode in ('exam', 'guided')),
  score integer not null,
  passed boolean not null,
  disqualified_reason text,
  distance_m integer not null default 0,
  elapsed_sec integer not null default 0,
  compliant_count integer not null default 0,
  minor_errors integer not null default 0,
  medium_errors integer not null default 0,
  grave_errors integer not null default 0,
  very_grave_errors integer not null default 0,
  xp_gained integer not null default 0,
  stars_earned smallint not null default 0,
  created_at timestamptz not null default now()
);

-- 7. Eventos/Erros detalhados de cada sessão (para histórico pedagógico e revisão)
create table if not exists public.sim_session_events (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null references public.sim_practice_sessions(id) on delete cascade,
  timestamp_sec real not null,
  distance_m integer not null,
  rule_code text not null,
  title text not null,
  detail text not null,
  sanction_note text,
  severity text not null check (severity in ('compliant', 'minor', 'medium', 'grave', 'very_grave')),
  points_delta integer not null,
  sign_type text,
  speed_kmh real,
  active_speed_limit integer
);

-- 8. Desafios / Duelos entre Alunos da Escola
create table if not exists public.sim_student_duels (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,                  -- ex: 'VR-7K4M'
  school_id uuid references public.schools(id) on delete cascade,
  country_id text not null references public.sim_countries(id),
  route_id text not null,
  route_name text not null,
  teacher_lesson_id uuid references public.teacher_lessons(id) on delete set null,
  challenger_id uuid not null references public.profiles(id) on delete cascade,
  challenger_session_id uuid references public.sim_practice_sessions(id) on delete set null,
  challenger_summary jsonb not null,          -- Estrutura DuelRunSummary
  opponent_id uuid references public.profiles(id) on delete set null,
  opponent_session_id uuid references public.sim_practice_sessions(id) on delete set null,
  opponent_summary jsonb,                     -- Estrutura DuelRunSummary
  winner text check (winner in ('challenger', 'opponent', 'tie')),
  winner_reason text,
  status text not null default 'open' check (status in ('open', 'completed', 'cancelled')),
  created_at timestamptz not null default now(),
  completed_at timestamptz
);

-- Índices essenciais para Top 10 rápido por escola / percurso / país
create index if not exists idx_sim_sessions_leaderboard
  on public.sim_practice_sessions (school_id, country_id, route_id, passed desc, score desc, grave_errors asc, elapsed_sec asc);
create index if not exists idx_sim_duels_school_status
  on public.sim_student_duels (school_id, status, created_at desc);
create index if not exists idx_sim_events_session
  on public.sim_session_events (session_id, timestamp_sec asc);
```

### 5.3. Regras de Segurança (RLS) Recomendadas
* **`sim_countries` & `sim_country_signs`:** `SELECT` permitido a todos os utilizadores autenticados; `INSERT/UPDATE/DELETE` apenas para `role = 'admin'` (ou professores autorizados).
* **`teacher_lessons`:** `SELECT` para utilizadores da mesma `school_id` (quando `is_published = true`) ou para o próprio professor; `INSERT/UPDATE/DELETE` apenas para `role in ('teacher', 'admin')` com `teacher_id = auth.uid()`.
* **`sim_practice_sessions` & `sim_session_events`:** `INSERT` apenas para `user_id = auth.uid()`; `SELECT` para o próprio aluno, professores da mesma escola, e visão agregada (View/RPC `get_school_top10`) para o Ranking Top 10 da escola.
* **`sim_student_duels`:** `SELECT` para alunos da mesma escola (ou por `code`); `INSERT` para `challenger_id = auth.uid()`; `UPDATE` de conclusão validado via Postgres RPC (`complete_student_duel`) para evitar batota nos resultados.

---

## 6. Como Fazer os Sinais e Regras Dinâmicas no Motor 3D

1. **Regras e Limites por País:**
   O motor `TrafficWorldEngine` já lê tudo de `this.country` (`speeds`, `rules`, `stopText`, `signs`, `speechLang`). Basta o Flutter construir o objeto `CountryCodeConfig` a partir das linhas de `sim_countries` + `sim_country_signs` do Supabase e enviá-lo no comando `INIT_SESSION`.
2. **Imagens de Sinais Personalizadas do Supabase Storage (`customSignImageUrls`):**
   Em `src/game/textures.ts`, `createProceduralTexturePack` cria `signTextures: Record<SignType, THREE.CanvasTexture>`.
   Para suportar sinais geridos no Flutter/Supabase com imagem própria:
   * Adicionar um método `applyCustomSignImages(urls: Partial<Record<SignType, string>>)` que carrega cada imagem com `THREE.TextureLoader` (`crossOrigin = 'anonymous'`, `colorSpace = THREE.SRGBColorSpace`), redesenha no `CanvasTexture` existente (ou substitui o `map` do material) mantendo o formato da placa 3D (triângulo, círculo, octógono, retângulo).
   * Se `image_url` estiver vazio ou falhar offline, usa automaticamente o desenho procedural de alta resolução já incluído no simulador.
3. **Seed Inicial:**
   Usar `src/game/countries.ts` para gerar um script de seed que popula `sim_countries` e `sim_country_signs` no Supabase com os dados completos de Cabo Verde, Portugal, Brasil, etc., garantindo compatibilidade imediata.

---

## 7. Como Empacotar e Embutir no Flutter

### Opção A — Assets Locais Empacotados com `InAppLocalhostServer` (RECOMENDADA para App Mobile)
1. No projeto do simulador 3D, configurar `base: './'` no `vite.config.ts` e correr `npm run build` (gera `dist/`).
2. Copiar a pasta `dist/` para `assets/simulator_3d/` no projeto Flutter (e declarar no `pubspec.yaml`).
3. Usar `flutter_inappwebview` com `InAppLocalhostServer(documentRoot: 'assets/simulator_3d')` a abrir `http://localhost:8080/index.html?embed=1`.
   * **Vantagens:** abre em < 1 segundo, funciona com internet lenta, sem problemas de CORS/ES Modules, controlo total de versão junto com o app Flutter.

### Opção B — Hospedagem HTTPS (ex.: Cloudflare Pages / Vercel / Cloud Run)
* O `InAppWebView` abre `https://sim.teudominio.com/?embed=1`.
* **Vantagem:** permite atualizar o motor 3D sem publicar nova versão na Play Store / App Store.

### Pacotes Flutter Recomendados
* `flutter_inappwebview` — WebView WebGL com suporte sólido a JS Handlers e `InAppLocalhostServer`.
* `supabase_flutter` — autenticação, queries, Storage e Realtime (já existente no app).
* `flutter_tts` — leitura nativa em voz alta das instruções do Instrutor Carlos e do Replay Voice-Over (substitui `window.speechSynthesis` que é instável em WebViews mobile).

### Ajustes Obrigatórios de UX Mobile
1. **Orientação Horizontal (Landscape):** ao entrar em `Simulator3DScreen`, chamar `SystemChrome.setPreferredOrientations([DeviceOrientation.landscapeLeft, DeviceOrientation.landscapeRight])` e `SystemChrome.setEnabledSystemUIMode(SystemUiMode.immersiveSticky)`. Restaurar no `dispose()`.
2. **Ciclo de Vida (`WidgetsBindingObserver`):** quando o app vai para `AppLifecycleState.paused`, enviar `{ type: 'PAUSE' }` para o WebView e parar `flutter_tts`.
3. **Perfil de Performance WebGL Mobile:** quando `mobilePerformanceMode: true`, limitar `renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5))`, usar shadow map `1024x1024` (em vez de `2048`) e manter o render loop estável a 30–60 FPS em Androids intermédios.
4. **Controlos Táteis:** garantir que `VisualDrivingControls.tsx` suporte multi-touch (ex.: acelerar com o polegar direito enquanto vira com o polegar esquerdo usando `onPointerDown`/`onPointerUp`/`onPointerCancel` ligados a `engine.setTouchControl(...)`).

---

## 8. Roteiro de Implementação para o Agente no Antigravity IDE

Execute estas fases em ordem, **sempre inspecionando primeiro o código Flutter e o esquema Supabase já existentes**:

### Fase 1 — Auditoria do Projeto Flutter + Supabase Existente
* Mapear estrutura de pastas do app Flutter, tabelas já existentes no Supabase (auth, perfis, países, sinais), tema Material + `shadcn_ui` e gestão de estado usada (Riverpod / Bloc / Provider / GetX).
* Identificar que tabelas de sinais/regras já existem e definir o mapeamento exato para `CountryCodeConfig` e `sim_sign_type`.

### Fase 2 — Migrações SQL e Seed no Supabase
* Criar migração SQL incremental (reutilizando tabelas existentes sempre que possível) para `sim_countries`, `sim_country_signs`, `teacher_lessons`, `sim_practice_sessions`, `sim_session_events` e `sim_student_duels`, mais políticas RLS e RPCs de ranking Top 10 e conclusão de duelo.
* Fazer seed inicial dos países e sinais a partir de `src/game/countries.ts`.

### Fase 3 — Preparar Modo Embed + Ponte JS no Simulador 3D
* Criar `src/bridge/flutterBridge.ts` com `window.ViaRealBridge` implementando `FlutterToSimCommand` e `SimToFlutterEvent`.
* Em `src/App.tsx`: quando `?embed=1`, esconder todos os menus/modais de gestão, aguardar `INIT_SESSION` e mostrar apenas a viewport 3D + HUD mínimo + controlos multi-touch + Replay Overlay.
* Em `src/game/instructor.ts` e `src/game/replayCoach.ts`: em modo embed, emitir `SPEAK_TEXT` para o Flutter em vez de chamar `window.speechSynthesis`.
* Em `src/game/textures.ts` / `TrafficWorldEngine.ts`: adicionar suporte a `customSignImageUrls` e `mobilePerformanceMode`.
* Configurar `base: './'` no `vite.config.ts` para build portátil em `dist/`.

### Fase 4 — Criar o Ecrã `Simulator3DScreen` no Flutter
* Adicionar `flutter_inappwebview` e `flutter_tts` ao `pubspec.yaml`.
* Implementar `Simulator3DScreen` (Landscape + fullscreen + ciclo de vida + ponte JS + `flutter_tts`).
* Ao receber `SESSION_COMPLETED`, gravar a sessão e `sim_session_events` no Supabase, calcular XP/estrelas/conquistas, atualizar duelo se aplicável, e abrir o ecrã de resultados nativo em Flutter (com opção de reentrar no Replay 3D para rever os erros com voz).

### Fase 5 — Ecrãs Nativos em Flutter (Material + `shadcn_ui`)
* **Hub do Simulador 3D** (acessível após login): escolher Modo Prática Guiada ou Exame, país (do Supabase), percurso ou aula do professor.
* **Desafios entre Alunos da Escola:** criar desafio após corrida (gera código/convite na escola), listar desafios abertos dos colegas, aceitar e comparar resultados lado a lado.
* **Ranking Top 10 & Recompensas:** classificação da escola e global, XP, patentes e 10 medalhas.
* **Estúdio do Professor (para utilizadores com `role = 'teacher'`):** construtor de nós (rotunda, cruzamento, semáforo, entroncamento, curva à direita/esquerda/S, passadeira, zona escolar, obras, estacionamento) que grava `TeacherLessonConfig` diretamente em `teacher_lessons` no Supabase.

### Fase 6 — Validação End-to-End
* Testar login → carregamento de regras/sinais do Supabase → condução 3D em Android/iOS com controlos multi-touch → voz do Instrutor Carlos via `flutter_tts` → gravação no Supabase → Replay 3D dos erros → duelo entre 2 alunos da mesma escola → atualização do Top 10.
