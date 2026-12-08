import * as THREE from 'three';
import type { SignType, TrafficLightState } from './types';
import type { ProceduralTexturePack } from './textures';

export interface PlayerCarRig {
  root: THREE.Group;
  bodyGroup: THREE.Group;
  frontWheelPivots: [THREE.Group, THREE.Group];
  wheelSuspensionGroups: [THREE.Group, THREE.Group, THREE.Group, THREE.Group];
  wheelSpinMeshes: THREE.Group[];
  steeringWheelMesh: THREE.Group;
  wiperPivots: [THREE.Group, THREE.Group];
  windshieldRainOverlay: THREE.Mesh;
  instructorPassenger: THREE.Group;
  seatedDriver: THREE.Group;
  driverDoorPivot: THREE.Group;
  brakeLightMat: THREE.MeshStandardMaterial;
  leftBlinkerMat: THREE.MeshStandardMaterial;
  rightBlinkerMat: THREE.MeshStandardMaterial;
  reverseLightMat: THREE.MeshStandardMaterial;
  headlightMat: THREE.MeshStandardMaterial;
  rearviewMirrorMat: THREE.MeshBasicMaterial;
  leftWingMirrorMat: THREE.MeshBasicMaterial;
  rightWingMirrorMat: THREE.MeshBasicMaterial;
  infotainmentScreenMat: THREE.MeshBasicMaterial;
  leftStalkPivot: THREE.Group;
  interiorAmbientMat: THREE.MeshStandardMaterial;
  headlightBeamGroup: THREE.Group;
  headlightRoadMat: THREE.MeshBasicMaterial;
  headlightSpotLight: THREE.SpotLight;
  headlightSpotTarget: THREE.Object3D;
  windshieldCrackMat: THREE.MeshBasicMaterial;
  frontFasciaGroup: THREE.Group;
  crumpledHoodMesh: THREE.Mesh;
  hullMesh: THREE.Mesh;
  paintHex: number;
}

let cachedHeadlightRoadTex: THREE.CanvasTexture | null = null;

/**
 * Procedural smooth twin-headlamp road light pool (512x512).
 * Canvas bottom (y=512) aligns with the front bumper; top (y=0) extends ahead along the road.
 * Pure Gaussian-style soft radial falloff — zero hard edges, zero circular artifacts, zero hood bleed.
 */
