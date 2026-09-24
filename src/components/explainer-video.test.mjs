import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { initExplainerVideo } from './explainer-video.mjs';

function fixture({ supported = true, rejectPlayback = false } = {}) {
  const events = new Map();
  const page = { style: { overflow: 'auto' } };
  let focused = false;
  let played = 0;
  let paused = 0;
  let unloaded = 0;
  const trigger = {
    addEventListener: (name, handler) => events.set(`trigger:${name}`, handler),
    focus: () => { focused = true; },
  };
  const video = {
    dataset: { src: 'https://media.replaid.pro/replaid-explainer-music-v2.mp4' },
    play() { played++; return rejectPlayback ? Promise.reject(new Error('Playback blocked')) : Promise.resolve(); },
    pause() { paused++; },
    removeAttribute(name) { delete this[name]; },
    load() { unloaded++; },
    addEventListener: (name, handler) => events.set(`video:${name}`, handler),
  };
  const error = { hidden: true };
  const closeButton = { addEventListener: (name, handler) => events.set(`close:${name}`, handler) };
  const dialog = {
    open: false,
    ownerDocument: { documentElement: page },
    querySelector: selector => ({ video, '.explainer-close': closeButton, '.explainer-error': error })[selector],
    showModal: supported ? function () { this.open = true; } : undefined,
    close() { this.open = false; events.get('dialog:close')(); },
    getBoundingClientRect: () => ({ left: 20, right: 800, top: 20, bottom: 500 }),
    addEventListener: (name, handler) => events.set(`dialog:${name}`, handler),
  };
  initExplainerVideo(trigger, dialog);
  return { dialog, page, video, error, events,
    state: () => ({ focused, played, paused, unloaded }),
    click: (extra = {}) => {
      let prevented = false;
      events.get('trigger:click')?.({ button: 0, preventDefault() { prevented = true; }, ...extra });
      return prevented;
    },
  };
}

test('video is requested only after activation and unloaded when the dialog closes', () => {
  const view = fixture();
  assert.equal(view.video.src, undefined);
  assert.equal(view.state().played, 0);
  assert.equal(view.click(), true);
  assert.equal(view.dialog.open, true);
  assert.equal(view.page.style.overflow, 'hidden');
  assert.equal(view.video.src, view.video.dataset.src);
  view.events.get('close:click')();
  assert.equal(view.dialog.open, false);
  assert.equal(view.video.src, undefined);
  assert.equal(view.page.style.overflow, 'auto');
  assert.deepEqual(view.state(), { focused: true, played: 1, paused: 1, unloaded: 1 });
  view.click();
  assert.equal(view.video.src, view.video.dataset.src);
  assert.equal(view.state().played, 2);
});

test('native Escape close has the same cleanup as the close button', () => {
  const view = fixture();
  view.click();
  view.dialog.close();
  assert.equal(view.state().paused, 1);
  assert.equal(view.state().focused, true);
  assert.equal(view.page.style.overflow, 'auto');
});

test('only clicks outside the dialog bounds dismiss the player', () => {
  const view = fixture();
  view.click();
  view.events.get('dialog:click')({ target: view.dialog, clientX: 100, clientY: 100 });
  assert.equal(view.dialog.open, true);
  view.events.get('dialog:click')({ target: view.video, clientX: 1, clientY: 1 });
  assert.equal(view.dialog.open, true);
  view.events.get('dialog:click')({ target: view.dialog, clientX: 1, clientY: 1 });
  assert.equal(view.dialog.open, false);
});

test('unsupported dialogs and modified clicks keep the direct video link', () => {
  assert.equal(fixture({ supported: false }).click(), false);
  for (const extra of [{ ctrlKey: true }, { metaKey: true }, { shiftKey: true }, { altKey: true }, { button: 1 }]) {
    const view = fixture();
    assert.equal(view.click(extra), false);
    assert.equal(view.dialog.open, false);
    assert.equal(view.video.src, undefined);
  }
});

test('blocked playback leaves controls usable and media failures expose a fallback link', async () => {
  const view = fixture({ rejectPlayback: true });
  view.click();
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(view.dialog.open, true);
  assert.equal(view.error.hidden, true);
  view.events.get('video:error')();
  assert.equal(view.error.hidden, false);
  view.dialog.close();
  view.click();
  assert.equal(view.error.hidden, true);
});


test('the built player has an accessible name without a visible title or footer copy', () => {
  const html = readFileSync(new URL('../../dist/index.html', import.meta.url), 'utf8');
  const dialog = html.match(/<dialog\b[^>]*id="explainer-dialog"[\s\S]*?<\/dialog>/)?.[0];
  assert.ok(dialog);
  assert.match(dialog, /aria-label="Replaid product overview"/);
  assert.doesNotMatch(dialog, /<h[1-6]\b|explainer-description|aria-labelledby|aria-describedby/);
  assert.match(dialog, /aria-label="Close video"/);
  assert.match(dialog, /<video\b[^>]*controls[^>]*playsinline/);
});
