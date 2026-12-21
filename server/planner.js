'use strict';
/* Saf mantık: veriyi alır, yapılacak silme/güncelleme listesini döndürür. Ağ yok, test edilebilir. */
const INACTIVE_MS = 3 * 24 * 3600 * 1000;

function makeInactive(seen, now, ms) {
  // seen kaydı olmayan oyuncu "bilinmiyor" sayılır, asla pasif sayılmaz.
  return g => { const t = seen && seen[g]; return typeof t === 'number' && now - t > ms; };
}
const prevOf = m => (m.k === 'inv' ? '🎙 Oda daveti' : String(m.t || '').slice(0, 60));

/* Özel mesaj sohbeti: pasif oyuncunun yazdığı mesajları sil, gelen kutusu önizlemesini düzelt */
function planThread(pair, msgs, inactive) {
  const m = /^(\d{9})_(\d{9})$/.exec(pair);
  if (!m || !msgs) return {};
  const [, a, b] = m, up = {};
  const keys = Object.keys(msgs);
  const gone = keys.filter(k => { const x = msgs[k]; return x && inactive(String(x.f)); });
  if (!gone.length) return up;
  gone.forEach(k => { up['dms/' + pair + '/' + k] = null; });
  const left = keys.filter(k => !gone.includes(k) && msgs[k] && +msgs[k].at)
    .sort((x, y) => msgs[x].at - msgs[y].at);
  if (!left.length) { up['dmi/' + a + '/' + b] = null; up['dmi/' + b + '/' + a] = null; return up; }
  const l = msgs[left[left.length - 1]];
  up['dmi/' + a + '/' + b] = { o: b, f: String(l.f), t: prevOf(l), k: l.k || 'm', at: l.at };
  up['dmi/' + b + '/' + a] = { o: a, f: String(l.f), t: prevOf(l), k: l.k || 'm', at: l.at };
  return up;
}

/* Aile sohbeti (fams_<id>_chat): pasif oyuncunun yazdığı mesajlar silinir */
function planFamChat(col, msgs, inactive) {
  const up = {};
  Object.keys(msgs || {}).forEach(k => {
    const x = msgs[k];
    if (x && x.a != null && inactive(String(x.a))) up[col + '/' + k] = null;
  });
  return up;
}
module.exports = { INACTIVE_MS, makeInactive, planThread, planFamChat };