function getHeadlightRoadTexture(): THREE.CanvasTexture {
  if (cachedHeadlightRoadTex) return cachedHeadlightRoadTex;
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, size, size);

  // Draw two realistic overlapping elongated headlight beams (left & right headlamps)
  const drawLampBeam = (cx: number, cy: number, rx: number, ry: number, tiltRad: number, peakAlpha: number) => {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(tiltRad);
    ctx.scale(1, ry / rx);
    const g = ctx.createRadialGradient(0, 0, rx * 0.04, 0, 0, rx);
    g.addColorStop(0.0, `rgba(255, 250, 232, ${peakAlpha})`);
    g.addColorStop(0.28, `rgba(255, 246, 220, ${peakAlpha * 0.68})`);
    g.addColorStop(0.62, `rgba(248, 245, 234, ${peakAlpha * 0.24})`);
    g.addColorStop(1.0, 'rgba(240, 244, 255, 0.0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(0, 0, rx, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  };

  // Left & Right main forward beams fanning subtly outward along the asphalt
  drawLampBeam(212, 300, 128, 225, -0.09, 0.56);
  drawLampBeam(300, 300, 128, 225, 0.09, 0.56);

  // Subtle close-range bright hotspot right ahead of each projector lens
  drawLampBeam(224, 428, 54, 88, -0.04, 0.42);
  drawLampBeam(288, 428, 54, 88, 0.04, 0.42);

  // Smooth fade-out right at bumper edge (y=485..512) and far tip (y=0..40) so zero straight seams ever appear
  ctx.globalCompositeOperation = 'destination-out';
  const bottomFade = ctx.createLinearGradient(0, 465, 0, 512);
  bottomFade.addColorStop(0.0, 'rgba(0,0,0,0)');
  bottomFade.addColorStop(1.0, 'rgba(0,0,0,1)');
  ctx.fillStyle = bottomFade;
  ctx.fillRect(0, 465, size, 47);

  const topFade = ctx.createLinearGradient(0, 0, 0, 56);
  topFade.addColorStop(0.0, 'rgba(0,0,0,1)');
  topFade.addColorStop(1.0, 'rgba(0,0,0,0)');
  ctx.fillStyle = topFade;
  ctx.fillRect(0, 0, size, 56);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  cachedHeadlightRoadTex = tex;
  return tex;
}

function createMirroredPlaneGeometry(width: number, height: number): THREE.PlaneGeometry {
  const geo = new THREE.PlaneGeometry(width, height);
  const uv = geo.attributes.uv;
  for (let i = 0; i < uv.count; i++) {
    uv.setX(i, 1 - uv.getX(i));
  }
  uv.needsUpdate = true;
  return geo;
}

export type TrafficVehicleVariant =
  | 'sedan'
  | 'suv'
  | 'hatchback'
  | 'van'
  | 'motorcycle'
  | 'bicycle'
  | 'bus'
  | 'truck';

export interface TrafficCarRig {
  root: THREE.Group;
  wheelSpinMeshes: THREE.Group[];
  brakeLightMat: THREE.MeshStandardMaterial;
  leftBlinkerMat: THREE.MeshBasicMaterial;
  rightBlinkerMat: THREE.MeshBasicMaterial;
  setBlinkers: (leftOn: boolean, rightOn: boolean) => void;
  headlightMat: THREE.MeshStandardMaterial;
  length: number;
  width: number;
  bodyMesh?: THREE.Mesh;
  paintHex?: number;
  frontBumper?: THREE.Mesh;
  rearBumper?: THREE.Mesh;
}

let cachedTrafficGlowTex: THREE.CanvasTexture | null = null;
function getTrafficSignalGlowTexture(): THREE.CanvasTexture {
  if (cachedTrafficGlowTex) return cachedTrafficGlowTex;
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(size / 2, size / 2, 4, size / 2, size / 2, size / 2);
  grad.addColorStop(0.0, 'rgba(255,255,255,0.98)');
  grad.addColorStop(0.28, 'rgba(255,255,255,0.78)');
  grad.addColorStop(0.58, 'rgba(255,255,255,0.26)');
  grad.addColorStop(1.0, 'rgba(255,255,255,0.0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  cachedTrafficGlowTex = tex;
  return tex;
}

/**
 * Shared high-visibility LED blinker system for AI traffic vehicles.
 * Uses un-tonemapped vivid amber lenses (so ACESFilmic never washes them pale in daylight)
 * paired with additive radial amber glow halos on front, rear, and side repeaters.
 */
function createVehicleBlinkerSystem() {
  const OFF_HEX = 0x3a1d04;
  const ON_HEX = 0xffb300;

  const leftBlinkerMat = new THREE.MeshBasicMaterial({
    color: OFF_HEX,
    toneMapped: false,
  });
  const rightBlinkerMat = new THREE.MeshBasicMaterial({
    color: OFF_HEX,
    toneMapped: false,
  });

  const leftGlowMat = new THREE.SpriteMaterial({
    map: getTrafficSignalGlowTexture(),
    color: 0xffa000,
    transparent: true,
    opacity: 0.36,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    toneMapped: false,
  });
  const rightGlowMat = new THREE.SpriteMaterial({
    map: getTrafficSignalGlowTexture(),
    color: 0xffa000,
    transparent: true,
    opacity: 0.36,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    toneMapped: false,
  });

  const leftHalos: THREE.Sprite[] = [];
  const rightHalos: THREE.Sprite[] = [];

  const attachHalo = (
    parent: THREE.Object3D,
    side: -1 | 1,
    x: number,
    y: number,
    z: number,
    scale: number,
  ) => {
    const sprite = new THREE.Sprite(side < 0 ? leftGlowMat : rightGlowMat);
    sprite.position.set(x, y, z);
    sprite.scale.set(scale, scale, 1);
    sprite.visible = false;
    sprite.renderOrder = 3;
    parent.add(sprite);
    if (side < 0) leftHalos.push(sprite);
    else rightHalos.push(sprite);
  };

  let prevLeft = false;
  let prevRight = false;
  const setBlinkers = (leftOn: boolean, rightOn: boolean) => {
    if (leftOn !== prevLeft) {
      prevLeft = leftOn;
      leftBlinkerMat.color.setHex(leftOn ? ON_HEX : OFF_HEX);
      for (const h of leftHalos) h.visible = leftOn;
    }
    if (rightOn !== prevRight) {
      prevRight = rightOn;
      rightBlinkerMat.color.setHex(rightOn ? ON_HEX : OFF_HEX);
      for (const h of rightHalos) h.visible = rightOn;
    }
  };

  return { leftBlinkerMat, rightBlinkerMat, attachHalo, setBlinkers };
}

export interface TrafficLightRig {
  root: THREE.Group;
  redMat: THREE.MeshBasicMaterial;
  amberMat: THREE.MeshBasicMaterial;
  greenMat: THREE.MeshBasicMaterial;
  pedRedMat: THREE.MeshBasicMaterial;
  pedGreenMat: THREE.MeshBasicMaterial;
  setState: (state: TrafficLightState) => void;
}

export interface PedestrianRig {
  root: THREE.Group;
  leftLeg: THREE.Group;
  rightLeg: THREE.Group;
  leftKnee: THREE.Group;
  rightKnee: THREE.Group;
  leftArm: THREE.Group;
  rightArm: THREE.Group;
  leftElbow: THREE.Group;
  rightElbow: THREE.Group;
  torso: THREE.Group;
  headGroup: THREE.Group;
  ticketPadMesh?: THREE.Group;
  cuffsMesh?: THREE.Group;
  batonMesh?: THREE.Group;
}

export interface PolicePatrolCarRig {
  root: THREE.Group;
  bodyGroup: THREE.Group;
  wheelSpinMeshes: THREE.Group[];
  frontDoorPivot: THREE.Group;
  leftFrontDoorPivot: THREE.Group;
  rearDoorPivot: THREE.Group;
  detainedDriver: THREE.Group;
  redLightMat: THREE.MeshStandardMaterial;
  blueLightMat: THREE.MeshStandardMaterial;
  redGlowMesh: THREE.Mesh;
  blueGlowMesh: THREE.Mesh;
  sirenPointLight: THREE.PointLight;
  headlightMat: THREE.MeshStandardMaterial;
  brakeLightMat: THREE.MeshStandardMaterial;
}

export interface TowTruckRig {
  root: THREE.Group;
  bodyGroup: THREE.Group;
  wheelSpinMeshes: THREE.Group[];
  bedPivot: THREE.Group;
  winchCable: THREE.Mesh;
  amberBeaconMat: THREE.MeshStandardMaterial;
  amberGlowMesh: THREE.Mesh;
  beaconLight: THREE.PointLight;
}

// ============================================================================
// SCULPTED AUTOMOTIVE GEOMETRY & SHARED WHEEL CACHE
// ============================================================================

/**
 * Applies authentic automotive surface sculpting to an extruded side-profile body:
 * - Plan-view aerodynamic nose & tail rounding (eliminates boxy corners)
 * - Tumblehome (greenhouse and upper flanks taper smoothly inward toward the roof)
 * - Subtle rocker tuck-in below the doors
 * - Gentle roof/hood crown so studio clearcoat reflections roll naturally across sheet metal
 */
function sculptBodyGeometry(
  geo: THREE.BufferGeometry,
  halfLen: number,
  options: {
    noseTaper?: number;
    tailTaper?: number;
    beltY?: number;
    tumblehome?: number;
    crownAmount?: number;
    lowerPinch?: number;
  } = {}
): THREE.BufferGeometry {
  const pos = geo.attributes.position;
  const {
    noseTaper = 0.095,
    tailTaper = 0.075,
    beltY = 0.86,
    tumblehome = 0.21,
    crownAmount = 0.036,
    lowerPinch = 0.045,
  } = options;

  let maxAbsX = 0.001;
  for (let i = 0; i < pos.count; i++) {
    const ax = Math.abs(pos.getX(i));
    if (ax > maxAbsX) maxAbsX = ax;
  }

  for (let i = 0; i < pos.count; i++) {
    let x = pos.getX(i);
    let y = pos.getY(i);
    const z = pos.getZ(i);

    const zNorm = THREE.MathUtils.clamp(z / halfLen, -1, 1);
    const xNorm = Math.abs(x) / maxAbsX;

    let widthScale = 1.0;
    if (zNorm < -0.56) {
      const t = (-zNorm - 0.56) / 0.44;
      widthScale -= noseTaper * t * t;
    } else if (zNorm > 0.60) {
      const t = (zNorm - 0.60) / 0.40;
      widthScale -= tailTaper * t * t;
    }

    if (y > beltY) {
      const t = THREE.MathUtils.clamp((y - beltY) / 0.64, 0, 1);
      widthScale -= tumblehome * Math.pow(t, 1.12);
    } else if (y < 0.42) {
      const t = THREE.MathUtils.clamp((0.42 - y) / 0.22, 0, 1);
      widthScale -= lowerPinch * t;
    }

    x *= widthScale;

    if (y > 0.66) {
      y += crownAmount * (1 - xNorm * xNorm);
    }

    pos.setXYZ(i, x, y, z);
  }

  pos.needsUpdate = true;
  geo.computeVertexNormals();
  return geo;
}

// Cached shared materials & geometries for realistic wheels (zero redundant GPU allocations)
interface SharedWheelMaterials {
  tireMat: THREE.MeshStandardMaterial;
  rimAlloyMat: THREE.MeshStandardMaterial;
  rimDarkMat: THREE.MeshStandardMaterial;
  rotorMat: THREE.MeshStandardMaterial;
  caliperMat: THREE.MeshStandardMaterial;
  caliperRedMat: THREE.MeshStandardMaterial;
}
let wheelMatsCache: SharedWheelMaterials | null = null;
const tireGeoCache = new Map<string, THREE.BufferGeometry>();

function getWheelMaterials(): SharedWheelMaterials {
  if (!wheelMatsCache) {
    wheelMatsCache = {
      tireMat: new THREE.MeshStandardMaterial({
        color: 0x16191e,
        roughness: 0.88,
        metalness: 0.04,
      }),
      rimAlloyMat: new THREE.MeshStandardMaterial({
        color: 0xdbe4ef,
        roughness: 0.22,
        metalness: 0.92,
      }),
      rimDarkMat: new THREE.MeshStandardMaterial({
        color: 0x1f2733,
        roughness: 0.36,
        metalness: 0.78,
      }),
      rotorMat: new THREE.MeshStandardMaterial({
        color: 0x94a3b8,
        roughness: 0.42,
        metalness: 0.84,
      }),
      caliperMat: new THREE.MeshStandardMaterial({
        color: 0x334155,
        roughness: 0.45,
        metalness: 0.55,
      }),
      caliperRedMat: new THREE.MeshStandardMaterial({
        color: 0xdc2626,
        roughness: 0.32,
        metalness: 0.45,
      }),
    };
  }
  return wheelMatsCache;
}

function getCurvedTireGeometry(radius: number, width: number): THREE.BufferGeometry {
  const key = `${radius.toFixed(3)}_${width.toFixed(3)}`;
  const cached = tireGeoCache.get(key);
  if (cached) return cached;

  const hw = width * 0.5;
  const rRim = radius * 0.66;
  const rMid = radius * 0.88;
  const rOut = radius;

  // Lathe profile revolved around Y axis, then rotated so axle runs along X
  const pts: THREE.Vector2[] = [
    new THREE.Vector2(rRim, -hw * 0.86),
    new THREE.Vector2(rRim + 0.015, -hw * 0.96),
    new THREE.Vector2(rMid, -hw * 1.02),
    new THREE.Vector2(rOut - 0.018, -hw * 0.88),
    new THREE.Vector2(rOut, -hw * 0.62),
    new THREE.Vector2(rOut, hw * 0.62),
    new THREE.Vector2(rOut - 0.018, hw * 0.88),
    new THREE.Vector2(rMid, hw * 1.02),
    new THREE.Vector2(rRim + 0.015, hw * 0.96),
    new THREE.Vector2(rRim, hw * 0.86),
  ];

  const geo = new THREE.LatheGeometry(pts, 24);
  geo.rotateZ(Math.PI / 2);
  geo.computeVertexNormals();
  tireGeoCache.set(key, geo);
  return geo;
}

/**
 * Realistic multi-part automotive wheel:
 * - Sculpted LatheGeometry tire with curved shoulders & vulcanized rubber roughness
 * - Deep-dish dark gunmetal inner barrel + polished outer alloy lip
 * - Ventilated steel brake disc rotor + painted brake caliper
 * - 5-twin-spoke machined alloy wheel (or commercial steel rim for vans) + lug bolts + center badge
 */
function createWheelAssembly(
  radius = 0.34,
  width = 0.24,
  style: 'sport' | 'alloy' | 'steel' = 'alloy'
): THREE.Group {
  const { tireMat, rimAlloyMat, rimDarkMat, rotorMat, caliperMat, caliperRedMat } = getWheelMaterials();
  const wheel = new THREE.Group();

  // 1. Curved realistic vulcanized rubber tire
  const tire = new THREE.Mesh(getCurvedTireGeometry(radius, width), tireMat);
  tire.castShadow = true;
  wheel.add(tire);

  // 2. Dark recessed wheel barrel
  const barrelGeo = new THREE.CylinderGeometry(radius * 0.65, radius * 0.65, width * 0.82, 20);
  barrelGeo.rotateZ(Math.PI / 2);
  const barrel = new THREE.Mesh(barrelGeo, rimDarkMat);
  wheel.add(barrel);

  // 3. Outer machined alloy rim lips (both faces so left/right wheels look crisp)
  const lipGeo = new THREE.TorusGeometry(radius * 0.64, 0.018, 8, 22);
  lipGeo.rotateY(Math.PI / 2);
  for (const s of [-1, 1]) {
    const lip = new THREE.Mesh(lipGeo, style === 'steel' ? rimDarkMat : rimAlloyMat);
    lip.position.x = s * (width * 0.42);
    wheel.add(lip);
  }

  // 4. Ventilated metallic brake disc rotor & caliper tucked inside barrel
  const rotorGeo = new THREE.CylinderGeometry(radius * 0.48, radius * 0.48, width * 0.26, 18);
  rotorGeo.rotateZ(Math.PI / 2);
  const rotor = new THREE.Mesh(rotorGeo, rotorMat);
  wheel.add(rotor);

  if (style !== 'steel') {
    const caliper = new THREE.Mesh(
      new THREE.BoxGeometry(width * 0.46, radius * 0.28, radius * 0.16),
      style === 'sport' ? caliperRedMat : caliperMat
    );
    caliper.position.set(0, radius * 0.12, -radius * 0.34);
    wheel.add(caliper);
  }

  // 5. Twin 5-spoke sculpted alloy spokes (10 crisp struts arranged in 5 V-pairs)
  const spokeCount = 5;
  const spokeLen = radius * 0.56;
  const spokeGeo = new THREE.BoxGeometry(width * 0.88, spokeLen, style === 'steel' ? 0.065 : 0.028);
  const spokeMat = style === 'steel' ? rotorMat : rimAlloyMat;

  for (let i = 0; i < spokeCount; i++) {
    const baseAngle = (i * Math.PI * 2) / spokeCount;
    if (style === 'steel') {
      const sp = new THREE.Mesh(spokeGeo, spokeMat);
      sp.rotation.x = baseAngle;
      sp.position.set(0, Math.cos(baseAngle) * (spokeLen * 0.48), Math.sin(baseAngle) * (spokeLen * 0.48));
      wheel.add(sp);
    } else {
      for (const offset of [-0.14, 0.14]) {
        const ang = baseAngle + offset;
        const sp = new THREE.Mesh(spokeGeo, spokeMat);
        sp.rotation.x = ang;
        sp.position.set(0, Math.cos(ang) * (spokeLen * 0.48), Math.sin(ang) * (spokeLen * 0.48));
        wheel.add(sp);
      }
    }
  }

  // 6. Center hub cap + dark brand emblem disc
  const hubGeo = new THREE.CylinderGeometry(radius * 0.19, radius * 0.19, width * 0.94, 14);
  hubGeo.rotateZ(Math.PI / 2);
  const hub = new THREE.Mesh(hubGeo, rimAlloyMat);
  wheel.add(hub);

  const capGeo = new THREE.CylinderGeometry(radius * 0.095, radius * 0.095, width * 0.97, 12);
  capGeo.rotateZ(Math.PI / 2);
  const cap = new THREE.Mesh(capGeo, rimDarkMat);
  wheel.add(cap);

  return wheel;
}

/**
 * Adds curved dark wheel-well tubs and sculpted fender arch lips over all 4 axles.
 */
function addWheelArches(
  parent: THREE.Group,
  halfWidth: number,
  frontZ: number,
  rearZ: number,
  axleY: number,
  archRadius: number,
  lipMat: THREE.Material
): void {
  const wellMat = new THREE.MeshStandardMaterial({
    color: 0x0b0e13,
    roughness: 0.94,
    metalness: 0.02,
    side: THREE.DoubleSide,
  });

  const wellGeo = new THREE.CylinderGeometry(
    archRadius - 0.01,
    archRadius - 0.01,
    0.34,
    18,
    1,
    true,
    0,
    Math.PI
  );
  wellGeo.rotateZ(Math.PI / 2);
  wellGeo.rotateX(Math.PI / 2);

  const lipGeo = new THREE.TorusGeometry(archRadius + 0.006, 0.024, 8, 20, Math.PI);
  lipGeo.rotateY(Math.PI / 2);

  for (const sx of [-1, 1]) {
    for (const az of [frontZ, rearZ]) {
      const well = new THREE.Mesh(wellGeo, wellMat);
      well.position.set(sx * (halfWidth - 0.16), axleY, az);
      parent.add(well);

      const lip = new THREE.Mesh(lipGeo, lipMat);
      lip.position.set(sx * (halfWidth + 0.012), axleY, az);
      parent.add(lip);
    }
  }
}

/**
 * Studio-grade Composite Procedural Touring Sedan (bottom-center pivot at y = 0).
 * Faces -Z (forward driving direction).
 */
export function buildPlayerCar(textures: ProceduralTexturePack): PlayerCarRig {
  const root = new THREE.Group();
  const bodyGroup = new THREE.Group();
  root.add(bodyGroup);

  const FRONT_AXLE_Z = -1.36;
  const REAR_AXLE_Z = 1.38;
  const WHEEL_R = 0.34;
  const ARCH_R = 0.42;

  // Soft grounded radial contact shadow directly beneath the chassis
  const shadowGeo = new THREE.PlaneGeometry(2.65, 5.25);
  shadowGeo.rotateX(-Math.PI / 2);
  const shadowMat = new THREE.MeshBasicMaterial({
    map: textures.contactShadowMap,
    transparent: true,
    opacity: 0.68,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -1,
  });
  const contactShadow = new THREE.Mesh(shadowGeo, shadowMat);
  contactShadow.position.y = 0.022;
  root.add(contactShadow);

  // Calibrated automotive PBR materials
  const paintMat = new THREE.MeshPhysicalMaterial({
    color: 0x163963, // Deep metallic Atlantic blue
    metalness: 0.72,
    roughness: 0.2,
    clearcoat: 1.0,
    clearcoatRoughness: 0.06,
  });

  const pianoBlackMat = new THREE.MeshPhysicalMaterial({
    color: 0x0d1118,
    metalness: 0.25,
    roughness: 0.14,
    clearcoat: 1.0,
    clearcoatRoughness: 0.08,
  });

  const trimMat = new THREE.MeshStandardMaterial({
    color: 0x161a21,
    roughness: 0.82,
    metalness: 0.1,
  });

  const chromeMat = new THREE.MeshStandardMaterial({
    color: 0xe8eef5,
    roughness: 0.12,
    metalness: 0.96,
  });

  const grilleMat = new THREE.MeshStandardMaterial({
    map: textures.grilleMeshMap,
    color: 0xffffff,
    roughness: 0.65,
    metalness: 0.35,
  });

  const glassMat = new THREE.MeshPhysicalMaterial({
    color: 0x9ec5e8,
    metalness: 0.08,
    roughness: 0.05,
    clearcoat: 1.0,
    clearcoatRoughness: 0.03,
    transparent: true,
    opacity: 0.24,
    depthWrite: false,
    side: THREE.DoubleSide,
  });

  // Crystal-clear laminated automotive windshield glass so Cockpit view has 100% realistic road visibility!
  const windshieldMat = new THREE.MeshPhysicalMaterial({
    color: 0xdbeafe,
    metalness: 0.06,
    roughness: 0.04,
    clearcoat: 1.0,
    clearcoatRoughness: 0.02,
    transparent: true,
    opacity: 0.13,
    depthWrite: false,
    side: THREE.DoubleSide,
  });

  const interiorLeatherMat = new THREE.MeshStandardMaterial({
    color: 0x1e242d,
    roughness: 0.78,
    metalness: 0.06,
  });

  // 1. Sculpted Lower Touring Sedan Hull WITH True Wheel-Arch Cutouts (ExtrudeGeometry + Sculpt)
  const hullShape = new THREE.Shape();
  hullShape.moveTo(-2.22, 0.36);
  hullShape.quadraticCurveTo(-2.26, 0.56, -2.14, 0.74); // Aerodynamic sculpted bumper nose
  hullShape.quadraticCurveTo(-1.72, 0.84, -1.16, 0.90); // Sleek hood slope
  hullShape.lineTo(1.36, 0.93); // Rising sporty beltline
  hullShape.quadraticCurveTo(1.94, 0.91, 2.16, 0.84); // Sculpted rear trunk deck
  hullShape.quadraticCurveTo(2.26, 0.66, 2.22, 0.38); // Rear bumper curve
  hullShape.lineTo(REAR_AXLE_Z + ARCH_R, 0.29);
  hullShape.absarc(REAR_AXLE_Z, WHEEL_R + 0.01, ARCH_R, 0, Math.PI, false); // Real rear wheel arch!
  hullShape.lineTo(FRONT_AXLE_Z + ARCH_R, 0.26); // Side rocker skirt
  hullShape.absarc(FRONT_AXLE_Z, WHEEL_R + 0.01, ARCH_R, 0, Math.PI, false); // Real front wheel arch!
  hullShape.lineTo(-2.12, 0.29);
  hullShape.closePath();

  const hullGeo = new THREE.ExtrudeGeometry(hullShape, {
    depth: 1.72,
    steps: 7,
    bevelEnabled: true,
    bevelThickness: 0.09,
    bevelSize: 0.06,
    bevelSegments: 4,
  });
  hullGeo.translate(0, 0, -0.86);
  hullGeo.rotateY(-Math.PI / 2);
  sculptBodyGeometry(hullGeo, 2.26, {
    noseTaper: 0.11,
    tailTaper: 0.085,
    beltY: 0.86,
    tumblehome: 0.08,
    crownAmount: 0.032,
    lowerPinch: 0.05,
  });
  const hullMesh = new THREE.Mesh(hullGeo, paintMat);
  hullMesh.castShadow = true;
  hullMesh.receiveShadow = true;
  bodyGroup.add(hullMesh);

  // Dark underbody floor pan so there is zero see-through beneath the car
  const underbody = new THREE.Mesh(new THREE.BoxGeometry(1.56, 0.12, 3.85), trimMat);
  underbody.position.set(0, 0.30, 0);
  bodyGroup.add(underbody);

  // Sculpted wheel-well liners + body-matched subtle fender flare lips
  addWheelArches(bodyGroup, 0.91, FRONT_AXLE_Z, REAR_AXLE_Z, WHEEL_R + 0.01, ARCH_R, paintMat);

  // Side aerodynamic lower rocker blades + chrome beltline trim + 4 flush door handles
  for (const side of [-1, 1]) {
    const rocker = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.08, 1.88), pianoBlackMat);
    rocker.position.set(side * 0.92, 0.29, 0.01);
    bodyGroup.add(rocker);

    // Subtle crisp side character shoulder crease
    const crease = new THREE.Mesh(new THREE.BoxGeometry(0.025, 0.035, 2.15), paintMat);
    crease.position.set(side * 0.935, 0.78, 0.04);
    bodyGroup.add(crease);

    // Chrome lower window sill molding
    const beltTrim = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.022, 1.98), chromeMat);
    beltTrim.position.set(side * 0.885, 0.93, 0.14);
    bodyGroup.add(beltTrim);

    // Flush front & rear door handles
    for (const hz of [-0.12, 0.68]) {
      const handle = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.034, 0.16), chromeMat);
      handle.position.set(side * 0.925, 0.82, hz);
      bodyGroup.add(handle);
    }
  }

  // 2. Authentic Open-Greenhouse Roof Panel + Slim Sculpted A/B/C Pillars (Zero opaque wall across windshield!)
  const roofPanel = new THREE.Mesh(new THREE.BoxGeometry(1.24, 0.055, 1.24), paintMat);
  roofPanel.position.set(0, 1.44, 0.13);
  roofPanel.castShadow = true;
  bodyGroup.add(roofPanel);

  // Dark fabric interior headliner & slim front windshield header bar above eye level
  const headlinerMat = new THREE.MeshStandardMaterial({ color: 0x1a202c, roughness: 0.92, metalness: 0.04 });
  const headliner = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.02, 1.18), headlinerMat);
  headliner.position.set(0, 1.408, 0.13);
  const frontHeader = new THREE.Mesh(new THREE.BoxGeometry(1.24, 0.052, 0.09), paintMat);
  frontHeader.position.set(0, 1.428, -0.47);
  const rearHeader = new THREE.Mesh(new THREE.BoxGeometry(1.24, 0.052, 0.10), paintMat);
  rearHeader.position.set(0, 1.415, 0.74);
  bodyGroup.add(headliner, frontHeader, rearHeader);

  // Gloss-black panoramic sunroof insert + shark-fin antenna
  const sunroof = new THREE.Mesh(new THREE.BoxGeometry(1.04, 0.024, 0.94), pianoBlackMat);
  sunroof.position.set(0, 1.472, 0.11);
  bodyGroup.add(sunroof);

  const finShape = new THREE.Shape();
  finShape.moveTo(-0.10, 0);
  finShape.quadraticCurveTo(0.02, 0.075, 0.09, 0.085);
  finShape.lineTo(0.10, 0);
  finShape.closePath();
  const finGeo = new THREE.ExtrudeGeometry(finShape, { depth: 0.024, bevelEnabled: false });
  finGeo.translate(0, 0, -0.012);
  finGeo.rotateY(-Math.PI / 2);
  const sharkFin = new THREE.Mesh(finGeo, pianoBlackMat);
  sharkFin.position.set(0, 1.465, 0.62);
  bodyGroup.add(sharkFin);

  // Slim realistic A-pillars, B-pillars, C-pillars & side roof cant rails framing crystal-clear glass
  for (const side of [-1, 1]) {
    // Raked slim A-pillar (connects hood cowl at z=-1.10, y=0.90 to roof front corner at z=-0.47, y=1.43)
    const aPillar = new THREE.Mesh(new THREE.BoxGeometry(0.062, 0.84, 0.068), paintMat);
    aPillar.position.set(side * 0.695, 1.165, -0.785);
    aPillar.rotation.x = 0.87;
    aPillar.rotation.z = side * 0.19;
    aPillar.castShadow = true;
    bodyGroup.add(aPillar);

    // Interior dark A-pillar trim
    const aTrim = new THREE.Mesh(new THREE.BoxGeometry(0.042, 0.80, 0.045), headlinerMat);
    aTrim.position.set(side * 0.668, 1.158, -0.775);
    aTrim.rotation.x = 0.87;
    aTrim.rotation.z = side * 0.19;
    bodyGroup.add(aTrim);

    // Roof side cant rail beam
    const cantRail = new THREE.Mesh(new THREE.BoxGeometry(0.065, 0.058, 1.26), paintMat);
    cantRail.position.set(side * 0.618, 1.425, 0.13);
    bodyGroup.add(cantRail);

    // Gloss-black B-pillar divider between front & rear side windows
    const bPillar = new THREE.Mesh(new THREE.BoxGeometry(0.042, 0.50, 0.105), pianoBlackMat);
    bPillar.position.set(side * 0.725, 1.16, 0.16);
    bPillar.rotation.z = side * 0.24;
    bodyGroup.add(bPillar);

    // Sculpted fastback C-pillar (connects roof rear corner at z=+0.74, y=1.42 to rear deck at z=+1.52, y=0.92)
    const cPillar = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.94, 0.13), paintMat);
    cPillar.position.set(side * 0.69, 1.165, 1.12);
    cPillar.rotation.x = -0.99;
    cPillar.rotation.z = side * 0.17;
    cPillar.castShadow = true;
    bodyGroup.add(cPillar);

    // Slanted side window glass matching tumblehome angle
    const sGlass = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.48, 1.76), glassMat);
    sGlass.position.set(side * 0.72, 1.17, 0.14);
    sGlass.rotation.z = side * 0.24;
    bodyGroup.add(sGlass);
  }

  // 3. Crystal-Clear Panoramic Laminated Windshield & Rear Fastback Glass
  const frontGlass = new THREE.Mesh(new THREE.PlaneGeometry(1.34, 0.82), windshieldMat);
  frontGlass.position.set(0, 1.165, -0.785);
  frontGlass.rotation.x = 0.87;
  frontGlass.renderOrder = 3;
  bodyGroup.add(frontGlass);

  // Transparent raindrop shader overlay seated flush on windshield exterior for cockpit & exterior rain realism
  const windshieldRainOverlay = new THREE.Mesh(
    new THREE.PlaneGeometry(1.33, 0.81),
    new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide })
  );
  windshieldRainOverlay.position.set(0, 1.168, -0.789);
  windshieldRainOverlay.rotation.x = 0.87;
  windshieldRainOverlay.renderOrder = 5;
  bodyGroup.add(windshieldRainOverlay);

  // Shattered laminated spiderweb crack overlay (opacity scales with crash damage!)
  const windshieldCrackMat = new THREE.MeshBasicMaterial({
    map: textures.windshieldCrackMap,
    transparent: true,
    opacity: 0,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const windshieldCrackOverlay = new THREE.Mesh(
    new THREE.PlaneGeometry(1.32, 0.80),
    windshieldCrackMat
  );
  windshieldCrackOverlay.position.set(0, 1.171, -0.793);
  windshieldCrackOverlay.rotation.x = 0.87;
  windshieldCrackOverlay.renderOrder = 6;
  bodyGroup.add(windshieldCrackOverlay);

  // Buckled / popped-ajar creased sheet-metal hood skin (real thin bent metal, not a thick box!)
  const crumpledHoodGeo = new THREE.PlaneGeometry(1.42, 1.02, 10, 8);
  crumpledHoodGeo.rotateX(-Math.PI / 2);
  const hPos = crumpledHoodGeo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < hPos.count; i++) {
    const vx = hPos.getX(i);
    const vz = hPos.getZ(i); // -0.51 front nose .. +0.51 windshield cowl
    // Central V-buckle ridge across the middle of the hood + crumpled nose edge
    const ridge = Math.max(0, 1 - Math.abs(vz + 0.04) * 3.1) * (0.095 - Math.abs(vx) * 0.045);
    const frontCrumple = vz < -0.22 ? Math.sin(vx * 9.5) * 0.028 * ((-0.22 - vz) / 0.29) : 0;
    const edgeDrop = -Math.pow(Math.abs(vx) / 0.72, 2.2) * 0.042;
    hPos.setY(i, ridge + frontCrumple + edgeDrop);
  }
  crumpledHoodGeo.computeVertexNormals();
  const crumpledHoodMat = paintMat.clone();
  crumpledHoodMat.side = THREE.DoubleSide;
  const crumpledHoodMesh = new THREE.Mesh(crumpledHoodGeo, crumpledHoodMat);
  crumpledHoodMesh.position.set(0, 0.89, -1.62);
  crumpledHoodMesh.visible = false;
  bodyGroup.add(crumpledHoodMesh);

  // Subtle dark factory windshield top sun-shade band + articulated 3D wiper arms at base of glass
  const sunStrip = new THREE.Mesh(
    new THREE.PlaneGeometry(1.22, 0.085),
    new THREE.MeshBasicMaterial({ color: 0x0b1220, transparent: true, opacity: 0.48, depthWrite: false, side: THREE.DoubleSide })
  );
  sunStrip.position.set(0, 1.385, -0.525);
  sunStrip.rotation.x = 0.87;
  sunStrip.renderOrder = 4;
  bodyGroup.add(sunStrip);

  // Articulated windshield wipers aligned flush to exterior windshield rake angle (+0.87 rad)
  const wiperFrame = new THREE.Group();
  wiperFrame.position.set(0, 0.925, -1.07);
  wiperFrame.rotation.x = 0.87;
  bodyGroup.add(wiperFrame);

  const buildWiperPivot = (pivotX: number, bladeLen: number): THREE.Group => {
    const pivot = new THREE.Group();
    pivot.position.set(pivotX, 0.0, -0.014);
    const arm = new THREE.Mesh(new THREE.BoxGeometry(bladeLen * 0.56, 0.014, 0.012), pianoBlackMat);
    arm.position.set(bladeLen * 0.28, 0.01, 0);
    const blade = new THREE.Mesh(new THREE.BoxGeometry(bladeLen, 0.011, 0.016), pianoBlackMat);
    blade.position.set(bladeLen * 0.52, 0.014, 0.004);
    pivot.add(arm, blade);
    wiperFrame.add(pivot);
    return pivot;
  };
  const leftWiperPivot = buildWiperPivot(-0.54, 0.52);
  const rightWiperPivot = buildWiperPivot(0.02, 0.48);

  const rearGlass = new THREE.Mesh(new THREE.PlaneGeometry(1.28, 0.88), glassMat);
  rearGlass.position.set(0, 1.17, 1.13);
  rearGlass.rotation.x = -0.99;
  rearGlass.renderOrder = 3;
  bodyGroup.add(rearGlass);

  // 4. Sculpted Front Fascia Group (tilts/shifts realistically on front bumper crashes!)
  const frontFasciaGroup = new THREE.Group();
  bodyGroup.add(frontFasciaGroup);

  const grilleRecess = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.24, 0.06), grilleMat);
  grilleRecess.position.set(0, 0.61, -2.28);
  frontFasciaGroup.add(grilleRecess);

  // Chrome octagonal grille bezel bars
  const grilleTop = new THREE.Mesh(new THREE.BoxGeometry(0.96, 0.028, 0.08), chromeMat);
  grilleTop.position.set(0, 0.73, -2.285);
  const grilleBot = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.024, 0.08), chromeMat);
  grilleBot.position.set(0, 0.49, -2.285);
  const frontEmblem = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.048, 0.03, 16), chromeMat);
  frontEmblem.rotation.x = Math.PI / 2;
  frontEmblem.position.set(0, 0.64, -2.31);
  frontFasciaGroup.add(grilleTop, grilleBot, frontEmblem);

  // Lower front air intake + splitter
  const frontIntake = new THREE.Mesh(new THREE.BoxGeometry(1.42, 0.13, 0.07), grilleMat);
  frontIntake.position.set(0, 0.36, -2.26);
  const frontSplitter = new THREE.Mesh(new THREE.BoxGeometry(1.74, 0.045, 0.16), pianoBlackMat);
  frontSplitter.position.set(0, 0.28, -2.22);
  frontFasciaGroup.add(frontIntake, frontSplitter);

  // Stamped front & rear license plates (high-res CanvasTexture!)
  const plateMat = new THREE.MeshStandardMaterial({
    map: textures.licensePlatePlayer,
    roughness: 0.28,
    metalness: 0.15,
  });
  const frontPlate = new THREE.Mesh(new THREE.BoxGeometry(0.50, 0.115, 0.025), plateMat);
  frontPlate.position.set(0, 0.43, -2.305);
  frontFasciaGroup.add(frontPlate);
  const rearPlate = new THREE.Mesh(new THREE.BoxGeometry(0.50, 0.115, 0.025), plateMat);
  rearPlate.position.set(0, 0.56, 2.305);
  bodyGroup.add(rearPlate);

  // Sculpted rear trunk lip spoiler + finned rear diffuser
  const lipSpoiler = new THREE.Mesh(new THREE.BoxGeometry(1.46, 0.045, 0.12), pianoBlackMat);
  lipSpoiler.position.set(0, 0.90, 2.13);
  lipSpoiler.rotation.x = 0.18;
  const rearDiffuser = new THREE.Mesh(new THREE.BoxGeometry(1.66, 0.18, 0.12), trimMat);
  rearDiffuser.position.set(0, 0.34, 2.24);
  bodyGroup.add(lipSpoiler, rearDiffuser);

  for (const fx of [-0.30, -0.10, 0.10, 0.30]) {
    const fin = new THREE.Mesh(new THREE.BoxGeometry(0.025, 0.13, 0.14), pianoBlackMat);
    fin.position.set(fx, 0.32, 2.26);
    bodyGroup.add(fin);
  }

  // 5. Functional Multi-Layer Automotive Lighting (Projector Headlights + DRL + 3D LED Taillights)
  const headlightMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    emissive: 0xfff7e0,
    emissiveIntensity: 1.5,
    roughness: 0.08,
  });
  const drlMat = new THREE.MeshStandardMaterial({
    color: 0xf8fafc,
    emissive: 0xe0f2fe,
    emissiveIntensity: 1.7,
    roughness: 0.1,
  });
  const brakeLightMat = new THREE.MeshStandardMaterial({
    color: 0x8b1111,
    emissive: 0xff1e1e,
    emissiveIntensity: 0.55,
    roughness: 0.16,
  });
  const leftBlinkerMat = new THREE.MeshStandardMaterial({
    color: 0x784405,
    emissive: 0xff9f0a,
    emissiveIntensity: 0.0,
    roughness: 0.18,
  });
  const rightBlinkerMat = new THREE.MeshStandardMaterial({
    color: 0x784405,
    emissive: 0xff9f0a,
    emissiveIntensity: 0.0,
    roughness: 0.18,
  });
  const reverseLightMat = new THREE.MeshStandardMaterial({
    color: 0xdbeafe,
    emissive: 0xffffff,
    emissiveIntensity: 0.0,
    roughness: 0.16,
  });
  const reflectorMat = new THREE.MeshStandardMaterial({
    color: 0xb91c1c,
    emissive: 0x991b1b,
    emissiveIntensity: 0.25,
    roughness: 0.2,
  });

  const leftWingMirrorMat = new THREE.MeshBasicMaterial({
    color: 0xe6eff7,
    fog: false,
    toneMapped: true,
  });
  const rightWingMirrorMat = new THREE.MeshBasicMaterial({
    color: 0xe6eff7,
    fog: false,
    toneMapped: true,
  });

  for (const side of [-1, 1]) {
    const blinkerMat = side === -1 ? leftBlinkerMat : rightBlinkerMat;

    // Front smoked headlight housing
    const hlHousing = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.135, 0.12), pianoBlackMat);
    hlHousing.position.set(side * 0.65, 0.69, -2.21);
    hlHousing.rotation.y = -side * 0.16;
    bodyGroup.add(hlHousing);

    // Dual projector lenses inside housing
    for (const px of [-0.08, 0.07]) {
      const proj = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.036, 0.05, 12), headlightMat);
      proj.rotation.x = Math.PI / 2;
      proj.position.set(side * 0.65 + px, 0.69, -2.255);
      bodyGroup.add(proj);
    }

    // Crisp angular LED DRL light blade
    const drl = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.022, 0.04), drlMat);
    drl.position.set(side * 0.65, 0.745, -2.265);
    drl.rotation.y = -side * 0.16;
    bodyGroup.add(drl);

    // Front corner amber turn-signal strip
    const frontSig = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.055, 0.07), blinkerMat);
    frontSig.position.set(side * 0.84, 0.68, -2.18);
    frontSig.rotation.y = -side * 0.36;
    bodyGroup.add(frontSig);

    // Lower bumper LED fog lamp
    const fog = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.04, 0.05), drlMat);
    fog.position.set(side * 0.70, 0.39, -2.24);
    bodyGroup.add(fog);

    // Rear smoked 3D taillight cluster housing
    const tlHousing = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.145, 0.09), pianoBlackMat);
    tlHousing.position.set(side * 0.62, 0.73, 2.24);
    tlHousing.rotation.y = side * 0.10;
    bodyGroup.add(tlHousing);

    // Sharp LED red brake signature upper & lower bars
    const blTop = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.042, 0.04), brakeLightMat);
    blTop.position.set(side * 0.62, 0.77, 2.275);
    blTop.rotation.y = side * 0.10;
    const blBot = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.038, 0.04), brakeLightMat);
    blBot.position.set(side * 0.62, 0.69, 2.275);
    blBot.rotation.y = side * 0.10;
    bodyGroup.add(blTop, blBot);

    // Rear amber turn-signal bar
    const rearSig = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.028, 0.045), blinkerMat);
    rearSig.position.set(side * 0.68, 0.73, 2.278);
    rearSig.rotation.y = side * 0.10;
    bodyGroup.add(rearSig);

    // Lower bumper red safety reflector
    const ref = new THREE.Mesh(new THREE.BoxGeometry(0.20, 0.032, 0.03), reflectorMat);
    ref.position.set(side * 0.68, 0.42, 2.275);
    bodyGroup.add(ref);

    // Chamfered dual chrome exhaust tips
    const exhOuter = new THREE.Mesh(new THREE.CylinderGeometry(0.046, 0.046, 0.15, 14), chromeMat);
    exhOuter.rotation.x = Math.PI / 2;
    exhOuter.position.set(side * 0.56, 0.32, 2.27);
    const exhInner = new THREE.Mesh(new THREE.CylinderGeometry(0.034, 0.034, 0.16, 12), trimMat);
    exhInner.rotation.x = Math.PI / 2;
    exhInner.position.set(side * 0.56, 0.32, 2.272);
    bodyGroup.add(exhOuter, exhInner);

    // Aerodynamic wing mirrors with integrated LED turn signal repeater & real-time reflective glass
    const stalk = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.045, 0.07), pianoBlackMat);
    stalk.position.set(side * 0.87, 0.95, -0.66);
    const mirrorCap = new THREE.Mesh(new THREE.BoxGeometry(0.19, 0.108, 0.13), paintMat);
    mirrorCap.position.set(side * 0.97, 0.985, -0.64);
    const mirrorBezel = new THREE.Mesh(new THREE.BoxGeometry(0.175, 0.095, 0.02), pianoBlackMat);
    mirrorBezel.position.set(side * 0.97, 0.985, -0.576);
    const mirrorRepeater = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.018, 0.03), blinkerMat);
    mirrorRepeater.position.set(side * 0.97, 0.985, -0.708);
    const wingMat = side === -1 ? leftWingMirrorMat : rightWingMirrorMat;
    const mirrorGlass = new THREE.Mesh(createMirroredPlaneGeometry(0.156, 0.080), wingMat);
    mirrorGlass.position.set(side * 0.97, 0.985, -0.564);
    mirrorGlass.rotation.y = side * -0.14;
    bodyGroup.add(stalk, mirrorCap, mirrorBezel, mirrorRepeater, mirrorGlass);
  }

  // 5b. Clean Realistic Headlight Road Illumination (Single Smooth Twin-Beam Asphalt Pool + Dynamic SpotLight)
  const headlightBeamGroup = new THREE.Group();
  headlightBeamGroup.visible = false;

  const headlightRoadMat = new THREE.MeshBasicMaterial({
    map: getHeadlightRoadTexture(),
    color: 0xfff5dc,
    transparent: true,
    opacity: 0.34,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });

  // Single flat road-hugging plane starting strictly in front of the front bumper (z = -2.35 to -21.35)
  const roadBeamGeo = new THREE.PlaneGeometry(7.4, 19.0);
  roadBeamGeo.rotateX(-Math.PI / 2);
  roadBeamGeo.translate(0, 0, -9.5);
  const roadPool = new THREE.Mesh(roadBeamGeo, headlightRoadMat);
  roadPool.position.set(0, 0.045, -2.35);
  roadPool.renderOrder = 2;
  headlightBeamGroup.add(roadPool);

  // Subtle dynamic PBR SpotLight illuminating asphalt grain, lane markings, curbs & traffic signs ahead
  const headlightSpotLight = new THREE.SpotLight(0xfff4da, 0, 38, 0.48, 0.78, 1.45);
  headlightSpotLight.position.set(0, 0.78, -2.32);
  const headlightSpotTarget = new THREE.Object3D();
  headlightSpotTarget.position.set(0, 0.0, -18.0);
  headlightSpotLight.target = headlightSpotTarget;
  headlightBeamGroup.add(headlightSpotLight, headlightSpotTarget);
  bodyGroup.add(headlightBeamGroup);

  // Full-width subtle rear trunk LED connecting lightbar + CHMSL high-mount brake strip
  const centerTailBar = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.022, 0.03), brakeLightMat);
  centerTailBar.position.set(0, 0.77, 2.28);
  const thirdBrake = new THREE.Mesh(new THREE.BoxGeometry(0.50, 0.032, 0.035), brakeLightMat);
  thirdBrake.position.set(0, 1.39, 0.86);
  bodyGroup.add(centerTailBar, thirdBrake);

  // Rear white reverse lamps
  for (const s of [-1, 1]) {
    const rev = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.035, 0.04), reverseLightMat);
    rev.position.set(s * 0.44, 0.73, 2.282);
    bodyGroup.add(rev);
  }

  // 6. Authentic Illuminated Driving-School Roof Sign ("L · ESCOLA DE CONDUÇÃO")
  const roofBase = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.04, 0.22), pianoBlackMat);
  roofBase.position.set(0, 1.50, 0.04);
  bodyGroup.add(roofBase);

  const roofSignFaceMat = new THREE.MeshStandardMaterial({
    map: textures.drivingSchoolRoofMap,
    emissive: 0xe0f2fe,
    emissiveMap: textures.drivingSchoolRoofMap,
    emissiveIntensity: 0.28,
    roughness: 0.22,
  });
  const roofSignSideMat = new THREE.MeshStandardMaterial({
    color: 0xf1f5f9,
    roughness: 0.3,
  });
  const roofCap = new THREE.Mesh(
    new THREE.BoxGeometry(0.70, 0.17, 0.15),
    [
      roofSignSideMat,
      roofSignSideMat,
      roofSignSideMat,
      roofSignSideMat,
      roofSignFaceMat, // +Z rear face (visible in chase cam!)
      roofSignFaceMat, // -Z front face
    ]
  );
  roofCap.position.set(0, 1.60, 0.04);
  bodyGroup.add(roofCap);

  // 7. Detailed Cockpit Interior (Sculpted Dash, Digital Cluster, Real-Time Rearview Mirror, Infotainment, HVAC, Steering Column)
  const dash = new THREE.Mesh(new THREE.BoxGeometry(1.42, 0.24, 0.48), interiorLeatherMat);
  dash.position.set(0, 0.89, -0.62);
  bodyGroup.add(dash);

  // Soft-touch upper dashboard cowl lip & passenger glovebox seam
  const dashUpperPad = new THREE.Mesh(new THREE.BoxGeometry(1.38, 0.032, 0.42), trimMat);
  dashUpperPad.position.set(0, 1.01, -0.64);
  const gloveboxSeam = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.012, 0.014), chromeMat);
  gloveboxSeam.position.set(0.39, 0.84, -0.378);
  bodyGroup.add(dashUpperPad, gloveboxSeam);

  // Subtle dashboard gauge binnacle hood over the driver's digital cluster
  const binnacle = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.095, 0.19), interiorLeatherMat);
  binnacle.position.set(-0.35, 1.05, -0.50);
  bodyGroup.add(binnacle);

  const clusterMat = new THREE.MeshStandardMaterial({
    map: textures.dashboardClusterMap,
    emissive: 0x38bdf8,
    emissiveMap: textures.dashboardClusterMap,
    emissiveIntensity: 0.92,
    roughness: 0.2,
  });
  // Faces +Z toward the cockpit driver camera!
  const clusterScreen = new THREE.Mesh(new THREE.PlaneGeometry(0.36, 0.115), clusterMat);
  clusterScreen.position.set(-0.35, 1.012, -0.404);
  clusterScreen.rotation.x = -0.15;
  bodyGroup.add(clusterScreen);

  // Sleek center automotive touchscreen infotainment bezel & textured GPS/reverse-cam display
  const infotainmentBezel = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.152, 0.024), pianoBlackMat);
  infotainmentBezel.position.set(0.03, 1.04, -0.475);
  infotainmentBezel.rotation.x = -0.14;
  infotainmentBezel.rotation.y = -0.12;
  const infotainmentScreenMat = new THREE.MeshBasicMaterial({
    map: textures.infotainmentScreenMap,
    color: 0xffffff,
    fog: false,
    toneMapped: true,
  });
  const infotainmentScreen = new THREE.Mesh(new THREE.PlaneGeometry(0.256, 0.130), infotainmentScreenMat);
  infotainmentScreen.position.set(0.03, 1.04, -0.462);
  infotainmentScreen.rotation.x = -0.14;
  infotainmentScreen.rotation.y = -0.12;
  bodyGroup.add(infotainmentBezel, infotainmentScreen);

  // Brushed aluminum dashboard accent strip + ambient cabin LED light strip
  const dashTrimStrip = new THREE.Mesh(new THREE.BoxGeometry(1.34, 0.015, 0.022), chromeMat);
  dashTrimStrip.position.set(0, 0.955, -0.382);
  const interiorAmbientMat = new THREE.MeshStandardMaterial({
    color: 0x38bdf8,
    emissive: 0x38bdf8,
    emissiveIntensity: 0.45,
    roughness: 0.2,
  });
  const ambientStrip = new THREE.Mesh(new THREE.BoxGeometry(1.30, 0.007, 0.012), interiorAmbientMat);
  ambientStrip.position.set(0, 0.943, -0.376);
  bodyGroup.add(dashTrimStrip, ambientStrip);

  // Sculpted HVAC climate air vents (left, center pair, right) with satin louvers
  for (const [vx, vy, vw] of [
    [-0.60, 0.96, 0.12],
    [-0.06, 0.91, 0.10],
    [0.08, 0.91, 0.10],
    [0.58, 0.96, 0.12],
  ]) {
    const ventFrame = new THREE.Mesh(new THREE.BoxGeometry(vw, 0.052, 0.024), pianoBlackMat);
    ventFrame.position.set(vx, vy, -0.382);
    const ventSlat = new THREE.Mesh(new THREE.BoxGeometry(vw - 0.018, 0.008, 0.028), chromeMat);
    ventSlat.position.set(vx, vy, -0.378);
    bodyGroup.add(ventFrame, ventSlat);
  }

  // Dual rotary climate control dials below infotainment
  for (const dx of [-0.045, 0.085]) {
    const dial = new THREE.Mesh(new THREE.CylinderGeometry(0.020, 0.020, 0.018, 16), chromeMat);
    dial.rotation.x = Math.PI / 2;
    dial.position.set(dx, 0.855, -0.382);
    const dialCap = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.020, 12), pianoBlackMat);
    dialCap.rotation.x = Math.PI / 2;
    dialCap.position.set(dx, 0.855, -0.381);
    bodyGroup.add(dial, dialCap);
  }

  // Center console tunnel, gear shifter + leather boot, dual cupholders, armrest
  const centerConsole = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.22, 1.25), interiorLeatherMat);
  centerConsole.position.set(0, 0.68, 0.02);
  const consoleTopTrim = new THREE.Mesh(new THREE.BoxGeometry(0.21, 0.016, 0.62), pianoBlackMat);
  consoleTopTrim.position.set(0, 0.795, -0.18);
  const shifterBoot = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.045, 0.08, 12), interiorLeatherMat);
  shifterBoot.position.set(0, 0.835, -0.22);
  const shifterKnob = new THREE.Mesh(new THREE.BoxGeometry(0.046, 0.055, 0.056), chromeMat);
  shifterKnob.position.set(0, 0.895, -0.22);
  const shifterGrip = new THREE.Mesh(new THREE.BoxGeometry(0.040, 0.048, 0.042), interiorLeatherMat);
  shifterGrip.position.set(0, 0.895, -0.212);
  bodyGroup.add(centerConsole, consoleTopTrim, shifterBoot, shifterKnob, shifterGrip);

  for (const cz of [-0.04, 0.065]) {
    const cupRing = new THREE.Mesh(new THREE.TorusGeometry(0.036, 0.005, 8, 18), chromeMat);
    cupRing.rotation.x = Math.PI / 2;
    cupRing.position.set(0, 0.805, cz);
    bodyGroup.add(cupRing);
  }

  // Overhead cabin console (dome map lights + sun visors left & right)
  const domeConsole = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.028, 0.16), headlinerMat);
  domeConsole.position.set(0, 1.395, -0.36);
  const mapLightMat = new THREE.MeshStandardMaterial({
    color: 0xfef3c7,
    emissive: 0xfde68a,
    emissiveIntensity: 0.22,
    roughness: 0.25,
  });
  for (const lx of [-0.055, 0.055]) {
    const mapLight = new THREE.Mesh(new THREE.BoxGeometry(0.046, 0.010, 0.036), mapLightMat);
    mapLight.position.set(lx, 1.380, -0.37);
    bodyGroup.add(mapLight);
  }
  bodyGroup.add(domeConsole);

  for (const side of [-1, 1]) {
    const sunVisor = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.018, 0.15), headlinerMat);
    sunVisor.position.set(side * 0.34, 1.392, -0.38);
    sunVisor.rotation.x = 0.22;
    bodyGroup.add(sunVisor);
  }

  // Real-Time Auto-Dimming Interior Rearview Mirror Assembly (angled slightly toward the driver!)
  const rearviewMirrorMat = new THREE.MeshBasicMaterial({
    color: 0xf0f6fc,
    fog: false,
    toneMapped: true,
  });
  const rvGroup = new THREE.Group();
  rvGroup.position.set(-0.02, 1.345, -0.54);
  rvGroup.rotation.y = -0.17;
  rvGroup.rotation.x = 0.035;

  // Windshield-mounted rain-sensor pod & ball-joint mirror stalk
  const rainSensorPod = new THREE.Mesh(new THREE.BoxGeometry(0.085, 0.048, 0.095), pianoBlackMat);
  rainSensorPod.position.set(0.02, 0.068, -0.055);
  rainSensorPod.rotation.x = -0.55;
  const rvStalk = new THREE.Mesh(new THREE.CylinderGeometry(0.0085, 0.011, 0.072, 10), pianoBlackMat);
  rvStalk.position.set(0, 0.038, -0.022);
  rvStalk.rotation.x = 0.34;
  const rvHousing = new THREE.Mesh(new THREE.BoxGeometry(0.245, 0.066, 0.026), pianoBlackMat);
  const rvInnerBezel = new THREE.Mesh(new THREE.BoxGeometry(0.232, 0.056, 0.006), trimMat);
  rvInnerBezel.position.set(0, 0, 0.012);
  // Real-time rear-facing WebGLRenderTarget glass with optically accurate horizontal UV flip!
  const rvGlass = new THREE.Mesh(createMirroredPlaneGeometry(0.224, 0.050), rearviewMirrorMat);
  rvGlass.position.set(0, 0, 0.0158);
  // Subtle glossy clear glass sheen over the reflective layer
  const rvSheen = new THREE.Mesh(
    new THREE.PlaneGeometry(0.224, 0.050),
    new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      roughness: 0.04,
      metalness: 0.05,
      clearcoat: 1.0,
      transparent: true,
      opacity: 0.07,
      depthWrite: false,
    })
  );
  rvSheen.position.set(0, 0, 0.0168);
  // Tiny green auto-dimming status LED on bottom bezel
  const rvLed = new THREE.Mesh(
    new THREE.BoxGeometry(0.006, 0.0035, 0.004),
    new THREE.MeshBasicMaterial({ color: 0x22c55e })
  );
  rvLed.position.set(0.068, -0.0285, 0.0145);
  rvGroup.add(rainSensorPod, rvStalk, rvHousing, rvInnerBezel, rvGlass, rvSheen, rvLed);
  bodyGroup.add(rvGroup);

  // Driver & Passenger Contoured Bucket Seats + Headrests
  for (const sx of [-0.36, 0.36]) {
    const cushion = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.12, 0.46), interiorLeatherMat);
    cushion.position.set(sx, 0.66, 0.02);
    const backrest = new THREE.Mesh(new THREE.BoxGeometry(0.40, 0.50, 0.11), interiorLeatherMat);
    backrest.position.set(sx, 0.94, 0.22);
    backrest.rotation.x = -0.14;
    const headrest = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.16, 0.09), interiorLeatherMat);
    headrest.position.set(sx, 1.25, 0.25);
    bodyGroup.add(cushion, backrest, headrest);
  }

  // Steering column shroud + animated left blinker stalk + right wiper stalk
  const steeringColumn = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.058, 0.22, 14), trimMat);
  steeringColumn.rotation.x = Math.PI / 2 - 0.30;
  steeringColumn.position.set(-0.35, 1.005, -0.405);
  bodyGroup.add(steeringColumn);

  const leftStalkPivot = new THREE.Group();
  leftStalkPivot.position.set(-0.39, 1.025, -0.355);
  const leftStalkArm = new THREE.Mesh(new THREE.CylinderGeometry(0.007, 0.009, 0.115, 8), pianoBlackMat);
  leftStalkArm.rotation.z = Math.PI / 2;
  leftStalkArm.position.set(-0.055, 0, 0);
  leftStalkPivot.add(leftStalkArm);
  bodyGroup.add(leftStalkPivot);

  const rightStalkArm = new THREE.Mesh(new THREE.CylinderGeometry(0.007, 0.009, 0.11, 8), pianoBlackMat);
  rightStalkArm.rotation.z = Math.PI / 2;
  rightStalkArm.position.set(-0.255, 1.025, -0.355);
  bodyGroup.add(rightStalkArm);

  // Sport 3-spoke leather & chrome steering wheel
  const steeringWheelMesh = new THREE.Group();
  steeringWheelMesh.position.set(-0.35, 1.04, -0.30);
  steeringWheelMesh.rotation.x = -0.30;
  const swRim = new THREE.Mesh(
    new THREE.TorusGeometry(0.16, 0.022, 12, 28),
    new THREE.MeshStandardMaterial({ color: 0x111418, roughness: 0.68, metalness: 0.16 })
  );
  const swTopMarker = new THREE.Mesh(
    new THREE.BoxGeometry(0.016, 0.024, 0.025),
    new THREE.MeshStandardMaterial({ color: 0xef4444, roughness: 0.45 })
  );
  swTopMarker.position.set(0, 0.16, 0);
  const swHub = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.04, 16), trimMat);
  swHub.rotation.x = Math.PI / 2;
  const swSpokeH = new THREE.Mesh(new THREE.BoxGeometry(0.29, 0.028, 0.02), chromeMat);
  const swSpokeV = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.14, 0.02), chromeMat);
  swSpokeV.position.y = -0.07;
  steeringWheelMesh.add(swRim, swTopMarker, swHub, swSpokeH, swSpokeV);
  bodyGroup.add(steeringWheelMesh);

  // 8. Seated 3D Driving Instructor in the right passenger seat (visible when Instructor Mode is ON)
  const instructorPassenger = new THREE.Group();
  instructorPassenger.position.set(0.36, 0.80, 0.02);
  const instShirtMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.72 });
  const instSkinMat = new THREE.MeshStandardMaterial({ color: 0xd9a484, roughness: 0.65 });
  const instHairMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.85 });
  const instClipMat = new THREE.MeshStandardMaterial({ color: 0xd97706, roughness: 0.6 });
  const instPaperMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.5 });

  const instTorso = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.38, 0.20), instShirtMat);
  instTorso.position.set(0, 0.19, 0);
  const instHead = new THREE.Mesh(new THREE.SphereGeometry(0.102, 14, 12), instSkinMat);
  instHead.position.set(0, 0.48, -0.01);
  const instHair = new THREE.Mesh(
    new THREE.SphereGeometry(0.107, 12, 10, 0, Math.PI * 2, 0, Math.PI * 0.56),
    instHairMat
  );
  instHair.position.set(0, 0.49, -0.01);
  const instClipboard = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.02, 0.24), instClipMat);
  instClipboard.position.set(-0.04, 0.15, -0.22);
  instClipboard.rotation.x = 0.35;
  const instSheet = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.024, 0.20), instPaperMat);
  instSheet.position.set(-0.04, 0.154, -0.22);
  instSheet.rotation.x = 0.35;
  instructorPassenger.add(instTorso, instHead, instHair, instClipboard, instSheet);
  bodyGroup.add(instructorPassenger);

  // 8b. Realistic Seated 3D Driver in the left driver seat (hidden when pulled out by police!)
  const seatedDriver = new THREE.Group();
  seatedDriver.position.set(-0.36, 0.78, 0.02);
  const drvJacketMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.72 });
  const drvShirtMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.78 });
  const drvSkinMat = new THREE.MeshStandardMaterial({ color: 0xc68e68, roughness: 0.62 });
  const drvHairMat = new THREE.MeshStandardMaterial({ color: 0x181514, roughness: 0.85 });

  const drvTorso = new THREE.Mesh(new THREE.CylinderGeometry(0.165, 0.145, 0.39, 12), drvJacketMat);
  drvTorso.position.set(0, 0.20, 0.02);
  drvTorso.scale.set(1.12, 1, 0.72);
  const drvCollar = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.082, 0.07, 10), drvShirtMat);
  drvCollar.position.set(0, 0.40, 0.01);
  const drvNeck = new THREE.Mesh(new THREE.CylinderGeometry(0.044, 0.050, 0.075, 10), drvSkinMat);
  drvNeck.position.set(0, 0.445, 0.005);
  const drvHead = new THREE.Mesh(new THREE.SphereGeometry(0.102, 14, 12), drvSkinMat);
  drvHead.scale.set(0.92, 1.08, 0.96);
  drvHead.position.set(0, 0.545, -0.005);
  const drvHair = new THREE.Mesh(
    new THREE.SphereGeometry(0.107, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.56),
    drvHairMat
  );
  drvHair.scale.set(0.94, 1.06, 0.98);
  drvHair.position.set(0, 0.56, 0.005);

  // Arms reaching forward onto steering wheel
  for (const s of [-1, 1]) {
    const drvArm = new THREE.Mesh(new THREE.CapsuleGeometry(0.042, 0.28, 6, 10), drvJacketMat);
    drvArm.position.set(s * 0.16, 0.27, -0.14);
    drvArm.rotation.x = Math.PI * 0.42;
    drvArm.rotation.z = s * 0.18;
    const drvHand = new THREE.Mesh(new THREE.SphereGeometry(0.038, 8, 8), drvSkinMat);
    drvHand.position.set(s * 0.14, 0.27, -0.30);
    seatedDriver.add(drvArm, drvHand);
  }
  seatedDriver.add(drvTorso, drvCollar, drvNeck, drvHead, drvHair);
  bodyGroup.add(seatedDriver);

  // 8c. Articulated Left Driver Door Pivot (swings open smoothly when police officer arrests driver!)
  const driverDoorPivot = new THREE.Group();
  driverDoorPivot.position.set(-0.915, 0.72, -0.60);
  const doorSkin = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.56, 1.02), paintMat);
  doorSkin.position.set(0.01, -0.04, 0.51);
  doorSkin.castShadow = true;
  const doorInnerTrim = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.50, 0.96), interiorLeatherMat);
  doorInnerTrim.position.set(0.045, -0.04, 0.51);
  const doorHandle = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.034, 0.15), chromeMat);
  doorHandle.position.set(-0.025, 0.09, 0.80);
  const doorBeltChrome = new THREE.Mesh(new THREE.BoxGeometry(0.024, 0.022, 1.01), chromeMat);
  doorBeltChrome.position.set(-0.018, 0.23, 0.51);
  const doorGlassMat = new THREE.MeshPhysicalMaterial({
    color: 0x9ec5e8,
    roughness: 0.06,
    metalness: 0.08,
    transparent: true,
    opacity: 0.22,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const doorWindowFrameTop = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.030, 0.74), pianoBlackMat);
  doorWindowFrameTop.position.set(0.24, 0.62, 0.60);
  const doorWindowPostRear = new THREE.Mesh(new THREE.BoxGeometry(0.030, 0.42, 0.045), pianoBlackMat);
  doorWindowPostRear.position.set(0.18, 0.43, 0.99);
  doorWindowPostRear.rotation.z = -0.22;
  const doorGlass = new THREE.Mesh(new THREE.BoxGeometry(0.016, 0.36, 0.84), doorGlassMat);
  doorGlass.position.set(0.18, 0.42, 0.54);
  doorGlass.rotation.z = -0.22;
  const doorArmrest = new THREE.Mesh(new THREE.BoxGeometry(0.065, 0.045, 0.44), trimMat);
  doorArmrest.position.set(0.085, 0.03, 0.48);
  const doorInnerPull = new THREE.Mesh(new THREE.BoxGeometry(0.026, 0.022, 0.11), chromeMat);
  doorInnerPull.position.set(0.072, 0.14, 0.34);
  driverDoorPivot.add(
    doorSkin,
    doorInnerTrim,
    doorArmrest,
    doorInnerPull,
    doorHandle,
    doorBeltChrome,
    doorWindowFrameTop,
    doorWindowPostRear,
    doorGlass
  );
  bodyGroup.add(driverDoorPivot);

  // 9. 4 Realistic Multi-Part Sport Alloy Wheels with Steerable Front Pivots
  const wheelSpinMeshes: THREE.Group[] = [];
  const wheelX = 0.88;

  const flPivot = new THREE.Group();
  flPivot.position.set(-wheelX, WHEEL_R, FRONT_AXLE_Z);
  const flWheel = createWheelAssembly(WHEEL_R, 0.24, 'sport');
  flPivot.add(flWheel);
  root.add(flPivot);
  wheelSpinMeshes.push(flWheel);

  const frPivot = new THREE.Group();
  frPivot.position.set(wheelX, WHEEL_R, FRONT_AXLE_Z);
  const frWheel = createWheelAssembly(WHEEL_R, 0.24, 'sport');
  frPivot.add(frWheel);
  root.add(frPivot);
  wheelSpinMeshes.push(frWheel);

  const rlWheel = createWheelAssembly(WHEEL_R, 0.24, 'sport');
  rlWheel.position.set(-wheelX, WHEEL_R, REAR_AXLE_Z);
  root.add(rlWheel);
  wheelSpinMeshes.push(rlWheel);

  const rrWheel = createWheelAssembly(WHEEL_R, 0.24, 'sport');
  rrWheel.position.set(wheelX, WHEEL_R, REAR_AXLE_Z);
  root.add(rrWheel);
  wheelSpinMeshes.push(rrWheel);

  return {
    root,
    bodyGroup,
    frontWheelPivots: [flPivot, frPivot],
    wheelSuspensionGroups: [flPivot, frPivot, rlWheel, rrWheel],
    wheelSpinMeshes,
    steeringWheelMesh,
    wiperPivots: [leftWiperPivot, rightWiperPivot],
    windshieldRainOverlay,
    instructorPassenger,
    seatedDriver,
    driverDoorPivot,
    brakeLightMat,
    leftBlinkerMat,
    rightBlinkerMat,
    reverseLightMat,
    headlightMat,
    rearviewMirrorMat,
    leftWingMirrorMat,
    rightWingMirrorMat,
    infotainmentScreenMat,
    leftStalkPivot,
    interiorAmbientMat,
    headlightBeamGroup,
    headlightRoadMat,
    headlightSpotLight,
    headlightSpotTarget,
    windshieldCrackMat,
    frontFasciaGroup,
    crumpledHoodMesh,
    hullMesh,
    paintHex: 0x1d4ed8,
  };
}

