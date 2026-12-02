/**
 * Login intro, "send your proof": a proof card prints as you type, folds into a paper plane,
 * circles a dotted globe on a glowing trail and lands with a hiring team, where a pin pops up.
 * Then "Explore STUDLYF" scrolls into the product story. It plays by itself on arrival; people
 * can also edit the note and send it again, and drag the globe to turn it.
 * Reduced motion: no fold or flight, the globe stands still with the pin already shown.
 */
import React, { useCallback, useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { getLenis } from '../receipt';
import './proof-flight.css';

type Phase = 'typing' | 'ready' | 'folding' | 'flying' | 'landed';

const NOTE = 'Shipped a campus food-waste tracker in React + FastAPI. Ranked #2 of 214 teams at Code for Campus. Judged on the work, not the résumé.';
const DEST = { city: 'Bengaluru', lat: 12.97, lon: 77.59 };
const FLIGHT_MS = 4300;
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

export function ProofFlight({ onExplore }: { onExplore?: () => void }) {
  const wrap = useRef<HTMLElement>(null);
  const mount = useRef<HTMLDivElement>(null);
  const pinRef = useRef<HTMLDivElement>(null);
  const api = useRef<{ fly: () => void; reset: () => void } | null>(null);
  const touched = useRef(false);
  const [text, setText] = useState('');
  const [phase, setPhase] = useState<Phase>('typing');
  const reduce = typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* the three.js globe, plane and trail */
  useEffect(() => {
    const host = mount.current, sec = wrap.current;
    if (!host || !sec) return;
    let renderer: THREE.WebGLRenderer;
    try { renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true }); } catch { return; }
    renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
    host.appendChild(renderer.domElement);
    const glow = new THREE.Color(getComputedStyle(sec).getPropertyValue('--pf-glow').trim() || '#2fd47a');

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(34, 1, 0.1, 100);
    camera.position.set(0, 0, 7.4);
    const globe = new THREE.Group();
    scene.add(globe);

    globe.add(new THREE.Mesh(new THREE.SphereGeometry(R * 0.995, 64, 64), new THREE.MeshBasicMaterial({ color: 0x07100b })));
    const atmos = new THREE.Mesh(new THREE.SphereGeometry(R * 1.1, 64, 64), new THREE.ShaderMaterial({
      uniforms: { c: { value: glow } }, side: THREE.BackSide, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false,
      vertexShader: 'varying vec3 n; void main(){ n = normalize(normalMatrix * normal); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
      fragmentShader: 'uniform vec3 c; varying vec3 n; void main(){ float i = pow(max(0.0, 0.62 - dot(n, vec3(0.0,0.0,1.0))), 4.0); gl_FragColor = vec4(c, 1.0) * i * 0.9; }',
    }));
    scene.add(atmos);

    // land as dots on a Fibonacci sphere
    const pts: number[] = [];
    const N = window.innerWidth < 700 ? 16000 : 30000;
    for (let i = 0; i < N; i++) {
      const y = 1 - (i / (N - 1)) * 2, rad = Math.sqrt(1 - y * y), th = i * 2.399963;
      const lat = (Math.asin(y) * 180) / Math.PI;
      let lon = ((Math.atan2(Math.sin(th) * rad, Math.cos(th) * rad) * 180) / Math.PI);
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
    let yaw = yawTo + 1.4, drag = 0;
    globe.rotation.set(TILT, yaw, 0);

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
    plane.scale.setScalar(1.5);
    plane.visible = false;
    scene.add(plane);

    // flight path (world space), built from where the destination will be when we land
    let curve: THREE.CatmullRomCurve3 | null = null;
    let trail: THREE.Mesh | null = null, halo: THREE.Mesh | null = null;
    const SEG = 420;
    const buildPath = () => {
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
      curve = new THREE.CatmullRomCurve3(list);
      [trail, halo].forEach((m2) => { if (m2) { scene.remove(m2); m2.geometry.dispose(); } });
      trail = new THREE.Mesh(new THREE.TubeGeometry(curve, SEG, 0.011, 6, false), new THREE.MeshBasicMaterial({ color: glow, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
      halo = new THREE.Mesh(new THREE.TubeGeometry(curve, SEG, 0.04, 8, false), new THREE.MeshBasicMaterial({ color: glow, transparent: true, opacity: 0.22, blending: THREE.AdditiveBlending, depthWrite: false }));
      trail.geometry.setDrawRange(0, 0); halo.geometry.setDrawRange(0, 0);
      scene.add(trail, halo);
    };

    let mode: 'idle' | 'fly' | 'landed' = reduce ? 'landed' : 'idle';
    let flyStart = 0, yawFrom = yaw, landedAt = 0, reveal = reduce ? 1 : 0.45;
    if (reduce) { yaw = yawTo; }

    api.current = {
      fly: () => {
        buildPath();
        mode = 'fly'; flyStart = performance.now(); yawFrom = yaw + drag; drag = 0;
        // turn the short way round to the destination
        while (yawFrom - yawTo > Math.PI) yawFrom -= Math.PI * 2;
        while (yawTo - yawFrom > Math.PI) yawFrom += Math.PI * 2;
        plane.visible = true;
      },
      reset: () => {
        mode = 'idle'; plane.visible = false;
        [trail, halo].forEach((m2) => m2 && (m2.visible = false));
        pinRef.current?.classList.remove('show');
      },
    };

    // drag to turn the globe
    let down: number | null = null, base = 0;
    const el = renderer.domElement;
    const onDown = (e: PointerEvent) => { down = e.clientX; base = drag; el.setPointerCapture(e.pointerId); };
    const onMove = (e: PointerEvent) => { if (down !== null && mode !== 'fly') drag = base + (e.clientX - down) * 0.006; };
    const onUp = () => { down = null; };
    el.addEventListener('pointerdown', onDown); el.addEventListener('pointermove', onMove); el.addEventListener('pointerup', onUp); el.addEventListener('pointercancel', onUp);

    const size = () => {
      const w = host.clientWidth, h = host.clientHeight;
      renderer.setSize(w, h, false);
      camera.aspect = w / h;
      camera.position.z = w < 640 ? 11.5 : 9.4;
      camera.position.y = w < 640 ? 0.55 : -0.1;
      camera.updateProjectionMatrix();
    };
    size();
    const ro = new ResizeObserver(size); ro.observe(host);

    let visible = true;
    const io = new IntersectionObserver(([e]) => { visible = e.isIntersecting; }, { threshold: 0 });
    io.observe(sec);

    const tmp = new THREE.Vector3(), next = new THREE.Vector3();
    let raf = 0, last = performance.now();
    const loop = (now: number) => {
      raf = requestAnimationFrame(loop);
      const dt = Math.min(64, now - last); last = now;
      if (!visible) return;
      reveal += ((mode === 'idle' ? 0.55 : 1) - reveal) * Math.min(1, dt * 0.004);
      host.style.setProperty('--reveal', reveal.toFixed(3));

      if (mode === 'idle' && !reduce) yaw += dt * 0.00012;
      if (mode === 'fly' && curve && trail && halo) {
        const f = Math.min(1, (now - flyStart) / FLIGHT_MS);
        const e = f < 0.5 ? 2 * f * f : 1 - Math.pow(-2 * f + 2, 2) / 2;
        yaw = yawFrom + (yawTo - yawFrom) * smooth(Math.min(1, f / 0.7));
        curve.getPointAt(Math.min(0.999, e), tmp);
        curve.getPointAt(Math.min(1, e + 0.004), next);
        plane.position.copy(tmp);
        plane.up.copy(tmp).normalize();
        plane.lookAt(next);
        plane.scale.setScalar(1.5 * (1 - smooth(Math.max(0, (f - 0.9) / 0.1)) * 0.9));
        const cnt = Math.floor(e * SEG) * 6 * 6;
        trail.geometry.setDrawRange(0, cnt); halo.geometry.setDrawRange(0, Math.floor(e * SEG) * 8 * 6);
        trail.visible = halo.visible = true;
        if (f >= 1) { mode = 'landed'; landedAt = now; plane.visible = false; setPhase('landed'); pinRef.current?.classList.add('show'); }
      }
      if (mode === 'landed' && trail && halo) {
        const k = Math.max(0, 1 - (now - landedAt) / 1800);
        (trail.material as THREE.MeshBasicMaterial).opacity = k;
        (halo.material as THREE.MeshBasicMaterial).opacity = 0.22 * k;
      } else if (trail && halo) {
        (trail.material as THREE.MeshBasicMaterial).opacity = 1;
        (halo.material as THREE.MeshBasicMaterial).opacity = 0.22;
      }
      globe.rotation.set(TILT, yaw + drag, 0);
      destDot.scale.setScalar(1 + Math.sin(now / 260) * 0.25);
      renderer.render(scene, camera);

      // pin follows the destination on screen
      const pin = pinRef.current;
      if (pin) {
        globe.updateMatrixWorld();
        tmp.copy(destLocal).applyMatrix4(globe.matrixWorld);
        const front = tmp.clone().sub(camera.position).dot(tmp.clone().normalize()) < 0;
        tmp.project(camera);
        pin.style.transform = `translate(${((tmp.x + 1) / 2) * host.clientWidth}px, ${((1 - tmp.y) / 2) * host.clientHeight}px)`;
        pin.style.opacity = front ? '' : '0';
      }
    };
    raf = requestAnimationFrame(loop);
    if (reduce) pinRef.current?.classList.add('show');

    return () => {
      cancelAnimationFrame(raf); ro.disconnect(); io.disconnect();
      el.removeEventListener('pointerdown', onDown); el.removeEventListener('pointermove', onMove); el.removeEventListener('pointerup', onUp); el.removeEventListener('pointercancel', onUp);
      scene.traverse((o: any) => { o.geometry?.dispose?.(); o.material?.dispose?.(); });
      renderer.dispose(); el.remove(); api.current = null;
    };
  }, [reduce]);

  /* type the sample note, then send it by itself unless someone starts typing */
  useEffect(() => {
    if (reduce) { setText(NOTE); setPhase('landed'); return; }
    let i = 0;
    const id = window.setInterval(() => {
      if (touched.current) { window.clearInterval(id); setPhase('ready'); return; }
      i += 2; setText(NOTE.slice(0, i));
      if (i >= NOTE.length) { window.clearInterval(id); setPhase('ready'); }
    }, 26);
    return () => window.clearInterval(id);
  }, [reduce]);

  const send = useCallback(() => {
    if (phase === 'folding' || phase === 'flying' || !text.trim()) return;
    setPhase('folding');
    window.setTimeout(() => { setPhase('flying'); api.current?.fly(); }, 1500);
  }, [phase, text]);

  useEffect(() => {
    if (phase !== 'ready' || touched.current) return;
    const id = window.setTimeout(send, 900);
    return () => window.clearTimeout(id);
  }, [phase, send]);

  const again = () => { api.current?.reset(); touched.current = true; setPhase('ready'); };
  const explore = () => {
    if (onExplore) return onExplore();
    const nextEl = wrap.current?.nextElementSibling as HTMLElement | null;
    if (!nextEl) return;
    const lenis = getLenis();
    if (lenis) lenis.scrollTo(nextEl); else nextEl.scrollIntoView({ behavior: 'smooth' });
  };

  const status = phase === 'landed' ? `Landed in ${DEST.city} · 3 hiring teams opened it`
    : phase === 'flying' ? `On its way to hiring teams in ${DEST.city}`
      : phase === 'folding' ? 'Folding your proof…' : 'Your proof, printed and checked';

  return (
    <section ref={wrap} className={`pf phase-${phase}`} aria-labelledby="pf-title">
      <div className="pf-stage" ref={mount}>
        <div className="pf-pin" ref={pinRef} aria-hidden="true"><span className="stem" /><span className="tag"><Sparkle className="s" />Landed in {DEST.city}</span></div>
      </div>

      <div className="pf-head">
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
        <label className="sr-only" htmlFor="pf-note">Your proof note</label>
        <textarea id="pf-note" rows={2} value={text} maxLength={220}
          onFocus={() => { touched.current = true; }}
          onChange={(e) => { touched.current = true; setText(e.target.value); if (phase === 'typing' || phase === 'landed') setPhase('ready'); }}
          placeholder="What did you build?" disabled={phase === 'folding' || phase === 'flying'} />
        <div className="pf-row">
          <span className="pf-status" aria-live="polite">{status}</span>
          {phase === 'landed'
            ? <button type="button" className="pf-send done" onClick={again}>Send again</button>
            : <button type="button" className="pf-send" onClick={() => { touched.current = true; send(); }} disabled={phase === 'folding' || phase === 'flying' || !text.trim()}>
              {phase === 'folding' || phase === 'flying' ? <>Sending<span className="spin" /></> : <>Send my proof<svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><path d="M3 11l18-8-8 18-2-8-8-2z" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" /></svg></>}
            </button>}
        </div>
      </div>

      <button type="button" className="pf-explore" onClick={explore}>Explore STUDLYF <span aria-hidden="true">↓</span></button>
    </section>
  );
}
