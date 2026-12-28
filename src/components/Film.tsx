'use client';

import { useEffect, useRef, useState, type ReactNode } from 'react';
import { asset } from '@/data/content';
import { captions, chapters, clamp, END, hump, ramp, STILLS, type CaptionId } from '@/film/timeline';
import type { World } from '@/film/world';

const FADE = 0.28;

/** Runs the whole page. The children are its captions, marked with `data-cap`. Their text is always in the page. */
export default function Film({ children }: { children: ReactNode }) {
  const film = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  const lens = useRef<HTMLDivElement>(null);
  const video = useRef<HTMLVideoElement>(null);
  const paused = useRef(false);
  const [state, setState] = useState<'loading' | 'on' | 'off'>('loading');
  const [still, setStill] = useState(false);

  useEffect(() => {
    const root = film.current!;
    const clip = video.current!;
    const set = stage.current!;
    const calm = window.matchMedia('(prefers-reduced-motion: reduce)');
    const caps = [...set.querySelectorAll<HTMLElement>('[data-cap]')].map((el) => {
      const id = el.dataset.cap as CaptionId;
      return { el, id, span: captions[id], shown: -1 };
    });
    const callouts = [...set.querySelectorAll<HTMLElement>('[data-part]')];
    const rows = [...set.querySelectorAll<HTMLElement>('.stack li')];
    let held = -1;
    let world: World | null = null;
    let dead = false;
    let raf = 0;
    let u = -1;
    let clock = 0;
    let rise = 0;
    let last = performance.now();
    let [w, h, dpr, slow] = [0, 0, 1, 0];
    let run = 1;
    let drawn = false;
    const pointer = { x: 0, y: 0, on: 0, tx: 0, ty: 0, ton: 0 };

    const measure = () => {
      const c = canvas.current!;
      const [nw, nh] = [c.clientWidth, c.clientHeight];
      run = Math.max(1, root.offsetHeight - window.innerHeight);
      if (nw !== w || nh !== h) {
        [w, h] = [nw, nh];
        world?.resize(w, h);
      }
    };

    const loop = (now: number) => {
      raf = requestAnimationFrame(loop);
      const gap = now - last;
      last = now;
      const dt = Math.min(gap / 1000, 1 / 20);
      const quiet = calm.matches;

      let target = clamp((window.scrollY - root.offsetTop) / run) * END;
      if (quiet) target = STILLS.reduce((a, b) => (Math.abs(b - target) < Math.abs(a - target) ? b : a));
      if (quiet || u < 0 || Math.abs(target - u) > 3) u = target;
      else u += (target - u) * (1 - Math.exp(-5.5 * dt));

      if (!paused.current && !quiet) clock += dt;
      if (world) rise = quiet || paused.current || u > 0.6 ? 1 : Math.min(1, rise + dt / 3.4);
      const ease = 1 - Math.exp(-4 * dt);
      pointer.x += (pointer.tx - pointer.x) * ease;
      pointer.y += (pointer.ty - pointer.y) * ease;
      pointer.on += (pointer.ton - pointer.on) * ease;

      // Scrolling goes down the list; pointing at a line holds it
      const row = u < 13.6 || u > 15.8 ? -1 : held >= 0 ? held : Math.min(rows.length - 1, Math.floor(clamp((u - 13.85) / 1.6) * rows.length));
      rows.forEach((el, i) => (el.dataset.on = String(i === row)));
      const uses = rows[row]?.dataset.uses;

      const covered = u > 3.8 && u < 4.7;
      // Behind the footage nothing is visible, so nothing is drawn
      if (world && (!covered || !drawn)) world.render({ u, time: clock + 40, rise, playing: !paused.current && !quiet, pointer, lit: uses ? uses.split(' ') : null });
      drawn = true;

      for (const c of caps) {
        const [a, b] = c.span;
        const o = quiet ? (u >= a && u <= b + 0.1 ? 1 : 0) : hump(u, a, a + FADE, b, b + FADE);
        if (o === 0 && c.shown === 0) continue;
        c.shown = o;
        c.el.style.opacity = o.toFixed(3);
        c.el.dataset.live = String(o > 0.5);
        const side = u < (a + b) / 2 ? 1 - ramp(u, a, a + FADE) : -ramp(u, b, b + FADE);
        c.el.style.transform = quiet ? '' : `translateY(${(side * 2.4).toFixed(2)}rem)`;
      }
      if (world) {
        callouts.forEach((el, i) => {
          const p = world!.anchors[el.dataset.part as 'eye'];
          const o = quiet ? hump(u, 1.8, 1.9, 2.1, 2.2) : hump(u, 1.5 + i * 0.1, 1.72 + i * 0.1, 2.25, 2.45);
          el.style.opacity = o.toFixed(3);
          el.style.transform = `translate(${p.x.toFixed(1)}px, ${p.y.toFixed(1)}px)`;
          el.style.setProperty('--draw', o.toFixed(3));
        });
      }

      // Through the lens and back out
      const inn = ramp(u, 3.2, 3.8);
      const out = ramp(u, 4.7, 5.15);
      const el = lens.current!;
      const seen = !!world && inn > 0 && out < 1;
      el.style.visibility = seen ? 'visible' : 'hidden';
      if (seen) {
        const full = Math.hypot(w, h) / 2 + 20;
        const [x0, y0, r] =
          out > 0 ? [w / 2, h * 0.42, full * 1.15 * (1 - out)] : [world!.anchors.lens.x, world!.anchors.lens.y, Math.min(world!.lensRadius, full * 1.3) * ramp(u, 3.2, 3.45) + full * 1.3 * inn * inn * inn];
        // Fully open means no circle at all, so landing here directly never depends on where the lens was
        el.style.clipPath = inn === 1 && out === 0 ? 'none' : `circle(${r.toFixed(1)}px at ${x0.toFixed(1)}px ${y0.toFixed(1)}px)`;
        clip.style.scale = quiet ? '1' : (1.35 - 0.35 * inn + out * 0.25).toFixed(3);
      }
      if (u > 1.2 && u < 8 && !clip.src) {
        const tall = w / h < 0.9;
        clip.poster = asset(tall ? '/media/flight-tall.jpg' : '/media/flight.jpg');
        clip.src = asset(tall ? '/media/flight-tall.mp4' : '/media/flight.mp4');
      }
      const play = seen && !paused.current && !quiet;
      if (play && clip.paused) clip.play().catch(() => {});
      if (!play && !clip.paused) clip.pause();

      // Give up sharpness before smoothness
      if (world && !quiet && !paused.current && gap < 200) slow = slow * 0.95 + (gap > 24 ? 1 : 0) * 0.05;
      if (world && slow > 0.6 && dpr > 0.6) {
        dpr = Math.max(0.6, dpr - 0.2);
        world.setDpr(dpr);
        slow = 0;
      }
    };

    const move = (e: PointerEvent) => {
      if (e.pointerType === 'touch') return;
      pointer.tx = (e.clientX / window.innerWidth) * 2 - 1;
      pointer.ty = 1 - (e.clientY / window.innerHeight) * 2;
      pointer.ton = 1;
    };
    const leave = () => (pointer.ton = 0);
    const hold = (e: PointerEvent) => (held = rows.indexOf((e.target as HTMLElement).closest<HTMLElement>('.stack li')!));
    const lost = (e: Event) => {
      e.preventDefault();
      world = null;
      setState('off');
    };
    // Tabbing to something inside a hidden caption brings its scene on screen
    const focus = (e: FocusEvent) => {
      const cap = (e.target as HTMLElement).closest<HTMLElement>('[data-cap]');
      if (!world || !cap || cap.dataset.live === 'true') return;
      const [a, b] = captions[cap.dataset.cap as CaptionId];
      window.scrollTo({ top: root.offsetTop + (run * Math.min(END, (a + Math.min(b, END)) / 2 + 0.1)) / END, behavior: 'instant' });
    };

    measure();
    const c = canvas.current!;
    dpr = Math.min(window.devicePixelRatio || 1, Math.min(w, h) < 700 ? 1.5 : 1.5);
    import('@/film/world')
      .then(({ createWorld }) => createWorld(c, w, h, dpr))
      .then((made) => {
        if (dead) return made.dispose();
        world = made;
        measure();
        world.resize(w, h);
        last = performance.now();
        setState('on');
      })
      .catch((err) => {
        console.warn('The 3D film could not start.', err);
        if (!dead) setState('off');
      });

    const watch = new ResizeObserver(measure);
    watch.observe(document.body);
    watch.observe(c);
    window.addEventListener('pointermove', move, { passive: true });
    document.addEventListener('pointerleave', leave);
    set.addEventListener('focusin', focus);
    set.addEventListener('pointerover', hold);
    c.addEventListener('webglcontextlost', lost);
    raf = requestAnimationFrame(loop);
    return () => {
      dead = true;
      cancelAnimationFrame(raf);
      watch.disconnect();
      window.removeEventListener('pointermove', move);
      document.removeEventListener('pointerleave', leave);
      set.removeEventListener('focusin', focus);
      set.removeEventListener('pointerover', hold);
      c.removeEventListener('webglcontextlost', lost);
      world?.dispose();
    };
  }, []);

  // Without the film the menu points at the text itself
  useEffect(() => {
    if (state !== 'off') return;
    const first = { medals: 'medal', code: 'langs', work: 'skyvision', experience: 'bsc', contact: 'contact' };
    for (const [id, cap] of Object.entries(first)) stage.current!.querySelector(`[data-cap='${cap}']`)!.id = id;
  }, [state]);

  return (
    <div className="film" data-still={still || undefined} ref={film} data-state={state} style={{ '--end': END } as React.CSSProperties}>
      {state !== 'off' && Object.entries(chapters).map(([id, u]) => (
        <span key={id} id={id} className="chapter" style={{ '--u': u } as React.CSSProperties} />
      ))}
      <canvas ref={canvas} className="sky" data-state={state} aria-hidden="true" />
      <div className="film-stage" ref={stage}>
        <div className="film-lens" ref={lens}>
          <video ref={video} muted loop playsInline preload="none" aria-label="The view from a drone flying down a simulated street behind the rest of its swarm, with boxes around the cars it detects" />
        </div>
        {children}
        <button
          type="button"
          className="film-pause"
          onClick={() => {
            paused.current = !paused.current;
            setStill(paused.current);
          }}
        >
          {still ? 'Play motion' : 'Pause motion'}
        </button>
      </div>
    </div>
  );
}
