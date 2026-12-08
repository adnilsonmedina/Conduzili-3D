# Guia Prático de Realismo 3D (A Sua Parte)

O motor Three.js do simulador já está equipado com:
- **Física realista de condução**: caixa manual (5 marchas + R) ou automática, ponto de embreagem progressivo, curva de torque/RPM, motor que vai abaixo (stall) + ignição, suspensão independente nas 4 rodas e aderência dinâmica (seco / chuva / tempestade / fora da estrada).
- **Clima dinâmico e chuva volumétrica**: chuva 3D em movimento, spray de água nos pneus traseiros, asfalto e passeios molhados com reflexos PBR, relâmpagos com trovões procedurais, gotas animadas no para-brisa (shader GLSL) e limpa-para-brisas 3D articulados (`Desligado / Lento / Rápido`).
- **Cidade Aberta multi-distrito (3,2 km)** com culling de distância (LOD) para manter fluidez em telemóveis / WebView Flutter.
- **Pipeline pronto para modelos 3D externos** (`src/game/assetPipeline.ts`) com suporte a `.glb` (Draco), mapas `.hdr` (HDRI) e texturas PBR de estrada.

Para sair dos modelos geométricos procedurais atuais e alcançar **visual fotorealista de jogo moderno** mantendo **60 FPS** (inclusive em telemóveis via Flutter WebView), siga os passos abaixo.

---

## 1. Onde conseguir os Assets 3D e Texturas (Gratuitos e Profissionais)

| Categoria | Melhores Fontes (CC0 / Gratuitas ou Pagas) | O que procurar |
| :--- | :--- | :--- |
| **Carros realistas** (Aluno + Tráfego) | **Sketchfab** (filtro *Downloadable + glTF/GLB*, CC-BY/Free), **CGTrader**, **Fab (Unreal/Quixel)**, **Kenney / Quaternius** (estilizados leves) | Modelos *Low/Mid-Poly* de sedan, SUV, autocarro, camião e mota. Evite modelos de 300k+ polígonos sem otimização. |
| **Personagens / Peões animados** | **Ready Player Me** (avatares realistas em `.glb`), **Adobe Mixamo** (gratuito com conta Adobe — biblioteca enorme de animações humanas), **Sketchfab** | Baixe o humano + rig e exporte com clipes de animação **`Walk`** e **`Idle`** no mesmo ficheiro `.glb`. |
| **Estradas & Asfalto PBR** | **Poly Haven** (100% CC0 gratuito), **AmbientCG** (100% CC0 gratuito) | Pesquise *"Asphalt Road"*, *"Wet Asphalt"*, *"Road Lines"*. Baixe em **2K** os 3 mapas: **Color (Albedo)**, **Normal (GL)** e **Roughness**. |
| **Prédios & Arquitetura** | **Sketchfab**, **KitBash3D** (pago, topo de gama), **Poly Haven**, **BlenderKit** | Prédios modulares de 2 a 8 andares (fachadas europeias/africanas/modernas), passeios, postes, paragens de autocarro. |
| **Montanhas, Rochas e Árvores** | **Poly Haven** (árvores, rochas e terreno CC0), **Quixel Megascans**, **Sketchfab** | Árvores low-poly com folhas em *alpha cards* (não milhões de folhas 3D) e cordilheiras/rochas para o horizonte. |
| **Céu & Reflexos (HDRI)** | **Poly Haven** (100% CC0 gratuito) | Baixe 1 ficheiro `.hdr` em resolução **1K ou 2K** (ex.: *kloppenheim_06_puresky_1k.hdr* ou *overcast_soil_puresky_1k.hdr*). Só o HDRI já transforma drasticamente a pintura metálica dos carros e o brilho do asfalto molhado! |

---

## 2. Orçamento de Desempenho (Obrigatório para 60 FPS no Mobile / Flutter)

Um erro comum é baixar carros de 500.000 triângulos e texturas 4K, o que trava qualquer telemóvel. Respeite estes limites no **Blender** antes de exportar:

| Asset | Triângulos (máx.) | Texturas | Peso `.glb` (com Draco) |
| :--- | :--- | :--- | :--- |
| **Carro do Aluno** | 25.000 – 50.000 | 1K ou 2K (WebP/JPG) | 1,5 – 3,5 MB |
| **Carros de Tráfego (IA)** | 5.000 – 12.000 cada | 512px – 1K | 300 – 800 KB |
| **Peões (Rigged + Walk/Idle)** | 4.000 – 10.000 cada | 512px – 1K | 500 KB – 1,2 MB |
| **Prédios Modulares** | 1.500 – 6.000 cada | 1K (Atlas compartilhado) | 300 – 900 KB |
| **Árvores / Palmeiras** | 800 – 2.500 cada | 512px – 1K (alpha cutout) | 150 – 400 KB |
| **Montanhas de Fundo** | 2.000 – 8.000 cada | 1K – 2K | 300 – 800 KB |
| **Textura PBR de Asfalto** | — | 2K (JPG/WebP) | 300 – 700 KB por mapa |
| **HDRI (`.hdr`)** | — | 1K (`.hdr`) | 1 – 2 MB |

