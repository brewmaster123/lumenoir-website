import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { Sky, type Scene } from './sky';

/**
 * One continuous shot. Scroll moves the camera between a handful of composed frames;
 * time only breathes on the stars and the light. With reduced motion none of this runs:
 * the page is laid out as still pictures by CSS alone.
 */
const $ = <T extends HTMLElement>(s: string) => document.querySelector<T>(s)!;
const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const ease = (t: number) => t * t * t * (t * (t * 6 - 15) + 10);

type Frame = { at: number; scene: Scene };

const root = document.documentElement;
if (root.classList.contains('cine')) {
  try {
    start();
    root.dataset.ready = '';
  } catch (e) {
    // anything unexpected: fall back to the still version rather than a half-built one
    console.warn('Lumenoir: still version', e);
    ScrollTrigger.getAll().forEach((t) => t.kill(true));
    root.classList.remove('cine');
  }
}

function start() {
  gsap.registerPlugin(ScrollTrigger);
  const canvas = $<HTMLCanvasElement>('[data-sky]');
  const mark = $('[data-wordmark]');
  const slot = $('[data-moon-slot]');
  const sky = Sky.create(canvas);
  const stageEl = slot.closest<HTMLElement>('.stage')!;
  let frames: Frame[] = [];
  let home = { x: 0, y: 0, r: 1 };
  let lettersUntil = 0;
  const dark = { from: 0, to: 0 };

  const box = (el: HTMLElement) => ({ top: el.getBoundingClientRect().top + scrollY, h: el.offsetHeight });

  /** Composes every frame of the shot for the current window. */
  function compose() {
    const vw = innerWidth;
    const vh = canvas.clientHeight || innerHeight;
    const sv = stageEl.offsetHeight;
    // the same conditions as in the styles of Home.astro
    const tall = matchMedia('(max-aspect-ratio: 1/1), (max-width: 799px) and (min-height: 560px)').matches;
    const short = matchMedia('(max-height: 559px) and (min-aspect-ratio: 1/1)').matches;
    mark.style.transform = 'none';
    const a = slot.getBoundingClientRect(), stage = stageEl.getBoundingClientRect();
    home = { x: a.left + a.width / 2, y: a.top - stage.top + a.height / 2, r: Math.max(a.width / 2, 1) };

    const o = box($('[data-scene="opening"]')), s = box($('[data-scene="signals"]'));
    const r = box($('[data-scene="rooms"]')), w = box($('[data-scene="dawn"]')), g = box($('[data-goodnight]'));

    const A: Scene = { ...home, az: 201, el: -17, lit: 1, sx: -vw, sy: vh, sr: 20, star: 0, sigFrom: 0, sigStep: 0, sigOn: 0, sig: 0, drift: 0 };
    // close to the ground: the lit limb sweeps down one side, the night side holds the words
    const R = tall ? vh * 0.62 : Math.max(vw * 0.56, vh * 0.8);
    const B: Scene = { ...A, x: tall ? vw * 0.62 : vw * 0.6, y: tall ? vh * 0.68 : vh * 0.56, r: R, az: tall ? 128 : 194, el: -19, drift: 400 };
    // the limb becomes the horizon of one night, signals light up along it
    // (on short screens the words take more room, so the horizon climbs above them)
    const hy = Math.min(vh * 0.34, $('[data-signals-text]').offsetTop - Math.max(34, vh * 0.08));
    const hr = tall ? vh * 0.95 : short ? vw * 1.7 : Math.max(vw * 0.92, vh * 1.25);
    const span = Math.asin(clamp((vw * 0.43) / hr, 0, 0.95)) * 57.3;
    const C: Scene = { ...B, x: vw * 0.5, y: hy + hr, r: hr, az: 124, el: short ? -72 : -60, lit: 1, sigFrom: 90 + span, sigStep: -span / 4, drift: 900 };
    const C2: Scene = { ...C, az: 104, sig: 1, sigOn: 0.02, drift: 1000 };
    const D: Scene = { ...C2, az: 58, sigOn: 9, drift: 1500 };
    const E: Scene = { ...D, y: D.y + vh * 0.75, lit: 0, sig: 0, drift: 1900 };
    const end = document.documentElement.scrollHeight - vh;
    // before dawn: a dark globe, the star still behind it
    const gr = tall ? vh * 0.85 : short ? vw * 1.5 : Math.max(vw * 0.78, vh * 1.2);
    const title = $('[data-goodnight] h2').getBoundingClientRect().top + scrollY - end;
    const gy = Math.min(vh * 0.4, title - vh * 0.02);
    const starR = tall ? vw * 0.06 : Math.min(vw, vh) * 0.048;
    const F: Scene = { ...E, x: vw * 0.5, y: gy + gr + vh * 0.7, r: gr, az: 90, el: -70, lit: 0, sx: vw * 0.5, sy: gy + starR * 3 + vh * 0.7, sr: starR, star: 0, sigOn: 9, drift: 2600 };
    const F2: Scene = { ...F, el: -66, lit: 0.45, y: gy + gr + vh * 0.45, sy: gy + starR * 3 + vh * 0.45 };
    const G: Scene = { ...F, y: gy + gr, sy: gy + starR * 3.5, el: -66, lit: 0.5, star: 0.25, drift: 3000 };
    const H: Scene = { ...G, sy: gy - starR * 2.1, el: short ? -73 : -60, lit: 1, star: 1, drift: 3300 };

    lettersUntil = o.top + sv * 1.55;
    frames = [
      { at: 0, scene: A },
      { at: o.top + sv * 0.18, scene: A },
      { at: lettersUntil, scene: B },
      { at: o.top + o.h - sv * 0.75, scene: { ...B, az: B.az - 3, drift: 480 } },
      { at: s.top + sv * 0.02, scene: C },
      { at: s.top + sv * 0.2, scene: C2 },
      { at: s.top + s.h - sv * 1.75, scene: D },
      { at: s.top + s.h - sv * 0.65, scene: E },
      { at: w.top - sv * 0.4, scene: F },
      { at: g.top - sv * 0.35, scene: F2 },
      { at: end - sv * 0.55, scene: G },
      { at: end, scene: H },
    ];
    dark.from = r.top;
    dark.to = w.top - vh;
  }

  function sample(y: number): Scene {
    let i = 0;
    while (i < frames.length - 2 && y > frames[i + 1].at) i++;
    const f = frames[i], n = frames[i + 1], out = { ...f.scene };
    const k = clamp((y - f.at) / Math.max(n.at - f.at, 1)), e = ease(k);
    for (const key of Object.keys(out) as (keyof Scene)[])
      out[key] += (n.scene[key] - out[key]) * (key === 'sigOn' ? k : e);
    // the radius grows along a curve and the centre follows it, so a zoom feels steady
    const r = f.scene.r * Math.pow(n.scene.r / f.scene.r, e);
    if (Math.abs(n.scene.r - f.scene.r) > 1) {
      const m = (r - f.scene.r) / (n.scene.r - f.scene.r);
      out.x = f.scene.x + (n.scene.x - f.scene.x) * m;
      out.y = f.scene.y + (n.scene.y - f.scene.y) * m;
    }
    out.r = r;
    return out;
  }

  let y = scrollY, last = -1, live = false, idle = 0;
  const hand = { x: 0, y: 0, tx: 0, ty: 0 };
  if (matchMedia('(hover: hover)').matches)
    addEventListener('pointermove', (e) => { hand.tx = e.clientX / innerWidth - 0.5; hand.ty = e.clientY / innerHeight - 0.5; }, { passive: true });

  function tick(time: number, dt: number) {
    const target = scrollY;
    if (Math.abs(target - y) > innerHeight * 1.5) y = target; // a jump, not a scroll
    y += (target - y) * (1 - Math.exp(-dt / 110));
    if (Math.abs(target - y) < 0.3) y = target;
    hand.x += (hand.tx - hand.x) * 0.03;
    hand.y += (hand.ty - hand.y) * 0.03;
    const still = y === last && Math.abs(hand.tx - hand.x) < 0.002;
    last = y;
    if (target > dark.from && target < dark.to) return; // the rooms and the watch have their own light
    if (still && ++idle % 2) return; // at rest, half the frames are enough
    const s = sample(y);

    // the letters belong to the same camera as the moon
    const z = s.r / home.r, o = y < lettersUntil ? clamp(1 - (z - 1) / 1.5) : 0;
    mark.style.visibility = o > 0 ? 'visible' : 'hidden';
    if (o > 0) {
      mark.style.transform = `translate3d(${s.x - home.x}px, ${s.y - home.y}px, 0) scale(${z})`;
      mark.style.opacity = String(o);
    }
    if (live && sky) {
      const breath = 1 + Math.sin(time * 0.42) * 0.022 + Math.sin(time * 0.17) * 0.016;
      sky.draw({ ...s, az: s.az + hand.x * 7, el: s.el - hand.y * 5, lit: s.lit * breath, star: s.star * breath }, time);
    }
  }

  /** Words come and go with the light, scrubbed by the same scroll. */
  function words() {
    const scrub = 0.4;
    gsap.timeline({ scrollTrigger: { trigger: '[data-scene="opening"]', start: 'top top', end: 'bottom bottom', scrub } })
      .to('[data-opening-text]', { opacity: 0, y: -30, duration: 0.12, ease: 'none' }, 0.05)
      .fromTo('[data-vow]', { opacity: 0 }, { opacity: 1, duration: 0.14, ease: 'none' }, 0.5)
      .to('[data-vow]', { opacity: 0, duration: 0.1, ease: 'none' }, 0.9);
    gsap.timeline({ scrollTrigger: { trigger: '[data-scene="signals"]', start: 'top 45%', end: 'bottom bottom', scrub } })
      .fromTo('[data-signals-text]', { opacity: 0 }, { opacity: 1, duration: 0.18, ease: 'none' }, 0.1)
      .to('[data-signals-text]', { opacity: 0, duration: 0.12, ease: 'none' }, 0.78)
      .to({}, { duration: 0.1 });

    // each new lamp opens its own room, starting from the lamp itself
    const tl = gsap.timeline({ scrollTrigger: { trigger: '[data-scene="rooms"]', start: 'top top', end: 'bottom bottom', scrub, invalidateOnRefresh: true } });
    gsap.utils.toArray<HTMLElement>('[data-room]').slice(1).forEach((room, i) => {
      const img = room.querySelector<HTMLElement>('.room-screen')!;
      const at = () => `${img.offsetLeft + img.offsetWidth * (i ? 0.68 : 0.78)}px ${img.offsetTop + img.offsetWidth * (i ? 0.24 : 0.34)}px`;
      tl.fromTo(room,
        { clipPath: () => `circle(0px at ${at()})` },
        { clipPath: () => `circle(${Math.hypot(innerWidth, innerHeight) * 1.05}px at ${at()})`, duration: 1, ease: 'power2.in' }, 0.55 + i * 1.6);
    });
    tl.to({}, { duration: 0.55 });

    gsap.fromTo('[data-painting]', { yPercent: -7 }, { yPercent: 9, ease: 'none', scrollTrigger: { trigger: '[data-scene="watch"]', start: 'top bottom', end: 'bottom top', scrub: true } });
    gsap.fromTo('[data-goodnight] > *', { opacity: 0 }, { opacity: 1, stagger: 0.12, ease: 'none', scrollTrigger: { trigger: '[data-goodnight]', start: 'bottom 125%', end: 'max', scrub } });
  }

  compose();
  words();
  ScrollTrigger.addEventListener('refresh', () => { sky?.resize(); compose(); last = -1; });
  gsap.ticker.add(tick);
  document.fonts?.ready.then(() => ScrollTrigger.refresh());

  const show = () => {
    live = true;
    y = scrollY;
    last = -1;
    root.classList.remove('no-sky');
    requestAnimationFrame(() => { canvas.classList.add('on'); slot.classList.add('lit'); });
  };
  // no WebGL, a failed download or a lost context: the same scenes as still pictures
  const hide = () => {
    live = false;
    canvas.classList.remove('on');
    slot.classList.remove('lit');
    root.classList.add('no-sky');
  };
  if (!sky) return hide();
  const light = () => sky.load(canvas.dataset.relief!, canvas.dataset.disc!).then(show).catch((e) => {
    console.warn('Lumenoir sky is off:', e);
    hide();
  });
  if (document.readyState === 'complete') light(); else addEventListener('load', light, { once: true });

  canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); hide(); });
  canvas.addEventListener('webglcontextrestored', () => {
    try { sky.restore(); show(); } catch { hide(); }
  });
}
