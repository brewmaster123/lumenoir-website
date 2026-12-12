import {
  Color, DirectionalLight, DoubleSide, Group, Mesh, MeshBasicMaterial, MeshStandardMaterial, NoToneMapping, PerspectiveCamera, PMREMGenerator,
  PointLight, Scene, SRGBColorSpace, TextureLoader, WebGLRenderer, type Texture,
} from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

/**
 * The phone and the watch as real objects: our own small models (tools/devices.py),
 * the app's pictures on their screens, one lamp per scene. Loaded after the page is up,
 * and only when the moving version of the site runs; without it the flat pictures stay.
 */
export type Pose = {
  /** where the screen of the device should sit, in CSS pixels of the canvas */
  x: number; y: number; h: number;
  /** degrees: turn to the side, nod, lean */
  yaw: number; pitch: number; roll?: number;
  /** which picture is on the screen */
  screen: number;
  /** colour of the lamp, and how strong it is */
  lamp: [number, number, number]; power?: number;
};

export type Device = { draw(p: Pose): void; resize(): void; dispose(): void };

const FOV = 20, DIST = 12;

export async function createDevice(canvas: HTMLCanvasElement, model: string, pictures: string[], screenHeight: number): Promise<Device> {
  const renderer = new WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: 'high-performance' });
  renderer.setClearColor(0x000000, 0);
  renderer.toneMapping = NoToneMapping;
  renderer.outputColorSpace = SRGBColorSpace;

  const scene = new Scene();
  const room = new RoomEnvironment();
  const pmrem = new PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(room, 0.04).texture;
  scene.environmentIntensity = 0.42;
  room.dispose();
  pmrem.dispose();

  const camera = new PerspectiveCamera(FOV, 1, DIST - 4, DIST + 4);
  camera.position.set(0, 0, DIST);

  // the lamp of the scene, up and to the side of the viewer, and a cold edge from behind
  const lamp = new PointLight(0xffffff, 0, 0, 1.6);
  lamp.position.set(-2.4, 2.2, 4.5);
  const edge = new DirectionalLight(0x8ea8ff, 0.9);
  edge.position.set(3, 1.5, -3);
  scene.add(lamp, edge);

  const loader = new TextureLoader();
  const [gltf, ...maps] = await Promise.all([
    new GLTFLoader().loadAsync(model),
    ...pictures.map((src) => loader.loadAsync(src)),
  ]);
  const aniso = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  for (const t of maps as Texture[]) {
    t.flipY = false;
    t.colorSpace = SRGBColorSpace;
    t.anisotropy = aniso;
  }

  const body = new Group();
  body.add(gltf.scene);
  scene.add(body);
  // The screen shows the app's picture exactly as it is: it gives its own light and takes none
  // from the scene. (Lit like glass, it caught the lamp and looked veiled.)
  const glass = new MeshBasicMaterial({ color: 0xffffff, toneMapped: false, side: DoubleSide, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 });
  gltf.scene.traverse((o) => {
    const m = o as Mesh;
    if (m.isMesh && (m.material as MeshStandardMaterial).name === 'screen') m.material = glass;
  });
  let shown = -1;
  const colour = new Color();

  function resize() {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    if (!w || !h) return;
    renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2));
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  }
  resize();

  function draw(p: Pose) {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    if (!w || !h) return;
    if (p.screen !== shown && maps[p.screen]) {
      glass.map = maps[p.screen] as Texture;
      glass.needsUpdate = shown === -1;
      shown = p.screen;
    }
    // one CSS pixel at the distance of the device, in the units of the scene
    const unit = (2 * DIST * Math.tan((FOV * Math.PI) / 360)) / h;
    const s = (p.h * unit) / screenHeight;
    body.scale.setScalar(s);
    body.position.set((p.x - w / 2) * unit, -(p.y - h / 2) * unit, 0);
    body.rotation.set((p.pitch * Math.PI) / 180, (p.yaw * Math.PI) / 180, ((p.roll ?? 0) * Math.PI) / 180, 'YXZ');
    colour.setRGB(p.lamp[0], p.lamp[1], p.lamp[2]);
    lamp.color.copy(colour);
    lamp.intensity = 46 * (p.power ?? 1);
    lamp.position.set(body.position.x - 2.4, body.position.y + 2.2, 4.5);
    renderer.render(scene, camera);
  }

  return {
    draw, resize,
    dispose() { renderer.dispose(); },
  };
}
