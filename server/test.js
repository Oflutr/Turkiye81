const assert = require('assert');
const { makeInactive, planThread, planFamChat, INACTIVE_MS } = require('./planner');
const now = 1e12, day = 864e5;
const A = '111111111', B = '222222222', C = '333333333', D = '444444444';
const seen = { [A]: now - 4 * day, [B]: now - 1 * day, [C]: now - 10 * day /* D yok: bilinmiyor */ };
const ina = makeInactive(seen, now, INACTIVE_MS);
assert(ina(A) && !ina(B) && ina(C) && !ina(D), 'pasiflik');
// 1) A pasif, B aktif: A'nin mesajlari gider, B'ninki kalir, onizleme B'nin son mesajina doner
let u = planThread(A + '_' + B, {
  m1: { f: A, at: 10, t: 'a1', k: 'm' }, m2: { f: B, at: 20, t: 'b1', k: 'm' }, m3: { f: A, at: 30, t: 'a2', k: 'm' } }, ina);
assert.deepStrictEqual(Object.keys(u).filter(k => k.startsWith('dms/')).sort(), ['dms/' + A + '_' + B + '/m1', 'dms/' + A + '_' + B + '/m3']);
assert(u['dms/' + A + '_' + B + '/m2'] === undefined, 'B mesaji korunmali');
assert.strictEqual(u['dmi/' + A + '/' + B].t, 'b1'); assert.strictEqual(u['dmi/' + B + '/' + A].o, A);
// 2) iki taraf da pasif: sohbet tamamen gider, onizlemeler silinir
u = planThread(A + '_' + C, { x: { f: A, at: 1, t: 'x' }, y: { f: C, at: 2, t: 'y' } }, ina);
assert(u['dmi/' + A + '/' + C] === null && u['dmi/' + C + '/' + A] === null && Object.keys(u).length === 4);
// 3) iki taraf aktif ya da bilinmiyor: hicbir sey yapma
assert.deepStrictEqual(planThread(B + '_' + D, { z: { f: B, at: 1, t: 'z' } }, ina), {});
assert.deepStrictEqual(planThread(D + '_' + B, { z: { f: D, at: 1, t: 'z' } }, ina), {}, 'bilinmeyen silinmez');
// 4) gecersiz anahtar / bos
assert.deepStrictEqual(planThread('abc', { q: { f: A } }, ina), {}); assert.deepStrictEqual(planThread(A + '_' + B, null, ina), {});
// 5) oda daveti onizlemesi
u = planThread(A + '_' + B, { i: { f: B, at: 5, k: 'inv', rid: 'Q123456' }, j: { f: A, at: 9, t: 'k' } }, ina);
assert.strictEqual(u['dmi/' + A + '/' + B].t, '🎙 Oda daveti');
// 6) aile sohbeti
u = planFamChat('fams_F1_chat', { a: { a: A, at: 1 }, b: { a: B, at: 2 }, c: { a: D, at: 3 }, s: { at: 4, t: 'sistem' } }, ina);
assert.deepStrictEqual(Object.keys(u), ['fams_F1_chat/a']);
console.log('tum testler gecti');
