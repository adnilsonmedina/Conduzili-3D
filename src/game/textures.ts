import * as THREE from 'three';
import type { SignType } from './types';

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  return [canvas, ctx];
}

function finalizeColorTexture(
  canvas: HTMLCanvasElement,
  anisotropy: number,
  repeatX = 1,
  repeatY = 1
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = anisotropy;
  if (repeatX !== 1 || repeatY !== 1) {
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(repeatX, repeatY);
  }
  tex.needsUpdate = true;
  return tex;
}

function finalizeDataTexture(
  canvas: HTMLCanvasElement,
  anisotropy: number,
  repeatX = 1,
  repeatY = 1
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.NoColorSpace;
  tex.anisotropy = anisotropy;
  if (repeatX !== 1 || repeatY !== 1) {
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(repeatX, repeatY);
  }
  tex.needsUpdate = true;
  return tex;
}

export interface ProceduralTexturePack {
  asphaltMap: THREE.CanvasTexture;
  asphaltRoughness: THREE.CanvasTexture;
  asphaltBump: THREE.CanvasTexture;
  sidewalkMap: THREE.CanvasTexture;
  sidewalkBump: THREE.CanvasTexture;
  grassMap: THREE.CanvasTexture;
  grassBump: THREE.CanvasTexture;
  grassRoughness: THREE.CanvasTexture;
  grassTuftMap: THREE.CanvasTexture;
  barkMap: THREE.CanvasTexture;
  barkBump: THREE.CanvasTexture;
  foliageClusterMap: THREE.CanvasTexture;
  foliageClusterBump: THREE.CanvasTexture;
  palmFrondMap: THREE.CanvasTexture;
  contactShadowMap: THREE.CanvasTexture;
  stopStencilMap: THREE.CanvasTexture;
  yieldTrianglesMap: THREE.CanvasTexture;
  yieldSymbolMap: THREE.CanvasTexture;
  arrowStraightMap: THREE.CanvasTexture;
  arrowStraightRightMap: THREE.CanvasTexture;
  arrowStraightLeftMap: THREE.CanvasTexture;
  arrowDeviateLeftMap: THREE.CanvasTexture;
  yellowBoxGridMap: THREE.CanvasTexture;
  hatchedObliqueMap: THREE.CanvasTexture;
  zigzagYellowMap: THREE.CanvasTexture;
  cyclistCrossingMap: THREE.CanvasTexture;
  speedStencilMaps: Record<number, THREE.CanvasTexture>;
  parkingStencilMap: THREE.CanvasTexture;
  buildingFacades: THREE.CanvasTexture[];
  buildingFacadeRoughness: THREE.CanvasTexture;
  buildingFacadeBump: THREE.CanvasTexture;
  glassCurtainMap: THREE.CanvasTexture;
  glassCurtainRoughness: THREE.CanvasTexture;
  glassCurtainBump: THREE.CanvasTexture;
  roofTileMap: THREE.CanvasTexture;
  roofTileBump: THREE.CanvasTexture;
  stonePlinthMap: THREE.CanvasTexture;
  stonePlinthBump: THREE.CanvasTexture;
  signTextures: Record<SignType, THREE.CanvasTexture>;
  licensePlatePlayer: THREE.CanvasTexture;
  licensePlateTraffic: THREE.CanvasTexture;
  drivingSchoolRoofMap: THREE.CanvasTexture;
  dashboardClusterMap: THREE.CanvasTexture;
  infotainmentScreenMap: THREE.CanvasTexture;
  grilleMeshMap: THREE.CanvasTexture;
  mountainRockMap: THREE.CanvasTexture;
  mountainRockBump: THREE.CanvasTexture;
  mountainRockRoughness: THREE.CanvasTexture;
  windshieldCrackMap: THREE.CanvasTexture;
  dispose: () => void;
}

