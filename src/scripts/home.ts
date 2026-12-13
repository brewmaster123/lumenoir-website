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

/**
 * An upright phone is read screen by screen: one swipe, one scene. The page is cut into screens by the
 * styles of Home.astro (the same condition there), and nothing lags behind the finger.
 */
const phoneLike = matchMedia('(max-width: 599px) and (orientation: portrait)');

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
  /** On a phone the signals light up by themselves, one after another, once their screen is there. */
  const lights = { from: 0, reach: 1, on: 0 };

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
    const D: Scene = { ...C2, az: 72, sigOn: 9, drift: 1500 };
    const E: Scene = { ...D, y: D.y + vh * 0.75, lit: 0, sig: 0, drift: 1900 };
    const end = document.documentElement.scrollHeight - vh;
    // before dawn: a dark globe, the star still behind it
    const gr = tall ? vh * 0.85 : short ? vw * 1.5 : Math.max(vw * 0.78, vh * 1.2);
    const title = $('[data-goodnight] h2').getBoundingClientRect().top + scrollY - end;
    const gy = Math.min(vh * 0.4, title - vh * (phoneLike.matches ? 0.065 : 0.02));
    const starR = tall ? vw * 0.06 : Math.min(vw, vh) * 0.048;
    const F: Scene = { ...E, x: vw * 0.5, y: gy + gr + vh * 0.7, r: gr, az: 90, el: -70, lit: 0, sx: vw * 0.5, sy: gy + starR * 3 + vh * 0.7, sr: starR, star: 0, sigOn: 9, drift: 2600 };
    const F2: Scene = { ...F, el: -66, lit: 0.45, y: gy + gr + vh * 0.45, sy: gy + starR * 3 + vh * 0.45 };
    const G: Scene = { ...F, y: gy + gr, sy: gy + starR * 3.5, el: -66, lit: 0.5, star: 0.25, drift: 3000 };
    const H: Scene = { ...G, sy: gy - starR * 2.1, el: short ? -73 : -60, lit: 1, star: 1, drift: 3300 };

    if (phoneLike.matches) {
      // every screen has its own resting picture, and the whole way between two screens is used
      const from = w.top, way = Math.max(end - w.top, 1);
      lettersUntil = o.top + sv;
      frames = [
        { at: 0, scene: A },
        { at: o.top + sv, scene: B },
        { at: s.top, scene: { ...C2, sigOn: 0 } },
        { at: s.top + sv * 0.8, scene: { ...E, sigOn: 0 } },
        { at: from - sv * 0.4, scene: F },
        { at: from + way * 0.2, scene: F2 },
        { at: from + way * 0.6, scene: G },
        { at: end, scene: H },
      ];
      dark.from = r.top;
      dark.to = w.top - vh;
      lights.from = s.top;
      lights.reach = sv;
      return;
    }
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

  const meteor = { next: 7, from: -9, x: 0, y: 0 };
  const rooms = { p: 0, turn: 0, at: 0, near: 1 };
  const wrist = { p: 0 };
  let devices: ((time: number) => void) | null = null;

  /** The phone and the watch as objects. They come after everything else; until then, and if anything fails, the flat pictures stay. */
  async function objects() {
    const phoneCanvas = document.querySelector<HTMLCanvasElement>('[data-phone3d]');
    const watchCanvas = document.querySelector<HTMLCanvasElement>('[data-watch3d]');
    const shots = gsap.utils.toArray<HTMLElement>('[data-room-screen]');
    const watchShot = document.querySelector<HTMLElement>('[data-watch-screen]');
    if (!phoneCanvas || !watchCanvas || !watchShot || shots.length < 3) return;
    const src = (el: HTMLElement) => { const img = el.querySelector('img')!; return img.currentSrc || img.src; };
    const { createDevice } = await import('./devices');
    const phone = await createDevice(phoneCanvas, phoneCanvas.dataset.model!, shots.map(src), 0.672 * 1957 / 900);
    const watch = await createDevice(watchCanvas, watchCanvas.dataset.model!, [src(watchShot)], 0.352 * 1455 / 1188);
    const roomsEl = $('[data-scene="rooms"]'), watchEl = watchCanvas.parentElement!;
    const lamps: [number, number, number][] = [[1, 0.72, 0.42], [0.72, 0.8, 1], [1, 0.78, 0.46]];
    const mix = (a: number[], b: number[], k: number) => a.map((v, i) => v + (b[i] - v) * k) as [number, number, number];
    let seenPhone = false, seenWatch = false;
    new IntersectionObserver((es) => es.forEach((e) => { seenPhone = e.isIntersecting; })).observe(roomsEl);
    new IntersectionObserver((es) => es.forEach((e) => { seenWatch = e.isIntersecting; }), { rootMargin: '20% 0px' }).observe(watchEl);
    addEventListener('resize', () => { phone.resize(); watch.resize(); });
    ScrollTrigger.addEventListener('refresh', () => { phone.resize(); watch.resize(); });
    devices = (time) => {
      if (seenPhone) {
        const stage = phoneCanvas.getBoundingClientRect();
        const p = rooms.p, t = rooms.turn;
        const t1 = Math.min(t, 1), t2 = Math.max(t - 1, 0);
        // each room places its screen under its own words; the phone moves from one place to the next as it turns
        const [r0, r1, r2] = shots.map((el) => el.getBoundingClientRect());
        const from = t <= 1 ? r0 : r1, to = t <= 1 ? r1 : r2, k = t <= 1 ? t1 : t2;
        const box = { left: from.left + (to.left - from.left) * k, top: from.top + (to.top - from.top) * k, width: from.width + (to.width - from.width) * k, height: from.height + (to.height - from.height) * k };
        const lamp = t <= 1 ? mix(lamps[0], lamps[1], t1) : mix(lamps[1], lamps[2], t2);
        const arrive = 1 - ease(phoneLike.matches ? clamp((rooms.near - 0.25) / 0.7) : clamp(p / 0.1));
        phone.draw({
          x: box.left - stage.left + box.width / 2, y: box.top - stage.top + box.height / 2 + arrive * box.height * 0.12, h: box.height,
          yaw: -17 + 11 * p - 46 * arrive + 360 * t + Math.sin(time * 0.31) * 1.6 + hand.x * 9,
          pitch: 2.5 + Math.sin(time * 0.23) * 0.9 + hand.y * 6,
          roll: Math.sin(time * 0.19) * 0.5,
          screen: rooms.at, lamp, power: 0.85 + 0.15 * Math.cos(t * Math.PI * 2),
        });
      }
      if (seenWatch) {
        const stage = watchCanvas.getBoundingClientRect();
        const box = watchEl.querySelector<HTMLElement>('[data-watch-screen]')!.getBoundingClientRect();
        watch.draw({
          x: box.left - stage.left + box.width / 2, y: box.top - stage.top + box.height / 2, h: box.height,
          yaw: 9 + (innerWidth < 700 ? 11 : 18) - (innerWidth < 700 ? 38 : 47) * ease(clamp(wrist.p * 1.25)) + Math.sin(time * 0.29) * 1.8 + hand.x * 8,
          pitch: 4 + Math.sin(time * 0.21) * 1 + hand.y * 6,
          screen: 0, lamp: [1, 0.74, 0.44], power: 0.9,
        });
      }
    };
    for (const [el, cv, device] of [[roomsEl, phoneCanvas, phone], [watchEl, watchCanvas, watch]] as const) {
      el.classList.add('has-3d');
      // a lost graphics context: the flat picture steps in until it is back
      cv.addEventListener('webglcontextlost', () => el.classList.remove('has-3d'));
      cv.addEventListener('webglcontextrestored', () => { device.relight(); el.classList.add('has-3d'); });
    }
  }

  let y = scrollY, last = -1, live = false, idle = 0, pause = 0;
  const hand = { x: 0, y: 0, tx: 0, ty: 0 };
  if (matchMedia('(hover: hover)').matches)
    addEventListener('pointermove', (e) => { hand.tx = e.clientX / innerWidth - 0.5; hand.ty = e.clientY / innerHeight - 0.5; }, { passive: true });

  function tick(time: number, dt: number) {
    const target = scrollY;
    // a finger moves the picture itself; a wheel jumps, so there the camera glides after it
    if (phoneLike.matches || Math.abs(target - y) > innerHeight * 1.5) y = target;
    y += (target - y) * (1 - Math.exp(-dt / 110));
    if (Math.abs(target - y) < 0.3) y = target;
    hand.x += (hand.tx - hand.x) * 0.03;
    hand.y += (hand.ty - hand.y) * 0.03;
    if (phoneLike.matches) rooms.near = 1 + (y - dark.from) / lights.reach;
    if (!phoneLike.matches || y !== last || ++pause % 2) devices?.(time);
    const still = y === last && Math.abs(hand.tx - hand.x) < 0.002 && (time - meteor.from > 1.7 || time < meteor.from);
    last = y;
    if (target > dark.from && target < dark.to) return; // the rooms and the watch have their own light
    if (still && ++idle % 2) return; // at rest, half the frames are enough
    const s = sample(y);
    if (phoneLike.matches) {
      const there = Math.abs(y - lights.from) < lights.reach * 0.12;
      lights.on = there ? Math.min(lights.on + dt / 620, 9) : y < lights.from - lights.reach * 0.5 ? 0 : lights.on;
      s.sigOn = lights.on;
    }

    // the letters belong to the same camera as the moon
    const z = s.r / home.r, o = y < lettersUntil ? clamp(1 - (z - 1) / 1.5) : 0;
    mark.style.visibility = o > 0 ? 'visible' : 'hidden';
    if (o > 0) {
      mark.style.transform = `translate3d(${s.x - home.x}px, ${s.y - home.y}px, 0) scale(${z})`;
      mark.style.opacity = String(o);
    }
    if (live && sky) {
      const breath = 1 + Math.sin(time * 0.42) * 0.022 + Math.sin(time * 0.17) * 0.016;
      // now and then a meteor crosses the sky, slowly; never the same place twice
      if (time > meteor.next) {
        meteor.from = time;
        meteor.next = time + 15 + Math.random() * 16;
        meteor.x = innerWidth * (0.08 + Math.random() * 0.6);
        meteor.y = canvas.clientHeight * (0.05 + Math.random() * 0.3);
      }
      const k = (time - meteor.from) / 1.7;
      const shot = k >= 0 && k < 1
        ? { x: meteor.x + k * innerWidth * 0.26, y: meteor.y + k * innerWidth * 0.18, len: innerWidth * 0.11 * Math.sin(Math.PI * Math.min(1, k * 1.6)), lit: Math.sin(Math.PI * k) * 0.55 }
        : undefined;
      sky.draw({ ...s, az: s.az + hand.x * 7, el: s.el - hand.y * 5, lit: s.lit * breath, star: s.star * breath }, time, shot);
    }
  }

  /** Words come and go with the light, scrubbed by the same scroll. */
  function words(paged: boolean) {
    const scrub = paged ? true : 0.4;
    if (paged) {
      // measured in screens: the words of a scene are whole when its screen stands still
      gsap.timeline({ scrollTrigger: { trigger: '[data-scene="opening"]', start: 'top top', end: 'bottom top', scrub } })
        .to('[data-opening-text]', { opacity: 0, y: -60, duration: 0.4, ease: 'none' }, 0)
        .to('[data-cue]', { opacity: 0, duration: 0.15, ease: 'none' }, 0)
        .fromTo('[data-vow]', { opacity: 0, y: 70 }, { opacity: 1, y: 0, duration: 0.5, ease: 'none' }, 0.45)
        .to('[data-vow]', { opacity: 0, duration: 0.5, ease: 'none' }, 1.15)
        .to({}, { duration: 0.35 }, 1.65);
      gsap.timeline({ scrollTrigger: { trigger: '[data-scene="signals"]', start: 'top bottom', end: 'bottom top', scrub } })
        .fromTo('[data-signals-text]', { opacity: 0 }, { opacity: 1, duration: 0.5, ease: 'none' }, 0.45)
        .fromTo('[data-scene="rooms"]', { '--veil': 0 }, { '--veil': 1, duration: 0.25, ease: 'none' }, 1.02)
        .to('[data-signals-text]', { opacity: 0, duration: 0.5, ease: 'none' }, 1.2)
        .to({}, { duration: 0.3 }, 1.7);
    } else {
    gsap.timeline({ scrollTrigger: { trigger: '[data-scene="opening"]', start: 'top top', end: 'bottom bottom', scrub } })
      .to('[data-opening-text]', { opacity: 0, y: -30, duration: 0.12, ease: 'none' }, 0.05)
      .to('[data-cue]', { opacity: 0, duration: 0.05, ease: 'none' }, 0.01)
      .fromTo('[data-vow]', { opacity: 0 }, { opacity: 1, duration: 0.14, ease: 'none' }, 0.5)
      .to('[data-vow]', { opacity: 0, duration: 0.1, ease: 'none' }, 0.9);
    gsap.timeline({ scrollTrigger: { trigger: '[data-scene="signals"]', start: 'top 45%', end: 'bottom bottom', scrub } })
      .fromTo('[data-signals-text]', { opacity: 0 }, { opacity: 1, duration: 0.18, ease: 'none' }, 0.1)
      .to('[data-signals-text]', { opacity: 0, duration: 0.12, ease: 'none' }, 0.78)
      .to({}, { duration: 0.1 });
    }

    // one phone, three rooms: the light changes, the phone turns round and shows the next screen
    const roomEls = gsap.utils.toArray<HTMLElement>('[data-room]');
    const texts = roomEls.map((r) => r.querySelector<HTMLElement>('.room-text')!);
    const sm = (v: number, a: number, b: number) => ease(clamp((v - a) / (b - a)));
    // where the first change of rooms begins and ends, in three pairs: words go, the phone turns, words come
    const cut = paged ? [0.02, 0.2, 0.05, 0.45, 0.3, 0.48] : [0.27, 0.33, 0.3, 0.42, 0.39, 0.46];
    const cut2 = paged ? cut.map((v) => v + 0.5) : [0.61, 0.67, 0.64, 0.76, 0.73, 0.8];
    const setRooms = (p: number) => {
      rooms.p = p;
      const t1 = sm(p, cut[2], cut[3]), t2 = sm(p, cut2[2], cut2[3]);
      rooms.turn = t1 + t2;
      rooms.at = t1 < 0.5 ? 0 : t2 < 0.5 ? 1 : 2;
      roomEls[1].style.opacity = String(t1);
      roomEls[2].style.opacity = String(t2);
      roomEls[1].style.visibility = t1 > 0 ? 'visible' : 'hidden';
      roomEls[2].style.visibility = t2 > 0 ? 'visible' : 'hidden';
      const seen = [1 - sm(p, cut[0], cut[1]), sm(p, cut[4], cut[5]) * (1 - sm(p, cut2[0], cut2[1])), sm(p, cut2[4], cut2[5])];
      const gone = [sm(p, cut[0], cut[1]), sm(p, cut2[0], cut2[1]), 0];
      texts.forEach((el, i) => {
        el.style.opacity = String(seen[i]);
        el.style.transform = `translate3d(0, ${(1 - seen[i]) * (gone[i] > 0 ? -26 : 26)}px, 0)`;
      });
    };
    setRooms(0);
    const run = { p: 0 };
    gsap.to(run, { p: 1, ease: 'none', onUpdate: () => setRooms(run.p), scrollTrigger: { trigger: '[data-scene="rooms"]', start: 'top top', end: 'bottom bottom', scrub } });
    gsap.to(wrist, { p: 1, ease: 'none', scrollTrigger: { trigger: '[data-watch-screen]', start: 'top bottom', end: 'bottom top', scrub } });

    // words of the later scenes rise into place as they come up the screen
    for (const sel of ['.watch-text', '.trust'])
      gsap.fromTo(`${sel} > *`, { opacity: 0, y: 44 }, { opacity: 1, y: 0, stagger: 0.12, ease: 'none', scrollTrigger: { trigger: sel, start: paged ? 'top 115%' : 'top 92%', end: paged ? 'top 60%' : 'top 52%', scrub } });
    // the small ring in the corner: how much of the night is behind
    const phase = $('[data-phase]');
    ScrollTrigger.create({ start: 0, end: 'max', onUpdate: (self) => { phase.style.setProperty('--p', self.progress.toFixed(4)); phase.classList.toggle('on', self.progress > 0.03 && self.progress < 0.985); } });
    gsap.fromTo('[data-painting]', { yPercent: -7 }, { yPercent: 9, ease: 'none', scrollTrigger: { trigger: '[data-scene="watch"]', start: 'top bottom', end: 'bottom top', scrub: true } });
    gsap.fromTo('[data-goodnight] > *', { opacity: 0 }, { opacity: 1, stagger: 0.12, ease: 'none', scrollTrigger: { trigger: '[data-goodnight]', start: 'bottom 125%', end: 'max', scrub } });
  }

  compose();
  // turning the phone on its side changes the reading, so the words are set up anew
  gsap.matchMedia().add({ paged: phoneLike.media, wide: `not all and ${phoneLike.media}` }, (c) => words(!!c.conditions!.paged));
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
  const light = () => sky.load((Math.min(innerWidth, innerHeight) < 600 ? canvas.dataset.moonSmall! : canvas.dataset.moon!).split(' '), canvas.dataset.disc!).then(show).catch((e) => {
    console.warn('Lumenoir sky is off:', e);
    hide();
  });
  const later = () => { light(); objects().catch((e) => console.warn('Lumenoir: flat pictures instead of objects', e)); };
  if (document.readyState === 'complete') later(); else addEventListener('load', later, { once: true });

  canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); hide(); });
  canvas.addEventListener('webglcontextrestored', () => {
    sky.restore().then(show).catch(hide);
  });
}