/**
 * Realistic sculpted AI Traffic Vehicles in 4 authentic modern classes:
 * - 'sedan': Sculpted 3-box executive sedan
 * - 'suv': Modern urban crossover/SUV with roof rails & dark wheel-arch cladding
 * - 'hatchback': Agile compact city hatchback with sloping tailgate
 * - 'van': Modern commercial cargo delivery van with raked nose & twin rear doors
 * Faces -Z by default.
 */
export function buildTrafficCar(
  textures: ProceduralTexturePack,
  variant: TrafficVehicleVariant,
  colorHex: number
): TrafficCarRig {
  if (variant === 'motorcycle') return buildMotorcycle(colorHex);
  if (variant === 'bicycle') return buildBicycle(colorHex);
  if (variant === 'bus') return buildCityBus(textures, colorHex);
  if (variant === 'truck') return buildCargoTruck(textures, colorHex);

  const root = new THREE.Group();

  const specs = {
    sedan: {
      length: 4.44,
      width: 1.84,
      frontAxleZ: -1.34,
      rearAxleZ: 1.34,
      wheelR: 0.33,
      archR: 0.40,
      wheelStyle: 'alloy' as const,
      metalness: 0.66,
      roughness: 0.22,
      clearcoat: 0.96,
    },
    suv: {
      length: 4.58,
      width: 1.94,
      frontAxleZ: -1.38,
      rearAxleZ: 1.38,
      wheelR: 0.37,
      archR: 0.45,
      wheelStyle: 'alloy' as const,
      metalness: 0.58,
      roughness: 0.24,
      clearcoat: 0.92,
    },
    hatchback: {
      length: 3.96,
      width: 1.78,
      frontAxleZ: -1.18,
      rearAxleZ: 1.18,
      wheelR: 0.31,
      archR: 0.38,
      wheelStyle: 'alloy' as const,
      metalness: 0.64,
      roughness: 0.22,
      clearcoat: 0.95,
    },
    van: {
      length: 5.12,
      width: 2.02,
      frontAxleZ: -1.58,
      rearAxleZ: 1.54,
      wheelR: 0.35,
      archR: 0.43,
      wheelStyle: 'steel' as const,
      metalness: 0.22,
      roughness: 0.36,
      clearcoat: 0.45,
    },
  }[variant];

  const { length, width, frontAxleZ, rearAxleZ, wheelR, archR } = specs;
  const halfLen = length / 2;
  const halfW = width / 2;

  // Ground contact shadow
  const shadowGeo = new THREE.PlaneGeometry(width + 0.62, length + 0.72);
  shadowGeo.rotateX(-Math.PI / 2);
  const shadow = new THREE.Mesh(
    shadowGeo,
    new THREE.MeshBasicMaterial({
      map: textures.contactShadowMap,
      transparent: true,
      opacity: 0.60,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
    })
  );
  shadow.position.y = 0.022;
  root.add(shadow);

  const paintMat = new THREE.MeshPhysicalMaterial({
    color: colorHex,
    metalness: specs.metalness,
    roughness: specs.roughness,
    clearcoat: specs.clearcoat,
    clearcoatRoughness: 0.08,
  });
  const trimMat = new THREE.MeshStandardMaterial({ color: 0x171b22, roughness: 0.82, metalness: 0.1 });
  const pianoBlackMat = new THREE.MeshPhysicalMaterial({
    color: 0x0d1118,
    roughness: 0.14,
    metalness: 0.22,
    clearcoat: 1.0,
  });
  const chromeMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.14, metalness: 0.94 });
  const grilleMat = new THREE.MeshStandardMaterial({
    map: textures.grilleMeshMap,
    color: 0xffffff,
    roughness: 0.65,
    metalness: 0.32,
  });
  const glassMat = new THREE.MeshPhysicalMaterial({
    color: 0x101c2a,
    roughness: 0.06,
    metalness: 0.14,
    clearcoat: 1.0,
    clearcoatRoughness: 0.05,
  });
  const plateMat = new THREE.MeshStandardMaterial({
    map: textures.licensePlateTraffic,
    roughness: 0.3,
    metalness: 0.12,
  });

  // 1. Sculpted unified side-profile body WITH real wheel-arch cutouts!
  const bodyShape = new THREE.Shape();
  if (variant === 'sedan') {
    bodyShape.moveTo(-2.18, 0.34);
    bodyShape.quadraticCurveTo(-2.22, 0.56, -2.10, 0.72);
    bodyShape.quadraticCurveTo(-1.66, 0.84, -1.10, 0.89);
    bodyShape.quadraticCurveTo(-0.74, 1.24, -0.44, 1.42);
    bodyShape.quadraticCurveTo(0.16, 1.46, 0.70, 1.41);
    bodyShape.quadraticCurveTo(1.12, 1.22, 1.50, 0.90);
    bodyShape.quadraticCurveTo(1.94, 0.89, 2.14, 0.82);
    bodyShape.quadraticCurveTo(2.22, 0.62, 2.18, 0.36);
    bodyShape.lineTo(rearAxleZ + archR, 0.28);
    bodyShape.absarc(rearAxleZ, wheelR + 0.01, archR, 0, Math.PI, false);
    bodyShape.lineTo(frontAxleZ + archR, 0.26);
    bodyShape.absarc(frontAxleZ, wheelR + 0.01, archR, 0, Math.PI, false);
    bodyShape.lineTo(-2.10, 0.28);
    bodyShape.closePath();
  } else if (variant === 'suv') {
    bodyShape.moveTo(-2.24, 0.42);
    bodyShape.quadraticCurveTo(-2.28, 0.72, -2.14, 0.94);
    bodyShape.quadraticCurveTo(-1.68, 1.03, -1.12, 1.08);
    bodyShape.quadraticCurveTo(-0.82, 1.46, -0.52, 1.66);
    bodyShape.lineTo(1.42, 1.65);
    bodyShape.quadraticCurveTo(1.88, 1.62, 2.14, 1.12);
    bodyShape.quadraticCurveTo(2.26, 0.82, 2.24, 0.44);
    bodyShape.lineTo(rearAxleZ + archR, 0.36);
    bodyShape.absarc(rearAxleZ, wheelR + 0.02, archR, 0, Math.PI, false);
    bodyShape.lineTo(frontAxleZ + archR, 0.34);
    bodyShape.absarc(frontAxleZ, wheelR + 0.02, archR, 0, Math.PI, false);
    bodyShape.lineTo(-2.12, 0.36);
    bodyShape.closePath();
  } else if (variant === 'hatchback') {
    bodyShape.moveTo(-1.94, 0.33);
    bodyShape.quadraticCurveTo(-1.98, 0.56, -1.86, 0.74);
    bodyShape.quadraticCurveTo(-1.46, 0.84, -1.04, 0.90);
    bodyShape.quadraticCurveTo(-0.74, 1.24, -0.44, 1.43);
    bodyShape.lineTo(1.06, 1.42);
    bodyShape.quadraticCurveTo(1.52, 1.38, 1.84, 0.94);
    bodyShape.quadraticCurveTo(1.98, 0.68, 1.94, 0.36);
    bodyShape.lineTo(rearAxleZ + archR, 0.27);
    bodyShape.absarc(rearAxleZ, wheelR + 0.01, archR, 0, Math.PI, false);
    bodyShape.lineTo(frontAxleZ + archR, 0.25);
    bodyShape.absarc(frontAxleZ, wheelR + 0.01, archR, 0, Math.PI, false);
    bodyShape.lineTo(-1.86, 0.27);
    bodyShape.closePath();
  } else {
    // Modern commercial van (raked front windshield + sculpted hood + tall cargo box)
    bodyShape.moveTo(-2.50, 0.38);
    bodyShape.quadraticCurveTo(-2.56, 0.72, -2.42, 1.02);
    bodyShape.quadraticCurveTo(-2.12, 1.12, -1.86, 1.18);
    bodyShape.quadraticCurveTo(-1.60, 1.66, -1.24, 2.08);
    bodyShape.lineTo(2.30, 2.10);
    bodyShape.quadraticCurveTo(2.50, 2.08, 2.52, 1.76);
    bodyShape.lineTo(2.52, 0.42);
    bodyShape.lineTo(rearAxleZ + archR, 0.35);
    bodyShape.absarc(rearAxleZ, wheelR + 0.02, archR, 0, Math.PI, false);
    bodyShape.lineTo(frontAxleZ + archR, 0.33);
    bodyShape.absarc(frontAxleZ, wheelR + 0.02, archR, 0, Math.PI, false);
    bodyShape.lineTo(-2.38, 0.34);
    bodyShape.closePath();
  }

  const bodyGeo = new THREE.ExtrudeGeometry(bodyShape, {
    depth: width - 0.16,
    steps: 7,
    bevelEnabled: true,
    bevelThickness: 0.075,
    bevelSize: 0.055,
    bevelSegments: 3,
  });
  bodyGeo.translate(0, 0, -(width - 0.16) / 2);
  bodyGeo.rotateY(-Math.PI / 2);
  sculptBodyGeometry(bodyGeo, halfLen, {
    noseTaper: variant === 'van' ? 0.07 : 0.10,
    tailTaper: variant === 'van' ? 0.03 : 0.075,
    beltY: variant === 'suv' ? 1.04 : variant === 'van' ? 1.25 : 0.88,
    tumblehome: variant === 'van' ? 0.09 : variant === 'suv' ? 0.17 : 0.22,
    crownAmount: variant === 'van' ? 0.025 : 0.035,
    lowerPinch: 0.04,
  });
  const bodyMesh = new THREE.Mesh(bodyGeo, paintMat);
  bodyMesh.castShadow = true;
  bodyMesh.receiveShadow = true;
  root.add(bodyMesh);

  // Solid dark underbody floor pan
  const underPan = new THREE.Mesh(new THREE.BoxGeometry(width - 0.34, 0.10, length - 0.55), trimMat);
  underPan.position.set(0, wheelR - 0.03, 0);
  root.add(underPan);

  // Dark wheel-well tubs & fender arch cladding (SUV/Van use rugged dark cladding; Sedan/Hatch use body-matched)
  const archLipMat = variant === 'suv' || variant === 'van' ? trimMat : paintMat;
  addWheelArches(root, halfW - 0.03, frontAxleZ, rearAxleZ, wheelR + 0.015, archR, archLipMat);

  // 2. Sculpted Glazing (Windshield, Rear Glass, Side Windows & Gloss B-Pillars)
  if (variant === 'sedan') {
    const fGlass = new THREE.Mesh(new THREE.BoxGeometry(1.34, 0.68, 0.04), glassMat);
    fGlass.position.set(0, 1.18, -0.78);
    fGlass.rotation.x = -0.82;
    const rGlass = new THREE.Mesh(new THREE.BoxGeometry(1.32, 0.74, 0.04), glassMat);
    rGlass.position.set(0, 1.18, 1.09);
    rGlass.rotation.x = 0.88;
    root.add(fGlass, rGlass);

    for (const s of [-1, 1]) {
      const sGlass = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.40, 1.66), glassMat);
      sGlass.position.set(s * 0.77, 1.17, 0.12);
      sGlass.rotation.z = s * 0.22;
      const bPil = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.42, 0.10), pianoBlackMat);
      bPil.position.set(s * 0.78, 1.17, 0.14);
      bPil.rotation.z = s * 0.22;
      root.add(sGlass, bPil);
    }
  } else if (variant === 'suv') {
    const fGlass = new THREE.Mesh(new THREE.BoxGeometry(1.48, 0.68, 0.04), glassMat);
    fGlass.position.set(0, 1.38, -0.82);
    fGlass.rotation.x = -0.68;
    const rGlass = new THREE.Mesh(new THREE.BoxGeometry(1.44, 0.56, 0.04), glassMat);
    rGlass.position.set(0, 1.40, 1.92);
    rGlass.rotation.x = 0.44;
    // Roof spoiler & dual silver roof rails
    const spoiler = new THREE.Mesh(new THREE.BoxGeometry(1.46, 0.06, 0.20), pianoBlackMat);
    spoiler.position.set(0, 1.67, 1.64);
    root.add(fGlass, rGlass, spoiler);

    for (const s of [-1, 1]) {
      const sGlass = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.44, 2.38), glassMat);
      sGlass.position.set(s * 0.84, 1.37, 0.46);
      sGlass.rotation.z = s * 0.18;
      const bPil = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.46, 0.11), pianoBlackMat);
      bPil.position.set(s * 0.85, 1.37, 0.18);
      bPil.rotation.z = s * 0.18;
      const cPil = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.46, 0.12), pianoBlackMat);
      cPil.position.set(s * 0.85, 1.37, 1.05);
      cPil.rotation.z = s * 0.18;
      const rail = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.055, 1.72), chromeMat);
      rail.position.set(s * 0.62, 1.70, 0.44);
      root.add(sGlass, bPil, cPil, rail);
    }
  } else if (variant === 'hatchback') {
    const fGlass = new THREE.Mesh(new THREE.BoxGeometry(1.30, 0.64, 0.04), glassMat);
    fGlass.position.set(0, 1.18, -0.74);
    fGlass.rotation.x = -0.78;
    const rGlass = new THREE.Mesh(new THREE.BoxGeometry(1.26, 0.56, 0.04), glassMat);
    rGlass.position.set(0, 1.20, 1.64);
    rGlass.rotation.x = 0.54;
    const spoiler = new THREE.Mesh(new THREE.BoxGeometry(1.26, 0.05, 0.16), pianoBlackMat);
    spoiler.position.set(0, 1.45, 1.24);
    root.add(fGlass, rGlass, spoiler);

    for (const s of [-1, 1]) {
      const sGlass = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.39, 1.88), glassMat);
      sGlass.position.set(s * 0.74, 1.18, 0.28);
      sGlass.rotation.z = s * 0.20;
      const bPil = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.41, 0.10), pianoBlackMat);
      bPil.position.set(s * 0.75, 1.18, 0.16);
      bPil.rotation.z = s * 0.20;
      root.add(sGlass, bPil);
    }
  } else {
    // Van windshield + cab side windows + commercial dark side rub strips + rear door seam
    const fGlass = new THREE.Mesh(new THREE.BoxGeometry(1.70, 0.84, 0.05), glassMat);
    fGlass.position.set(0, 1.62, -1.62);
    fGlass.rotation.x = -0.52;
    root.add(fGlass);

    for (const s of [-1, 1]) {
      const cabGlass = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.66, 0.92), glassMat);
      cabGlass.position.set(s * 0.95, 1.56, -1.06);
      cabGlass.rotation.z = s * 0.08;
      // Commercial plastic side rub strip
      const rubStrip = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.14, 2.38), trimMat);
      rubStrip.position.set(s * 0.99, 0.62, 0.05);
      root.add(cabGlass, rubStrip);
    }
    // Rear double-door vertical seam + high-mount brake lamp
    const doorSeam = new THREE.Mesh(new THREE.BoxGeometry(0.025, 1.48, 0.03), trimMat);
    doorSeam.position.set(0, 1.26, halfLen + 0.02);
    root.add(doorSeam);
  }

  // 3. Front Grille, Bumpers, Side Mirrors, Door Handles & Stamped License Plates
  const grilleY = variant === 'suv' ? 0.72 : variant === 'van' ? 0.82 : 0.58;
  const grilleW = variant === 'van' ? 1.16 : 0.86;
  const grilleH = variant === 'van' ? 0.28 : 0.22;
  const grille = new THREE.Mesh(new THREE.BoxGeometry(grilleW, grilleH, 0.06), grilleMat);
  grille.position.set(0, grilleY, -halfLen - 0.01);
  const grilleBar = new THREE.Mesh(new THREE.BoxGeometry(grilleW + 0.04, 0.028, 0.075), chromeMat);
  grilleBar.position.set(0, grilleY + grilleH * 0.32, -halfLen - 0.015);
  root.add(grille, grilleBar);

  // Lower bumpers
  const bumpY = variant === 'suv' || variant === 'van' ? 0.42 : 0.34;
  const fBump = new THREE.Mesh(new THREE.BoxGeometry(width - 0.18, 0.14, 0.12), trimMat);
  fBump.position.set(0, bumpY, -halfLen + 0.02);
  const rBump = new THREE.Mesh(new THREE.BoxGeometry(width - 0.16, 0.16, 0.12), trimMat);
  rBump.position.set(0, bumpY + 0.02, halfLen - 0.02);
  root.add(fBump, rBump);

  // Front & rear stamped license plates
  const fPlate = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.105, 0.025), plateMat);
  fPlate.position.set(0, bumpY + 0.07, -halfLen - 0.035);
  const rPlate = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.105, 0.025), plateMat);
  rPlate.position.set(0, bumpY + 0.22, halfLen + 0.035);
  root.add(fPlate, rPlate);

  // Wing mirrors & door handles
  const mirrorY = variant === 'van' ? 1.34 : variant === 'suv' ? 1.10 : 0.94;
  const mirrorZ = variant === 'van' ? -1.42 : -0.62;
  const handleY = variant === 'van' ? 0.98 : variant === 'suv' ? 0.94 : 0.80;
  for (const s of [-1, 1]) {
    const stalk = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.04, 0.06), trimMat);
    stalk.position.set(s * (halfW - 0.04), mirrorY, mirrorZ);
    const cap = new THREE.Mesh(
      new THREE.BoxGeometry(variant === 'van' ? 0.14 : 0.16, variant === 'van' ? 0.22 : 0.095, 0.11),
      variant === 'van' ? trimMat : paintMat
    );
    cap.position.set(s * (halfW + 0.06), mirrorY + 0.02, mirrorZ + 0.02);
    root.add(stalk, cap);

    const handle = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.032, 0.14), variant === 'van' ? trimMat : chromeMat);
    handle.position.set(s * (halfW - 0.015), handleY, -0.08);
    root.add(handle);
  }

  // 4. Multi-part Headlights, Tail/Brake Clusters & Amber Left/Right Turn Signals (Piscas)
  const headlightMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    emissive: 0xfff5d6,
    emissiveIntensity: 0.75,
    roughness: 0.1,
  });
  const brakeLightMat = new THREE.MeshStandardMaterial({
    color: 0x7f1d1d,
    emissive: 0xef4444,
    emissiveIntensity: 0.45,
    roughness: 0.18,
  });
  const { leftBlinkerMat, rightBlinkerMat, attachHalo, setBlinkers } = createVehicleBlinkerSystem();

  const hlY = variant === 'suv' ? 0.84 : variant === 'van' ? 0.88 : 0.67;
  const tlY = variant === 'suv' ? 0.92 : variant === 'van' ? 1.02 : 0.72;
  for (const s of [-1, 1] as const) {
    const blinkerMat = s < 0 ? leftBlinkerMat : rightBlinkerMat;

    // Smoked headlight housing + bright inner LED bar + wrap-around high-visibility amber front turn signal
    const hlBox = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.135, 0.08), pianoBlackMat);
    hlBox.position.set(s * (width * 0.34), hlY, -halfLen + 0.01);
    hlBox.rotation.y = -s * 0.14;
    const hlLens = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.075, 0.05), headlightMat);
    hlLens.position.set(s * (width * 0.29), hlY, -halfLen - 0.02);
    hlLens.rotation.y = -s * 0.14;
    const frontBlinker = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.08, 0.07), blinkerMat);
    frontBlinker.position.set(s * (width * 0.445), hlY, -halfLen + 0.015);
    frontBlinker.rotation.y = -s * 0.30;
    root.add(hlBox, hlLens, frontBlinker);
    attachHalo(root, s, s * (width * 0.455), hlY, -halfLen - 0.01, 0.26);

    // Side-mirror LED amber repeater strip (clearly visible at 90° in intersections & roundabouts)
    const mirrorRepeater = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.028, 0.11), blinkerMat);
    mirrorRepeater.position.set(s * (halfW + 0.132), mirrorY + 0.02, mirrorZ - 0.01);
    root.add(mirrorRepeater);
    attachHalo(root, s, s * (halfW + 0.145), mirrorY + 0.02, mirrorZ - 0.01, 0.16);

    // Smoked taillight housing + red LED brake strip + flush high-visibility amber rear turn signal
    const tlBox = new THREE.Mesh(
      new THREE.BoxGeometry(variant === 'van' ? 0.18 : 0.40, variant === 'van' ? 0.40 : 0.135, 0.08),
      pianoBlackMat
    );
    tlBox.position.set(s * (width * (variant === 'van' ? 0.42 : 0.33)), tlY, halfLen - 0.01);
    const tlLens = new THREE.Mesh(
      new THREE.BoxGeometry(variant === 'van' ? 0.11 : 0.23, variant === 'van' ? 0.22 : 0.08, 0.05),
      brakeLightMat
    );
    tlLens.position.set(
      s * (width * (variant === 'van' ? 0.42 : 0.27)),
      variant === 'van' ? tlY + 0.06 : tlY,
      halfLen + 0.02
    );
    const rearBlinker = new THREE.Mesh(
      new THREE.BoxGeometry(variant === 'van' ? 0.13 : 0.14, variant === 'van' ? 0.12 : 0.082, 0.07),
      blinkerMat
    );
    const rearBlinkX = s * (width * (variant === 'van' ? 0.43 : 0.435));
    const rearBlinkY = variant === 'van' ? tlY - 0.12 : tlY;
    rearBlinker.position.set(rearBlinkX, rearBlinkY, halfLen + 0.02);
    root.add(tlBox, tlLens, rearBlinker);
    attachHalo(root, s, rearBlinkX, rearBlinkY, halfLen + 0.035, 0.28);
  }

  // 5. 4 Sculpted Curved Wheels
  const wheelSpinMeshes: THREE.Group[] = [];
  const wheelX = halfW - 0.06;
  for (const sx of [-1, 1]) {
    for (const az of [frontAxleZ, rearAxleZ]) {
      const w = createWheelAssembly(wheelR, variant === 'suv' ? 0.25 : 0.22, specs.wheelStyle);
      w.position.set(sx * wheelX, wheelR, az);
      root.add(w);
      wheelSpinMeshes.push(w);
    }
  }

  return {
    root,
    wheelSpinMeshes,
    brakeLightMat,
    leftBlinkerMat,
    rightBlinkerMat,
    setBlinkers,
    headlightMat,
    length,
    width,
    bodyMesh,
    paintHex: colorHex,
    frontBumper: fBump,
    rearBumper: rBump,
  };
}

