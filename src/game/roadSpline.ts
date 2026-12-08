import * as THREE from 'three';
import type { RoadCurveSegment } from './types';

export interface RoadSample {
  z: number;
  centerX: number;
  dxdz: number;
  d2xdz2: number;
  dsFactor: number;
  /** Exact vehicle yaw matching TrafficWorldEngine (0 = -Z North, negative = turning Right +X, positive = turning Left -X). */
  tangentYaw: number;
  /** Unit right-hand perpendicular normal (nx, 0, nz) pointing to the driver's right when heading North (-Z). */
  nx: number;
  nz: number;
  /**
   * Signed geometric curvature as the vehicle travels North (-Z):
   *   curvature < 0 => curving RIGHT (+X), outside of curve is LEFT (-1)
   *   curvature > 0 => curving LEFT (-X), outside of curve is RIGHT (+1)
   */
  curvature: number;
  activeCurve: RoadCurveSegment | null;
}

const S_CURVE_NORM = 16 / (3 * Math.sqrt(3)); // normalizes sin^3(pi*u)*cos(pi*u) to peak amplitude 1.0

/**
 * Evaluates a C²-continuous road centerline X(z) and its exact first and second derivatives
 * for any array of RoadCurveSegments. Straight tangents between curves have dxdz = 0 and d2xdz2 = 0,
 * so roundabouts, intersections, crosswalks, and parking bays align with 100% geometric precision.
 */
export function sampleRoadCenterline(
  curves: RoadCurveSegment[] | undefined,
  z: number
): RoadSample {
  let centerX = 0;
  let dxdz = 0;
  let d2xdz2 = 0;
  let activeCurve: RoadCurveSegment | null = null;

  if (curves && curves.length > 0) {
    for (let i = 0; i < curves.length; i++) {
      const c = curves[i];
      const len = c.startZ - c.endZ;
      if (len <= 1) continue;

      const u = (c.startZ - z) / len; // 0 at startZ, 1 at endZ (du/dz = -1/len)

      if (c.kind === 'sweep_right' || c.kind === 'sweep_left') {
        const sign = c.kind === 'sweep_right' ? 1 : -1;
        const amp = sign * c.amplitudeX;
        if (u >= 1) {
          centerX += amp;
        } else if (u > 0) {
          activeCurve = c;
          const u2 = u * u;
          const u3 = u2 * u;
          const om = 1 - u;
          // Quintic clothoid smootherstep: C² zero-slope, zero-curvature entry and exit
          const h = u3 * (10 + u * (-15 + 6 * u));
          const hp = 30 * u2 * om * om;
          const hpp = 60 * u * om * (1 - 2 * u);
          centerX += amp * h;
          dxdz += (amp * hp) * (-1 / len);
          d2xdz2 += (amp * hpp) / (len * len);
        }
      } else if (c.kind === 'arc_right' || c.kind === 'arc_left') {
        if (u > 0 && u < 1) {
          activeCurve = c;
          const sign = c.kind === 'arc_right' ? 1 : -1;
          const amp = sign * c.amplitudeX;
          const th = Math.PI * u;
          const s = Math.sin(th);
          const co = Math.cos(th);
          const s2 = s * s;
          // C³ bell curve sin^4(pi*u): bows cleanly by ±amplitudeX and returns smoothly
          const h = s2 * s2;
          const hp = 4 * Math.PI * s2 * s * co;
          const hpp = 4 * Math.PI * Math.PI * s2 * (3 * co * co - s2);
          centerX += amp * h;
          dxdz += (amp * hp) * (-1 / len);
          d2xdz2 += (amp * hpp) / (len * len);
        }
      } else if (c.kind === 's_right_left' || c.kind === 's_left_right') {
        if (u > 0 && u < 1) {
          activeCurve = c;
          const sign = c.kind === 's_right_left' ? 1 : -1;
          const amp = sign * c.amplitudeX * S_CURVE_NORM;
          const th = Math.PI * u;
          const s = Math.sin(th);
          const co = Math.cos(th);
          const s2 = s * s;
          const c2 = co * co;
          // C² double-bend S-curve (Curva e Contracurva)
          const h = s2 * s * co;
          const hp = Math.PI * s2 * (3 * c2 - s2);
          const hpp = 2 * Math.PI * Math.PI * s * co * (3 * c2 - 5 * s2);
          centerX += amp * h;
          dxdz += (amp * hp) * (-1 / len);
          d2xdz2 += (amp * hpp) / (len * len);
        }
      }
    }
  }

  const dsFactor = Math.hypot(dxdz, 1);
  const tangentYaw = Math.atan2(dxdz, 1);
  const nx = 1 / dsFactor;
  const nz = -dxdz / dsFactor;
  // Curvature along forward travel (-Z): negative = curving RIGHT, positive = curving LEFT
  const curvature = -d2xdz2 / (dsFactor * dsFactor * dsFactor);

  return {
    z,
    centerX,
    dxdz,
    d2xdz2,
    dsFactor,
    tangentYaw,
    nx,
    nz,
    curvature,
    activeCurve,
  };
}

