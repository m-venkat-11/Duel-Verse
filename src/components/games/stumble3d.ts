import * as THREE from 'three';

export interface StumbleSceneBundle {
  renderer: THREE.WebGLRenderer;
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  vfx: StumbleVFXManager;
  backdropGroup: THREE.Group;
  updateBackdrop: (dt: number, elapsed: number, scrollFactor?: number) => void;
  resize: () => void;
  dispose: () => void;
}

export interface StumbleCharacter3D {
  root: THREE.Group;
  bodyPivot: THREE.Group;
  shadowMesh: THREE.Mesh;
  armL: THREE.Group;
  armR: THREE.Group;
  legL: THREE.Group;
  legR: THREE.Group;
  headGroup: THREE.Group;
  crownGroup: THREE.Group;
  shieldMesh: THREE.Mesh;
  nameSprite: THREE.Sprite;
  walkPhase: number;
  lastStepDust: number;
}

interface BurstCube {
  mesh: THREE.Mesh;
  vx: number;
  vy: number;
  vz: number;
  rx: number;
  ry: number;
  rz: number;
  life: number;
  maxLife: number;
}

interface ShockRing {
  mesh: THREE.Mesh;
  life: number;
  maxLife: number;
  maxScale: number;
}

/**
 * Generates crisp procedural neon conveyor grid texture for 3D tracks & platforms.
 */