function buildMotorcycle(colorHex: number): TrafficCarRig {
  const root = new THREE.Group();
  const wheelSpinMeshes: THREE.Group[] = [];

  const paintMat = new THREE.MeshPhysicalMaterial({
    color: colorHex,
    metalness: 0.65,
    roughness: 0.2,
    clearcoat: 0.95,
  });
  const frameMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.4, metalness: 0.78 });
  const chromeMat = new THREE.MeshStandardMaterial({ color: 0xdbe4ef, roughness: 0.16, metalness: 0.94 });
  const seatMat = new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.82, metalness: 0.05 });
  const jacketMat = new THREE.MeshStandardMaterial({ color: 0x1f2937, roughness: 0.78 });
  const jeansMat = new THREE.MeshStandardMaterial({ color: 0x1e3a5f, roughness: 0.85 });
  const helmetMat = new THREE.MeshPhysicalMaterial({
    color: colorHex === 0xe5e9f0 ? 0x0f172a : 0xf1f5f9,
    roughness: 0.18,
    metalness: 0.25,
    clearcoat: 1.0,
  });
  const visorMat = new THREE.MeshStandardMaterial({ color: 0x090d16, roughness: 0.1, metalness: 0.85 });
  const headlightMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    emissive: 0xfff4d6,
    emissiveIntensity: 2.0,
  });
  const brakeLightMat = new THREE.MeshStandardMaterial({
    color: 0xef4444,
    emissive: 0xdc2626,
    emissiveIntensity: 0.45,
  });
  const { leftBlinkerMat, rightBlinkerMat, attachHalo, setBlinkers } = createVehicleBlinkerSystem();

  // 2 slim motorcycle wheels
  const wheelR = 0.32;
  for (const az of [-0.74, 0.72]) {
    const w = createWheelAssembly(wheelR, 0.13, 'sport');
    w.position.set(0, wheelR, az);
    root.add(w);
    wheelSpinMeshes.push(w);
  }

  // Chassis, engine block, chrome exhaust
  const engine = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.34, 0.62), frameMat);
  engine.position.set(0, 0.46, 0.02);
  engine.castShadow = true;
  const exhaust = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.055, 0.82, 10), chromeMat);
  exhaust.rotation.x = Math.PI / 2 - 0.12;
  exhaust.position.set(0.21, 0.38, 0.38);

  // Sculpted fuel tank & front fairing
  const tank = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.24, 0.56), paintMat);
  tank.position.set(0, 0.78, -0.2);
  tank.rotation.x = 0.16;
  tank.castShadow = true;

  const fairing = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.42, 0.38), paintMat);
  fairing.position.set(0, 0.86, -0.62);
  fairing.rotation.x = -0.28;
  fairing.castShadow = true;

  const windscreen = new THREE.Mesh(new THREE.BoxGeometry(0.30, 0.22, 0.04), visorMat);
  windscreen.position.set(0, 1.12, -0.62);
  windscreen.rotation.x = -0.58;

  // Front forks & handlebars
  for (const s of [-1, 1]) {
    const fork = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.022, 0.68, 8), chromeMat);
    fork.position.set(s * 0.11, 0.62, -0.66);
    fork.rotation.x = -0.34;
    root.add(fork);
  }
  const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.68, 8), frameMat);
  bar.rotation.z = Math.PI / 2;
  bar.position.set(0, 0.98, -0.52);

  // Seat, tail fairing & LED lights
  const seat = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.11, 0.62), seatMat);
  seat.position.set(0, 0.76, 0.32);
  const tail = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.14, 0.48), paintMat);
  tail.position.set(0, 0.72, 0.68);
  tail.rotation.x = 0.22;

  const headLight = new THREE.Mesh(new THREE.BoxGeometry(0.20, 0.11, 0.06), headlightMat);
  headLight.position.set(0, 0.86, -0.82);
  const tailLight = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.07, 0.06), brakeLightMat);
  tailLight.position.set(0, 0.78, 0.94);

  // Motorcycle front & rear stalk amber LED turn signals + subtle halos
  for (const s of [-1, 1] as const) {
    const bm = s < 0 ? leftBlinkerMat : rightBlinkerMat;
    const fInd = new THREE.Mesh(new THREE.BoxGeometry(0.095, 0.052, 0.06), bm);
    fInd.position.set(s * 0.26, 0.86, -0.74);
    const rInd = new THREE.Mesh(new THREE.BoxGeometry(0.095, 0.052, 0.06), bm);
    rInd.position.set(s * 0.21, 0.77, 0.92);
    root.add(fInd, rInd);
    attachHalo(root, s, s * 0.27, 0.86, -0.75, 0.20);
    attachHalo(root, s, s * 0.21, 0.77, 0.94, 0.22);
  }

  // Rider with helmet
  const rider = new THREE.Group();
  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.52, 0.24), jacketMat);
  torso.position.set(0, 1.12, 0.18);
  torso.rotation.x = -0.34;
  torso.castShadow = true;

  const helmet = new THREE.Mesh(new THREE.SphereGeometry(0.155, 16, 14), helmetMat);
  helmet.position.set(0, 1.48, 0.04);
  helmet.castShadow = true;
  const visor = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.09, 0.12), visorMat);
  visor.position.set(0, 1.47, -0.07);

  for (const s of [-1, 1]) {
    const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.042, 0.54, 8), jacketMat);
    arm.position.set(s * 0.22, 1.12, -0.18);
    arm.rotation.x = Math.PI / 2 - 0.35;
    arm.rotation.z = s * 0.16;
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.055, 0.56, 8), jeansMat);
    leg.position.set(s * 0.19, 0.66, 0.16);
    leg.rotation.x = 0.45;
    rider.add(arm, leg);
  }
  rider.add(torso, helmet, visor);

  root.add(engine, exhaust, tank, fairing, windscreen, bar, seat, tail, headLight, tailLight, rider);
  return {
    root,
    wheelSpinMeshes,
    brakeLightMat,
    leftBlinkerMat,
    rightBlinkerMat,
    setBlinkers,
    headlightMat,
    length: 2.15,
    width: 0.86,
  };
}

function buildBicycle(colorHex: number): TrafficCarRig {
  const root = new THREE.Group();
  const wheelSpinMeshes: THREE.Group[] = [];

  const frameMat = new THREE.MeshStandardMaterial({ color: colorHex, roughness: 0.3, metalness: 0.65 });
  const darkMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.6, metalness: 0.5 });
  const hiVisMat = new THREE.MeshStandardMaterial({
    color: 0xd9f99d,
    emissive: 0x84cc16,
    emissiveIntensity: 0.32,
    roughness: 0.72,
  });
  const shortsMat = new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.85 });
  const skinMat = new THREE.MeshStandardMaterial({ color: 0x8d5524, roughness: 0.7 });
  const helmetMat = new THREE.MeshStandardMaterial({ color: 0x0ea5e9, roughness: 0.35 });
  const brakeLightMat = new THREE.MeshStandardMaterial({
    color: 0xef4444,
    emissive: 0xef4444,
    emissiveIntensity: 0.9,
  });

  // 2 thin 700c spoked wheels
  const wheelR = 0.34;
  for (const az of [-0.56, 0.56]) {
    const w = new THREE.Group();
    const tire = new THREE.Mesh(new THREE.TorusGeometry(wheelR, 0.028, 8, 22), darkMat);
    tire.rotation.y = Math.PI / 2;
    tire.castShadow = true;
    const rim = new THREE.Mesh(new THREE.TorusGeometry(wheelR - 0.028, 0.012, 6, 20), frameMat);
    rim.rotation.y = Math.PI / 2;
    w.add(tire, rim);
    for (let k = 0; k < 4; k++) {
      const spoke = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.006, wheelR * 1.9, 4), darkMat);
      spoke.rotation.x = (k / 4) * Math.PI;
      w.add(spoke);
    }
    w.position.set(0, wheelR, az);
    root.add(w);
    wheelSpinMeshes.push(w);
  }

  // Tubular diamond frame
  const topTube = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.62, 6), frameMat);
  topTube.rotation.x = Math.PI / 2 - 0.08;
  topTube.position.set(0, 0.76, -0.04);
  const downTube = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.72, 6), frameMat);
  downTube.rotation.x = Math.PI / 2 + 0.62;
  downTube.position.set(0, 0.56, -0.18);
  const seatTube = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.64, 6), frameMat);
  seatTube.rotation.x = -0.22;
  seatTube.position.set(0, 0.64, 0.16);
  const fork = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.64, 6), frameMat);
  fork.rotation.x = -0.3;
  fork.position.set(0, 0.62, -0.48);

  const handlebar = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.52, 6), darkMat);
  handlebar.rotation.z = Math.PI / 2;
  handlebar.position.set(0, 0.94, -0.44);
  const saddle = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.05, 0.24), darkMat);
  saddle.position.set(0, 0.94, 0.24);
  const rearReflector = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.06, 0.04), brakeLightMat);
  rearReflector.position.set(0, 0.84, 0.42);

  // Cyclist in high-visibility safety vest & helmet
  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.48, 0.2), hiVisMat);
  torso.position.set(0, 1.24, 0.08);
  torso.rotation.x = -0.45;
  torso.castShadow = true;

  const head = new THREE.Mesh(new THREE.SphereGeometry(0.115, 12, 12), skinMat);
  head.position.set(0, 1.54, -0.08);
  const helmet = new THREE.Mesh(
    new THREE.SphereGeometry(0.128, 12, 10, 0, Math.PI * 2, 0, Math.PI * 0.6),
    helmetMat
  );
  helmet.position.set(0, 1.57, -0.08);

  for (const s of [-1, 1]) {
    const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.032, 0.48, 6), hiVisMat);
    arm.position.set(s * 0.18, 1.15, -0.22);
    arm.rotation.x = Math.PI / 2 - 0.55;
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.04, 0.56, 6), shortsMat);
    leg.position.set(s * 0.12, 0.68, 0.12 + s * 0.06);
    leg.rotation.x = s * 0.22;
    root.add(arm, leg);
  }

  const headlightMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    emissive: 0xfff4d6,
    emissiveIntensity: 0.4,
  });
  const frontLamp = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.05, 0.06), headlightMat);
  frontLamp.position.set(0, 0.94, -0.5);
  const { leftBlinkerMat, rightBlinkerMat, setBlinkers } = createVehicleBlinkerSystem();

  root.add(topTube, downTube, seatTube, fork, handlebar, saddle, rearReflector, frontLamp, torso, head, helmet);
  return {
    root,
    wheelSpinMeshes,
    brakeLightMat,
    leftBlinkerMat,
    rightBlinkerMat,
    setBlinkers,
    headlightMat,
    length: 1.82,
    width: 0.68,
  };
}

function buildCityBus(textures: ProceduralTexturePack, accentHex: number): TrafficCarRig {
  const root = new THREE.Group();
  const wheelSpinMeshes: THREE.Group[] = [];
  const length = 10.2;
  const width = 2.46;
  const height = 2.95;

  const bodyMat = new THREE.MeshPhysicalMaterial({
    color: 0xf1f5f9,
    roughness: 0.26,
    metalness: 0.2,
    clearcoat: 0.85,
  });
  const liveryMat = new THREE.MeshPhysicalMaterial({
    color: accentHex,
    roughness: 0.28,
    metalness: 0.35,
    clearcoat: 0.85,
  });
  const glassMat = new THREE.MeshPhysicalMaterial({
    color: 0x0f172a,
    roughness: 0.08,
    metalness: 0.2,
    clearcoat: 1.0,
  });
  const trimMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.55, metalness: 0.3 });
  const ledAmberMat = new THREE.MeshStandardMaterial({
    color: 0xfbbf24,
    emissive: 0xf59e0b,
    emissiveIntensity: 1.6,
  });
  const headlightMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    emissive: 0xfff4d6,
    emissiveIntensity: 0.95,
  });
  const brakeLightMat = new THREE.MeshStandardMaterial({
    color: 0xef4444,
    emissive: 0xdc2626,
    emissiveIntensity: 0.45,
  });
  const { leftBlinkerMat, rightBlinkerMat, attachHalo, setBlinkers } = createVehicleBlinkerSystem();

  // Main upper bus hull + colored lower transit skirt
  const lowerHull = new THREE.Mesh(new THREE.BoxGeometry(width, 1.05, length), liveryMat);
  lowerHull.position.set(0, 0.92, 0);
  lowerHull.castShadow = true;
  lowerHull.receiveShadow = true;

  const upperHull = new THREE.Mesh(new THREE.BoxGeometry(width - 0.04, 1.65, length - 0.12), bodyMat);
  upperHull.position.set(0, 2.22, 0.02);
  upperHull.castShadow = true;
  upperHull.receiveShadow = true;

  // Continuous tinted side windows & panoramic windshield
  const sideWindows = new THREE.Mesh(new THREE.BoxGeometry(width + 0.02, 1.02, length - 0.9), glassMat);
  sideWindows.position.set(0, 2.06, 0.08);
  const windshield = new THREE.Mesh(new THREE.BoxGeometry(width - 0.18, 1.38, 0.08), glassMat);
  windshield.position.set(0, 1.88, -length / 2 - 0.01);
  windshield.rotation.x = 0.06;

  // Front LED route destination display
  const routeSign = new THREE.Mesh(new THREE.BoxGeometry(1.45, 0.24, 0.06), trimMat);
  routeSign.position.set(0, 2.74, -length / 2 - 0.01);
  const routeLed = new THREE.Mesh(new THREE.BoxGeometry(1.24, 0.12, 0.04), ledAmberMat);
  routeLed.position.set(0, 2.74, -length / 2 - 0.03);

  // Dual rooftop air-conditioning pods
  for (const zPod of [-2.1, 1.9]) {
    const ac = new THREE.Mesh(new THREE.BoxGeometry(1.56, 0.26, 2.2), bodyMat);
    ac.position.set(0, height + 0.18, zPod);
    root.add(ac);
  }

  // Front/rear bumpers & license plates
  const frontBumper = new THREE.Mesh(new THREE.BoxGeometry(width + 0.04, 0.34, 0.24), trimMat);
  frontBumper.position.set(0, 0.56, -length / 2 - 0.04);
  const rearBumper = new THREE.Mesh(new THREE.BoxGeometry(width + 0.04, 0.34, 0.24), trimMat);
  rearBumper.position.set(0, 0.56, length / 2 + 0.04);

  const plateMat = new THREE.MeshStandardMaterial({ map: textures.licensePlateTraffic, roughness: 0.4 });
  const plateGeo = new THREE.PlaneGeometry(0.56, 0.14);
  const fPlate = new THREE.Mesh(plateGeo, plateMat);
  fPlate.rotation.y = Math.PI;
  fPlate.position.set(0, 0.56, -length / 2 - 0.17);
  const rPlate = new THREE.Mesh(plateGeo, plateMat);
  rPlate.position.set(0, 0.62, length / 2 + 0.17);

  // Headlights, vertical rear tail/brake lights, high-visibility amber LED turn signals & side repeaters
  for (const s of [-1, 1] as const) {
    const bm = s < 0 ? leftBlinkerMat : rightBlinkerMat;
    const hl = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.16, 0.06), headlightMat);
    hl.position.set(s * 0.84, 0.88, -length / 2 - 0.02);
    const fBlink = new THREE.Mesh(new THREE.BoxGeometry(0.19, 0.16, 0.08), bm);
    fBlink.position.set(s * 1.13, 0.88, -length / 2 - 0.01);
    const sideBlink = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.10, 0.20), bm);
    sideBlink.position.set(s * (width / 2 + 0.015), 1.04, -length / 2 + 1.35);
    const tl = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.36, 0.06), brakeLightMat);
    tl.position.set(s * 1.04, 1.24, length / 2 + 0.02);
    const rBlink = new THREE.Mesh(new THREE.BoxGeometry(0.20, 0.17, 0.08), bm);
    rBlink.position.set(s * 1.06, 0.88, length / 2 + 0.025);
    const rUpperBlink = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.12, 0.07), bm);
    rUpperBlink.position.set(s * 1.06, 2.58, length / 2 + 0.02);
    const mirror = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.34, 0.10), trimMat);
    mirror.position.set(s * (width / 2 + 0.18), 1.92, -length / 2 - 0.18);
    root.add(hl, fBlink, sideBlink, tl, rBlink, rUpperBlink, mirror);
    attachHalo(root, s, s * 1.14, 0.88, -length / 2 - 0.02, 0.36);
    attachHalo(root, s, s * (width / 2 + 0.04), 1.04, -length / 2 + 1.35, 0.24);
    attachHalo(root, s, s * 1.07, 0.88, length / 2 + 0.04, 0.38);
    attachHalo(root, s, s * 1.07, 2.58, length / 2 + 0.04, 0.30);
  }

  // 4 heavy transit wheels
  const wheelR = 0.48;
  for (const sx of [-1, 1]) {
    for (const az of [-3.1, 3.0]) {
      const w = createWheelAssembly(wheelR, 0.3, 'steel');
      w.position.set(sx * (width / 2 - 0.08), wheelR, az);
      root.add(w);
      wheelSpinMeshes.push(w);
    }
  }

  root.add(
    lowerHull,
    upperHull,
    sideWindows,
    windshield,
    routeSign,
    routeLed,
    frontBumper,
    rearBumper,
    fPlate,
    rPlate
  );
  return {
    root,
    wheelSpinMeshes,
    brakeLightMat,
    leftBlinkerMat,
    rightBlinkerMat,
    setBlinkers,
    headlightMat,
    length,
    width,
  };
}

function buildCargoTruck(textures: ProceduralTexturePack, cabColorHex: number): TrafficCarRig {
  const root = new THREE.Group();
  const wheelSpinMeshes: THREE.Group[] = [];
  const length = 8.4;
  const width = 2.42;

  const cabMat = new THREE.MeshPhysicalMaterial({
    color: cabColorHex,
    roughness: 0.25,
    metalness: 0.45,
    clearcoat: 0.88,
  });
  const boxMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.52, metalness: 0.18 });
  const stripeMat = new THREE.MeshStandardMaterial({ color: cabColorHex, roughness: 0.45 });
  const chassisMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.65, metalness: 0.55 });
  const glassMat = new THREE.MeshPhysicalMaterial({ color: 0x0f172a, roughness: 0.08, clearcoat: 1.0 });
  const headlightMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    emissive: 0xfff4d6,
    emissiveIntensity: 0.95,
  });
  const amberMat = new THREE.MeshStandardMaterial({
    color: 0xf59e0b,
    emissive: 0xf59e0b,
    emissiveIntensity: 1.1,
  });
  const brakeLightMat = new THREE.MeshStandardMaterial({
    color: 0xef4444,
    emissive: 0xdc2626,
    emissiveIntensity: 0.45,
  });
  const { leftBlinkerMat, rightBlinkerMat, attachHalo, setBlinkers } = createVehicleBlinkerSystem();

  // Heavy steel ladder chassis & fuel tank
  const chassis = new THREE.Mesh(new THREE.BoxGeometry(1.72, 0.34, length - 0.4), chassisMat);
  chassis.position.set(0, 0.62, 0.1);
  const fuelTank = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 1.35, 10), chassisMat);
  fuelTank.rotation.x = Math.PI / 2;
  fuelTank.position.set(0.95, 0.62, -0.45);

  // Forward cab-over cabin + aerodynamic roof deflector
  const cab = new THREE.Mesh(new THREE.BoxGeometry(2.28, 2.05, 2.15), cabMat);
  cab.position.set(0, 1.72, -3.05);
  cab.castShadow = true;
  cab.receiveShadow = true;

  const cabWindshield = new THREE.Mesh(new THREE.BoxGeometry(2.08, 0.88, 0.08), glassMat);
  cabWindshield.position.set(0, 2.12, -4.12);
  const grille = new THREE.Mesh(new THREE.BoxGeometry(1.72, 0.62, 0.08), chassisMat);
  grille.position.set(0, 1.24, -4.13);
  const deflector = new THREE.Mesh(new THREE.BoxGeometry(2.14, 0.48, 1.25), cabMat);
  deflector.position.set(0, 2.94, -2.75);
  deflector.rotation.x = 0.24;

  // Large commercial cargo container box with colored logistics stripe
  const cargoBox = new THREE.Mesh(new THREE.BoxGeometry(width, 2.48, 5.95), boxMat);
  cargoBox.position.set(0, 2.22, 1.2);
  cargoBox.castShadow = true;
  cargoBox.receiveShadow = true;

  const sideStripe = new THREE.Mesh(new THREE.BoxGeometry(width + 0.03, 0.34, 5.75), stripeMat);
  sideStripe.position.set(0, 2.24, 1.2);

  // Front & rear bumpers, lights, roof markers & plates
  const frontBumper = new THREE.Mesh(new THREE.BoxGeometry(2.34, 0.36, 0.28), chassisMat);
  frontBumper.position.set(0, 0.66, -4.16);
  const rearGuard = new THREE.Mesh(new THREE.BoxGeometry(2.26, 0.24, 0.2), chassisMat);
  rearGuard.position.set(0, 0.56, 4.18);

  const plateMat = new THREE.MeshStandardMaterial({ map: textures.licensePlateTraffic, roughness: 0.4 });
  const rPlate = new THREE.Mesh(new THREE.PlaneGeometry(0.56, 0.14), plateMat);
  rPlate.position.set(0, 0.86, 4.2);

  for (const s of [-1, 1] as const) {
    const bm = s < 0 ? leftBlinkerMat : rightBlinkerMat;
    const hl = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.18, 0.06), headlightMat);
    hl.position.set(s * 0.78, 0.92, -4.16);
    const fBlink = new THREE.Mesh(new THREE.BoxGeometry(0.19, 0.17, 0.08), bm);
    fBlink.position.set(s * 1.05, 0.92, -4.15);
    const sideBlink = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.10, 0.18), bm);
    sideBlink.position.set(s * 1.15, 1.08, -2.95);
    const marker = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.08, 0.06), amberMat);
    marker.position.set(s * 0.96, 2.68, -4.14);
    const tl = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.16, 0.06), brakeLightMat);
    tl.position.set(s * 0.80, 0.82, 4.21);
    const rBlink = new THREE.Mesh(new THREE.BoxGeometry(0.20, 0.17, 0.08), bm);
    rBlink.position.set(s * 1.08, 0.82, 4.21);
    const mirror = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.38, 0.1), chassisMat);
    mirror.position.set(s * 1.28, 2.02, -3.95);
    root.add(hl, fBlink, sideBlink, marker, tl, rBlink, mirror);
    attachHalo(root, s, s * 1.07, 0.92, -4.17, 0.36);
    attachHalo(root, s, s * 1.17, 1.08, -2.95, 0.24);
    attachHalo(root, s, s * 1.09, 0.82, 4.23, 0.38);
  }

  // 6 heavy commercial wheels (front steer + twin rear axles)
  const wheelR = 0.46;
  for (const sx of [-1, 1]) {
    for (const az of [-2.85, 1.65, 2.85]) {
      const w = createWheelAssembly(wheelR, 0.28, 'steel');
      w.position.set(sx * (width / 2 - 0.1), wheelR, az);
      root.add(w);
      wheelSpinMeshes.push(w);
    }
  }

  root.add(
    chassis,
    fuelTank,
    cab,
    cabWindshield,
    grille,
    deflector,
    cargoBox,
    sideStripe,
    frontBumper,
    rearGuard,
    rPlate
  );
  return {
    root,
    wheelSpinMeshes,
    brakeLightMat,
    leftBlinkerMat,
    rightBlinkerMat,
    setBlinkers,
    headlightMat,
    length,
    width,
  };
}

export type UrbanBuildingArchetype =
  | 'colonial_terracotta'
  | 'modern_glass'
  | 'balcony_apartments'
  | 'stepped_corner'
  | 'townhouse_row'
  | 'civic_plaza';

/**
 * Merges an array of BufferGeometries (normalizing to non-indexed position/normal/uv)
 * into a single InstancedMesh-ready BufferGeometry.
 */
function mergeBufferGeometries(geos: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const normalized: THREE.BufferGeometry[] = [];
  let totalVerts = 0;

  for (const raw of geos) {
    const g = raw.index ? raw.toNonIndexed() : raw.clone();
    if (!g.getAttribute('normal')) {
      g.computeVertexNormals();
    }
    const posAttr = g.getAttribute('position');
    if (!posAttr) {
      g.dispose();
      continue;
    }
    if (!g.getAttribute('uv')) {
      const dummyUv = new Float32Array(posAttr.count * 2);
      g.setAttribute('uv', new THREE.BufferAttribute(dummyUv, 2));
    }
    totalVerts += posAttr.count;
    normalized.push(g);
  }

  const positions = new Float32Array(totalVerts * 3);
  const normals = new Float32Array(totalVerts * 3);
  const uvs = new Float32Array(totalVerts * 2);

  let offset = 0;
  for (const g of normalized) {
    const pos = g.getAttribute('position');
    const norm = g.getAttribute('normal');
    const uv = g.getAttribute('uv');
    const count = pos.count;

    for (let i = 0; i < count; i++) {
      const i3 = (offset + i) * 3;
      const i2 = (offset + i) * 2;
      const px = pos.getX(i);
      const py = pos.getY(i);
      const pz = pos.getZ(i);
      positions[i3] = Number.isFinite(px) ? px : 0;
      positions[i3 + 1] = Number.isFinite(py) ? py : 0;
      positions[i3 + 2] = Number.isFinite(pz) ? pz : 0;
      const nx = norm.getX(i);
      const ny = norm.getY(i);
      const nz = norm.getZ(i);
      normals[i3] = Number.isFinite(nx) ? nx : 0;
      normals[i3 + 1] = Number.isFinite(ny) ? ny : 1;
      normals[i3 + 2] = Number.isFinite(nz) ? nz : 0;
      uvs[i2] = Number.isFinite(uv.getX(i)) ? uv.getX(i) : 0;
      uvs[i2 + 1] = Number.isFinite(uv.getY(i)) ? uv.getY(i) : 0;
    }
    offset += count;
    g.dispose();
  }

  const merged = new THREE.BufferGeometry();
  merged.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  merged.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
  merged.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  merged.computeBoundingSphere();
  return merged;
}

/**
 * Generates high-detail InstancedMesh-ready geometries for a realistic broadleaf street tree:
 * - `trunkGeo`: flared root base, organic leaning trunk, 5 forked primary limbs + 3 secondary limbs.
 * - `canopyGeo`: 26 intersecting tilted botanical leaf-cluster cards with radially bent normals
 *   so sunlight wraps organically across the crown without flat-card lighting artifacts.
 */
export function createBroadleafTreeGeometries(): {
  trunkGeo: THREE.BufferGeometry;
  canopyGeo: THREE.BufferGeometry;
} {
  const trunkParts: THREE.BufferGeometry[] = [];

  // 1. Flared root collar grounded at y = 0
  const rootFlare = new THREE.CylinderGeometry(0.24, 0.42, 0.72, 9);
  rootFlare.translate(0, 0.36, 0);
  trunkParts.push(rootFlare);

  // 2. Main tapered trunk with subtle organic curve
  const lowerTrunk = new THREE.CylinderGeometry(0.19, 0.25, 1.85, 9);
  lowerTrunk.rotateZ(0.035);
  lowerTrunk.translate(0.03, 1.55, 0);
  trunkParts.push(lowerTrunk);

  const upperTrunk = new THREE.CylinderGeometry(0.14, 0.19, 1.35, 8);
  upperTrunk.rotateZ(-0.045);
  upperTrunk.rotateX(0.03);
  upperTrunk.translate(0.03, 3.02, 0.02);
  trunkParts.push(upperTrunk);

  // 3. Five diverging primary limbs + secondary forks reaching into the crown
  const limbSpecs = [
    { yaw: 0.2, tilt: 0.68, len: 1.95, y: 2.85, rTop: 0.045, rBot: 0.11 },
    { yaw: 1.48, tilt: 0.62, len: 1.85, y: 3.05, rTop: 0.04, rBot: 0.105 },
    { yaw: 2.75, tilt: 0.72, len: 1.9, y: 2.9, rTop: 0.045, rBot: 0.11 },
    { yaw: 4.02, tilt: 0.64, len: 1.8, y: 3.12, rTop: 0.04, rBot: 0.1 },
    { yaw: 5.25, tilt: 0.54, len: 1.75, y: 3.28, rTop: 0.038, rBot: 0.095 },
  ];

  const branchTips: THREE.Vector3[] = [];
  const qYaw = new THREE.Quaternion();
  const qTilt = new THREE.Quaternion();
  const mLimb = new THREE.Matrix4();
  const upVec = new THREE.Vector3(0, 1, 0);
  const zAxis = new THREE.Vector3(0, 0, 1);

  for (const spec of limbSpecs) {
    const limb = new THREE.CylinderGeometry(spec.rTop, spec.rBot, spec.len, 6);
    limb.translate(0, spec.len / 2, 0);
    qYaw.setFromAxisAngle(upVec, spec.yaw);
    qTilt.setFromAxisAngle(zAxis, spec.tilt);
    qYaw.multiply(qTilt);
    mLimb.compose(new THREE.Vector3(0, spec.y, 0), qYaw, new THREE.Vector3(1, 1, 1));
    limb.applyMatrix4(mLimb);
    trunkParts.push(limb);

    const tip = new THREE.Vector3(0, spec.len, 0).applyMatrix4(mLimb);
    branchTips.push(tip);

    // Secondary forked sub-branch off the upper half of each primary limb
    const subLen = spec.len * 0.56;
    const sub = new THREE.CylinderGeometry(0.025, 0.055, subLen, 5);
    sub.translate(0, subLen / 2, 0);
    const subBase = new THREE.Vector3(0, spec.len * 0.58, 0).applyMatrix4(mLimb);
    const qSubYaw = new THREE.Quaternion().setFromAxisAngle(upVec, spec.yaw + 0.55);
    const qSubTilt = new THREE.Quaternion().setFromAxisAngle(zAxis, spec.tilt * 0.55);
    qSubYaw.multiply(qSubTilt);
    const mSub = new THREE.Matrix4().compose(subBase, qSubYaw, new THREE.Vector3(1, 1, 1));
    sub.applyMatrix4(mSub);
    trunkParts.push(sub);
    branchTips.push(new THREE.Vector3(0, subLen, 0).applyMatrix4(mSub));
  }

  const trunkGeo = mergeBufferGeometries(trunkParts);
  trunkParts.forEach((p) => p.dispose());

  // 4. Volumetric botanical foliage canopy: 26 intersecting organic leaf-cluster planes
  const canopyParts: THREE.BufferGeometry[] = [];
  let cSeed = 9137;
  const cRand = () => {
    cSeed = (cSeed * 16807) % 2147483647;
    return (cSeed - 1) / 2147483646;
  };

  // Anchor leaf clusters around every branch tip + central apex + lower-mid inner fill
  const clusterCenters: Array<{ pos: THREE.Vector3; size: number }> = [];
  for (const tip of branchTips) {
    clusterCenters.push({
      pos: tip.clone().add(new THREE.Vector3((cRand() - 0.5) * 0.35, 0.15 + cRand() * 0.35, (cRand() - 0.5) * 0.35)),
      size: 1.75 + cRand() * 0.65,
    });
    // Cross-card near the same branch tip for lush 3D volume from perpendicular angles
    clusterCenters.push({
      pos: tip.clone().add(new THREE.Vector3((cRand() - 0.5) * 0.55, -0.1 + cRand() * 0.45, (cRand() - 0.5) * 0.55)),
      size: 1.55 + cRand() * 0.55,
    });
  }
  // Upper crown dome & central leafy fill (6 large overlapping clusters)
  const extraAnchors = [
    new THREE.Vector3(0.0, 5.15, 0.0),
    new THREE.Vector3(0.55, 4.95, 0.4),
    new THREE.Vector3(-0.55, 4.88, -0.35),
    new THREE.Vector3(-0.35, 4.45, 0.65),
    new THREE.Vector3(0.45, 4.35, -0.58),
    new THREE.Vector3(0.0, 3.85, 0.0),
  ];
  for (const p of extraAnchors) {
    clusterCenters.push({ pos: p, size: 1.95 + cRand() * 0.55 });
  }

  for (let i = 0; i < clusterCenters.length; i++) {
    const { pos, size } = clusterCenters[i];
    const card = new THREE.PlaneGeometry(size, size);
    // Tilt and spin cards organically so they billow outward in 3D space
    const rotY = (i * 1.18 + cRand() * 0.9) % (Math.PI * 2);
    const rotX = (cRand() - 0.5) * 1.25;
    const rotZ = (cRand() - 0.5) * 1.15;
    card.rotateZ(rotZ);
    card.rotateX(rotX);
    card.rotateY(rotY);
    card.translate(pos.x, pos.y, pos.z);
    canopyParts.push(card);
  }

  const canopyGeo = mergeBufferGeometries(canopyParts);
  canopyParts.forEach((p) => p.dispose());

  // Bent normals: blend each leaf vertex normal radially outward from crown center (0, 4.2, 0)
  // with an upward sky bias so directional sunlight wraps smoothly around the whole tree canopy!
  const posAttr = canopyGeo.getAttribute('position');
  const normAttr = canopyGeo.getAttribute('normal');
  const crownCenter = new THREE.Vector3(0, 4.15, 0);
  const vTmp = new THREE.Vector3();
  for (let i = 0; i < posAttr.count; i++) {
    vTmp.set(posAttr.getX(i), posAttr.getY(i), posAttr.getZ(i)).sub(crownCenter);
    vTmp.y = vTmp.y * 1.15 + 0.65;
    if (vTmp.lengthSq() < 0.0001) vTmp.set(0, 1, 0);
    vTmp.normalize();
    normAttr.setXYZ(i, vTmp.x, vTmp.y, vTmp.z);
  }
  normAttr.needsUpdate = true;

  return { trunkGeo, canopyGeo };
}

