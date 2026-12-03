/**
 * Login intro, "send your proof": a proof card prints as you type, folds into a paper plane,
 * circles a dotted globe on a glowing trail and lands with a hiring team, where a pin pops up.
 * Then "Explore STUDLYF" scrolls into the product story. The whole thing is scroll-driven: the frame
 * pins, and scrolling types the note, folds the card, flies the plane and turns the globe; scrolling
 * back rewinds it. The buttons just move the scroll. The globe can also be dragged.
 * Reduced motion: no pin, the finished state shows still.
 */
import React, { useCallback, useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { getLenis } from '../receipt';
import './proof-flight.css';

type Phase = 'typing' | 'ready' | 'folding' | 'flying' | 'landed';

const NOTE = 'Shipped a campus food-waste tracker in React + FastAPI. Ranked #2 of 214 teams at Code for Campus. Judged on the work, not the résumé.';
const DEST = { city: 'Bengaluru', lat: 12.97, lon: 77.59 };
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
const today = () => new Date().toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' }).toUpperCase();

const Sparkle = ({ className = '' }: { className?: string }) => (
  <svg className={className} viewBox="0 0 40 40" aria-hidden="true"><path d="M20 0c1.6 10.4 9.6 18.4 20 20-10.4 1.6-18.4 9.6-20 20-1.6-10.4-9.6-18.4-20-20C10.4 18.4 18.4 10.4 20 0z" fill="currentColor" /></svg>
);

/* scroll map, as fractions of the pinned section */
const P_TYPE: [number, number] = [0.02, 0.2];
const P_FOLD: [number, number] = [0.22, 0.34];
const P_LAUNCH: [number, number] = [0.33, 0.4];
const P_FLY: [number, number] = [0.38, 0.85];
const P_LAND = 0.86;
const span = (p: number, [a, b]: [number, number]) => Math.min(1, Math.max(0, (p - a) / (b - a)));
const easeIO = (t: number) => (t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2);

export function ProofFlight({ onExplore }: { onExplore?: () => void }) {
  const wrap = useRef<HTMLElement>(null);
  const mount = useRef<HTMLDivElement>(null);
  const pinRef = useRef<HTMLDivElement>(null);
  const [typed, setTyped] = useState(0);
  const [phase, setPhase] = useState<Phase>('typing');
  const reduce = typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* the three.js globe, plane and trail, all driven by scroll progress */
  useEffect(() => {
    const host = mount.current, sec = wrap.current;
    if (!host || !sec) return;
    let renderer: THREE.WebGLRenderer;
    try { renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true }); } catch { return; }
    renderer.setPixelRatio(Math.min(1.5, window.devicePixelRatio || 1));
    host.appendChild(renderer.domElement);
    const glow = new THREE.Color(getComputedStyle(sec).getPropertyValue('--pf-glow').trim() || '#2fd47a');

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

    // land as dots on a Fibonacci sphere
    const pts: number[] = [];
    const N = window.innerWidth < 700 ? 12000 : 20000;
    for (let i = 0; i < N; i++) {
      const y = 1 - (i / (N - 1)) * 2, rad = Math.sqrt(1 - y * y), th = i * 2.399963;
      const lat = (Math.asin(y) * 180) / Math.PI;
      const lon = (Math.atan2(Math.sin(th) * rad, Math.cos(th) * rad) * 180) / Math.PI;
      if (!isLand(lon, lat)) continue;
      const v = toVec(lat, lon, R * 1.002);
      pts.push(v.x, v.y, v.z);
    }
    const dotsGeo = new THREE.BufferGeometry();
    dotsGeo.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
    globe.add(new THREE.Points(dotsGeo, new THREE.PointsMaterial({ color: 0xe9e5db, size: 0.021, transparent: true, opacity: 0.92 })));

    const destLocal = toVec(DEST.lat, DEST.lon, R);
    const destDot = new THREE.Mesh(new THREE.SphereGeometry(0.028, 16, 16), new THREE.MeshBasicMaterial({ color: glow }));
    destDot.position.copy(destLocal);
    globe.add(destDot);

    // yaw that puts the destination in front, and a tilt that lifts it above the composer
    const yawTo = Math.atan2(-destLocal.x, destLocal.z);
    const TILT = -0.36;
    const yawIdle = (p: number) => yawTo + 1.7 - p * 1.6; // the globe turns as you scroll in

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

    let visible = true;
    const io = new IntersectionObserver(([e]) => { visible = e.isIntersecting; }, { threshold: 0 });
    io.observe(sec);

    const tmp = new THREE.Vector3(), next = new THREE.Vector3();
    let raf = 0, last = performance.now(), sp = -1, lastTyped = -1, lastPhase = '';
    const loop = (now: number) => {
      raf = requestAnimationFrame(loop);
      const dt = Math.min(64, now - last); last = now;
      if (!visible) return;

      // scroll progress through the pinned section, eased so wheel steps glide
      let target = 1;
      if (!reduce) {
        const r = sec.getBoundingClientRect();
        const run = sec.offsetHeight - window.innerHeight;
        target = run > 0 ? Math.min(1, Math.max(0, -r.top / run)) : 0;
      }
      sp = sp < 0 ? target : sp + (target - sp) * Math.min(1, dt * 0.01);
      const p = sp;

      // DOM side: typing, fold, launch, status
      const t = Math.round(span(p, P_TYPE) * NOTE.length);
      if (t !== lastTyped) { lastTyped = t; setTyped(t); }
      const ph: Phase = p >= P_LAND ? 'landed' : p >= P_FLY[0] ? 'flying' : p >= P_FOLD[0] ? 'folding' : p >= P_TYPE[1] ? 'ready' : 'typing';
      if (ph !== lastPhase) { lastPhase = ph; setPhase(ph); }
      sec.style.setProperty('--fold', easeIO(span(p, P_FOLD)).toFixed(3));
      sec.style.setProperty('--launch', easeIO(span(p, P_LAUNCH)).toFixed(3));
      sec.style.setProperty('--reveal', (0.45 + 0.55 * span(p, [0.16, 0.38])).toFixed(3));
      sec.style.setProperty('--prog', p.toFixed(4));

      // globe turns with scroll; during the flight it swings round to the destination
      const e = easeIO(span(p, P_FLY));
      let yaw: number;
      if (p < P_FLY[0]) yaw = yawIdle(p);
      else if (p < P_LAND) {
        let from = yawIdle(P_FLY[0]);
        while (from - yawTo > Math.PI) from -= Math.PI * 2;
        while (yawTo - from > Math.PI) from += Math.PI * 2;
        yaw = from + (yawTo - from) * smooth(Math.min(1, e / 0.7));
      } else yaw = yawTo - (p - P_LAND) * 0.9;
      globe.rotation.set(TILT, yaw + drag, 0);

      // plane and trail
      const flying = p > P_FLY[0] && p < P_FLY[1] + 0.01;
      plane.visible = flying;
      if (flying) {
        curve.getPointAt(Math.min(0.999, e), tmp);
        curve.getPointAt(Math.min(1, e + 0.004), next);
        plane.position.copy(tmp);
        plane.up.copy(tmp).normalize();
        plane.lookAt(next);
        plane.scale.setScalar(1.5 * (1 - smooth(Math.max(0, (e - 0.9) / 0.1)) * 0.9) * Math.min(1, span(p, [P_FLY[0], P_FLY[0] + 0.03]) * 1.4 + 0.2));
      }
      const segs = Math.floor(e * SEG);
      trail.geometry.setDrawRange(0, segs * 36); halo.geometry.setDrawRange(0, segs * 48);
      trail.visible = halo.visible = p > P_FLY[0];
      const fade = 1 - span(p, [0.88, 0.97]);
      trailMat.opacity = fade; haloMat.opacity = 0.22 * fade;
      destDot.scale.setScalar(1 + Math.sin(now / 260) * 0.25);
      renderer.render(scene, camera);

      // pin follows the destination on screen
      const pin = pinRef.current;
      if (pin) {
        pin.classList.toggle('show', p >= P_LAND);
        globe.updateMatrixWorld();
        tmp.copy(destLocal).applyMatrix4(globe.matrixWorld);
        const facing = tmp.clone().normalize().dot(camera.position.clone().sub(tmp).normalize()) > 0;
        tmp.project(camera);
        pin.style.transform = `translate(${((tmp.x + 1) / 2) * host.clientWidth}px, ${((1 - tmp.y) / 2) * host.clientHeight}px)`;
        pin.style.opacity = facing ? '' : '0';
      }
    };
    raf = requestAnimationFrame(loop);

    return () => {
      cancelAnimationFrame(raf); ro.disconnect(); io.disconnect();
      el.removeEventListener('pointerdown', onDown); el.removeEventListener('pointermove', onMove); el.removeEventListener('pointerup', onUp); el.removeEventListener('pointercancel', onUp);
      scene.traverse((o: any) => { o.geometry?.dispose?.(); o.material?.dispose?.(); });
      renderer.dispose(); el.remove();
    };
  }, [reduce]);

  /* buttons move the scroll, so the story plays forward (or rewinds) */
  const scrollToProgress = useCallback((p: number, duration = 2.6) => {
    const sec = wrap.current;
    if (!sec) return;
    const y = sec.getBoundingClientRect().top + window.scrollY + p * (sec.offsetHeight - window.innerHeight);
    const lenis = getLenis();
    if (lenis) lenis.scrollTo(y, { duration }); else window.scrollTo({ top: y, behavior: 'smooth' });
  }, []);
  const explore = () => {
    if (onExplore) return onExplore();
    const nextEl = wrap.current?.nextElementSibling as HTMLElement | null;
    if (!nextEl) return;
    const lenis = getLenis();
    if (lenis) lenis.scrollTo(nextEl, { duration: 1.6 }); else nextEl.scrollIntoView({ behavior: 'smooth' });
  };

  const text = NOTE.slice(0, typed);
  const status = phase === 'landed' ? `Landed in ${DEST.city} · 3 hiring teams opened it`
    : phase === 'flying' ? `On its way to hiring teams in ${DEST.city}`
      : phase === 'folding' ? 'Folding your proof…'
        : phase === 'ready' ? 'Your proof, printed and checked' : 'Keep scrolling to write it';

  return (
    <section ref={wrap} className={`pf phase-${phase}${reduce ? '' : ' pf-live'}`} aria-labelledby="pf-title">
      <div className="pf-frame">
        <div className="pf-stage" ref={mount}>
          <div className="pf-pin" ref={pinRef} aria-hidden="true"><span className="stem" /><span className="tag"><Sparkle className="s" />Landed in {DEST.city}</span></div>
        </div>

        <div className="pf-headline">
          <h2 id="pf-title" className="pf-h">Send your proof<br /><span>around the world.</span></h2>
          <p>Write what you built. STUDLYF checks it, signs it and puts it in front of hiring teams, wherever they are.</p>
        </div>

        <div className="pf-card" aria-hidden="true">
          <div className="pf-paper">
            <div className="pf-paper-top">
              <span className="date">{today()}</span>
              <span className="stampbox"><Sparkle className="s" /></span>
              <svg className="mark" viewBox="0 0 90 40" aria-hidden="true">{[8, 16, 24, 32].map((y) => <path key={y} d={`M0 ${y} q 11 -6 22 0 t 22 0 t 22 0 t 22 0`} fill="none" stroke="currentColor" strokeWidth="1.2" />)}<circle cx="62" cy="20" r="15" fill="none" stroke="currentColor" strokeWidth="1.2" /></svg>
            </div>
            <p className="pf-note">{text}<span className="caret" /></p>
            <p className="pf-sign">— You, builder · STUD-HACK-2026-0114</p>
          </div>
          <span className="flap l" /><span className="flap r" />
        </div>

        <div className="pf-compose">
          <div className="pf-to"><span>To</span><span className="chip"><span className="dots"><i /><i /><i /></span>Hiring teams · {DEST.city}</span></div>
          <p className="pf-typed" aria-live="off">{text || <span className="ph">What did you build?</span>}</p>
          <div className="pf-row">
            <span className="pf-status" aria-live="polite">{status}</span>
            {phase === 'landed'
              ? <button type="button" className="pf-send done" onClick={() => scrollToProgress(0, 2)}>Send again</button>
              : <button type="button" className="pf-send" onClick={() => scrollToProgress(P_LAND + 0.01, 4.2)} disabled={phase === 'folding' || phase === 'flying'}>
                {phase === 'folding' || phase === 'flying' ? <>Sending<span className="spin" /></> : <>Send my proof<svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><path d="M3 11l18-8-8 18-2-8-8-2z" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" /></svg></>}
              </button>}
          </div>
        </div>

        <button type="button" className="pf-explore" onClick={explore}>Explore STUDLYF <span aria-hidden="true">↓</span></button>
        <div className="pf-progress" aria-hidden="true"><span /></div>
      </div>
    </section>
  );
}