/**
 * Projects a road-local lateral offset onto the exact world (x, z) cross-section perpendicular to the curve tangent.
 */
export function roadLocalToWorld(
  sample: RoadSample,
  lateralOffset: number
): { x: number; z: number } {
  return {
    x: sample.centerX + sample.nx * lateralOffset,
    z: sample.z + sample.nz * lateralOffset,
  };
}

/**
 * Converts a world position (x, z) into signed perpendicular distance from the curved main centerline.
 */
export function worldToRoadLocal(
  curves: RoadCurveSegment[] | undefined,
  x: number,
  z: number
): { sample: RoadSample; localX: number; dxFromCenter: number } {
  const sample = sampleRoadCenterline(curves, z);
  const dxFromCenter = x - sample.centerX;
  const localX = dxFromCenter / sample.dsFactor;
  return { sample, localX, dxFromCenter };
}

/**
 * Generates an indexed curved flat ribbon BufferGeometry with true perpendicular width
 * and distortion-free arc-length UV coordinates (ideal for curved asphalt roadways, lane lines, and ring avenues).
 */
export function buildCurvedFlatRibbonGeometry(
  curves: RoadCurveSegment[] | undefined,
  startZ: number,
  endZ: number,
  offsetLeft: number,
  offsetRight: number,
  y: number,
  stepM = 2.5,
  uvRepeatX = 1,
  uvTileLenM = 12
): THREE.BufferGeometry {
  const span = Math.max(0.5, startZ - endZ);
  const segCount = Math.max(1, Math.ceil(span / stepM));
  const rowCount = segCount + 1;

  const positions = new Float32Array(rowCount * 2 * 3);
  const normals = new Float32Array(rowCount * 2 * 3);
  const uvs = new Float32Array(rowCount * 2 * 2);
  const indices = new Uint32Array(segCount * 6);

  let arcLen = 0;
  let prevCx = 0;
  let prevZ = startZ;

  for (let i = 0; i < rowCount; i++) {
    const t = i / segCount;
    const z = startZ - t * span;
    const s = sampleRoadCenterline(curves, z);
    if (i > 0) {
      arcLen += Math.hypot(s.centerX - prevCx, z - prevZ);
    }
    prevCx = s.centerX;
    prevZ = z;

    const lx = s.centerX + s.nx * offsetLeft;
    const lz = z + s.nz * offsetLeft;
    const rx = s.centerX + s.nx * offsetRight;
    const rz = z + s.nz * offsetRight;

    const vIdx = i * 2;
    positions[vIdx * 3] = lx;
    positions[vIdx * 3 + 1] = y;
    positions[vIdx * 3 + 2] = lz;

    positions[(vIdx + 1) * 3] = rx;
    positions[(vIdx + 1) * 3 + 1] = y;
    positions[(vIdx + 1) * 3 + 2] = rz;

    normals[vIdx * 3] = 0;
    normals[vIdx * 3 + 1] = 1;
    normals[vIdx * 3 + 2] = 0;

    normals[(vIdx + 1) * 3] = 0;
    normals[(vIdx + 1) * 3 + 1] = 1;
    normals[(vIdx + 1) * 3 + 2] = 0;

    const vCoord = arcLen / uvTileLenM;
    uvs[vIdx * 2] = 0;
    uvs[vIdx * 2 + 1] = vCoord;
    uvs[(vIdx + 1) * 2] = uvRepeatX;
    uvs[(vIdx + 1) * 2 + 1] = vCoord;

    if (i < segCount) {
      const a = vIdx;
      const b = vIdx + 1;
      const c = vIdx + 2;
      const d = vIdx + 3;
      const tri = i * 6;
      // Front-facing upward (+Y)
      indices[tri] = a;
      indices[tri + 1] = b;
      indices[tri + 2] = d;
      indices[tri + 3] = a;
      indices[tri + 4] = d;
      indices[tri + 5] = c;
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geo.setIndex(new THREE.BufferAttribute(indices, 1));
  geo.computeBoundingSphere();
  return geo;
}

/**
 * Generates a true 3D extruded curved prism (top face + left/right vertical side walls + front/back end caps)
 * for curved granite curbs, raised sidewalks, and W-beam metallic guardrail rails!
 */
export function buildCurvedExtrudedBoxRibbonGeometry(
  curves: RoadCurveSegment[] | undefined,
  startZ: number,
  endZ: number,
  offsetLeft: number,
  offsetRight: number,
  baseY: number,
  height: number,
  stepM = 2.5,
  uvTileLenM = 6
): THREE.BufferGeometry {
  const span = Math.max(0.5, startZ - endZ);
  const segCount = Math.max(1, Math.ceil(span / stepM));
  const topY = baseY + height;

  const posArr: number[] = [];
  const uvArr: number[] = [];
  const idxArr: number[] = [];

  const pushQuad = (
    p0: [number, number, number],
    p1: [number, number, number],
    p2: [number, number, number],
    p3: [number, number, number],
    u0: number,
    v0: number,
    u1: number,
    v1: number
  ) => {
    const base = posArr.length / 3;
    posArr.push(...p0, ...p1, ...p2, ...p3);
    uvArr.push(u0, v0, u1, v0, u1, v1, u0, v1);
    idxArr.push(base, base + 1, base + 2, base, base + 2, base + 3);
  };

  let arcLen = 0;
  let prevSample = sampleRoadCenterline(curves, startZ);

  const sampleCorners = (s: RoadSample) => {
    const lx = s.centerX + s.nx * offsetLeft;
    const lz = s.z + s.nz * offsetLeft;
    const rx = s.centerX + s.nx * offsetRight;
    const rz = s.z + s.nz * offsetRight;
    return {
      lb: [lx, baseY, lz] as [number, number, number],
      lt: [lx, topY, lz] as [number, number, number],
      rb: [rx, baseY, rz] as [number, number, number],
      rt: [rx, topY, rz] as [number, number, number],
    };
  };

  let prevC = sampleCorners(prevSample);
  // Start cap (facing +Z south)
  pushQuad(prevC.lb, prevC.rb, prevC.rt, prevC.lt, 0, 0, 1, 1);

  for (let i = 1; i <= segCount; i++) {
    const t = i / segCount;
    const z = startZ - t * span;
    const curSample = sampleRoadCenterline(curves, z);
    const segArc = Math.hypot(curSample.centerX - prevSample.centerX, z - prevSample.z);
    const v0 = arcLen / uvTileLenM;
    arcLen += segArc;
    const v1 = arcLen / uvTileLenM;

    const curC = sampleCorners(curSample);

    // Top face (+Y)
    pushQuad(prevC.lt, prevC.rt, curC.rt, curC.lt, 0, v0, 1, v1);
    // Left vertical face (-N)
    pushQuad(curC.lb, prevC.lb, prevC.lt, curC.lt, 0, v1, 1, v0);
    // Right vertical face (+N)
    pushQuad(prevC.rb, curC.rb, curC.rt, prevC.rt, 0, v0, 1, v1);

    prevSample = curSample;
    prevC = curC;
  }

  // End cap (facing -Z north)
  pushQuad(prevC.rb, prevC.lb, prevC.lt, prevC.rt, 0, 0, 1, 1);

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(posArr, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvArr, 2));
  geo.setIndex(idxArr);
  geo.computeVertexNormals();
  geo.computeBoundingSphere();
  return geo;
}

/**
 * Generates a procedural high-contrast reflective Curve Chevron Delineator texture (Placas de Balizamento de Curva).
 */
export function createChevronBoardTexture(
  direction: 'right' | 'left',
  maxAnisotropy: number
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 192;
  const ctx = canvas.getContext('2d')!;

  // High-visibility safety amber-yellow retroreflective backing with crisp black chevron
  ctx.fillStyle = '#facc15';
  ctx.fillRect(0, 0, 256, 192);

  // Subtle metallic micro-border
  ctx.strokeStyle = '#0f172a';
  ctx.lineWidth = 10;
  ctx.strokeRect(5, 5, 246, 182);

  // Bold directional chevron arrow
  ctx.fillStyle = '#0f172a';
  ctx.beginPath();
  if (direction === 'right') {
    ctx.moveTo(68, 22);
    ctx.lineTo(148, 22);
    ctx.lineTo(212, 96);
    ctx.lineTo(148, 170);
    ctx.lineTo(68, 170);
    ctx.lineTo(132, 96);
  } else {
    ctx.moveTo(188, 22);
    ctx.lineTo(108, 22);
    ctx.lineTo(44, 96);
    ctx.lineTo(108, 170);
    ctx.lineTo(188, 170);
    ctx.lineTo(124, 96);
  }
  ctx.closePath();
  ctx.fill();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Composite 4-part roadside Chevron Delineator Signpost placed along outer apexes of curves.
 */
export function buildCurveChevronPost(
  chevronMat: THREE.MeshStandardMaterial,
  postMat: THREE.MeshStandardMaterial,
  backMat: THREE.MeshStandardMaterial
): THREE.Group {
  const group = new THREE.Group();

  // Concrete anchor collar
  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.14, 0.16, 10), backMat);
  base.position.y = 0.08;
  group.add(base);

  // Galvanized steel pole
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.042, 1.55, 10), postMat);
  pole.position.y = 0.85;
  pole.castShadow = true;
  group.add(pole);

  // Aluminum back plate
  const back = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.62, 0.032), backMat);
  back.position.set(0, 1.38, -0.018);
  back.castShadow = true;
  group.add(back);

  // Front reflective chevron board facing oncoming (+Z) traffic
  const face = new THREE.Mesh(new THREE.PlaneGeometry(0.82, 0.60), chevronMat);
  face.position.set(0, 1.38, 0.002);
  group.add(face);

  return group;
}