/**
 * Generates InstancedMesh-ready geometries for an authentic Lusophone coastal palm tree:
 * - `trunkGeo`: subtly curved, tapered slender trunk with fibrous crownshaft.
 * - `frondGeo`: 11 gracefully arched V-folded 3D pinnate palm fronds in two tiers.
 */
export function createPalmTreeGeometries(): {
  trunkGeo: THREE.BufferGeometry;
  frondGeo: THREE.BufferGeometry;
} {
  const trunkParts: THREE.BufferGeometry[] = [];
  const segCount = 6;
  const totalH = 6.2;
  const segH = totalH / segCount;

  let curX = 0;
  let curZ = 0;
  for (let s = 0; s < segCount; s++) {
    const t0 = s / segCount;
    const t1 = (s + 1) / segCount;
    const rBot = 0.28 - t0 * 0.12 + (s === 0 ? 0.08 : 0);
    const rTop = 0.28 - t1 * 0.12;
    const seg = new THREE.CylinderGeometry(rTop, rBot, segH + 0.08, 8);
    const leanX = Math.sin(t1 * Math.PI * 0.75) * 0.07;
    const leanZ = Math.cos(t1 * Math.PI * 0.5) * 0.03;
    seg.rotateZ(-leanX * 1.4);
    seg.rotateX(leanZ * 1.1);
    curX += leanX * segH;
    curZ += leanZ * segH;
    seg.translate(curX, s * segH + segH * 0.5, curZ);
    trunkParts.push(seg);
  }

  // Fibrous crownshaft bulb at top of trunk
  const crownShaft = new THREE.CylinderGeometry(0.21, 0.15, 0.55, 8);
  crownShaft.translate(curX, totalH + 0.18, curZ);
  trunkParts.push(crownShaft);

  const trunkGeo = mergeBufferGeometries(trunkParts);
  trunkParts.forEach((p) => p.dispose());

  // Helper to build a single arched, V-folded 3D palm frond ribbon anchored at (0,0,0) extending along +Z
  const buildFrondRibbon = (length: number, width: number, archHeight: number, droop: number): THREE.BufferGeometry => {
    const geo = new THREE.PlaneGeometry(width, length, 2, 5);
    // PlaneGeometry starts in XY plane; map y in [-len/2, +len/2] -> t in [0, 1] along +Z
    const pos = geo.getAttribute('position');
    const uv = geo.getAttribute('uv');
    for (let i = 0; i < pos.count; i++) {
      const px = pos.getX(i); // [-width/2, +width/2]
      const py = pos.getY(i); // [-length/2, +length/2]
      // Clamp strictly to [0, 1] so floating-point -1e-16 never causes Math.pow(t, 2.2) === NaN!
      const t = Math.max(0, Math.min(1, (py + length / 2) / length));
      const z = t * length;
      // Graceful parabolic rise then droop toward the outer tip
      const archY = Math.sin(t * Math.PI * 0.85) * archHeight - Math.pow(t, 2.2) * droop;
      // Natural V-crease down the leaflets so edges angle slightly downward
      const vFold = -Math.abs(px) * (0.28 + t * 0.22);
      pos.setXYZ(i, px, archY + vFold, z);
      // Map UV so base of palmFrondMap (v=0) is at trunk and tip (v=1) is at frond end
      uv.setY(i, t);
    }
    geo.computeVertexNormals();
    return geo;
  };

  const frondParts: THREE.BufferGeometry[] = [];
  const apexY = totalH + 0.32;

  // Lower tier: 7 sweeping fronds arching gracefully outward
  for (let i = 0; i < 7; i++) {
    const yaw = (i / 7) * Math.PI * 2 + 0.15;
    const f = buildFrondRibbon(2.95, 1.32, 0.72, 1.48);
    f.rotateY(yaw);
    f.translate(curX, apexY, curZ);
    frondParts.push(f);
  }
  // Upper crown tier: 4 steeper younger fronds reaching upward
  for (let i = 0; i < 4; i++) {
    const yaw = (i / 4) * Math.PI * 2 + 0.55;
    const f = buildFrondRibbon(2.2, 1.08, 1.25, 0.72);
    f.rotateY(yaw);
    f.translate(curX, apexY + 0.12, curZ);
    frondParts.push(f);
  }

  const frondGeo = mergeBufferGeometries(frondParts);
  frondParts.forEach((p) => p.dispose());

  return { trunkGeo, frondGeo };
}

/**
 * Generates an InstancedMesh-ready 3-plane star-crossed 3D grass blade clump
 * anchored at y = 0 with upward-blended normals for seamless terrain shading.
 */
export function createGrassTuftGeometry(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const angles = [0, Math.PI / 3, (2 * Math.PI) / 3];
  for (let i = 0; i < angles.length; i++) {
    const w = 0.82;
    const h = 0.46;
    const plane = new THREE.PlaneGeometry(w, h);
    plane.translate(0, h * 0.46, 0);
    plane.rotateX(i === 1 ? 0.14 : -0.1);
    plane.rotateY(angles[i]);
    parts.push(plane);
  }
  const tuft = mergeBufferGeometries(parts);
  parts.forEach((p) => p.dispose());

  // Soft upward-pointing normals so grass tufts blend seamlessly with sunlit turf
  const norm = tuft.getAttribute('normal');
  for (let i = 0; i < norm.count; i++) {
    norm.setXYZ(i, norm.getX(i) * 0.25, 0.96, norm.getZ(i) * 0.25);
  }
  norm.needsUpdate = true;
  return tuft;
}

/**
 * Generates 3 sculpted, multi-ridge realistic 3D mountain massifs with ridged multi-octave
 * terrain displacement, eroded valleys, craggy crests, and elevation + slope-based vertex colors
 * (lush olive-pine foothills -> warm volcanic/terracotta mid-slopes -> granite/slate peaks).
 */
export function createRealisticMountainGeometries(): THREE.BufferGeometry[] {
  const buildPeak = (seed: number, twinPeak: boolean, ridgeSkew: number): THREE.BufferGeometry => {
    const segs = 44;
    const geo = new THREE.PlaneGeometry(2, 2, segs, segs);
    geo.rotateX(-Math.PI / 2);

    const pos = geo.getAttribute('position');
    const uv = geo.getAttribute('uv');

    // Multi-octave ridged multifractal noise for sharp geological crests & eroded ravines
    const ridgedFbm = (x: number, z: number): { ridge: number; gully: number } => {
      const n1 = Math.sin(x * 3.2 + seed * 1.7) * Math.cos(z * 2.85 - seed * 0.9);
      const n2 = Math.sin(x * 6.4 - z * 5.1 + seed * 2.3);
      const n3 = Math.cos(x * 11.8 + z * 10.4 - seed * 3.1);
      const n4 = Math.sin(x * 21.5 - z * 19.2 + seed * 4.7);
      const r1 = Math.pow(1 - Math.abs(n1), 1.45);
      const r2 = Math.pow(1 - Math.abs(n2), 1.65) * 0.52;
      const r3 = Math.pow(1 - Math.abs(n3), 1.8) * 0.24;
      const r4 = n4 * 0.085;
      const gully = Math.max(0, Math.abs(n1) * 0.6 + Math.abs(n2) * 0.4);
      return { ridge: r1 * 0.56 + r2 * 0.34 + r3 * 0.22 + r4, gully };
    };

    const creviceAO = new Float32Array(pos.count);

    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i); // -1..1
      const z = pos.getZ(i); // -1..1
      const r = Math.hypot(x, z);
      const falloff = Math.max(0, 1 - r * r);
      const smoothFalloff = falloff * falloff * (3 - 2 * falloff);

      if (smoothFalloff <= 0.0005) {
        pos.setY(i, -0.03);
        creviceAO[i] = 0.72;
        continue;
      }

      const rx = x * Math.cos(ridgeSkew) - z * Math.sin(ridgeSkew);
      const rz = x * Math.sin(ridgeSkew) + z * Math.cos(ridgeSkew);
      // Craggy asymmetric massif silhouette + volcanic buttress spurs
      const mainProfile = Math.exp(-(rx * rx * 2.55 + rz * rz * 1.28));
      const subPeak = twinPeak
        ? 0.78 * Math.exp(-((rx - 0.36) * (rx - 0.36) * 4.8 + (rz + 0.28) * (rz + 0.28) * 3.4))
        : 0.52 * Math.exp(-((rx + 0.34) * (rx + 0.34) * 4.4 + (rz - 0.24) * (rz - 0.24) * 3.2));
      const buttress =
        0.34 * Math.exp(-((rx - 0.14) * (rx - 0.14) * 7.2 + (rz - 0.46) * (rz - 0.46) * 5.2));

      const { ridge, gully } = ridgedFbm(rx * 1.48, rz * 1.48);
      const gullyAngle = Math.atan2(rz, rx);
      const spurs =
        0.84 +
        0.18 * Math.sin(gullyAngle * 5 + seed) +
        0.11 * Math.cos(gullyAngle * 9 - seed * 1.5) +
        0.05 * Math.sin(gullyAngle * 14 + seed * 2.1);

      let h =
        smoothFalloff *
        (mainProfile * 0.82 + subPeak * 0.56 + buttress * 0.32) *
        (0.56 + ridge * 0.72) *
        spurs;

      // Subtle natural volcanic rock strata terraces along mid/upper cliff flanks
      if (h > 0.14) {
        const terrace = Math.sin(h * 26.0 + rx * 2.2) * 0.014 * smoothFalloff;
        h += terrace;
      }

      pos.setY(i, Math.max(-0.03, h));
      // Darken concave drainage gullies slightly for real geological depth
      creviceAO[i] = 0.78 + Math.min(0.26, ridge * 0.34) - gully * 0.10;
      // Map UVs with slight elevation displacement so strata rock texture tracks contour lines
      uv.setXY(i, (x + 1) * 0.5 + rx * 0.06, (z + 1) * 0.5 + h * 0.38);
    }

    uv.needsUpdate = true;
    geo.computeVertexNormals();

    // Rich elevation + slope-based vertex colors multiplied with mountainRockMap for authentic cliffs
    const norm = geo.getAttribute('normal');
    const colors = new Float32Array(pos.count * 3);
    const colBase = new THREE.Color();
    const colValleyGreen = new THREE.Color(0x4b5c34); // Dry coastal olive & acacia foothills
    const colDryScrub = new THREE.Color(0x6e6c45); // Sun-baked highland scrub
    const colTerracotta = new THREE.Color(0x8c6e54); // Warm volcanic tuff & ochre cliffs
    const colBasalt = new THREE.Color(0x615d5a); // Dark weathered Atlantic basalt rock
    const colRidgeLight = new THREE.Color(0xa6a098); // Sunlit mineral granite crest

    for (let i = 0; i < pos.count; i++) {
      const y = Math.max(0, pos.getY(i));
      const ny = Math.max(0, Math.min(1, norm.getY(i)));
      const steepness = 1 - ny;
      const alt = Math.min(1, y / 0.96);

      colBase.copy(colValleyGreen).lerp(colDryScrub, Math.min(1, alt * 1.9));
      // Steep cliffs expose bare volcanic rock even at lower elevations!
      const cliffMask = Math.min(1, Math.max(0, steepness * 2.15 + (alt - 0.18) * 1.35));
      colBase.lerp(colTerracotta, cliffMask * 0.72);
      if (steepness > 0.34 || alt > 0.38) {
        const basaltMix = Math.min(1, Math.max(0, (steepness - 0.25) * 1.9 + (alt - 0.35) * 1.2));
        colBase.lerp(colBasalt, basaltMix * 0.65);
      }
      if (alt > 0.68) {
        const peakMix = Math.min(1, (alt - 0.68) * 2.8);
        colBase.lerp(colRidgeLight, peakMix * 0.58);
      }

      const ao = Math.max(0.62, Math.min(1.12, creviceAO[i]));
      const micro = 0.94 + 0.12 * Math.sin(pos.getX(i) * 27 + pos.getZ(i) * 23 + seed);
      colors[i * 3] = Math.min(1, colBase.r * ao * micro);
      colors[i * 3 + 1] = Math.min(1, colBase.g * ao * micro);
      colors[i * 3 + 2] = Math.min(1, colBase.b * ao * micro);
    }

    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    geo.computeBoundingSphere();
    return geo;
  };

  return [
    buildPeak(1.3, false, 0.35),
    buildPeak(4.7, true, -0.55),
    buildPeak(8.2, true, 0.95),
  ];
}

export interface UrbanBuildingMaterialSet {
  stonePlinthMat: THREE.MeshStandardMaterial;
  glassCurtainMat: THREE.MeshStandardMaterial;
  terracottaRoofMat: THREE.MeshStandardMaterial;
  trimStoneMat: THREE.MeshStandardMaterial;
  slateRoofMat: THREE.MeshStandardMaterial;
  darkMetalMat: THREE.MeshStandardMaterial;
  balconyGlassMat: THREE.MeshStandardMaterial;
  shopGlassMat: THREE.MeshStandardMaterial;
  hvacMat: THREE.MeshStandardMaterial;
  chimneyMat: THREE.MeshStandardMaterial;
  plasterMats: THREE.MeshStandardMaterial[];
  awningMats: THREE.MeshStandardMaterial[];
}

/**
 * Creates a single shared PBR material palette for all urban buildings in the scene,
 * cutting shader/material overhead while delivering textured stone, glossy curtain glass,
 * scalloped terracotta clay roofs, and recessed storefront glazing.
 */
export function createUrbanBuildingMaterials(
  textures: ProceduralTexturePack
): UrbanBuildingMaterialSet {
  const stonePlinthMat = new THREE.MeshStandardMaterial({
    map: textures.stonePlinthMap,
    bumpMap: textures.stonePlinthBump,
    bumpScale: 0.06,
    roughness: 0.88,
    metalness: 0.04,
    envMapIntensity: 0.35,
  });

  const glassCurtainMat = new THREE.MeshStandardMaterial({
    map: textures.glassCurtainMap,
    roughnessMap: textures.glassCurtainRoughness,
    bumpMap: textures.glassCurtainBump,
    bumpScale: 0.04,
    roughness: 0.95, // modulated by roughnessMap: 0.12 on glass panes, 0.55 on aluminum mullions
    metalness: 0.48,
    envMapIntensity: 1.05,
  });

  const terracottaRoofMat = new THREE.MeshStandardMaterial({
    map: textures.roofTileMap,
    bumpMap: textures.roofTileBump,
    bumpScale: 0.08,
    roughness: 0.86,
    metalness: 0.02,
    envMapIntensity: 0.3,
  });

  const trimStoneMat = new THREE.MeshStandardMaterial({
    color: 0xd2ccc2,
    roughness: 0.84,
    metalness: 0.02,
    envMapIntensity: 0.32,
  });

  const slateRoofMat = new THREE.MeshStandardMaterial({
    color: 0x3b4450,
    roughness: 0.86,
    metalness: 0.08,
    envMapIntensity: 0.35,
  });

  const darkMetalMat = new THREE.MeshStandardMaterial({
    color: 0x262f3b,
    roughness: 0.42,
    metalness: 0.72,
    envMapIntensity: 0.65,
  });

  const balconyGlassMat = new THREE.MeshStandardMaterial({
    color: 0x243b53,
    roughness: 0.16,
    metalness: 0.25,
    transparent: true,
    opacity: 0.72,
    envMapIntensity: 0.9,
  });

  const shopGlassMat = new THREE.MeshStandardMaterial({
    color: 0x162230,
    emissive: 0xd9a85c,
    emissiveIntensity: 0.18,
    roughness: 0.14,
    metalness: 0.35,
    envMapIntensity: 0.95,
  });

  const hvacMat = new THREE.MeshStandardMaterial({
    color: 0x7c8694,
    roughness: 0.62,
    metalness: 0.42,
    envMapIntensity: 0.45,
  });

  const chimneyMat = new THREE.MeshStandardMaterial({
    color: 0x9c8b78,
    roughness: 0.9,
    metalness: 0.0,
    envMapIntensity: 0.25,
  });

  const plasterTints = [0xd6c9b4, 0xcfae94, 0xbec7d1, 0xcfc4ac, 0xc2c8b8, 0xd4bc9e];
  const plasterMats = plasterTints.map(
    (col) =>
      new THREE.MeshStandardMaterial({
        color: col,
        bumpMap: textures.sidewalkBump,
        bumpScale: 0.015,
        roughness: 0.9,
        metalness: 0.0,
        envMapIntensity: 0.26,
      })
  );

  const awningColors = [0x8b2626, 0x185c54, 0x1e407a, 0x924a18, 0x365322];
  const awningMats = awningColors.map(
    (col) =>
      new THREE.MeshStandardMaterial({
        color: col,
        roughness: 0.88,
        metalness: 0.0,
        envMapIntensity: 0.22,
      })
  );

  return {
    stonePlinthMat,
    glassCurtainMat,
    terracottaRoofMat,
    trimStoneMat,
    slateRoofMat,
    darkMetalMat,
    balconyGlassMat,
    shopGlassMat,
    hvacMat,
    chimneyMat,
    plasterMats,
    awningMats,
  };
}

/**
 * Diverse multi-part urban architecture builder (6 distinct realistic architectural archetypes)
 * featuring PBR glass curtain walls, dressed ashlar granite ground floors, textured terracotta
 * tile roofs, wrought-iron/glass balconies, storefront framing, chimneys, and rooftop HVAC detail.
 */
export function buildUrbanBuilding(
  archetype: UrbanBuildingArchetype,
  w: number,
  h: number,
  d: number,
  facadeMat: THREE.MeshStandardMaterial,
  facingSign: -1 | 1, // -1 if on right side facing -X (road), +1 if on left side facing +X
  rand: () => number,
  mats: UrbanBuildingMaterialSet
): THREE.Group {
  const bldg = new THREE.Group();

  const plasterMat = mats.plasterMats[Math.floor(rand() * mats.plasterMats.length)];
  const awningMat = mats.awningMats[Math.floor(rand() * mats.awningMats.length)];
  const roadFaceX = facingSign * (w / 2);

  // Helper: adds realistic rooftop mechanical HVAC boxes + vents so flat roofs look lived-in
  const addRooftopEquipment = (roofY: number, spanW: number, spanD: number) => {
    const unit1 = new THREE.Mesh(
      new THREE.BoxGeometry(Math.min(2.6, spanW * 0.28), 1.05, Math.min(2.2, spanD * 0.22)),
      mats.hvacMat
    );
    unit1.position.set(-facingSign * spanW * 0.14, roofY + 0.52, -spanD * 0.16);
    unit1.castShadow = true;

    const unit2 = new THREE.Mesh(
      new THREE.BoxGeometry(Math.min(1.6, spanW * 0.18), 0.78, Math.min(1.8, spanD * 0.18)),
      mats.hvacMat
    );
    unit2.position.set(facingSign * spanW * 0.12, roofY + 0.39, spanD * 0.2);

    const grill = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.45, 0.12, 10), mats.darkMetalMat);
    grill.position.set(-facingSign * spanW * 0.14, roofY + 1.08, -spanD * 0.16);

    bldg.add(unit1, unit2, grill);
  };

  // Helper: adds authentic framed storefront bays (recessed glazing + dark metallic mullions + entrance canopy)
  const addFramedStorefront = (groundH: number, faceX: number, spanD: number, withAwning: boolean) => {
    const bayD = spanD * 0.78;
    const frame = new THREE.Mesh(
      new THREE.BoxGeometry(0.24, groundH * 0.76, bayD + 0.32),
      mats.darkMetalMat
    );
    frame.position.set(faceX + facingSign * 0.14, groundH * 0.42, 0);

    const glass = new THREE.Mesh(
      new THREE.BoxGeometry(0.14, groundH * 0.68, bayD),
      mats.shopGlassMat
    );
    glass.position.set(faceX + facingSign * 0.22, groundH * 0.42, 0);
    bldg.add(frame, glass);

    // Vertical storefront mullions dividing bay into authentic shopfront panes + doorway
    for (const frac of [-0.28, 0, 0.28]) {
      const mullion = new THREE.Mesh(
        new THREE.BoxGeometry(0.16, groundH * 0.74, 0.11),
        mats.darkMetalMat
      );
      mullion.position.set(faceX + facingSign * 0.24, groundH * 0.42, bayD * frac);
      bldg.add(mullion);
    }

    if (withAwning) {
      const awning = new THREE.Mesh(new THREE.BoxGeometry(1.22, 0.18, bayD + 0.24), awningMat);
      awning.position.set(faceX + facingSign * 0.62, groundH * 0.85, 0);
      awning.rotation.z = -facingSign * 0.26;
      awning.castShadow = true;
      // Front valance lip on awning
      const valance = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.22, bayD + 0.24), awningMat);
      valance.position.set(faceX + facingSign * 1.18, groundH * 0.85 - 0.22, 0);
      bldg.add(awning, valance);
    }
  };

  if (archetype === 'modern_glass') {
    const towerH = Math.max(15, h * 1.25);

    // Dressed stone double-height lobby podium + glass curtain entrance + steel canopy
    const lobby = new THREE.Mesh(new THREE.BoxGeometry(w + 0.65, 4.4, d + 0.65), mats.stonePlinthMat);
    lobby.position.y = 2.2;
    lobby.castShadow = true;
    lobby.receiveShadow = true;
    addFramedStorefront(4.3, roadFaceX + facingSign * 0.22, d * 0.94, false);

    const canopy = new THREE.Mesh(new THREE.BoxGeometry(1.75, 0.18, d * 0.52), mats.darkMetalMat);
    canopy.position.set(roadFaceX + facingSign * 1.05, 3.65, 0);
    canopy.castShadow = true;

    // Curtain-wall glass tower shaft using dedicated PBR glassCurtainMap + roughnessMap + bumpMap
    const shaft = new THREE.Mesh(new THREE.BoxGeometry(w, towerH, d), mats.glassCurtainMat);
    shaft.position.y = 4.4 + towerH / 2;
    shaft.castShadow = true;
    shaft.receiveShadow = true;

    // Vertical architectural anodized aluminum fins along the street-facing elevation
    const finCount = 4;
    for (let f = 0; f < finCount; f++) {
      const fz = -d * 0.38 + (f / (finCount - 1)) * (d * 0.76);
      const fin = new THREE.Mesh(new THREE.BoxGeometry(0.32, towerH + 0.3, 0.16), mats.darkMetalMat);
      fin.position.set(roadFaceX + facingSign * 0.12, 4.4 + towerH / 2, fz);
      bldg.add(fin);
    }

    // Crisp recessed spandrel cornice crown + mechanical penthouse + communications mast
    const crown = new THREE.Mesh(new THREE.BoxGeometry(w + 0.5, 0.65, d + 0.5), mats.darkMetalMat);
    crown.position.y = 4.4 + towerH + 0.32;

    const mech = new THREE.Mesh(new THREE.BoxGeometry(w * 0.58, 2.35, d * 0.54), mats.slateRoofMat);
    mech.position.y = 4.4 + towerH + 1.5;
    mech.castShadow = true;

    const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.08, 3.4, 6), mats.hvacMat);
    mast.position.set(-facingSign * w * 0.12, 4.4 + towerH + 4.35, -d * 0.12);

    bldg.add(lobby, canopy, shaft, crown, mech, mast);
    return bldg;
  }

  if (archetype === 'townhouse_row') {
    const houseH = 6.4 + rand() * 2.4;

    // Grounded ashlar granite stone base plinth
    const plinth = new THREE.Mesh(new THREE.BoxGeometry(w + 0.32, 1.35, d + 0.32), mats.stonePlinthMat);
    plinth.position.y = 0.675;
    plinth.receiveShadow = true;

    const body = new THREE.Mesh(new THREE.BoxGeometry(w, houseH, d), facadeMat);
    body.position.y = houseH / 2;
    body.castShadow = true;
    body.receiveShadow = true;

    // Projecting stone roof eaves cornice
    const eaves = new THREE.Mesh(new THREE.BoxGeometry(w + 0.72, 0.32, d + 0.72), mats.trimStoneMat);
    eaves.position.y = houseH + 0.14;

    // Textured terracotta barrel-tile hip roof
    const roofH = 2.7 + rand() * 0.95;
    const pitched = new THREE.Mesh(
      new THREE.ConeGeometry(Math.max(w, d) * 0.76, roofH, 4),
      mats.terracottaRoofMat
    );
    pitched.rotation.y = Math.PI / 4;
    pitched.scale.set(w / Math.max(w, d), 1, d / Math.max(w, d));
    pitched.position.y = houseH + 0.28 + roofH / 2;
    pitched.castShadow = true;
    pitched.receiveShadow = true;

    // Traditional masonry chimney stack
    const chimney = new THREE.Mesh(new THREE.BoxGeometry(0.85, 1.65, 0.85), mats.chimneyMat);
    chimney.position.set(-facingSign * w * 0.18, houseH + roofH * 0.72, d * 0.18);
    const chimneyCap = new THREE.Mesh(new THREE.BoxGeometry(1.05, 0.16, 1.05), mats.terracottaRoofMat);
    chimneyCap.position.set(-facingSign * w * 0.18, houseH + roofH * 0.72 + 0.86, d * 0.18);

    addFramedStorefront(3.15, roadFaceX, d * 0.88, true);

    bldg.add(plinth, body, eaves, pitched, chimney, chimneyCap);
    return bldg;
  }

  if (archetype === 'balcony_apartments') {
    const aptH = Math.max(11, h);

    // Dressed stone ground floor with recessed commercial bays
    const ground = new THREE.Mesh(new THREE.BoxGeometry(w + 0.3, 3.4, d + 0.3), mats.stonePlinthMat);
    ground.position.y = 1.7;
    ground.receiveShadow = true;
    addFramedStorefront(3.3, roadFaceX + facingSign * 0.08, d * 0.92, rand() > 0.45);

    const shaft = new THREE.Mesh(new THREE.BoxGeometry(w, aptH, d), facadeMat);
    shaft.position.y = 3.4 + aptH / 2;
    shaft.castShadow = true;
    shaft.receiveShadow = true;

    // Cantilevered balconies with concrete slabs, glass balustrades & dark steel handrails
    const levels = Math.max(2, Math.floor(aptH / 3.4));
    for (let lv = 0; lv < levels; lv++) {
      const by = 4.5 + lv * 3.35;
      if (by > 3.4 + aptH - 1.3) break;
      const bSpan = d * 0.76;
      const slab = new THREE.Mesh(new THREE.BoxGeometry(1.22, 0.22, bSpan), mats.trimStoneMat);
      slab.position.set(roadFaceX + facingSign * 0.56, by, 0);
      slab.castShadow = true;

      const glassPanel = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.84, bSpan - 0.16), mats.balconyGlassMat);
      glassPanel.position.set(roadFaceX + facingSign * 1.08, by + 0.52, 0);

      const topRail = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.08, bSpan), mats.darkMetalMat);
      topRail.position.set(roadFaceX + facingSign * 1.1, by + 0.96, 0);

      // Corner steel support posts
      for (const pz of [-bSpan / 2 + 0.08, 0, bSpan / 2 - 0.08]) {
        const post = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.92, 0.08), mats.darkMetalMat);
        post.position.set(roadFaceX + facingSign * 1.1, by + 0.5, pz);
        bldg.add(post);
      }

      bldg.add(slab, glassPanel, topRail);
    }

    const parapet = new THREE.Mesh(new THREE.BoxGeometry(w + 0.45, 0.72, d + 0.45), plasterMat);
    parapet.position.y = 3.4 + aptH + 0.36;
    const coping = new THREE.Mesh(new THREE.BoxGeometry(w + 0.58, 0.14, d + 0.58), mats.trimStoneMat);
    coping.position.y = 3.4 + aptH + 0.76;
    addRooftopEquipment(3.4 + aptH + 0.4, w, d);

    bldg.add(ground, shaft, parapet, coping);
    return bldg;
  }

  if (archetype === 'stepped_corner') {
    const lowerH = Math.max(8, h * 0.68);
    const upperH = Math.max(4.8, h * 0.46);

    const ground = new THREE.Mesh(new THREE.BoxGeometry(w + 0.38, 3.4, d + 0.38), mats.stonePlinthMat);
    ground.position.y = 1.7;
    ground.receiveShadow = true;
    addFramedStorefront(3.3, roadFaceX + facingSign * 0.12, d * 0.9, false);

    const midTier = new THREE.Mesh(new THREE.BoxGeometry(w, lowerH, d), facadeMat);
    midTier.position.y = 3.4 + lowerH / 2;
    midTier.castShadow = true;
    midTier.receiveShadow = true;

    const midCornice = new THREE.Mesh(new THREE.BoxGeometry(w + 0.58, 0.42, d + 0.58), mats.trimStoneMat);
    midCornice.position.y = 3.4 + lowerH + 0.2;

    // Terrace parapet around stepped setback
    const terraceRail = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.85, d * 0.92), mats.balconyGlassMat);
    terraceRail.position.set(roadFaceX - facingSign * 0.12, 3.4 + lowerH + 0.82, 0);

    const topTier = new THREE.Mesh(new THREE.BoxGeometry(w * 0.72, upperH, d * 0.74), facadeMat);
    topTier.position.set(-facingSign * (w * 0.1), 3.4 + lowerH + upperH / 2, 0);
    topTier.castShadow = true;
    topTier.receiveShadow = true;

    const topCap = new THREE.Mesh(new THREE.BoxGeometry(w * 0.78, 0.48, d * 0.8), mats.slateRoofMat);
    topCap.position.set(-facingSign * (w * 0.1), 3.4 + lowerH + upperH + 0.24, 0);
    addRooftopEquipment(3.4 + lowerH + upperH + 0.45, w * 0.72, d * 0.74);

    bldg.add(ground, midTier, midCornice, terraceRail, topTier, topCap);
    return bldg;
  }

  if (archetype === 'civic_plaza') {
    const civicH = Math.min(11.5, Math.max(7.8, h * 0.74));

    const main = new THREE.Mesh(new THREE.BoxGeometry(w, civicH, d), plasterMat);
    main.position.y = 3.4 + civicH / 2;
    main.castShadow = true;
    main.receiveShadow = true;

    const facadeOverlay = new THREE.Mesh(new THREE.BoxGeometry(w + 0.06, civicH - 0.85, d - 1.25), facadeMat);
    facadeOverlay.position.y = 3.4 + civicH / 2;

    const groundCore = new THREE.Mesh(new THREE.BoxGeometry(w - 1.5, 3.4, d - 0.6), mats.stonePlinthMat);
    groundCore.position.y = 1.7;
    addFramedStorefront(3.2, roadFaceX - facingSign * 0.78, d * 0.76, false);

    // Rhythmic dressed stone colonnade columns with bases & capitals
    for (let k = -2; k <= 2; k++) {
      const cz = k * (d * 0.2);
      const cx = roadFaceX - facingSign * 0.22;
      const colBase = new THREE.Mesh(new THREE.BoxGeometry(0.66, 0.34, 0.66), mats.trimStoneMat);
      colBase.position.set(cx, 0.17, cz);
      const col = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.28, 2.8, 12), mats.trimStoneMat);
      col.position.set(cx, 1.72, cz);
      col.castShadow = true;
      const colCap = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.28, 0.68), mats.trimStoneMat);
      colCap.position.set(cx, 3.24, cz);
      bldg.add(colBase, col, colCap);
    }

    const entablature = new THREE.Mesh(new THREE.BoxGeometry(w + 0.55, 0.45, d + 0.55), mats.trimStoneMat);
    entablature.position.y = 3.55;

    const cornice = new THREE.Mesh(new THREE.BoxGeometry(w + 0.82, 0.58, d + 0.82), mats.trimStoneMat);
    cornice.position.y = 3.4 + civicH + 0.28;
    const pediment = new THREE.Mesh(new THREE.BoxGeometry(w * 0.54, 1.45, d * 0.58), mats.slateRoofMat);
    pediment.position.y = 3.4 + civicH + 1.15;
    pediment.castShadow = true;

    bldg.add(groundCore, main, facadeOverlay, entablature, cornice, pediment);
    return bldg;
  }

  // Default: 'colonial_terracotta' (Traditional Lusophone storefront + warm stucco + barrel terracotta tile roof)
  const colH = Math.max(8, h * 0.86);
  const groundFloor = new THREE.Mesh(new THREE.BoxGeometry(w + 0.28, 3.25, d + 0.28), mats.stonePlinthMat);
  groundFloor.position.y = 1.625;
  groundFloor.receiveShadow = true;
  addFramedStorefront(3.2, roadFaceX + facingSign * 0.08, d * 0.86, true);

  const shaft = new THREE.Mesh(new THREE.BoxGeometry(w, colH, d), facadeMat);
  shaft.position.y = 3.25 + colH / 2;
  shaft.castShadow = true;
  shaft.receiveShadow = true;

  // Classic projecting stone cornice belt & roof eaves
  const belt = new THREE.Mesh(new THREE.BoxGeometry(w + 0.42, 0.26, d + 0.42), mats.trimStoneMat);
  belt.position.y = 3.32;
  const cornice = new THREE.Mesh(new THREE.BoxGeometry(w + 0.72, 0.44, d + 0.72), mats.trimStoneMat);
  cornice.position.y = 3.25 + colH + 0.22;

  const roofH = 2.55 + rand() * 0.95;
  const hipRoof = new THREE.Mesh(
    new THREE.ConeGeometry(Math.max(w, d) * 0.75, roofH, 4),
    mats.terracottaRoofMat
  );
  hipRoof.rotation.y = Math.PI / 4;
  hipRoof.scale.set(w / Math.max(w, d), 1, d / Math.max(w, d));
  hipRoof.position.y = 3.25 + colH + 0.42 + roofH / 2;
  hipRoof.castShadow = true;
  hipRoof.receiveShadow = true;

  const chimney = new THREE.Mesh(new THREE.BoxGeometry(0.82, 1.5, 0.82), mats.chimneyMat);
  chimney.position.set(facingSign * w * 0.16, 3.25 + colH + roofH * 0.76, -d * 0.16);

  bldg.add(groundFloor, shaft, belt, cornice, hipRoof, chimney);
  return bldg;
}

