import * as THREE from 'three';
import { GLTFLoader, type GLTF } from 'three/addons/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';
import { RGBELoader } from 'three/addons/loaders/RGBELoader.js';

/**
 * Drop-in Realistic 3D Asset Manifest.
 * By default every URL is `null` so the simulator runs with 100% procedural
 * geometry & textures (ZERO 404 network errors).
 *
 * When you place your own `.glb` (Draco-compressed), `.hdr`, or PBR textures
 * inside `public/assets/3d/...` (or a Supabase Storage public bucket) and fill
 * the URLs below, the engine automatically loads them with shadows, PBR
 * reflections, automatic ground-center normalization, and skeletal animations.
 */
export interface RealismAssetManifest {
  /** Optional local path to Draco WASM decoder folder (e.g. '/draco/') */
  dracoDecoderPath: string | null;
  /** Optional HDRI sky & reflection map (.hdr) for photorealistic car paint & wet road reflections */
  hdriEnvironmentUrl: string | null;
  /** Player driving-school vehicle (.glb, facing -Z, ~4.5m long) */
  playerCarGlbUrl: string | null;
  /** AI Traffic vehicles (.glb) */
  trafficVehicles: Partial<Record<'sedan' | 'suv' | 'hatchback' | 'van' | 'bus' | 'truck' | 'motorcycle', string | null>>;
  /** Rigged pedestrians with 'Walk' and 'Idle' animation clips (.glb) */
  pedestrianGlbUrls: string[];
  /** Modular realistic buildings (.glb) */
  buildingGlbUrls: string[];
  /** Realistic trees & palms (.glb) */
  treeGlbUrls: string[];
  /** Distant mountain / rock ridge meshes (.glb) */
  mountainGlbUrls: string[];
  /** Optional real PBR road textures (Albedo + Normal + Roughness) */
  roadPbr: {
    albedoUrl: string | null;
    normalUrl: string | null;
    roughnessUrl: string | null;
  };
}

export const REALISM_ASSET_MANIFEST: RealismAssetManifest = {
  dracoDecoderPath: null,
  hdriEnvironmentUrl: null,
  playerCarGlbUrl: null,
  trafficVehicles: {
    sedan: null,
    suv: null,
    hatchback: null,
    van: null,
    bus: null,
    truck: null,
    motorcycle: null,
  },
  pedestrianGlbUrls: [],
  buildingGlbUrls: [],
  treeGlbUrls: [],
  mountainGlbUrls: [],
  roadPbr: {
    albedoUrl: null,
    normalUrl: null,
    roughnessUrl: null,
  },
};

export interface LoadedGltfAsset {
  scene: THREE.Group;
  animations: THREE.AnimationClip[];
}

/**
 * Manages optional external `.glb`, `.hdr`, and PBR textures with caching,
 * ground-bottom-center pivot normalization, and graceful fallback to procedural assets.
 */
export class RealismAssetLoader {
  private gltfLoader: GLTFLoader;
  private dracoLoader: DRACOLoader | null = null;
  private rgbeLoader: RGBELoader;
  private textureLoader: THREE.TextureLoader;
  private gltfCache = new Map<string, LoadedGltfAsset>();
  private manifest: RealismAssetManifest;

  constructor(manifest: RealismAssetManifest = REALISM_ASSET_MANIFEST) {
    this.manifest = manifest;
    this.gltfLoader = new GLTFLoader();
    this.rgbeLoader = new RGBELoader();
    this.textureLoader = new THREE.TextureLoader();

    if (manifest.dracoDecoderPath) {
      this.dracoLoader = new DRACOLoader();
      this.dracoLoader.setDecoderPath(manifest.dracoDecoderPath);
      this.gltfLoader.setDRACOLoader(this.dracoLoader);
    }
  }

  public getManifest(): RealismAssetManifest {
    return this.manifest;
  }

  public hasAnyExternalAssets(): boolean {
    const m = this.manifest;
    return Boolean(
      m.hdriEnvironmentUrl ||
        m.playerCarGlbUrl ||
        m.pedestrianGlbUrls.length > 0 ||
        m.buildingGlbUrls.length > 0 ||
        m.treeGlbUrls.length > 0 ||
        m.mountainGlbUrls.length > 0 ||
        m.roadPbr.albedoUrl ||
        Object.values(m.trafficVehicles).some(Boolean)
    );
  }

