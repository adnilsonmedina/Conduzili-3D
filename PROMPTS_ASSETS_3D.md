# Prompts Prontos para Criar TODOS os Assets 3D do Simulador

Este ficheiro contém os **prompts prontos a copiar e colar** para gerar **100% dos assets 3D** do simulador (`src/game/assetPipeline.ts`), acompanhados das **melhores plataformas/programas** para gerar cada categoria com qualidade profissional e peso leve para telemóveis / Flutter WebView.

> **Regra de ouro (truque profissional)**:
> Para **carros, prédios, árvores e personagens**, o resultado fica **3× mais realista** se fizer em **2 passos**:
> 1. Gere primeiro uma **imagem de referência limpa em fundo branco** (usando **Gemini / Imagen 3**, **Midjourney** ou **Flux / Leonardo AI**) com os prompts abaixo.
> 2. Envie essa imagem para o **Meshy AI**, **Tripo3D** ou **Hyper3D Rodin** no modo **Image-to-3D** e exporte em **`.glb` (PBR)**.
> *(Se preferir gerar direto de texto para 3D, os mesmos prompts também funcionam diretamente no Meshy AI, Tripo3D e Hyper3D Rodin!)*

---

## 1. Carro do Aluno (Auto-Escola)
**Ficheiro de destino**: `public/assets/3d/cars/player_school_car.glb`
**Especificação**: ~4,5 m de comprimento, frente virada para `-Z`, 25k–45k triângulos, textura 2K WebP.

### Prompt (Carro de Auto-Escola Europeu/Moderno)
> `Realistic modern compact 5-door European hatchback driving-school car (similar to Volkswagen Golf / Renault Clio), metallic silver-white car paint, clean glossy clearcoat, subtle blue driving school stripe on side doors, compact roof driving-school sign box mounted on top, realistic rubber tires with alloy rims, detailed LED headlights and red taillights, dark tinted windows with clean simple dark interior silhouette, neutral studio lighting, orthographic three-quarter front view on pure solid white background, game-ready clean 3D asset topology, PBR materials, no ground shadows, no text watermark`

---

## 2. Todos os 7 Veículos de Tráfego (IA)
**Pasta de destino**: `public/assets/3d/cars/`
**Especificação**: 6k–12k triângulos cada, textura 1K WebP, frente virada para `-Z`.

### 2.1 Sedan Urbano (`traffic_sedan.glb`)
> `Realistic modern 4-door mid-size city sedan car, metallic dark navy blue paint, clean glossy PBR finish, realistic alloy wheels and rubber tires, crisp headlights and taillights, semi-tinted dark windows, game-ready low-mid poly 3D vehicle asset, isolated on pure solid white background, neutral studio lighting, no logos, no ground shadow`

### 2.2 SUV Familiar (`traffic_suv.glb`)
> `Realistic modern 5-door compact urban SUV crossover vehicle, pearl white metallic body with matte black wheel arches and roof rails, modern alloy rims, LED headlights, dark glass windows, game-ready low-mid poly 3D car model, clean proportions, isolated on pure solid white background, neutral even studio lighting, no text, no shadow`

### 2.3 Hatchback Compacto (`traffic_hatchback.glb`)
> `Realistic modern 5-door compact European city hatchback car, vibrant crimson red metallic paint, black side mirrors, realistic rubber tires and silver rims, clean headlights and rear lights, dark tinted glass, game-ready optimized 3D asset, isolated on pure white background, neutral studio lighting, no watermark`

### 2.4 Carrinha / Van Comercial (`traffic_van.glb`)
> `Realistic modern European commercial delivery van (similar to Ford Transit / Mercedes Sprinter), clean matte white body with subtle grey lower bumper trim, steel wheels with rubber tires, side mirrors, clean headlights and red rear brake lights, dark cabin windows, game-ready low-mid poly 3D vehicle asset, isolated on pure white background, even lighting`

### 2.5 Autocarro Urbano (`traffic_bus.glb`)
> `Realistic modern low-floor European city transit bus, 10.5 meters long, sleek white and royal blue livery with subtle yellow accent line, large dark tinted passenger windows, realistic rubber bus tires, dual front headlights, side mirrors, clean roof AC unit, game-ready optimized 3D vehicle asset, isolated on pure solid white background, neutral studio lighting, no readable text`

### 2.6 Camião de Carga (`traffic_truck.glb`)
> `Realistic modern medium-duty cab-over European cargo box truck, dark blue metallic cab with clean white corrugated aluminum cargo box, realistic heavy-duty truck tires, side underrun bars, mirrors, headlights and rear taillights, game-ready low-mid poly 3D vehicle model, isolated on pure white background, even studio lighting, no logos`

