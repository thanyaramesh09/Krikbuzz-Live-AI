import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { ChevronDown, ChevronUp, RotateCcw, Eye, Compass, Layers } from 'lucide-react';
import type { BallMessage, CommentaryLang, MatchPublicDTO } from '../shared/types';
import { UI_STRINGS } from '../shared/i18n';

type CameraPreset = 'broadcast' | 'bowler' | 'wagon' | 'hero';

interface Props {
  match: MatchPublicDTO;
  latestBall: BallMessage | null;
  recentBalls: BallMessage[];
  compact?: boolean;
  onExpandFull?: () => void;
  lang?: CommentaryLang;
}

const CAMERA_PRESETS: Record<CameraPreset, { pos: [number, number, number]; target: [number, number, number]; label: string }> = {
  broadcast: { pos: [0, 14, 29], target: [0, 1.2, 0], label: 'Broadcast' },
  bowler: { pos: [0.6, 3.1, 14.5], target: [0, 1.1, -6.5], label: 'Bowler End' },
  wagon: { pos: [0, 42, 0.01], target: [0, 0, 0], label: 'Wagon Wheel' },
  hero: { pos: [20, 10, 22], target: [0, 1.0, 0], label: 'Stadium Orbit' },
};

// Reusable temp vectors outside render loop (zero per-frame GC)
const _tmpVecA = new THREE.Vector3();
const _tmpVecB = new THREE.Vector3();
const _tmpColor = new THREE.Color();

function detectSoftwareGl(): boolean {
  try {
    const gl = document.createElement('canvas').getContext('webgl2');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param));
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

function makeTurfTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d')!;
  const stripes = 16;
  for (let i = 0; i < stripes; i++) {
    ctx.fillStyle = i % 2 === 0 ? '#1B6E41' : '#165E37';
    ctx.fillRect(0, (i * 512) / stripes, 512, 512 / stripes);
  }
  // Subtle organic turf grain
  for (let i = 0; i < 4500; i++) {
    const x = Math.random() * 512;
    const y = Math.random() * 512;
    ctx.fillStyle = Math.random() > 0.5 ? 'rgba(255,255,255,0.035)' : 'rgba(0,0,0,0.05)';
    ctx.fillRect(x, y, 2, 2);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2, 2);
  return tex;
}

function makePitchTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 512;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#C9B28A';
  ctx.fillRect(0, 0, 256, 512);
  for (let i = 0; i < 3200; i++) {
    const x = Math.random() * 256;
    const y = Math.random() * 512;
    ctx.fillStyle = Math.random() > 0.5 ? 'rgba(130,98,58,0.16)' : 'rgba(255,245,220,0.12)';
    ctx.fillRect(x, y, 3, 2);
  }
  // Subtle crease wear patches
  ctx.fillStyle = 'rgba(110,82,48,0.22)';
  ctx.beginPath();
  ctx.ellipse(128, 76, 36, 22, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(128, 436, 36, 22, 0, 0, Math.PI * 2);
  ctx.fill();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeSeamBallTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#B81D2C';
  ctx.fillRect(0, 0, 256, 128);
  // Subtle leather sheen band
  const g = ctx.createLinearGradient(0, 0, 0, 128);
  g.addColorStop(0, '#7E0E1A');
  g.addColorStop(0.5, '#D12B3B');
  g.addColorStop(1, '#7E0E1A');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 256, 128);
  // Ivory double-stitched equator seam
  ctx.strokeStyle = '#F8FAFC';
  ctx.lineWidth = 3;
  ctx.setLineDash([7, 5]);
  ctx.beginPath();
  ctx.moveTo(0, 60);
  ctx.lineTo(256, 60);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(0, 68);
  ctx.lineTo(256, 68);
  ctx.stroke();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeCrowdRingTexture(colorA: string, colorB: string): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 64;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#182436';
  ctx.fillRect(0, 0, 512, 64);
  for (let row = 0; row < 6; row++) {
    for (let col = 0; col < 64; col++) {
      const r = Math.random();
      if (r < 0.35) ctx.fillStyle = colorA;
      else if (r < 0.65) ctx.fillStyle = colorB;
      else if (r < 0.85) ctx.fillStyle = '#E2E8F0';
      else ctx.fillStyle = '#0F172A';
      ctx.globalAlpha = 0.55 + Math.random() * 0.4;
      ctx.fillRect(col * 8 + 1, row * 10 + 2, 5, 6);
    }
  }
  ctx.globalAlpha = 1;
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.repeat.set(8, 1);
  return tex;
}

function shotColorHex(ball: BallMessage): number {
  if (ball.wicket) return 0xef4444;
  if (ball.runsBat === 6) return 0xf59e0b;
  if (ball.runsBat === 4) return 0x3b82f6;
  if (ball.extra === 'wide' || ball.extra === 'noball') return 0xa855f7;
  if (ball.runsBat === 0) return 0x94a3b8;
  return 0x10b981;
}

