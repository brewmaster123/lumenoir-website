import {
  AdditiveBlending, BackSide, CanvasTexture, Color, DirectionalLight, DoubleSide, Group, Mesh, MeshBasicMaterial, MeshPhysicalMaterial, NeutralToneMapping, NoColorSpace,
  PerspectiveCamera, PlaneGeometry, PMREMGenerator, PointLight, Scene, SphereGeometry, SRGBColorSpace, TextureLoader, WebGLRenderer,
  type MeshPhysicalMaterialParameters, type MeshStandardMaterial, type Texture,
} from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';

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

export type Device = { draw(p: Pose): void; resize(): void; relight(): void; dispose(): void };

const FOV = 20, DIST = 12;

/**
 * The studio the devices stand in: a dark room with a few large soft lamps. Metal and glass have no
 * look of their own, they show what is around them, so this room is what makes them read as metal and glass.
 * Every lamp: where it hangs, its size, its colour and strength.
 */
function studio(): Scene {
  const room = new Scene();
  const walls = new Mesh(new SphereGeometry(30, 32, 16), new MeshBasicMaterial({ color: new Color(0.05, 0.06, 0.095), side: BackSide }));
  room.add(walls);
  const soft = document.createElement('canvas');
  soft.width = soft.height = 64;
  const g = soft.getContext('2d')!, px = g.createImageData(64, 64);
  const fall = (v: number) => { const t = Math.min(1, (1 - Math.abs(v)) / 0.55); return t * t * (3 - 2 * t); };
  for (let i = 0; i < 64 * 64; i++) {
    const k = fall(((i % 64) + 0.5) / 32 - 1) * fall((Math.floor(i / 64) + 0.5) / 32 - 1);
    px.data.set([255 * k, 255 * k, 255 * k, 255], i * 4);
  }
  g.putImageData(px, 0, 0);
  const glow = new CanvasTexture(soft);
  const lamps: [number, number, number, number, number, [number, number, number]][] = [
    [-6, 6, 8, 9, 10, [4.6, 4.2, 3.8]], // the key: high on the left, behind the viewer
    [3, -1, 11, 10, 13, [0.85, 0.95, 1.25]], // a wide, weak one right behind the viewer
    [10, 2, 3.5, 2.6, 14, [3.6, 3.9, 4.8]], // a tall cool strip on the right
    [-11, 0, -1.5, 2.6, 14, [4.6, 4.2, 4.0]], // a tall warm strip on the left, a little behind
    [0, 12, -1, 13, 5, [4.4, 4.4, 4.8]], // over the top
    [7, 1, -9, 5, 9, [2.6, 3.0, 4.2]], // from behind, for the far edges
    [3, -9, 5, 9, 3, [0.35, 0.4, 0.6]], // the floor gives a little back
  ];
  for (const [x, y, z, w, h, c] of lamps) {
    const lamp = new Mesh(new PlaneGeometry(w, h), new MeshBasicMaterial({ map: glow, color: new Color(...c), blending: AdditiveBlending, transparent: true, depthWrite: false, side: DoubleSide }));
    lamp.position.set(x, y, z);
    lamp.lookAt(0, 0, 0);
    room.add(lamp);
  }
  return room;
}

/** How every material of the models (tools/devices.py) looks, by its name. */
const LOOKS: Record<string, MeshPhysicalMaterialParameters> = {
  frame: { color: 0xb3ada8, metalness: 1, roughness: 0.3 },
  seam: { color: 0x3a3836, metalness: 0.1, roughness: 0.5 },
  'frame button': { color: 0xbab4ae, metalness: 1, roughness: 0.26 },
  gasket: { color: 0x030304, metalness: 0, roughness: 0.6 },
  front: { color: 0x010102, metalness: 0, roughness: 0.06 },
  back: { color: 0x454a5c, metalness: 0.7, roughness: 0.4 },
  plateau: { color: 0x3f4352, metalness: 0.65, roughness: 0.22 },
  collar: { color: 0x9d9894, metalness: 1, roughness: 0.23 },
  barrel: { color: 0x050506, metalness: 0.2, roughness: 0.42 },
  element: { color: 0x05060f, metalness: 0, roughness: 0.08, iridescence: 0.55, iridescenceIOR: 1.7, iridescenceThicknessMinimum: 250, iridescenceThicknessMaximum: 250 },
  flash: { color: 0xb9ab84, metalness: 0, roughness: 0.28, clearcoat: 1, clearcoatRoughness: 0.1 },
  lidar: { color: 0x050508, metalness: 0, roughness: 0.2, specularIntensity: 0.15 },
  sign: { color: 0xc4bcb4, metalness: 1, roughness: 0.3 },
  case: { color: 0xb2ada8, metalness: 1, roughness: 0.22 },
  crown: { color: 0xb8b2ac, metalness: 1, roughness: 0.3 },
  band: { color: 0x6b7086, metalness: 0, roughness: 0.78, sheen: 0.5, sheenRoughness: 0.5, sheenColor: 0x7a7f92 },
  lug: { color: 0x2b2d37, metalness: 0, roughness: 0.42 },
};