export function createNeonGridTexture(
  bgHex: string,
  lineHex: string,
  cells: number = 8
): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = bgHex;
  ctx.fillRect(0, 0, 512, 512);

  const step = 512 / cells;
  ctx.strokeStyle = lineHex;
  ctx.lineWidth = 4;
  for (let i = 0; i <= cells; i++) {
    const p = i * step;
    ctx.beginPath();
    ctx.moveTo(p, 0);
    ctx.lineTo(p, 512);
    ctx.moveTo(0, p);
    ctx.lineTo(512, p);
    ctx.stroke();
  }

  // Subtle metallic bevel dots on intersections
  ctx.fillStyle = 'rgba(255,255,255,0.22)';
  for (let x = 0; x <= cells; x++) {
    for (let y = 0; y <= cells; y++) {
      ctx.beginPath();
      ctx.arc(x * step, y * step, 3.5, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Generates cracked icy crystal texture for breakable cyan blocks in Block Dash.
 */
export function createCrackedIceTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;

  const g = ctx.createLinearGradient(0, 0, 256, 256);
  g.addColorStop(0, '#cffafe');
  g.addColorStop(0.5, '#22d3ee');
  g.addColorStop(1, '#0284c7');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 256, 256);

  ctx.strokeStyle = '#083344';
  ctx.lineWidth = 6;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(28, 30);
  ctx.lineTo(126, 118);
  ctx.lineTo(222, 185);
  ctx.moveTo(126, 118);
  ctx.lineTo(75, 212);
  ctx.moveTo(126, 118);
  ctx.lineTo(192, 54);
  ctx.stroke();

  ctx.strokeStyle = 'rgba(255,255,255,0.65)';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(31, 33);
  ctx.lineTo(129, 121);
  ctx.lineTo(225, 188);
  ctx.stroke();

  ctx.strokeStyle = '#e0f2fe';
  ctx.lineWidth = 10;
  ctx.strokeRect(5, 5, 246, 246);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Generates crisp overhead 3D name badge sprite ("YOU" or Rival Name).
 */
export function createNameTagSprite(label: string, scheme: 'gold' | 'cyan'): THREE.Sprite {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 64;
  const ctx = c.getContext('2d')!;
  const isGold = scheme === 'gold';

  ctx.fillStyle = isGold ? 'rgba(245, 158, 11, 0.94)' : 'rgba(6, 182, 212, 0.94)';
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.roundRect(24, 10, 208, 44, 22);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#090d16';
  ctx.font = '900 26px "Outfit", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label.toUpperCase().slice(0, 10), 128, 33);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false });
  const sprite = new THREE.Sprite(mat);
  sprite.scale.set(2.3, 0.58, 1);
  return sprite;
}

/**
 * Builds a dynamic 3D sky arena backdrop (drifting puffy 3D clouds, glowing stadium arches,
 * twinkling floating trophy stars) so movement feels genuinely spatial and alive.
 */
function buildFloatingSkyWorld(theme: 'cosmic' | 'neon' | 'emerald'): {
  group: THREE.Group;
  update: (dt: number, elapsed: number, scrollFactor?: number) => void;
} {
  const group = new THREE.Group();

  // Giant Illuminated Stadium Torus Rings rotating smoothly in the distance
  const ringMat1 = new THREE.MeshBasicMaterial({
    color: theme === 'cosmic' ? 0xa855f7 : theme === 'emerald' ? 0x10b981 : 0x38bdf8,
    transparent: true,
    opacity: 0.28
  });
  const arch1 = new THREE.Mesh(new THREE.TorusGeometry(32, 0.45, 12, 72), ringMat1);
  arch1.position.set(0, 6, -34);
  arch1.rotation.x = 0.28;
  group.add(arch1);

  const ringMat2 = new THREE.MeshBasicMaterial({
    color: theme === 'cosmic' ? 0xf59e0b : 0xf43f5e,
    transparent: true,
    opacity: 0.22
  });
  const arch2 = new THREE.Mesh(new THREE.TorusGeometry(42, 0.35, 12, 72), ringMat2);
  arch2.position.set(0, -4, -38);
  arch2.rotation.y = 0.4;
  group.add(arch2);

  // Stylized Puffy Stumble Guys 3D Cloud Islands surrounding arena
  const cloudMat = new THREE.MeshStandardMaterial({
    color: theme === 'cosmic' ? 0xe0e7ff : 0xf8fafc,
    roughness: 0.75,
    metalness: 0.05
  });
  const cloudGeo = new THREE.SphereGeometry(1, 14, 12);
  const clouds: Array<{ mesh: THREE.Group; baseX: number; baseY: number; baseZ: number; speed: number; phase: number }> = [];

  for (let i = 0; i < 14; i++) {
    const cg = new THREE.Group();
    const angle = (i / 14) * Math.PI * 2;
    const dist = 24 + (i % 3) * 10;
    const bx = Math.cos(angle) * dist;
    const bz = Math.sin(angle) * dist - 6;
    const by = -7 + (i % 4) * 5.5;

    const puffs = [
      [0, 0, 0, 2.2],
      [1.6, -0.3, 0.2, 1.5],
      [-1.5, -0.25, -0.2, 1.6],
      [0.4, 0.85, 0, 1.4]
    ];
    puffs.forEach(([px, py, pz, s]) => {
      const m = new THREE.Mesh(cloudGeo, cloudMat);
      m.position.set(px, py, pz);
      m.scale.set(s * 1.25, s * 0.82, s * 1.05);
      cg.add(m);
    });

    cg.position.set(bx, by, bz);
    group.add(cg);
    clouds.push({ mesh: cg, baseX: bx, baseY: by, baseZ: bz, speed: 0.4 + (i % 3) * 0.2, phase: i * 1.1 });
  }

  return {
    group,
    update: (_dt, elapsed, scrollFactor = 0) => {
      arch1.rotation.z = elapsed * 0.14;
      arch2.rotation.z = -elapsed * 0.09;
      clouds.forEach((c) => {
        c.mesh.position.y = c.baseY + Math.sin(elapsed * c.speed + c.phase) * 0.85;
        if (scrollFactor > 0) {
          c.mesh.position.z = ((c.baseZ + scrollFactor * 8 + 45) % 90) - 45;
        }
      });
    }
  };
}

/**
 * 3D Shatter Cubes, Shockwave Rings, and Sprinting Foot Dust Manager.
 */
export class StumbleVFXManager {
  private scene: THREE.Scene;
  private cubes: BurstCube[] = [];
  private rings: ShockRing[] = [];
  private sharedBoxGeo = new THREE.BoxGeometry(0.28, 0.28, 0.28);
  private sharedRingGeo = new THREE.RingGeometry(0.35, 0.52, 24);

  constructor(scene: THREE.Scene) {
    this.scene = scene;
  }

  public spawnBurst(x: number, y: number, z: number, colorHex: number, count: number = 14, power: number = 8) {
    const mat = new THREE.MeshStandardMaterial({
      color: colorHex,
      emissive: colorHex,
      emissiveIntensity: 0.55,
      roughness: 0.25,
      metalness: 0.2,
      transparent: true,
      opacity: 1
    });

    for (let i = 0; i < count; i++) {
      const m = new THREE.Mesh(this.sharedBoxGeo, mat.clone());
      m.position.set(x + (Math.random() - 0.5) * 0.6, y + Math.random() * 0.4, z + (Math.random() - 0.5) * 0.6);
      const s = 0.6 + Math.random() * 0.9;
      m.scale.set(s, s, s);
      this.scene.add(m);

      const ang = Math.random() * Math.PI * 2;
      const spd = (0.35 + Math.random() * 0.85) * power;
      this.cubes.push({
        mesh: m,
        vx: Math.cos(ang) * spd,
        vy: 3.5 + Math.random() * power * 0.95,
        vz: Math.sin(ang) * spd,
        rx: (Math.random() - 0.5) * 14,
        ry: (Math.random() - 0.5) * 14,
        rz: (Math.random() - 0.5) * 14,
        life: 0.65 + Math.random() * 0.3,
        maxLife: 0.95
      });
    }
  }

  public spawnRing(x: number, y: number, z: number, colorHex: number, maxScale: number = 2.6) {
    const mat = new THREE.MeshBasicMaterial({
      color: colorHex,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.88
    });
    const m = new THREE.Mesh(this.sharedRingGeo, mat);
    m.rotation.x = -Math.PI / 2;
    m.position.set(x, y + 0.06, z);
    this.scene.add(m);
    this.rings.push({ mesh: m, life: 0.42, maxLife: 0.42, maxScale });
  }

  public spawnFootDust(x: number, y: number, z: number) {
    const mat = new THREE.MeshBasicMaterial({ color: 0xf8fafc, transparent: true, opacity: 0.52 });
    const m = new THREE.Mesh(this.sharedBoxGeo, mat);
    m.position.set(x + (Math.random() - 0.5) * 0.35, y + 0.14, z + (Math.random() - 0.5) * 0.35);
    m.scale.set(0.6, 0.45, 0.6);
    this.scene.add(m);
    this.cubes.push({
      mesh: m,
      vx: (Math.random() - 0.5) * 1.4,
      vy: 1.6 + Math.random() * 1.2,
      vz: (Math.random() - 0.5) * 1.4,
      rx: 3,
      ry: 3,
      rz: 0,
      life: 0.28,
      maxLife: 0.28
    });
  }

  public update(dt: number) {
    for (let i = this.cubes.length - 1; i >= 0; i--) {
      const c = this.cubes[i];
      c.life -= dt;
      if (c.life <= 0) {
        this.scene.remove(c.mesh);
        (c.mesh.material as THREE.Material).dispose();
        this.cubes.splice(i, 1);
        continue;
      }
      c.vy -= 24 * dt;
      c.mesh.position.x += c.vx * dt;
      c.mesh.position.y += c.vy * dt;
      c.mesh.position.z += c.vz * dt;
      c.mesh.rotation.x += c.rx * dt;
      c.mesh.rotation.y += c.ry * dt;
      c.mesh.rotation.z += c.rz * dt;
      const ratio = Math.max(0, c.life / c.maxLife);
      (c.mesh.material as THREE.MeshBasicMaterial).opacity = ratio;
    }

    for (let i = this.rings.length - 1; i >= 0; i--) {
      const r = this.rings[i];
      r.life -= dt;
      if (r.life <= 0) {
        this.scene.remove(r.mesh);
        (r.mesh.material as THREE.Material).dispose();
        this.rings.splice(i, 1);
        continue;
      }
      const p = 1 - r.life / r.maxLife;
      const sc = 0.7 + p * r.maxScale;
      r.mesh.scale.set(sc, sc, sc);
      (r.mesh.material as THREE.MeshBasicMaterial).opacity = (1 - p) * 0.85;
    }
  }

  public dispose() {
    this.sharedBoxGeo.dispose();
    this.sharedRingGeo.dispose();
  }
}

/**
 * Creates a complete hardware-accelerated WebGL Three.js scene with sunlit shadows & drifting 3D sky world.
 */
export function createStumbleScene(
  canvas: HTMLCanvasElement,
  theme: 'cosmic' | 'neon' | 'emerald'
): StumbleSceneBundle {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.12;

  const scene = new THREE.Scene();
  const bgColor = theme === 'cosmic' ? 0x160d30 : theme === 'emerald' ? 0x111538 : 0x0f1733;
  scene.background = new THREE.Color(bgColor);
  scene.fog = new THREE.FogExp2(bgColor, 0.0115);

  const camera = new THREE.PerspectiveCamera(48, 680 / 560, 0.1, 180);
  camera.position.set(0, 12, 16);

  // Rich 3-Point Stadium & Hemisphere Lighting
  const hemi = new THREE.HemisphereLight(0xbae6fd, 0x3b0764, 1.15);
  scene.add(hemi);

  const sun = new THREE.DirectionalLight(0xfffbeb, 2.2);
  sun.position.set(14, 28, 16);
  sun.castShadow = true;
  sun.shadow.mapSize.width = 1024;
  sun.shadow.mapSize.height = 1024;
  sun.shadow.camera.near = 2;
  sun.shadow.camera.far = 90;
  sun.shadow.camera.left = -22;
  sun.shadow.camera.right = 22;
  sun.shadow.camera.top = 24;
  sun.shadow.camera.bottom = -24;
  sun.shadow.bias = -0.0005;
  scene.add(sun);

  const rim = new THREE.DirectionalLight(0x38bdf8, 0.95);
  rim.position.set(-16, 10, -20);
  scene.add(rim);

  const backdrop = buildFloatingSkyWorld(theme);
  scene.add(backdrop.group);

  const vfx = new StumbleVFXManager(scene);

  const resize = () => {
    const parent = canvas.parentElement;
    if (!parent) return;
    const w = Math.max(100, parent.clientWidth);
    const h = Math.max(100, parent.clientHeight);
    renderer.setSize(w, h, false);
    const aspect = w / h;
    camera.aspect = aspect;
    // Preserve full horizontal field-of-view on tall portrait mobile screens
    if (aspect < 1) {
      const baseHalf = THREE.MathUtils.degToRad(48 / 2);
      const vertHalf = Math.atan(Math.tan(baseHalf) / Math.max(0.58, aspect));
      camera.fov = Math.min(76, THREE.MathUtils.radToDeg(vertHalf * 2));
    } else {
      camera.fov = 48;
    }
    camera.updateProjectionMatrix();
  };
  resize();

  let resizeObs: ResizeObserver | null = null;
  if (typeof ResizeObserver !== 'undefined' && canvas.parentElement) {
    resizeObs = new ResizeObserver(() => resize());
    resizeObs.observe(canvas.parentElement);
  }

  return {
    renderer,
    scene,
    camera,
    vfx,
    backdropGroup: backdrop.group,
    updateBackdrop: backdrop.update,
    resize,
    dispose: () => {
      if (resizeObs) {
        resizeObs.disconnect();
        resizeObs = null;
      }
      vfx.dispose();
      renderer.dispose();
    }
  };
}

/**
 * Creates a chunky 7-bone Articulated 3D Stumble Athlete (hoodie torso, sports sneakers,
 * swinging arms, reflective visor goggles, jetpack thruster, crown trophy & ground shadow).
 */
export function createStumbleCharacterRig(
  label: string,
  scheme: 'gold' | 'cyan'
): StumbleCharacter3D {
  const isGold = scheme === 'gold';
  const suitHex = isGold ? 0xf59e0b : 0x06b6d4;
  const trimHex = isGold ? 0xfef08a : 0xbae6fd;
  const shoeHex = isGold ? 0xef4444 : 0x2563eb;

  const suitMat = new THREE.MeshStandardMaterial({ color: suitHex, roughness: 0.32, metalness: 0.14 });
  const trimMat = new THREE.MeshStandardMaterial({ color: trimHex, roughness: 0.25, metalness: 0.25 });
  const darkMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.45, metalness: 0.3 });
  const shoeMat = new THREE.MeshStandardMaterial({ color: shoeHex, roughness: 0.35, metalness: 0.2 });
  const gloveMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.3, metalness: 0.1 });
  const visorMat = new THREE.MeshStandardMaterial({
    color: isGold ? 0xfb923c : 0x38bdf8,
    emissive: isGold ? 0xd97706 : 0x0284c7,
    emissiveIntensity: 0.45,
    roughness: 0.1,
    metalness: 0.85
  });

  const root = new THREE.Group();

  // Ground contact shadow projection
  const shadowMesh = new THREE.Mesh(
    new THREE.CircleGeometry(0.62, 20),
    new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.42 })
  );
  shadowMesh.rotation.x = -Math.PI / 2;
  shadowMesh.position.y = 0.04;
  root.add(shadowMesh);

  const bodyPivot = new THREE.Group();
  root.add(bodyPivot);

  // Sporty Rounded Stumble Torso
  const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.46, 0.42, 8, 16), suitMat);
  torso.position.y = 0.86;
  torso.castShadow = true;
  bodyPivot.add(torso);

  // Racing Belt Sash
  const belt = new THREE.Mesh(new THREE.CylinderGeometry(0.47, 0.47, 0.14, 16), darkMat);
  belt.position.y = 0.64;
  bodyPivot.add(belt);

  // Rear Jetpack / Racer Fin
  const pack = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.46, 0.22), trimMat);
  pack.position.set(0, 0.88, -0.42);
  pack.castShadow = true;
  bodyPivot.add(pack);

  // Head + Goggle Helmet Group
  const headGroup = new THREE.Group();
  headGroup.position.y = 1.46;
  bodyPivot.add(headGroup);

  const head = new THREE.Mesh(new THREE.SphereGeometry(0.42, 18, 14), suitMat);
  head.castShadow = true;
  headGroup.add(head);

  // Helmet Visor Trim & Glossy Glass Visor Facing +Z
  const goggleFrame = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.28, 0.24), darkMat);
  goggleFrame.position.set(0, 0.04, 0.31);
  headGroup.add(goggleFrame);

  const visor = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.2, 0.08), visorMat);
  visor.position.set(0, 0.04, 0.42);
  headGroup.add(visor);

  // Side Headphone Pods
  const earGeo = new THREE.CylinderGeometry(0.14, 0.14, 0.12, 12);
  const earL = new THREE.Mesh(earGeo, trimMat);
  earL.rotation.z = Math.PI / 2;
  earL.position.set(-0.42, 0.03, 0);
  const earR = earL.clone();
  earR.position.set(0.42, 0.03, 0);
  headGroup.add(earL, earR);

  // Shoulder & Arm Pivots
  const makeArm = (side: -1 | 1) => {
    const piv = new THREE.Group();
    piv.position.set(side * 0.52, 1.06, 0);
    const sleeve = new THREE.Mesh(new THREE.CapsuleGeometry(0.12, 0.28, 6, 10), suitMat);
    sleeve.position.y = -0.18;
    sleeve.castShadow = true;
    const fist = new THREE.Mesh(new THREE.SphereGeometry(0.15, 10, 10), gloveMat);
    fist.position.y = -0.38;
    piv.add(sleeve, fist);
    bodyPivot.add(piv);
    return piv;
  };
  const armL = makeArm(-1);
  const armR = makeArm(1);

  // Hip & Sneaker Leg Pivots
  const makeLeg = (side: -1 | 1) => {
    const piv = new THREE.Group();
    piv.position.set(side * 0.22, 0.52, 0);
    const leg = new THREE.Mesh(new THREE.CapsuleGeometry(0.13, 0.2, 6, 10), darkMat);
    leg.position.y = -0.16;
    const shoe = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.18, 0.36), shoeMat);
    shoe.position.set(0, -0.38, 0.07);
    shoe.castShadow = true;
    piv.add(leg, shoe);
    bodyPivot.add(piv);
    return piv;
  };
  const legL = makeLeg(-1);
  const legR = makeLeg(1);

  // Floating Victory Crown Accessory (Visible when leading!)
  const crownGroup = new THREE.Group();
  crownGroup.position.set(0, 2.02, 0);
  const crownMat = new THREE.MeshStandardMaterial({
    color: 0xfde047,
    emissive: 0xf59e0b,
    emissiveIntensity: 0.4,
    metalness: 0.85,
    roughness: 0.2
  });
  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.2, 0.16, 6), crownMat);
  crownGroup.add(base);
  crownGroup.visible = false;
  bodyPivot.add(crownGroup);

  // Respawn Invulnerability Energy Sphere
  const shieldMesh = new THREE.Mesh(
    new THREE.SphereGeometry(1.1, 18, 14),
    new THREE.MeshBasicMaterial({
      color: trimHex,
      transparent: true,
      opacity: 0.24,
      wireframe: true
    })
  );
  shieldMesh.position.y = 1.0;
  shieldMesh.visible = false;
  bodyPivot.add(shieldMesh);

  // Billboard Overhead Name Tag Sprite
  const nameSprite = createNameTagSprite(label, scheme);
  nameSprite.position.set(0, 2.55, 0);
  bodyPivot.add(nameSprite);

  return {
    root,
    bodyPivot,
    shadowMesh,
    armL,
    armR,
    legL,
    legR,
    headGroup,
    crownGroup,
    shieldMesh,
    nameSprite,
    walkPhase: 0,
    lastStepDust: 0
  };
}

