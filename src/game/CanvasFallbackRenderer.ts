import * as THREE from 'three';
import type { TrafficVehicleVariant } from './models';
import type {
  CameraMode,
  CountryCodeConfig,
  ParkingAssistSnapshot,
  RouteDefinition,
  SignType,
  TimeOfDay,
  TrafficLightState,
} from './types';

export interface FallbackSideRoad {
  z: number;
  minX: number;
  maxX: number;
  halfWidth: number;
}

export interface FallbackAiActor {
  variant: TrafficVehicleVariant;
  x: number;
  z: number;
  headingY: number;
  width: number;
  length: number;
  braking: boolean;
}

export interface FallbackTrafficLight {
  z: number;
  gantryZ: number;
  state: TrafficLightState;
}

export interface FallbackCrosswalk {
  z: number;
  pedestrianX: number;
  pedestrianActive: boolean;
}

export interface FallbackCone {
  x: number;
  z: number;
  hit: boolean;
}

export interface FallbackRenderState {
  camera: THREE.PerspectiveCamera;
  cameraMode: CameraMode;
  timeOfDay: TimeOfDay;
  route: RouteDefinition;
  country: CountryCodeConfig;
  sideRoads: FallbackSideRoad[];
  trafficLights: FallbackTrafficLight[];
  crosswalks: FallbackCrosswalk[];
  cones: FallbackCone[];
  aiCars: FallbackAiActor[];
  player: {
    x: number;
    z: number;
    yaw: number;
    steerInput: number;
    braking: boolean;
    blinkerLeft: boolean;
    blinkerRight: boolean;
    hazardLights: boolean;
    blinkerPulseOn: boolean;
    headlightsOn: boolean;
  };
  parkingAssist: ParkingAssistSnapshot | null;
}

interface ProjectedPoint {
  x: number;
  y: number;
  depth: number;
  visible: boolean;
}

interface DrawableItem {
  depth: number;
  draw: (ctx: CanvasRenderingContext2D) => void;
}

const ROAD_WIDTH = 9.6;
const SIDE_AVE_X = 64;
const SIDE_AVE_WIDTH = 9.6;

// Module-scope scratch vectors (zero per-frame allocations)
const _vWorld = new THREE.Vector3();
const _vCam = new THREE.Vector3();
const _vNdc = new THREE.Vector3();

/**
 * Software Canvas 2D Perspective 3D Fallback Renderer.
 * Activated seamlessly if the browser has WebGL completely disabled (e.g. sandboxed/GPU-disabled),
 * rendering the exact same ViaReal 3D camera perspective, road network, traffic, signs & rules
 * without throwing WebGL context errors.
 */
export class CanvasFallbackRenderer {
  public readonly domElement: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private width = 1280;
  private height = 720;
  private dpr = 1;