export function createProceduralTexturePack(maxAnisotropy: number): ProceduralTexturePack {
  const allTextures: THREE.Texture[] = [];
  const track = <T extends THREE.Texture>(t: T): T => {
    allTextures.push(t);
    return t;
  };

  // 1. Weathered asphalt road surface (albedo + roughness + bump)
  const [aCanvas, aCtx] = makeCanvas(512, 512);
  const [rCanvas, rCtx] = makeCanvas(512, 512);
  const [bCanvas, bCtx] = makeCanvas(512, 512);

  aCtx.fillStyle = '#2d3138';
  aCtx.fillRect(0, 0, 512, 512);
  rCtx.fillStyle = '#c8c8c8';
  rCtx.fillRect(0, 0, 512, 512);
  bCtx.fillStyle = '#808080';
  bCtx.fillRect(0, 0, 512, 512);

  // Tire wear tracks along left and right lanes (slightly darker & smoother)
  const wearLanes = [95, 165, 345, 415];
  for (const wx of wearLanes) {
    const grad = aCtx.createLinearGradient(wx - 28, 0, wx + 28, 0);
    grad.addColorStop(0, 'rgba(18,20,24,0)');
    grad.addColorStop(0.5, 'rgba(18,20,24,0.26)');
    grad.addColorStop(1, 'rgba(18,20,24,0)');
    aCtx.fillStyle = grad;
    aCtx.fillRect(wx - 28, 0, 56, 512);

    const rGrad = rCtx.createLinearGradient(wx - 28, 0, wx + 28, 0);
    rGrad.addColorStop(0, 'rgba(130,130,130,0)');
    rGrad.addColorStop(0.5, 'rgba(130,130,130,0.45)');
    rGrad.addColorStop(1, 'rgba(130,130,130,0)');
    rCtx.fillStyle = rGrad;
    rCtx.fillRect(wx - 28, 0, 56, 512);
  }

  // Fine mineral aggregate noise
  let seed = 1337;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };
  for (let i = 0; i < 16000; i++) {
    const x = rand() * 512;
    const y = rand() * 512;
    const sz = 1 + rand() * 2.1;
    const v = 34 + Math.floor(rand() * 38);
    aCtx.fillStyle = `rgb(${v},${v + 1},${v + 4})`;
    aCtx.fillRect(x, y, sz, sz);

    const bv = 90 + Math.floor(rand() * 80);
    bCtx.fillStyle = `rgb(${bv},${bv},${bv})`;
    bCtx.fillRect(x, y, sz, sz);
  }

  // Subtle asphalt edge lines (continuous white shoulders on left & right edge of road)
  aCtx.fillStyle = '#e5e9ef';
  aCtx.fillRect(14, 0, 8, 512);
  aCtx.fillRect(490, 0, 8, 512);

  const asphaltMap = track(finalizeColorTexture(aCanvas, maxAnisotropy, 1, 180));
  const asphaltRoughness = track(finalizeDataTexture(rCanvas, maxAnisotropy, 1, 180));
  const asphaltBump = track(finalizeDataTexture(bCanvas, maxAnisotropy, 1, 180));

  // 2. Weathered granite/concrete sidewalk pavers (realistic muted tone + stone grain + bump map)
  const [swCanvas, swCtx] = makeCanvas(512, 512);
  const [swbCanvas, swbCtx] = makeCanvas(512, 512);
  swCtx.fillStyle = '#90959c';
  swCtx.fillRect(0, 0, 512, 512);
  swbCtx.fillStyle = '#888888';
  swbCtx.fillRect(0, 0, 512, 512);

  for (let y = 0; y < 512; y += 64) {
    const rowOff = (y / 64) % 2 === 0 ? 0 : 32;
    for (let x = -32; x < 512; x += 64) {
      const px = x + rowOff;
      const tone = 136 + Math.floor(rand() * 20);
      swCtx.fillStyle = `rgb(${tone + 2},${tone},${tone - 4})`;
      swCtx.fillRect(px + 2, y + 2, 60, 60);
      // Subtle bevel highlight & shadow inside each paver slab
      swCtx.fillStyle = 'rgba(255,255,255,0.08)';
      swCtx.fillRect(px + 2, y + 2, 60, 3);
      swCtx.fillStyle = 'rgba(15,23,42,0.14)';
      swCtx.fillRect(px + 2, y + 59, 60, 3);

      swbCtx.fillStyle = '#b4b4b4';
      swbCtx.fillRect(px + 3, y + 3, 58, 58);
    }
  }
  // Fine granite mineral speckles
  for (let i = 0; i < 8500; i++) {
    const sx = rand() * 512;
    const sy = rand() * 512;
    const dark = rand() > 0.45;
    swCtx.fillStyle = dark ? 'rgba(40,46,56,0.16)' : 'rgba(220,224,230,0.14)';
    swCtx.fillRect(sx, sy, 1.8, 1.8);
    swbCtx.fillStyle = dark ? '#707070' : '#c8c8c8';
    swbCtx.fillRect(sx, sy, 1.5, 1.5);
  }
  // Grout joints
  swCtx.strokeStyle = 'rgba(55,62,72,0.55)';
  swCtx.lineWidth = 2.5;
  swbCtx.strokeStyle = '#383838';
  swbCtx.lineWidth = 3;
  for (let i = 0; i <= 512; i += 64) {
    swCtx.beginPath();
    swCtx.moveTo(0, i);
    swCtx.lineTo(512, i);
    swCtx.stroke();
    swbCtx.beginPath();
    swbCtx.moveTo(0, i);
    swbCtx.lineTo(512, i);
    swbCtx.stroke();
  }
  const sidewalkMap = track(finalizeColorTexture(swCanvas, maxAnisotropy, 1, 140));
  const sidewalkBump = track(finalizeDataTexture(swbCanvas, maxAnisotropy, 1, 140));

  // 3. Photorealistic multi-layered meadow grass terrain (albedo + blade bump + organic roughness)
  const [gCanvas, gCtx] = makeCanvas(512, 512);
  const [gbCanvas, gbCtx] = makeCanvas(512, 512);
  const [grCanvas, grCtx] = makeCanvas(512, 512);

  // Rich natural deep soil & turf undercoat
  gCtx.fillStyle = '#334d26';
  gCtx.fillRect(0, 0, 512, 512);
  gbCtx.fillStyle = '#606060';
  gbCtx.fillRect(0, 0, 512, 512);
  grCtx.fillStyle = '#e0e0e0';
  grCtx.fillRect(0, 0, 512, 512);

  // Organic multi-scale meadow patches (lush clover pockets + warm dry earth spots, wrapped seamlessly)
  for (let p = 0; p < 85; p++) {
    const px = rand() * 512;
    const py = rand() * 512;
    const rad = 22 + rand() * 68;
    const patchType = rand();
    const col =
      patchType < 0.35
        ? 'rgba(34, 58, 24, 0.32)' // deep lush shade
        : patchType < 0.72
          ? 'rgba(72, 96, 44, 0.28)' // sunlit olive grass
          : 'rgba(102, 92, 56, 0.26)'; // dry warm earth/straw
    for (const ox of [-512, 0, 512]) {
      for (const oy of [-512, 0, 512]) {
        const cx = px + ox;
        const cy = py + oy;
        if (cx + rad < 0 || cx - rad > 512 || cy + rad < 0 || cy - rad > 512) continue;
        const grad = gCtx.createRadialGradient(cx, cy, 2, cx, cy, rad);
        grad.addColorStop(0, col);
        grad.addColorStop(1, 'rgba(0,0,0,0)');
        gCtx.fillStyle = grad;
        gCtx.beginPath();
        gCtx.arc(cx, cy, rad, 0, Math.PI * 2);
        gCtx.fill();
      }
    }
  }

  // 26,000 crisp individual curved grass blades + matching micro-bump & roughness variation
  gCtx.lineCap = 'round';
  gbCtx.lineCap = 'round';
  for (let i = 0; i < 26000; i++) {
    const bx = rand() * 512;
    const by = rand() * 512;
    const len = 4 + rand() * 9.5;
    const ang = -Math.PI / 2 + (rand() - 0.5) * 1.45;
    const ex = bx + Math.cos(ang) * len;
    const ey = by + Math.sin(ang) * len;

    const shade = rand();
    let r: number;
    let g: number;
    let b: number;
    if (shade < 0.28) {
      // Deep shadow root blades
      r = 26 + Math.floor(rand() * 18);
      g = 48 + Math.floor(rand() * 24);
      b = 18 + Math.floor(rand() * 14);
    } else if (shade < 0.84) {
      // Rich natural meadow green blades
      g = 76 + Math.floor(rand() * 44);
      r = Math.floor(g * (0.58 + rand() * 0.16));
      b = Math.floor(g * (0.34 + rand() * 0.12));
    } else {
      // Dry golden straw & sunlit blade tips
      r = 112 + Math.floor(rand() * 34);
      g = 118 + Math.floor(rand() * 30);
      b = 54 + Math.floor(rand() * 22);
    }

    gCtx.strokeStyle = `rgb(${r},${g},${b})`;
    gCtx.lineWidth = 0.8 + rand() * 1.1;
    gCtx.beginPath();
    gCtx.moveTo(bx, by);
    gCtx.lineTo(ex, ey);
    gCtx.stroke();

    if (i % 2 === 0) {
      const bv = shade < 0.3 ? 95 : 155 + Math.floor(rand() * 85);
      gbCtx.strokeStyle = `rgb(${bv},${bv},${bv})`;
      gbCtx.lineWidth = 1.1;
      gbCtx.beginPath();
      gbCtx.moveTo(bx, by);
      gbCtx.lineTo(ex, ey);
      gbCtx.stroke();
    }
    if (i % 5 === 0) {
      const rv = shade > 0.78 ? 195 : 225;
      grCtx.fillStyle = `rgb(${rv},${rv},${rv})`;
      grCtx.fillRect(bx, by, 2, 2);
    }
  }
  const grassMap = track(finalizeColorTexture(gCanvas, maxAnisotropy, 55, 310));
  const grassBump = track(finalizeDataTexture(gbCanvas, maxAnisotropy, 55, 310));
  const grassRoughness = track(finalizeDataTexture(grCanvas, maxAnisotropy, 55, 310));

  // 3b. Alpha-cutout 3D Grass Blade Tuft texture (for instanced roadside grass clumps!)
  const [gtCanvas, gtCtx] = makeCanvas(256, 256);
  gtCtx.clearRect(0, 0, 256, 256);
  for (let i = 0; i < 68; i++) {
    const startX = 28 + rand() * 200;
    const h = 75 + rand() * 165;
    const lean = (rand() - 0.5) * 85;
    const ctrlX = startX + lean * 0.4;
    const ctrlY = 256 - h * 0.55;
    const tipX = startX + lean;
    const tipY = 256 - h;
    const baseW = 5 + rand() * 6;
    const dry = rand() > 0.82;
    const grad = gtCtx.createLinearGradient(startX, 256, tipX, tipY);
    if (dry) {
      grad.addColorStop(0, '#3a4220');
      grad.addColorStop(0.6, '#7b7c3e');
      grad.addColorStop(1, '#a99f57');
    } else {
      grad.addColorStop(0, '#1a3014');
      grad.addColorStop(0.55, '#3b6428');
      grad.addColorStop(1, '#689340');
    }
    gtCtx.fillStyle = grad;
    gtCtx.beginPath();
    gtCtx.moveTo(startX - baseW * 0.5, 256);
    gtCtx.quadraticCurveTo(ctrlX - baseW * 0.25, ctrlY, tipX, tipY);
    gtCtx.quadraticCurveTo(ctrlX + baseW * 0.25, ctrlY, startX + baseW * 0.5, 256);
    gtCtx.closePath();
    gtCtx.fill();
  }
  const grassTuftMap = track(finalizeColorTexture(gtCanvas, maxAnisotropy));

  // 3c. Furrowed Tree Bark texture (albedo + deep vertical groove bump map)
  const [bkCanvas, bkCtx] = makeCanvas(256, 512);
  const [bkbCanvas, bkbCtx] = makeCanvas(256, 512);
  bkCtx.fillStyle = '#473628';
  bkCtx.fillRect(0, 0, 256, 512);
  bkbCtx.fillStyle = '#808080';
  bkbCtx.fillRect(0, 0, 256, 512);

  for (let i = 0; i < 420; i++) {
    const x = rand() * 256;
    const y = rand() * 512;
    const h = 38 + rand() * 140;
    const w = 2 + rand() * 6;
    const isCrevice = rand() < 0.48;
    bkCtx.fillStyle = isCrevice
      ? `rgba(${32 + Math.floor(rand() * 20)}, ${22 + Math.floor(rand() * 16)}, ${15 + Math.floor(rand() * 12)}, 0.78)`
      : `rgba(${96 + Math.floor(rand() * 34)}, ${78 + Math.floor(rand() * 28)}, ${60 + Math.floor(rand() * 22)}, 0.55)`;
    bkCtx.fillRect(x, y, w, h);

    bkbCtx.fillStyle = isCrevice ? '#2e2e2e' : '#d8d8d8';
    bkbCtx.fillRect(x, y, w, h);
  }
  // Subtle moss / silver lichen flecks near bark ridges
  for (let i = 0; i < 90; i++) {
    bkCtx.fillStyle = rand() > 0.5 ? 'rgba(98, 114, 82, 0.24)' : 'rgba(155, 146, 134, 0.2)';
    bkCtx.beginPath();
    bkCtx.ellipse(rand() * 256, rand() * 512, 3 + rand() * 7, 2 + rand() * 4, 0, 0, Math.PI * 2);
    bkCtx.fill();
  }
  const barkMap = track(finalizeColorTexture(bkCanvas, maxAnisotropy, 2, 2));
  const barkBump = track(finalizeDataTexture(bkbCanvas, maxAnisotropy, 2, 2));

  // 3d. High-detail Botanical Leaf Cluster Alpha Texture (170+ layered organic leaves!)
  const [lfCanvas, lfCtx] = makeCanvas(512, 512);
  const [lfbCanvas, lfbCtx] = makeCanvas(512, 512);
  lfCtx.clearRect(0, 0, 512, 512);
  lfbCtx.fillStyle = '#404040';
  lfbCtx.fillRect(0, 0, 512, 512);

  // Subtle inner woody twigs inside the leaf cluster
  lfCtx.strokeStyle = '#3b2b1d';
  lfCtx.lineWidth = 4;
  for (let tw = 0; tw < 7; tw++) {
    const a = (tw / 7) * Math.PI * 2 + 0.3;
    lfCtx.beginPath();
    lfCtx.moveTo(256, 256);
    lfCtx.lineTo(256 + Math.cos(a) * 145, 256 + Math.sin(a) * 145);
    lfCtx.stroke();
  }

  // Layer 1 (darker interior leaves) -> Layer 2 (mid rich green) -> Layer 3 (sunlit outer tips)
  for (let layer = 0; layer < 3; layer++) {
    const leafCount = layer === 0 ? 75 : layer === 1 ? 65 : 48;
    for (let i = 0; i < leafCount; i++) {
      const ang = rand() * Math.PI * 2;
      const dist = Math.sqrt(rand()) * (layer === 0 ? 185 : layer === 1 ? 205 : 215);
      const lx = 256 + Math.cos(ang) * dist;
      const ly = 256 + Math.sin(ang) * dist;
      const leafLen = 28 + rand() * 24;
      const leafWid = 13 + rand() * 11;
      const rot = ang + (rand() - 0.5) * 1.1;

      lfCtx.save();
      lfCtx.translate(lx, ly);
      lfCtx.rotate(rot);

      let fill: string;
      let bumpTone: string;
      if (layer === 0) {
        fill = `rgb(${24 + Math.floor(rand() * 18)}, ${52 + Math.floor(rand() * 24)}, ${20 + Math.floor(rand() * 14)})`;
        bumpTone = '#707070';
      } else if (layer === 1) {
        fill = `rgb(${44 + Math.floor(rand() * 24)}, ${86 + Math.floor(rand() * 34)}, ${30 + Math.floor(rand() * 18)})`;
        bumpTone = '#b0b0b0';
      } else {
        fill = `rgb(${76 + Math.floor(rand() * 28)}, ${124 + Math.floor(rand() * 34)}, ${42 + Math.floor(rand() * 20)})`;
        bumpTone = '#e4e4e4';
      }

      // Pointed botanical leaf silhouette
      lfCtx.fillStyle = fill;
      lfCtx.beginPath();
      lfCtx.moveTo(-leafLen * 0.5, 0);
      lfCtx.quadraticCurveTo(0, -leafWid, leafLen * 0.5, 0);
      lfCtx.quadraticCurveTo(0, leafWid, -leafLen * 0.5, 0);
      lfCtx.closePath();
      lfCtx.fill();

      // Subtle central leaf midrib vein
      lfCtx.strokeStyle = 'rgba(215, 238, 165, 0.24)';
      lfCtx.lineWidth = 1.2;
      lfCtx.beginPath();
      lfCtx.moveTo(-leafLen * 0.42, 0);
      lfCtx.lineTo(leafLen * 0.38, 0);
      lfCtx.stroke();
      lfCtx.restore();

      lfbCtx.save();
      lfbCtx.translate(lx, ly);
      lfbCtx.rotate(rot);
      lfbCtx.fillStyle = bumpTone;
      lfbCtx.beginPath();
      lfbCtx.ellipse(0, 0, leafLen * 0.45, leafWid * 0.52, 0, 0, Math.PI * 2);
      lfbCtx.fill();
      lfbCtx.restore();
    }
  }
  const foliageClusterMap = track(finalizeColorTexture(lfCanvas, maxAnisotropy));
  const foliageClusterBump = track(finalizeDataTexture(lfbCanvas, maxAnisotropy));

  // 3e. Tropical Coastal Palm Frond Alpha Texture (authentic Lusophone boulevard palms!)
  const [pfCanvas, pfCtx] = makeCanvas(256, 512);
  pfCtx.clearRect(0, 0, 256, 512);
  // Central stem (rachis)
  pfCtx.strokeStyle = '#4c692d';
  pfCtx.lineWidth = 7;
  pfCtx.beginPath();
  pfCtx.moveTo(128, 505);
  pfCtx.lineTo(128, 18);
  pfCtx.stroke();

  // Pairs of slender pointed pinnate leaflets radiating outward
  for (let y = 470; y >= 32; y -= 12) {
    const t = (500 - y) / 470; // 0 at base, 1 at tip
    const span = Math.sin(Math.pow(t, 0.65) * Math.PI) * 114;
    if (span < 10) continue;
    for (const side of [-1, 1]) {
      const tipX = 128 + side * span;
      const tipY = y - 22 - (1 - t) * 18;
      const grad = pfCtx.createLinearGradient(128, y, tipX, tipY);
      grad.addColorStop(0, '#2e521e');
      grad.addColorStop(0.55, '#4c7c2e');
      grad.addColorStop(1, '#78a344');
      pfCtx.fillStyle = grad;
      pfCtx.beginPath();
      pfCtx.moveTo(128, y + 3);
      pfCtx.quadraticCurveTo(128 + side * span * 0.55, y - 14, tipX, tipY);
      pfCtx.quadraticCurveTo(128 + side * span * 0.48, y + 2, 128, y - 3);
      pfCtx.closePath();
      pfCtx.fill();
    }
  }
  const palmFrondMap = track(finalizeColorTexture(pfCanvas, maxAnisotropy));

  // 4. Soft radial contact shadow map
  const [csCanvas, csCtx] = makeCanvas(256, 256);
  const csGrad = csCtx.createRadialGradient(128, 128, 12, 128, 128, 120);
  csGrad.addColorStop(0, 'rgba(6, 9, 14, 0.72)');
  csGrad.addColorStop(0.55, 'rgba(6, 9, 14, 0.36)');
  csGrad.addColorStop(1, 'rgba(6, 9, 14, 0)');
  csCtx.fillStyle = csGrad;
  csCtx.fillRect(0, 0, 256, 256);
  const contactShadowMap = track(finalizeColorTexture(csCanvas, maxAnisotropy));

  // 5. Road asphalt "STOP" white stencil
  const [stCanvas, stCtx] = makeCanvas(512, 512);
  stCtx.clearRect(0, 0, 512, 512);
  stCtx.fillStyle = '#edf1f7';
  // Thick horizontal stop bar at top
  stCtx.fillRect(24, 30, 464, 46);
  // Elongated vertical STOP text (road perspective stretch)
  stCtx.save();
  stCtx.translate(256, 300);
  stCtx.scale(1.0, 1.55);
  stCtx.font = 'bold 148px "Chakra Petch", sans-serif';
  stCtx.textAlign = 'center';
  stCtx.textBaseline = 'middle';
  stCtx.fillText('STOP', 0, 0);
  stCtx.restore();
  const stopStencilMap = track(finalizeColorTexture(stCanvas, maxAnisotropy));

  // 5b. Shark-tooth Yield line ("Dentes de Tubarão" — B1 road triangles)
  const [ytCanvas, ytCtx] = makeCanvas(512, 128);
  ytCtx.clearRect(0, 0, 512, 128);
  ytCtx.fillStyle = '#f1f5f9';
  for (let i = 0; i < 6; i++) {
    const cx = 42 + i * 85;
    ytCtx.beginPath();
    ytCtx.moveTo(cx - 28, 16);
    ytCtx.lineTo(cx + 28, 16);
    ytCtx.lineTo(cx, 114);
    ytCtx.closePath();
    ytCtx.fill();
  }
  const yieldTrianglesMap = track(finalizeColorTexture(ytCanvas, maxAnisotropy));

  // 5c. M9a — Large Inverted Yield Triangle painted on asphalt ahead of M9 yield line
  const [ysCanvas, ysCtx] = makeCanvas(512, 512);
  ysCtx.clearRect(0, 0, 512, 512);
  ysCtx.strokeStyle = '#f1f5f9';
  ysCtx.lineWidth = 44;
  ysCtx.lineJoin = 'miter';
  ysCtx.beginPath();
  ysCtx.moveTo(76, 48);
  ysCtx.lineTo(436, 48);
  ysCtx.lineTo(256, 464);
  ysCtx.closePath();
  ysCtx.stroke();
  const yieldSymbolMap = track(finalizeColorTexture(ysCanvas, maxAnisotropy));

  // 5d. M15a / M15d / M15e — Directional Lane Selection Arrows (Setas de Seleção)
  const makeSelectionArrow = (mode: 'straight' | 'straight_right' | 'straight_left'): THREE.CanvasTexture => {
    const [c, ctx] = makeCanvas(512, 512);
    ctx.clearRect(0, 0, 512, 512);
    ctx.fillStyle = '#f1f5f9';
    // Main vertical shaft
    ctx.fillRect(228, 160, 56, 326);
    // Elongated top arrowhead (pointing forward along -Z)
    ctx.beginPath();
    ctx.moveTo(256, 22);
    ctx.lineTo(348, 186);
    ctx.lineTo(164, 186);
    ctx.closePath();
    ctx.fill();

    if (mode === 'straight_right') {
      // Side branch turning right (+X)
      ctx.beginPath();
      ctx.moveTo(268, 368);
      ctx.quadraticCurveTo(295, 290, 382, 272);
      ctx.lineTo(382, 226);
      ctx.lineTo(486, 296);
      ctx.lineTo(382, 366);
      ctx.lineTo(382, 322);
      ctx.quadraticCurveTo(324, 336, 284, 412);
      ctx.closePath();
      ctx.fill();
    } else if (mode === 'straight_left') {
      // Side branch turning left (-X)
      ctx.beginPath();
      ctx.moveTo(244, 368);
      ctx.quadraticCurveTo(217, 290, 130, 272);
      ctx.lineTo(130, 226);
      ctx.lineTo(26, 296);
      ctx.lineTo(130, 366);
      ctx.lineTo(130, 322);
      ctx.quadraticCurveTo(188, 336, 228, 412);
      ctx.closePath();
      ctx.fill();
    }
    return track(finalizeColorTexture(c, maxAnisotropy));
  };
  const arrowStraightMap = makeSelectionArrow('straight');
  const arrowStraightRightMap = makeSelectionArrow('straight_right');
  const arrowStraightLeftMap = makeSelectionArrow('straight_left');

  // 5e. M16 — Curved Deviation Arrow (Seta de Desvio para a Esquerda)
  const [devCanvas, devCtx] = makeCanvas(512, 512);
  devCtx.clearRect(0, 0, 512, 512);
  devCtx.fillStyle = '#f1f5f9';
  devCtx.beginPath();
  devCtx.moveTo(356, 482);
  devCtx.quadraticCurveTo(358, 250, 174, 152);
  devCtx.lineTo(208, 96);
  devCtx.lineTo(48, 108);
  devCtx.lineTo(134, 246);
  devCtx.lineTo(156, 200);
  devCtx.quadraticCurveTo(298, 280, 294, 482);
  devCtx.closePath();
  devCtx.fill();
  const arrowDeviateLeftMap = track(finalizeColorTexture(devCanvas, maxAnisotropy));

  // 5f. M17b — Yellow Box Junction Grid ("Grelha Amarela" — Cruzamento Facilmente Congestionável)
  const [ybCanvas, ybCtx] = makeCanvas(512, 512);
  ybCtx.clearRect(0, 0, 512, 512);
  ybCtx.strokeStyle = '#facc15';
  ybCtx.lineWidth = 18;
  ybCtx.strokeRect(14, 14, 484, 484);
  ybCtx.save();
  ybCtx.beginPath();
  ybCtx.rect(18, 18, 476, 476);
  ybCtx.clip();
  ybCtx.lineWidth = 14;
  for (let off = -512; off <= 1024; off += 92) {
    ybCtx.beginPath();
    ybCtx.moveTo(off, 0);
    ybCtx.lineTo(off + 512, 512);
    ybCtx.stroke();

    ybCtx.beginPath();
    ybCtx.moveTo(off + 512, 0);
    ybCtx.lineTo(off, 512);
    ybCtx.stroke();
  }
  ybCtx.restore();
  const yellowBoxGridMap = track(finalizeColorTexture(ybCanvas, maxAnisotropy));

  // 5g. M17a — Raias Oblíquas Delimitadas por Linha Contínua (Forbidden Hatched Island)
  const [hoCanvas, hoCtx] = makeCanvas(256, 512);
  hoCtx.clearRect(0, 0, 256, 512);
  hoCtx.strokeStyle = '#f1f5f9';
  hoCtx.lineWidth = 16;
  hoCtx.strokeRect(12, 12, 232, 488);
  hoCtx.save();
  hoCtx.beginPath();
  hoCtx.rect(14, 14, 228, 484);
  hoCtx.clip();
  hoCtx.lineWidth = 22;
  for (let y = -256; y <= 768; y += 64) {
    hoCtx.beginPath();
    hoCtx.moveTo(0, y);
    hoCtx.lineTo(256, y + 185);
    hoCtx.stroke();
  }
  hoCtx.restore();
  const hatchedObliqueMap = track(finalizeColorTexture(hoCanvas, maxAnisotropy));

  // 5h. M14 — Linha Amarela em Ziguezague (Proibição de Estacionar)
  const [zzCanvas, zzCtx] = makeCanvas(256, 512);
  zzCtx.clearRect(0, 0, 256, 512);
  zzCtx.strokeStyle = '#facc15';
  zzCtx.lineWidth = 22;
  zzCtx.lineJoin = 'miter';
  zzCtx.lineCap = 'square';
  zzCtx.beginPath();
  const zzSteps = 8;
  for (let i = 0; i <= zzSteps; i++) {
    const y = (i / zzSteps) * 512;
    const x = i % 2 === 0 ? 48 : 208;
    if (i === 0) zzCtx.moveTo(x, y);
    else zzCtx.lineTo(x, y);
  }
  zzCtx.stroke();
  const zigzagYellowMap = track(finalizeColorTexture(zzCanvas, maxAnisotropy));
  zigzagYellowMap.wrapS = THREE.ClampToEdgeWrapping;
  zigzagYellowMap.wrapT = THREE.RepeatWrapping;

  // 5i. M10 — Passagem para Velocípedes (Parallel Square Blocks)
  const [cyCanvas, cyCtx] = makeCanvas(512, 128);
  cyCtx.clearRect(0, 0, 512, 128);
  cyCtx.fillStyle = '#f1f5f9';
  for (let x = 14; x < 498; x += 64) {
    cyCtx.fillRect(x, 12, 34, 34);
    cyCtx.fillRect(x, 82, 34, 34);
  }
  const cyclistCrossingMap = track(finalizeColorTexture(cyCanvas, maxAnisotropy));

  // 5j. Painted Asphalt Speed-Limit Stencils (30, 40, 50, 60, 80, 90, 100, 120)
  const speedStencilMaps: Record<number, THREE.CanvasTexture> = {};
  for (const spd of [30, 40, 50, 60, 80, 90, 100, 120]) {
    const [spCanvas, spCtx] = makeCanvas(256, 512);
    spCtx.clearRect(0, 0, 256, 512);
    spCtx.save();
    spCtx.translate(128, 256);
    spCtx.scale(0.92, 1.82);
    spCtx.fillStyle = 'rgba(241, 245, 249, 0.94)';
    spCtx.font = 'bold 126px "Chakra Petch", sans-serif';
    spCtx.textAlign = 'center';
    spCtx.textBaseline = 'middle';
    spCtx.fillText(String(spd), 0, 0);
    spCtx.restore();
    speedStencilMaps[spd] = track(finalizeColorTexture(spCanvas, maxAnisotropy));
  }

  // 6. Road asphalt "P / META" bay stencil
  const [pkCanvas, pkCtx] = makeCanvas(512, 512);
  pkCtx.clearRect(0, 0, 512, 512);
  pkCtx.strokeStyle = '#f8fafc';
  pkCtx.lineWidth = 18;
  pkCtx.strokeRect(22, 22, 468, 468);
  pkCtx.fillStyle = 'rgba(37, 99, 235, 0.25)';
  pkCtx.fillRect(32, 32, 448, 448);
  pkCtx.fillStyle = '#f8fafc';
  pkCtx.font = 'bold 210px "Chakra Petch", sans-serif';
  pkCtx.textAlign = 'center';
  pkCtx.textBaseline = 'middle';
  pkCtx.fillText('P', 256, 210);
  pkCtx.font = 'bold 54px "Chakra Petch", sans-serif';
  pkCtx.fillText('META EXAME', 256, 385);
  const parkingStencilMap = track(finalizeColorTexture(pkCanvas, maxAnisotropy));

  // 7. Photorealistic Architectural Building Facades (6 distinct palettes + matching roughness & bump maps!)
  const facadeConfigs = [
    { wall: '#d5c6ae', accent: '#bfa98a', trim: '#b09d82', win: '#1d2d3e', shutter: '#3e5c4e', hasShutters: true }, // Classic Ochre Stucco + Green Shutters
    { wall: '#cf9e81', accent: '#ba8566', trim: '#dfcbb5', win: '#1b2836', shutter: '#4a3228', hasShutters: true }, // Warm Terracotta Lusophone Plaster
    { wall: '#c3ccd4', accent: '#aeb9c4', trim: '#94a2b0', win: '#162535', shutter: '#2e3e4d', hasShutters: false }, // Contemporary Coastal Limestone
    { wall: '#d8cfb8', accent: '#c3b699', trim: '#e5dfd1', win: '#203142', shutter: '#2e5170', hasShutters: true }, // Atlantic Sandstone + Azulejo Blue Shutters
    { wall: '#c8bfb5', accent: '#b3a89c', trim: '#9c9084', win: '#1c2633', shutter: '#5c3c31', hasShutters: false }, // Urban Travertine Stone
    { wall: '#d6c1a5', accent: '#c4ab8b', trim: '#e6d7c1', win: '#1d2d3d', shutter: '#69342d', hasShutters: true }, // Warm Colonial Yellow-Sand Plaster
  ];

  // Shared PBR Roughness & Bump maps aligned precisely with the window grid (glass=glossy 0.14, plaster=matte 0.88!)
  const [fRoughCanvas, fRoughCtx] = makeCanvas(512, 512);
  const [fBumpCanvas, fBumpCtx] = makeCanvas(512, 512);
  fRoughCtx.fillStyle = '#e0e0e0'; // matte plaster walls
  fRoughCtx.fillRect(0, 0, 512, 512);
  fBumpCtx.fillStyle = '#b4b4b4'; // raised wall surface
  fBumpCtx.fillRect(0, 0, 512, 512);

  // Subtle plaster grain in bump map
  for (let i = 0; i < 6000; i++) {
    const gx = rand() * 512;
    const gy = rand() * 512;
    const v = 160 + Math.floor(rand() * 44);
    fBumpCtx.fillStyle = `rgb(${v},${v},${v})`;
    fBumpCtx.fillRect(gx, gy, 2, 2);
  }
  for (let floor = 0; floor < 4; floor++) {
    const fy = floor * 128;
    // Raised horizontal stone molding ledge
    fBumpCtx.fillStyle = '#ececec';
    fBumpCtx.fillRect(0, fy, 512, 11);
    fBumpCtx.fillStyle = '#707070';
    fBumpCtx.fillRect(0, fy + 11, 512, 4);

    for (let col = 0; col < 4; col++) {
      const wx = 30 + col * 120;
      const wy = fy + 26;
      // Deeply recessed window pocket in bump map
      fBumpCtx.fillStyle = '#363636';
      fBumpCtx.fillRect(wx - 4, wy - 4, 70, 84);
      // Glossy glass pane in roughness map (dark = very low roughness -> real sky/sun specular reflections!)
      fRoughCtx.fillStyle = '#242424';
      fRoughCtx.fillRect(wx, wy, 62, 76);
      // Raised mullions & projecting sill
      fRoughCtx.fillStyle = '#c8c8c8';
      fRoughCtx.fillRect(wx + 29, wy, 4, 76);
      fRoughCtx.fillRect(wx, wy + 34, 62, 4);
      fBumpCtx.fillStyle = '#f2f2f2';
      fBumpCtx.fillRect(wx - 7, wy + 76, 76, 9);
    }
  }
  const buildingFacadeRoughness = track(finalizeDataTexture(fRoughCanvas, maxAnisotropy));
  const buildingFacadeBump = track(finalizeDataTexture(fBumpCanvas, maxAnisotropy));

  const buildingFacades = facadeConfigs.map((cfg) => {
    const [fc, fCtx] = makeCanvas(512, 512);
    fCtx.fillStyle = cfg.wall;
    fCtx.fillRect(0, 0, 512, 512);

    // Subtle weathered stucco texture & masonry joints (prevents sterile flat cartoon walls)
    for (let i = 0; i < 7500; i++) {
      const sx = rand() * 512;
      const sy = rand() * 512;
      fCtx.fillStyle = rand() > 0.5 ? 'rgba(255,255,255,0.06)' : 'rgba(40,32,24,0.065)';
      fCtx.fillRect(sx, sy, 2 + rand() * 3, 2 + rand() * 2);
    }

    // Subtle vertical pilasters between window bays
    fCtx.fillStyle = 'rgba(255,255,255,0.07)';
    for (let col = 0; col < 4; col++) {
      fCtx.fillRect(col * 128 + 4, 0, 12, 512);
    }

    for (let floor = 0; floor < 4; floor++) {
      const fy = floor * 128;
      // Floor cornice belt + soft AO drop shadow directly beneath it
      fCtx.fillStyle = cfg.trim;
      fCtx.fillRect(0, fy, 512, 10);
      const aoGrad = fCtx.createLinearGradient(0, fy + 10, 0, fy + 24);
      aoGrad.addColorStop(0, 'rgba(18, 22, 28, 0.24)');
      aoGrad.addColorStop(1, 'rgba(18, 22, 28, 0)');
      fCtx.fillStyle = aoGrad;
      fCtx.fillRect(0, fy + 10, 512, 14);

      for (let col = 0; col < 4; col++) {
        const wx = 30 + col * 120;
        const wy = fy + 26;

        // Optional traditional louvered wooden shutters flanking the window
        if (cfg.hasShutters) {
          for (const shX of [wx - 17, wx + 66]) {
            fCtx.fillStyle = cfg.shutter;
            fCtx.fillRect(shX, wy, 13, 76);
            fCtx.fillStyle = 'rgba(0,0,0,0.22)';
            for (let slat = 4; slat < 72; slat += 6) {
              fCtx.fillRect(shX + 1, wy + slat, 11, 2);
            }
          }
        }

        // Exterior stone surround & deep shadow reveal
        fCtx.fillStyle = cfg.accent;
        fCtx.fillRect(wx - 6, wy - 7, 74, 88);
        fCtx.fillStyle = '#111822';
        fCtx.fillRect(wx - 3, wy - 3, 68, 82);

        // Realistic interior depth (curtains, warm lit rooms vs cool shaded rooms) + sky reflection diagonal
        const warmLit = (floor * 3 + col * 5 + Math.floor(rand() * 3)) % 5 === 0;
        const wGrad = fCtx.createLinearGradient(wx, wy, wx + 45, wy + 76);
        if (warmLit) {
          wGrad.addColorStop(0, '#6a8299');
          wGrad.addColorStop(0.35, '#464d56');
          wGrad.addColorStop(0.75, '#7c6949');
          wGrad.addColorStop(1, '#4c3e2a');
        } else {
          wGrad.addColorStop(0, '#6a8ba8');
          wGrad.addColorStop(0.38, cfg.win);
          wGrad.addColorStop(1, '#101822');
        }
        fCtx.fillStyle = wGrad;
        fCtx.fillRect(wx, wy, 62, 76);

        // Subtle interior curtain/blind drape on upper edge of glass
        fCtx.fillStyle = 'rgba(232, 224, 210, 0.22)';
        fCtx.fillRect(wx + 2, wy + 2, 16, 48);
        fCtx.fillRect(wx + 44, wy + 2, 16, 48);

        // Subtle diagonal sky specular highlight across pane
        fCtx.fillStyle = 'rgba(215, 236, 255, 0.14)';
        fCtx.beginPath();
        fCtx.moveTo(wx, wy);
        fCtx.lineTo(wx + 36, wy);
        fCtx.lineTo(wx, wy + 44);
        fCtx.closePath();
        fCtx.fill();

        // Crisp window sash & mullions
        fCtx.fillStyle = '#dfe5ec';
        fCtx.fillRect(wx + 29, wy, 4, 76);
        fCtx.fillRect(wx, wy + 34, 62, 4);
        fCtx.strokeStyle = '#cbd5e1';
        fCtx.lineWidth = 2;
        fCtx.strokeRect(wx + 1, wy + 1, 60, 74);

        // Projecting window sill + under-sill shadow
        fCtx.fillStyle = cfg.trim;
        fCtx.fillRect(wx - 7, wy + 76, 76, 8);
        fCtx.fillStyle = 'rgba(15, 20, 28, 0.28)';
        fCtx.fillRect(wx - 6, wy + 84, 74, 5);
      }
    }
    return track(finalizeColorTexture(fc, maxAnisotropy));
  });

  // 7b. Modern Curtain-Wall Glass Office Tower Texture Set (albedo + roughness + bump)
  const [gcCanvas, gcCtx] = makeCanvas(512, 512);
  const [gcrCanvas, gcrCtx] = makeCanvas(512, 512);
  const [gcbCanvas, gcbCtx] = makeCanvas(512, 512);

  gcCtx.fillStyle = '#182b42';
  gcCtx.fillRect(0, 0, 512, 512);
  gcrCtx.fillStyle = '#1e1e1e'; // mirror-glossy architectural glass
  gcrCtx.fillRect(0, 0, 512, 512);
  gcbCtx.fillStyle = '#787878';
  gcbCtx.fillRect(0, 0, 512, 512);

  for (let row = 0; row < 4; row++) {
    const ry = row * 128;
    // Spandrel floor band (brushed dark metallic glass)
    gcCtx.fillStyle = '#1e2c3d';
    gcCtx.fillRect(0, ry, 512, 32);
    gcrCtx.fillStyle = '#686868';
    gcrCtx.fillRect(0, ry, 512, 32);
    gcbCtx.fillStyle = '#c8c8c8';
    gcbCtx.fillRect(0, ry, 512, 6);

    for (let col = 0; col < 8; col++) {
      const cx = col * 64;
      const paneGrad = gcCtx.createLinearGradient(cx, ry + 32, cx + 64, ry + 128);
      const lit = (row * 5 + col * 3) % 7 === 0;
      if (lit) {
        paneGrad.addColorStop(0, '#5a82a6');
        paneGrad.addColorStop(0.55, '#486780');
        paneGrad.addColorStop(1, '#6f7363');
      } else {
        paneGrad.addColorStop(0, '#4f7ea6');
        paneGrad.addColorStop(0.5, '#254463');
        paneGrad.addColorStop(1, '#14263b');
      }
      gcCtx.fillStyle = paneGrad;
      gcCtx.fillRect(cx + 3, ry + 34, 58, 90);

      // Subtle horizontal venetian office blinds on top half of random panes
      if ((row + col) % 3 === 0) {
        gcCtx.fillStyle = 'rgba(200, 218, 235, 0.16)';
        gcCtx.fillRect(cx + 4, ry + 35, 56, 30);
      }

      // Vertical anodized aluminum mullion
      gcCtx.fillStyle = '#94a3b8';
      gcCtx.fillRect(cx, ry, 4, 128);
      gcrCtx.fillStyle = '#888888';
      gcrCtx.fillRect(cx, ry, 4, 128);
      gcbCtx.fillStyle = '#ececec';
      gcbCtx.fillRect(cx, ry, 4, 128);
    }
    // Horizontal transom bar
    gcCtx.fillStyle = '#cbd5e1';
    gcCtx.fillRect(0, ry + 30, 512, 4);
    gcbCtx.fillStyle = '#f0f0f0';
    gcbCtx.fillRect(0, ry + 30, 512, 4);
  }
  const glassCurtainMap = track(finalizeColorTexture(gcCanvas, maxAnisotropy, 1, 2));
  const glassCurtainRoughness = track(finalizeDataTexture(gcrCanvas, maxAnisotropy, 1, 2));
  const glassCurtainBump = track(finalizeDataTexture(gcbCanvas, maxAnisotropy, 1, 2));

  // 7c. Mediterranean Scalloped Terracotta Roof Tile Texture (albedo + bump)
  const [rtCanvas, rtCtx] = makeCanvas(256, 256);
  const [rtbCanvas, rtbCtx] = makeCanvas(256, 256);
  rtCtx.fillStyle = '#8c442c';
  rtCtx.fillRect(0, 0, 256, 256);
  rtbCtx.fillStyle = '#606060';
  rtbCtx.fillRect(0, 0, 256, 256);

  for (let row = 0; row < 8; row++) {
    const ry = row * 32;
    const off = (row % 2) * 16;
    for (let col = -1; col < 9; col++) {
      const rx = col * 32 + off;
      const shade = 128 + Math.floor(rand() * 34);
      const tGrad = rtCtx.createLinearGradient(rx, ry, rx + 32, ry);
      tGrad.addColorStop(0, `rgb(${Math.floor(shade * 0.72)}, ${Math.floor(shade * 0.34)}, ${Math.floor(shade * 0.22)})`);
      tGrad.addColorStop(0.5, `rgb(${shade + 22}, ${Math.floor(shade * 0.54)}, ${Math.floor(shade * 0.34)})`);
      tGrad.addColorStop(1, `rgb(${Math.floor(shade * 0.65)}, ${Math.floor(shade * 0.30)}, ${Math.floor(shade * 0.19)})`);
      rtCtx.fillStyle = tGrad;
      rtCtx.fillRect(rx + 1, ry + 2, 30, 30);

      // Overlap shadow along bottom edge of each clay tile row
      rtCtx.fillStyle = 'rgba(24, 12, 8, 0.38)';
      rtCtx.fillRect(rx, ry + 29, 32, 3);

      const bGrad = rtbCtx.createLinearGradient(rx, ry, rx + 32, ry);
      bGrad.addColorStop(0, '#383838');
      bGrad.addColorStop(0.5, '#eaeaea');
      bGrad.addColorStop(1, '#383838');
      rtbCtx.fillStyle = bGrad;
      rtbCtx.fillRect(rx + 1, ry + 2, 30, 28);
    }
  }
  const roofTileMap = track(finalizeColorTexture(rtCanvas, maxAnisotropy, 4, 4));
  const roofTileBump = track(finalizeDataTexture(rtbCanvas, maxAnisotropy, 4, 4));

  // 7d. Dressed Ashlar Granite Stone Plinth Texture (ground floors & civic bases)
  const [spCanvas, spCtx] = makeCanvas(256, 256);
  const [spbCanvas, spbCtx] = makeCanvas(256, 256);
  spCtx.fillStyle = '#474f59';
  spCtx.fillRect(0, 0, 256, 256);
  spbCtx.fillStyle = '#454545';
  spbCtx.fillRect(0, 0, 256, 256);

  for (let row = 0; row < 8; row++) {
    const ry = row * 32;
    const off = (row % 2) * 32;
    for (let col = -1; col < 5; col++) {
      const rx = col * 64 + off;
      const v = 74 + Math.floor(rand() * 22);
      spCtx.fillStyle = `rgb(${v + 2},${v + 1},${v - 2})`;
      spCtx.fillRect(rx + 2, ry + 2, 60, 28);
      spbCtx.fillStyle = '#c8c8c8';
      spbCtx.fillRect(rx + 2, ry + 2, 60, 28);
    }
  }
  for (let i = 0; i < 2400; i++) {
    const x = rand() * 256;
    const y = rand() * 256;
    spCtx.fillStyle = rand() > 0.5 ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.1)';
    spCtx.fillRect(x, y, 2, 2);
  }
  const stonePlinthMap = track(finalizeColorTexture(spCanvas, maxAnisotropy, 3, 1));
  const stonePlinthBump = track(finalizeDataTexture(spbCanvas, maxAnisotropy, 3, 1));

  // 8. Authentic Vienna Convention road sign textures
  const signTypes: SignType[] = [
    'STOP',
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
    'NO_HORN',
    'MANDATORY_LIGHTS',
    'NO_STOP_PARK',
    'PARKING_END',
  ];

  const signTextures = {} as Record<SignType, THREE.CanvasTexture>;
  for (const st of signTypes) {
    signTextures[st] = track(createSignTexture(st, maxAnisotropy));
  }

  // 9. Procedural automotive detail textures (plates, school roof box, cockpit cluster, honeycomb grille)
  const licensePlatePlayer = track(createLicensePlateTexture('ST-24-VR', 'CV', maxAnisotropy));
  const licensePlateTraffic = track(createLicensePlateTexture('ST-81-KM', 'CV', maxAnisotropy));
  const drivingSchoolRoofMap = track(createDrivingSchoolRoofTexture(maxAnisotropy));
  const dashboardClusterMap = track(createDashboardClusterTexture(maxAnisotropy));
  const infotainmentScreenMap = track(createInfotainmentScreenTexture(maxAnisotropy));
  const grilleMeshMap = track(createGrilleMeshTexture(maxAnisotropy));

  // 10. Photorealistic Mountain Rock Strata, Erosion Gullies & Cliff Roughness/Bump Maps (512x512 seamless)
  const [mrCanvas, mrCtx] = makeCanvas(512, 512);
  const [mrbCanvas, mrbCtx] = makeCanvas(512, 512);
  const [mrrCanvas, mrrCtx] = makeCanvas(512, 512);
  mrCtx.fillStyle = '#a8a298';
  mrCtx.fillRect(0, 0, 512, 512);
  mrbCtx.fillStyle = '#808080';
  mrbCtx.fillRect(0, 0, 512, 512);
  mrrCtx.fillStyle = '#e0e0e0';
  mrrCtx.fillRect(0, 0, 512, 512);

  // Horizontal sedimentary / volcanic basalt rock strata bands (tileable vertically & horizontally)
  for (let band = 0; band < 48; band++) {
    const by = (band / 48) * 512;
    const bh = 6 + rand() * 14;
    const shade = 132 + Math.floor(rand() * 58);
    const warm = Math.floor((rand() - 0.38) * 18);
    mrCtx.fillStyle = `rgba(${shade + warm},${shade},${shade - Math.round(warm * 0.7)},0.48)`;
    mrbCtx.fillStyle = `rgba(${shade},${shade},${shade},0.55)`;
    mrCtx.beginPath();
    mrbCtx.beginPath();
    mrCtx.moveTo(0, by);
    mrbCtx.moveTo(0, by);
    for (let x = 0; x <= 512; x += 32) {
      const wave =
        Math.sin((x / 512) * Math.PI * 4 + band * 0.7) * 5.5 +
        Math.cos((x / 512) * Math.PI * 8 - band * 1.3) * 2.5;
      mrCtx.lineTo(x, by + wave);
      mrbCtx.lineTo(x, by + wave);
    }
    mrCtx.lineTo(512, by + bh);
    mrCtx.lineTo(0, by + bh);
    mrCtx.closePath();
    mrCtx.fill();
    mrbCtx.lineTo(512, by + bh);
    mrbCtx.lineTo(0, by + bh);
    mrbCtx.closePath();
    mrbCtx.fill();
  }

  // Craggy rock facets, boulder outcrops, and shadowed cliff fissures
  for (let i = 0; i < 650; i++) {
    const x = rand() * 512;
    const y = rand() * 512;
    const rx = 5 + rand() * 24;
    const ry = 3 + rand() * 11;
    const bright = rand() > 0.48;
    const alpha = 0.08 + rand() * 0.16;
    mrCtx.fillStyle = bright
      ? `rgba(222,216,204,${alpha})`
      : `rgba(54,48,44,${alpha * 1.15})`;
    mrbCtx.fillStyle = bright
      ? `rgba(235,235,235,${alpha * 1.35})`
      : `rgba(32,32,32,${alpha * 1.45})`;
    mrrCtx.fillStyle = bright ? 'rgba(210,210,210,0.22)' : 'rgba(248,248,248,0.28)';
    for (const ox of [-512, 0, 512]) {
      for (const oy of [-512, 0, 512]) {
        if (x + ox + rx < 0 || x + ox - rx > 512 || y + oy + ry < 0 || y + oy - ry > 512) continue;
        mrCtx.beginPath();
        mrCtx.ellipse(x + ox, y + oy, rx, ry, (rand() - 0.5) * 0.45, 0, Math.PI * 2);
        mrCtx.fill();
        mrbCtx.beginPath();
        mrbCtx.ellipse(x + ox, y + oy, rx, ry, (rand() - 0.5) * 0.45, 0, Math.PI * 2);
        mrbCtx.fill();
        mrrCtx.fillRect(x + ox - rx * 0.5, y + oy - ry * 0.5, rx, ry);
      }
    }
  }

  // Deep diagonal rock crevices & rainfall erosion channels
  for (let c = 0; c < 72; c++) {
    let cx = rand() * 512;
    let cy = rand() * 512;
    const steps = 10 + Math.floor(rand() * 14);
    const dark = rand() > 0.25;
    mrCtx.strokeStyle = dark ? 'rgba(34,30,28,0.38)' : 'rgba(232,226,214,0.24)';
    mrCtx.lineWidth = 1.1 + rand() * 2.4;
    mrbCtx.strokeStyle = dark ? 'rgba(16,16,16,0.62)' : 'rgba(245,245,245,0.4)';
    mrbCtx.lineWidth = mrCtx.lineWidth + 0.8;
    mrCtx.beginPath();
    mrbCtx.beginPath();
    mrCtx.moveTo(cx, cy);
    mrbCtx.moveTo(cx, cy);
    for (let s = 0; s < steps; s++) {
      cx += (rand() - 0.5) * 26;
      cy += 6 + rand() * 14;
      mrCtx.lineTo(cx, cy);
      mrbCtx.lineTo(cx, cy);
    }
    mrCtx.stroke();
    mrbCtx.stroke();
  }

  // Fine mineral granite grain & scree speckles
  for (let i = 0; i < 9500; i++) {
    const x = rand() * 512;
    const y = rand() * 512;
    const sz = 1 + rand() * 2.2;
    const l = rand() > 0.5 ? 236 : 42;
    mrCtx.fillStyle = `rgba(${l},${l - 4},${l - 8},0.13)`;
    mrCtx.fillRect(x, y, sz, sz);
    mrbCtx.fillStyle = `rgba(${l},${l},${l},0.18)`;
    mrbCtx.fillRect(x, y, sz, sz);
  }

  const mountainRockMap = track(finalizeColorTexture(mrCanvas, maxAnisotropy, 7, 7));
  const mountainRockBump = track(finalizeDataTexture(mrbCanvas, maxAnisotropy, 7, 7));
  const mountainRockRoughness = track(finalizeDataTexture(mrrCanvas, maxAnisotropy, 7, 7));

  // 11. Procedural Laminated Safety-Glass Spiderweb Windshield Crack Overlay (512x512 transparent sRGB)
  const [wcCanvas, wcCtx] = makeCanvas(512, 512);
  wcCtx.clearRect(0, 0, 512, 512);
  const drawImpactWeb = (ix: number, iy: number, radius: number, rays: number) => {
    // Milky pulverized glass center
    const core = wcCtx.createRadialGradient(ix, iy, 2, ix, iy, radius * 0.24);
    core.addColorStop(0, 'rgba(245,250,255,0.92)');
    core.addColorStop(0.55, 'rgba(215,232,248,0.48)');
    core.addColorStop(1, 'rgba(215,232,248,0)');
    wcCtx.fillStyle = core;
    wcCtx.beginPath();
    wcCtx.arc(ix, iy, radius * 0.24, 0, Math.PI * 2);
    wcCtx.fill();

    // Jagged radial fractures
    const rayAngles: number[] = [];
    for (let r = 0; r < rays; r++) {
      const ang = (r / rays) * Math.PI * 2 + (rand() - 0.5) * 0.26;
      rayAngles.push(ang);
      const len = radius * (0.52 + rand() * 0.56);
      wcCtx.strokeStyle = 'rgba(240,248,255,0.88)';
      wcCtx.lineWidth = 1.4 + rand() * 1.4;
      wcCtx.beginPath();
      wcCtx.moveTo(ix, iy);
      let px = ix;
      let py = iy;
      const segs = 6;
      for (let s = 1; s <= segs; s++) {
        const frac = s / segs;
        const jitter = (rand() - 0.5) * 14 * frac;
        px = ix + Math.cos(ang) * len * frac - Math.sin(ang) * jitter;
        py = iy + Math.sin(ang) * len * frac + Math.cos(ang) * jitter;
        wcCtx.lineTo(px, py);
      }
      wcCtx.stroke();
    }

    // Concentric spiderweb fracture rings
    for (let ring = 1; ring <= 5; ring++) {
      const rr = (ring / 5) * radius * 0.68;
      wcCtx.strokeStyle = `rgba(225,240,255,${0.75 - ring * 0.1})`;
      wcCtx.lineWidth = Math.max(0.8, 1.8 - ring * 0.2);
      wcCtx.beginPath();
      rayAngles.forEach((ang, idx) => {
        const rVar = rr * (0.86 + rand() * 0.28);
        const rx = ix + Math.cos(ang) * rVar;
        const ry = iy + Math.sin(ang) * rVar;
        if (idx === 0) wcCtx.moveTo(rx, ry);
        else wcCtx.lineTo(rx, ry);
      });
      wcCtx.closePath();
      wcCtx.stroke();
    }
  };
  drawImpactWeb(215, 295, 195, 18);
  drawImpactWeb(345, 235, 130, 12);
  const windshieldCrackMap = track(finalizeColorTexture(wcCanvas, maxAnisotropy, 1, 1));

  return {
    asphaltMap,
    asphaltRoughness,
    asphaltBump,
    sidewalkMap,
    sidewalkBump,
    grassMap,
    grassBump,
    grassRoughness,
    grassTuftMap,
    barkMap,
    barkBump,
    foliageClusterMap,
    foliageClusterBump,
    palmFrondMap,
    contactShadowMap,
    stopStencilMap,
    yieldTrianglesMap,
    yieldSymbolMap,
    arrowStraightMap,
    arrowStraightRightMap,
    arrowStraightLeftMap,
    arrowDeviateLeftMap,
    yellowBoxGridMap,
    hatchedObliqueMap,
    zigzagYellowMap,
    cyclistCrossingMap,
    speedStencilMaps,
    parkingStencilMap,
    buildingFacades,
    buildingFacadeRoughness,
    buildingFacadeBump,
    glassCurtainMap,
    glassCurtainRoughness,
    glassCurtainBump,
    roofTileMap,
    roofTileBump,
    stonePlinthMap,
    stonePlinthBump,
    signTextures,
    licensePlatePlayer,
    licensePlateTraffic,
    drivingSchoolRoofMap,
    dashboardClusterMap,
    infotainmentScreenMap,
    grilleMeshMap,
    mountainRockMap,
    mountainRockBump,
    mountainRockRoughness,
    windshieldCrackMap,
    dispose: () => {
      for (const tex of allTextures) {
        tex.dispose();
      }
    },
  };
}

