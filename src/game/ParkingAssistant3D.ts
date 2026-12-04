import * as THREE from 'three';
import type { ParkingAssistSnapshot, ParkingZone } from './types';

const IDEAL_SEGMENTS = 28;
const LIVE_SEGMENTS = 20;
const TRACK_HALF_W = 0.84; // Half of car wheel track (~1.68m total track width)
const RIBBON_HALF_W = 0.095; // Crisp wheel-track strip width
const CENTER_RIBBON_HALF_W = 0.56; // Flowing chevron centerline corridor width

interface RibbonBuffers {
  geo: THREE.BufferGeometry;
  pos: Float32Array;
  uv: Float32Array;
  mesh: THREE.Mesh;
}

function createRibbonBuffers(
  segments: number,
  mat: THREE.Material,
  renderOrder: number
): RibbonBuffers {
  const vertCount = (segments + 1) * 2;
  const pos = new Float32Array(vertCount * 3);
  const uv = new Float32Array(vertCount * 2);
  const normals = new Float32Array(vertCount * 3);
  const indices: number[] = [];

  for (let i = 0; i <= segments; i++) {
    const t = i / segments;
    const vi = i * 2;
    normals[vi * 3 + 1] = 1;
    normals[(vi + 1) * 3 + 1] = 1;
    uv[vi * 2] = 0;
    uv[vi * 2 + 1] = t;
    uv[(vi + 1) * 2] = 1;
    uv[(vi + 1) * 2 + 1] = t;

    if (i < segments) {
      const a = vi;
      const b = vi + 1;
      const c = vi + 2;
      const d = vi + 3;
      indices.push(a, c, b, b, c, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  geo.setIndex(indices);

  const mesh = new THREE.Mesh(geo, mat);
  mesh.frustumCulled = false;
  mesh.renderOrder = renderOrder;

  return { geo, pos, uv, mesh };
}

function createChevronGuideTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  ctx.clearRect(0, 0, 256, 512);

  // Subtle translucent corridor glow
  const bgGrad = ctx.createLinearGradient(0, 0, 256, 0);
  bgGrad.addColorStop(0, 'rgba(255,255,255,0)');
  bgGrad.addColorStop(0.2, 'rgba(255,255,255,0.16)');
  bgGrad.addColorStop(0.5, 'rgba(255,255,255,0.24)');
  bgGrad.addColorStop(0.8, 'rgba(255,255,255,0.16)');
  bgGrad.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, 256, 512);

  // Crisp directional chevrons pointing forward along +V
  ctx.strokeStyle = 'rgba(255,255,255,0.92)';
  ctx.lineWidth = 14;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  for (let y = 64; y < 512; y += 128) {
    ctx.beginPath();
    ctx.moveTo(54, y + 36);
    ctx.lineTo(128, y - 22);
    ctx.lineTo(202, y + 36);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(1, 5);
  return tex;
}

function createDashedTrackTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  ctx.clearRect(0, 0, 64, 256);
  ctx.fillStyle = 'rgba(255,255,255,0.95)';
  ctx.fillRect(10, 12, 44, 152);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(1, 7);
  return tex;
}

function createBayTargetTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 1024;
  const ctx = canvas.getContext('2d')!;

  ctx.clearRect(0, 0, 512, 1024);

  // Subtle fill inside legal parking rectangle
  ctx.fillStyle = 'rgba(255, 255, 255, 0.10)';
  ctx.fillRect(24, 24, 464, 976);

  // Legal curb margin band along right edge
  ctx.fillStyle = 'rgba(255, 255, 255, 0.14)';
  ctx.fillRect(422, 24, 66, 976);

  // Outer dashed alignment frame
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.78)';
  ctx.lineWidth = 10;
  ctx.setLineDash([28, 18]);
  ctx.strokeRect(24, 24, 464, 976);
  ctx.setLineDash([]);

  // Reinforced solid L-corners
  ctx.strokeStyle = 'rgba(255, 255, 255, 1.0)';
  ctx.lineWidth = 18;
  const cLen = 88;
  const corners: Array<[number, number, number, number]> = [
    [24, 24, 1, 1],
    [488, 24, -1, 1],
    [24, 1000, 1, -1],
    [488, 1000, -1, -1],
  ];
  for (const [cx, cy, dx, dy] of corners) {
    ctx.beginPath();
    ctx.moveTo(cx + dx * cLen, cy);
    ctx.lineTo(cx, cy);
    ctx.lineTo(cx, cy + dy * cLen);
    ctx.stroke();
  }

  // Ideal resting vehicle footprint silhouette centered in bay
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.65)';
  ctx.lineWidth = 8;
  const rx = 104;
  const ry = 230;
  const rw = 304;
  const rh = 564;
  const rad = 42;
  ctx.beginPath();
  ctx.moveTo(rx + rad, ry);
  ctx.lineTo(rx + rw - rad, ry);
  ctx.quadraticCurveTo(rx + rw, ry, rx + rw, ry + rad);
  ctx.lineTo(rx + rw, ry + rh - rad);
  ctx.quadraticCurveTo(rx + rw, ry + rh, rx + rw - rad, ry + rh);
  ctx.lineTo(rx + rad, ry + rh);
  ctx.quadraticCurveTo(rx, ry + rh, rx, ry + rh - rad);
  ctx.lineTo(rx, ry + rad);
  ctx.quadraticCurveTo(rx, ry, rx + rad, ry);
  ctx.closePath();
  ctx.stroke();

  // Front direction arrow inside target silhouette (top = -Z forward)
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.88)';
  ctx.lineWidth = 12;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.moveTo(202, 340);
  ctx.lineTo(256, 278);
  ctx.lineTo(310, 340);
  ctx.stroke();

  // Front stop alignment bar
  ctx.fillStyle = 'rgba(255, 255, 255, 0.92)';
  ctx.fillRect(66, 174, 380, 16);

  // Center alignment tick marks
  ctx.fillStyle = 'rgba(255, 255, 255, 0.75)';
  ctx.fillRect(250, 460, 12, 104);
  ctx.fillRect(212, 506, 88, 12);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * 3D Ground-Projected Parking Assistant ("Assistente de Estacionamento").
 * Renders zero-GC real-time trajectory ribbons directly on the asphalt:
 * 1. Ideal cubic-Bezier entry corridor with flowing chevrons from car to target bay
 * 2. Live Ackermann steering wheel-track projection arcs responding to steering input
 * 3. Glowing normative alignment bay frame + target car footprint + curb margin band
 */