/**
 * Composite 5-part authentic road sign (grounded concrete plinth, galvanized pole,
 * rear bracket, aluminum sign face with high-res procedural CanvasTexture, metallic backing).
 */
export function buildRoadSign(type: SignType, textures: ProceduralTexturePack): THREE.Group {
  const group = new THREE.Group();

  const concreteMat = new THREE.MeshStandardMaterial({ color: 0x8f959e, roughness: 0.92, metalness: 0.0 });
  const poleMat = new THREE.MeshStandardMaterial({ color: 0xbec5ce, roughness: 0.34, metalness: 0.82 });
  const backMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.42, metalness: 0.72 });

  // 1. Concrete foundation plinth
  const plinth = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.18, 0.16, 10), concreteMat);
  plinth.position.y = 0.08;
  group.add(plinth);

  // 2. Galvanized steel mast
  const poleH = 2.75;
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.046, poleH, 12), poleMat);
  pole.position.y = poleH / 2 + 0.08;
  pole.castShadow = true;
  group.add(pole);

  // 3. Rear mounting clamp collar
  const clamp = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.42, 0.10), backMat);
  clamp.position.set(0, 2.52, -0.02);
  group.add(clamp);

  // 4. Sign plate + face (faces +Z so approaching player moving in -Z sees it squarely!)
  const faceMat = new THREE.MeshStandardMaterial({
    map: textures.signTextures[type],
    transparent: true,
    alphaTest: 0.25,
    roughness: 0.28,
    metalness: 0.12,
  });

  const signSize = type === 'STOP' || type === 'PEDESTRIAN_CROSSING' || type === 'PARKING_END' ? 0.96 : 0.92;
  const face = new THREE.Mesh(new THREE.PlaneGeometry(signSize, signSize), faceMat);
  face.position.set(0, 2.58, 0.055);
  group.add(face);

  // 5. Rear aluminum silhouette plate matching sign shape
  let backGeo: THREE.BufferGeometry;
  if (type === 'STOP') {
    backGeo = new THREE.CylinderGeometry(signSize * 0.49, signSize * 0.49, 0.025, 8);
    backGeo.rotateX(Math.PI / 2);
    backGeo.rotateZ(Math.PI / 8);
  } else if (type === 'PEDESTRIAN_CROSSING' || type === 'PARKING_END') {
    backGeo = new THREE.BoxGeometry(signSize * 0.94, signSize * 0.94, 0.025);
  } else if (type === 'PRIORITY_ROAD') {
    backGeo = new THREE.BoxGeometry(signSize * 0.66, signSize * 0.66, 0.025);
    backGeo.rotateZ(Math.PI / 4);
  } else if (
    type === 'SCHOOL_ZONE' ||
    type === 'ROADWORKS' ||
    type === 'YIELD' ||
    type === 'ROUNDABOUT_AHEAD' ||
    type === 'CROSSROAD' ||
    type === 'T_JUNCTION_RIGHT' ||
    type === 'T_JUNCTION_LEFT' ||
    type === 'CURVE_RIGHT' ||
    type === 'CURVE_LEFT' ||
    type === 'CURVE_S'
  ) {
    backGeo = new THREE.CylinderGeometry(signSize * 0.52, signSize * 0.52, 0.025, 3);
    backGeo.rotateX(Math.PI / 2);
    if (type !== 'YIELD') backGeo.rotateZ(Math.PI);
  } else {
    backGeo = new THREE.CylinderGeometry(signSize * 0.48, signSize * 0.48, 0.025, 24);
    backGeo.rotateX(Math.PI / 2);
  }
  const backPlate = new THREE.Mesh(backGeo, backMat);
  backPlate.position.set(0, 2.58, 0.036);
  backPlate.castShadow = true;
  group.add(backPlate);

  return group;
}

/**
 * Composite 10-part Roundabout Central Island (granite raised curb ring,
 * sloped cobblestone apron, PBR landscaped turf dome, ashlar stone plinth & sculpted bronze landmark,
 * layered alpha-cutout ornamental botanical shrubs, plus 4 blue directional signs facing each entry arm).
 */
export function buildRoundaboutIsland(
  innerRadius: number,
  textures: ProceduralTexturePack
): THREE.Group {
  const group = new THREE.Group();

  const graniteMat = new THREE.MeshStandardMaterial({
    map: textures.stonePlinthMap,
    bumpMap: textures.stonePlinthBump,
    bumpScale: 0.04,
    color: 0xa6aeb8,
    roughness: 0.88,
    metalness: 0.03,
    envMapIntensity: 0.3,
  });
  const cobbleMat = new THREE.MeshStandardMaterial({
    map: textures.stonePlinthMap,
    bumpMap: textures.stonePlinthBump,
    bumpScale: 0.06,
    roughness: 0.92,
    metalness: 0.04,
    envMapIntensity: 0.28,
  });
  const turfMat = new THREE.MeshStandardMaterial({
    map: textures.grassMap,
    bumpMap: textures.grassBump,
    bumpScale: 0.12,
    roughnessMap: textures.grassRoughness,
    roughness: 1.0,
    metalness: 0.0,
    envMapIntensity: 0.22,
  });
  const stoneMat = new THREE.MeshStandardMaterial({
    map: textures.stonePlinthMap,
    bumpMap: textures.stonePlinthBump,
    bumpScale: 0.05,
    color: 0xd8d0c4,
    roughness: 0.82,
    metalness: 0.04,
    envMapIntensity: 0.32,
  });
  const bronzeMat = new THREE.MeshStandardMaterial({
    color: 0x7c5c3e,
    roughness: 0.34,
    metalness: 0.78,
    envMapIntensity: 0.85,
  });
  const barkMat = new THREE.MeshStandardMaterial({
    map: textures.barkMap,
    bumpMap: textures.barkBump,
    bumpScale: 0.08,
    roughness: 0.94,
    envMapIntensity: 0.22,
  });
  const shrubLeafMat = new THREE.MeshStandardMaterial({
    map: textures.foliageClusterMap,
    bumpMap: textures.foliageClusterBump,
    bumpScale: 0.04,
    alphaTest: 0.4,
    side: THREE.DoubleSide,
    roughness: 0.88,
    metalness: 0.0,
    envMapIntensity: 0.26,
  });

  // 1. Mountable cobblestone outer apron ring
  const apron = new THREE.Mesh(
    new THREE.CylinderGeometry(innerRadius - 0.15, innerRadius + 0.15, 0.18, 36),
    cobbleMat
  );
  apron.position.y = 0.09;
  apron.receiveShadow = true;
  group.add(apron);

  // 2. Raised granite inner curb ring
  const curb = new THREE.Mesh(
    new THREE.CylinderGeometry(innerRadius - 0.95, innerRadius - 0.85, 0.34, 36),
    graniteMat
  );
  curb.position.y = 0.17;
  curb.castShadow = true;
  curb.receiveShadow = true;
  group.add(curb);

  // 3. Landscaped grassy dome inside the curb
  const turf = new THREE.Mesh(
    new THREE.CylinderGeometry(innerRadius - 1.5, innerRadius - 1.0, 0.56, 32),
    turfMat
  );
  turf.position.y = 0.36;
  turf.receiveShadow = true;
  group.add(turf);

  // 4. Central architectural stone pedestal + sculpted bronze compass ring landmark
  const pedestalBase = new THREE.Mesh(new THREE.CylinderGeometry(1.45, 1.75, 0.75, 8), stoneMat);
  pedestalBase.position.y = 0.95;
  pedestalBase.castShadow = true;
  group.add(pedestalBase);

  const pedestalColumn = new THREE.Mesh(new THREE.CylinderGeometry(0.65, 0.85, 2.35, 12), stoneMat);
  pedestalColumn.position.y = 2.45;
  pedestalColumn.castShadow = true;
  group.add(pedestalColumn);

  const sculptureRing = new THREE.Mesh(new THREE.TorusGeometry(0.95, 0.12, 12, 24), bronzeMat);
  sculptureRing.position.y = 4.35;
  sculptureRing.castShadow = true;
  group.add(sculptureRing);

  const sculptureRing2 = new THREE.Mesh(new THREE.TorusGeometry(0.62, 0.09, 10, 20), bronzeMat);
  sculptureRing2.position.y = 4.35;
  sculptureRing2.rotation.y = Math.PI / 2;
  group.add(sculptureRing2);

  // 5. Ornamental perimeter botanical shrubs (multi-plane alpha-cutout leafy foliage clusters!)
  const shrubCardGeo = new THREE.PlaneGeometry(1.55, 1.55);
  for (let i = 0; i < 6; i++) {
    const angle = (i * Math.PI) / 3 + Math.PI / 6;
    const r = innerRadius - 2.35;
    const tx = Math.cos(angle) * r;
    const tz = Math.sin(angle) * r;
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.12, 0.8, 7), barkMat);
    trunk.position.set(tx, 0.85, tz);
    group.add(trunk);

    for (let c = 0; c < 4; c++) {
      const card = new THREE.Mesh(shrubCardGeo, shrubLeafMat);
      card.position.set(tx, 1.45 + (c === 3 ? 0.32 : 0), tz);
      card.rotation.y = (c * Math.PI) / 4 + angle;
      card.rotation.x = c === 3 ? -0.45 : (c % 2 === 0 ? 0.22 : -0.22);
      card.castShadow = true;
      group.add(card);
    }
  }

  // 6. 4 Blue mandatory Roundabout (D4) signs facing each of the 4 entry approaches!
  const entryAngles = [0, Math.PI / 2, Math.PI, -Math.PI / 2];
  for (const ang of entryAngles) {
    const sign = buildRoadSign('ROUNDABOUT', textures);
    const sr = innerRadius - 1.25;
    sign.position.set(Math.sin(ang) * sr, 0.25, Math.cos(ang) * sr);
    sign.rotation.y = ang;
    sign.scale.setScalar(0.85);
    group.add(sign);
  }

  return group;
}


/**
 * Composite 7-part Traffic Light Gantry (vertical pole on right sidewalk + overhead arm +
 * high-contrast primary vertical 3-lens LED signal head + overhead signal head + pedestrian box).
 * Faces +Z toward the approaching player.
 */
export function buildTrafficLightGantry(): TrafficLightRig {
  const root = new THREE.Group();

  const poleMat = new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.42, metalness: 0.72 });
  const housingMat = new THREE.MeshStandardMaterial({ color: 0x090c11, roughness: 0.92, metalness: 0.08 });
  const rimFrameMat = new THREE.MeshStandardMaterial({ color: 0xdbe2ea, roughness: 0.55, metalness: 0.05 });
  const stripeMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.45, metalness: 0.1 });

  // Vertical mast on right sidewalk (local x = 0; gantry placed at x = 5.4)
  const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.14, 5.6, 14), poleMat);
  mast.position.set(0, 2.8, 0);
  mast.castShadow = true;
  root.add(mast);

  // Yellow visibility band on mast
  const band = new THREE.Mesh(new THREE.CylinderGeometry(0.125, 0.125, 0.45, 14), stripeMat);
  band.position.set(0, 1.4, 0);
  root.add(band);

  // Horizontal cantilever arm reaching over the right driving lane
  const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.095, 4.4, 12), poleMat);
  arm.rotation.z = Math.PI / 2;
  arm.position.set(-2.1, 5.35, 0);
  arm.castShadow = true;
  root.add(arm);

  // Un-tonemapped vivid pure LED lens materials (immune to ACESFilmic desaturation & daylight glare!)
  const redMat = new THREE.MeshBasicMaterial({ color: 0x1c0709, toneMapped: false });
  const amberMat = new THREE.MeshBasicMaterial({ color: 0x1d1504, toneMapped: false });
  const greenMat = new THREE.MeshBasicMaterial({ color: 0x051a0f, toneMapped: false });

  // Additive radial LED halo sprites for instant long-range daylight & night legibility
  const glowTex = getTrafficSignalGlowTexture();
  const redGlowMat = new THREE.SpriteMaterial({
    map: glowTex,
    color: 0xff1624,
    transparent: true,
    opacity: 0.85,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    toneMapped: false,
  });
  const amberGlowMat = new THREE.SpriteMaterial({
    map: glowTex,
    color: 0xffc000,
    transparent: true,
    opacity: 0.82,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    toneMapped: false,
  });
  const greenGlowMat = new THREE.SpriteMaterial({
    map: glowTex,
    color: 0x00f062,
    transparent: true,
    opacity: 0.82,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    toneMapped: false,
  });

  const redHalos: THREE.Sprite[] = [];
  const amberHalos: THREE.Sprite[] = [];
  const greenHalos: THREE.Sprite[] = [];

  const createSignalHead = (scale = 1): THREE.Group => {
    const head = new THREE.Group();

    // Subtle European high-contrast light backplate rim behind dark matte housing
    const backplate = new THREE.Mesh(
      new THREE.BoxGeometry(0.58 * scale, 1.44 * scale, 0.05 * scale),
      rimFrameMat
    );
    backplate.position.set(0, 0, -0.14 * scale);
    head.add(backplate);

    const box = new THREE.Mesh(
      new THREE.BoxGeometry(0.5 * scale, 1.34 * scale, 0.34 * scale),
      housingMat
    );
    box.castShadow = true;
    head.add(box);

    const lensGeo = new THREE.CircleGeometry(0.165 * scale, 22);
    const bezelGeo = new THREE.RingGeometry(0.162 * scale, 0.188 * scale, 22);
    const visorGeo = new THREE.CylinderGeometry(
      0.185 * scale,
      0.185 * scale,
      0.27 * scale,
      16,
      1,
      true,
      0,
      Math.PI
    );
    visorGeo.rotateZ(Math.PI / 2);
    visorGeo.rotateY(Math.PI / 2);

    const specs: Array<{
      y: number;
      mat: THREE.MeshBasicMaterial;
      glowMat: THREE.SpriteMaterial;
      bucket: THREE.Sprite[];
    }> = [
      { y: 0.42 * scale, mat: redMat, glowMat: redGlowMat, bucket: redHalos },
      { y: 0, mat: amberMat, glowMat: amberGlowMat, bucket: amberHalos },
      { y: -0.42 * scale, mat: greenMat, glowMat: greenGlowMat, bucket: greenHalos },
    ];

    for (const sp of specs) {
      const lens = new THREE.Mesh(lensGeo, sp.mat);
      lens.position.set(0, sp.y, 0.178 * scale);
      head.add(lens);

      const bezel = new THREE.Mesh(bezelGeo, housingMat);
      bezel.position.set(0, sp.y, 0.182 * scale);
      head.add(bezel);

      const halo = new THREE.Sprite(sp.glowMat);
      halo.position.set(0, sp.y, 0.215 * scale);
      halo.scale.set(0.66 * scale, 0.66 * scale, 1);
      head.add(halo);
      sp.bucket.push(halo);

      const visor = new THREE.Mesh(visorGeo, housingMat);
      visor.position.set(0, sp.y + 0.03 * scale, 0.27 * scale);
      head.add(visor);
    }
    return head;
  };

  // Overhead primary signal head (centered directly over right lane)
  const overheadHead = createSignalHead(1.16);
  overheadHead.position.set(-3.0, 5.18, 0.22);
  root.add(overheadHead);

  // Side pole repeater signal head (at eye-level for cockpit view!)
  const sideHead = createSignalHead(0.94);
  sideHead.position.set(-0.28, 3.08, 0.22);
  root.add(sideHead);

  // Pedestrian signal indicator box (also un-tonemapped high contrast!)
  const pedRedMat = new THREE.MeshBasicMaterial({ color: 0xff1624, toneMapped: false });
  const pedGreenMat = new THREE.MeshBasicMaterial({ color: 0x051a0f, toneMapped: false });

  const pedBox = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.52, 0.2), housingMat);
  pedBox.position.set(-0.14, 2.2, 0.12);
  root.add(pedBox);

  const pedR = new THREE.Mesh(new THREE.CircleGeometry(0.072, 14), pedRedMat);
  pedR.position.set(-0.14, 2.31, 0.225);
  const pedG = new THREE.Mesh(new THREE.CircleGeometry(0.072, 14), pedGreenMat);
  pedG.position.set(-0.14, 2.09, 0.225);
  root.add(pedR, pedG);

  const setState = (state: TrafficLightState) => {
    const isRed = state === 'red';
    const isAmber = state === 'amber';
    const isGreen = state === 'green';

    redMat.color.setHex(isRed ? 0xff1722 : 0x1c0709);
    amberMat.color.setHex(isAmber ? 0xffbe00 : 0x1d1504);
    greenMat.color.setHex(isGreen ? 0x00ef5c : 0x051a0f);

    for (const h of redHalos) h.visible = isRed;
    for (const h of amberHalos) h.visible = isAmber;
    for (const h of greenHalos) h.visible = isGreen;

    pedRedMat.color.setHex(isRed ? 0x1c0709 : 0xff1722);
    pedGreenMat.color.setHex(isRed ? 0x00ef5c : 0x051a0f);
  };

  setState('green');

  return { root, redMat, amberMat, greenMat, pedRedMat, pedGreenMat, setState };
}

export interface RealisticPersonOptions {
  role?: 'civilian' | 'driver' | 'police';
  jacketHex?: number;
  pantsHex?: number;
  skinHex?: number;
  hairHex?: number;
  shoeHex?: number;
  hairStyle?: 'short' | 'curly' | 'long' | 'bun' | 'cap' | 'police_cap';
  accessory?: 'none' | 'backpack' | 'handbag' | 'sunglasses';
  heightScale?: number;
}

const CIVILIAN_SKIN_PALETTE = [0x8d5524, 0xa86b43, 0xc68642, 0xd8a178, 0xe8be9e, 0x6b3e26];
const CIVILIAN_HAIR_PALETTE = [0x141210, 0x261a14, 0x3d281c, 0x1b1d22, 0x5c3e26];
const CIVILIAN_PANTS_PALETTE = [0x1e293b, 0x263245, 0x334155, 0x3f3a34, 0x1f242c, 0x475569];
const CIVILIAN_SHOE_PALETTE = [0x16191e, 0x2b211c, 0xe2e8f0, 0x1f2937];

/**
 * Super-realistic articulated 3D humanoid (sculpted capsules, facial features, ears,
 * neck, collar/jacket lapels, elbow & knee joints, shoes/boots, and optional police gear).
 */
export function buildRealisticPerson(
  textures: ProceduralTexturePack | null,
  options: RealisticPersonOptions = {}
): PedestrianRig {
  const role = options.role ?? 'civilian';
  const isPolice = role === 'police';
  const seed = (options.jacketHex ?? 0x336699) & 0xffff;

  const skinHex =
    options.skinHex ??
    (role === 'driver'
      ? 0xc68e68
      : isPolice
        ? 0xb57b52
        : CIVILIAN_SKIN_PALETTE[seed % CIVILIAN_SKIN_PALETTE.length]);
  const hairHex =
    options.hairHex ??
    (role === 'driver'
      ? 0x181514
      : isPolice
        ? 0x141418
        : CIVILIAN_HAIR_PALETTE[(seed >> 2) % CIVILIAN_HAIR_PALETTE.length]);
  const jacketHex =
    options.jacketHex ??
    (isPolice ? 0x111c32 : role === 'driver' ? 0x334155 : 0x2563eb);
  const pantsHex =
    options.pantsHex ??
    (isPolice
      ? 0x0d1526
      : role === 'driver'
        ? 0x1e293b
        : CIVILIAN_PANTS_PALETTE[(seed >> 3) % CIVILIAN_PANTS_PALETTE.length]);
  const shoeHex =
    options.shoeHex ??
    (isPolice ? 0x0b0d10 : CIVILIAN_SHOE_PALETTE[(seed >> 4) % CIVILIAN_SHOE_PALETTE.length]);
  const hairStyle =
    options.hairStyle ??
    (isPolice
      ? 'police_cap'
      : role === 'driver'
        ? 'short'
        : (['short', 'curly', 'long', 'bun', 'cap'] as const)[(seed >> 1) % 5]);
  const accessory =
    options.accessory ??
    (isPolice
      ? 'sunglasses'
      : role === 'driver'
        ? 'none'
        : (['none', 'backpack', 'handbag', 'sunglasses', 'none'] as const)[(seed >> 5) % 5]);

  const root = new THREE.Group();
  const hScale = options.heightScale ?? (isPolice ? 1.04 : 0.94 + (seed % 11) * 0.011);
  root.scale.setScalar(hScale);

  // Soft grounded contact shadow
  const shadow = textures
    ? new THREE.Mesh(
        new THREE.PlaneGeometry(0.95, 0.95),
        new THREE.MeshBasicMaterial({
          map: textures.contactShadowMap,
          transparent: true,
          opacity: 0.44,
          depthWrite: false,
          polygonOffset: true,
          polygonOffsetFactor: -1,
        })
      )
    : new THREE.Mesh(
        new THREE.CircleGeometry(0.38, 18),
        new THREE.MeshBasicMaterial({
          color: 0x000000,
          transparent: true,
          opacity: 0.34,
          depthWrite: false,
        })
      );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.022;
  root.add(shadow);

  const skinMat = new THREE.MeshStandardMaterial({ color: skinHex, roughness: 0.58, metalness: 0.02 });
  const hairMat = new THREE.MeshStandardMaterial({ color: hairHex, roughness: 0.84 });
  const jacketMat = new THREE.MeshStandardMaterial({ color: jacketHex, roughness: 0.68, metalness: 0.05 });
  const innerShirtMat = new THREE.MeshStandardMaterial({
    color: isPolice ? 0x1d4ed8 : 0xe2e8f0,
    roughness: 0.75,
  });
  const pantsMat = new THREE.MeshStandardMaterial({ color: pantsHex, roughness: 0.82 });
  const shoeMat = new THREE.MeshStandardMaterial({ color: shoeHex, roughness: isPolice ? 0.35 : 0.68 });
  const soleMat = new THREE.MeshStandardMaterial({ color: 0x0f1115, roughness: 0.92 });
  const leatherMat = new THREE.MeshStandardMaterial({ color: 0x111318, roughness: 0.42, metalness: 0.14 });
  const goldMat = new THREE.MeshStandardMaterial({ color: 0xfbbf24, roughness: 0.25, metalness: 0.88 });
  const silverMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.22, metalness: 0.9 });
  const hiVisMat = new THREE.MeshStandardMaterial({
    color: 0xd9f99d,
    emissive: 0xa3e635,
    emissiveIntensity: 0.38,
    roughness: 0.35,
  });
  const whiteEyeMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.25 });
  const pupilMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.2 });
  const glassesMat = new THREE.MeshStandardMaterial({
    color: 0x090d16,
    roughness: 0.1,
    metalness: 0.85,
  });

  // === TORSO GROUP (Hip / Waist Pivot at y = 0.92) ===
  const torso = new THREE.Group();
  torso.position.y = 0.92;
  root.add(torso);

  // Pelvis / hips
  const pelvis = new THREE.Mesh(new THREE.CylinderGeometry(0.155, 0.165, 0.16, 14), pantsMat);
  pelvis.scale.set(1.16, 1, 0.72);
  pelvis.position.y = 0.02;
  pelvis.castShadow = true;
  torso.add(pelvis);

  // Waist belt + metallic buckle
  const belt = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.055, 14), leatherMat);
  belt.scale.set(1.17, 1, 0.74);
  belt.position.y = 0.08;
  torso.add(belt);
  const buckle = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.045, 0.02), isPolice ? goldMat : silverMat);
  buckle.position.set(0, 0.08, 0.125);
  torso.add(buckle);

  // Sculpted tapered ribcage & chest
  const upperTorso = new THREE.Mesh(new THREE.CylinderGeometry(0.185, 0.15, 0.44, 14), jacketMat);
  upperTorso.scale.set(1.14, 1, 0.68);
  upperTorso.position.y = 0.31;
  upperTorso.castShadow = true;
  torso.add(upperTorso);

  // Rounded shoulder cap ridge
  const shoulderBar = new THREE.Mesh(new THREE.CapsuleGeometry(0.085, 0.3, 8, 12), jacketMat);
  shoulderBar.rotation.z = Math.PI / 2;
  shoulderBar.position.y = 0.5;
  shoulderBar.castShadow = true;
  torso.add(shoulderBar);

  // Inner shirt V-placket + collar
  const shirtFront = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.32, 0.03), innerShirtMat);
  shirtFront.position.set(0, 0.36, 0.115);
  torso.add(shirtFront);
  const collar = new THREE.Mesh(
    new THREE.CylinderGeometry(0.072, 0.088, 0.065, 12),
    isPolice ? jacketMat : innerShirtMat
  );
  collar.position.set(0, 0.565, 0.005);
  torso.add(collar);

  // Police Uniform Tactical Details
  if (isPolice) {
    // High-visibility reflective chest & back traffic stripes
    const hiVisFrontL = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.34, 0.025), hiVisMat);
    hiVisFrontL.position.set(-0.095, 0.33, 0.122);
    const hiVisFrontR = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.34, 0.025), hiVisMat);
    hiVisFrontR.position.set(0.095, 0.33, 0.122);
    const hiVisWaist = new THREE.Mesh(new THREE.CylinderGeometry(0.168, 0.164, 0.05, 14), hiVisMat);
    hiVisWaist.scale.set(1.15, 1, 0.72);
    hiVisWaist.position.y = 0.17;
    torso.add(hiVisFrontL, hiVisFrontR, hiVisWaist);

    // Shoulder epaulets with gold stripes
    for (const s of [-1, 1]) {
      const epaulet = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.022, 0.065), leatherMat);
      epaulet.position.set(s * 0.17, 0.58, 0);
      const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.025, 0.068), goldMat);
      stripe.position.set(s * 0.18, 0.582, 0);
      torso.add(epaulet, stripe);
    }

    // Metallic police shield badge on left chest + tie
    const tie = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.25, 0.02), leatherMat);
    tie.position.set(0, 0.38, 0.132);
    const badge = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.024, 0.014, 6), goldMat);
    badge.rotation.x = Math.PI / 2;
    badge.position.set(-0.095, 0.43, 0.138);
    torso.add(tie, badge);

    // Shoulder radio mic + tactical utility belt gear
    const radioMic = new THREE.Mesh(new THREE.BoxGeometry(0.042, 0.058, 0.03), leatherMat);
    radioMic.position.set(0.115, 0.44, 0.132);
    const radioAnt = new THREE.Mesh(new THREE.CylinderGeometry(0.005, 0.005, 0.16, 6), leatherMat);
    radioAnt.position.set(0.19, 0.19, 0.02);
    const holster = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.14, 0.08), leatherMat);
    holster.position.set(0.2, 0.02, 0.02);
    const radioPack = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.12, 0.065), leatherMat);
    radioPack.position.set(-0.195, 0.06, 0);
    const backPouch = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.075, 0.055), leatherMat);
    backPouch.position.set(0, 0.07, -0.135);
    torso.add(radioMic, radioAnt, holster, radioPack, backPouch);
  } else if (accessory === 'backpack') {
    const packMat = new THREE.MeshStandardMaterial({
      color: seed % 2 === 0 ? 0x1e293b : 0x7c2d12,
      roughness: 0.78,
    });
    const pack = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.34, 0.13), packMat);
    pack.position.set(0, 0.33, -0.17);
    pack.castShadow = true;
    torso.add(pack);
  } else if (accessory === 'handbag') {
    const bagMat = new THREE.MeshStandardMaterial({ color: 0x5b341e, roughness: 0.55 });
    const strap = new THREE.Mesh(new THREE.BoxGeometry(0.028, 0.44, 0.25), bagMat);
    strap.position.set(0.15, 0.29, 0);
    const bag = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.19, 0.23), bagMat);
    bag.position.set(0.21, 0.06, 0.02);
    torso.add(strap, bag);
  }

  // === SCULPTED HEAD & FACE GROUP ===
  const headGroup = new THREE.Group();
  headGroup.position.set(0, 0.6, 0);
  torso.add(headGroup);

  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.056, 0.09, 12), skinMat);
  neck.position.y = 0.02;
  headGroup.add(neck);

  const skull = new THREE.Mesh(new THREE.SphereGeometry(0.112, 16, 14), skinMat);
  skull.scale.set(0.92, 1.09, 0.97);
  skull.position.y = 0.145;
  skull.castShadow = true;
  headGroup.add(skull);

  const jaw = new THREE.Mesh(new THREE.SphereGeometry(0.082, 12, 10), skinMat);
  jaw.scale.set(0.88, 0.76, 0.9);
  jaw.position.set(0, 0.085, 0.024);
  headGroup.add(jaw);

  for (const s of [-1, 1]) {
    const ear = new THREE.Mesh(new THREE.SphereGeometry(0.025, 8, 8), skinMat);
    ear.scale.set(0.55, 1.15, 0.85);
    ear.position.set(s * 0.102, 0.14, -0.005);
    headGroup.add(ear);
  }

  const nose = new THREE.Mesh(new THREE.ConeGeometry(0.018, 0.042, 8), skinMat);
  nose.rotation.x = Math.PI * 0.42;
  nose.position.set(0, 0.132, 0.112);
  headGroup.add(nose);

  for (const s of [-1, 1]) {
    const eyeWhite = new THREE.Mesh(new THREE.SphereGeometry(0.015, 8, 8), whiteEyeMat);
    eyeWhite.position.set(s * 0.038, 0.158, 0.095);
    const pupil = new THREE.Mesh(new THREE.SphereGeometry(0.009, 8, 8), pupilMat);
    pupil.position.set(s * 0.038, 0.158, 0.106);
    const brow = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.008, 0.01), hairMat);
    brow.position.set(s * 0.038, 0.18, 0.102);
    headGroup.add(eyeWhite, pupil, brow);
  }

  const mouth = new THREE.Mesh(
    new THREE.BoxGeometry(0.038, 0.007, 0.008),
    new THREE.MeshStandardMaterial({ color: 0x7c3f36, roughness: 0.7 })
  );
  mouth.position.set(0, 0.095, 0.098);
  headGroup.add(mouth);

  if (isPolice || accessory === 'sunglasses') {
    for (const s of [-1, 1]) {
      const lens = new THREE.Mesh(new THREE.BoxGeometry(0.044, 0.028, 0.012), glassesMat);
      lens.position.set(s * 0.038, 0.158, 0.109);
      headGroup.add(lens);
    }
    const bridge = new THREE.Mesh(new THREE.BoxGeometry(0.024, 0.006, 0.01), silverMat);
    bridge.position.set(0, 0.165, 0.111);
    headGroup.add(bridge);
  }

  if (hairStyle === 'police_cap') {
    const hairBack = new THREE.Mesh(
      new THREE.SphereGeometry(0.115, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.55),
      hairMat
    );
    hairBack.scale.set(0.94, 1.05, 0.99);
    hairBack.position.set(0, 0.152, -0.006);
    const capBand = new THREE.Mesh(new THREE.CylinderGeometry(0.112, 0.108, 0.055, 16), jacketMat);
    capBand.position.set(0, 0.215, 0);
    const capCrown = new THREE.Mesh(new THREE.CylinderGeometry(0.132, 0.112, 0.06, 16), jacketMat);
    capCrown.position.set(0, 0.262, -0.008);
    capCrown.rotation.x = -0.09;
    const capGoldStrap = new THREE.Mesh(new THREE.CylinderGeometry(0.113, 0.113, 0.014, 16), goldMat);
    capGoldStrap.position.set(0, 0.194, 0.005);
    const capVisor = new THREE.Mesh(
      new THREE.CylinderGeometry(0.115, 0.115, 0.012, 14, 1, false, -Math.PI * 0.42, Math.PI * 0.84),
      leatherMat
    );
    capVisor.position.set(0, 0.19, 0.055);
    capVisor.rotation.x = 0.22;
    const capEmblem = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.018, 0.014, 8), goldMat);
    capEmblem.rotation.x = Math.PI / 2;
    capEmblem.position.set(0, 0.238, 0.115);
    headGroup.add(hairBack, capBand, capCrown, capGoldStrap, capVisor, capEmblem);
  } else if (hairStyle === 'curly') {
    const afro = new THREE.Mesh(new THREE.SphereGeometry(0.132, 14, 12), hairMat);
    afro.scale.set(1.02, 0.92, 1.04);
    afro.position.set(0, 0.205, -0.018);
    headGroup.add(afro);
  } else if (hairStyle === 'long') {
    const topHair = new THREE.Mesh(
      new THREE.SphereGeometry(0.118, 14, 12, 0, Math.PI * 2, 0, Math.PI * 0.58),
      hairMat
    );
    topHair.scale.set(0.96, 1.06, 1.01);
    topHair.position.set(0, 0.155, -0.005);
    const backHair = new THREE.Mesh(new THREE.CapsuleGeometry(0.088, 0.18, 6, 10), hairMat);
    backHair.position.set(0, 0.08, -0.072);
    headGroup.add(topHair, backHair);
  } else if (hairStyle === 'bun') {
    const baseHair = new THREE.Mesh(
      new THREE.SphereGeometry(0.116, 14, 12, 0, Math.PI * 2, 0, Math.PI * 0.56),
      hairMat
    );
    baseHair.position.set(0, 0.155, -0.005);
    const bun = new THREE.Mesh(new THREE.SphereGeometry(0.056, 10, 10), hairMat);
    bun.position.set(0, 0.255, -0.06);
    headGroup.add(baseHair, bun);
  } else if (hairStyle === 'cap') {
    const capMat = new THREE.MeshStandardMaterial({ color: jacketHex, roughness: 0.72 });
    const dome = new THREE.Mesh(
      new THREE.SphereGeometry(0.117, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.52),
      capMat
    );
    dome.position.set(0, 0.165, 0);
    const brim = new THREE.Mesh(new THREE.BoxGeometry(0.145, 0.012, 0.095), capMat);
    brim.position.set(0, 0.182, 0.115);
    brim.rotation.x = 0.12;
    headGroup.add(dome, brim);
  } else {
    const shortHair = new THREE.Mesh(
      new THREE.SphereGeometry(0.116, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.54),
      hairMat
    );
    shortHair.scale.set(0.95, 1.08, 1);
    shortHair.position.set(0, 0.156, -0.005);
    headGroup.add(shortHair);
  }

  // === ARTICULATED ARMS (Shoulder + Elbow + Hand) ===
  const makeArticulatedArm = (side: -1 | 1) => {
    const shoulder = new THREE.Group();
    shoulder.position.set(side * 0.225, 0.5, 0);

    const upperArm = new THREE.Mesh(new THREE.CapsuleGeometry(0.048, 0.2, 6, 10), jacketMat);
    upperArm.position.y = -0.12;
    upperArm.castShadow = true;
    shoulder.add(upperArm);

    const elbow = new THREE.Group();
    elbow.position.set(0, -0.24, 0);
    shoulder.add(elbow);

    const forearmMat = isPolice ? jacketMat : seed % 3 === 0 ? skinMat : jacketMat;
    const forearm = new THREE.Mesh(new THREE.CapsuleGeometry(0.04, 0.19, 6, 10), forearmMat);
    forearm.position.y = -0.11;
    forearm.castShadow = true;
    elbow.add(forearm);

    const hand = new THREE.Mesh(new THREE.SphereGeometry(0.044, 10, 8), skinMat);
    hand.scale.set(0.85, 1.12, 0.72);
    hand.position.y = -0.245;
    elbow.add(hand);

    torso.add(shoulder);
    return { shoulder, elbow };
  };

  const leftArmRig = makeArticulatedArm(-1);
  const rightArmRig = makeArticulatedArm(1);

  let ticketPadMesh: THREE.Group | undefined;
  let cuffsMesh: THREE.Group | undefined;
  let batonMesh: THREE.Group | undefined;
  if (isPolice) {
    ticketPadMesh = new THREE.Group();
    ticketPadMesh.position.set(0.02, -0.25, 0.08);
    ticketPadMesh.rotation.x = -0.55;
    const padBoard = new THREE.Mesh(
      new THREE.BoxGeometry(0.15, 0.015, 0.21),
      new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.6 })
    );
    const padPaper = new THREE.Mesh(
      new THREE.BoxGeometry(0.13, 0.018, 0.18),
      new THREE.MeshStandardMaterial({ color: 0xfef9c3, roughness: 0.5 })
    );
    ticketPadMesh.add(padBoard, padPaper);
    ticketPadMesh.visible = false;
    leftArmRig.elbow.add(ticketPadMesh);

    cuffsMesh = new THREE.Group();
    cuffsMesh.position.set(0, -0.26, 0.04);
    const ring1 = new THREE.Mesh(new THREE.TorusGeometry(0.032, 0.007, 8, 16), silverMat);
    ring1.position.x = -0.036;
    const ring2 = new THREE.Mesh(new THREE.TorusGeometry(0.032, 0.007, 8, 16), silverMat);
    ring2.position.x = 0.036;
    const chain = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.008, 0.008), silverMat);
    cuffsMesh.add(ring1, ring2, chain);
    cuffsMesh.visible = false;
    rightArmRig.elbow.add(cuffsMesh);

    // Glowing Red/White Police Traffic Control Baton (for Officer 2 halting oncoming traffic!)
    batonMesh = new THREE.Group();
    batonMesh.position.set(0, -0.26, 0.06);
    batonMesh.rotation.x = Math.PI * 0.42;
    const batonGrip = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.14, 10), leatherMat);
    batonGrip.position.y = -0.05;
    const batonGlow = new THREE.Mesh(
      new THREE.CylinderGeometry(0.022, 0.022, 0.34, 12),
      new THREE.MeshStandardMaterial({
        color: 0xff3b30,
        emissive: 0xff2d20,
        emissiveIntensity: 3.4,
        roughness: 0.25,
      })
    );
    batonGlow.position.y = 0.18;
    const batonTip = new THREE.Mesh(
      new THREE.CylinderGeometry(0.023, 0.023, 0.06, 12),
      new THREE.MeshStandardMaterial({ color: 0xf8fafc, emissive: 0xffffff, emissiveIntensity: 1.2 })
    );
    batonTip.position.y = 0.32;
    batonMesh.add(batonGrip, batonGlow, batonTip);
    batonMesh.visible = false;
    rightArmRig.elbow.add(batonMesh);
  }

  // === ARTICULATED LEGS (Hip + Knee + Sculpted Shoe/Boot) ===
  const makeArticulatedLeg = (side: -1 | 1) => {
    const hip = new THREE.Group();
    hip.position.set(side * 0.105, 0.9, 0);

    const thigh = new THREE.Mesh(new THREE.CapsuleGeometry(0.068, 0.3, 6, 12), pantsMat);
    thigh.position.y = -0.2;
    thigh.castShadow = true;
    hip.add(thigh);

    const knee = new THREE.Group();
    knee.position.set(0, -0.41, 0);
    hip.add(knee);

    const calf = new THREE.Mesh(new THREE.CapsuleGeometry(0.056, 0.3, 6, 12), pantsMat);
    calf.position.y = -0.19;
    calf.castShadow = true;
    knee.add(calf);

    const shoeUpper = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.085, 0.23), shoeMat);
    shoeUpper.position.set(0, -0.435, 0.042);
    shoeUpper.castShadow = true;
    const shoeSole = new THREE.Mesh(new THREE.BoxGeometry(0.118, 0.028, 0.242), soleMat);
    shoeSole.position.set(0, -0.476, 0.042);
    knee.add(shoeUpper, shoeSole);

    root.add(hip);
    return { hip, knee };
  };

  const leftLegRig = makeArticulatedLeg(-1);
  const rightLegRig = makeArticulatedLeg(1);

  return {
    root,
    leftLeg: leftLegRig.hip,
    rightLeg: rightLegRig.hip,
    leftKnee: leftLegRig.knee,
    rightKnee: rightLegRig.knee,
    leftArm: leftArmRig.shoulder,
    rightArm: rightArmRig.shoulder,
    leftElbow: leftArmRig.elbow,
    rightElbow: rightArmRig.elbow,
    torso,
    headGroup,
    ticketPadMesh,
    cuffsMesh,
    batonMesh,
  };
}

