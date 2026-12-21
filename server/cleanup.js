'use strict';
/* Türkiye 81 İl – sunucu tarafı sohbet temizliği.
   3 gündür oyuna girmeyen oyuncuların özel mesajları ve aile sohbeti mesajları silinir.
   Başkasının mesajına dokunulmaz: yalnızca pasif oyuncunun KENDİ yazdıkları gider.
   Çalıştırma: node cleanup.js          (gerçekten siler)
               node cleanup.js --dry    (sadece ne sileceğini yazar) */
const admin = require('firebase-admin');
const { INACTIVE_MS, makeInactive, planThread, planFamChat } = require('./planner');
const DRY = process.argv.includes('--dry');
const URL = process.env.FIREBASE_DB_URL || 'https://turkiye81-bf858-default-rtdb.europe-west1.firebasedatabase.app';
const _d = JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT), _k = String(_d.private_key), _b = _k.replace(/-----(BEGIN|END)[^-]*-----/g, '').replace(/\\n/g, '').replace(/\s+/g, ''); console.log('DIAG keys=' + Object.keys(_d).join(',') + ' raw=' + _k.length + ' clean=' + _b.length + ' badcodes=' + [...new Set(_b.replace(/[A-Za-z0-9+\/=]/g, ''))].map(c => c.charCodeAt(0)).join(',') + ' begins=' + (_k.match(/BEGIN/g) || []).length);
admin.initializeApp({
  credential: admin.credential.cert((() => { const sa = JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT); const b = String(sa.private_key).replace(/-----(BEGIN|END)[^-]*-----/g, '').replace(/\\n/g, '').replace(/\s+/g, ''); sa.private_key = '-----BEGIN PRIVATE KEY-----\n' + b.match(/.{1,64}/g).join('\n') + '\n-----END PRIVATE KEY-----\n'; return sa; })()),
  databaseURL: URL
});
const db = admin.database();

async function shallow(path) {
  const tok = (await admin.app().options.credential.getAccessToken()).access_token;
  const r = await fetch(`${URL}/${path}.json?shallow=true`, { headers: { Authorization: 'Bearer ' + tok } });
  if (!r.ok) throw new Error('shallow ' + path + ' ' + r.status);
  return Object.keys((await r.json()) || {});
}
async function flush(up) {
  const keys = Object.keys(up);
  for (let i = 0; i < keys.length; i += 400) {
    const part = {}; keys.slice(i, i + 400).forEach(k => { part[k] = up[k]; });
    if (!DRY) await db.ref().update(part);
  }
}

(async () => {
  const now = Date.now();
  const seen = (await db.ref('seen').once('value')).val() || {};
  const players = Object.keys((await db.ref('gid2uid').once('value')).val() || {});

  // Yeni sürümü henüz açmamış oyunculara 3 günlük süre tanı: ilk görülüşte "şimdi" yaz
  const boot = {}; let nBoot = 0;
  players.forEach(p => { if (typeof seen[p] !== 'number') { boot['seen/' + p] = now; seen[p] = now; nBoot++; } });
  // Hesabı silinmiş oyuncuların seen kaydını temizle
  const alive = new Set(players);
  Object.keys(seen).forEach(g => { if (!alive.has(g)) boot['seen/' + g] = null; });
  await flush(boot);

  const inactive = makeInactive(seen, now, INACTIVE_MS);
  let delDm = 0, delFam = 0, threads = 0, up = {};
  const push = u => { Object.assign(up, u); };

  for (const pair of await shallow('dms')) {
    const m = /^(\d{9})_(\d{9})$/.exec(pair);
    if (!m || !(inactive(m[1]) || inactive(m[2]))) continue;      // iki taraf da aktifse hiç okuma
    const msgs = (await db.ref('dms/' + pair).once('value')).val();
    const u = planThread(pair, msgs, inactive);
    const n = Object.keys(u).filter(k => k.startsWith('dms/')).length;
    if (n) { delDm += n; threads++; push(u); }
    if (Object.keys(up).length > 400) { await flush(up); up = {}; }
  }
  for (const col of (await shallow('')).filter(k => /^fams_.+_chat$/.test(k))) {
    const msgs = (await db.ref(col).once('value')).val();
    const u = planFamChat(col, msgs, inactive);
    delFam += Object.keys(u).length; push(u);
    if (Object.keys(up).length > 400) { await flush(up); up = {}; }
  }
  await flush(up);
  console.log(`${DRY ? '[DENEME] ' : ''}ozel mesaj: ${delDm} silindi (${threads} sohbet), aile mesaji: ${delFam} silindi, yeni seen kaydi: ${nBoot}`);
  process.exit(0);
})().catch(e => { console.error(e); process.exit(1); });
