/**
 * The three.js side of the login intro (globe, paper plane, trail). Kept in its own module so the
 * page can paint its text first and pull three.js in afterwards, when the browser is idle.
 */
import * as THREE from 'three';

const DEST = { lat: 12.97, lon: 77.59 };
const R = 1.6;

/* rough continent outlines (lon, lat) for the dot globe */
const LAND: number[][][] = [
  [[-168, 66], [-140, 70], [-110, 73], [-85, 72], [-65, 60], [-55, 52], [-66, 45], [-75, 35], [-81, 25], [-97, 26], [-97, 18], [-87, 15], [-83, 9], [-78, 8], [-92, 15], [-105, 20], [-117, 32], [-124, 40], [-125, 49], [-135, 58], [-150, 60], [-165, 60]],
  [[-55, 60], [-43, 60], [-20, 70], [-20, 82], [-60, 82], [-70, 76], [-58, 68]],
  [[-80, 9], [-72, 12], [-60, 8], [-50, 0], [-35, -5], [-38, -15], [-48, -28], [-58, -38], [-65, -55], [-72, -50], [-73, -38], [-71, -18], [-81, -5]],
  [[-10, 36], [-9, 43], [-1, 46], [-5, 48], [2, 51], [8, 54], [10, 57], [5, 58], [5, 62], [15, 69], [28, 71], [40, 67], [45, 55], [40, 45], [28, 41], [26, 38], [20, 40], [15, 38], [12, 44], [8, 44], [3, 43], [-2, 36]],
  [[-6, 50], [2, 51], [0, 54], [-3, 58], [-6, 57]],
  [[-17, 15], [-17, 21], [-10, 30], [-5, 36], [10, 37], [20, 32], [32, 31], [35, 27], [43, 12], [51, 12], [42, -2], [40, -15], [35, -25], [27, -34], [18, -34], [12, -17], [13, -5], [9, 4], [-8, 4], [-14, 10]],
  [[35, 30], [48, 30], [56, 25], [59, 22], [52, 16], [43, 12], [38, 20]],
  [[26, 41], [40, 45], [45, 55], [40, 67], [60, 70], [80, 73], [100, 78], [130, 72], [160, 70], [180, 67], [180, 62], [160, 58], [155, 50], [142, 46], [135, 35], [122, 30], [120, 22], [108, 18], [105, 9], [100, 13], [98, 8], [92, 22], [88, 22], [80, 15], [77, 8], [72, 20], [67, 25], [60, 25], [56, 27], [48, 30], [36, 36]],
  [[95, 5], [106, -6], [120, -9], [140, -8], [150, -6], [130, -1], [118, 5], [105, 2]],
  [[130, 31], [141, 36], [142, 45], [139, 40]],
  [[114, -22], [122, -18], [130, -12], [137, -12], [142, -11], [146, -19], [153, -28], [150, -37], [140, -38], [132, -32], [115, -34]],
  [[44, -25], [50, -15], [49, -12], [43, -17]],
  [[166, -46], [174, -41], [178, -38], [172, -34], [168, -44]],
];
const inPoly = (x: number, y: number, poly: number[][]) => {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i], [xj, yj] = poly[j];
    if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
};
const isLand = (lon: number, lat: number) => lat < -72 || LAND.some((p) => inPoly(lon, lat, p));
const toVec = (lat: number, lon: number, r = R) => {
  const phi = ((90 - lat) * Math.PI) / 180, th = ((lon + 180) * Math.PI) / 180;
  return new THREE.Vector3(-r * Math.sin(phi) * Math.cos(th), r * Math.cos(phi), r * Math.sin(phi) * Math.sin(th));
};
const smooth = (t: number) => t * t * (3 - 2 * t);

/** Land dots, built a slice at a time so no single task blocks the page. */
async function landDots(N: number) {
  const pts: number[] = [];
  const STEP = 2500;
  for (let s = 0; s < N; s += STEP) {
    for (let i = s; i < Math.min(N, s + STEP); i++) {
      const y = 1 - (i / (N - 1)) * 2, rad = Math.sqrt(1 - y * y), th = i * 2.399963;
      const lat = (Math.asin(y) * 180) / Math.PI;
      const lon = (Math.atan2(Math.sin(th) * rad, Math.cos(th) * rad) * 180) / Math.PI;
      if (!isLand(lon, lat)) continue;
      const v = toVec(lat, lon, R * 1.002);
      pts.push(v.x, v.y, v.z);
    }
    await new Promise((r) => setTimeout(r, 0));
  }
  return pts;
}