  constructor(canvas: HTMLCanvasElement, width: number, height: number) {
    this.domElement = canvas;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('2D canvas context unavailable');
    }
    this.ctx = ctx;
    this.setSize(width, height);
  }

  public setSize(width: number, height: number): void {
    this.width = Math.max(320, Math.round(width));
    this.height = Math.max(240, Math.round(height));
    this.dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    this.domElement.width = Math.round(this.width * this.dpr);
    this.domElement.height = Math.round(this.height * this.dpr);
    this.domElement.style.width = `${this.width}px`;
    this.domElement.style.height = `${this.height}px`;
  }

  private project(
    wx: number,
    wy: number,
    wz: number,
    camera: THREE.PerspectiveCamera,
    out: ProjectedPoint
  ): boolean {
    _vWorld.set(wx, wy, wz);
    _vCam.copy(_vWorld).applyMatrix4(camera.matrixWorldInverse);
    const depth = -_vCam.z;
    if (depth < 0.35 || depth > 340) {
      out.visible = false;
      out.depth = depth;
      return false;
    }
    _vNdc.copy(_vWorld).project(camera);
    out.x = (_vNdc.x * 0.5 + 0.5) * this.width;
    out.y = (-_vNdc.y * 0.5 + 0.5) * this.height;
    out.depth = depth;
    out.visible = true;
    return true;
  }

  private drawWorldQuad(
    ctx: CanvasRenderingContext2D,
    camera: THREE.PerspectiveCamera,
    pts: Array<[number, number, number]>,
    fillStyle: string,
    strokeStyle?: string,
    lineWidth = 1
  ): void {
    // Near-plane clipping in camera space so road quads never flip behind camera
    const nearZ = -0.45;
    const camPts: THREE.Vector3[] = [];
    for (let i = 0; i < pts.length; i++) {
      const p = new THREE.Vector3(pts[i][0], pts[i][1], pts[i][2]).applyMatrix4(
        camera.matrixWorldInverse
      );
      camPts.push(p);
    }

    const clipped: THREE.Vector3[] = [];
    for (let i = 0; i < camPts.length; i++) {
      const cur = camPts[i];
      const next = camPts[(i + 1) % camPts.length];
      const curIn = cur.z <= nearZ;
      const nextIn = next.z <= nearZ;
      if (curIn) clipped.push(cur);
      if (curIn !== nextIn) {
        const t = (nearZ - cur.z) / (next.z - cur.z);
        clipped.push(
          new THREE.Vector3(
            cur.x + (next.x - cur.x) * t,
            cur.y + (next.y - cur.y) * t,
            nearZ
          )
        );
      }
    }

    if (clipped.length < 3) return;

    ctx.beginPath();
    for (let i = 0; i < clipped.length; i++) {
      const p = clipped[i].clone().applyMatrix4(camera.projectionMatrix);
      const sx = (p.x * 0.5 + 0.5) * this.width;
      const sy = (-p.y * 0.5 + 0.5) * this.height;
      if (i === 0) ctx.moveTo(sx, sy);
      else ctx.lineTo(sx, sy);
    }
    ctx.closePath();
    ctx.fillStyle = fillStyle;
    ctx.fill();
    if (strokeStyle) {
      ctx.strokeStyle = strokeStyle;
      ctx.lineWidth = lineWidth;
      ctx.stroke();
    }
  }

  private drawWorldBox(
    ctx: CanvasRenderingContext2D,
    camera: THREE.PerspectiveCamera,
    cx: number,
    baseY: number,
    cz: number,
    w: number,
    h: number,
    d: number,
    yaw: number,
    colorFront: string,
    colorSide: string,
    colorTop: string
  ): void {
    const cos = Math.cos(yaw);
    const sin = Math.sin(yaw);
    const hw = w * 0.5;
    const hd = d * 0.5;

    const cornersLocal: Array<[number, number]> = [
      [-hw, -hd],
      [hw, -hd],
      [hw, hd],
      [-hw, hd],
    ];
    const bottom: Array<[number, number, number]> = [];
    const top: Array<[number, number, number]> = [];
    for (const [lx, lz] of cornersLocal) {
      const wx = cx + lx * cos + lz * sin;
      const wz = cz - lx * sin + lz * cos;
      bottom.push([wx, baseY, wz]);
      top.push([wx, baseY + h, wz]);
    }

    // Draw faces sorted by distance to camera
    const faces: Array<{ quad: Array<[number, number, number]>; color: string; distSq: number }> = [
      { quad: [bottom[0], bottom[1], top[1], top[0]], color: colorFront, distSq: 0 }, // -Z face
      { quad: [bottom[2], bottom[3], top[3], top[2]], color: colorFront, distSq: 0 }, // +Z face
      { quad: [bottom[1], bottom[2], top[2], top[1]], color: colorSide, distSq: 0 }, // +X face
      { quad: [bottom[3], bottom[0], top[0], top[3]], color: colorSide, distSq: 0 }, // -X face
      { quad: [top[0], top[1], top[2], top[3]], color: colorTop, distSq: 0 }, // top
    ];

    const camX = camera.position.x;
    const camY = camera.position.y;
    const camZ = camera.position.z;
    for (const f of faces) {
      let mx = 0;
      let my = 0;
      let mz = 0;
      for (const q of f.quad) {
        mx += q[0];
        my += q[1];
        mz += q[2];
      }
      mx *= 0.25;
      my *= 0.25;
      mz *= 0.25;
      f.distSq = (mx - camX) ** 2 + (my - camY) ** 2 + (mz - camZ) ** 2;
    }

    faces.sort((a, b) => b.distSq - a.distSq);
    for (let i = 0; i < faces.length; i++) {
      this.drawWorldQuad(ctx, camera, faces[i].quad, faces[i].color);
    }
  }

  public render(state: FallbackRenderState): void {
    const { ctx, width, height } = this;
    const { camera, timeOfDay, route, player } = state;

    camera.updateMatrixWorld();

    ctx.save();
    ctx.scale(this.dpr, this.dpr);

    // 1. Sky & Horizon Gradient
    const horizonY = this.computeHorizonY(camera);
    const skyGrad = ctx.createLinearGradient(0, 0, 0, Math.max(80, horizonY));
    if (timeOfDay === 'morning') {
      skyGrad.addColorStop(0, '#2563ad');
      skyGrad.addColorStop(0.65, '#86bce8');
      skyGrad.addColorStop(1, '#cfe2f3');
    } else if (timeOfDay === 'golden') {
      skyGrad.addColorStop(0, '#2a4d7d');
      skyGrad.addColorStop(0.58, '#8ba7c9');
      skyGrad.addColorStop(1, '#e8c39b');
    } else {
      skyGrad.addColorStop(0, '#0f172a');
      skyGrad.addColorStop(0.6, '#1e293b');
      skyGrad.addColorStop(1, '#475569');
    }
    ctx.fillStyle = skyGrad;
    ctx.fillRect(0, 0, width, height);

    // Terrain ground below horizon
    const groundGrad = ctx.createLinearGradient(0, horizonY, 0, height);
    if (timeOfDay === 'dusk') {
      groundGrad.addColorStop(0, '#1e293b');
      groundGrad.addColorStop(1, '#1d2d1f');
    } else if (timeOfDay === 'golden') {
      groundGrad.addColorStop(0, '#8d8c6a');
      groundGrad.addColorStop(1, '#485b3a');
    } else {
      groundGrad.addColorStop(0, '#789469');
      groundGrad.addColorStop(1, '#44633a');
    }
    ctx.fillStyle = groundGrad;
    ctx.fillRect(0, horizonY - 2, width, height - horizonY + 4);

    // 2. Main Boulevard + Parallel Ring Boulevards + Side Avenues
    const roadColor = timeOfDay === 'dusk' ? '#21262e' : '#2f343d';
    const sidewalkColor = timeOfDay === 'dusk' ? '#475569' : '#94a3b8';

    const viewMinZ = Math.max(-route.lengthM - 90, player.z - 220);
    const viewMaxZ = Math.min(45, player.z + 40);

    // Draw Main Road in 22m strips for clean near-plane perspective
    const stripStep = 22;
    for (let z = viewMinZ; z < viewMaxZ; z += stripStep) {
      const z2 = Math.min(viewMaxZ, z + stripStep);
      // Sidewalks
      this.drawWorldQuad(
        ctx,
        camera,
        [
          [-ROAD_WIDTH / 2 - 3.2, 0.04, z],
          [-ROAD_WIDTH / 2, 0.04, z],
          [-ROAD_WIDTH / 2, 0.04, z2],
          [-ROAD_WIDTH / 2 - 3.2, 0.04, z2],
        ],
        sidewalkColor
      );
      this.drawWorldQuad(
        ctx,
        camera,
        [
          [ROAD_WIDTH / 2, 0.04, z],
          [ROAD_WIDTH / 2 + 3.2, 0.04, z],
          [ROAD_WIDTH / 2 + 3.2, 0.04, z2],
          [ROAD_WIDTH / 2, 0.04, z2],
        ],
        sidewalkColor
      );
      // Main Asphalt
      this.drawWorldQuad(
        ctx,
        camera,
        [
          [-ROAD_WIDTH / 2, 0, z],
          [ROAD_WIDTH / 2, 0, z],
          [ROAD_WIDTH / 2, 0, z2],
          [-ROAD_WIDTH / 2, 0, z2],
        ],
        roadColor
      );
    }

    // Parallel East & West Ring Boulevards (only when player is near or viewing toward them)
    for (const side of [-1, 1] as const) {
      const aveX = side * SIDE_AVE_X;
      if (Math.abs(player.x - aveX) < 110) {
        for (let z = viewMinZ; z < viewMaxZ; z += 30) {
          const z2 = Math.min(viewMaxZ, z + 30);
          this.drawWorldQuad(
            ctx,
            camera,
            [
              [aveX - SIDE_AVE_WIDTH / 2, 0.01, z],
              [aveX + SIDE_AVE_WIDTH / 2, 0.01, z],
              [aveX + SIDE_AVE_WIDTH / 2, 0.01, z2],
              [aveX - SIDE_AVE_WIDTH / 2, 0.01, z2],
            ],
            roadColor
          );
          // Center dashed line on Ring Boulevard
          if (Math.floor(Math.abs(z) / 30) % 2 === 0) {
            this.drawWorldQuad(
              ctx,
              camera,
              [
                [aveX - 0.12, 0.03, z + 6],
                [aveX + 0.12, 0.03, z + 6],
                [aveX + 0.12, 0.03, z + 15],
                [aveX - 0.12, 0.03, z + 15],
              ],
              '#e2e8f0'
            );
          }
        }
      }
    }

    // Connecting Side Avenues
    for (const sr of state.sideRoads) {
      if (sr.z < viewMinZ - 20 || sr.z > viewMaxZ + 20) continue;
      this.drawWorldQuad(
        ctx,
        camera,
        [
          [sr.minX, 0.015, sr.z - sr.halfWidth],
          [sr.maxX, 0.015, sr.z - sr.halfWidth],
          [sr.maxX, 0.015, sr.z + sr.halfWidth],
          [sr.minX, 0.015, sr.z + sr.halfWidth],
        ],
        roadColor
      );
      // Center dashes along side arms
      for (let x = sr.minX + 6; x < sr.maxX - 6; x += 10) {
        if (Math.abs(x) < 7) continue;
        this.drawWorldQuad(
          ctx,
          camera,
          [
            [x, 0.03, sr.z - 0.12],
            [x + 4, 0.03, sr.z - 0.12],
            [x + 4, 0.03, sr.z + 0.12],
            [x, 0.03, sr.z + 0.12],
          ],
          '#e2e8f0'
        );
      }
    }

    // Roundabouts (Asphalt disk + planted central island)
    for (const rb of route.roundabouts) {
      if (rb.centerZ < viewMinZ - 35 || rb.centerZ > viewMaxZ + 35) continue;
      this.drawWorldCircle(ctx, camera, 0, 0.02, rb.centerZ, rb.outerRadius, 24, roadColor);
      this.drawWorldCircle(ctx, camera, 0, 0.08, rb.centerZ, rb.innerRadius + 0.35, 20, '#cbd5e1');
      this.drawWorldCircle(ctx, camera, 0, 0.16, rb.centerZ, rb.innerRadius - 0.15, 18, '#3f7d42');
    }

    // Recessed Parallel Parking Lay-bys + Finish Parking Bay
    for (const pz of route.parkingZones) {
      if (pz.centerZ < viewMinZ - 30 || pz.centerZ > viewMaxZ + 30) continue;
      const halfL = pz.bayLength / 2;
      const halfW = pz.bayWidth / 2;
      if (pz.style === 'parallel_layby') {
        this.drawWorldQuad(
          ctx,
          camera,
          [
            [ROAD_WIDTH / 2 - 0.1, 0.015, pz.centerZ - halfL - 4],
            [pz.bayCenterX + halfW + 0.4, 0.015, pz.centerZ - halfL - 1.2],
            [pz.bayCenterX + halfW + 0.4, 0.015, pz.centerZ + halfL + 1.2],
            [ROAD_WIDTH / 2 - 0.1, 0.015, pz.centerZ + halfL + 4],
          ],
          roadColor
        );
      }
      // Parking bay border outline
      const isActiveBay = state.parkingAssist?.zoneId === pz.id;
      const borderCol = isActiveBay
        ? state.parkingAssist?.phase === 'aligned_stop' || state.parkingAssist?.phase === 'parked'
          ? '#10b981'
          : '#38bdf8'
        : '#f8fafc';
      this.drawWorldQuad(
        ctx,
        camera,
        [
          [pz.bayCenterX - halfW, 0.03, pz.centerZ - halfL],
          [pz.bayCenterX + halfW, 0.03, pz.centerZ - halfL],
          [pz.bayCenterX + halfW, 0.03, pz.centerZ + halfL],
          [pz.bayCenterX - halfW, 0.03, pz.centerZ + halfL],
        ],
        isActiveBay ? 'rgba(56, 189, 248, 0.18)' : 'rgba(248, 250, 252, 0.08)',
        borderCol,
        2.5
      );
    }

    // Center Lane Markings (Dashed vs Solid)
    const firstDashZ = Math.floor(viewMaxZ / 8.5) * 8.5;
    for (let z = firstDashZ; z > viewMinZ; z -= 8.5) {
      const inRb = route.roundabouts.some((rb) => Math.abs(z - rb.centerZ) < rb.outerRadius + 2);
      if (inRb) continue;
      const zone =
        route.zones.find((zn) => z <= zn.startZ && z > zn.endZ) ??
        route.zones[route.zones.length - 1];
      if (zone.noOvertake) {
        const lineColor = zone.isRoadworks ? '#facc15' : '#f1f5f9';
        this.drawWorldQuad(
          ctx,
          camera,
          [
            [-0.26, 0.025, z - 8.4],
            [-0.08, 0.025, z - 8.4],
            [-0.08, 0.025, z],
            [-0.26, 0.025, z],
          ],
          lineColor
        );
        this.drawWorldQuad(
          ctx,
          camera,
          [
            [0.08, 0.025, z - 8.4],
            [0.26, 0.025, z - 8.4],
            [0.26, 0.025, z],
            [0.08, 0.025, z],
          ],
          lineColor
        );
      } else {
        this.drawWorldQuad(
          ctx,
          camera,
          [
            [-0.1, 0.025, z - 3.6],
            [0.1, 0.025, z - 3.6],
            [0.1, 0.025, z],
            [-0.1, 0.025, z],
          ],
          '#f1f5f9'
        );
      }
    }

    // STOP bars & Crosswalk stripes
    for (const st of route.stops) {
      if (st.z < viewMinZ || st.z > viewMaxZ) continue;
      this.drawWorldQuad(
        ctx,
        camera,
        [
          [0.2, 0.03, st.z - 0.28],
          [ROAD_WIDTH / 2 - 0.2, 0.03, st.z - 0.28],
          [ROAD_WIDTH / 2 - 0.2, 0.03, st.z + 0.28],
          [0.2, 0.03, st.z + 0.28],
        ],
        '#ffffff'
      );
    }
    for (const cw of state.crosswalks) {
      if (cw.z < viewMinZ || cw.z > viewMaxZ) continue;
      for (let x = -3.8; x <= 3.81; x += 1.15) {
        this.drawWorldQuad(
          ctx,
          camera,
          [
            [x - 0.28, 0.03, cw.z - 1.9],
            [x + 0.28, 0.03, cw.z - 1.9],
            [x + 0.28, 0.03, cw.z + 1.9],
            [x - 0.28, 0.03, cw.z + 1.9],
          ],
          '#f8fafc'
        );
      }
    }

    // Parking Assistant Ground Ideal Trajectory Curve (when active!)
    if (state.parkingAssist) {
      const pz = route.parkingZones.find((p) => p.id === state.parkingAssist?.zoneId);
      if (pz) {
        this.drawParkingTrajectory(ctx, camera, pz.bayCenterX, pz.centerZ, pz.bayLength, state.parkingAssist);
      }
    }

    // 3. Collect Depth-Sorted 3D Objects (Buildings, Signs, Lights, Cones, Pedestrians, AI Vehicles, Player Car)
    const drawables: DrawableItem[] = [];
    const proj: ProjectedPoint = { x: 0, y: 0, depth: 0, visible: false };

    // Diverse Roadside Buildings (deterministic variety matching Main & Ring Boulevards)
    const bldgColors = [
      { front: '#d9c5a7', side: '#b89f7d', top: '#9b4432' }, // Terracotta colonial
      { front: '#5a7f9e', side: '#3d5d7a', top: '#1e293b' }, // Modern glass tower
      { front: '#cbd5e1', side: '#94a3b8', top: '#475569' }, // Balcony apartment
      { front: '#e2c9b0', side: '#c2a68a', top: '#7c3f2e' }, // Townhouse row
      { front: '#b4c2cf', side: '#8a99a8', top: '#334155' }, // Civic plaza
    ];
    const startBldgZ = Math.floor(viewMaxZ / 34) * 34;
    for (let z = startBldgZ; z > viewMinZ; z -= 34) {
      if (z < -1120 && z > -1810) continue; // rural highway stretch
      const nearJunction =
        route.roundabouts.some((rb) => Math.abs(z - rb.centerZ) < rb.outerRadius + 15) ||
        state.sideRoads.some((sr) => Math.abs(z - sr.z) < sr.halfWidth + 14);
      if (nearJunction) continue;

      const idxBase = Math.abs(Math.round(z / 34));
      for (const side of [-1, 1] as const) {
        const pal = bldgColors[(idxBase + (side === 1 ? 1 : 3)) % bldgColors.length];
        const w = 11 + ((idxBase * 7 + (side > 0 ? 3 : 0)) % 6);
        const h = 10 + ((idxBase * 11 + (side > 0 ? 5 : 2)) % 12);
        const d = 14 + ((idxBase * 5) % 7);
        const bx = side * (ROAD_WIDTH / 2 + 5.5 + w * 0.5);
        if (this.project(bx, h * 0.5, z, camera, proj)) {
          const depth = proj.depth;
          drawables.push({
            depth,
            draw: (c) =>
              this.drawWorldBox(c, camera, bx, 0, z, w, h, d, 0, pal.front, pal.side, pal.top),
          });
        }
      }
    }

    // Road Signs
    for (const s of route.signs) {
      if (s.z < viewMinZ || s.z > viewMaxZ) continue;
      const sx = s.side === 'left' ? -(ROAD_WIDTH / 2 + 1.05) : ROAD_WIDTH / 2 + 1.05;
      if (this.project(sx, 2.3, s.z, camera, proj)) {
        const px = proj.x;
        const py = proj.y;
        const depth = proj.depth;
        const baseProj: ProjectedPoint = { x: 0, y: 0, depth: 0, visible: false };
        this.project(sx, 0, s.z, camera, baseProj);
        const signType = s.type;
        drawables.push({
          depth,
          draw: (c) => this.drawSignBillboard(c, px, py, baseProj.visible ? baseProj.y : py + 40, depth, signType, state.country),
        });
      }
    }

    // Traffic Lights
    for (const tl of state.trafficLights) {
      if (tl.gantryZ < viewMinZ || tl.gantryZ > viewMaxZ) continue;
      if (this.project(2.35, 5.1, tl.gantryZ, camera, proj)) {
        const px = proj.x;
        const py = proj.y;
        const depth = proj.depth;
        const lightState = tl.state;
        const poleProj: ProjectedPoint = { x: 0, y: 0, depth: 0, visible: false };
        this.project(ROAD_WIDTH / 2 + 0.9, 0, tl.gantryZ, camera, poleProj);
        drawables.push({
          depth,
          draw: (c) => {
            const scale = Math.max(0.22, Math.min(2.2, 18 / depth));
            c.strokeStyle = '#475569';
            c.lineWidth = Math.max(2, 4 * scale);
            if (poleProj.visible) {
              c.beginPath();
              c.moveTo(poleProj.x, poleProj.y);
              c.lineTo(poleProj.x, py);
              c.lineTo(px, py);
              c.stroke();
            }
            const bw = 16 * scale;
            const bh = 38 * scale;
            c.fillStyle = '#0f172a';
            c.fillRect(px - bw / 2, py - bh / 2, bw, bh);
            const r = 4.2 * scale;
            const colors: Array<[TrafficLightState, string, string, number]> = [
              ['red', '#ef4444', '#450a0a', -bh * 0.3],
              ['amber', '#f59e0b', '#451a03', 0],
              ['green', '#22c55e', '#052e16', bh * 0.3],
            ];
            for (const [stName, onCol, offCol, dy] of colors) {
              c.beginPath();
              c.arc(px, py + dy, r, 0, Math.PI * 2);
              c.fillStyle = lightState === stName ? onCol : offCol;
              c.fill();
            }
          },
        });
      }
    }

    // Pedestrians
    for (const cw of state.crosswalks) {
      if (cw.z < viewMinZ || cw.z > viewMaxZ) continue;
      if (this.project(cw.pedestrianX, 1.0, cw.z, camera, proj)) {
        const px = proj.x;
        const py = proj.y;
        const depth = proj.depth;
        drawables.push({
          depth,
          draw: (c) => {
            const sc = Math.max(0.2, Math.min(2.2, 22 / depth));
            c.fillStyle = '#1e293b';
            c.fillRect(px - 3 * sc, py + 2 * sc, 6 * sc, 12 * sc);
            c.fillStyle = '#dc2626';
            c.fillRect(px - 4.5 * sc, py - 9 * sc, 9 * sc, 12 * sc);
            c.beginPath();
            c.arc(px, py - 13 * sc, 4 * sc, 0, Math.PI * 2);
            c.fillStyle = '#f3c9a6';
            c.fill();
          },
        });
      }
    }

    // Roadwork Cones
    for (const cone of state.cones) {
      if (cone.z < viewMinZ || cone.z > viewMaxZ) continue;
      if (this.project(cone.x, 0.35, cone.z, camera, proj)) {
        const px = proj.x;
        const py = proj.y;
        const depth = proj.depth;
        drawables.push({
          depth,
          draw: (c) => {
            const sc = Math.max(0.18, Math.min(2.0, 16 / depth));
            c.fillStyle = '#f97316';
            c.beginPath();
            c.moveTo(px, py - 9 * sc);
            c.lineTo(px + 6 * sc, py + 6 * sc);
            c.lineTo(px - 6 * sc, py + 6 * sc);
            c.closePath();
            c.fill();
          },
        });
      }
    }

    // AI Vehicles (Cars, Buses, Trucks, Motorcycles, Bicycles)
    for (const ai of state.aiCars) {
      if (Math.abs(ai.z - player.z) > 210 && Math.abs(ai.x - player.x) > 120) continue;
      if (this.project(ai.x, 0.9, ai.z, camera, proj)) {
        const depth = proj.depth;
        const actor = ai;
        drawables.push({
          depth,
          draw: (c) => this.drawVehicle(c, camera, actor),
        });
      }
    }

    // Player Car (in Chase view)
    if (state.cameraMode === 'chase') {
      if (this.project(player.x, 0.85, player.z, camera, proj)) {
        const depth = proj.depth;
        drawables.push({
          depth,
          draw: (c) => this.drawPlayerCar(c, camera, player),
        });
      }
    }

    // Sort far -> near and paint
    drawables.sort((a, b) => b.depth - a.depth);
    for (let i = 0; i < drawables.length; i++) {
      drawables[i].draw(ctx);
    }

    // Cockpit / Hood subtle dashboard frame when in first-person camera
    if (state.cameraMode === 'cockpit') {
      this.drawCockpitOverlay(ctx, player.steerInput);
    }

    ctx.restore();
  }

  private drawVehicle(
    ctx: CanvasRenderingContext2D,
    camera: THREE.PerspectiveCamera,
    ai: FallbackAiActor
  ): void {
    const h =
      ai.variant === 'bus'
        ? 2.85
        : ai.variant === 'truck'
          ? 2.65
          : ai.variant === 'van'
            ? 2.05
            : ai.variant === 'suv'
              ? 1.65
              : ai.variant === 'motorcycle' || ai.variant === 'bicycle'
                ? 1.35
                : 1.42;

    const frontCol =
      ai.variant === 'bus'
        ? '#0284c7'
        : ai.variant === 'truck'
          ? '#e2e8f0'
          : ai.variant === 'motorcycle'
            ? '#dc2626'
            : ai.variant === 'bicycle'
              ? '#10b981'
              : ai.variant === 'van'
                ? '#f1f5f9'
                : '#64748b';
    const sideCol =
      ai.variant === 'bus'
        ? '#0369a1'
        : ai.variant === 'truck'
          ? '#cbd5e1'
          : ai.variant === 'motorcycle'
            ? '#991b1b'
            : ai.variant === 'bicycle'
              ? '#047857'
              : '#475569';
    const topCol =
      ai.variant === 'bus'
        ? '#e0f2fe'
        : ai.variant === 'truck'
          ? '#f8fafc'
          : '#94a3b8';

    this.drawWorldBox(
      ctx,
      camera,
      ai.x,
      0.22,
      ai.z,
      ai.width,
      h - 0.22,
      ai.length,
      ai.headingY,
      frontCol,
      sideCol,
      topCol
    );

    // Brake light strip on rear face
    if (ai.braking) {
      const sin = Math.sin(ai.headingY);
      const cos = Math.cos(ai.headingY);
      const rearX = ai.x + sin * (ai.length * 0.52);
      const rearZ = ai.z + cos * (ai.length * 0.52);
      const p: ProjectedPoint = { x: 0, y: 0, depth: 0, visible: false };
      if (this.project(rearX, 0.85, rearZ, camera, p)) {
        const sc = Math.max(2, Math.min(10, 48 / p.depth));
        ctx.fillStyle = '#ef4444';
        ctx.fillRect(p.x - sc * 1.4, p.y - sc * 0.4, sc * 2.8, sc * 0.8);
      }
    }
  }

  private drawPlayerCar(
    ctx: CanvasRenderingContext2D,
    camera: THREE.PerspectiveCamera,
    player: FallbackRenderState['player']
  ): void {
    // Lower body
    this.drawWorldBox(
      ctx,
      camera,
      player.x,
      0.22,
      player.z,
      1.86,
      0.72,
      4.45,
      player.yaw,
      '#1e40af',
      '#1d4ed8',
      '#2563eb'
    );
    // Upper cabin
    this.drawWorldBox(
      ctx,
      camera,
      player.x,
      0.92,
      player.z + Math.cos(player.yaw) * 0.15,
      1.56,
      0.56,
      2.35,
      player.yaw,
      '#0f172a',
      '#1e293b',
      '#3b82f6'
    );
    // Driving School Roof Sign
    this.drawWorldBox(
      ctx,
      camera,
      player.x,
      1.48,
      player.z,
      0.66,
      0.2,
      0.24,
      player.yaw,
      '#f8fafc',
      '#e2e8f0',
      '#38bdf8'
    );

    // Rear tail / brake / blinker lights
    const sin = Math.sin(player.yaw);
    const cos = Math.cos(player.yaw);
    const rearX = player.x + sin * 2.25;
    const rearZ = player.z + cos * 2.25;
    const pL: ProjectedPoint = { x: 0, y: 0, depth: 0, visible: false };
    const pR: ProjectedPoint = { x: 0, y: 0, depth: 0, visible: false };
    this.project(rearX - cos * 0.68, 0.72, rearZ + sin * 0.68, camera, pL);
    this.project(rearX + cos * 0.68, 0.72, rearZ - sin * 0.68, camera, pR);

    if (pL.visible) {
      const sz = Math.max(4, Math.min(13, 62 / pL.depth));
      ctx.fillStyle = player.braking ? '#ff2a2a' : '#991b1b';
      ctx.fillRect(pL.x - sz, pL.y - sz * 0.45, sz * 1.4, sz * 0.8);
      if ((player.blinkerLeft || player.hazardLights) && player.blinkerPulseOn) {
        ctx.fillStyle = '#fbbf24';
        ctx.fillRect(pL.x - sz * 1.35, pL.y - sz * 0.45, sz * 0.6, sz * 0.8);
      }
    }
    if (pR.visible) {
      const sz = Math.max(4, Math.min(13, 62 / pR.depth));
      ctx.fillStyle = player.braking ? '#ff2a2a' : '#991b1b';
      ctx.fillRect(pR.x - sz * 0.4, pR.y - sz * 0.45, sz * 1.4, sz * 0.8);
      if ((player.blinkerRight || player.hazardLights) && player.blinkerPulseOn) {
        ctx.fillStyle = '#fbbf24';
        ctx.fillRect(pR.x + sz * 0.75, pR.y - sz * 0.45, sz * 0.6, sz * 0.8);
      }
    }
  }

  private drawSignBillboard(
    ctx: CanvasRenderingContext2D,
    px: number,
    py: number,
    groundY: number,
    depth: number,
    signType: SignType,
    country: CountryCodeConfig
  ): void {
    const r = Math.max(5, Math.min(26, 175 / depth));
    ctx.strokeStyle = '#94a3b8';
    ctx.lineWidth = Math.max(1.5, r * 0.16);
    ctx.beginPath();
    ctx.moveTo(px, groundY);
    ctx.lineTo(px, py);
    ctx.stroke();

    if (signType === 'STOP') {
      ctx.fillStyle = '#dc2626';
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = Math.max(1.2, r * 0.14);
      ctx.beginPath();
      for (let i = 0; i < 8; i++) {
        const a = (i * Math.PI) / 4 + Math.PI / 8;
        const sx = px + Math.cos(a) * r;
        const sy = py + Math.sin(a) * r;
        if (i === 0) ctx.moveTo(sx, sy);
        else ctx.lineTo(sx, sy);
      }
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      if (r >= 9) {
        ctx.fillStyle = '#ffffff';
        ctx.font = `bold ${Math.round(r * 0.56)}px sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(country.stopText, px, py);
      }
    } else if (
      signType === 'YIELD' ||
      signType === 'ROUNDABOUT_AHEAD' ||
      signType === 'SCHOOL_ZONE' ||
      signType === 'ROADWORKS' ||
      signType === 'CROSSROAD' ||
      signType === 'T_JUNCTION_RIGHT' ||
      signType === 'T_JUNCTION_LEFT' ||
      signType === 'CURVE_RIGHT' ||
      signType === 'CURVE_LEFT' ||
      signType === 'CURVE_S'
    ) {
      const inverted = signType === 'YIELD';
      ctx.fillStyle = signType === 'ROADWORKS' ? '#facc15' : '#ffffff';
      ctx.strokeStyle = '#dc2626';
      ctx.lineWidth = Math.max(1.5, r * 0.22);
      ctx.beginPath();
      if (inverted) {
        ctx.moveTo(px - r, py - r * 0.75);
        ctx.lineTo(px + r, py - r * 0.75);
        ctx.lineTo(px, py + r);
      } else {
        ctx.moveTo(px, py - r);
        ctx.lineTo(px + r, py + r * 0.8);
        ctx.lineTo(px - r, py + r * 0.8);
      }
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    } else if (
      signType === 'PEDESTRIAN_CROSSING' ||
      signType === 'PARKING_END' ||
      signType === 'ROUNDABOUT' ||
      signType === 'MANDATORY_LIGHTS'
    ) {
      ctx.fillStyle = '#1d4ed8';
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = Math.max(1.2, r * 0.14);
      if (signType === 'ROUNDABOUT' || signType === 'MANDATORY_LIGHTS') {
        ctx.beginPath();
        ctx.arc(px, py, r, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      } else {
        ctx.fillRect(px - r, py - r, r * 2, r * 2);
        ctx.strokeRect(px - r, py - r, r * 2, r * 2);
      }
      if (r >= 9 && signType === 'PARKING_END') {
        ctx.fillStyle = '#ffffff';
        ctx.font = `bold ${Math.round(r * 1.1)}px sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('P', px, py);
      }
    } else {
      // Speed limit or prohibition circle
      ctx.fillStyle = '#ffffff';
      ctx.strokeStyle = '#dc2626';
      ctx.lineWidth = Math.max(1.5, r * 0.24);
      ctx.beginPath();
      ctx.arc(px, py, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      const speedMatch = signType.match(/SPEED_(\d+)/);
      if (speedMatch && r >= 8) {
        ctx.fillStyle = '#0f172a';
        ctx.font = `bold ${Math.round(r * 0.85)}px sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(speedMatch[1], px, py);
      }
    }
  }

  private drawWorldCircle(
    ctx: CanvasRenderingContext2D,
    camera: THREE.PerspectiveCamera,
    cx: number,
    y: number,
    cz: number,
    radius: number,
    segments: number,
    fillStyle: string
  ): void {
    const pts: Array<[number, number, number]> = [];
    for (let i = 0; i < segments; i++) {
      const a = (i / segments) * Math.PI * 2;
      pts.push([cx + Math.cos(a) * radius, y, cz + Math.sin(a) * radius]);
    }
    this.drawWorldQuad(ctx, camera, pts, fillStyle);
  }

  private drawParkingTrajectory(
    ctx: CanvasRenderingContext2D,
    camera: THREE.PerspectiveCamera,
    bayX: number,
    bayZ: number,
    bayLen: number,
    assist: ParkingAssistSnapshot
  ): void {
    const startX = 2.35;
    const startZ = bayZ + bayLen * 0.5 + 18;
    const endX = bayX;
    const endZ = bayZ;

    ctx.strokeStyle =
      assist.phase === 'aligned_stop' || assist.phase === 'parked' ? '#10b981' : '#38bdf8';
    ctx.lineWidth = 3;
    ctx.setLineDash([8, 6]);
    ctx.beginPath();
    let started = false;
    const p: ProjectedPoint = { x: 0, y: 0, depth: 0, visible: false };
    for (let i = 0; i <= 18; i++) {
      const t = i / 18;
      const inv = 1 - t;
      const wx =
        inv * inv * inv * startX +
        3 * inv * inv * t * startX +
        3 * inv * t * t * endX +
        t * t * t * endX;
      const wz =
        inv * inv * inv * startZ +
        3 * inv * inv * t * (startZ - 7) +
        3 * inv * t * t * (endZ + 6) +
        t * t * t * endZ;
      if (this.project(wx, 0.06, wz, camera, p)) {
        if (!started) {
          ctx.moveTo(p.x, p.y);
          started = true;
        } else {
          ctx.lineTo(p.x, p.y);
        }
      }
    }
    ctx.stroke();
    ctx.setLineDash([]);
  }

  private drawCockpitOverlay(ctx: CanvasRenderingContext2D, steerInput: number): void {
    const { width, height } = this;
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(0, height - 74, width, 74);

    // Steering wheel rim on bottom-left center
    const cx = width * 0.36;
    const cy = height - 22;
    const r = 74;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(-steerInput * 1.4);
    ctx.strokeStyle = '#1e293b';
    ctx.lineWidth = 14;
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(0, -r + 6);
    ctx.lineTo(0, -r - 6);
    ctx.stroke();
    ctx.restore();
  }

  private computeHorizonY(camera: THREE.PerspectiveCamera): number {
    const dir = new THREE.Vector3(0, 0, -1).applyQuaternion(camera.quaternion);
    const farPt = camera.position.clone().addScaledVector(dir, 300);
    farPt.y = 0;
    farPt.project(camera);
    const y = (-farPt.y * 0.5 + 0.5) * this.height;
    return THREE.MathUtils.clamp(y, this.height * 0.25, this.height * 0.65);
  }
}