---

## 3. Como Preparar e Comprimir no Blender + CLI (Passo a Passo)

1. **Alinhamento no Blender**:
   - **Carros**: frente do carro apontada para **`-Z`** (eixo Y para cima). O `RealismAssetLoader` ajusta automaticamente a escala para o comprimento alvo (~4,5m) e pousa as rodas exatamente no chão (`y = 0`).
   - **Personagens (Mixamo -> Blender)**:
     1. Carregue o avatar no **Mixamo**, descarregue a animação *Walking* (com *In Place* marcado!) e *Idle* em `.fbx`.
     2. Importe ambos no Blender, combine as duas *Actions* no **NLA Editor** nomeando-as `Walk` e `Idle`.
     3. Exporte em **glTF Binary (`.glb`)** com *Apply Modifiers* e *Compression (Draco)* ligados.
2. **Compressão automática em lote (recomendado)**:
   Se tiver Node.js no computador, use o `gltf-transform` para reduzir modelos de 20 MB para ~1 MB sem perda visível:
   ```bash
   npx @gltf-transform/cli optimize carro_original.glb carro_final.glb \
     --compress draco \
     --texture-compress webp \
     --texture-size 1024
   ```
3. **Decodificador Draco Local (Offline / Flutter WebView)**:
   Copie a pasta `node_modules/three/examples/jsm/libs/draco/gltf/` para `public/draco/` dentro deste projeto para carregar modelos Draco instantaneamente sem depender de CDN externa.

---

## 4. Estrutura de Pastas (Local ou Supabase Storage)

Pode guardar os ficheiros localmente em `public/assets/3d/` (ideal para empacotar ou testar rápido) **ou** num bucket público do **Supabase Storage** (ideal para manter o APK Flutter leve e atualizar modelos remotamente):

```text
public/
  draco/
    draco_decoder.wasm
    draco_wasm_wrapper.js
  assets/
    3d/
      env/
        city_sky_1k.hdr
      cars/
        player_school_car.glb
        traffic_sedan.glb
        traffic_suv.glb
        traffic_bus.glb
        traffic_truck.glb
        traffic_moto.glb
      pedestrians/
        pedestrian_01.glb
        pedestrian_02.glb
      buildings/
        building_modern_01.glb
        building_european_02.glb
      nature/
        tree_oak.glb
        tree_palm.glb
        mountain_ridge.glb
      textures/
        road_asphalt_albedo.webp
        road_asphalt_normal.webp
        road_asphalt_roughness.webp
```

---

## 5. Como Ativar os Seus Assets no Código (1 Único Ficheiro)

Abra **`src/game/assetPipeline.ts`** e preencha `REALISM_ASSET_MANIFEST` com os caminhos dos ficheiros que adicionou (tudo o que ficar `null` ou `[]` continua a usar o modelo procedural sem nunca gerar erro 404):

```ts
export const REALISM_ASSET_MANIFEST: RealismAssetManifest = {
  dracoDecoderPath: '/draco/',
  hdriEnvironmentUrl: '/assets/3d/env/city_sky_1k.hdr',
  playerCarGlbUrl: '/assets/3d/cars/player_school_car.glb',
  trafficVehicles: {
    sedan: '/assets/3d/cars/traffic_sedan.glb',
    suv: '/assets/3d/cars/traffic_suv.glb',
    hatchback: null,
    van: null,
    bus: '/assets/3d/cars/traffic_bus.glb',
    truck: '/assets/3d/cars/traffic_truck.glb',
    motorcycle: '/assets/3d/cars/traffic_moto.glb',
  },
  pedestrianGlbUrls: [
    '/assets/3d/pedestrians/pedestrian_01.glb',
    '/assets/3d/pedestrians/pedestrian_02.glb',
  ],
  buildingGlbUrls: [
    '/assets/3d/buildings/building_modern_01.glb',
    '/assets/3d/buildings/building_european_02.glb',
  ],
  treeGlbUrls: [
    '/assets/3d/nature/tree_oak.glb',
    '/assets/3d/nature/tree_palm.glb',
  ],
  mountainGlbUrls: ['/assets/3d/nature/mountain_ridge.glb'],
  roadPbr: {
    albedoUrl: '/assets/3d/textures/road_asphalt_albedo.webp',
    normalUrl: '/assets/3d/textures/road_asphalt_normal.webp',
    roughnessUrl: '/assets/3d/textures/road_asphalt_roughness.webp',
  },
};
```

> **Dica de maior impacto visual imediato**: Comece por adicionar **1)** o ficheiro `.hdr` (Poly Haven), **2)** as 3 texturas PBR de asfalto (AmbientCG) e **3)** o `.glb` do carro do aluno. Só esses 3 itens já elevam drasticamente o realismo da cena inteira, aproveitando de imediato os reflexos molhados da chuva, suspensão 4-rodas e sombras já programados no motor!
