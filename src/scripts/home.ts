import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { clamp, ease, Film, pace, ramp } from './film';
import { Sky, type Scene } from './sky';

/**
 * One continuous shot. Scroll moves the camera between a handful of composed frames;
 * time only breathes on the stars and the light. With reduced motion none of this runs:
 * the page is laid out as still pictures by CSS alone.
 */
const $ = <T extends HTMLElement>(s: string) => document.querySelector<T>(s)!;

type Frame = { at: number; scene: Scene };

/**
 * On an upright phone the whole page is one film wound by the finger (film.ts); its scenes stand still
 * in the window, laid out by the styles of Home.astro under the same condition.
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
  const film = new Film();
  /** On a phone the signals light up by themselves, one after another, once their scene is there. */
  const lights = { on: 0 };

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
    const title = g.top + $('[data-goodnight] h2').offsetTop - end;
    const gy = Math.min(vh * 0.4, title - vh * (phoneLike.matches ? 0.065 : 0.02));
    const starR = tall ? vw * 0.06 : Math.min(vw, vh) * 0.048;
    const F: Scene = { ...E, x: vw * 0.5, y: gy + gr + vh * 0.7, r: gr, az: 90, el: -70, lit: 0, sx: vw * 0.5, sy: gy + starR * 3 + vh * 0.7, sr: starR, star: 0, sigOn: 9, drift: 2600 };
    const F2: Scene = { ...F, el: -66, lit: 0.45, y: gy + gr + vh * 0.45, sy: gy + starR * 3 + vh * 0.45 };
    const G: Scene = { ...F, y: gy + gr, sy: gy + starR * 3.5, el: -66, lit: 0.5, star: 0.25, drift: 3000 };
    const H: Scene = { ...G, sy: gy - starR * 2.1, el: short ? -73 : -60, lit: 1, star: 1, drift: 3300 };

    if (phoneLike.matches) {
      film.measure($('.dawn').offsetTop, vh);
      lettersUntil = 1;
      // the numbers are scenes of the film
      frames = [
        { at: 0, scene: A },
        { at: 1, scene: B },
        { at: 2, scene: { ...C2, sigOn: 0 } },
        { at: 3, scene: { ...E, y: D.y + vh * 0.5, sigOn: 0 } },
        { at: 6, scene: F },
        { at: 7, scene: F2 },
        { at: 7.6, scene: G },
        { at: 8, scene: H },
      ];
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
    const k = clamp((y - f.at) / Math.max(n.at - f.at, phoneLike.matches ? 0.01 : 1)), e = phoneLike.matches ? pace(k) : ease(k);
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
  const rooms = { p: 0, turn: 0, at: 0 };
  const wrist = { p: 0 };
  /** Only on a phone: how the phone and the watch come into the picture (1 → 0) and leave it (0 → 1). */
  const entry = { phone: 0, watch: 0 }, exit = { phone: 0, watch: 0 };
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
      const upright = phoneLike.matches, u = film.at;
      if (upright ? u > 2.1 && u < 6 : seenPhone) {
        const stage = phoneCanvas.getBoundingClientRect();
        const p = rooms.p, t = rooms.turn;
        const t1 = Math.min(t, 1), t2 = Math.max(t - 1, 0);
        // each room places its screen under its own words; the phone moves from one place to the next as it turns
        const [r0, r1, r2] = shots.map((el) => el.getBoundingClientRect());
        const from = t <= 1 ? r0 : r1, to = t <= 1 ? r1 : r2, k = t <= 1 ? t1 : t2;
        const box = { left: from.left + (to.left - from.left) * k, top: from.top + (to.top - from.top) * k, width: from.width + (to.width - from.width) * k, height: from.height + (to.height - from.height) * k };
        const lamp = t <= 1 ? mix(lamps[0], lamps[1], t1) : mix(lamps[1], lamps[2], t2);
        const arrive = upright ? entry.phone : 1 - ease(clamp(p / 0.1));
        // on a phone it rises from below, steps back a little while it turns, and leaves upwards
        const away = upright ? Math.sin(Math.PI * k) : 0, low = stage.height;
        phone.draw({
          x: box.left - stage.left + box.width / 2, y: box.top - stage.top + box.height / 2 + (upright ? entry.phone * low * 0.8 - exit.phone * low * 0.95 : arrive * box.height * 0.12), h: box.height * (1 - away * 0.09),
          yaw: -17 + 11 * p - (upright ? 120 : 46) * arrive + 360 * t + exit.phone * 95 + Math.sin(time * 0.31) * 1.6 + hand.x * 9,
          pitch: 2.5 + Math.sin(time * 0.23) * 0.9 + hand.y * 6 + away * 5 + (entry.phone - exit.phone) * 14,
          roll: Math.sin(time * 0.19) * 0.5 - away * 5,
          screen: rooms.at, lamp, power: 0.85 + 0.15 * Math.cos(t * Math.PI * 2),
        });
      }
      if (upright ? u > 5.1 && u < 6.95 : seenWatch) {
        const stage = watchCanvas.getBoundingClientRect();
        const box = watchEl.querySelector<HTMLElement>('[data-watch-screen]')!.getBoundingClientRect();
        watch.draw({
          x: box.left - stage.left + box.width / 2, y: box.top - stage.top + box.height / 2, h: box.height,
          yaw: 9 + (innerWidth < 700 ? 11 : 18) - (innerWidth < 700 ? 38 : 47) * ease(clamp(wrist.p * 1.25)) - entry.watch * 75 + exit.watch * 60 + Math.sin(time * 0.29) * 1.8 + hand.x * 8,
          pitch: 4 + Math.sin(time * 0.21) * 1 + hand.y * 6 + (entry.watch - exit.watch) * 16,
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
    const upright = phoneLike.matches, target = scrollY;
    if (upright) {
      film.step(dt);
      y = film.at;
      if (y !== last) play?.(y);
      watchPace(dt, y !== last);
    } else {
      if (Math.abs(target - y) > innerHeight * 1.5) y = target; // a jump, not a scroll
      y += (target - y) * (1 - Math.exp(-dt / 110));
      if (Math.abs(target - y) < 0.3) y = target;
    }
    hand.x += (hand.tx - hand.x) * 0.03;
    hand.y += (hand.ty - hand.y) * 0.03;
    if (!upright || y !== last || ++pause % 2) devices?.(time);
    const still = y === last && Math.abs(hand.tx - hand.x) < 0.002 && (time - meteor.from > 1.7 || time < meteor.from);
    last = y;
    if (upright ? y > 2.95 && y < 6.15 : target > dark.from && target < dark.to) return; // the rooms and the watch have their own light
    if (still && ++idle % 2) return; // at rest, half the frames are enough
    const s = sample(y);
    if (upright) {
      if (Math.abs(y - 2) < 0.2) lights.on = Math.min(lights.on + dt / 520, 9);
      else if (y < 1.6) lights.on = 0;
      s.sigOn = lights.on;
      s.az += Math.sin(time * 0.13) * 2.5; // the light is never quite still, so neither are the shadows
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
  function words() {
    const scrub = 0.4;
    gsap.timeline({ scrollTrigger: { trigger: '[data-scene="opening"]', start: 'top top', end: 'bottom bottom', scrub } })
      .to('[data-opening-text]', { opacity: 0, y: -30, duration: 0.12, ease: 'none' }, 0.05)
      .to('[data-cue]', { opacity: 0, duration: 0.05, ease: 'none' }, 0.01)
      .fromTo('[data-vow]', { opacity: 0 }, { opacity: 1, duration: 0.14, ease: 'none' }, 0.5)
      .to('[data-vow]', { opacity: 0, duration: 0.1, ease: 'none' }, 0.9);
    gsap.timeline({ scrollTrigger: { trigger: '[data-scene="signals"]', start: 'top 45%', end: 'bottom bottom', scrub } })
      .fromTo('[data-signals-text]', { opacity: 0 }, { opacity: 1, duration: 0.18, ease: 'none' }, 0.1)
      .to('[data-signals-text]', { opacity: 0, duration: 0.12, ease: 'none' }, 0.78)
      .to({}, { duration: 0.1 });

    // one phone, three rooms: the light changes, the phone turns round and shows the next screen
    const roomEls = gsap.utils.toArray<HTMLElement>('[data-room]');
    const texts = roomEls.map((r) => r.querySelector<HTMLElement>('.room-text')!);
    const sm = (v: number, a: number, b: number) => ease(clamp((v - a) / (b - a)));
    const setRooms = (p: number) => {
      rooms.p = p;
      const t1 = sm(p, 0.3, 0.42), t2 = sm(p, 0.64, 0.76);
      rooms.turn = t1 + t2;
      rooms.at = p < 0.36 ? 0 : p < 0.7 ? 1 : 2;
      roomEls[1].style.opacity = String(t1);
      roomEls[2].style.opacity = String(t2);
      roomEls[1].style.visibility = t1 > 0 ? 'visible' : 'hidden';
      roomEls[2].style.visibility = t2 > 0 ? 'visible' : 'hidden';
      const seen = [1 - sm(p, 0.27, 0.33), sm(p, 0.39, 0.46) * (1 - sm(p, 0.61, 0.67)), sm(p, 0.73, 0.8)];
      const gone = [sm(p, 0.27, 0.33), sm(p, 0.61, 0.67), 0];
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
      gsap.fromTo(`${sel} > *`, { opacity: 0, y: 44 }, { opacity: 1, y: 0, stagger: 0.12, ease: 'none', scrollTrigger: { trigger: sel, start: 'top 92%', end: 'top 52%', scrub } });
    // the small ring in the corner: how much of the night is behind
    const phase = $('[data-phase]');
    ScrollTrigger.create({ start: 0, end: 'max', onUpdate: (self) => { phase.style.setProperty('--p', self.progress.toFixed(4)); phase.classList.toggle('on', self.progress > 0.03 && self.progress < 0.985); } });
    gsap.fromTo('[data-painting]', { yPercent: -7 }, { yPercent: 9, ease: 'none', scrollTrigger: { trigger: '[data-scene="watch"]', start: 'top bottom', end: 'bottom top', scrub: true } });
    gsap.fromTo('[data-goodnight] > *', { opacity: 0 }, { opacity: 1, stagger: 0.12, ease: 'none', scrollTrigger: { trigger: '[data-goodnight]', start: 'bottom 125%', end: 'max', scrub } });
  }

  let play: ((u: number) => void) | null = null;

  /** The phone version: everything that is not the sky or the two devices, for any moment of the film. */
  function reel() {
    const touched = new Set<HTMLElement>();
    const one = (sel: string) => $(sel);
    const many = (sel: string) => gsap.utils.toArray<HTMLElement>(sel);
    const set = (el: HTMLElement, o: number, y = 0) => {
      touched.add(el);
      el.style.opacity = o.toFixed(3);
      el.style.visibility = o > 0.001 ? 'visible' : 'hidden';
      el.style.transform = `translate3d(0, ${y.toFixed(2)}px, 0)`;
    };
    const on = (el: HTMLElement, o: number) => { touched.add(el); el.style.opacity = o.toFixed(3); el.style.visibility = o > 0.001 ? 'visible' : 'hidden'; };
    const h = canvas.clientHeight || innerHeight, rise = h * 0.1;
    /** The words of scene n: line after line they come up before it and go on up after it (soon: before the device takes their place). */
    const say = (els: HTMLElement[], n: number, u: number, out = true, soon = false) => els.forEach((el, i) => {
      const late = Math.min(i, 3) * 0.045;
      const come = n === 0 ? 1 : ramp(u, n - 0.56 + late, n - 0.24 + late), go = !out ? 0 : soon ? ramp(u, n + 0.06 + late * 0.4, n + 0.32 + late * 0.4) : ramp(u, n + 0.16 + late * 0.6, n + 0.5 + late * 0.6);
      set(el, come * (1 - go), (1 - come) * rise - go * rise);
    });
    const top = document.querySelector<HTMLElement>('.top')!;
    const opening = one('[data-opening-text]'), cue = one('[data-cue]'), vowBox = one('[data-vow]'), vow = many('[data-vow] .line');
    const openingStage = one('.opening .stage'), signalStage = one('.signals .stage'), roomStage = one('.rooms .stage'), watchStage = one('[data-watch-stage]');
    const signals = [one('[data-signals-text] h2'), ...many('[data-signals-text] p')];
    const room = many('[data-room]'), roomWords = room.map((r) => [...r.querySelectorAll<HTMLElement>('.room-text > *')]);
    const watchWords = many('.watch-text > *'), device = one('.watch-device'), painting = one('[data-painting]');
    const trust = one('.trust'), trustWords = [one('.trust h2'), ...many('.trust-body > *')], night = many('[data-goodnight] > *');
    const phase = one('[data-phase]');

    play = (u) => {
      on(openingStage, u < 1.75 ? 1 : 0);
      on(top, 1 - ramp(u, 0.02, 0.3));
      set(opening, 1 - ramp(u, 0.02, 0.36), -ramp(u, 0, 0.45) * rise);
      on(cue, 1 - ramp(u, 0, 0.12));
      on(vowBox, u > 0.4 ? 1 : 0);
      say(vow, 1, u);
      on(signalStage, ramp(u, 1.4, 1.75) * (1 - ramp(u, 2.5, 2.85)));
      say(signals, 2, u);

      // three rooms: the light of the next one comes up over the last while the phone turns round
      on(roomStage, u > 2.1 && u < 6 ? 1 : 0);
      on(room[0], ramp(u, 2.2, 2.8));
      on(room[1], ramp(u, 3.22, 3.78));
      on(room[2], ramp(u, 4.22, 4.78));
      roomWords.forEach((els, i) => say(els, 3 + i, u, true, i === 2));
      const t1 = pace(clamp(u - 3)), t2 = pace(clamp(u - 4));
      rooms.p = clamp((u - 3) / 2);
      rooms.turn = t1 + t2;
      rooms.at = t1 < 0.5 ? 0 : t2 < 0.5 ? 1 : 2;
      entry.phone = 1 - ramp(u, 2.12, 2.95);
      exit.phone = ramp(u, 5.12, 5.95);

      // the watch comes up where the phone has left
      const sky = ramp(u, 5.25, 5.75);
      on(watchStage, sky * (1 - ramp(u, 6.35, 6.85)));
      set(painting, ramp(u, 5.35, 5.85), (6 - u) * h * 0.09);
      say(watchWords, 6, u, true, true);
      wrist.p = clamp((u - 5) / 2);
      entry.watch = 1 - ramp(u, 5.16, 5.95);
      exit.watch = ramp(u, 6.1, 6.9);
      set(device, 1, entry.watch * h * 0.75 - exit.watch * h * 0.7);

      on(trust, u > 6.4 && u < 7.7 ? 1 : 0);
      say(trustWords, 7, u);
      say(night, 8, u, false);
      phase.style.setProperty('--p', (u / 8).toFixed(4));
      phase.classList.toggle('on', u > 0.3 && u < 7.8);
    };
    play(film.at);
    return () => {
      play = null;
      entry.phone = entry.watch = exit.phone = exit.watch = 0;
      touched.forEach((el) => ['opacity', 'visibility', 'transform'].forEach((n) => el.style.removeProperty(n)));
    };
  }

  /** If a phone cannot keep up, the sky is drawn a little coarser: nobody sees that in motion, but everybody sees a stutter. */
  let slow = 0;
  function watchPace(dt: number, moving: boolean) {
    if (!moving || !sky || !live) return;
    slow = dt > 24 && dt < 120 ? slow + 1 : Math.max(0, slow - 0.5);
    if (slow > 24) { slow = 0; sky.coarser(); }
  }

  compose();
  // turning the phone on its side changes the reading, so the words are set up anew
  gsap.matchMedia().add({ upright: phoneLike.media, wide: `not all and ${phoneLike.media}` }, (c) => {
    last = -1;
    if (!c.conditions!.upright) { y = scrollY; return words(); }
    compose();
    film.jump();
    return reel();
  });
  ScrollTrigger.addEventListener('refresh', () => { sky?.resize(); compose(); last = -1; });
  gsap.ticker.add(tick);
  document.fonts?.ready.then(() => ScrollTrigger.refresh());

  const show = () => {
    live = true;
    y = phoneLike.matches ? film.at : scrollY;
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