  /**
   * Loads an HDRI equirectangular environment map (.hdr) via PMREMGenerator
   * and binds it to `scene.environment` for lifelike car paint & wet road reflections.
   */
  public async applyHdriIfConfigured(
    scene: THREE.Scene,
    renderer: THREE.WebGLRenderer
  ): Promise<boolean> {
    if (!this.manifest.hdriEnvironmentUrl) return false;
    try {
      const hdrTex = await new Promise<THREE.DataTexture>((resolve, reject) => {
        this.rgbeLoader.load(this.manifest.hdriEnvironmentUrl!, resolve, undefined, reject);
      });
      hdrTex.mapping = THREE.EquirectangularReflectionMapping;
      const pmrem = new THREE.PMREMGenerator(renderer);
      pmrem.compileEquirectangularShader();
      const envTex = pmrem.fromEquirectangular(hdrTex).texture;
      scene.environment = envTex;
      hdrTex.dispose();
      pmrem.dispose();
      return true;
    } catch {
      return false;
    }
  }

  /**
   * Loads optional real PBR asphalt textures (albedo/normal/roughness) and applies them
   * cleanly to the road's MeshStandardMaterial with anisotropic filtering.
   */
  public async applyRoadPbrIfConfigured(
    roadMat: THREE.MeshStandardMaterial,
    maxAnisotropy: number,
    repeatY: number
  ): Promise<boolean> {
    const { albedoUrl, normalUrl, roughnessUrl } = this.manifest.roadPbr;
    if (!albedoUrl && !normalUrl && !roughnessUrl) return false;

    const loadTex = (url: string, isColor: boolean) =>
      new Promise<THREE.Texture>((resolve, reject) => {
        this.textureLoader.load(
          url,
          (tex) => {
            tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
            tex.wrapS = THREE.RepeatWrapping;
            tex.wrapT = THREE.RepeatWrapping;
            tex.repeat.set(1, repeatY);
            tex.anisotropy = maxAnisotropy;
            tex.needsUpdate = true;
            resolve(tex);
          },
          undefined,
          reject
        );
      });

    try {
      if (albedoUrl) roadMat.map = await loadTex(albedoUrl, true);
      if (normalUrl) {
        roadMat.normalMap = await loadTex(normalUrl, false);
        roadMat.normalScale.set(0.85, 0.85);
      }
      if (roughnessUrl) roadMat.roughnessMap = await loadTex(roughnessUrl, false);
      roadMat.needsUpdate = true;
      return true;
    } catch {
      return false;
    }
  }

  /**
   * Loads a `.glb` model, caches it, normalizes its scale to `targetLengthM` (or height),
   * grounds its bottom-center pivot at y = 0, and enables PBR shadows.
   */
  public async loadNormalizedGlb(
    url: string,
    options: { targetLengthM?: number; targetHeightM?: number; rotateY?: number } = {}
  ): Promise<LoadedGltfAsset | null> {
    try {
      let cached = this.gltfCache.get(url);
      if (!cached) {
        const gltf = await new Promise<GLTF>((resolve, reject) => {
          this.gltfLoader.load(url, resolve, undefined, reject);
        });
        cached = { scene: gltf.scene, animations: gltf.animations ?? [] };
        this.gltfCache.set(url, cached);
      }

      const clone = cached.scene.clone(true);
      clone.traverse((child) => {
        if ((child as THREE.Mesh).isMesh) {
          const mesh = child as THREE.Mesh;
          mesh.castShadow = true;
          mesh.receiveShadow = true;
        }
      });

      const wrapper = new THREE.Group();
      if (options.rotateY) clone.rotation.y = options.rotateY;
      wrapper.add(clone);

      const box = new THREE.Box3().setFromObject(wrapper);
      const size = new THREE.Vector3();
      const center = new THREE.Vector3();
      box.getSize(size);
      box.getCenter(center);

      let scale = 1;
      if (options.targetLengthM && size.z > 0.001) {
        scale = options.targetLengthM / size.z;
      } else if (options.targetHeightM && size.y > 0.001) {
        scale = options.targetHeightM / size.y;
      }
      clone.scale.multiplyScalar(scale);

      // Recompute bounds after scaling and seat bottom-center flush at (0, 0, 0)
      const scaledBox = new THREE.Box3().setFromObject(wrapper);
      const scaledCenter = new THREE.Vector3();
      scaledBox.getCenter(scaledCenter);
      clone.position.x -= scaledCenter.x;
      clone.position.z -= scaledCenter.z;
      clone.position.y -= scaledBox.min.y;

      return { scene: wrapper, animations: cached.animations };
    } catch {
      return null;
    }
  }

  public dispose(): void {
    this.dracoLoader?.dispose();
    this.gltfCache.clear();
  }
}