function buildDeliveryArcPoints(ball: BallMessage): THREE.Vector3[] {
  const seed = (ball.seq * 2654435761) >>> 0;
  const norm = (seed % 1000) / 1000;
  const angle = -Math.PI * 0.82 + norm * Math.PI * 1.64; // fan across outfield

  const bowlerStart = new THREE.Vector3(0.35, 1.8, 7.6);
  const pitchBounce = new THREE.Vector3((norm - 0.5) * 0.9, 0.08, -3.4 + (norm - 0.5) * 2.2);
  const batterHit = new THREE.Vector3(0, 0.85, -6.2);

  if (ball.wicket) {
    // Straight into the stumps!
    return [bowlerStart, new THREE.Vector3(0.05, 0.08, -3.2), new THREE.Vector3(0, 0.65, -7.2)];
  }
  if (ball.extra === 'wide') {
    return [bowlerStart, new THREE.Vector3(1.15, 0.08, -2.5), new THREE.Vector3(1.65, 0.8, -8.5)];
  }
  if (ball.runsBat === 6) {
    const dist = 25.5 + (norm - 0.5) * 3;
    const endX = Math.sin(angle) * dist;
    const endZ = -6.2 - Math.cos(angle) * dist * 0.82;
    const midX = endX * 0.48;
    const midZ = -6.2 - Math.cos(angle) * dist * 0.4;
    return [batterHit, new THREE.Vector3(midX, 11.5, midZ), new THREE.Vector3(endX, 3.8, endZ)];
  }
  if (ball.runsBat === 4) {
    const dist = 21.8;
    const endX = Math.sin(angle) * dist;
    const endZ = -6.2 - Math.cos(angle) * dist * 0.82;
    return [batterHit, new THREE.Vector3(endX * 0.45, 2.2, -6.2 - Math.cos(angle) * dist * 0.36), new THREE.Vector3(endX, 0.22, endZ)];
  }
  if (ball.runsBat > 0) {
    const dist = 7 + ball.runsBat * 3.8;
    const endX = Math.sin(angle) * dist;
    const endZ = -6.2 - Math.cos(angle) * dist * 0.75;
    return [batterHit, new THREE.Vector3(endX * 0.5, 1.3 + ball.runsBat * 0.3, -6.2 - Math.cos(angle) * dist * 0.35), new THREE.Vector3(endX, 0.16, endZ)];
  }
  // Dot ball defended back near pitch
  return [bowlerStart, pitchBounce, batterHit, new THREE.Vector3((norm - 0.5) * 2.5, 0.14, -4.5)];
}

