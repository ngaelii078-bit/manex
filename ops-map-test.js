const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

test('operations map preserves its viewport and unlocks scrolling on close or navigation', () => {
  const listeners = {};
  let map, frame, expand, observer;
  let bodyLocked = false;
  let invalidated = 0;
  let panelPresent = true;
  const document = {
    addEventListener: (name, handler) => { listeners[name] = handler; },
    body: {classList: {toggle: (_, on) => { bodyLocked = on; }, remove: () => { bodyLocked = false; }}},
    querySelector: () => panelPresent && frame?.classList.value ? frame : null
  };
  class MutationObserver {
    constructor(handler) { observer = handler; }
    observe() {}
  }
  const layer = {addTo() { return this; }};
  const L = {
    map() {
      map = {
        center: {lat: -4.334, lng: 15.32}, zoom: 11,
        setView(center, zoom) { this.center = {lat: center[0], lng: center[1]}; this.zoom = zoom; return this; },
        getCenter() { return this.center; }, getZoom() { return this.zoom; },
        invalidateSize() { invalidated++; }, remove() {}
      };
      return map;
    },
    control: {zoom: () => layer}, tileLayer: () => layer
  };
  const root = {
    isConnected: true,
    set innerHTML(value) {
      this.html = value;
      frame = {classList: {value: value.includes('is-expanded'), toggle(_, on) { this.value = on; }}};
      expand = {handlers: {}, addEventListener(name, handler) { this.handlers[name] = handler; }, setAttribute() {}, focus() {}};
    },
    get innerHTML() { return this.html; },
    querySelector(selector) {
      if (selector === '.ops-map-frame') return frame;
      if (selector === '[data-action="map-expand"]') return expand;
      if (selector === '#operations-map') return {};
      return null;
    },
    querySelectorAll() { return []; }
  };
  const window = {L};
  vm.runInNewContext(fs.readFileSync(path.join(__dirname, 'ops.js'), 'utf8'), {
    window, document, L, MutationObserver, setTimeout: fn => fn(), console
  });
  const state = {clock: {minutes: 780}, reps: [], trucks: [], events: []};
  window.renderOperations(root, state, () => {});

  expand.handlers.click();
  assert.equal(frame.classList.value, true);
  assert.equal(bodyLocked, true);
  assert.ok(invalidated > 0);

  map.setView([-4.4, 15.4], 14);
  window.renderOperations(root, {...state, clock: {minutes: 781}}, () => {});
  observer();
  assert.deepEqual([map.center.lat, map.center.lng, map.zoom], [-4.4, 15.4, 14]);
  assert.equal(frame.classList.value, true);
  assert.equal(bodyLocked, true);

  listeners.keydown({key: 'Escape'});
  assert.equal(frame.classList.value, false);
  assert.equal(bodyLocked, false);

  expand.handlers.click();
  assert.equal(bodyLocked, true);
  panelPresent = false;
  observer();
  assert.equal(bodyLocked, false);
});
