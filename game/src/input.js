// input.js — keyboard flight controls plus mouse steering.
// Arrows / WASD fly, SHIFT-CTRL throttle, SPACE cargo, B boost, P/M/R/H/Q/E.

import { clamp } from './config.js';

export function createInputState() {
  return {
    keys: new Set(), roll: 0, pitch: 0,
    throttleUp: false, throttleDown: false, boost: false,
    mouseActive: false, mouseX: 0.5, mouseY: 0.5, mouseMovedAt: -99,
    pressedQueue: [],
  };
}

const PREVENT_DEFAULT = new Set([
  'ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Space',
]);

export function attachInput(input, canvas, nowSeconds) {
  window.addEventListener('keydown', (event) => {
    if (PREVENT_DEFAULT.has(event.code)) event.preventDefault();
    if (!event.repeat) input.pressedQueue.push(event.code);
    input.keys.add(event.code);
  });
  window.addEventListener('keyup', (event) => input.keys.delete(event.code));
  window.addEventListener('blur', () => input.keys.clear());
  canvas.addEventListener('pointermove', (event) => {
    const rect = canvas.getBoundingClientRect();
    input.mouseX = (event.clientX - rect.left) / rect.width;
    input.mouseY = (event.clientY - rect.top) / rect.height;
    input.mouseMovedAt = nowSeconds();
    input.mouseActive = true;
  });
  canvas.addEventListener('pointerdown', (event) => {
    input.pressedQueue.push('PointerDown');
    input.clickX = event.clientX; input.clickY = event.clientY;
  });
  canvas.addEventListener('pointerleave', () => { input.mouseActive = false; });
}

export function readFlightControls(input, timeSeconds) {
  const k = input.keys;
  let roll = 0, pitch = 0;
  if (k.has('ArrowLeft') || k.has('KeyA')) roll -= 1;
  if (k.has('ArrowRight') || k.has('KeyD')) roll += 1;
  if (k.has('ArrowUp') || k.has('KeyW')) pitch += 1;
  if (k.has('ArrowDown') || k.has('KeyS')) pitch -= 1;

  // Mouse steering: offset from centre banks and pitches, unless keys are held.
  const mouseFresh = input.mouseActive && timeSeconds - input.mouseMovedAt < 6;
  if (roll === 0 && pitch === 0 && mouseFresh) {
    roll = clamp((input.mouseX - 0.5) * 2.6, -1, 1);
    if (Math.abs(roll) < 0.09) roll = 0;
    pitch = clamp((0.5 - input.mouseY) * 2.3, -1, 1);
    if (Math.abs(pitch) < 0.09) pitch = 0;
  }
  input.roll = roll;
  input.pitch = pitch;
  input.throttleUp = k.has('ShiftLeft') || k.has('ShiftRight');
  input.throttleDown = k.has('ControlLeft') || k.has('ControlRight');
  input.boost = k.has('KeyB');
  return input;
}

export function drainPressedKeys(input) {
  const pressed = input.pressedQueue.slice();
  input.pressedQueue.length = 0;
  return pressed;
}