export class ParkingAssistant3D {
  public readonly root = new THREE.Group();

  private chevronTex: THREE.CanvasTexture;
  private dashedTrackTex: THREE.CanvasTexture;
  private bayTargetTex: THREE.CanvasTexture;

  private idealCenterMat: THREE.MeshBasicMaterial;
  private idealEdgeMat: THREE.MeshBasicMaterial;
  private liveArcMat: THREE.MeshBasicMaterial;
  private bayTargetMat: THREE.MeshBasicMaterial;
  private distBarMat: THREE.MeshBasicMaterial;

  private idealCenter: RibbonBuffers;
  private idealLeft: RibbonBuffers;
  private idealRight: RibbonBuffers;
  private liveLeft: RibbonBuffers;
  private liveRight: RibbonBuffers;
  private distBars: THREE.Mesh[] = [];
  private bayTargetMesh: THREE.Mesh;

  // Scratch vectors (zero GC per frame)
  private readonly p0 = new THREE.Vector2();
  private readonly p1 = new THREE.Vector2();
  private readonly p2 = new THREE.Vector2();
  private readonly p3 = new THREE.Vector2();
  private readonly curPt = new THREE.Vector2();
  private readonly tanPt = new THREE.Vector2();

  private readonly colorCyan = new THREE.Color(0x38bdf8);
  private readonly colorEmerald = new THREE.Color(0x10b981);
  private readonly colorAmber = new THREE.Color(0xf59e0b);
  private readonly colorLive = new THREE.Color(0xfacc15);