function createLicensePlateTexture(
  code: string,
  countryCode: string,
  maxAnisotropy: number
): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(512, 128);
  ctx.fillStyle = '#f8fafc';
  ctx.fillRect(0, 0, 512, 128);

  // Subtle metallic stamped border
  ctx.strokeStyle = '#1e293b';
  ctx.lineWidth = 8;
  ctx.strokeRect(6, 6, 500, 116);

  // Left blue country band
  ctx.fillStyle = '#1d4ed8';
  ctx.fillRect(10, 10, 66, 108);
  ctx.fillStyle = '#facc15';
  ctx.beginPath();
  ctx.arc(43, 42, 12, 0, Math.PI * 2);
  ctx.strokeStyle = '#facc15';
  ctx.lineWidth = 3;
  ctx.setLineDash([4, 4]);
  ctx.stroke();
  ctx.setLineDash([]);

  ctx.fillStyle = '#ffffff';
  ctx.font = '700 26px "Chakra Petch", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(countryCode, 43, 88);

  // Stamped dark registration numbers
  ctx.fillStyle = '#0f172a';
  ctx.font = '700 72px "Chakra Petch", monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(code, 294, 68);

  return finalizeColorTexture(canvas, maxAnisotropy);
}

function createDrivingSchoolRoofTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(512, 144);
  ctx.fillStyle = '#f8fafc';
  ctx.fillRect(0, 0, 512, 144);

  // Left blue L emblem square
  ctx.fillStyle = '#0284c7';
  ctx.fillRect(14, 14, 116, 116);
  ctx.fillStyle = '#ffffff';
  ctx.font = '700 84px "Chakra Petch", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('L', 72, 76);

  // Title text
  ctx.fillStyle = '#0f172a';
  ctx.font = '700 40px "Chakra Petch", sans-serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText('ESCOLA', 150, 54);
  ctx.fillStyle = '#0284c7';
  ctx.font = '700 28px "Plus Jakarta Sans", sans-serif';
  ctx.fillText('DE CONDUÇÃO', 150, 98);

  // Clean outer border
  ctx.strokeStyle = '#0f172a';
  ctx.lineWidth = 6;
  ctx.strokeRect(4, 4, 504, 136);

  return finalizeColorTexture(canvas, maxAnisotropy);
}

function createDashboardClusterTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(512, 160);
  ctx.fillStyle = '#090d16';
  ctx.fillRect(0, 0, 512, 160);

  // Two illuminated instrument rings (RPM left, Speed right)
  const drawDial = (cx: number, cy: number, accent: string, label: string, val: string) => {
    ctx.strokeStyle = '#1e293b';
    ctx.lineWidth = 10;
    ctx.beginPath();
    ctx.arc(cx, cy, 52, Math.PI * 0.78, Math.PI * 2.22);
    ctx.stroke();

    ctx.strokeStyle = accent;
    ctx.lineWidth = 10;
    ctx.beginPath();
    ctx.arc(cx, cy, 52, Math.PI * 0.78, Math.PI * 1.65);
    ctx.stroke();

    ctx.fillStyle = '#e2e8f0';
    ctx.font = '700 26px "Chakra Petch", monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(val, cx, cy - 2);

    ctx.fillStyle = '#64748b';
    ctx.font = '600 13px sans-serif';
    ctx.fillText(label, cx, cy + 26);
  };

  drawDial(105, 86, '#38bdf8', 'RPM', '2.1');
  drawDial(407, 86, '#22d3ee', 'KM/H', '50');

  // Center lane-assist mini graphic
  ctx.strokeStyle = '#38bdf8';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(222, 132);
  ctx.lineTo(242, 42);
  ctx.moveTo(290, 132);
  ctx.lineTo(270, 42);
  ctx.stroke();

  ctx.fillStyle = '#38bdf8';
  ctx.fillRect(248, 86, 16, 26);

  return finalizeColorTexture(canvas, maxAnisotropy);
}

function createInfotainmentScreenTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(512, 256);
  ctx.fillStyle = '#070d18';
  ctx.fillRect(0, 0, 512, 256);

  // Subtle dark automotive map background on left 62%
  ctx.fillStyle = '#0c1627';
  ctx.fillRect(10, 10, 308, 236);
  ctx.strokeStyle = '#1b2c47';
  ctx.lineWidth = 2;
  for (let gx = 40; gx < 310; gx += 46) {
    ctx.beginPath();
    ctx.moveTo(gx, 12);
    ctx.lineTo(gx, 244);
    ctx.stroke();
  }
  for (let gy = 40; gy < 240; gy += 42) {
    ctx.beginPath();
    ctx.moveTo(12, gy);
    ctx.lineTo(316, gy);
    ctx.stroke();
  }

  // Highlighted blue GPS route corridor
  ctx.strokeStyle = '#38bdf8';
  ctx.lineWidth = 10;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(164, 230);
  ctx.lineTo(164, 48);
  ctx.stroke();

  // Player GPS arrow marker
  ctx.fillStyle = '#e0f2fe';
  ctx.beginPath();
  ctx.moveTo(164, 152);
  ctx.lineTo(148, 186);
  ctx.lineTo(164, 177);
  ctx.lineTo(180, 186);
  ctx.closePath();
  ctx.fill();

  // Top nav strip
  ctx.fillStyle = '#0369a1';
  ctx.fillRect(10, 10, 308, 36);
  ctx.fillStyle = '#f8fafc';
  ctx.font = '700 17px sans-serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText('ViaReal NAV · Seguir em frente', 22, 29);

  // Right widget panel (climate & audio)
  ctx.fillStyle = '#101b2e';
  ctx.fillRect(328, 10, 174, 112);
  ctx.fillStyle = '#94a3b8';
  ctx.font = '600 13px sans-serif';
  ctx.fillText('CLIMATIZAÇÃO', 342, 34);
  ctx.fillStyle = '#38bdf8';
  ctx.font = '700 36px monospace';
  ctx.fillText('21.5°C', 342, 78);
  ctx.fillStyle = '#cbd5e1';
  ctx.font = '600 13px sans-serif';
  ctx.fillText('AUTO · A/C ON', 342, 106);

  ctx.fillStyle = '#101b2e';
  ctx.fillRect(328, 132, 174, 114);
  ctx.fillStyle = '#94a3b8';
  ctx.font = '600 13px sans-serif';
  ctx.fillText('ASSISTENTE', 342, 156);
  ctx.fillStyle = '#34d399';
  ctx.font = '700 16px sans-serif';
  ctx.fillText('SISTEMA ATIVO', 342, 188);
  ctx.fillStyle = '#64748b';
  ctx.font = '600 12px sans-serif';
  ctx.fillText('Câmara Traseira: R', 342, 220);

  return finalizeColorTexture(canvas, maxAnisotropy);
}

function createGrilleMeshTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(256, 128);
  ctx.fillStyle = '#0d1016';
  ctx.fillRect(0, 0, 256, 128);

  // Metallic dark satin honeycomb pattern
  ctx.strokeStyle = '#2b3240';
  ctx.lineWidth = 3;
  const r = 10;
  const dx = r * 1.75;
  const dy = r * 1.5;
  for (let row = -1; row < 12; row++) {
    for (let col = -1; col < 18; col++) {
      const cx = col * dx + (row % 2 === 0 ? 0 : dx / 2);
      const cy = row * dy;
      ctx.beginPath();
      for (let k = 0; k < 6; k++) {
        const a = (Math.PI / 3) * k + Math.PI / 6;
        const px = cx + Math.cos(a) * r;
        const py = cy + Math.sin(a) * r;
        if (k === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.stroke();
    }
  }
  return finalizeColorTexture(canvas, maxAnisotropy, 2, 1);
}

function drawSpeedLimitSign(ctx: CanvasRenderingContext2D, value: string): void {
  // White disc with crisp European red prohibition border
  ctx.fillStyle = '#f8fafc';
  ctx.beginPath();
  ctx.arc(256, 256, 246, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = '#c81e1e';
  ctx.lineWidth = 48;
  ctx.beginPath();
  ctx.arc(256, 256, 212, 0, Math.PI * 2);
  ctx.stroke();

  ctx.fillStyle = '#111827';
  ctx.font = value.length >= 3 ? '700 164px "Chakra Petch", sans-serif' : '700 205px "Chakra Petch", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(value, 256, 266);
}

function drawWarningTriangle(
  ctx: CanvasRenderingContext2D,
  bgColor: string,
  drawIcon: (c: CanvasRenderingContext2D) => void
): void {
  ctx.clearRect(0, 0, 512, 512);
  ctx.save();
  ctx.lineJoin = 'round';

  // Outer red border triangle
  ctx.beginPath();
  ctx.moveTo(256, 36);
  ctx.lineTo(476, 444);
  ctx.lineTo(36, 444);
  ctx.closePath();
  ctx.fillStyle = bgColor;
  ctx.fill();
  ctx.lineWidth = 44;
  ctx.strokeStyle = '#c81e1e';
  ctx.stroke();

  drawIcon(ctx);
  ctx.restore();
}

function createSignTexture(type: SignType, maxAnisotropy: number): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(512, 512);
  ctx.clearRect(0, 0, 512, 512);

  switch (type) {
    case 'STOP': {
      // Classic red octagon with white inner rim and crisp STOP letters
      const drawOctagon = (radius: number) => {
        ctx.beginPath();
        for (let i = 0; i < 8; i++) {
          const angle = (Math.PI / 8) + (i * Math.PI) / 4;
          const x = 256 + Math.cos(angle) * radius;
          const y = 256 + Math.sin(angle) * radius;
          if (i === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.closePath();
      };
      drawOctagon(248);
      ctx.fillStyle = '#f8fafc';
      ctx.fill();
      drawOctagon(232);
      ctx.fillStyle = '#c81e1e';
      ctx.fill();
      drawOctagon(212);
      ctx.strokeStyle = '#f8fafc';
      ctx.lineWidth = 10;
      ctx.stroke();

      ctx.fillStyle = '#ffffff';
      ctx.font = '700 132px "Chakra Petch", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('STOP', 256, 264);
      break;
    }

    case 'SPEED_30':
      drawSpeedLimitSign(ctx, '30');
      break;
    case 'SPEED_40':
      drawSpeedLimitSign(ctx, '40');
      break;
    case 'SPEED_50':
      drawSpeedLimitSign(ctx, '50');
      break;
    case 'SPEED_60':
      drawSpeedLimitSign(ctx, '60');
      break;
    case 'SPEED_80':
      drawSpeedLimitSign(ctx, '80');
      break;
    case 'SPEED_90':
      drawSpeedLimitSign(ctx, '90');
      break;
    case 'SPEED_100':
      drawSpeedLimitSign(ctx, '100');
      break;

    case 'NO_OVERTAKE': {
      ctx.fillStyle = '#f8fafc';
      ctx.beginPath();
      ctx.arc(256, 256, 246, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#c81e1e';
      ctx.lineWidth = 48;
      ctx.beginPath();
      ctx.arc(256, 256, 212, 0, Math.PI * 2);
      ctx.stroke();

      // Left red car (overtaking forbidden)
      drawCarSilhouette(ctx, 178, 258, '#c81e1e');
      // Right black car
      drawCarSilhouette(ctx, 334, 258, '#111827');
      break;
    }

    case 'END_NO_OVERTAKE': {
      ctx.fillStyle = '#f8fafc';
      ctx.beginPath();
      ctx.arc(256, 256, 246, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#1f2937';
      ctx.lineWidth = 14;
      ctx.beginPath();
      ctx.arc(256, 256, 236, 0, Math.PI * 2);
      ctx.stroke();

      drawCarSilhouette(ctx, 180, 258, '#6b7280');
      drawCarSilhouette(ctx, 332, 258, '#4b5563');

      // 4 crisp diagonal end-of-prohibition bars
      ctx.save();
      ctx.beginPath();
      ctx.arc(256, 256, 232, 0, Math.PI * 2);
      ctx.clip();
      ctx.translate(256, 256);
      ctx.rotate(-Math.PI / 4);
      ctx.fillStyle = '#111827';
      for (let i = -36; i <= 36; i += 24) {
        ctx.fillRect(-300, i - 6, 600, 12);
      }
      ctx.restore();
      break;
    }

    case 'PEDESTRIAN_CROSSING': {
      // European H7 blue square with white triangle + walking person on zebra
      ctx.fillStyle = '#1d4ed8';
      roundRect(ctx, 18, 18, 476, 476, 32);
      ctx.fill();
      ctx.strokeStyle = '#f8fafc';
      ctx.lineWidth = 14;
      roundRect(ctx, 30, 30, 452, 452, 24);
      ctx.stroke();

      // White inner triangle
      ctx.beginPath();
      ctx.moveTo(256, 72);
      ctx.lineTo(448, 434);
      ctx.lineTo(64, 434);
      ctx.closePath();
      ctx.fillStyle = '#f8fafc';
      ctx.fill();

      // Zebra stripes
      ctx.fillStyle = '#111827';
      for (let i = 0; i < 5; i++) {
        ctx.fillRect(128 + i * 54, 382, 34, 24);
      }
      // Walking figure
      drawWalkingFigure(ctx, 256, 278, 1.05);
      break;
    }

    case 'SCHOOL_ZONE': {
      drawWarningTriangle(ctx, '#f8fafc', (c) => {
        // Two children silhouettes (larger + smaller)
        drawWalkingFigure(c, 224, 316, 0.84);
        drawWalkingFigure(c, 298, 336, 0.65);
      });
      break;
    }

    case 'ROADWORKS': {
      drawWarningTriangle(ctx, '#facc15', (c) => {
        // Roadworker shoveling mound
        c.fillStyle = '#111827';
        // Mound of dirt
        c.beginPath();
        c.moveTo(148, 398);
        c.quadraticCurveTo(188, 335, 226, 398);
        c.closePath();
        c.fill();
        // Worker head
        c.beginPath();
        c.arc(286, 224, 22, 0, Math.PI * 2);
        c.fill();
        // Torso leaning forward
        c.lineWidth = 22;
        c.lineCap = 'round';
        c.strokeStyle = '#111827';
        c.beginPath();
        c.moveTo(282, 255);
        c.lineTo(252, 326);
        c.stroke();
        // Legs
        c.lineWidth = 18;
        c.beginPath();
        c.moveTo(252, 326);
        c.lineTo(238, 396);
        c.moveTo(252, 326);
        c.lineTo(314, 396);
        c.stroke();
        // Shovel handle
        c.lineWidth = 11;
        c.beginPath();
        c.moveTo(298, 286);
        c.lineTo(186, 378);
        c.stroke();
      });
      break;
    }

    case 'YIELD': {
      ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.moveTo(36, 68);
      ctx.lineTo(476, 68);
      ctx.lineTo(256, 468);
      ctx.closePath();
      ctx.fillStyle = '#f8fafc';
      ctx.fill();
      ctx.lineWidth = 46;
      ctx.strokeStyle = '#c81e1e';
      ctx.stroke();
      break;
    }

    case 'ROUNDABOUT': {
      // D4: Blue mandatory circle with 3 counter-clockwise white arrows
      ctx.fillStyle = '#1d4ed8';
      ctx.beginPath();
      ctx.arc(256, 256, 246, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#f8fafc';
      ctx.lineWidth = 14;
      ctx.beginPath();
      ctx.arc(256, 256, 232, 0, Math.PI * 2);
      ctx.stroke();

      drawRoundaboutArrows(ctx, 256, 256, 132, '#ffffff', 30);
      break;
    }

    case 'ROUNDABOUT_AHEAD': {
      drawWarningTriangle(ctx, '#f8fafc', (c) => {
        drawRoundaboutArrows(c, 256, 304, 86, '#111827', 22);
      });
      break;
    }

    case 'CROSSROAD': {
      drawWarningTriangle(ctx, '#f8fafc', (c) => {
        c.fillStyle = '#111827';
        // Vertical main road bar
        c.fillRect(230, 178, 52, 224);
        // Horizontal crossroad bar
        c.fillRect(146, 266, 220, 48);
      });
      break;
    }

    case 'T_JUNCTION_RIGHT': {
      drawWarningTriangle(ctx, '#f8fafc', (c) => {
        c.fillStyle = '#111827';
        // Vertical main road bar
        c.fillRect(216, 178, 54, 224);
        // Side branch joining from the right
        c.fillRect(256, 268, 122, 46);
      });
      break;
    }

    case 'T_JUNCTION_LEFT': {
      drawWarningTriangle(ctx, '#f8fafc', (c) => {
        c.fillStyle = '#111827';
        // Vertical main road bar
        c.fillRect(242, 178, 54, 224);
        // Side branch joining from the left
        c.fillRect(134, 268, 122, 46);
      });
      break;
    }

    case 'CURVE_RIGHT': {
      drawWarningTriangle(ctx, '#f8fafc', (c) => {
        c.strokeStyle = '#111827';
        c.lineWidth = 44;
        c.lineCap = 'round';
        c.lineJoin = 'round';
        c.beginPath();
        c.moveTo(222, 404);
        c.lineTo(222, 310);
        c.quadraticCurveTo(222, 240, 294, 222);
        c.lineTo(318, 214);
        c.stroke();
        // Crisp directional arrowhead
        c.fillStyle = '#111827';
        c.beginPath();
        c.moveTo(356, 204);
        c.lineTo(286, 176);
        c.lineTo(298, 250);
        c.closePath();
        c.fill();
      });
      break;
    }

    case 'CURVE_LEFT': {
      drawWarningTriangle(ctx, '#f8fafc', (c) => {
        c.strokeStyle = '#111827';
        c.lineWidth = 44;
        c.lineCap = 'round';
        c.lineJoin = 'round';
        c.beginPath();
        c.moveTo(290, 404);
        c.lineTo(290, 310);
        c.quadraticCurveTo(290, 240, 218, 222);
        c.lineTo(194, 214);
        c.stroke();
        c.fillStyle = '#111827';
        c.beginPath();
        c.moveTo(156, 204);
        c.lineTo(226, 176);
        c.lineTo(214, 250);
        c.closePath();
        c.fill();
      });
      break;
    }

    case 'CURVE_S': {
      drawWarningTriangle(ctx, '#f8fafc', (c) => {
        c.strokeStyle = '#111827';
        c.lineWidth = 38;
        c.lineCap = 'round';
        c.lineJoin = 'round';
        c.beginPath();
        c.moveTo(212, 408);
        c.lineTo(212, 344);
        c.bezierCurveTo(212, 304, 304, 306, 304, 264);
        c.bezierCurveTo(304, 228, 232, 228, 232, 196);
        c.stroke();
        c.fillStyle = '#111827';
        c.beginPath();
        c.moveTo(232, 152);
        c.lineTo(192, 214);
        c.lineTo(272, 214);
        c.closePath();
        c.fill();
      });
      break;
    }

    case 'PRIORITY_ROAD': {
      // D14: Yellow diamond inside crisp white diamond with dark outline (CV Manual p.1 & p.13)
      ctx.save();
      ctx.translate(256, 256);
      ctx.rotate(Math.PI / 4);
      ctx.fillStyle = '#f8fafc';
      roundRect(ctx, -172, -172, 344, 344, 20);
      ctx.fill();
      ctx.strokeStyle = '#111827';
      ctx.lineWidth = 14;
      roundRect(ctx, -166, -166, 332, 332, 18);
      ctx.stroke();

      ctx.fillStyle = '#facc15';
      roundRect(ctx, -112, -112, 224, 224, 10);
      ctx.fill();
      ctx.strokeStyle = '#111827';
      ctx.lineWidth = 10;
      ctx.stroke();
      ctx.restore();
      break;
    }

    case 'NO_HORN': {
      // B20: Proibição de sinais sonoros (CV Manual p.10 & p.16)
      ctx.fillStyle = '#f8fafc';
      ctx.beginPath();
      ctx.arc(256, 256, 246, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#c81e1e';
      ctx.lineWidth = 48;
      ctx.beginPath();
      ctx.arc(256, 256, 212, 0, Math.PI * 2);
      ctx.stroke();

      // Horn silhouette
      ctx.fillStyle = '#111827';
      ctx.beginPath();
      ctx.moveTo(132, 256);
      ctx.lineTo(298, 224);
      ctx.lineTo(298, 288);
      ctx.closePath();
      ctx.fill();
      ctx.beginPath();
      ctx.ellipse(134, 256, 18, 54, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(332, 256, 34, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#111827';
      ctx.lineWidth = 18;
      ctx.beginPath();
      ctx.arc(236, 274, 34, 0, Math.PI);
      ctx.stroke();

      // Red prohibition diagonal slash
      ctx.strokeStyle = '#c81e1e';
      ctx.lineWidth = 36;
      ctx.beginPath();
      ctx.moveTo(116, 116);
      ctx.lineTo(396, 396);
      ctx.stroke();
      break;
    }

    case 'MANDATORY_LIGHTS': {
      // C-Médios: Obrigação de utilizar luzes de cruzamento acesas (CV Manual p.11)
      ctx.fillStyle = '#1d4ed8';
      ctx.beginPath();
      ctx.arc(256, 256, 246, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#f8fafc';
      ctx.lineWidth = 14;
      ctx.beginPath();
      ctx.arc(256, 256, 232, 0, Math.PI * 2);
      ctx.stroke();

      // White headlight housing dome (right side)
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(294, 256, 86, -Math.PI / 2, Math.PI / 2);
      ctx.closePath();
      ctx.fill();

      // 5 angled dipped-beam rays to the left
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 20;
      ctx.lineCap = 'round';
      for (let i = -2; i <= 2; i++) {
        const y0 = 256 + i * 34;
        ctx.beginPath();
        ctx.moveTo(266, y0);
        ctx.lineTo(132, y0 + 44);
        ctx.stroke();
      }
      break;
    }

    case 'NO_STOP_PARK': {
      // B16: Paragem e estacionamento proibido (CV Manual p.10)
      ctx.fillStyle = '#1d4ed8';
      ctx.beginPath();
      ctx.arc(256, 256, 246, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#c81e1e';
      ctx.lineWidth = 48;
      ctx.beginPath();
      ctx.arc(256, 256, 212, 0, Math.PI * 2);
      ctx.stroke();

      ctx.strokeStyle = '#c81e1e';
      ctx.lineWidth = 42;
      ctx.beginPath();
      ctx.moveTo(120, 120);
      ctx.lineTo(392, 392);
      ctx.moveTo(392, 120);
      ctx.lineTo(120, 392);
      ctx.stroke();
      break;
    }

    case 'PARKING_END': {
      ctx.fillStyle = '#1d4ed8';
      roundRect(ctx, 18, 18, 476, 476, 32);
      ctx.fill();
      ctx.strokeStyle = '#f8fafc';
      ctx.lineWidth = 16;
      roundRect(ctx, 34, 34, 444, 444, 24);
      ctx.stroke();

      ctx.fillStyle = '#ffffff';
      ctx.font = '700 290px "Chakra Petch", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('P', 256, 266);
      break;
    }
  }

  return finalizeColorTexture(canvas, maxAnisotropy);
}

function roundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
): void {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

function drawCarSilhouette(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  color: string
): void {
  ctx.fillStyle = color;
  // Wheels
  ctx.fillRect(cx - 50, cy + 28, 22, 24);
  ctx.fillRect(cx + 28, cy + 28, 22, 24);
  // Lower body
  roundRect(ctx, cx - 56, cy - 8, 112, 46, 12);
  ctx.fill();
  // Cabin trapezoid
  ctx.beginPath();
  ctx.moveTo(cx - 42, cy - 6);
  ctx.lineTo(cx - 28, cy - 48);
  ctx.lineTo(cx + 28, cy - 48);
  ctx.lineTo(cx + 42, cy - 6);
  ctx.closePath();
  ctx.fill();
  // Windshield cutout
  ctx.fillStyle = '#f8fafc';
  ctx.beginPath();
  ctx.moveTo(cx - 32, cy - 10);
  ctx.lineTo(cx - 22, cy - 38);
  ctx.lineTo(cx + 22, cy - 38);
  ctx.lineTo(cx + 32, cy - 10);
  ctx.closePath();
  ctx.fill();
}

function drawWalkingFigure(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  scale: number
): void {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(scale, scale);
  ctx.fillStyle = '#111827';
  ctx.strokeStyle = '#111827';
  ctx.lineCap = 'round';

  // Head
  ctx.beginPath();
  ctx.arc(0, -68, 16, 0, Math.PI * 2);
  ctx.fill();

  // Torso
  ctx.lineWidth = 22;
  ctx.beginPath();
  ctx.moveTo(0, -44);
  ctx.lineTo(0, 6);
  ctx.stroke();

  // Arms
  ctx.lineWidth = 13;
  ctx.beginPath();
  ctx.moveTo(0, -38);
  ctx.lineTo(-28, -4);
  ctx.moveTo(0, -38);
  ctx.lineTo(28, -12);
  ctx.stroke();

  // Legs
  ctx.lineWidth = 15;
  ctx.beginPath();
  ctx.moveTo(0, 6);
  ctx.lineTo(-22, 62);
  ctx.moveTo(0, 6);
  ctx.lineTo(24, 62);
  ctx.stroke();

  ctx.restore();
}

function drawRoundaboutArrows(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  radius: number,
  color: string,
  lineWidth: number
): void {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = lineWidth;
  ctx.lineCap = 'butt';

  for (let i = 0; i < 3; i++) {
    ctx.save();
    ctx.rotate((i * Math.PI * 2) / 3 - Math.PI / 2);
    ctx.beginPath();
    ctx.arc(0, 0, radius, 0.28, -1.15, true);
    ctx.stroke();

    const endAngle = -1.15;
    const ax = Math.cos(endAngle) * radius;
    const ay = Math.sin(endAngle) * radius;
    ctx.save();
    ctx.translate(ax, ay);
    ctx.rotate(endAngle - Math.PI / 2);
    const s = lineWidth * 1.15;
    ctx.beginPath();
    ctx.moveTo(s * 0.9, 0);
    ctx.lineTo(-s * 0.65, -s * 0.85);
    ctx.lineTo(-s * 0.65, s * 0.85);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    ctx.restore();
  }
  ctx.restore();
}

