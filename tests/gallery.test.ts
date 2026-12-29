import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { setImmediate } from 'node:timers/promises';
import { runInNewContext } from 'node:vm';
import { transform } from '@astrojs/compiler-rs';
import { ScriptTarget, transpileModule } from 'typescript';

const source = await readFile(new URL('../src/components/Gallery.astro', import.meta.url), 'utf8');
const script = transform(source).scripts.find((script) => script.type === 'inline')?.code;
assert(script, 'Gallery must contain its browser script');
const { outputText } = transpileModule(script, {
  compilerOptions: { target: ScriptTarget.ES2022 },
});

function setup() {
  const photo = (caption: string) =>
    Object.assign(new EventTarget(), {
      dataset: { caption, avif: caption + '.avif', webp: caption + '.webp' },
      querySelector: () => ({ complete: true, naturalWidth: 640, currentSrc: 'thumb.webp' }),
    });
  const link = photo('First');
  const links = [link, photo('Second')];
  const clones: Picture[] = [];
  class Picture {
    source = { srcset: '' };
    image = {
      parentElement: this,
      style: {},
      src: '',
      srcset: '',
      naturalWidth: 640,
      onload: null as (() => void) | null,
      onerror: null as (() => void) | null,
      decodes: 0,
      async decode() {
        this.decodes++;
      },
      removeAttribute(name: string) {
        if (name === 'src') this.src = '';
      },
    };
    cloneNode() {
      const clone = new Picture();
      clones.push(clone);
      return clone;
    }
    querySelector(selector: string) {
      return selector === 'img' ? this.image : this.source;
    }
    replaceWith(next: Picture) {
      picture = next;
    }
  }
  let picture = new Picture();
  const caption = { textContent: '' };
  const closeButton = new EventTarget();
  const dialog = Object.assign(new EventTarget(), {
    open: false,
    showModal() {
      this.open = true;
    },
    close() {
      this.open = false;
    },
    querySelector(selector: string) {
      if (selector === '.lightbox__img') return picture.image;
      if (selector === '.lightbox__caption') return caption;
      if (selector === '.lightbox__close') return closeButton;
      return new EventTarget();
    },
  });
  const document = {
    querySelector: (selector: string) => (selector === '.lightbox' ? dialog : null),
    querySelectorAll: (selector: string) => (selector === '.gallery__item' ? links : []),
  };
  runInNewContext(outputText, { document, matchMedia: () => ({ matches: true }) });
  function open(index = 0) {
    links[index]!.dispatchEvent(Object.assign(new Event('click'), { button: 0 }));
    return { full: clones.at(-1)!, preview: clones.at(-2)! };
  }
  return { link, dialog, closeButton, caption, open, current: () => picture, clones };
}

test('a swipe released after dismissal cannot fetch or advance another photo', async () => {
  for (const reopen of [false, true]) {
    const { open, dialog, clones } = setup();
    open();
    await setImmediate();
    const touch = { pointerType: 'touch', isPrimary: true, clientX: 250, clientY: 100 };
    dialog.dispatchEvent(Object.assign(new Event('pointerdown'), touch));
    dialog.close();
    if (reopen) open(1);
    const count = clones.length;
    dialog.dispatchEvent(Object.assign(new Event('pointerup'), { ...touch, clientX: 50 }));
    assert.equal(clones.length, count);
  }
});

test('native close releases the pending photo and ignores late loads', async () => {
  const { open, dialog, current } = setup();
  const { full } = open();
  await setImmediate();
  assert.equal(current().image.src, 'thumb.webp');
  assert.equal(full.source.srcset, 'First.avif');
  assert.equal(full.image.srcset, 'First.webp');

  dialog.close();
  dialog.dispatchEvent(new Event('close'));
  full.image.onload?.();
  await setImmediate();
  assert.equal(full.image.decodes, 0);
  assert.equal(full.image.onload, null);
  assert.equal(full.image.onerror, null);
  assert.equal(full.source.srcset, '');
  assert.equal(full.image.srcset, '');
});

test('a queued close cannot cancel the next photo or allow a stale decode', async () => {
  const { open, dialog, current } = setup();
  const { full, preview } = open();
  dialog.close();
  full.image.onload?.();
  await setImmediate();
  assert.equal(full.image.decodes, 0);
  assert.equal(preview.image.decodes, 1);

  const next = open(1);
  dialog.dispatchEvent(new Event('close'));
  full.image.onload?.();
  next.full.image.onload?.();
  await setImmediate();
  assert.equal(full.image.decodes, 0);
  assert.equal(next.full.image.decodes, 1);
  assert.equal(current().source.srcset, 'Second.avif');
  assert.equal(current().image.srcset, 'Second.webp');

  dialog.close();
  dialog.dispatchEvent(new Event('close'));
  assert.equal(current().source.srcset, '');
  assert.equal(current().image.srcset, '');
});