  constructor(maxAnisotropy: number) {
    this.root.name = 'parking_assistant_3d';
    this.root.visible = false;

    this.chevronTex = createChevronGuideTexture();
    this.chevronTex.anisotropy = maxAnisotropy;

    this.dashedTrackTex = createDashedTrackTexture();
    this.dashedTrackTex.anisotropy = maxAnisotropy;

    this.bayTargetTex = createBayTargetTexture();
    this.bayTargetTex.anisotropy = maxAnisotropy;

    const polyOpts = {
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      polygonOffset: true,
      polygonOffsetFactor: -3,
      polygonOffsetUnits: -3,
    };

    this.idealCenterMat = new THREE.MeshBasicMaterial({
      ...polyOpts,
      map: this.chevronTex,
      color: this.colorCyan.clone(),
      opacity: 0.72,
    });

    this.idealEdgeMat = new THREE.MeshBasicMaterial({
      ...polyOpts,
      map: this.dashedTrackTex,
      color: this.colorCyan.clone(),
      opacity: 0.85,
    });

    this.liveArcMat = new THREE.MeshBasicMaterial({
      ...polyOpts,
      color: this.colorLive.clone(),
      opacity: 0.82,
    });

    this.bayTargetMat = new THREE.MeshBasicMaterial({
      ...polyOpts,
      map: this.bayTargetTex,
      color: this.colorCyan.clone(),
      opacity: 0.86,
    });

    this.distBarMat = new THREE.MeshBasicMaterial({
      ...polyOpts,
      color: 0xffffff,
      opacity: 0.78,
    });

    this.idealCenter = createRibbonBuffers(IDEAL_SEGMENTS, this.idealCenterMat, 12);
    this.idealLeft = createRibbonBuffers(IDEAL_SEGMENTS, this.idealEdgeMat, 13);
    this.idealRight = createRibbonBuffers(IDEAL_SEGMENTS, this.idealEdgeMat, 13);
    this.liveLeft = createRibbonBuffers(LIVE_SEGMENTS, this.liveArcMat, 14);
    this.liveRight = createRibbonBuffers(LIVE_SEGMENTS, this.liveArcMat, 14);

    this.root.add(
      this.idealCenter.mesh,
      this.idealLeft.mesh,
      this.idealRight.mesh,
      this.liveLeft.mesh,
      this.liveRight.mesh
    );

    // 3 transverse distance calibration bars along the live steering projection
    const barGeo = new THREE.PlaneGeometry(TRACK_HALF_W * 2, 0.11);
    barGeo.rotateX(-Math.PI / 2);
    for (let i = 0; i < 3; i++) {
      const bar = new THREE.Mesh(barGeo, this.distBarMat);
      bar.renderOrder = 14;
      bar.frustumCulled = false;
      this.distBars.push(bar);
      this.root.add(bar);
    }

    // Target parking bay overlay plane (scaled dynamically to match active ParkingZone dimensions)
    const bayGeo = new THREE.PlaneGeometry(1, 1);
    bayGeo.rotateX(-Math.PI / 2);
    this.bayTargetMesh = new THREE.Mesh(bayGeo, this.bayTargetMat);
    this.bayTargetMesh.renderOrder = 11;
    this.bayTargetMesh.frustumCulled = false;
    this.root.add(this.bayTargetMesh);
  }

  public hide(): void {
    this.root.visible = false;
  }