export const Stadium3D: React.FC<Props> = ({
  match,
  latestBall,
  recentBalls,
  compact = false,
  onExpandFull,
  lang = 'en',
}) => {
  const mountRef = useRef<HTMLDivElement>(null);
  const [preset, setPreset] = useState<CameraPreset>('broadcast');
  const [showWagon, setShowWagon] = useState(true);
  const [dockCollapsed, setDockCollapsed] = useState(false);
  const [webglFailed, setWebglFailed] = useState(false);
  const [lastShotSummary, setLastShotSummary] = useState<{ label: string; text: string; color: string } | null>(null);
  const t = UI_STRINGS[lang];

  const presetRef = useRef<{ pos: [number, number, number]; target: [number, number, number]; active: boolean }>({
    pos: CAMERA_PRESETS.broadcast.pos,
    target: CAMERA_PRESETS.broadcast.target,
    active: false,
  });
  const showWagonRef = useRef(showWagon);
  showWagonRef.current = showWagon;

  // Imperative scene hooks populated once inside useEffect
  const triggerBallRef = useRef<((b: BallMessage) => void) | null>(null);
  const updateJumbotronRef = useRef<((scoreLine: string, subLine: string, accent: string) => void) | null>(null);
  const wagonGroupRef = useRef<THREE.Group | null>(null);
  const teamColorsRef = useRef({ a: match.teamA.color, b: match.teamB.color });
  teamColorsRef.current = { a: match.teamA.color, b: match.teamB.color };

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const isSoftwareGl = detectSoftwareGl();
    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: !isSoftwareGl,
        powerPreference: 'high-performance',
      });
    } catch {
      setWebglFailed(true);
      return;
    }

    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.12;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    const width = container.clientWidth || 640;
    const height = container.clientHeight || 360;
    renderer.setSize(width, height);
    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const onContextLost = (e: Event) => {
      e.preventDefault();
      setWebglFailed(true);
    };
    renderer.domElement.addEventListener('webglcontextlost', onContextLost);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x0a1322);
    scene.fog = new THREE.FogExp2(0x0a1322, 0.0115);

    const pmrem = new THREE.PMREMGenerator(renderer);
    const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = envTex;
    pmrem.dispose();

    const camera = new THREE.PerspectiveCamera(44, width / height, 0.2, 220);
    camera.position.set(...CAMERA_PRESETS.broadcast.pos);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.06;
    controls.maxPolarAngle = Math.PI * 0.485;
    controls.minPolarAngle = 0.12;
    controls.minDistance = 8;
    controls.maxDistance = 58;
    controls.target.set(...CAMERA_PRESETS.broadcast.target);
    controls.addEventListener('start', () => {
      presetRef.current.active = false;
    });

    // Three-point + Hemisphere stadium lighting
    const hemi = new THREE.HemisphereLight(0x8bb8ff, 0x164228, 0.72);
    scene.add(hemi);

    const keyLight = new THREE.DirectionalLight(0xfff1d6, 2.0);
    keyLight.position.set(18, 32, 16);
    keyLight.castShadow = !isSoftwareGl;
    if (!isSoftwareGl) {
      keyLight.shadow.mapSize.set(1024, 1024);
      keyLight.shadow.camera.left = -28;
      keyLight.shadow.camera.right = 28;
      keyLight.shadow.camera.top = 28;
      keyLight.shadow.camera.bottom = -28;
      keyLight.shadow.camera.near = 2;
      keyLight.shadow.camera.far = 90;
      keyLight.shadow.bias = -0.0005;
      keyLight.shadow.normalBias = 0.02;
    }
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0x7cc4ff, 0.9);
    rimLight.position.set(-22, 18, -24);
    scene.add(rimLight);

    const maxAniso = renderer.capabilities.getMaxAnisotropy();

    // Extended surrounding ground apron so stadium never floats in a void
    const apronMat = new THREE.MeshStandardMaterial({ color: 0x0c1724, roughness: 0.95, metalness: 0.0 });
    const apron = new THREE.Mesh(new THREE.CircleGeometry(140, 64), apronMat);
    apron.rotation.x = -Math.PI / 2;
    apron.position.y = -0.06;
    scene.add(apron);

    // Outfield oval with procedural mowing stripes
    const turfTex = makeTurfTexture();
    turfTex.anisotropy = maxAniso;
    const outfieldMat = new THREE.MeshStandardMaterial({
      map: turfTex,
      roughness: 0.88,
      metalness: 0.02,
    });
    const outfield = new THREE.Mesh(new THREE.CircleGeometry(24, 64), outfieldMat);
    outfield.rotation.x = -Math.PI / 2;
    outfield.scale.set(1.06, 0.94, 1);
    outfield.receiveShadow = true;
    scene.add(outfield);

    // 30-yard inner circle (polygonOffset to prevent Z-fighting)
    const lineMat = new THREE.MeshBasicMaterial({
      color: 0xf1f5f9,
      transparent: true,
      opacity: 0.8,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    });
    const innerRing = new THREE.Mesh(new THREE.RingGeometry(11.1, 11.24, 64), lineMat);
    innerRing.rotation.x = -Math.PI / 2;
    innerRing.position.y = 0.02;
    innerRing.scale.set(1.05, 0.96, 1);
    scene.add(innerRing);

    // Boundary rope (raised physical torus)
    const ropeMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.45, metalness: 0.1 });
    const boundaryRope = new THREE.Mesh(new THREE.TorusGeometry(22.2, 0.16, 10, 96), ropeMat);
    boundaryRope.rotation.x = Math.PI / 2;
    boundaryRope.scale.set(1.06, 0.94, 1);
    boundaryRope.position.y = 0.12;
    scene.add(boundaryRope);

    // Clay 22-yard cricket pitch
    const pitchTex = makePitchTexture();
    pitchTex.anisotropy = maxAniso;
    const pitchMat = new THREE.MeshStandardMaterial({
      map: pitchTex,
      roughness: 0.92,
      metalness: 0.0,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    });
    const pitch = new THREE.Mesh(new THREE.PlaneGeometry(3.2, 16.5), pitchMat);
    pitch.rotation.x = -Math.PI / 2;
    pitch.position.y = 0.03;
    pitch.receiveShadow = true;
    scene.add(pitch);

    // Popping creases at both ends
    for (const z of [-6.0, 6.0]) {
      const crease = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 0.12), lineMat);
      crease.rotation.x = -Math.PI / 2;
      crease.position.set(0, 0.045, z);
      scene.add(crease);
    }

    // Composite 3D Stumps + Bails Builder (batter end can fly apart on wicket!)
    const woodMat = new THREE.MeshStandardMaterial({ color: 0xe6c893, roughness: 0.55, metalness: 0.05 });
    const brassMat = new THREE.MeshStandardMaterial({ color: 0xd4a942, roughness: 0.25, metalness: 0.85 });
    const bailMat = new THREE.MeshStandardMaterial({ color: 0xef4444, roughness: 0.35, metalness: 0.15, emissive: 0x3b070c, emissiveIntensity: 0.5 });

    const createWicketSet = (zPos: number) => {
      const g = new THREE.Group();
      g.position.set(0, 0, zPos);
      const stumps: THREE.Mesh[] = [];
      for (let i = -1; i <= 1; i++) {
        const sg = new THREE.Group();
        sg.position.set(i * 0.24, 0, 0);
        const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.048, 1.32, 12), woodMat);
        pole.position.y = 0.66;
        pole.castShadow = !isSoftwareGl;
        const ferrule = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.052, 0.06, 12), brassMat);
        ferrule.position.y = 0.03;
        sg.add(pole, ferrule);
        g.add(sg);
        stumps.push(pole);
      }
      const bails: THREE.Mesh[] = [];
      for (const bx of [-0.12, 0.12]) {
        const bail = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.23, 8), bailMat);
        bail.rotation.z = Math.PI / 2;
        bail.position.set(bx, 1.34, 0);
        g.add(bail);
        bails.push(bail);
      }
      scene.add(g);
      return { group: g, stumps, bails };
    };

    const strikerWicket = createWicketSet(-7.2);
    createWicketSet(7.2);

    // Tiered Stadium Stands + Crowd Texture Ring
    const crowdTex = makeCrowdRingTexture(teamColorsRef.current.a, teamColorsRef.current.b);
    crowdTex.anisotropy = maxAniso;
    const standMat = new THREE.MeshStandardMaterial({
      color: 0x1e293b,
      roughness: 0.72,
      metalness: 0.18,
    });
    const crowdMat = new THREE.MeshStandardMaterial({
      map: crowdTex,
      roughness: 0.85,
      metalness: 0.05,
      side: THREE.BackSide,
    });

    const outerBowl = new THREE.Mesh(new THREE.CylinderGeometry(31.5, 25.0, 7.6, 56, 1, true), crowdMat);
    outerBowl.position.y = 3.8;
    outerBowl.scale.set(1.06, 1, 0.94);
    scene.add(outerBowl);

    const roofRing = new THREE.Mesh(new THREE.TorusGeometry(30.6, 1.25, 8, 64), standMat);
    roofRing.rotation.x = Math.PI / 2;
    roofRing.scale.set(1.06, 0.94, 0.35);
    roofRing.position.y = 7.7;
    scene.add(roofRing);

    // Boundary LED perimeter ribbon
    const ledMat = new THREE.MeshStandardMaterial({
      color: 0x10b981,
      emissive: 0x0b5e40,
      emissiveIntensity: 0.85,
      roughness: 0.4,
      metalness: 0.2,
      side: THREE.BackSide,
    });
    const ledBoard = new THREE.Mesh(new THREE.CylinderGeometry(24.7, 24.7, 0.85, 56, 1, true), ledMat);
    ledBoard.position.y = 0.42;
    ledBoard.scale.set(1.06, 1, 0.94);
    scene.add(ledBoard);

    // 4 Composite Floodlight Towers
    const towerSteelMat = new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.35, metalness: 0.82 });
    const lampMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      emissive: 0xfff3d1,
      emissiveIntensity: 2.2,
      roughness: 0.2,
    });
    const towerCoords: Array<[number, number]> = [
      [-23, -18],
      [23, -18],
      [-23, 18],
      [23, 18],
    ];
    for (const [tx, tz] of towerCoords) {
      const tower = new THREE.Group();
      tower.position.set(tx, 0, tz);
      tower.lookAt(0, 0, 0);
      const plinth = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.4, 1.2, 8), standMat);
      plinth.position.y = 0.6;
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.62, 16, 10), towerSteelMat);
      pole.position.y = 8.6;
      const head = new THREE.Mesh(new THREE.BoxGeometry(5.6, 2.2, 0.65), towerSteelMat);
      head.position.set(0, 16.8, 0.15);
      const panel = new THREE.Mesh(new THREE.PlaneGeometry(5.0, 1.7), lampMat);
      panel.position.set(0, 16.8, 0.52);
      tower.add(plinth, pole, head, panel);
      scene.add(tower);
    }

    // Night-sky starfield for elevated stadium depth
    const starCount = 240;
    const starPos = new Float32Array(starCount * 3);
    for (let i = 0; i < starCount; i++) {
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.random() * Math.PI * 0.42;
      const radius = 85 + Math.random() * 25;
      starPos[i * 3] = Math.cos(theta) * Math.cos(phi) * radius;
      starPos[i * 3 + 1] = 24 + Math.sin(phi) * radius * 0.65;
      starPos[i * 3 + 2] = Math.sin(theta) * Math.cos(phi) * radius;
    }
    const starGeo = new THREE.BufferGeometry();
    starGeo.setAttribute('position', new THREE.BufferAttribute(starPos, 3));
    const starMat = new THREE.PointsMaterial({ color: 0xe2e8f0, size: 0.45, transparent: true, opacity: 0.65 });
    scene.add(new THREE.Points(starGeo, starMat));

    // Dual white sightscreens behind both wickets
    const screenFrameMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.5, metalness: 0.6 });
    const screenClothMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.85, emissive: 0x1e293b, emissiveIntensity: 0.2 });
    for (const sz of [-22.6, 22.6]) {
      const sg = new THREE.Group();
      sg.position.set(0, 0, sz);
      const board = new THREE.Mesh(new THREE.BoxGeometry(7.2, 3.2, 0.22), screenClothMat);
      board.position.y = 2.0;
      const frame = new THREE.Mesh(new THREE.BoxGeometry(7.6, 0.24, 0.3), screenFrameMat);
      frame.position.y = 0.35;
      sg.add(board, frame);
      scene.add(sg);
    }

    // Live 3D Jumbotron Scoreboard mounted above the north stand
    const jCanvas = document.createElement('canvas');
    jCanvas.width = 512;
    jCanvas.height = 192;
    const jCtx = jCanvas.getContext('2d')!;
    const jTex = new THREE.CanvasTexture(jCanvas);
    jTex.colorSpace = THREE.SRGBColorSpace;
    const drawJumbotron = (scoreLine: string, subLine: string, accent: string) => {
      jCtx.fillStyle = '#07101C';
      jCtx.fillRect(0, 0, 512, 192);
      jCtx.fillStyle = accent;
      jCtx.fillRect(0, 0, 512, 10);
      jCtx.fillRect(0, 182, 512, 10);
      jCtx.fillStyle = '#34D399';
      jCtx.font = 'bold 22px sans-serif';
      jCtx.textAlign = 'center';
      jCtx.fillText('KRIKBUZZ LIVE · 3D ARENA', 256, 46);
      jCtx.fillStyle = '#FFFFFF';
      jCtx.font = 'bold 64px monospace';
      jCtx.fillText(scoreLine, 256, 118);
      jCtx.fillStyle = '#CBD5E1';
      jCtx.font = 'bold 24px sans-serif';
      jCtx.fillText(subLine, 256, 160);
      jTex.needsUpdate = true;
    };
    drawJumbotron(
      `${match.score.battingTeam} ${match.score.runs}/${match.score.wickets}`,
      `${match.score.overs} OV · CRR ${match.score.runRate.toFixed(2)}`,
      match.teamA.color
    );
    updateJumbotronRef.current = drawJumbotron;

    const jumboGroup = new THREE.Group();
    jumboGroup.position.set(0, 11.4, -27.2);
    const jumboBacking = new THREE.Mesh(new THREE.BoxGeometry(11.4, 4.5, 0.5), standMat);
    const jumboFace = new THREE.Mesh(
      new THREE.PlaneGeometry(10.8, 4.0),
      new THREE.MeshBasicMaterial({ map: jTex })
    );
    jumboFace.position.z = 0.27;
    const pylonL = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.36, 11.5, 8), towerSteelMat);
    pylonL.position.set(-4.6, -5.6, 0);
    const pylonR = pylonL.clone();
    pylonR.position.x = 4.6;
    jumboGroup.add(jumboBacking, jumboFace, pylonL, pylonR);
    scene.add(jumboGroup);

    // Subtle glowing boundary halo ring just above the LED board
    const haloMat = new THREE.MeshBasicMaterial({
      color: 0x34d399,
      transparent: true,
      opacity: 0.42,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const haloRing = new THREE.Mesh(new THREE.RingGeometry(21.85, 22.1, 72), haloMat);
    haloRing.rotation.x = -Math.PI / 2;
    haloRing.position.y = 0.06;
    haloRing.scale.set(1.06, 0.94, 1);
    scene.add(haloRing);

    // Subtle stadium floodlight dust motes (InstancedMesh for crisp single draw call)
    const moteGeo = new THREE.OctahedronGeometry(0.08, 0);
    const moteMat = new THREE.MeshBasicMaterial({ color: 0xe2e8f0, transparent: true, opacity: 0.32 });
    const motes = new THREE.InstancedMesh(moteGeo, moteMat, 48);
    const dummy = new THREE.Object3D();
    for (let i = 0; i < 48; i++) {
      const a = Math.random() * Math.PI * 2;
      const r = 6 + Math.random() * 19;
      dummy.position.set(Math.cos(a) * r, 3 + Math.random() * 14, Math.sin(a) * r);
      const sc = 0.6 + Math.random() * 0.9;
      dummy.scale.set(sc, sc, sc);
      dummy.updateMatrix();
      motes.setMatrixAt(i, dummy.matrix);
    }
    motes.computeBoundingSphere();
    scene.add(motes);

    // Wagon Wheel arcs group
    const wagonGroup = new THREE.Group();
    scene.add(wagonGroup);
    wagonGroupRef.current = wagonGroup;

    // Animated Hero Cricket Ball
    const ballTex = makeSeamBallTexture();
    const ballMat = new THREE.MeshPhysicalMaterial({
      map: ballTex,
      roughness: 0.28,
      metalness: 0.08,
      clearcoat: 0.85,
      clearcoatRoughness: 0.15,
    });
    const heroBall = new THREE.Mesh(new THREE.SphereGeometry(0.28, 24, 18), ballMat);
    heroBall.position.set(0.35, 1.8, 7.6);
    scene.add(heroBall);

    // Active Trajectory Tube + Expanding Shock Ring
    let activeTrailMesh: THREE.Mesh | null = null;
    let activeCurve: THREE.CatmullRomCurve3 | null = null;
    let animProgress = 1;
    let wicketBreakT = 0;
    let isWicketBroken = false;

    const ringGeo = new THREE.RingGeometry(0.3, 0.55, 36);
    const ringMat = new THREE.MeshBasicMaterial({
      color: 0xf59e0b,
      transparent: true,
      opacity: 0,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const impactRing = new THREE.Mesh(ringGeo, ringMat);
    impactRing.rotation.x = -Math.PI / 2;
    impactRing.position.set(0, 0.18, -7.2);
    scene.add(impactRing);

    const resetWicketMeshes = () => {
      strikerWicket.stumps[1].rotation.set(0, 0, 0);
      strikerWicket.stumps[1].position.set(0, 0.66, 0);
      strikerWicket.bails[0].position.set(-0.12, 1.34, 0);
      strikerWicket.bails[0].rotation.set(0, 0, Math.PI / 2);
      strikerWicket.bails[1].position.set(0.12, 1.34, 0);
      strikerWicket.bails[1].rotation.set(0, 0, Math.PI / 2);
      isWicketBroken = false;
      wicketBreakT = 0;
    };

    const launchBall = (ball: BallMessage) => {
      resetWicketMeshes();
      if (activeTrailMesh) {
        scene.remove(activeTrailMesh);
        activeTrailMesh.geometry.dispose();
        (activeTrailMesh.material as THREE.Material).dispose();
        activeTrailMesh = null;
      }

      const pts = buildDeliveryArcPoints(ball);
      const curve = new THREE.CatmullRomCurve3(pts);
      activeCurve = curve;
      animProgress = 0;

      const colorHex = shotColorHex(ball);
      const trailGeo = new THREE.TubeGeometry(curve, 36, ball.runsBat >= 4 || ball.wicket ? 0.11 : 0.06, 8, false);
      const trailMat = new THREE.MeshBasicMaterial({
        color: colorHex,
        transparent: true,
        opacity: 0.9,
      });
      activeTrailMesh = new THREE.Mesh(trailGeo, trailMat);
      scene.add(activeTrailMesh);

      _tmpColor.setHex(colorHex);
      ringMat.color.copy(_tmpColor);
      ledMat.emissive.copy(_tmpColor);
      haloMat.color.copy(_tmpColor);

      const endPt = pts[pts.length - 1];
      impactRing.position.set(endPt.x, Math.max(0.18, endPt.y * 0.15), endPt.z);

      if (ball.wicket) {
        isWicketBroken = true;
      }

      // Add persistent wagon arc for scoring shots
      if (ball.runsBat > 0 || ball.wicket) {
        const wGeo = new THREE.TubeGeometry(curve, 24, 0.04, 6, false);
        const wMat = new THREE.MeshBasicMaterial({
          color: colorHex,
          transparent: true,
          opacity: 0.34,
        });
        const wMesh = new THREE.Mesh(wGeo, wMat);
        wagonGroup.add(wMesh);
        while (wagonGroup.children.length > 14) {
          const oldest = wagonGroup.children[0] as THREE.Mesh;
          wagonGroup.remove(oldest);
          oldest.geometry.dispose();
          (oldest.material as THREE.Material).dispose();
        }
      }

      setLastShotSummary({
        label: ball.label,
        text: `${ball.bowler} → ${ball.batter} · ${
          ball.wicket
            ? `WICKET (${ball.wicket.kind})`
            : ball.runsBat === 6
            ? 'Massive Six!'
            : ball.runsBat === 4
            ? 'Boundary Four'
            : `${ball.totalRuns} run${ball.totalRuns === 1 ? '' : 's'}`
        }`,
        color:
          ball.wicket
            ? 'bg-rose-600 text-white'
            : ball.runsBat === 6
            ? 'bg-amber-500 text-slate-950'
            : ball.runsBat === 4
            ? 'bg-blue-600 text-white'
            : 'bg-emerald-600 text-white',
      });
    };

    triggerBallRef.current = launchBall;

    // Seed wagon wheel with existing recent scoring balls
    for (const b of recentBalls.slice(-10)) {
      if (b.runsBat > 0 || b.wicket) {
        const c = new THREE.CatmullRomCurve3(buildDeliveryArcPoints(b));
        const g = new THREE.TubeGeometry(c, 20, 0.035, 6, false);
        const m = new THREE.MeshBasicMaterial({ color: shotColorHex(b), transparent: true, opacity: 0.28 });
        wagonGroup.add(new THREE.Mesh(g, m));
      }
    }
    if (latestBall) {
      launchBall(latestBall);
    }

    // Resize observer
    const onResize = () => {
      if (!container) return;
      const w = container.clientWidth || 640;
      const h = container.clientHeight || 360;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    const ro = new ResizeObserver(onResize);
    ro.observe(container);

    // Animation loop (paced safely on software WebGL via afterDraw)
    let frameId = 0;
    let disposed = false;
    let lastTime = performance.now();

    const afterDraw = (cb: () => void) => {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync?.(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      if (!sync) {
        frameId = window.setTimeout(cb, 80);
        return;
      }
      const poll = () => {
        if (disposed) {
          gl.deleteSync(sync);
          return;
        }
        const state = gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (state === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 5);
        } else {
          gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 5);
    };

    const tick = () => {
      if (disposed) return;
      const now = performance.now();
      const dt = Math.min(0.1, (now - lastTime) / 1000);
      lastTime = now;

      wagonGroup.visible = showWagonRef.current;

      // Smoothly damp camera toward active preset
      if (presetRef.current.active) {
        _tmpVecA.set(...presetRef.current.pos);
        _tmpVecB.set(...presetRef.current.target);
        const lambda = 4.2;
        camera.position.x = THREE.MathUtils.damp(camera.position.x, _tmpVecA.x, lambda, dt);
        camera.position.y = THREE.MathUtils.damp(camera.position.y, _tmpVecA.y, lambda, dt);
        camera.position.z = THREE.MathUtils.damp(camera.position.z, _tmpVecA.z, lambda, dt);
        controls.target.x = THREE.MathUtils.damp(controls.target.x, _tmpVecB.x, lambda, dt);
        controls.target.y = THREE.MathUtils.damp(controls.target.y, _tmpVecB.y, lambda, dt);
        controls.target.z = THREE.MathUtils.damp(controls.target.z, _tmpVecB.z, lambda, dt);
        if (camera.position.distanceTo(_tmpVecA) < 0.08) {
          presetRef.current.active = false;
        }
      }

      // Advance live ball animation along CatmullRomCurve3
      if (activeCurve && animProgress < 1) {
        animProgress = Math.min(1, animProgress + dt * 0.85);
        activeCurve.getPointAt(animProgress, _tmpVecA);
        heroBall.position.copy(_tmpVecA);
        heroBall.rotation.x += dt * 16;
        heroBall.rotation.y += dt * 9;
        // Expanding landing shock ring on arrival
        if (animProgress > 0.72) {
          const p = (animProgress - 0.72) / 0.28;
          const s = 1 + p * 7;
          impactRing.scale.set(s, s, 1);
          ringMat.opacity = (1 - p) * 0.85;
        }
      } else {
        ringMat.opacity = Math.max(0, ringMat.opacity - dt * 1.4);
      }

      // Animate flying bails & middle stump when wicket falls
      if (isWicketBroken && animProgress > 0.75) {
        wicketBreakT = Math.min(1.2, wicketBreakT + dt * 1.5);
        const t = wicketBreakT;
        strikerWicket.stumps[1].rotation.x = -t * 1.15;
        strikerWicket.stumps[1].position.z = -t * 0.8;
        strikerWicket.bails[0].position.set(-0.3 - t * 1.1, 1.34 + t * 1.8 - t * t * 1.9, -t * 1.7);
        strikerWicket.bails[0].rotation.y += dt * 11;
        strikerWicket.bails[1].position.set(0.35 + t * 0.9, 1.34 + t * 1.5 - t * t * 1.7, -t * 1.3);
        strikerWicket.bails[1].rotation.z += dt * 13;
      }

      // Gentle ambient drift of stadium LED glow back toward emerald
      ledMat.emissive.lerp(_tmpColor.setHex(0x0b5e40), dt * 0.9);
      controls.update();
      renderer.render(scene, camera);

      if (isSoftwareGl) afterDraw(tick);
      else frameId = requestAnimationFrame(tick);
    };

    tick();

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      ro.disconnect();
      controls.dispose();
      renderer.domElement.removeEventListener('webglcontextlost', onContextLost);
      scene.traverse((obj) => {
        if ((obj as THREE.Mesh).isMesh) {
          const m = obj as THREE.Mesh;
          m.geometry?.dispose();
          if (Array.isArray(m.material)) m.material.forEach((mt) => mt.dispose());
          else m.material?.dispose();
        }
      });
      envTex.dispose();
      turfTex.dispose();
      pitchTex.dispose();
      ballTex.dispose();
      crowdTex.dispose();
      jTex.dispose();
      starGeo.dispose();
      starMat.dispose();
      renderer.dispose();
      triggerBallRef.current = null;
      updateJumbotronRef.current = null;
    };
  }, []);

  // Keep 3D Jumbotron live score synced without rebuilding WebGL scene
  useEffect(() => {
    if (!updateJumbotronRef.current) return;
    const accent = match.score.battingTeam === match.teamA.short ? match.teamA.color : match.teamB.color;
    updateJumbotronRef.current(
      `${match.score.battingTeam} ${match.score.runs}/${match.score.wickets}`,
      `${match.score.overs} OV · CRR ${match.score.runRate.toFixed(2)}`,
      accent
    );
  }, [match.score.battingTeam, match.score.runs, match.score.wickets, match.score.overs, match.score.runRate, match.teamA.short, match.teamA.color, match.teamB.color]);

  // Trigger 3D ball animation whenever a new seq arrives
  const lastPlayedSeqRef = useRef<number | null>(null);
  useEffect(() => {
    if (!latestBall || !triggerBallRef.current) return;
    if (lastPlayedSeqRef.current === latestBall.seq) return;
    lastPlayedSeqRef.current = latestBall.seq;
    triggerBallRef.current(latestBall);
  }, [latestBall]);

  const applyPreset = (p: CameraPreset) => {
    setPreset(p);
    presetRef.current = {
      pos: CAMERA_PRESETS[p].pos,
      target: CAMERA_PRESETS[p].target,
      active: true,
    };
  };

  if (webglFailed) {
    return (
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-[#0D1A2B] text-white p-8 text-center">
        <p className="text-sm font-semibold mb-1">3D Stadium View Unavailable</p>
        <p className="text-xs text-slate-300">
          WebGL could not initialize in this browser context. Live ball-by-ball score updates continue normally.
        </p>
      </div>
    );
  }

  return (
    <div
      className={`relative rounded-2xl overflow-hidden border border-slate-200 dark:border-white/15 bg-[#0A1322] select-none shadow-[0_14px_40px_rgba(0,0,0,0.42)] ${
        compact ? 'h-[290px] sm:h-[340px]' : 'h-[430px] sm:h-[540px]'
      }`}
    >
      {/* Dedicated isolated WebGL canvas container */}
      <div ref={mountRef} className="w-full h-full cursor-grab active:cursor-grabbing" />

      {/* High-End Beveled Shot Status Corner (solid rgba surface — NO backdrop-filter over WebGL) */}
      <div className="pointer-events-none absolute top-3 left-3 right-3 flex items-start justify-between gap-2 z-10">
        <div className="px-3 py-2 rounded-xl bg-gradient-to-b from-[#132033]/94 to-[#08101C]/94 border border-white/15 shadow-[0_6px_20px_rgba(0,0,0,0.5),inset_0_1px_0_rgba(255,255,255,0.12)] text-white max-w-[76%]">
          <p className="text-[11px] font-medium text-emerald-300 tracking-wide">
            3D {t.live} · {match.score.battingTeam} {match.score.runs}/{match.score.wickets} ({match.score.overs} {t.overLabel})
          </p>
          {lastShotSummary && (
            <div className="flex items-center gap-2 mt-1">
              <span className={`px-1.5 py-0.5 rounded text-[11px] font-mono font-bold shadow-sm ${lastShotSummary.color}`}>
                {lastShotSummary.label}
              </span>
              <span className="text-xs font-medium text-slate-100 truncate">{lastShotSummary.text}</span>
            </div>
          )}
        </div>

        {compact && onExpandFull && (
          <button
            type="button"
            onClick={onExpandFull}
            className="pointer-events-auto min-h-[36px] px-3 rounded-xl bg-gradient-to-b from-[#18273D]/95 to-[#0B1320]/95 border border-white/20 text-white text-xs font-semibold hover:from-[#1F324E] transition-colors cursor-pointer shadow-[0_4px_14px_rgba(0,0,0,0.45),inset_0_1px_0_rgba(255,255,255,0.15)]"
          >
            {t.full3DView}
          </button>
        )}
      </div>

      {/* Collapsible Unified Bottom Control Dock (solid rgba — zero side occlusion) */}
      <div className="absolute bottom-3 left-1/2 -translate-x-1/2 z-10 flex flex-col items-center max-w-[94%]">
        <button
          type="button"
          onClick={() => setDockCollapsed((v) => !v)}
          aria-label={dockCollapsed ? 'Show 3D controls' : 'Hide 3D controls'}
          className="mb-1 px-2.5 py-1 rounded-t-lg rounded-b-sm bg-[#0A1322]/92 border border-white/15 text-[11px] font-medium text-slate-200 flex items-center gap-1 cursor-pointer hover:bg-slate-800"
        >
          {dockCollapsed ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
          {dockCollapsed ? 'Controls' : 'Hide'}
        </button>

        {!dockCollapsed && (
          <div className="flex flex-wrap items-center justify-center gap-1.5 p-1.5 rounded-xl bg-[#0A1322]/92 border border-white/15 text-white">
            {(Object.keys(CAMERA_PRESETS) as CameraPreset[]).map((key) => {
              const Icon = key === 'wagon' ? Compass : key === 'bowler' ? Eye : Layers;
              return (
                <button
                  key={key}
                  type="button"
                  onClick={() => applyPreset(key)}
                  className={`min-h-[34px] px-2.5 rounded-lg text-[11px] font-semibold flex items-center gap-1 transition-colors whitespace-nowrap cursor-pointer ${
                    preset === key
                      ? 'bg-[#0E7C53] text-white'
                      : 'text-slate-200 hover:bg-white/10'
                  }`}
                >
                  <Icon className="w-3 h-3" />
                  {CAMERA_PRESETS[key].label}
                </button>
              );
            })}

            <span className="w-px h-5 bg-white/15 mx-0.5 hidden sm:block" aria-hidden="true" />

            <button
              type="button"
              onClick={() => setShowWagon((v) => !v)}
              aria-pressed={showWagon}
              className={`min-h-[34px] px-2.5 rounded-lg text-[11px] font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                showWagon ? 'bg-amber-500 text-slate-950' : 'text-slate-200 hover:bg-white/10'
              }`}
            >
              Trails {showWagon ? 'On' : 'Off'}
            </button>

            <button
              type="button"
              disabled={!latestBall}
              onClick={() => {
                if (latestBall && triggerBallRef.current) triggerBallRef.current(latestBall);
              }}
              className="min-h-[34px] px-2.5 rounded-lg text-[11px] font-semibold text-slate-200 hover:bg-white/10 flex items-center gap-1 whitespace-nowrap cursor-pointer disabled:opacity-40"
              title="Replay latest delivery"
            >
              <RotateCcw className="w-3 h-3" />
              Replay Ball
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
