import * as THREE from 'three';
import type { WeatherMode, WiperMode } from './types';

export interface WeatherLightingMods {
  fogDensityMultiplier: number;
  fogTintHex: number;
  fogTintWeight: number;
  sunIntensityScale: number;
  hemiIntensityScale: number;
  skyDarken: number;
  lightningFlash: number;
}

/**
 * Lightweight, mobile-friendly 3D weather system for Three.js:
 * - Instanced / LineSegments falling rain volume anchored around the player vehicle (zero GC)
 * - Volumetric-style rear tire water spray plumes on wet asphalt
 * - Animated GLSL windshield raindrop shader cleared live by the 3D wiper blades
 * - Storm lightning flashes + wet asphalt PBR reflectivity modulation
 */
export class WeatherSystem {
  public mode: WeatherMode = 'clear';
  public wiperMode: WiperMode = 'off';
  public wetness = 0; // 0 = dry, 1 = soaked
  public wiperPhase = 0; // 0..1 sweep progress
  public wiperAngleRad = 0;

  private readonly rainCount = 1500;
  private readonly rainVolumeXZ = 52;
  private readonly rainVolumeY = 26;
  private rainLines: THREE.LineSegments;
  private rainPositions: Float32Array;
  private rainSeeds: Float32Array;
  private rainMat: THREE.LineBasicMaterial;

  // Volumetric-style rear tire wet spray mist particles
  private sprayPoints: THREE.Points;
  private sprayPositions: Float32Array;
  private sprayLife: Float32Array;
  private sprayVel: Float32Array;
  private sprayMat: THREE.PointsMaterial;
  private readonly sprayCount = 120;

  // Storm lightning state
  private lightningCooldown = 9;
  private lightningFlash = 0;
  private pendingThunder = false;

  // Windshield raindrop ShaderMaterial (attached onto player car front glass)
  public readonly windshieldRainMat: THREE.ShaderMaterial;