### 2.7 Motocicleta Urbana (`traffic_motorcycle.glb`)
> `Realistic modern urban commuter motorcycle (naked street bike), glossy graphite grey and metallic black frame, realistic rubber motorcycle tires with spoked rims, front headlight, side mirrors, exhaust pipe, clean compact geometry, game-ready low-mid poly 3D asset, isolated on pure solid white background, neutral studio lighting, no rider`

---

## 3. Personagens / Peões Realistas (Prontos para Animação `Walk` & `Idle`)
**Pasta de destino**: `public/assets/3d/pedestrians/`
**Especificação**: 1,72 m de altura, **sempre em A-Pose ou T-Pose** para carregar no **Adobe Mixamo** e aplicar animações `Walk` (*In Place*) e `Idle`. 5k–10k triângulos cada.

### 3.1 Peão Masculino Casual (`pedestrian_01.glb`)
> `Full-body realistic modern adult man pedestrian standing symmetrically in clean A-pose, arms slightly away from body, wearing navy casual jacket, white t-shirt, slim dark denim jeans and clean sneakers, realistic natural proportions, clean stylized-realistic PBR skin and fabric textures, game-ready character 3D model, isolated on pure solid white background, front view, neutral studio lighting, no accessories in hands`

### 3.2 Peão Feminino Casual (`pedestrian_02.glb`)
> `Full-body realistic modern adult woman pedestrian standing symmetrically in clean A-pose, arms slightly separated from torso, wearing olive green trench coat, beige sweater, dark trousers and ankle boots, shoulder-length brown hair neatly shaped for low-poly 3D mesh, realistic proportions, PBR clothing textures, game-ready 3D character asset, pure solid white background, front view, neutral studio lighting`

### 3.3 Estudante com Mochila (`pedestrian_03.glb`)
> `Full-body realistic young university student standing symmetrically in clean A-pose, wearing burgundy hoodie, dark joggers, casual trainers and a neat dark backpack resting tightly on shoulders, natural proportions, realistic PBR fabric textures, game-ready low-poly character 3D model, pure solid white background, front view, even lighting`

### 3.4 Executiva Urbana (`pedestrian_04.glb`)
> `Full-body realistic urban businesswoman standing symmetrically in clean A-pose, wearing tailored charcoal blazer, light blue shirt, dark straight pants and flat loafers, hair tied in neat bun for clean 3D silhouette, realistic proportions, PBR textures, game-ready 3D character asset, pure solid white background, front view, neutral lighting`

### 3.5 Idoso / Sénior (`pedestrian_05.glb`)
> `Full-body realistic senior man pedestrian in his late 60s standing symmetrically in clean A-pose, short grey hair, wearing warm beige knitted cardigan over collared shirt, grey trousers and comfortable brown walking shoes, realistic natural proportions, PBR clothing textures, game-ready 3D character, isolated on pure white background, front view, even studio lighting`

### 3.6 Agente de Trânsito / Polícia (`pedestrian_06.glb`)
> `Full-body realistic European traffic police officer standing symmetrically in clean A-pose, wearing dark navy uniform trousers and shirt, high-visibility neon yellow reflective traffic safety vest, peaked police cap and black boots, clean realistic proportions, PBR materials, game-ready 3D character asset, isolated on pure white background, front view, neutral studio lighting`

---

## 4. Prédios e Arquitetura Urbana Modular
**Pasta de destino**: `public/assets/3d/buildings/`
**Especificação**: 2k–6k triângulos cada, base plana exatamente em `y = 0`, textura 1K WebP.

### 4.1 Prédio Residencial Europeu (`building_european_01.glb`)
> `Realistic 4-story European residential apartment building, warm cream stucco facade, terracotta tiled pitched roof, recessed glass windows with dark shutters and wrought-iron Juliet balconies, ground floor stone entrance door and small shopfront, clean modular rectangular footprint, PBR architectural textures, game-ready low-mid poly 3D building asset, isolated on pure white background, isometric three-quarter view, even daylight`

### 4.2 Prédio Moderno de Vidro e Betão (`building_modern_01.glb`)
> `Realistic 6-story modern urban mixed-use apartment and office building, architectural light grey concrete panels, warm timber accent louvers, reflective dark glass curtain windows, ground floor modern retail storefront with clean awning, flat roof with discreet HVAC boxes, modular rectangular base, game-ready PBR 3D architectural asset, isolated on pure white background, even lighting`

