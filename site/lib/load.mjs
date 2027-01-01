// Loading a game or a machine that somebody else wrote.
//
// Each is one small text file of plain JavaScript that exports one object. It may use
// numbers, arrays and the console's own Math, and nothing else: no imports, no network,
// no clock, no randomness of its own.
//
// Three fences, and this file is only the first:
//   1. vet() reads the text and refuses what is plainly outside the rules. It keeps
//      games deterministic and honest mistakes out. It is not a security boundary:
//      JavaScript cannot be made safe by reading it.
//   2. Where it runs. In a browser: a sandboxed frame with no network and no access to
//      the page around it. In a validator: a separate process with no files, no child
//      processes and no secrets. That is the boundary.
//   3. The clock. A run that takes too long is stopped.

import { math, open, W, MAX_TICKS, MAX_SOURCE } from './console.mjs';

const BANNED = ['import', 'require', 'process', 'globalThis', 'window', 'self', 'document', 'fetch', 'XMLHttpRequest',
  'WebSocket', 'eval', 'Function', 'constructor', '__proto__', 'prototype', 'Date', 'performance', 'setTimeout',
  'setInterval', 'setImmediate', 'queueMicrotask', 'Promise', 'async', 'await', 'yield', 'Worker', 'postMessage',
  'localStorage', 'sessionStorage', 'indexedDB', 'navigator', 'location', 'Reflect', 'Proxy', 'Symbol', 'WeakRef',
  'FinalizationRegistry', 'Atomics', 'SharedArrayBuffer', 'WebAssembly', 'Intl', 'console', 'alert', 'this',
  'arguments', 'with', 'debugger', 'random', 'toLocaleString'];
// Names that mean something on a web page. Inside a game they are made to mean nothing.
const SHADOW = ['top', 'parent', 'frames', 'opener', 'history', 'external', 'caches', 'crypto', 'name', 'status',
  'origin', 'event', 'closed', 'frameElement', 'chrome', 'browser', 'Buffer', 'global', 'module', 'exports',
  'String', 'Object', 'Number', 'Boolean', 'RegExp', 'JSON', 'Error', 'escape', 'unescape', 'atob', 'btoa'];
const MAY_NEW = ['Uint8Array', 'Int8Array', 'Uint16Array', 'Int16Array', 'Int32Array', 'Uint32Array', 'Float32Array', 'Float64Array', 'Array', 'Map', 'Set'];

// Take comments and the insides of strings out, so a word in a comment is not a word in the code.
function strip(src) {
  let out = '', i = 0;
  while (i < src.length) {
    const c = src[i], d = src[i + 1];
    if (c === '/' && d === '/') { while (i < src.length && src[i] !== '\n') i++; continue; }
    if (c === '/' && d === '*') { i += 2; while (i < src.length && !(src[i] === '*' && src[i + 1] === '/')) i++; i += 2; continue; }
    if (c === '"' || c === "'" || c === '`') {
      out += c; i++;
      while (i < src.length && src[i] !== c) { if (src[i] === '\\') i++; if (c === '`' && src[i] === '$' && src[i + 1] === '{') return null; i++; }
      out += c; i++; continue;
    }
    out += c; i++;
  }
  return out;
}

export function vet(src) {
  const why = [];
  if (typeof src !== 'string' || !src.length) return { ok: false, why: ['empty'] };
  if (src.length > MAX_SOURCE) why.push(`too long: ${src.length} characters, limit ${MAX_SOURCE}`);
  if (/[^\x09\x0a\x0d\x20-\x7e]/.test(src)) why.push('only plain ASCII text is allowed');
  const code = strip(src);
  if (code === null) return { ok: false, why: ['${...} inside a template string is not allowed'] };
  if ((code.match(/\bexport\b/g) || []).length !== 1 || !/^[ \t]*export[ \t]+default[ \t]+\{/m.test(code)) why.push('needs exactly one `export default {` and no other export');
  const body = code.replace(/\bexport[ \t]+default\b/, '');
  for (const w of BANNED) if (new RegExp(`(?<![A-Za-z0-9_$])${w}(?![A-Za-z0-9_$])`).test(body)) why.push(`word not allowed: ${w}`);
  for (const m of code.matchAll(/\bnew\s+([A-Za-z_$][\w$]*)/g)) if (!MAY_NEW.includes(m[1])) why.push(`new ${m[1]} is not allowed`);
  if (/\*\*/.test(code)) why.push('** is not allowed (its result can differ between engines)');
  if (/\[\s*["'`]/.test(code)) why.push('quoted property access x["..."] is not allowed');
  if (/\\u|\\x/.test(src)) why.push('escapes \\u and \\x are not allowed');
  return { ok: why.length === 0, why };
}

// Turn vetted text into the object it exports. Math inside it is the console's maths.
export function compile(src) {
  const v = vet(src);
  if (!v.ok) throw new Error('refused: ' + v.why.join('; '));
  const body = src.replace(/^([ \t]*)export[ \t]+default[ \t]+/m, '$1return ');
  // eslint-disable-next-line no-new-func
  const make = new Function('Math', ...SHADOW, '"use strict";\n' + body);
  const obj = make(math);
  if (!obj || typeof obj !== 'object') throw new Error('refused: the file must export an object');
  return obj;
}

const isFn = (f) => typeof f === 'function';
const fnv = (px, h) => { for (let i = 0; i < px.length; i++) { h ^= px[i]; h = Math.imul(h, 16777619); } return h >>> 0; };

// Play a game a few times with a dull player and refuse it if it breaks the rules of the
// console: wrong shape, a crash, or a frame that differs between two identical runs.
export function probeGame(game, seeds = [11, 12, 13]) {
  const why = [], m = game.meta || {};
  if (!/^[a-z][a-z0-9-]{1,23}$/.test(m.id || '')) why.push('meta.id must be 2 to 24 of a-z, 0-9, -');
  if (typeof m.name !== 'string' || m.name.length < 2 || m.name.length > 16) why.push('meta.name must be 2 to 16 characters');
  if (typeof m.say !== 'string' || m.say.length < 4 || m.say.length > 48) why.push('meta.say must be 4 to 48 characters');
  if (!(m.ticks >= 30 && m.ticks <= MAX_TICKS)) why.push(`meta.ticks must be 30 to ${MAX_TICKS}`);
  for (const f of ['init', 'tick', 'draw', 'verdict']) if (!isFn(game[f])) why.push(`missing ${f}()`);
  if (why.length) return { ok: false, why };
  try {
    for (const seed of seeds) {
      const sums = [];
      for (let run = 0; run < 2; run++) {
        const ep = open(game, seed); let h = 2166136261;
        while (!ep.done) h = fnv(ep.step(ep.t % 23 === 22 ? { x: (ep.t * 7 + seed) % W, y: (ep.t * 13 + 5) % W } : null), h);
        sums.push(h + ':' + ep.t + ':' + ep.verdict);
      }
      if (sums[0] !== sums[1]) { why.push(`seed ${seed}: two identical runs gave different frames`); break; }
    }
  } catch (e) { why.push('crashed: ' + String((e && e.message) || e).slice(0, 120)); }
  return { ok: why.length === 0, why };
}

export function probeMachine(machine) {
  const why = [];
  if (!isFn(machine.act)) why.push('missing act()');
  if (machine.reset !== undefined && !isFn(machine.reset)) why.push('reset must be a function');
  return { ok: why.length === 0, why };
}