export interface CharacterPoseParams {
  x: number;
  floorY: number;
  jumpY: number;
  z: number;
  vx: number;
  vz: number;
  facing: number;
  diving: boolean;
  eliminated: boolean;
  fallingSpin?: boolean;
  invuln?: boolean;
  hasCrown?: boolean;
  dt: number;
  elapsed: number;
  vfx?: StumbleVFXManager;
}

/**
 * Animates running leg/arm sprints, jump tuck, Superman belly-dive,
 * tumble falls, shadow scaling, and foot dust VFX cleanly every frame.
 */
export function updateStumbleCharacterPose(rig: StumbleCharacter3D, p: CharacterPoseParams) {
  rig.root.visible = !p.eliminated;
  if (p.eliminated) return;

  rig.root.position.set(p.x, p.floorY, p.z);

  const speed = Math.hypot(p.vx, p.vz);
  const inAir = p.jumpY > 0.08;

  if (!inAir && !p.diving && speed > 0.25) {
    rig.walkPhase += p.dt * Math.min(20, 9 + speed * 1.45);
    if (p.vfx && speed > 2.2 && p.elapsed - rig.lastStepDust > 0.14) {
      rig.lastStepDust = p.elapsed;
      p.vfx.spawnFootDust(p.x, p.floorY, p.z);
    }
  } else if (!inAir) {
    rig.walkPhase = 0;
  }

  // Contact shadow shrinks smoothly when high in the air
  const shadowScale = Math.max(0.32, 1 - Math.max(0, p.jumpY) * 0.16);
  rig.shadowMesh.scale.set(shadowScale, shadowScale, 1);
  (rig.shadowMesh.material as THREE.MeshBasicMaterial).opacity = p.fallingSpin ? 0 : 0.44 * shadowScale;

  // Body Pivot vertical lift + sprint bobbing
  const bob = !inAir && speed > 0.25 ? Math.abs(Math.sin(rig.walkPhase)) * 0.14 : 0;
  rig.bodyPivot.position.y = p.jumpY + bob;

  // Smooth facing orientation (note: model faces +Z by default -> yaw = atan2(vx, vz) OR Math.PI/2 - facing)
  const targetYaw = Math.PI / 2 - p.facing;
  let dy = targetYaw - rig.bodyPivot.rotation.y;
  while (dy > Math.PI) dy -= Math.PI * 2;
  while (dy < -Math.PI) dy += Math.PI * 2;
  rig.bodyPivot.rotation.y += dy * Math.min(1, p.dt * 15);

  if (p.fallingSpin) {
    rig.bodyPivot.rotation.x += p.dt * 9;
    rig.bodyPivot.rotation.z += p.dt * 7;
    rig.armL.rotation.x = -2.4;
    rig.armR.rotation.x = -2.4;
  } else if (p.diving) {
    // Superman Belly-Dive Stretch Forward!
    rig.bodyPivot.rotation.x += (1.12 - rig.bodyPivot.rotation.x) * Math.min(1, p.dt * 18);
    rig.bodyPivot.rotation.z *= 0.85;
    rig.armL.rotation.x = -2.35;
    rig.armR.rotation.x = -2.35;
    rig.legL.rotation.x = 0.55;
    rig.legR.rotation.x = 0.72;
  } else {
    rig.bodyPivot.rotation.x += ((speed > 1 ? 0.14 : 0) - rig.bodyPivot.rotation.x) * Math.min(1, p.dt * 14);
    rig.bodyPivot.rotation.z *= 0.85;

    if (inAir) {
      rig.legL.rotation.x = -0.65;
      rig.legR.rotation.x = 0.45;
      rig.armL.rotation.x = -2.1;
      rig.armR.rotation.x = -1.9;
    } else if (speed > 0.25) {
      const amp = Math.min(1, speed / 4.5) * 0.92;
      const s = Math.sin(rig.walkPhase) * amp;
      rig.legL.rotation.x = s;
      rig.legR.rotation.x = -s;
      rig.armL.rotation.x = -s * 0.9;
      rig.armR.rotation.x = s * 0.9;
    } else {
      rig.legL.rotation.x *= 0.8;
      rig.legR.rotation.x *= 0.8;
      rig.armL.rotation.x *= 0.8;
      rig.armR.rotation.x *= 0.8;
    }
  }

  rig.crownGroup.visible = Boolean(p.hasCrown);
  if (p.hasCrown) {
    rig.crownGroup.rotation.y = p.elapsed * 2.5;
    rig.crownGroup.position.y = 2.02 + Math.sin(p.elapsed * 4.5) * 0.08;
  }

  rig.shieldMesh.visible = Boolean(p.invuln);
  if (p.invuln) {
    rig.shieldMesh.rotation.y = p.elapsed * 3.5;
  }
}
