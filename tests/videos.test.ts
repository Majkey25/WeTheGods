import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { runInNewContext } from 'node:vm';
import { transform } from '@astrojs/compiler-rs';
import { ScriptTarget, transpileModule } from 'typescript';

const source = await readFile(new URL('../src/components/Videos.astro', import.meta.url), 'utf8');
const script = transform(source).scripts.find((script) => script.type === 'inline')?.code;
assert(script, 'Videos must contain its browser script');
const { outputText } = transpileModule(script, {
  compilerOptions: { target: ScriptTarget.ES2022 },
});

function setup() {
  let focused: VideoElement | undefined;
  class VideoElement extends EventTarget {
    src = '';
    replaceWith(next: VideoElement) {
      const index = cards.indexOf(this);
      if (index !== -1) cards[index] = next;
    }
    focus() {
      focused = this;
    }
  }
  const first = Object.assign(new VideoElement(), { dataset: { yt: 'aaaaaaaaaaa' } });
  const second = Object.assign(new VideoElement(), { dataset: { yt: 'bbbbbbbbbbb' } });
  const cards: VideoElement[] = [first, second];
  const hero = new EventTarget();
  const clips = [{ hidden: false }, { hidden: true }];
  const cuts = clips.map(({ hidden }) => {
    let pressed = String(!hidden);
    return Object.assign(new EventTarget(), {
      getAttribute: () => pressed,
      setAttribute: (_name: string, value: string) => {
        pressed = value;
      },
    });
  });
  const document = {
    querySelectorAll: (selector: string) => {
      if (selector === '.yt') return [first, second];
      if (selector === '.cut') return cuts;
      if (selector === '.screen .video') return clips;
      if (selector === '.hero a[href="#videos"]') return [hero];
      return [];
    },
    createElement: () => new VideoElement(),
  };
  runInNewContext(outputText, { document });
  return { first, second, cards, cuts, clips, hero, focused: () => focused };
}

function click(link: EventTarget, options: MouseEventInit = {}) {
  const event = Object.assign(new Event('click', { cancelable: true }), { button: 0, ...options });
  link.dispatchEvent(event);
  return event;
}

test('switching home clips removes the active player without loading the next one', () => {
  const { first, second, cards, cuts, clips } = setup();
  click(first);
  const player = cards[0];
  click(cuts[0]!);
  assert.equal(cards[0], player);
  click(cuts[1]!);
  assert.deepEqual(cards, [first, second]);
  assert.deepEqual(
    clips.map((clip) => clip.hidden),
    [true, false],
  );
  assert.deepEqual(
    cuts.map((cut) => cut.getAttribute()),
    ['false', 'true'],
  );
  click(second);
  assert.notEqual(cards[1], second);
  click(cuts[0]!);
  assert.deepEqual(cards, [first, second]);
});

test('the hero link returns to the featured clip without autoplay or intercepting navigation', () => {
  const { first, second, cards, cuts, clips, hero } = setup();
  click(cuts[1]!);
  click(second);
  assert(!click(hero, { ctrlKey: true }).defaultPrevented);
  assert.notEqual(cards[1], second);
  assert(!click(hero).defaultPrevented);
  assert.deepEqual(cards, [first, second]);
  assert.equal(clips[0]?.hidden, false);
});

test('modified clicks leave navigation and the current player alone', () => {
  const { first, second, cards } = setup();
  assert(click(first).defaultPrevented);
  const player = cards[0];
  for (const options of [
    { ctrlKey: true },
    { metaKey: true },
    { shiftKey: true },
    { altKey: true },
    { button: 1 },
  ]) {
    assert(!click(second, options).defaultPrevented);
    assert.equal(cards[0], player);
    assert.equal(cards[1], second);
  }
});

test('switching videos restores a playable thumbnail and focuses the new player', () => {
  const { first, second, cards, focused } = setup();
  for (const link of [first, second, first]) {
    assert(click(link).defaultPrevented);
    const player = cards[link === first ? 0 : 1];
    assert.equal(
      player?.src,
      `https://www.youtube-nocookie.com/embed/${link.dataset.yt}?autoplay=1&rel=0`,
    );
    assert.equal(focused(), player);
    if (link === first) assert.equal(cards[1], second);
    else assert.equal(cards[0], first);
  }
});