/**
 * Animates a realistic articulated humanoid with natural knee bending, elbow bend,
 * torso bounce, or special GTA arrest/handcuffed/ticket-writing/traffic-control poses.
 */
export function animateRealisticPerson(
  rig: PedestrianRig,
  walkPhase: number,
  mode: 'idle' | 'walk' | 'cuffed_walk' | 'cuffed_idle' | 'reach_door' | 'write_ticket' | 'traffic_stop' | 'fallen'
): void {
  if (mode === 'fallen') {
    // Sprawled ragdoll knockdown pose on asphalt / sidewalk
    rig.leftLeg.rotation.set(0.28, 0.18, 0.22);
    rig.rightLeg.rotation.set(-0.22, -0.15, -0.26);
    rig.leftKnee.rotation.x = 0.52;
    rig.rightKnee.rotation.x = 0.28;
    rig.leftArm.rotation.set(-0.65, 0.22, 0.95);
    rig.rightArm.rotation.set(0.42, -0.25, -1.08);
    rig.leftElbow.rotation.x = -0.45;
    rig.rightElbow.rotation.x = -0.55;
    rig.torso.position.y = 0.92;
    rig.torso.rotation.set(0.08, 0.12, 0.14);
    rig.headGroup.rotation.set(-0.22, 0.32, 0.18);
    return;
  }

  if (mode === 'idle') {
    rig.leftLeg.rotation.set(0, 0, 0);
    rig.rightLeg.rotation.set(0, 0, 0);
    rig.leftKnee.rotation.x = 0.04;
    rig.rightKnee.rotation.x = 0.04;
    rig.leftArm.rotation.set(0.04, 0, 0.06);
    rig.rightArm.rotation.set(0.04, 0, -0.06);
    rig.leftElbow.rotation.x = -0.14;
    rig.rightElbow.rotation.x = -0.14;
    rig.torso.position.y = 0.92;
    rig.torso.rotation.set(0, 0, 0);
    rig.headGroup.rotation.set(0, 0, 0);
    return;
  }

  if (mode === 'walk' || mode === 'cuffed_walk') {
    const stride = Math.sin(walkPhase);
    const amp = mode === 'cuffed_walk' ? 0.42 : 0.56;
    rig.leftLeg.rotation.set(stride * amp, 0, 0);
    rig.rightLeg.rotation.set(-stride * amp, 0, 0);
    rig.leftKnee.rotation.x = Math.max(0.06, -Math.cos(walkPhase) * 0.55 + 0.16);
    rig.rightKnee.rotation.x = Math.max(0.06, Math.cos(walkPhase) * 0.55 + 0.16);
    rig.torso.position.y = 0.92 + Math.abs(Math.sin(walkPhase)) * 0.032;
    rig.torso.rotation.set(0, stride * 0.06, 0);

    if (mode === 'cuffed_walk') {
      rig.leftArm.rotation.set(0.46, 0, -0.22);
      rig.rightArm.rotation.set(0.46, 0, 0.22);
      rig.leftElbow.rotation.x = -0.62;
      rig.rightElbow.rotation.x = -0.62;
      rig.headGroup.rotation.set(0.16, 0, 0);
    } else {
      rig.leftArm.rotation.set(-stride * 0.44, 0, 0.05);
      rig.rightArm.rotation.set(stride * 0.44, 0, -0.05);
      rig.leftElbow.rotation.x = -0.22 - Math.max(0, stride) * 0.28;
      rig.rightElbow.rotation.x = -0.22 - Math.max(0, -stride) * 0.28;
      rig.headGroup.rotation.set(0, 0, 0);
    }
    return;
  }

  if (mode === 'cuffed_idle') {
    rig.leftLeg.rotation.set(0, 0, 0);
    rig.rightLeg.rotation.set(0, 0, 0);
    rig.leftKnee.rotation.x = 0.05;
    rig.rightKnee.rotation.x = 0.05;
    rig.leftArm.rotation.set(0.48, 0, -0.24);
    rig.rightArm.rotation.set(0.48, 0, 0.24);
    rig.leftElbow.rotation.x = -0.65;
    rig.rightElbow.rotation.x = -0.65;
    rig.torso.position.y = 0.92;
    rig.torso.rotation.set(0, 0, 0);
    rig.headGroup.rotation.set(0.2, 0, 0);
    return;
  }

  if (mode === 'reach_door') {
    rig.leftLeg.rotation.set(-0.1, 0, 0);
    rig.rightLeg.rotation.set(0.1, 0, 0);
    rig.leftKnee.rotation.x = 0.12;
    rig.rightKnee.rotation.x = 0.12;
    rig.rightArm.rotation.set(-1.12, 0, -0.08);
    rig.rightElbow.rotation.x = -0.35;
    rig.leftArm.rotation.set(-0.42, 0, 0.12);
    rig.leftElbow.rotation.x = -0.45;
    rig.torso.position.y = 0.91;
    rig.torso.rotation.set(0.08, 0, 0);
    rig.headGroup.rotation.set(0.05, 0, 0);
    return;
  }

  if (mode === 'write_ticket') {
    rig.leftLeg.rotation.set(0, 0, 0);
    rig.rightLeg.rotation.set(0, 0, 0);
    rig.leftKnee.rotation.x = 0.04;
    rig.rightKnee.rotation.x = 0.04;
    rig.leftArm.rotation.set(-0.72, 0.25, 0.15);
    rig.leftElbow.rotation.x = -0.82;
    const scribble = Math.sin(walkPhase * 4.5) * 0.1;
    rig.rightArm.rotation.set(-0.68 + scribble, -0.28, -0.14);
    rig.rightElbow.rotation.x = -0.88 + scribble * 0.5;
    rig.torso.position.y = 0.92;
    rig.torso.rotation.set(0, 0, 0);
    rig.headGroup.rotation.set(0.22, 0, 0);
    return;
  }

  if (mode === 'traffic_stop') {
    // Officer 2 firmly planted, left arm raised palm-forward STOP, right arm waving glowing traffic baton!
    rig.leftLeg.rotation.set(-0.08, 0, 0);
    rig.rightLeg.rotation.set(0.08, 0, 0);
    rig.leftKnee.rotation.x = 0.08;
    rig.rightKnee.rotation.x = 0.08;
    const wave = Math.sin(walkPhase * 3.4);
    rig.leftArm.rotation.set(-1.35 + wave * 0.08, 0.05, 0.22);
    rig.leftElbow.rotation.x = -0.25;
    rig.rightArm.rotation.set(-2.35, 0, -0.25 + wave * 0.36);
    rig.rightElbow.rotation.x = -0.35 - Math.abs(wave) * 0.18;
    rig.torso.position.y = 0.92;
    rig.torso.rotation.set(0, wave * 0.08, 0);
    rig.headGroup.rotation.set(0, wave * 0.14, 0);
  }
}

/**
 * Super-realistic civilian pedestrian (replaces blocky legacy builder while keeping full compatibility).
 */
export function buildPedestrian(textures: ProceduralTexturePack, jacketHex: number): PedestrianRig {
  return buildRealisticPerson(textures, { role: 'civilian', jacketHex });
}

/**
 * Super-realistic Traffic Police Officer with tactical navy uniform, hi-vis stripes,
 * peaked cap, aviator sunglasses, utility belt, handcuffs, and ticket pad.
 */
export function buildPoliceOfficer(textures: ProceduralTexturePack): PedestrianRig {
  return buildRealisticPerson(textures, { role: 'police' });
}

/**
 * Procedural side livery CanvasTexture for the Police Interceptor Cruiser ("POLÍCIA · TRÂNSITO").
 */
function createPoliceLiveryTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 160;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(0, 0, 512, 160);
    ctx.fillStyle = '#0f2557';
    ctx.fillRect(0, 0, 512, 34);
    ctx.fillStyle = '#2563eb';
    ctx.fillRect(0, 118, 512, 24);
    ctx.fillStyle = '#facc15';
    ctx.fillRect(0, 142, 512, 18);
    ctx.fillStyle = '#0f2557';
    ctx.beginPath();
    ctx.arc(84, 78, 30, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#fbbf24';
    ctx.lineWidth = 4;
    ctx.stroke();
    ctx.fillStyle = '#fbbf24';
    ctx.font = 'bold 28px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('★', 84, 79);
    ctx.fillStyle = '#0f172a';
    ctx.font = '900 54px sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('POLÍCIA', 132, 74);
    ctx.fillStyle = '#1d4ed8';
    ctx.font = '700 18px sans-serif';
    ctx.fillText('BRIGADA DE TRÂNSITO · 132', 136, 108);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Studio-grade sculpted Police Interceptor SUV/Sedan with real wheel-arch cutouts,
 * beveled aerodynamic silhouette, wraparound bull-bar with wig-wag grille strobes,
 * multi-layer projector headlights, polycarbonate roof LED lightbar, 3 animated doors
 * (right front, left front, right rear detention door), steel security partition cage,
 * and visible detained driver inside! Faces -Z by default.
 */
export function buildPolicePatrolCar(textures: ProceduralTexturePack): PolicePatrolCarRig {
  const root = new THREE.Group();
  const bodyGroup = new THREE.Group();
  root.add(bodyGroup);

  const FRONT_AXLE_Z = -1.44;
  const REAR_AXLE_Z = 1.44;
  const WHEEL_R = 0.38;
  const ARCH_R = 0.46;

  const navyPaintMat = new THREE.MeshPhysicalMaterial({
    color: 0x0b1630,
    metalness: 0.72,
    roughness: 0.18,
    clearcoat: 1.0,
    clearcoatRoughness: 0.08,
  });
  const whitePaintMat = new THREE.MeshPhysicalMaterial({
    color: 0xf8fafc,
    metalness: 0.16,
    roughness: 0.2,
    clearcoat: 0.92,
    clearcoatRoughness: 0.1,
  });
  const liveryMat = new THREE.MeshStandardMaterial({
    map: createPoliceLiveryTexture(),
    roughness: 0.28,
    metalness: 0.15,
  });
  const pianoBlackMat = new THREE.MeshPhysicalMaterial({
    color: 0x0c1017,
    metalness: 0.28,
    roughness: 0.14,
    clearcoat: 1.0,
  });
  const trimMat = new THREE.MeshStandardMaterial({ color: 0x151921, roughness: 0.78, metalness: 0.14 });
  const bullbarMat = new THREE.MeshStandardMaterial({ color: 0x13171e, roughness: 0.38, metalness: 0.78 });
  const chromeMat = new THREE.MeshStandardMaterial({ color: 0xe8eef5, roughness: 0.12, metalness: 0.96 });
  const grilleMat = new THREE.MeshStandardMaterial({
    map: textures.grilleMeshMap,
    color: 0xffffff,
    roughness: 0.6,
    metalness: 0.4,
  });
  const glassMat = new THREE.MeshPhysicalMaterial({
    color: 0x091322,
    roughness: 0.05,
    metalness: 0.14,
    clearcoat: 1.0,
    transparent: true,
    opacity: 0.62,
  });
  const interiorMat = new THREE.MeshStandardMaterial({ color: 0x1a1e26, roughness: 0.88 });
  const cageMat = new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.35, metalness: 0.86 });

  // Grounded radial contact shadow
  const shadow = new THREE.Mesh(
    new THREE.PlaneGeometry(2.75, 5.5),
    new THREE.MeshBasicMaterial({
      map: textures.contactShadowMap,
      transparent: true,
      opacity: 0.68,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
    })
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.024;
  root.add(shadow);

  // 1. Sculpted Police Interceptor Hull with real wheel-arch cutouts (ExtrudeGeometry)
  const hullShape = new THREE.Shape();
  hullShape.moveTo(-2.34, 0.38);
  hullShape.quadraticCurveTo(-2.39, 0.62, -2.26, 0.86); // Aggressive vertical interceptor front nose
  hullShape.quadraticCurveTo(-1.82, 0.96, -1.16, 1.0); // Muscular sculpted hood
  hullShape.lineTo(1.56, 1.02); // Strong SUV/Interceptor beltline
  hullShape.quadraticCurveTo(2.14, 0.99, 2.3, 0.88); // Tailgate/rear deck shoulder
  hullShape.quadraticCurveTo(2.38, 0.64, 2.32, 0.4); // Sculpted rear bumper
  hullShape.lineTo(REAR_AXLE_Z + ARCH_R, 0.32);
  hullShape.absarc(REAR_AXLE_Z, WHEEL_R + 0.01, ARCH_R, 0, Math.PI, false);
  hullShape.lineTo(FRONT_AXLE_Z + ARCH_R, 0.3);
  hullShape.absarc(FRONT_AXLE_Z, WHEEL_R + 0.01, ARCH_R, 0, Math.PI, false);
  hullShape.lineTo(-2.34, 0.38);

  const hullGeo = new THREE.ExtrudeGeometry(hullShape, {
    depth: 1.76,
    bevelEnabled: true,
    bevelThickness: 0.1,
    bevelSize: 0.08,
    bevelSegments: 4,
    curveSegments: 14,
  });
  hullGeo.translate(0, 0, -0.88);
  hullGeo.rotateY(-Math.PI / 2);
  hullGeo.computeVertexNormals();
  const hullMesh = new THREE.Mesh(hullGeo, navyPaintMat);
  hullMesh.castShadow = true;
  hullMesh.receiveShadow = true;
  bodyGroup.add(hullMesh);

  // Sculpted white Interceptor Roof & Greenhouse Frame
  const roofShape = new THREE.Shape();
  roofShape.moveTo(-1.12, 0.98);
  roofShape.lineTo(-0.62, 1.56); // Raked A-pillar
  roofShape.lineTo(1.48, 1.54); // Long interceptor SUV roof
  roofShape.lineTo(1.94, 0.98); // Steep C/D pillar
  roofShape.closePath();

  const cabinGeo = new THREE.ExtrudeGeometry(roofShape, {
    depth: 1.52,
    bevelEnabled: true,
    bevelThickness: 0.06,
    bevelSize: 0.05,
    bevelSegments: 3,
  });
  cabinGeo.translate(0, 0, -0.76);
  cabinGeo.rotateY(-Math.PI / 2);
  cabinGeo.computeVertexNormals();
  const cabinMesh = new THREE.Mesh(cabinGeo, whitePaintMat);
  cabinMesh.castShadow = true;
  bodyGroup.add(cabinMesh);

  // Tinted windshield, rear tailgate glass & side windows
  const windshield = new THREE.Mesh(new THREE.BoxGeometry(1.56, 0.62, 0.06), glassMat);
  windshield.position.set(0, 1.28, -0.9);
  windshield.rotation.x = 0.66;
  const rearGlass = new THREE.Mesh(new THREE.BoxGeometry(1.52, 0.56, 0.06), glassMat);
  rearGlass.position.set(0, 1.27, 1.74);
  rearGlass.rotation.x = -0.62;
  bodyGroup.add(windshield, rearGlass);

  // Matte black rugged wheel-arch flare cladding & side skirts
  for (const s of [-1, 1]) {
    const skirt = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.12, 1.98), trimMat);
    skirt.position.set(s * 0.96, 0.31, 0);
    bodyGroup.add(skirt);

    // Aerodynamic black police wing mirrors with spotlight pods!
    const stalk = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.045, 0.07), pianoBlackMat);
    stalk.position.set(s * 0.92, 1.05, -0.78);
    const mCap = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.11, 0.13), pianoBlackMat);
    mCap.position.set(s * 1.02, 1.08, -0.76);
    const spotPod = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.055, 0.08, 12), chromeMat);
    spotPod.rotation.x = Math.PI / 2;
    spotPod.position.set(s * 0.98, 1.16, -0.82);
    bodyGroup.add(stalk, mCap, spotPod);

    // Roof rails
    const rail = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.045, 1.85), pianoBlackMat);
    rail.position.set(s * 0.68, 1.62, 0.32);
    bodyGroup.add(rail);
  }

  // Interior floor, front seats, rear detention bench, and steel security partition grille
  const cabinTub = new THREE.Mesh(new THREE.BoxGeometry(1.56, 0.42, 1.96), interiorMat);
  cabinTub.position.set(0, 0.72, 0.12);
  const rearBench = new THREE.Mesh(new THREE.BoxGeometry(1.44, 0.5, 0.44), interiorMat);
  rearBench.position.set(0, 1.0, 0.78);
  bodyGroup.add(cabinTub, rearBench);

  for (let i = -3; i <= 3; i++) {
    const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.6, 6), cageMat);
    bar.position.set(i * 0.2, 1.24, 0.18);
    bodyGroup.add(bar);
  }

  // Visible Detained Driver sitting inside rear seat (shown once placed inside patrol car!)
  const detainedDriver = new THREE.Group();
  detainedDriver.position.set(0.28, 0.86, 0.64);
  const detJacket = new THREE.Mesh(
    new THREE.CylinderGeometry(0.16, 0.14, 0.36, 10),
    new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.75 })
  );
  detJacket.position.set(0, 0.18, 0);
  const detHead = new THREE.Mesh(
    new THREE.SphereGeometry(0.102, 12, 10),
    new THREE.MeshStandardMaterial({ color: 0xc68e68, roughness: 0.62 })
  );
  detHead.position.set(0, 0.47, -0.02);
  const detHair = new THREE.Mesh(
    new THREE.SphereGeometry(0.107, 12, 10, 0, Math.PI * 2, 0, Math.PI * 0.56),
    new THREE.MeshStandardMaterial({ color: 0x181514, roughness: 0.85 })
  );
  detHair.position.set(0, 0.485, -0.015);
  detainedDriver.add(detJacket, detHead, detHair);
  detainedDriver.visible = false;
  bodyGroup.add(detainedDriver);

  // Left rear fixed door panel (livery stripe)
  const leftRearPanel = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.58, 0.98), whitePaintMat);
  leftRearPanel.position.set(-0.97, 0.69, 0.6);
  const leftRearStripe = new THREE.Mesh(
    new THREE.BoxGeometry(0.056, 0.11, 0.98),
    new THREE.MeshStandardMaterial({ color: 0x2563eb, roughness: 0.35 })
  );
  leftRearStripe.position.set(-0.972, 0.54, 0.6);
  const leftRearGlass = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.46, 0.96), glassMat);
  leftRearGlass.position.set(-0.84, 1.24, 0.62);
  bodyGroup.add(leftRearPanel, leftRearStripe, leftRearGlass);

  // Animated LEFT Front Door (for Officer 2 exiting to control traffic! Pivots outward -X when rotation.y < 0)
  const leftFrontDoorPivot = new THREE.Group();
  leftFrontDoorPivot.position.set(-0.97, 0.69, -0.9);
  const lfDoorPanel = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.58, 1.0), liveryMat);
  lfDoorPanel.position.set(0, 0, 0.5);
  lfDoorPanel.castShadow = true;
  const lfDoorGlass = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.46, 0.88), glassMat);
  lfDoorGlass.position.set(0.08, 0.5, 0.5);
  lfDoorGlass.rotation.z = -0.16;
  const lfDoorHandle = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.032, 0.14), chromeMat);
  lfDoorHandle.position.set(-0.035, 0.12, 0.8);
  leftFrontDoorPivot.add(lfDoorPanel, lfDoorGlass, lfDoorHandle);
  bodyGroup.add(leftFrontDoorPivot);

  // Animated RIGHT Front Officer Door (for Officer 1! Pivots outward +X when rotation.y > 0)
  const frontDoorPivot = new THREE.Group();
  frontDoorPivot.position.set(0.97, 0.69, -0.9);
  const fDoorPanel = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.58, 1.0), liveryMat);
  fDoorPanel.position.set(0, 0, 0.5);
  fDoorPanel.castShadow = true;
  const fDoorGlass = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.46, 0.88), glassMat);
  fDoorGlass.position.set(-0.08, 0.5, 0.5);
  fDoorGlass.rotation.z = 0.16;
  const fDoorHandle = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.032, 0.14), chromeMat);
  fDoorHandle.position.set(0.035, 0.12, 0.8);
  frontDoorPivot.add(fDoorPanel, fDoorGlass, fDoorHandle);
  bodyGroup.add(frontDoorPivot);

  // Animated RIGHT Rear Detention Door (pivots outward +X when rotation.y > 0)
  const rearDoorPivot = new THREE.Group();
  rearDoorPivot.position.set(0.97, 0.69, 0.12);
  const rDoorPanel = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.58, 0.96), whitePaintMat);
  rDoorPanel.position.set(0, 0, 0.48);
  rDoorPanel.castShadow = true;
  const rDoorStripe = new THREE.Mesh(
    new THREE.BoxGeometry(0.06, 0.12, 0.96),
    new THREE.MeshStandardMaterial({ color: 0x2563eb, roughness: 0.35 })
  );
  rDoorStripe.position.set(0.002, -0.15, 0.48);
  const rDoorYellow = new THREE.Mesh(
    new THREE.BoxGeometry(0.06, 0.05, 0.96),
    new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.35 })
  );
  rDoorYellow.position.set(0.002, -0.23, 0.48);
  const rDoorGlass = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.46, 0.86), glassMat);
  rDoorGlass.position.set(-0.08, 0.5, 0.48);
  rDoorGlass.rotation.z = 0.16;
  const rDoorHandle = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.032, 0.14), chromeMat);
  rDoorHandle.position.set(0.035, 0.12, 0.76);
  rearDoorPivot.add(rDoorPanel, rDoorStripe, rDoorYellow, rDoorGlass, rDoorHandle);
  bodyGroup.add(rearDoorPivot);

  // Front Honeycomb Interceptor Grille + Chrome Surround + Wraparound Bull-Bar Push Bumper
  const grille = new THREE.Mesh(new THREE.BoxGeometry(1.06, 0.32, 0.08), grilleMat);
  grille.position.set(0, 0.68, -2.38);
  const grilleFrame = new THREE.Mesh(new THREE.BoxGeometry(1.12, 0.04, 0.09), chromeMat);
  grilleFrame.position.set(0, 0.84, -2.385);
  bodyGroup.add(grille, grilleFrame);

  for (const sx of [-0.48, 0.48]) {
    const upright = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.58, 0.14), bullbarMat);
    upright.position.set(sx, 0.62, -2.52);
    bodyGroup.add(upright);
    const wrapBar = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.055, 0.06), bullbarMat);
    wrapBar.position.set(sx * 1.48, 0.72, -2.46);
    wrapBar.rotation.y = sx * 0.28;
    bodyGroup.add(wrapBar);
  }
  for (const by of [0.46, 0.74]) {
    const crossBar = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.06, 0.07), bullbarMat);
    crossBar.position.set(0, by, -2.55);
    bodyGroup.add(crossBar);
  }

  // Headlights, Wig-Wag Grille Red/Blue Strobes, Taillights & Dual Chrome Exhausts
  const headlightMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    emissive: 0xe0f2fe,
    emissiveIntensity: 3.4,
    roughness: 0.08,
  });
  const brakeLightMat = new THREE.MeshStandardMaterial({
    color: 0xdc2626,
    emissive: 0xff1e1e,
    emissiveIntensity: 2.4,
    roughness: 0.18,
  });
  const redLightMat = new THREE.MeshStandardMaterial({
    color: 0xef4444,
    emissive: 0xff1111,
    emissiveIntensity: 7.5,
    roughness: 0.1,
  });
  const blueLightMat = new THREE.MeshStandardMaterial({
    color: 0x3b82f6,
    emissive: 0x1d4ed8,
    emissiveIntensity: 7.5,
    roughness: 0.1,
  });

  // Wig-wag front bull-bar red/blue auxiliary LEDs
  const frontRedStrobe = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.055, 0.04), redLightMat);
  frontRedStrobe.position.set(-0.24, 0.78, -2.56);
  const frontBlueStrobe = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.055, 0.04), blueLightMat);
  frontBlueStrobe.position.set(0.24, 0.78, -2.56);
  bodyGroup.add(frontRedStrobe, frontBlueStrobe);

  for (const sx of [-0.72, 0.72]) {
    const hlHousing = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.15, 0.09), pianoBlackMat);
    hlHousing.position.set(sx, 0.72, -2.35);
    const hl = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.1, 0.06), headlightMat);
    hl.position.set(sx, 0.72, -2.385);
    const tlHousing = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.18, 0.09), pianoBlackMat);
    tlHousing.position.set(sx, 0.8, 2.34);
    const tl = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.12, 0.06), brakeLightMat);
    tl.position.set(sx, 0.8, 2.38);
    const exh = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.052, 0.16, 12), chromeMat);
    exh.rotation.x = Math.PI / 2;
    exh.position.set(sx * 0.82, 0.34, 2.36);
    bodyGroup.add(hlHousing, hl, tlHousing, tl, exh);
  }

  // Rear reflective police tailgate stripe & license plates
  const rearChevron = new THREE.Mesh(
    new THREE.BoxGeometry(1.48, 0.14, 0.04),
    new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.35 })
  );
  rearChevron.position.set(0, 0.62, 2.36);
  const rearSpoiler = new THREE.Mesh(new THREE.BoxGeometry(1.52, 0.05, 0.16), pianoBlackMat);
  rearSpoiler.position.set(0, 1.54, 1.54);
  bodyGroup.add(rearChevron, rearSpoiler);

  // Aerodynamic Polycarbonate Roof LED Lightbar
  const barMount = new THREE.Mesh(new THREE.BoxGeometry(1.38, 0.06, 0.3), pianoBlackMat);
  barMount.position.set(0, 1.62, -0.02);
  bodyGroup.add(barMount);

  const redPod = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.12, 0.26), redLightMat);
  redPod.position.set(-0.39, 1.69, -0.02);
  const centerPod = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.11, 0.25), chromeMat);
  centerPod.position.set(0, 1.685, -0.02);
  const bluePod = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.12, 0.26), blueLightMat);
  bluePod.position.set(0.39, 1.69, -0.02);
  const barShell = new THREE.Mesh(
    new THREE.BoxGeometry(1.42, 0.15, 0.32),
    new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      roughness: 0.06,
      transparent: true,
      opacity: 0.28,
    })
  );
  barShell.position.set(0, 1.69, -0.02);
  bodyGroup.add(redPod, centerPod, bluePod, barShell);

  const redGlowMesh = new THREE.Mesh(
    new THREE.SphereGeometry(0.52, 12, 10),
    new THREE.MeshBasicMaterial({
      color: 0xff2222,
      transparent: true,
      opacity: 0.36,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );
  redGlowMesh.position.set(-0.4, 1.74, -0.02);
  const blueGlowMesh = new THREE.Mesh(
    new THREE.SphereGeometry(0.52, 12, 10),
    new THREE.MeshBasicMaterial({
      color: 0x2563eb,
      transparent: true,
      opacity: 0.36,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );
  blueGlowMesh.position.set(0.4, 1.74, -0.02);
  bodyGroup.add(redGlowMesh, blueGlowMesh);

  const sirenPointLight = new THREE.PointLight(0x2563eb, 0, 20, 1.8);
  sirenPointLight.position.set(0, 2.25, -0.02);
  bodyGroup.add(sirenPointLight);

  // Twin roof comms antennas
  for (const az of [0.85, 1.15]) {
    const antenna = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.012, 0.65, 6), trimMat);
    antenna.position.set(az === 0.85 ? -0.18 : 0.18, 1.9, az);
    bodyGroup.add(antenna);
  }

  // 4 Heavy-Duty Police Interceptor Alloy Wheels
  const wheelSpinMeshes: THREE.Group[] = [];
  const wheelPositions: Array<[number, number]> = [
    [-0.92, FRONT_AXLE_Z],
    [0.92, FRONT_AXLE_Z],
    [-0.92, REAR_AXLE_Z],
    [0.92, REAR_AXLE_Z],
  ];
  for (const [wx, wz] of wheelPositions) {
    const wheel = createWheelAssembly(WHEEL_R, 0.27, 'sport');
    wheel.position.set(wx, WHEEL_R, wz);
    root.add(wheel);
    wheelSpinMeshes.push(wheel);
  }

  return {
    root,
    bodyGroup,
    wheelSpinMeshes,
    frontDoorPivot,
    leftFrontDoorPivot,
    rearDoorPivot,
    detainedDriver,
    redLightMat,
    blueLightMat,
    redGlowMesh,
    blueGlowMesh,
    sirenPointLight,
    headlightMat,
    brakeLightMat,
  };
}

/**
 * Procedural livery CanvasTexture for the Heavy-Duty Impound Tow Truck ("REBOQUE · APREENSÃO").
 */
function createTowTruckLiveryTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 160;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#eab308';
    ctx.fillRect(0, 0, 512, 160);
    // Hazard diagonal dark stripes on bottom
    ctx.fillStyle = '#111827';
    ctx.fillRect(0, 120, 512, 40);
    ctx.fillStyle = '#facc15';
    for (let x = -40; x < 560; x += 48) {
      ctx.beginPath();
      ctx.moveTo(x, 160);
      ctx.lineTo(x + 22, 160);
      ctx.lineTo(x + 42, 120);
      ctx.lineTo(x + 20, 120);
      ctx.closePath();
      ctx.fill();
    }
    ctx.fillStyle = '#0f172a';
    ctx.font = '900 50px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('REBOQUE', 256, 54);
    ctx.fillStyle = '#1e293b';
    ctx.font = '700 21px sans-serif';
    ctx.fillText('APREENSÃO MUNICIPAL · 24H', 256, 96);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Realistic Heavy-Duty Flatbed Impound Tow Truck ("REBOQUE · APREENSÃO")
 * with sculpted commercial cab, roof amber strobe beacon bar, twin chrome exhaust stacks,
 * tilting hydraulic steel flatbed (`bedPivot`), and winch cable (`winchCable`)!
 * Faces -Z by default.
 */
export function buildTowTruck(textures: ProceduralTexturePack): TowTruckRig {
  const root = new THREE.Group();
  const bodyGroup = new THREE.Group();
  root.add(bodyGroup);

  const yellowPaintMat = new THREE.MeshPhysicalMaterial({
    color: 0xeab308,
    metalness: 0.25,
    roughness: 0.26,
    clearcoat: 0.75,
  });
  const liveryMat = new THREE.MeshStandardMaterial({
    map: createTowTruckLiveryTexture(),
    roughness: 0.34,
    metalness: 0.14,
  });
  const steelMat = new THREE.MeshStandardMaterial({ color: 0x262c36, roughness: 0.55, metalness: 0.65 });
  const deckMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.72, metalness: 0.5 });
  const chromeMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.14, metalness: 0.94 });
  const trimMat = new THREE.MeshStandardMaterial({ color: 0x11151c, roughness: 0.8 });
  const glassMat = new THREE.MeshPhysicalMaterial({
    color: 0x0b1526,
    roughness: 0.06,
    transparent: true,
    opacity: 0.66,
  });
  const amberBeaconMat = new THREE.MeshStandardMaterial({
    color: 0xf59e0b,
    emissive: 0xff8c00,
    emissiveIntensity: 6.8,
    roughness: 0.12,
  });

  // Ground contact shadow
  const shadow = new THREE.Mesh(
    new THREE.PlaneGeometry(3.1, 8.6),
    new THREE.MeshBasicMaterial({
      map: textures.contactShadowMap,
      transparent: true,
      opacity: 0.66,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
    })
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.025;
  root.add(shadow);

  // Heavy Chassis Frame Rails
  const chassis = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.38, 7.6), steelMat);
  chassis.position.set(0, 0.58, 0.2);
  chassis.castShadow = true;
  bodyGroup.add(chassis);

  // Commercial Heavy Truck Cab (front -Z: z = -3.7 to -1.1)
  const cabHood = new THREE.Mesh(new THREE.BoxGeometry(2.18, 0.84, 1.32), yellowPaintMat);
  cabHood.position.set(0, 1.12, -3.02);
  cabHood.castShadow = true;
  const cabBody = new THREE.Mesh(new THREE.BoxGeometry(2.22, 1.55, 1.48), yellowPaintMat);
  cabBody.position.set(0, 1.56, -1.78);
  cabBody.castShadow = true;
  const cabWindshield = new THREE.Mesh(new THREE.BoxGeometry(1.98, 0.64, 0.06), glassMat);
  cabWindshield.position.set(0, 1.88, -2.52);
  cabWindshield.rotation.x = -0.14;
  bodyGroup.add(cabHood, cabBody, cabWindshield);

  // Livery panels on cab doors + side toolboxes
  for (const s of [-1, 1]) {
    const doorDecal = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.72, 1.38), liveryMat);
    doorDecal.position.set(s * 1.12, 1.24, -1.78);
    const sideGlass = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.54, 1.05), glassMat);
    sideGlass.position.set(s * 1.12, 1.9, -1.78);
    // Twin vertical chrome exhaust stacks behind cab!
    const stack = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.065, 2.15, 10), chromeMat);
    stack.position.set(s * 1.04, 1.92, -0.96);
    // Side mirror bracket
    const mirror = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.32, 0.14), trimMat);
    mirror.position.set(s * 1.24, 1.76, -2.32);
    // Under-bed steel toolbox
    const toolbox = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.42, 1.25), steelMat);
    toolbox.position.set(s * 0.94, 0.68, -0.1);
    bodyGroup.add(doorDecal, sideGlass, stack, mirror, toolbox);
  }

  // Front Chrome Bumper, Grille & Bright LED Headlights
  const frontBumper = new THREE.Mesh(new THREE.BoxGeometry(2.3, 0.28, 0.22), chromeMat);
  frontBumper.position.set(0, 0.58, -3.72);
  const frontGrille = new THREE.Mesh(new THREE.BoxGeometry(1.42, 0.62, 0.08), chromeMat);
  frontGrille.position.set(0, 1.12, -3.69);
  const hlMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    emissive: 0xfff7d6,
    emissiveIntensity: 3.4,
  });
  for (const sx of [-0.88, 0.88]) {
    const hl = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.18, 0.06), hlMat);
    hl.position.set(sx, 0.96, -3.69);
    bodyGroup.add(hl);
  }
  bodyGroup.add(frontBumper, frontGrille);

  // Roof Flashing Amber Beacon Lightbar + Dynamic Orange Glow
  const beaconBar = new THREE.Mesh(new THREE.BoxGeometry(1.56, 0.14, 0.26), amberBeaconMat);
  beaconBar.position.set(0, 2.42, -1.85);
  const amberGlowMesh = new THREE.Mesh(
    new THREE.SphereGeometry(0.58, 12, 10),
    new THREE.MeshBasicMaterial({
      color: 0xff9500,
      transparent: true,
      opacity: 0.34,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );
  amberGlowMesh.position.set(0, 2.48, -1.85);
  const beaconLight = new THREE.PointLight(0xff9500, 0, 18, 1.8);
  beaconLight.position.set(0, 2.9, -1.85);
  bodyGroup.add(beaconBar, amberGlowMesh, beaconLight);

  // Steel Headache Rack / Winch Tower behind cab
  const rackPostL = new THREE.Mesh(new THREE.BoxGeometry(0.1, 1.55, 0.12), yellowPaintMat);
  rackPostL.position.set(-1.02, 1.65, -0.82);
  const rackPostR = new THREE.Mesh(new THREE.BoxGeometry(0.1, 1.55, 0.12), yellowPaintMat);
  rackPostR.position.set(1.02, 1.65, -0.82);
  const rackTop = new THREE.Mesh(new THREE.BoxGeometry(2.16, 0.18, 0.18), yellowPaintMat);
  rackTop.position.set(0, 2.38, -0.82);
  const rackBeacon = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.11, 0.14), amberBeaconMat);
  rackBeacon.position.set(0, 2.52, -0.82);
  bodyGroup.add(rackPostL, rackPostR, rackTop, rackBeacon);

  // Tilting Hydraulic Steel Flatbed Pivot (hinges at rear axle z = 2.0)
  const bedPivot = new THREE.Group();
  bedPivot.position.set(0, 0.88, 2.0);
  const deck = new THREE.Mesh(new THREE.BoxGeometry(2.38, 0.16, 5.15), deckMat);
  deck.position.set(0, 0.08, -0.22);
  deck.castShadow = true;
  deck.receiveShadow = true;
  bedPivot.add(deck);

  for (const s of [-1, 1]) {
    const sideRail = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.18, 5.15), yellowPaintMat);
    sideRail.position.set(s * 1.18, 0.2, -0.22);
    const sideStripe = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.16, 4.4), liveryMat);
    sideStripe.position.set(s * 1.19, 0.08, -0.22);
    bedPivot.add(sideRail, sideStripe);
  }
  // Hydraulic winch drum at front of flatbed
  const winchDrum = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.56, 12), steelMat);
  winchDrum.rotation.z = Math.PI / 2;
  winchDrum.position.set(0, 0.28, -2.55);
  bedPivot.add(winchDrum);

  // Steel Winch Cable stretching back from winch toward towed vehicle
  const winchCable = new THREE.Mesh(
    new THREE.CylinderGeometry(0.018, 0.018, 4.2, 8),
    chromeMat
  );
  winchCable.rotation.x = Math.PI / 2;
  winchCable.position.set(0, 0.24, -0.45);
  winchCable.visible = false;
  bedPivot.add(winchCable);

  bodyGroup.add(bedPivot);

  // 6 Heavy Commercial Wheels (2 front + 4 rear dual-axle!)
  const wheelSpinMeshes: THREE.Group[] = [];
  const wheelSpecs: Array<[number, number]> = [
    [-1.08, -2.58],
    [1.08, -2.58],
    [-1.08, 1.55],
    [1.08, 1.55],
    [-1.08, 2.65],
    [1.08, 2.65],
  ];
  for (const [wx, wz] of wheelSpecs) {
    const w = createWheelAssembly(0.46, 0.3, 'steel');
    w.position.set(wx, 0.46, wz);
    root.add(w);
    wheelSpinMeshes.push(w);
  }

  return {
    root,
    bodyGroup,
    wheelSpinMeshes,
    bedPivot,
    winchCable,
    amberBeaconMat,
    amberGlowMesh,
    beaconLight,
  };
}

/**
 * Composite 4-part boulevard streetlight.
 */
export function buildStreetLamp(facingSide: -1 | 1): THREE.Group {
  const group = new THREE.Group();
  const metalMat = new THREE.MeshStandardMaterial({ color: 0x525d6b, roughness: 0.42, metalness: 0.76 });
  const bulbMat = new THREE.MeshStandardMaterial({
    color: 0xfff8e7,
    emissive: 0xffd996,
    emissiveIntensity: 0.8,
    roughness: 0.2,
  });

  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.18, 0.5, 10), metalMat);
  base.position.y = 0.25;
  group.add(base);

  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.10, 6.2, 10), metalMat);
  pole.position.y = 3.35;
  group.add(pole);

  const arm = new THREE.Mesh(new THREE.BoxGeometry(1.45, 0.09, 0.09), metalMat);
  arm.position.set(facingSide * 0.68, 6.42, 0);
  group.add(arm);

  const lamp = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.08, 0.22), bulbMat);
  lamp.position.set(facingSide * 1.25, 6.35, 0);
  group.add(lamp);

  return group;
}

/**
 * Composite reflective roadworks traffic cone (bottom-center pivot).
 */
export function buildTrafficCone(): THREE.Group {
  const g = new THREE.Group();
  const baseMat = new THREE.MeshStandardMaterial({ color: 0x1c2128, roughness: 0.85 });
  const orangeMat = new THREE.MeshStandardMaterial({ color: 0xf97316, roughness: 0.45 });
  const stripeMat = new THREE.MeshStandardMaterial({
    color: 0xf8fafc,
    emissive: 0xffffff,
    emissiveIntensity: 0.25,
    roughness: 0.25,
  });

  const base = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.06, 0.42), baseMat);
  base.position.y = 0.03;
  g.add(base);

  const cone = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.17, 0.66, 12), orangeMat);
  cone.position.y = 0.38;
  cone.castShadow = true;
  g.add(cone);

  const band = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.125, 0.18, 12), stripeMat);
  band.position.y = 0.45;
  g.add(band);

  return g;
}

/**
 * Composite roadworks warning barrier with flashing amber beacon.
 */
export function buildRoadworkBarrier(): { group: THREE.Group; beaconMat: THREE.MeshStandardMaterial } {
  const group = new THREE.Group();
  const metalMat = new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.45, metalness: 0.7 });
  const redMat = new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.4 });
  const whiteMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.35 });
  const beaconMat = new THREE.MeshStandardMaterial({
    color: 0xf59e0b,
    emissive: 0xff9500,
    emissiveIntensity: 2.2,
    roughness: 0.2,
  });

  for (const x of [-0.75, 0.75]) {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.07, 1.05, 0.07), metalMat);
    leg.position.set(x, 0.525, 0);
    group.add(leg);
    const foot = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.05, 0.55), metalMat);
    foot.position.set(x, 0.025, 0);
    group.add(foot);
  }

  for (let i = 0; i < 6; i++) {
    const seg = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.28, 0.06), i % 2 === 0 ? redMat : whiteMat);
    seg.position.set(-0.7 + i * 0.28, 0.84, 0);
    seg.castShadow = true;
    group.add(seg);
  }

  const beacon = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.09, 0.16, 12), beaconMat);
  beacon.position.set(0, 1.08, 0);
  group.add(beacon);

  return { group, beaconMat };
}

/**
 * Real-time automotive sheet-metal crumpling ("chapa batida"):
 * Indents body mesh vertices inward at the exact local impact point with metallic fold creases
 * and bare-metal scrape darkening in the crushed zone, storing original geometry for instant restore.
 */
export function deformVehicleSheetMetal(
  mesh: THREE.Mesh | undefined,
  localImpact: THREE.Vector3,
  inwardDir: THREE.Vector3,
  radius: number,
  depth: number
): void {
  if (!mesh || !mesh.geometry) return;
  const geo = mesh.geometry as THREE.BufferGeometry;
  const posAttr = geo.attributes.position as THREE.BufferAttribute | undefined;
  if (!posAttr) return;

  if (!geo.userData._origPos) {
    geo.userData._origPos = new Float32Array(posAttr.array as Float32Array);
  }
  const origPos = geo.userData._origPos as Float32Array;

  let colorAttr = geo.attributes.color as THREE.BufferAttribute | undefined;
  if (!colorAttr) {
    const colors = new Float32Array(posAttr.count * 3);
    colors.fill(1.0);
    colorAttr = new THREE.BufferAttribute(colors, 3);
    geo.setAttribute('color', colorAttr);
    const mat = mesh.material;
    if (Array.isArray(mat)) {
      mat.forEach((m) => {
        if ('vertexColors' in m) {
          (m as THREE.MeshStandardMaterial).vertexColors = true;
          m.needsUpdate = true;
        }
      });
    } else if (mat && 'vertexColors' in mat) {
      (mat as THREE.MeshStandardMaterial).vertexColors = true;
      mat.needsUpdate = true;
    }
  }

  const rSq = radius * radius;
  const dirLen = inwardDir.length() || 1;
  const dxDir = inwardDir.x / dirLen;
  const dyDir = inwardDir.y / dirLen;
  const dzDir = inwardDir.z / dirLen;
  let modified = false;

  for (let i = 0; i < posAttr.count; i++) {
    const vx = posAttr.getX(i);
    const vy = posAttr.getY(i);
    const vz = posAttr.getZ(i);

    const ox = vx - localImpact.x;
    const oy = vy - localImpact.y;
    const oz = vz - localImpact.z;
    const distSq = ox * ox + oy * oy + oz * oz;
    if (distSq >= rSq) continue;

    const dist = Math.sqrt(distSq);
    const t = 1 - dist / radius;
    const falloff = t * t;

    // Sharp automotive sheet-metal buckle ridges instead of smooth rubbery dent
    const crease =
      0.72 +
      0.28 * Math.sin(vx * 13.5 + vz * 11.2) * Math.cos(vy * 15.0 - vx * 6.5);
    const push = depth * falloff * crease;
    // Slight outward lip/rim buckle near the edge of the dent
    const lipOut = t > 0.15 && t < 0.45 ? 0.018 * depth * Math.sin((t - 0.15) * Math.PI / 0.3) : 0;

    let nx = vx + dxDir * push + (ox / (dist + 0.08)) * lipOut;
    let ny = vy + dyDir * push + falloff * 0.035 * Math.sin(vx * 11 + vz * 9);
    let nz = vz + dzDir * push + (oz / (dist + 0.08)) * lipOut;

    // Clamp max cumulative crumple per vertex so hull never collapses inside-out
    const origX = origPos[i * 3];
    const origY = origPos[i * 3 + 1];
    const origZ = origPos[i * 3 + 2];
    const maxDent = 0.42;
    const curDx = nx - origX;
    const curDy = ny - origY;
    const curDz = nz - origZ;
    const curMag = Math.hypot(curDx, curDy, curDz);
    if (curMag > maxDent) {
      const s = maxDent / curMag;
      nx = origX + curDx * s;
      ny = origY + curDy * s;
      nz = origZ + curDz * s;
    }

    posAttr.setXYZ(i, nx, ny, nz);

    // Metallic paint scrape & dark crease shading right inside the dented sheet metal
    const scrapeDark = Math.max(0.38, 1 - falloff * 0.62);
    const prevR = colorAttr.getX(i);
    const prevG = colorAttr.getY(i);
    const prevB = colorAttr.getZ(i);
    colorAttr.setXYZ(
      i,
      Math.min(prevR, scrapeDark),
      Math.min(prevG, scrapeDark * 0.98),
      Math.min(prevB, scrapeDark * 0.96)
    );
    modified = true;
  }

  if (modified) {
    posAttr.needsUpdate = true;
    colorAttr.needsUpdate = true;
    geo.computeVertexNormals();
  }
}

/**
 * Restores a dented vehicle body mesh back to its pristine factory sheet-metal shape & finish.
 */
export function restoreVehicleSheetMetal(mesh: THREE.Mesh | undefined): void {
  if (!mesh || !mesh.geometry) return;
  const geo = mesh.geometry as THREE.BufferGeometry;
  const origPos = geo.userData._origPos as Float32Array | undefined;
  const posAttr = geo.attributes.position as THREE.BufferAttribute | undefined;
  if (origPos && posAttr) {
    (posAttr.array as Float32Array).set(origPos);
    posAttr.needsUpdate = true;
    geo.computeVertexNormals();
  }
  const colorAttr = geo.attributes.color as THREE.BufferAttribute | undefined;
  if (colorAttr) {
    (colorAttr.array as Float32Array).fill(1.0);
    colorAttr.needsUpdate = true;
  }
}

export type DetachedCarPartKind =
  | 'bumper'
  | 'fender_sheet'
  | 'hood_sheet'
  | 'wing_mirror'
  | 'hubcap'
  | 'glass_shard'
  | 'spark_streak';

/**
 * Builds recognizable, realistic bent/broken automotive parts (twisted bumper cover, creased sheet-metal
 * fender/hood panel, side wing mirror, 5-spoke alloy hubcap, jagged triangular glass splinter, spark streak)
 * so collisions NEVER look like tiny blocky cubes scattering!
 */
export function buildDetachedCarPart(
  kind: DetachedCarPartKind,
  paintHex: number
): THREE.Group {
  const group = new THREE.Group();

  const makePaintSheetMat = () =>
    new THREE.MeshPhysicalMaterial({
      color: paintHex,
      metalness: 0.58,
      roughness: 0.34,
      clearcoat: 0.65,
      side: THREE.DoubleSide,
    });

  if (kind === 'bumper') {
    // Curved, twisted automotive bumper fascia with recessed lower air-intake grille & scraped plastic trim
    const trimMat = new THREE.MeshStandardMaterial({
      color: 0x1e242c,
      roughness: 0.68,
      metalness: 0.14,
      side: THREE.DoubleSide,
    });
    const paintMat = makePaintSheetMat();

    const shellGeo = new THREE.PlaneGeometry(1.52, 0.30, 12, 3);
    const p = shellGeo.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < p.count; i++) {
      const vx = p.getX(i);
      const vy = p.getY(i);
      const nx = vx / 0.76; // -1..1
      // Authentic wrap-around automotive bumper curvature + crash twist/kink on one side
      const wrapZ = nx * nx * 0.28;
      const crashKink = nx > 0.15 ? (nx - 0.15) * 0.14 * Math.sin(nx * 5) : 0;
      const twistY = nx * 0.06;
      const lipZ = vy < -0.08 ? 0.04 : 0;
      p.setXYZ(i, vx, vy + twistY, wrapZ + crashKink + lipZ);
    }
    shellGeo.computeVertexNormals();
    const shell = new THREE.Mesh(shellGeo, paintMat);
    shell.castShadow = true;

    const lowerLipGeo = new THREE.PlaneGeometry(1.16, 0.12, 8, 2);
    const lp = lowerLipGeo.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < lp.count; i++) {
      const vx = lp.getX(i);
      const nx = vx / 0.58;
      lp.setZ(i, nx * nx * 0.14 - 0.015);
    }
    lowerLipGeo.computeVertexNormals();
    const lowerGrille = new THREE.Mesh(lowerLipGeo, trimMat);
    lowerGrille.position.set(0, -0.075, 0.01);

    group.add(shell, lowerGrille);
    return group;
  }

  if (kind === 'fender_sheet' || kind === 'hood_sheet') {
    // Thin, organically bent & creased sheet-metal panel (fender arch or torn hood corner)
    const w = kind === 'hood_sheet' ? 0.84 : 0.66;
    const h = kind === 'hood_sheet' ? 0.58 : 0.36;
    const geo = new THREE.PlaneGeometry(w, h, 8, 5);
    const pos = geo.attributes.position as THREE.BufferAttribute;
    const foldAngle = 0.25 + Math.random() * 0.35;
    for (let i = 0; i < pos.count; i++) {
      const vx = pos.getX(i);
      const vy = pos.getY(i);
      // Irregular torn outline + realistic sharp metallic bend/crease across the middle
      const tearX = vx * (1 + 0.12 * Math.sin(vy * 9.5 + vx * 5.0));
      const tearY = vy * (1 + 0.12 * Math.cos(vx * 8.2));
      const bendZ =
        Math.abs(vx) * foldAngle +
        Math.sin(vx * 7.5 + vy * 6.0) * 0.055 +
        (kind === 'fender_sheet' ? -Math.pow(vx / (w * 0.5), 2) * 0.09 : 0);
      pos.setXYZ(i, tearX, tearY, bendZ);
    }
    geo.computeVertexNormals();
    const sheet = new THREE.Mesh(geo, makePaintSheetMat());
    sheet.castShadow = true;
    group.add(sheet);
    return group;
  }

  if (kind === 'wing_mirror') {
    const trimMat = new THREE.MeshStandardMaterial({ color: 0x181c22, roughness: 0.65, metalness: 0.15 });
    const glassMat = new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.08, metalness: 0.92 });
    const paintMat = makePaintSheetMat();

    const stalk = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.025, 0.13, 8), trimMat);
    stalk.rotation.z = Math.PI / 2;
    stalk.position.set(-0.07, -0.01, 0);

    const housing = new THREE.Mesh(new THREE.SphereGeometry(0.085, 10, 8), paintMat);
    housing.scale.set(1.25, 0.72, 0.68);
    housing.position.set(0.03, 0.01, 0);

    const mirrorGlass = new THREE.Mesh(new THREE.PlaneGeometry(0.15, 0.095), glassMat);
    mirrorGlass.position.set(0.03, 0.01, 0.056);

    group.add(stalk, housing, mirrorGlass);
    return group;
  }

  if (kind === 'hubcap') {
    const alloyMat = new THREE.MeshStandardMaterial({ color: 0xd4dce6, roughness: 0.24, metalness: 0.85 });
    const darkMat = new THREE.MeshStandardMaterial({ color: 0x1e2530, roughness: 0.55, metalness: 0.4 });
    const outerRim = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.028, 8, 20), alloyMat);
    const backing = new THREE.Mesh(new THREE.CylinderGeometry(0.23, 0.23, 0.022, 18), darkMat);
    backing.rotation.x = Math.PI / 2;
    const centerCap = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.06, 0.035, 12), alloyMat);
    centerCap.rotation.x = Math.PI / 2;
    group.add(outerRim, backing, centerCap);
    for (let s = 0; s < 5; s++) {
      const a = (s * Math.PI * 2) / 5;
      const spoke = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.21, 0.024), alloyMat);
      spoke.position.set(Math.cos(a) * 0.11, Math.sin(a) * 0.11, 0.008);
      spoke.rotation.z = a - Math.PI / 2;
      group.add(spoke);
    }
    return group;
  }

  if (kind === 'glass_shard') {
    // Sharp, thin irregular triangular safety-glass splinter (NEVER a thick cube!)
    const s = 0.065 + Math.random() * 0.085;
    const triGeo = new THREE.BufferGeometry();
    const verts = new Float32Array([
      -s * 0.65, -s * 0.35, 0,
      s * 0.85, -s * 0.18, 0,
      -s * 0.12, s * 0.92, 0,
    ]);
    triGeo.setAttribute('position', new THREE.BufferAttribute(verts, 3));
    triGeo.computeVertexNormals();
    const glassMat = new THREE.MeshStandardMaterial({
      color: 0xe0f2fe,
      roughness: 0.08,
      metalness: 0.25,
      transparent: true,
      opacity: 0.72,
      side: THREE.DoubleSide,
    });
    const shard = new THREE.Mesh(triGeo, glassMat);
    group.add(shard);
    return group;
  }

  // 'spark_streak': ultra-thin glowing orange/gold metallic impact spark
  const sparkMat = new THREE.MeshBasicMaterial({ color: 0xffd166 });
  const streak = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.003, 0.32, 5), sparkMat);
  streak.rotation.x = Math.PI / 2;
  group.add(streak);
  return group;
}