  public update(
    dt: number,
    elapsedSec: number,
    zone: ParkingZone,
    assist: ParkingAssistSnapshot,
    carX: number,
    carZ: number,
    carYaw: number,
    steerInput: number,
    speedMs: number
  ): void {
    this.root.visible = true;

    // 1. Animate scrolling chevron & dashed track textures along ground
    this.chevronTex.offset.y = (this.chevronTex.offset.y - dt * 1.45) % 1;
    this.dashedTrackTex.offset.y = (this.dashedTrackTex.offset.y - dt * 0.9) % 1;

    // 2. Semantic color feedback (Emerald = aligned, Amber = adjust/signal, Cyan = approaching)
    const targetColor =
      assist.phase === 'aligned_stop' || assist.phase === 'parked'
        ? this.colorEmerald
        : !assist.checks.blinkerRight || Math.abs(assist.headingErrorDeg) > 18
          ? this.colorAmber
          : this.colorCyan;

    this.idealCenterMat.color.lerp(targetColor, Math.min(1, dt * 8));
    this.idealEdgeMat.color.lerp(targetColor, Math.min(1, dt * 8));
    this.bayTargetMat.color.lerp(targetColor, Math.min(1, dt * 8));

    const liveColor =
      assist.phase === 'aligned_stop' || assist.phase === 'parked'
        ? this.colorEmerald
        : this.colorLive;
    this.liveArcMat.color.lerp(liveColor, Math.min(1, dt * 10));

    // Gentle pulse on bay frame when holding stop or aligned
    const pulse =
      assist.phase === 'aligned_stop'
        ? 0.84 + 0.14 * Math.sin(elapsedSec * 6.0)
        : 0.82;
    this.bayTargetMat.opacity = pulse;

    // 3. Position target bay glowing frame flush over the asphalt
    this.bayTargetMesh.position.set(zone.bayCenterX, 0.048, zone.centerZ);
    this.bayTargetMesh.scale.set(zone.bayWidth, 1, zone.bayLength);

    // 4. Update Ideal Cubic Bezier Trajectory from car front/center into bay center (heading -Z)
    const sinY = Math.sin(carYaw);
    const cosY = Math.cos(carYaw);
    const fwdX = -sinY;
    const fwdZ = -cosY;

    // Start smoothly right in front of the car when approaching, fade out once nearly parked inside bay
    const distToBay = Math.hypot(zone.bayCenterX - carX, zone.centerZ - carZ);
    const showIdealCurve = distToBay > 2.2 && assist.phase !== 'parked';
    this.idealCenter.mesh.visible = showIdealCurve;
    this.idealLeft.mesh.visible = showIdealCurve;
    this.idealRight.mesh.visible = showIdealCurve;

    if (showIdealCurve) {
      const startX = carX + fwdX * 2.15;
      const startZ = carZ + fwdZ * 2.15;
      const endX = zone.bayCenterX;
      const endZ = zone.centerZ;
      const span = Math.max(4.0, Math.hypot(endX - startX, endZ - startZ));
      const handleLen = THREE.MathUtils.clamp(span * 0.42, 2.2, 13.5);

      this.p0.set(startX, startZ);
      // Tangential departure from current car nose
      this.p1.set(startX + fwdX * handleLen, startZ + fwdZ * handleLen);
      // Tangential arrival straight into bay along -Z (or +Z if car already overshot bay and reversing!)
      const approachFromSouth = carZ >= zone.centerZ - 1.5;
      const arrivalDirZ = approachFromSouth ? -1 : 1;
      this.p2.set(endX, endZ - arrivalDirZ * handleLen);
      this.p3.set(endX, endZ);

      const yCenter = 0.052;
      const yEdge = 0.055;

      for (let i = 0; i <= IDEAL_SEGMENTS; i++) {
        const t = i / IDEAL_SEGMENTS;
        this.evalCubicBezier(t, this.curPt, this.tanPt);
        const len = Math.hypot(this.tanPt.x, this.tanPt.y) || 1;
        const tx = this.tanPt.x / len;
        const tz = this.tanPt.y / len;
        // Right normal perpendicular to tangent on XZ plane
        const nx = -tz;
        const nz = tx;

        this.writeRibbonVertex(this.idealCenter, i, this.curPt.x, this.curPt.y, nx, nz, CENTER_RIBBON_HALF_W, yCenter);

        const lx = this.curPt.x - nx * TRACK_HALF_W;
        const lz = this.curPt.y - nz * TRACK_HALF_W;
        this.writeRibbonVertex(this.idealLeft, i, lx, lz, nx, nz, RIBBON_HALF_W, yEdge);

        const rx = this.curPt.x + nx * TRACK_HALF_W;
        const rz = this.curPt.y + nz * TRACK_HALF_W;
        this.writeRibbonVertex(this.idealRight, i, rx, rz, nx, nz, RIBBON_HALF_W, yEdge);
      }

      this.idealCenter.geo.attributes.position.needsUpdate = true;
      this.idealLeft.geo.attributes.position.needsUpdate = true;
      this.idealRight.geo.attributes.position.needsUpdate = true;
      this.chevronTex.repeat.set(1, Math.max(2, span * 0.36));
      this.dashedTrackTex.repeat.set(1, Math.max(3, span * 0.55));
    }

    // 5. Update Live Ackermann Steering Wheel-Track Projection (responds instantly to steering & reverse gear!)
    const showLiveArc = assist.phase !== 'parked';
    this.liveLeft.mesh.visible = showLiveArc;
    this.liveRight.mesh.visible = showLiveArc;

    if (showLiveArc) {
      const reversing = speedMs < -0.15;
      const dirSign = reversing ? -1 : 1;
      const arcLength = 8.4;
      const stepDist = arcLength / LIVE_SEGMENTS;

      // Curvature matches TrafficWorldEngine Ackermann turnGain (~0.34 rad/m at full lock)
      const curvature = steerInput * 0.24 * dirSign;

      // Start from front bumper (forward) or rear bumper (reverse)
      let simX = carX + fwdX * (dirSign * 2.2);
      let simZ = carZ + fwdZ * (dirSign * 2.2);
      let simYaw = carYaw;

      const yLive = 0.062;
      const barIndices = [5, 11, 17];
      let barPtr = 0;

      for (let i = 0; i <= LIVE_SEGMENTS; i++) {
        const sSin = Math.sin(simYaw);
        const sCos = Math.cos(simYaw);
        const headingX = -sSin * dirSign;
        const headingZ = -sCos * dirSign;
        const rightX = sCos;
        const rightZ = -sSin;

        const lx = simX - rightX * TRACK_HALF_W;
        const lz = simZ - rightZ * TRACK_HALF_W;
        this.writeRibbonVertex(this.liveLeft, i, lx, lz, rightX, rightZ, RIBBON_HALF_W * 0.85, yLive);

        const rx = simX + rightX * TRACK_HALF_W;
        const rz = simZ + rightZ * TRACK_HALF_W;
        this.writeRibbonVertex(this.liveRight, i, rx, rz, rightX, rightZ, RIBBON_HALF_W * 0.85, yLive);

        if (barPtr < this.distBars.length && i === barIndices[barPtr]) {
          const bar = this.distBars[barPtr];
          bar.visible = true;
          bar.position.set(simX, yLive + 0.002, simZ);
          bar.rotation.y = simYaw;
          barPtr++;
        }

        // Integrate along projected arc
        simYaw += curvature * stepDist;
        simX += headingX * stepDist;
        simZ += headingZ * stepDist;
      }

      this.liveLeft.geo.attributes.position.needsUpdate = true;
      this.liveRight.geo.attributes.position.needsUpdate = true;
    } else {
      for (const bar of this.distBars) {
        bar.visible = false;
      }
    }
  }