  constructor(scene: THREE.Scene) {
    // 1. Falling Rain Streaks (Single draw-call LineSegments, zero per-frame allocations)
    const rainGeo = new THREE.BufferGeometry();
    this.rainPositions = new Float32Array(this.rainCount * 2 * 3);
    this.rainSeeds = new Float32Array(this.rainCount * 4); // xOff, yOff, zOff, speedMul

    let s = 918273;
    const rand = () => {
      s = (s * 16807) % 2147483647;
      return (s - 1) / 2147483646;
    };

    for (let i = 0; i < this.rainCount; i++) {
      this.rainSeeds[i * 4 + 0] = (rand() - 0.5) * this.rainVolumeXZ;
      this.rainSeeds[i * 4 + 1] = rand() * this.rainVolumeY;
      this.rainSeeds[i * 4 + 2] = (rand() - 0.5) * this.rainVolumeXZ;
      this.rainSeeds[i * 4 + 3] = 0.8 + rand() * 0.55;
    }

    rainGeo.setAttribute('position', new THREE.BufferAttribute(this.rainPositions, 3));
    this.rainMat = new THREE.LineBasicMaterial({
      color: 0xcbe2f6,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      blending: THREE.NormalBlending,
    });
    this.rainLines = new THREE.LineSegments(rainGeo, this.rainMat);
    this.rainLines.frustumCulled = false;
    this.rainLines.visible = false;
    scene.add(this.rainLines);

    // 2. Volumetric-Style Tire Spray Mist (soft radial procedural sprite texture)
    const sprayTex = this.createMistSpriteTexture();
    const sprayGeo = new THREE.BufferGeometry();
    this.sprayPositions = new Float32Array(this.sprayCount * 3);
    this.sprayLife = new Float32Array(this.sprayCount);
    this.sprayVel = new Float32Array(this.sprayCount * 3);
    for (let i = 0; i < this.sprayCount; i++) {
      this.sprayLife[i] = rand();
    }
    sprayGeo.setAttribute('position', new THREE.BufferAttribute(this.sprayPositions, 3));
    this.sprayMat = new THREE.PointsMaterial({
      map: sprayTex,
      color: 0xdbeafe,
      size: 1.55,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      sizeAttenuation: true,
    });
    this.sprayPoints = new THREE.Points(sprayGeo, this.sprayMat);
    this.sprayPoints.frustumCulled = false;
    this.sprayPoints.visible = false;
    scene.add(this.sprayPoints);

    // 3. Animated Windshield Raindrops & Wiper-Clear Shader (Cockpit realism!)
    this.windshieldRainMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      uniforms: {
        uTime: { value: 0 },
        uRainIntensity: { value: 0 },
        uWiperSweep: { value: 0 }, // 0..1 angular position across glass
        uWiperActive: { value: 0 },
      },
      vertexShader: `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform float uTime;
        uniform float uRainIntensity;
        uniform float uWiperSweep;
        uniform float uWiperActive;
        varying vec2 vUv;

        float hash21(vec2 p) {
          p = fract(p * vec2(123.34, 456.21));
          p += dot(p, p + 45.32);
          return fract(p.x * p.y);
        }

        float dropletLayer(vec2 uv, float t, float scale) {
          vec2 st = uv * vec2(scale * 1.45, scale);
          float colId = floor(st.x);
          float shift = hash21(vec2(colId, scale)) * 6.28;
          st.y += t * (0.45 + 0.35 * hash21(vec2(colId, 13.7))) + shift;
          vec2 cell = floor(st);
          vec2 f = fract(st) - 0.5;
          float n = hash21(cell);
          float xOff = (n - 0.5) * 0.48 + sin(st.y * 2.2 + n * 10.0) * 0.08;
          float yOff = sin(t * 1.6 + n * 18.0) * 0.22;
          vec2 p = f - vec2(xOff, yOff);
          p.y *= 0.65; // elongated raindrop bead
          float d = length(p);
          float drop = smoothstep(0.24, 0.06, d) * step(0.42, n);
          // Thin trailing streak above droplet
          float trailX = smoothstep(0.08, 0.015, abs(f.x - xOff));
          float trailY = smoothstep(0.0, 0.45, f.y - yOff) * smoothstep(0.5, 0.05, f.y - yOff);
          float trail = trailX * trailY * 0.38 * step(0.55, n);
          return clamp(drop + trail, 0.0, 1.0);
        }

        void main() {
          if (uRainIntensity < 0.01) discard;
          float d1 = dropletLayer(vUv, uTime * 1.15, 11.0);
          float d2 = dropletLayer(vUv + vec2(0.37, 0.19), uTime * 0.85, 19.0) * 0.72;
          float drops = clamp(d1 + d2, 0.0, 1.0);

          // Wiper arc clearance: two semi-circular wipe zones from bottom of windshield
          float clearMask = 1.0;
          if (uWiperActive > 0.5) {
            vec2 pLeft = vUv - vec2(0.28, 0.02);
            vec2 pRight = vUv - vec2(0.72, 0.02);
            float inArc = step(length(pLeft), 0.78) + step(length(pRight), 0.78);
            if (inArc > 0.5) {
              // Cleared recently by sweeping blade (leaves subtle water film near edges)
              float bladeDist = abs(vUv.x - mix(0.12, 0.88, uWiperSweep));
              clearMask = mix(0.22, 0.65, smoothstep(0.0, 0.45, bladeDist));
            }
          }

          float mist = uRainIntensity * 0.10 * clearMask;
          float alpha = clamp((drops * 0.58 * uRainIntensity * clearMask) + mist, 0.0, 0.72);
          vec3 col = mix(vec3(0.72, 0.82, 0.92), vec3(0.95, 0.98, 1.0), drops);
          gl_FragColor = vec4(col, alpha);
        }
      `,
    });
  }

  private createMistSpriteTexture(): THREE.CanvasTexture {
    const canvas = document.createElement('canvas');
    canvas.width = 64;
    canvas.height = 64;
    const ctx = canvas.getContext('2d')!;
    const grad = ctx.createRadialGradient(32, 32, 2, 32, 32, 30);
    grad.addColorStop(0, 'rgba(226, 238, 250, 0.42)');
    grad.addColorStop(0.5, 'rgba(195, 215, 235, 0.18)');
    grad.addColorStop(1, 'rgba(180, 200, 225, 0.0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 64, 64);
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  public setWeatherMode(mode: WeatherMode): void {
    this.mode = mode;
    if (mode === 'clear') {
      this.lightningFlash = 0;
    } else if (mode === 'rain' && this.wiperMode === 'off') {
      this.wiperMode = 'slow';
    } else if (mode === 'storm') {
      this.wiperMode = 'fast';
      this.lightningCooldown = 3.5;
    }
  }

  public cycleWiperMode(): WiperMode {
    const order: WiperMode[] = ['off', 'slow', 'fast'];
    const next = order[(order.indexOf(this.wiperMode) + 1) % order.length];
    this.wiperMode = next;
    return next;
  }

  public setWiperMode(mode: WiperMode): void {
    this.wiperMode = mode;
  }

  /** Consumes a pending thunder audio event once per lightning bolt */
  public consumeThunderTrigger(): boolean {
    if (this.pendingThunder) {
      this.pendingThunder = false;
      return true;
    }
    return false;
  }

  public update(
    dt: number,
    elapsedSec: number,
    carX: number,
    carZ: number,
    carYaw: number,
    carSpeedMs: number,
    isCockpitCam: boolean
  ): WeatherLightingMods {
    const targetWet = this.mode === 'storm' ? 1.0 : this.mode === 'rain' ? 0.68 : 0.0;
    this.wetness = THREE.MathUtils.damp(this.wetness, targetWet, this.mode === 'clear' ? 0.65 : 1.4, dt);

    const rainIntensity = this.mode === 'storm' ? 1.0 : this.mode === 'rain' ? 0.58 : 0.0;

    // 1. Update 3D falling rain volume around player vehicle
    if (rainIntensity > 0.01) {
      this.rainLines.visible = true;
      this.rainMat.opacity = this.mode === 'storm' ? 0.44 : 0.28;
      const fallSpeed = this.mode === 'storm' ? 32 : 22;
      const streakLen = this.mode === 'storm' ? 1.35 : 0.85;
      const windX = this.mode === 'storm' ? 5.2 : 1.6;
      const windZ = this.mode === 'storm' ? 2.4 : 0.7;

      const posAttr = this.rainLines.geometry.attributes.position as THREE.BufferAttribute;
      const arr = this.rainPositions;
      const halfXZ = this.rainVolumeXZ * 0.5;

      for (let i = 0; i < this.rainCount; i++) {
        const idx4 = i * 4;
        let rx = this.rainSeeds[idx4 + 0];
        let ry = this.rainSeeds[idx4 + 1];
        let rz = this.rainSeeds[idx4 + 2];
        const sMul = this.rainSeeds[idx4 + 3];

        ry -= fallSpeed * sMul * dt;
        rx += windX * sMul * dt;
        rz += windZ * sMul * dt;

        if (ry < 0) ry += this.rainVolumeY;
        if (rx > halfXZ) rx -= this.rainVolumeXZ;
        if (rx < -halfXZ) rx += this.rainVolumeXZ;
        if (rz > halfXZ) rz -= this.rainVolumeXZ;
        if (rz < -halfXZ) rz += this.rainVolumeXZ;

        this.rainSeeds[idx4 + 0] = rx;
        this.rainSeeds[idx4 + 1] = ry;
        this.rainSeeds[idx4 + 2] = rz;

        const wx = carX + rx;
        const wy = ry;
        const wz = carZ + rz;

        const pIdx = i * 6;
        arr[pIdx + 0] = wx;
        arr[pIdx + 1] = wy;
        arr[pIdx + 2] = wz;
        arr[pIdx + 3] = wx - (windX / fallSpeed) * streakLen;
        arr[pIdx + 4] = wy + streakLen;
        arr[pIdx + 5] = wz - (windZ / fallSpeed) * streakLen;
      }
      posAttr.needsUpdate = true;
    } else {
      this.rainLines.visible = false;
    }

    // 2. Volumetric-style rear tire water spray mist when driving fast on wet roads
    const speedAbs = Math.abs(carSpeedMs);
    if (this.wetness > 0.25 && speedAbs > 5.5) {
      this.sprayPoints.visible = true;
      this.sprayMat.opacity = Math.min(0.42, (speedAbs / 28) * this.wetness * 0.45);
      const sinY = Math.sin(carYaw);
      const cosY = Math.cos(carYaw);
      const posAttr = this.sprayPoints.geometry.attributes.position as THREE.BufferAttribute;

      for (let i = 0; i < this.sprayCount; i++) {
        this.sprayLife[i] += dt * (1.8 + (i % 5) * 0.25);
        if (this.sprayLife[i] >= 1.0) {
          this.sprayLife[i] -= 1.0;
          const wheelSide = i % 2 === 0 ? -0.78 : 0.78;
          // Rear wheel contact point behind car
          const rearOffset = 1.55;
          const sx = carX + cosY * wheelSide + sinY * rearOffset;
          const sz = carZ - sinY * wheelSide + cosY * rearOffset;
          this.sprayPositions[i * 3 + 0] = sx + (Math.random() - 0.5) * 0.25;
          this.sprayPositions[i * 3 + 1] = 0.22 + Math.random() * 0.22;
          this.sprayPositions[i * 3 + 2] = sz + (Math.random() - 0.5) * 0.25;

          this.sprayVel[i * 3 + 0] = sinY * speedAbs * 0.22 + (Math.random() - 0.5) * 1.1;
          this.sprayVel[i * 3 + 1] = 0.65 + Math.random() * 0.95;
          this.sprayVel[i * 3 + 2] = cosY * speedAbs * 0.22 + (Math.random() - 0.5) * 1.1;
        } else {
          this.sprayPositions[i * 3 + 0] += this.sprayVel[i * 3 + 0] * dt;
          this.sprayPositions[i * 3 + 1] += this.sprayVel[i * 3 + 1] * dt;
          this.sprayPositions[i * 3 + 2] += this.sprayVel[i * 3 + 2] * dt;
          this.sprayVel[i * 3 + 1] -= 1.2 * dt;
        }
      }
      posAttr.needsUpdate = true;
    } else {
      this.sprayPoints.visible = false;
    }

    // 3. Windshield wipers kinematics & raindrop glass shader uniforms
    if (this.wiperMode !== 'off') {
      const freq = this.wiperMode === 'fast' ? 5.6 : 3.2;
      this.wiperPhase = (this.wiperPhase + dt * freq) % (Math.PI * 2);
      const sweep = 0.5 - 0.5 * Math.cos(this.wiperPhase); // 0..1..0 smooth sinusoidal sweep
      this.wiperAngleRad = sweep * 1.18;
      this.windshieldRainMat.uniforms.uWiperSweep.value = sweep;
      this.windshieldRainMat.uniforms.uWiperActive.value = 1.0;
    } else {
      this.wiperAngleRad = THREE.MathUtils.damp(this.wiperAngleRad, 0, 8, dt);
      this.windshieldRainMat.uniforms.uWiperActive.value = 0.0;
    }

    this.windshieldRainMat.uniforms.uTime.value = elapsedSec;
    this.windshieldRainMat.uniforms.uRainIntensity.value =
      isCockpitCam ? rainIntensity : rainIntensity * 0.55;

    // 4. Storm Lightning Flashes
    if (this.mode === 'storm') {
      this.lightningCooldown -= dt;
      if (this.lightningCooldown <= 0) {
        this.lightningFlash = 1.0;
        this.pendingThunder = true;
        this.lightningCooldown = 7.5 + Math.random() * 9.5;
      }
      if (this.lightningFlash > 0) {
        this.lightningFlash = Math.max(0, this.lightningFlash - dt * 3.8);
      }
    } else {
      this.lightningFlash = 0;
    }

    return {
      fogDensityMultiplier: this.mode === 'storm' ? 1.85 : this.mode === 'rain' ? 1.38 : 1.0,
      fogTintHex: this.mode === 'storm' ? 0x3b485b : 0x7c8ea3,
      fogTintWeight: this.mode === 'storm' ? 0.68 : this.mode === 'rain' ? 0.42 : 0.0,
      sunIntensityScale: this.mode === 'storm' ? 0.42 : this.mode === 'rain' ? 0.68 : 1.0,
      hemiIntensityScale: this.mode === 'storm' ? 0.78 : this.mode === 'rain' ? 0.88 : 1.0,
      skyDarken: this.mode === 'storm' ? 0.52 : this.mode === 'rain' ? 0.28 : 0.0,
      lightningFlash: this.lightningFlash,
    };
  }

  public dispose(): void {
    this.rainLines.geometry.dispose();
    this.rainMat.dispose();
    this.sprayPoints.geometry.dispose();
    this.sprayMat.map?.dispose();
    this.sprayMat.dispose();
    this.windshieldRainMat.dispose();
  }
}