/**
 * Builds realistic composite metallic W-beam highway guardrails with galvanized I-beam posts
 * and high-visibility red/white reflective cat's-eye tabs along the outer edge of curves!
 */
export function buildCurvedGuardrailSegment(
  curves: RoadCurveSegment[] | undefined,
  startZ: number,
  endZ: number,
  side: -1 | 1,
  roadHalfW: number,
  railMat: THREE.MeshStandardMaterial,
  postMat: THREE.MeshStandardMaterial,
  reflectorMat: THREE.MeshStandardMaterial
): THREE.Group {
  const group = new THREE.Group();
  const railCenterOffset = side * (roadHalfW + 0.58);
  const halfThick = 0.065;

  // Dual-rib W-beam steel rail (lower & upper horizontal corrugated beams)
  const lowerBeamGeo = buildCurvedExtrudedBoxRibbonGeometry(
    curves,
    startZ,
    endZ,
    railCenterOffset - halfThick,
    railCenterOffset + halfThick,
    0.46,
    0.16,
    2.2,
    4
  );
  const upperBeamGeo = buildCurvedExtrudedBoxRibbonGeometry(
    curves,
    startZ,
    endZ,
    railCenterOffset - halfThick,
    railCenterOffset + halfThick,
    0.66,
    0.16,
    2.2,
    4
  );

  const lowerMesh = new THREE.Mesh(lowerBeamGeo, railMat);
  const upperMesh = new THREE.Mesh(upperBeamGeo, railMat);
  lowerMesh.castShadow = true;
  upperMesh.castShadow = true;
  lowerMesh.receiveShadow = true;
  upperMesh.receiveShadow = true;
  group.add(lowerMesh, upperMesh);

  // Galvanized steel support posts + reflective delineator tabs spaced every 4.8m
  const postGeo = new THREE.BoxGeometry(0.11, 0.90, 0.11);
  const capGeo = new THREE.BoxGeometry(0.13, 0.05, 0.14);
  const reflGeo = new THREE.BoxGeometry(0.05, 0.14, 0.08);

  const span = Math.max(1, startZ - endZ);
  const postCount = Math.max(2, Math.floor(span / 4.8) + 1);
  const postInst = new THREE.InstancedMesh(postGeo, postMat, postCount);
  const capInst = new THREE.InstancedMesh(capGeo, postMat, postCount);
  const reflInst = new THREE.InstancedMesh(reflGeo, reflectorMat, postCount);
  postInst.castShadow = true;

  const dummy = new THREE.Object3D();
  for (let i = 0; i < postCount; i++) {
    const z = startZ - (i / Math.max(1, postCount - 1)) * span;
    const s = sampleRoadCenterline(curves, z);
    const p = roadLocalToWorld(s, railCenterOffset + side * 0.09);

    dummy.position.set(p.x, 0.45, p.z);
    dummy.rotation.set(0, s.tangentYaw, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    postInst.setMatrixAt(i, dummy.matrix);

    dummy.position.set(p.x, 0.90, p.z);
    dummy.updateMatrix();
    capInst.setMatrixAt(i, dummy.matrix);

    const rp = roadLocalToWorld(s, railCenterOffset - side * 0.08);
    dummy.position.set(rp.x, 0.74, rp.z);
    dummy.updateMatrix();
    reflInst.setMatrixAt(i, dummy.matrix);
  }
  postInst.instanceMatrix.needsUpdate = true;
  capInst.instanceMatrix.needsUpdate = true;
  reflInst.instanceMatrix.needsUpdate = true;
  postInst.computeBoundingSphere();
  capInst.computeBoundingSphere();
  reflInst.computeBoundingSphere();

  group.add(postInst, capInst, reflInst);
  return group;
}