### 4.3 Edifício Comercial / Café de Esquina (`building_shop_01.glb`)
> `Realistic 3-story European city commercial building, ground floor modern bakery and cafe storefront with large glass display windows and dark green fabric awning, upper floors painted soft ochre plaster with white window frames and small balconies, clean rectangular footprint, game-ready low-mid poly PBR 3D building, isolated on pure white background, neutral lighting`

### 4.4 Moradia / Casa Suburbana (`building_house_01.glb`)
> `Realistic modern 2-story European suburban family house, clean white plaster walls, warm grey stone base trim, terracotta roof tiles, large glass windows, small front porch and garage door, compact rectangular base, PBR textures, game-ready low-poly 3D architectural asset, isolated on pure white background, even daylight`

### 4.5 Torre Empresarial / Centro Urbano (`building_tower_01.glb`)
> `Realistic 8-story contemporary urban office tower, brushed aluminum mullions, dark blue-grey reflective glass facade, stone-clad modern lobby entrance at ground level, clean geometric silhouette, modular square base, game-ready optimized PBR 3D building asset, isolated on pure white background, neutral studio lighting`

### 4.6 Escola / Edifício Institucional (`building_school_01.glb`)
> `Realistic 3-story modern public building or driving-school academy headquarters, clean light beige brick and concrete facade, symmetrical rows of wide glass windows, covered modern entrance canopy with glass doors, flat roof, modular rectangular footprint, PBR textures, game-ready 3D building asset, isolated on pure white background, even daylight`

---

## 5. Natureza: Árvores, Palmeiras e Montanhas
**Pasta de destino**: `public/assets/3d/nature/`
**Especificação**: Árvores 1k–2,5k triângulos; Montanhas 2k–8k triângulos.

### 5.1 Árvore Urbana — Carvalho / Plátano (`tree_oak.glb`)
> `Realistic European city street oak tree, natural textured dark brown bark trunk branching cleanly into full lush green foliage canopy, realistic organic leaf clusters optimized for games, clean root base flush with flat ground, game-ready low-mid poly PBR 3D tree asset, isolated on pure solid white background, neutral daylight, no shadow`

### 5.2 Palmeira Costeira / Avenida (`tree_palm.glb`)
> `Realistic tall Mediterranean coastal palm tree (Canary Island date palm), textured ringed brown trunk, vibrant arching green palm fronds arranged naturally at crown, clean straight base for street boulevard placement, game-ready low-poly PBR 3D nature asset, isolated on pure white background, even daylight`

### 5.3 Pinheiro de Serra (`tree_pine.glb`)
> `Realistic European mountain maritime pine tree, rugged reddish-brown bark trunk with layered deep green pine needle canopy, natural asymmetric organic silhouette, game-ready low-poly PBR 3D tree asset, isolated on pure solid white background, neutral daylight`

### 5.4 Cordilheira / Montanha Panorâmica (`mountain_ridge.glb`)
> `Realistic distant coastal mountain ridge 3D terrain mesh, sculpted limestone rock cliffs mixed with natural Mediterranean green scrubland and dry grass slopes, wide natural elongated ridge base, photorealistic PBR rock and foliage textures, game-ready low-poly background environment asset, isolated on pure white background, even lighting`

---

## 6. Estradas e Pisos — Texturas PBR Seamless (2K)
**Pasta de destino**: `public/assets/3d/textures/`
*(Precisa de 3 mapas por material: `albedo`, `normal` e `roughness`)*

### 6.1 Asfalto Urbano Realista (`road_asphalt_*.webp`)
> `Seamless tileable top-down PBR texture of realistic European city asphalt road surface, dark charcoal aggregate bitumen grain, subtle tire wear tracks, micro-cracks and fine mineral speckles, completely flat orthographic top-down view, even diffuse lighting, zero shadows, 2048x2048 game texture, paired with normal map and roughness map`

### 6.2 Passeio / Calçada Urbana (`sidewalk_paving_*.webp`)
> `Seamless tileable top-down PBR texture of clean European grey concrete sidewalk paving slabs with subtle mortar joints and realistic fine concrete grain, orthographic flat view, zero shadows, even diffuse lighting, 2048x2048 game texture`

---

## 7. Céu e Reflexos HDRI 360° (`.hdr`)
**Pasta de destino**: `public/assets/3d/env/city_sky_1k.hdr`

