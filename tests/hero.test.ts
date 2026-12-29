import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { runInNewContext } from 'node:vm';
import { transform } from '@astrojs/compiler-rs';
import { ScriptTarget, transpileModule } from 'typescript';

const source = await readFile(new URL('../src/components/Hero.astro', import.meta.url), 'utf8');
const script = transform(source).scripts.find((script) => script.type === 'inline')?.code;
assert(script, 'Hero must contain its browser script');
const { outputText } = transpileModule(script, {
  compilerOptions: { target: ScriptTarget.ES2022 },
});

test('homepage intro respects reload and navigation intervals without consuming deep links', async () => {
  const layout = await readFile(new URL('../src/layouts/Base.astro', import.meta.url), 'utf8');
  const init = layout.match(/<script is:inline>([\s\S]*?)<\/script>/)?.[1];
  assert(init);
  const now = 2_000_000;
  const visit = (type: string, elapsed: number, hash = '', home = true) => {
    const classes = new Set<string>();
    const storage = new Map([['wtg-intro', String(now - elapsed)]]);
    runInNewContext(init, {
      document: {
        documentElement: {
          classList: classes,
          dataset: {},
          hasAttribute: (key: string) => home && key === 'data-home',
        },
      },
      Date: { now: () => now },
      performance: { getEntriesByType: () => [{ type }] },
      location: { hash },
      localStorage: { getItem: () => null },
      sessionStorage: { getItem: storage.get.bind(storage), setItem: storage.set.bind(storage) },
    });
    if (!home || classes.has('no-intro')) {
      assert.equal(storage.get('wtg-intro'), String(now - elapsed));
      return false;
    }
    assert.equal(storage.get('wtg-intro'), String(now));
    return true;
  };
  assert(!visit('reload', 19_999));
  assert(visit('reload', 20_000));
  assert(!visit('navigate', 899_999));
  assert(visit('navigate', 900_000));
  assert(!visit('navigate', now, '#music'));
  assert(!visit('back_forward', now));
  assert(!visit('navigate', now, '', false));
});

test('skipping the intro from Replay cannot reactivate it and Tab stays native', async () => {
  const src = await readFile(new URL('../src/components/Intro.astro', import.meta.url), 'utf8');
  const code = transform(src).scripts.find((s) => s.type === 'inline')?.code;
  assert(code);
  const replay = new EventTarget();
  const intro = Object.assign(new EventTarget(), {
    isConnected: true,
    remove() {
      this.isConnected = false;
    },
  });
  const document = {
    documentElement: { classList: { contains: () => true, remove() {} } },
    querySelector: (s: string) => (s === '.intro' ? intro : replay),
    body: {
      prepend() {
        intro.isConnected = true;
      },
    },
  };
  const sessionStorage = {
    setItem: () => {
      throw new Error('Storage disabled');
    },
  };
  // Dispatch the bubbled keydown on the focused button.
  runInNewContext(
    transpileModule(code, { compilerOptions: { target: ScriptTarget.ES2022 } }).outputText,
    {
      window: replay,
      document,
      sessionStorage,
      AbortController,
      setTimeout,
      clearTimeout,
      matchMedia: () => Object.assign(new EventTarget(), { matches: false }),
    },
  );
  for (const key of ['Enter', ' ', 'Tab']) {
    replay.dispatchEvent(new Event('click'));
    assert(intro.isConnected);
    const event = Object.assign(new Event('keydown', { cancelable: true }), { key });
    replay.dispatchEvent(event);
    assert(!intro.isConnected);
    assert.equal(event.defaultPrevented, key !== 'Tab');
  }
  replay.dispatchEvent(new Event('click'));
  intro.dispatchEvent(new Event('pointerdown'));
  assert(intro.isConnected, 'keep the overlay over controls until tap completion');
  intro.dispatchEvent(new Event('click'));
  assert(!intro.isConnected);
});