test('only one panel expands across pointer gaps, touch and keyboard focus', () => {
  const expanded = new Set<number>([0]);
  const panels = [0, 1, 2].map((id) =>
    Object.assign(new EventTarget(), {
      setAttribute: () => expanded.add(id),
      removeAttribute: () => expanded.delete(id),
    }),
  );
  const film = { querySelector: () => panels[0], querySelectorAll: () => panels };
  const document = {
    querySelector: (selector: string) => (selector === '.film' ? film : null),
    querySelectorAll: () => [],
  };
  runInNewContext(outputText, { document, matchMedia: () => ({ matches: false }) });
  panels[2]!.dispatchEvent(Object.assign(new Event('pointermove'), { pointerType: 'mouse' }));
  panels[2]!.dispatchEvent(new Event('pointerleave'));
  panels[0]!.dispatchEvent(Object.assign(new Event('pointermove'), { pointerType: 'touch' }));
  assert.deepEqual([...expanded], [2]);
  panels[1]!.dispatchEvent(new Event('focusin'));
  panels[2]!.dispatchEvent(Object.assign(new Event('pointerenter'), { pointerType: 'mouse' }));
  assert.deepEqual([...expanded], [1]);
});

test('only an unmodified primary click opens the photo viewer', () => {
  const { link, dialog } = setup();

  function click(options: MouseEventInit = {}, cancelled = false) {
    const event = Object.assign(new Event('click', { cancelable: true }), {
      button: 0,
      ...options,
    });
    if (cancelled) event.preventDefault();
    link.dispatchEvent(event);
    return event;
  }

  for (const options of [
    { ctrlKey: true },
    { metaKey: true },
    { shiftKey: true },
    { altKey: true },
    { button: 1 },
  ]) {
    assert(!click(options).defaultPrevented);
    assert(!dialog.open);
  }

  click({}, true);
  assert(!dialog.open);

  assert(click().defaultPrevented);
  assert(dialog.open);
});

test('a two-finger tap keeps the same photo and the next single swipe still works', async () => {
  const { link, dialog, caption, current } = setup();
  link.dispatchEvent(Object.assign(new Event('click'), { button: 0 }));
  await setImmediate();
  assert.equal(caption.textContent, 'First');
  function pointer(type: string, clientX: number, isPrimary: boolean) {
    const touch = { pointerType: 'touch', clientX, clientY: 200, isPrimary };
    dialog.dispatchEvent(Object.assign(new Event(type), touch));
  }
  pointer('pointerdown', 80, true);
  pointer('pointerdown', 210, false);
  pointer('pointerup', 210, false);
  pointer('pointerup', 80, true);
  await setImmediate();
  assert.equal(caption.textContent, 'First');
  pointer('pointerdown', 210, true);
  pointer('pointerup', 80, true);
  assert.equal(current().image.src, 'thumb.webp');
  await setImmediate();
  assert.equal(caption.textContent, 'Second');
});

test('horizontal movement cancels a fling but vertical pans and pinches stay native', () => {
  const { dialog } = setup();
  function move(...touches: Pick<Touch, 'clientX' | 'clientY'>[]) {
    const start = { pointerType: 'touch', clientX: 100, clientY: 200, isPrimary: true };
    dialog.dispatchEvent(Object.assign(new Event('pointerdown'), start));
    const event = Object.assign(new Event('touchmove', { cancelable: true }), { touches });
    dialog.dispatchEvent(event);
    return event.defaultPrevented;
  }

  assert(move({ clientX: 80, clientY: 202 }));
  assert(move({ clientX: 120, clientY: 198 }));
  assert(!move({ clientX: 104, clientY: 230 }));
  assert(!move({ clientX: 80, clientY: 200 }, { clientX: 150, clientY: 200 }));
});

test('Close recovers a tap after a native pan without clicking the page beneath it', () => {
  const { dialog, closeButton } = setup();
  dialog.showModal();
  function down(isPrimary = true) {
    const pointer = { pointerType: 'touch', isPrimary, clientX: 100, clientY: 20 };
    dialog.dispatchEvent(Object.assign(new Event('pointerdown'), pointer));
  }
  function startAfterPan() {
    down();
    dialog.dispatchEvent(Object.assign(new Event('pointercancel'), { pointerType: 'touch' }));
    down();
  }
  function release() {
    const event = new Event('touchend', { cancelable: true });
    closeButton.dispatchEvent(event);
    return event.defaultPrevented;
  }

  down();
  assert(!release(), 'leave ordinary activation to the native click');
  assert(dialog.open);

  startAfterPan();
  dialog.dispatchEvent(
    Object.assign(new Event('touchmove', { cancelable: true }), {
      touches: [{ clientX: 100, clientY: 180 }],
    }),
  );
  assert(!release());
  assert(dialog.open);

  startAfterPan();
  down(false);
  assert(!release());
  assert(dialog.open);

  startAfterPan();
  assert(release(), 'suppress the follow-up click on the thumbnail behind Close');
  assert(!dialog.open);
});