### Prompt para Gerador de Skybox / HDRI 360° (Blockade Labs Skybox AI)
> `360 equirectangular HDRI sky environment, crisp clear European late morning blue sky with soft scattered realistic white cumulus clouds, bright natural high sun for realistic car paint and wet road reflections, distant low soft horizon haze, photorealistic outdoor lighting, no buildings, no trees, no ground clutter`

*(Dica: Para o melhor resultado possível de reflexos metálicos e estrada molhada, um `.hdr` real fotografado em 32-bit no **Poly Haven** é ainda mais realista que um gerado por IA!)*

---

## 8. Qual Programa ou Plataforma Usar para Cada Asset?

| Categoria | Melhor Plataforma / Programa | Passo a passo rápido |
| :--- | :--- | :--- |
| **Passo 1 (Opcional, mas recomendado): Imagem de referência limpa** | **Google Gemini (Imagen)**, **Leonardo AI** ou **Midjourney** | Cole o prompt acima → gere a imagem em fundo branco limpo → baixe em PNG. |
| **Passo 2: Carros, Prédios, Árvores e Montanhas (`.glb`)** | **Meshy AI** (`meshy.ai`), **Tripo3D** (`tripo3d.ai`) ou **Hyper3D Rodin** (`hyper3d.ai`) *(ou grátis open-source: **Hunyuan3D 2.0** no Hugging Face)* | Use **Image-to-3D** com a imagem do Passo 1 (ou **Text-to-3D** com o prompt direto) → ative **PBR Textures** → defina *Polycount* baixo/médio → exporte em **`.glb`**. |
| **Personagens / Peões Animados (`Walk` + `Idle`)** | **1)** Crie o humano no **Ready Player Me** (`readyplayer.me`) ou **Meshy AI** (em A-Pose) → **2)** Anime grátis no **Adobe Mixamo** (`mixamo.com`) | No Mixamo, faça upload do boneco → baixe **Walking** *(marque "In Place"!)* e **Idle** → junte as 2 animações no **Blender** e exporte em `.glb`. |
| **Estradas PBR (Albedo + Normal + Roughness)** | **AmbientCG** (`ambientcg.com` — grátis CC0) ou **Poly Haven** (`polyhaven.com`) *(ou IA: **Polycam Material Generator** / **WithPoly** / **Meshy AI Texture**)* | Baixe **Asphalt 2K** já com os 3 mapas prontos (`Color`, `NormalGL`, `Roughness`). |
| **Céu HDRI (`.hdr`)** | **Poly Haven** (`polyhaven.com/hdris` — 100% grátis CC0) ou **Blockade Labs Skybox AI** (`skybox.blockadelabs.com`) | Baixe em resolução **1K `.hdr`** (pesa só ~1,5 MB e dá reflexos fotorrealistas instantâneos). |
| **Ajuste Final & Compressão Mobile (Obrigatório)** | **Blender** (`blender.org`, grátis) + **`gltf-transform`** (CLI grátis) | No Blender: vire a frente do carro para **`-Z`** e confira a escala. Depois comprima tudo com Draco + WebP: `npx @gltf-transform/cli optimize entrada.glb saida.glb --compress draco --texture-compress webp --texture-size 1024` |

---

## 9. Checklist Completo (Zero Assets em Falta)

- [ ] `public/draco/` (copiado de `node_modules/three/examples/jsm/libs/draco/gltf/`)
- [ ] `public/assets/3d/env/city_sky_1k.hdr`
- [ ] `public/assets/3d/textures/road_asphalt_albedo.webp`, `normal.webp`, `roughness.webp`
- [ ] `public/assets/3d/cars/player_school_car.glb`
- [ ] `public/assets/3d/cars/traffic_sedan.glb`, `traffic_suv.glb`, `traffic_hatchback.glb`, `traffic_van.glb`, `traffic_bus.glb`, `traffic_truck.glb`, `traffic_motorcycle.glb`
- [ ] `public/assets/3d/pedestrians/pedestrian_01.glb` … `pedestrian_06.glb`
- [ ] `public/assets/3d/buildings/building_european_01.glb`, `building_modern_01.glb`, `building_shop_01.glb`, `building_house_01.glb`, `building_tower_01.glb`, `building_school_01.glb`
- [ ] `public/assets/3d/nature/tree_oak.glb`, `tree_palm.glb`, `tree_pine.glb`, `mountain_ridge.glb`
- [ ] Preencher os caminhos em `REALISM_ASSET_MANIFEST` no ficheiro `src/game/assetPipeline.ts`