function setup({ reducedMotion = false, saveData = false, loaded = true } = {}) {
  const connection = { saveData, effectiveType: '4g' };
  const page = new EventTarget();
  const attributes = new Map([['aria-label', 'Pause']]);
  const button = Object.assign(new EventTarget(), {
    hidden: true,
    dataset: { play: 'Play', pause: 'Pause' },
    setAttribute: (name: string, value: string) => attributes.set(name, value),
  });
  const video = Object.assign(new EventTarget(), {
    paused: true,
    preload: 'none',
    playCalls: 0,
    play() {
      this.playCalls++;
      this.paused = false;
      video.dispatchEvent(new Event('play'));
      video.dispatchEvent(new Event('playing'));
      return Promise.resolve();
    },
    pause() {
      if (this.paused) return;
      this.paused = true;
      video.dispatchEvent(new Event('pause'));
    },
  });
  const classes = new Set<string>();
  const hero = {
    querySelector: (selector: string) =>
      selector === 'video' ? video : selector === '.hero__toggle' ? button : null,
    classList: {
      add: (name: string) => classes.add(name),
      toggle: (name: string, active: boolean) =>
        active ? classes.add(name) : classes.delete(name),
    },
  };
  const document = Object.assign(new EventTarget(), {
    hidden: false,
    readyState: loaded ? 'complete' : 'interactive',
    querySelector: (selector: string) => (selector === '.hero' ? hero : null),
  });
  const reduced = Object.assign(new EventTarget(), { matches: reducedMotion });
  let intersection = (_entries: { isIntersecting: boolean }[]) => {};
  runInNewContext(outputText, {
    document,
    navigator: { connection },
    addEventListener: page.addEventListener.bind(page),
    matchMedia: () => reduced,
    IntersectionObserver: class {
      constructor(callback: typeof intersection) {
        intersection = callback;
      }
      observe() {}
    },
  });
  return {
    connection,
    load() {
      document.readyState = 'complete';
      page.dispatchEvent(new Event('load'));
    },
    document,
    reduced,
    video,
    button,
    classes,
    attributes,
    show: (visible: boolean) => intersection([{ isIntersecting: visible }]),
  };
}

test('hero rechecks data restrictions at load and on late visibility', () => {
  const beforeLoad = setup({ loaded: false });
  beforeLoad.show(true);
  beforeLoad.connection.saveData = true;
  beforeLoad.load();

  const beforeVisible = setup();
  beforeVisible.connection.effectiveType = '2g';
  beforeVisible.show(true);

  for (const state of [beforeLoad, beforeVisible]) {
    state.show(false);
    state.show(true);
    assert.equal(state.video.playCalls, 0);
    assert(state.button.hidden);
  }
});

test('a slower connection keeps the playing loop and its pause control', () => {
  const { connection, load, show, video, button, attributes } = setup({ loaded: false });
  show(true);
  assert.equal(video.playCalls, 0);
  load();
  assert(!video.paused);
  connection.effectiveType = '2g';
  show(true);
  assert(!video.paused);
  assert(!button.hidden);
  assert.equal(attributes.get('aria-label'), 'Pause');
  button.dispatchEvent(new Event('click'));
  assert(video.paused);
  assert.equal(attributes.get('aria-label'), 'Play');
});

test('hero waits for visibility and pauses without replacing its playing frame', () => {
  const state = setup();
  assert(state.video.paused);
  assert.equal(state.video.preload, 'none');
  state.show(true);
  assert(!state.video.paused);
  state.document.hidden = true;
  state.document.dispatchEvent(new Event('visibilitychange'));
  assert(state.video.paused);
  assert(state.classes.has('is-playing'));
  state.document.hidden = false;
  state.document.dispatchEvent(new Event('visibilitychange'));
  assert(!state.video.paused);
  state.show(false);
  assert(state.video.paused);
});

test('blocked autoplay offers Play and starts on the first activation', async () => {
  const { video, button, show, attributes, connection } = setup();
  const play = video.play;
  const denied = Promise.reject(new DOMException('Autoplay blocked', 'NotAllowedError'));
  video.play = () => denied;
  show(true);
  await denied.catch(() => {});
  assert.equal(attributes.get('aria-label'), 'Play');
  assert(!button.hidden);

  video.play = play;
  connection.saveData = true;
  show(false);
  show(true);
  assert(video.paused);
  assert(!button.hidden);
  assert.equal(attributes.get('aria-label'), 'Play');
  button.dispatchEvent(new Event('click'));
  assert(!video.paused);
  assert.equal(attributes.get('aria-label'), 'Pause');
});

test('motion changes and tab visibility preserve the visitor pause choice', () => {
  const state = setup({ reducedMotion: true });
  state.show(true);
  assert(state.video.paused);
  assert(state.button.hidden);
  state.reduced.matches = false;
  state.reduced.dispatchEvent(new Event('change'));
  assert(!state.video.paused);
  assert(!state.button.hidden);
  state.button.dispatchEvent(new Event('click'));
  assert(state.video.paused);
  assert.equal(state.attributes.get('aria-label'), 'Play');
  state.reduced.matches = true;
  state.reduced.dispatchEvent(new Event('change'));
  state.reduced.matches = false;
  state.reduced.dispatchEvent(new Event('change'));
  state.document.dispatchEvent(new Event('visibilitychange'));
  state.show(true);
  assert(state.video.paused);
  state.button.dispatchEvent(new Event('click'));
  assert(!state.video.paused);
  assert.equal(state.attributes.get('aria-label'), 'Pause');
  const saved = setup({ saveData: true });
  saved.show(true);
  assert(saved.video.paused);
  assert(saved.button.hidden);
});