export async function createDevice(canvas: HTMLCanvasElement, model: string, pictures: string[], screenHeight: number): Promise<Device> {
  const renderer = new WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: 'high-performance' });
  renderer.setClearColor(0x000000, 0);
  // the body is graded like a photograph; the app's pictures on the screens are not touched by it
  renderer.toneMapping = NeutralToneMapping;
  renderer.outputColorSpace = SRGBColorSpace;

  const scene = new Scene();
  /** Takes a picture of the studio for the reflections. It lives only in the graphics card, so after a lost context it is taken again. */
  function relight() {
    const room = studio(), pmrem = new PMREMGenerator(renderer);
    scene.environment = pmrem.fromScene(room, 0.012, 0.1, 60).texture;
    pmrem.dispose();
    room.traverse((o) => {
      const m = o as Mesh<PlaneGeometry, MeshBasicMaterial>;
      if (!m.isMesh) return;
      m.geometry.dispose();
      m.material.map?.dispose();
      m.material.dispose();
    });
  }
  relight();

  const camera = new PerspectiveCamera(FOV, 1, DIST - 4, DIST + 4);
  camera.position.set(0, 0, DIST);

  // the lamp of the scene, up and to the side of the viewer, and a cold edge from behind
  const lamp = new PointLight(0xffffff, 0, 0, 1.6);
  lamp.position.set(-2.4, 2.2, 4.5);
  const edge = new DirectionalLight(0x8ea8ff, 0.5);
  edge.position.set(3, 1.5, -3);
  scene.add(lamp, edge);

  const loader = new TextureLoader();
  const [gltf, ...maps] = await Promise.all([
    new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync(model),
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
  // the island in the screen and the depth of a lens are holes, not surfaces: black whatever the light
  const hole = new MeshBasicMaterial({ color: 0x000000, side: DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  const eye = new MeshBasicMaterial({ color: 0x05070d });
  gltf.scene.traverse((o) => {
    const m = o as Mesh;
    if (!m.isMesh) return;
    const made = m.material as MeshStandardMaterial;
    if (made.name === 'screen') m.material = glass;
    else if (made.name === 'island') m.material = hole;
    else if (made.name === 'eye ring' || made.name === 'pupil') m.material = new MeshBasicMaterial({ color: 0x000000 });
    else if (made.name === 'eye') m.material = eye;
    else if (made.name === 'cover')
      // the clear cover of a camera: it adds its reflections to what is under it, and nothing else
      m.material = new MeshPhysicalMaterial({ color: 0x000000, roughness: 0.04, specularIntensity: 0.45, blending: AdditiveBlending, transparent: true, depthWrite: false });
    else {
      const look = new MeshPhysicalMaterial(LOOKS[made.name] ?? { color: 0x444444 });
      look.vertexColors = !!m.geometry.attributes.color;
      if (made.map) {
        look.map = made.map;
        look.map.anisotropy = aniso;
        if (made.name !== 'band') look.map.colorSpace = NoColorSpace; // not a colour: how open the place is to light
      }
      if (made.normalMap) {
        look.normalMap = made.normalMap;
        look.normalMap.anisotropy = aniso;
        look.normalScale.copy(made.normalScale);
      }
      m.material = look;
    }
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

  // the pictures and the materials go to the graphics card now, not in the middle of the first swipe
  if (matchMedia('(max-width: 599px)').matches) {
    for (const t of maps as Texture[]) renderer.initTexture(t);
    glass.map = maps[0] as Texture;
    await renderer.compileAsync(scene, camera);
  }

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
    lamp.intensity = 14 * (p.power ?? 1);
    lamp.position.set(body.position.x - 2.4, body.position.y + 2.2, 4.5);
    renderer.render(scene, camera);
  }

  return {
    draw, resize, relight,
    dispose() { renderer.dispose(); },
  };
}