  private evalCubicBezier(t: number, outPos: THREE.Vector2, outTan: THREE.Vector2): void {
    const u = 1 - t;
    const u2 = u * u;
    const t2 = t * t;
    const b0 = u2 * u;
    const b1 = 3 * u2 * t;
    const b2 = 3 * u * t2;
    const b3 = t2 * t;

    outPos.x = b0 * this.p0.x + b1 * this.p1.x + b2 * this.p2.x + b3 * this.p3.x;
    outPos.y = b0 * this.p0.y + b1 * this.p1.y + b2 * this.p2.y + b3 * this.p3.y;

    const d0 = 3 * u2;
    const d1 = 6 * u * t;
    const d2 = 3 * t2;
    outTan.x =
      d0 * (this.p1.x - this.p0.x) +
      d1 * (this.p2.x - this.p1.x) +
      d2 * (this.p3.x - this.p2.x);
    outTan.y =
      d0 * (this.p1.y - this.p0.y) +
      d1 * (this.p2.y - this.p1.y) +
      d2 * (this.p3.y - this.p2.y);
  }

  private writeRibbonVertex(
    buf: RibbonBuffers,
    i: number,
    cx: number,
    cz: number,
    nx: number,
    nz: number,
    halfW: number,
    y: number
  ): void {
    const base = i * 6;
    buf.pos[base] = cx - nx * halfW;
    buf.pos[base + 1] = y;
    buf.pos[base + 2] = cz - nz * halfW;

    buf.pos[base + 3] = cx + nx * halfW;
    buf.pos[base + 4] = y;
    buf.pos[base + 5] = cz + nz * halfW;
  }

  public dispose(): void {
    this.idealCenter.geo.dispose();
    this.idealLeft.geo.dispose();
    this.idealRight.geo.dispose();
    this.liveLeft.geo.dispose();
    this.liveRight.geo.dispose();
    this.bayTargetMesh.geometry.dispose();
    if (this.distBars[0]) {
      this.distBars[0].geometry.dispose();
    }
    this.chevronTex.dispose();
    this.dashedTrackTex.dispose();
    this.bayTargetTex.dispose();
    this.idealCenterMat.dispose();
    this.idealEdgeMat.dispose();
    this.liveArcMat.dispose();
    this.bayTargetMat.dispose();
    this.distBarMat.dispose();
  }
}