export type Frame = { p: number; e: number; flyStart: number; flyEnd: number; land: number; yaw: number; now: number };
export type Globe = {
  yawTo: number;
  render: (f: Frame) => void;
  /** where the destination sits on screen, and whether it faces the camera */
  destOnScreen: () => { x: number; y: number; facing: boolean };
  dispose: () => void;
};

export async function createGlobe(host: HTMLElement, glowCss: string): Promise<Globe | null> {
  let renderer: THREE.WebGLRenderer;
  try { renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true }); } catch { return null; }
  renderer.setPixelRatio(Math.min(1.5, window.devicePixelRatio || 1));
  const glow = new THREE.Color(glowCss || '#2fd47a');

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(34, 1, 0.1, 100);
  const globe = new THREE.Group();
  scene.add(globe);

  globe.add(new THREE.Mesh(new THREE.SphereGeometry(R * 0.995, 64, 64), new THREE.MeshBasicMaterial({ color: 0x07100b })));
  scene.add(new THREE.Mesh(new THREE.SphereGeometry(R * 1.1, 64, 64), new THREE.ShaderMaterial({
    uniforms: { c: { value: glow } }, side: THREE.BackSide, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false,
    vertexShader: 'varying vec3 n; void main(){ n = normalize(normalMatrix * normal); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
    fragmentShader: 'uniform vec3 c; varying vec3 n; void main(){ float i = pow(max(0.0, 0.62 - dot(n, vec3(0.0,0.0,1.0))), 4.0); gl_FragColor = vec4(c, 1.0) * i * 0.9; }',
  })));

  const pts = await landDots(window.innerWidth < 700 ? 12000 : 20000);
  const dotsGeo = new THREE.BufferGeometry();
  dotsGeo.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
  globe.add(new THREE.Points(dotsGeo, new THREE.PointsMaterial({ color: 0xe9e5db, size: 0.021, transparent: true, opacity: 0.92 })));

  const destLocal = toVec(DEST.lat, DEST.lon, R);
  const destDot = new THREE.Mesh(new THREE.SphereGeometry(0.028, 16, 16), new THREE.MeshBasicMaterial({ color: glow }));
  destDot.position.copy(destLocal);
  globe.add(destDot);

  const yawTo = Math.atan2(-destLocal.x, destLocal.z);
  const TILT = -0.36;

  // paper plane
  const planeGeo = new THREE.BufferGeometry();
  planeGeo.setAttribute('position', new THREE.Float32BufferAttribute([
    0, 0, 0.13, -0.09, 0, -0.07, 0, 0.005, -0.055,
    0, 0, 0.13, 0, 0.005, -0.055, 0.09, 0, -0.07,
    0, 0, 0.13, 0, 0.005, -0.055, 0, -0.04, -0.06,
  ], 3));
  planeGeo.setAttribute('color', new THREE.Float32BufferAttribute([
    1, 1, 1, .86, .85, .82, .95, .94, .9, 1, 1, 1, .95, .94, .9, .86, .85, .82, .8, .79, .76, .7, .69, .66, .62, .61, .58,
  ], 3));
  const plane = new THREE.Mesh(planeGeo, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide }));
  plane.visible = false;
  scene.add(plane);

  // flight path in world space, ending where the destination sits once the globe has turned to it
  const m = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(TILT, yawTo, 0));
  const u = destLocal.clone().applyMatrix4(m).normalize();
  const n = new THREE.Vector3().crossVectors(u, new THREE.Vector3(0.9, 0.5, 0.15).normalize()).normalize();
  const w = new THREE.Vector3().crossVectors(n, u).normalize();
  const list: THREE.Vector3[] = [];
  const T0 = -Math.PI * 2.3;
  for (let i = 0; i <= 160; i++) {
    const f = i / 160, th = T0 * (1 - f);
    const r = R * (1.42 - 0.42 * smooth(Math.max(0, (f - 0.78) / 0.22)));
    list.push(u.clone().multiplyScalar(Math.cos(th)).add(w.clone().multiplyScalar(Math.sin(th))).multiplyScalar(r));
  }
  const curve = new THREE.CatmullRomCurve3(list);
  const SEG = 420;
  const trailMat = new THREE.MeshBasicMaterial({ color: glow, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false });
  const haloMat = new THREE.MeshBasicMaterial({ color: glow, transparent: true, opacity: 0.22, blending: THREE.AdditiveBlending, depthWrite: false });
  const trail = new THREE.Mesh(new THREE.TubeGeometry(curve, SEG, 0.011, 6, false), trailMat);
  const halo = new THREE.Mesh(new THREE.TubeGeometry(curve, SEG, 0.04, 8, false), haloMat);
  scene.add(trail, halo);

  // drag to turn the globe (adds to the scroll-driven turn)
  let down: number | null = null, base = 0, drag = 0;
  const el = renderer.domElement;
  const onDown = (e: PointerEvent) => { down = e.clientX; base = drag; el.setPointerCapture(e.pointerId); };
  const onMove = (e: PointerEvent) => { if (down !== null) drag = base + (e.clientX - down) * 0.006; };
  const onUp = () => { down = null; };
  el.addEventListener('pointerdown', onDown); el.addEventListener('pointermove', onMove); el.addEventListener('pointerup', onUp); el.addEventListener('pointercancel', onUp);

  const size = () => {
    const cw = host.clientWidth, ch = host.clientHeight;
    renderer.setSize(cw, ch, false);
    camera.aspect = cw / ch;
    camera.position.set(0, cw < 640 ? 0.55 : -0.1, cw < 640 ? 11.5 : 9.4);
    camera.updateProjectionMatrix();
  };
  size();
  const ro = new ResizeObserver(size); ro.observe(host);
  el.classList.add('pf-canvas');
  host.appendChild(el);
  requestAnimationFrame(() => el.classList.add('on'));

  const tmp = new THREE.Vector3(), next = new THREE.Vector3();
  return {
    yawTo,
    render({ p, e, flyStart, flyEnd, yaw, now }) {
      globe.rotation.set(TILT, yaw + drag, 0);
      const flying = p > flyStart && p < flyEnd + 0.01;
      plane.visible = flying;
      if (flying) {
        curve.getPointAt(Math.min(0.999, e), tmp);
        curve.getPointAt(Math.min(1, e + 0.004), next);
        plane.position.copy(tmp);
        plane.up.copy(tmp).normalize();
        plane.lookAt(next);
        const span = Math.min(1, Math.max(0, (p - flyStart) / 0.03));
        plane.scale.setScalar(1.5 * (1 - smooth(Math.max(0, (e - 0.9) / 0.1)) * 0.9) * Math.min(1, span * 1.4 + 0.2));
      }
      const segs = Math.floor(e * SEG);
      trail.geometry.setDrawRange(0, segs * 36); halo.geometry.setDrawRange(0, segs * 48);
      trail.visible = halo.visible = p > flyStart;
      const fade = 1 - Math.min(1, Math.max(0, (p - 0.88) / 0.09));
      trailMat.opacity = fade; haloMat.opacity = 0.22 * fade;
      destDot.scale.setScalar(1 + Math.sin(now / 260) * 0.25);
      renderer.render(scene, camera);
    },
    destOnScreen() {
      globe.updateMatrixWorld();
      tmp.copy(destLocal).applyMatrix4(globe.matrixWorld);
      const facing = tmp.clone().normalize().dot(camera.position.clone().sub(tmp).normalize()) > 0;
      tmp.project(camera);
      return { x: ((tmp.x + 1) / 2) * host.clientWidth, y: ((1 - tmp.y) / 2) * host.clientHeight, facing };
    },
    dispose() {
      ro.disconnect();
      el.removeEventListener('pointerdown', onDown); el.removeEventListener('pointermove', onMove); el.removeEventListener('pointerup', onUp); el.removeEventListener('pointercancel', onUp);
      scene.traverse((o: any) => { o.geometry?.dispose?.(); o.material?.dispose?.(); });
      renderer.dispose(); el.remove();
    },
  };
}
