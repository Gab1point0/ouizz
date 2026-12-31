// Répétition générale d'un quiz : un grand écran + 10 téléphones séparés (vrai réseau), réponses au hasard, et des incidents de soirée.
// Usage (serveurs « ouizz » 5200 et « buzzik » 5230 lancés) :
//   node tests/soiree-e2e.mjs <quiz.json> [--de=1] [--a=99] [--nom=A] [--site=https://…/ouizz/] [--calme]
//   --de / --a : ne jouer que ces diapos (numéros du quiz entier) ; --calme : sans incident.
// Le quiz de Gabin ne doit jamais être versionné : le garder dans .tmp/. Captures : .tmp/shots/soiree-<nom>/
import fs from 'node:fs';
import os from 'node:os';
import puppeteer from 'puppeteer-core';

const arg = (n, d) => process.argv.find((a) => a.startsWith(`--${n}=`))?.slice(n.length + 3) ?? d;
const DE = +arg('de', 1), A = +arg('a', 999), NOM = arg('nom', 'A'), CALME = process.argv.includes('--calme');
const BASE = arg('site', 'http://localhost:5200/');
const quiz = JSON.parse(fs.readFileSync(process.argv[2], 'utf8'));
quiz.questions = quiz.questions.slice(DE - 1, A);
quiz.id = `soiree-${NOM}`;
const OUT = `.tmp/shots/soiree-${NOM}`; fs.rmSync(OUT, { recursive: true, force: true }); fs.mkdirSync(OUT, { recursive: true });
const NOMS = ['Alice', 'Bruno', 'Chloé', 'Dylan', 'Emma', 'Farid', 'Gaëlle', 'Hugo 🎉', 'Inès', 'Jean-Michel du 77'];
const EDGE = 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const T0 = Date.now(), hh = () => `${String(Math.floor((Date.now() - T0) / 60000)).padStart(2, '0')}:${String(Math.floor((Date.now() - T0) / 1000) % 60).padStart(2, '0')}`;
const soucis = [], debords = []; let ou = 'début';
const log = (...m) => console.log(hh(), ...m);
const souci = (m) => { const l = `${ou} : ${m}`; if (!soucis.includes(l)) { soucis.push(l); log('✘', l); } };
const ok = (c, m) => { if (c) log('✔', m); else souci(m); return c; };
const hasard = (a, b) => a + Math.random() * (b - a);
const wf = (p, fn, ms = 15000, ...a) => p.waitForFunction(fn, { polling: 120, timeout: ms }, ...a);

const b = await puppeteer.launch({ executablePath: EDGE, headless: true, protocolTimeout: 60000, args: ['--mute-audio', '--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', // 11 pages animées : la carte graphique dessine, sinon le processeur sature et fausse tout
   '--autoplay-policy=no-user-gesture-required', '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--disable-backgrounding-occluded-windows', '--disable-features=CalculateNativeWinOcclusion'] });
try { os.setPriority(b.process().pid, os.constants.priority.PRIORITY_BELOW_NORMAL); } catch { /* tant pis */ } // ne pas gêner la personne devant le PC
const reseau = { recu: 0, envoye: 0, refus: 0, coupures: 0 };
async function surveille(p, qui) {
  p.on('pageerror', (e) => souci(`${qui} erreur JS : ${e.message.slice(0, 220)}`));
  p.on('console', (m) => { if (m.type() === 'error' && !/favicon|Failed to load|ERR_|WebSocket|postMessage|permissions policy|net::|navigator.vibrate/i.test(m.text())) souci(`${qui} console : ${m.text().slice(0, 260)}`); });
  p.on('dialog', (d) => { log('fenêtre :', d.message().slice(0, 90)); void d.accept().catch(() => {}); });
  await p.evaluateOnNewDocument(() => {
    // les doigts simulés n'ont pas de « capture » : on évite une fausse erreur
    for (const k of ['setPointerCapture', 'releasePointerCapture']) { const f = Element.prototype[k]; Element.prototype[k] = function (i) { try { f.call(this, i); } catch { /* simulé */ } }; }
  });
  const c = await p.createCDPSession(); await c.send('Network.enable');
  c.on('Network.webSocketFrameReceived', (e) => { const d = e.response.payloadData; reseau.recu += d.length; if (/"status":"error"|rate.?limit|too many/i.test(d.slice(0, 600))) { reseau.refus++; souci(`${qui} : le réseau a refusé un message : ${d.slice(0, 200)}`); } });
  c.on('Network.webSocketFrameSent', (e) => { reseau.envoye += e.response.payloadData.length; });
  c.on('Network.webSocketClosed', () => { reseau.coupures++; });
}
const photo = (p, n) => p.screenshot({ path: `${OUT}/${n}.jpg`, type: 'jpeg', quality: 60 }).catch(() => {});
const clic = (p, re, sel = 'button') => p.evaluate((r, s) => { const e = [...document.querySelectorAll(s)].find((x) => !x.disabled && x.offsetParent && new RegExp(r, 'i').test(x.textContent)); e?.click(); return !!e; }, re, sel);

// ---------- le grand écran ----------
const hote = await (await b.createBrowserContext()).newPage(); await surveille(hote, 'écran'); await hote.setViewport({ width: 1920, height: 950 });
const etat = () => hote.evaluate(() => { const a = document.querySelector('.app'); return { phase: a?.dataset.phase, type: a?.dataset.qtype }; });
const sauve = async () => { await sleep(700); return hote.evaluate((id) => JSON.parse(localStorage.getItem(`ouizz.host.${id}`) ?? 'null'), quiz.id); };
const suivant = () => hote.evaluate(() => { const e = document.querySelector('.stage-bottom .btn-big'); e?.click(); return e?.textContent; });
async function rechargeEcran() {
  await hote.reload({ waitUntil: 'domcontentloaded' });
  await wf(hote, () => [...document.querySelectorAll('button')].some((x) => /Reprendre cette partie/.test(x.textContent)), 20000);
  await clic(hote, 'Reprendre cette partie'); await wf(hote, () => !!document.querySelector('.app')?.dataset.phase, 10000);
}

// ---------- les téléphones ----------
class Tel {
  constructor(nom) { this.nom = nom; this.la = false; }
  async ouvre(neuf = true) {
    if (neuf || !this.ctx) this.ctx = await b.createBrowserContext();
    this.p = await this.ctx.newPage(); await surveille(this.p, this.nom);
    await this.p.setViewport({ width: 390, height: 780, isMobile: true, hasTouch: true });
    await this.p.goto(`${BASE}#/j/${pin}`, { waitUntil: 'domcontentloaded', timeout: 60000 });
    this.la = true;
  }
  async entre(nom = this.nom) {
    await this.ouvre(true); await wf(this.p, () => !!document.querySelector('input[maxlength="20"]'), 30000);
    await this.p.evaluate((n) => { const e = document.querySelector('input[maxlength="20"]'); Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(e, n); e.dispatchEvent(new Event('input', { bubbles: true })); }, nom);
    await sleep(80); await clic(this.p, 'C’est parti');
  }
  async ferme() { this.la = false; await this.p.close().catch(() => {}); }
  phase() { return this.p.evaluate(() => { const a = document.querySelector('.app'); return { phase: a?.dataset.phase, type: a?.dataset.qtype, pts: +(document.body.innerText.match(/(-?\d+) pts/)?.[1] ?? NaN) }; }).catch(() => ({})); }
}
const tels = NOMS.map((n) => new Tel(n)), presents = () => tels.filter((t) => t.la);
const T = (n) => tels[n - 1];

/** Répond au hasard à la question affichée, avec les vrais composants */
async function repond(t, type) {
  const p = t.p;
  const valide = () => p.evaluate(() => { const x = [...document.querySelectorAll('.phone-main button.btn-primary')].find((e) => !e.disabled); x?.click(); return !!x; });
  if (type === 'choice' || type === 'truefalse' || type === 'poll') {
    await p.evaluate(() => { const l = [...document.querySelectorAll('.phone-ans .ans')]; l[Math.floor(Math.random() * l.length)]?.click(); if (document.querySelector('.phone-main button.btn-primary') && Math.random() < 0.5) l[Math.floor(Math.random() * l.length)]?.click(); });
  } else if (type === 'type' || type === 'open' || type === 'slider' || type === 'date') {
    await p.evaluate((ty) => {
      const e = document.querySelector('.phone-main textarea, .phone-main input'), P = e.tagName === 'TEXTAREA' ? HTMLTextAreaElement : HTMLInputElement, r = Math.random();
      const v = ty === 'slider' ? String(+e.min + r * (e.max - e.min)) : ty === 'date' ? `2026-0${1 + Math.floor(r * 9)}-1${Math.floor(r * 90) % 9}` : ['Le dernier des Mohicans', 'ville de Pékin', '🎉🎉🎉', 'je sais pas mdr', '<b>test</b> & "guillemets"', 'a'.repeat(290)][Math.floor(r * 6)];
      Object.getOwnPropertyDescriptor(P.prototype, 'value').set.call(e, v); e.dispatchEvent(new Event('input', { bubbles: true })); e.dispatchEvent(new Event('change', { bubbles: true }));
    }, type);
  } else if (type === 'pin') {
    await wf(p, () => { const i = document.querySelector('.pin-img img'); return i?.complete && i.naturalWidth > 0; }, 12000).catch(() => souci(`${t.nom} : l'image à pointer n'est jamais arrivée`));
    await p.evaluate(() => { const e = document.querySelector('.pin-img'); if (!e) return; const r = e.getBoundingClientRect(); e.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, buttons: 1, clientX: r.left + r.width * Math.random(), clientY: r.top + r.height * Math.random() })); });
  } else if (type === 'match') {
    const n = await p.evaluate(() => document.querySelectorAll('.phone-main .sort-item').length / 2);
    const ordre = [...Array(n).keys()].sort(() => Math.random() - 0.5);
    for (let k = 0; k < n; k++) { await p.evaluate((i) => { const e = document.querySelectorAll('.phone-main .sort-item')[i], o = { bubbles: true, cancelable: true, pointerId: 4, pointerType: 'touch' }; e?.dispatchEvent(new PointerEvent('pointerdown', o)); e?.dispatchEvent(new PointerEvent('pointerup', o)); }, k); await sleep(60); await p.evaluate((i) => document.querySelectorAll('.phone-main .sort-item')[i]?.click(), n + ordre[k]); await sleep(60); }
  } else if (type === 'blanks') {
    for (const s of await p.$$('.phone-main select')) { const o = await s.$$eval('option', (l) => l.map((x) => x.value).filter(Boolean)); await s.select(o[Math.floor(Math.random() * o.length)]); }
  }
  await sleep(150); await valide();
}
const aRepondu = (t) => t.p.evaluate(() => /Réponse envoyée/.test(document.body.innerText) || document.querySelector('.app')?.dataset.phase !== 'question').catch(() => true);
async function repondVraiment(t, type, tries = 2) {
  for (let k = 0; k < tries; k++) { await repond(t, type).catch((e) => { if (t.la) log('…', t.nom, e.message.slice(0, 90)); }); await sleep(350); if (await aRepondu(t)) return true; }
  if (t.la) souci(`${t.nom} n'a pas réussi à répondre (${type})`);
  return false;
}
/** Un singe tapote au hasard dans le mini-jeu */
const singe = (p) => p.evaluate(() => {
  clearInterval(window.__singe);
  window.__singe = setInterval(() => {
    const z = document.querySelector('.phone-main'); if (!z || document.querySelector('.app')?.dataset.phase !== 'question' || document.querySelector('.app').dataset.qtype !== 'minigame') return;
    const r = z.getBoundingClientRect(), x = r.left + r.width * Math.random(), y = r.top + Math.min(r.height, innerHeight - r.top) * Math.random(), e = document.elementFromPoint(x, y); if (!e || !z.contains(e)) return;
    const o = (dx = 0, dy = 0) => ({ bubbles: true, cancelable: true, pointerId: 5, pointerType: 'touch', isPrimary: true, buttons: 1, clientX: x + dx, clientY: y + dy });
    e.dispatchEvent(new PointerEvent('pointerdown', o()));
    const dx = (Math.random() - 0.5) * 160, dy = (Math.random() - 0.5) * 160;
    for (let k = 1; k <= 3; k++) setTimeout(() => e.dispatchEvent(new PointerEvent('pointermove', o(dx * k / 3, dy * k / 3))), k * 25);
    setTimeout(() => { e.dispatchEvent(new PointerEvent('pointerup', { ...o(dx, dy), buttons: 0 })); e.closest('button')?.click(); }, 100);
  }, 260);
}).catch(() => {});

// ---------- vérifications ----------
let attendus = NOMS.length;
async function controle(points = true) {
  const s = await sauve(); if (!s) return null;
  const L = Object.values(s.players).filter((p) => !p.kicked);
  if (L.length !== attendus) souci(`${L.length} joueurs au lieu de ${attendus} : ${L.map((p) => p.name).join(', ')}`);
  for (const p of L) {
    const somme = Object.values(s.answers).reduce((t, a) => t + (a[p.pid]?.g ?? 0), 0);
    if (!Number.isFinite(p.score) || p.score !== somme) souci(`${p.name} : ${p.score} pts mais la somme de ses questions fait ${somme}`);
  }
  if (points) for (const t of presents()) {
    let x; for (let k = 0; k < 25; k++) { x = await t.phase(); if (x.phase === s.phase) break; await sleep(200); }
    if (x.phase !== s.phase) souci(`${t.nom} reste sur « ${x.phase} » alors que l'écran est sur « ${s.phase} »`);
    const moi = L.find((p) => p.name === t.nom); if (moi && Number.isFinite(x.pts) && x.pts !== moi.score) souci(`${t.nom} voit ${x.pts} pts, l'écran compte ${moi.score}`);
  }
  return s;
}
async function images() {
  await sleep(900);
  for (let k = 0; k < 20; k++) { if (await hote.evaluate(() => [...document.images].every((i) => i.complete))) break; await sleep(500); }
  const m = await hote.evaluate(() => ({ ko: [...document.images].filter((i) => i.complete && !i.naturalWidth).map((i) => i.src.slice(0, 90)), lent: [...document.images].filter((i) => !i.complete).length }));
  if (m.ko.length) souci(`image cassée ${m.ko}`); if (m.lent) souci(`${m.lent} image(s) pas chargée(s) après 10 s`);
  // toutes les tailles d'écran courantes : TV / PC en plein écran, fenêtre normale, petit portable
  const d = [];
  for (const [w, h] of [[1920, 1080], [1366, 650], [1920, 950]]) { await hote.setViewport({ width: w, height: h }); await sleep(120); const [x, y] = await hote.evaluate(() => [document.documentElement.scrollWidth - innerWidth, document.documentElement.scrollHeight - innerHeight]); if (x > 1 || y > 1) d.push(`${w}×${h} : ${y > 1 ? `${y} px en bas` : ''}${x > 1 ? ` ${x} px à droite` : ''}`); }
  if (d.length) debords.push(`${ou} [${await hote.evaluate(() => document.querySelector('.app').dataset.phase)}] ${d.join(' ; ')}`);
}
const attendPhase = (ph, ms) => wf(hote, (x) => x.includes(document.querySelector('.app')?.dataset.phase), ms, ph).then(() => true, () => false);
const pointsDe = (s, nom) => Object.values(s.players).find((p) => p.name === nom)?.score;
/** même joueur, autre téléphone : il retape son pseudo */
async function revientAilleurs(t, nom = t.nom) {
  await t.entre(nom);
  const r = await wf(t.p, () => !!document.querySelector('.back-toast'), 12000).then(() => true, () => false);
  return ok(r, `${t.nom} revient sur un autre téléphone en retapant « ${nom} » et retrouve sa partie`);
}

// ---------- JigglyBuzz ----------
const cadre = async (p, role, ms = 25000) => { for (const t = Date.now(); Date.now() - t < ms;) { const f = p.frames().find((x) => x.url().includes(`#/integre/${role}`)); if (f && (await f.$('.app').catch(() => null))) return f; await sleep(150); } return null; };
const singeJeu = (f) => f.evaluate(() => {
  if (window.__singe) return; const R = Math.random;
  const vu = (e) => e && !e.disabled && e.offsetParent, btn = (re) => [...document.querySelectorAll('button')].find((e) => vu(e) && re.test(e.textContent));
  const mots = ['Paris', 'mario', 'Titanic', 'un trombone doré', 'Beyoncé', '1998', 'chat', 'France', 'Zelda', 'soleil', 'une girafe en plastique', 'pomme'];
  window.__singe = setInterval(() => {
    try {
      const x = btn(/C'est parti, chrono|voir la réponse/i); if (x) return x.click();
      const v = btn(/^\W*(Oui|Non|Bon|Faux|Raté|Pas bon)/i); if (v) { const l = [...document.querySelectorAll('button')].filter((e) => vu(e) && /^\W*(Oui|Non|Bon|Faux|Raté|Pas bon)/i.test(e.textContent)); return l[Math.floor(R() * l.length)].click(); }
      const c = btn(/Trouvé|Passer/i); if (c && R() < 0.4) return c.click();
      const L = [...document.querySelectorAll('input:not([type=range]):not([type=checkbox]), textarea')].filter(vu).filter((e) => !e.value);
      if (L.length && R() < 0.6) {
        const e = L[Math.floor(R() * L.length)], lettre = document.querySelector('.tel-bac')?.innerText.match(/\b([A-Z])\b/)?.[1] ?? '';
        Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(e, lettre + mots[Math.floor(R() * mots.length)]); e.dispatchEvent(new Event('input', { bubbles: true }));
        return void setTimeout(() => { if (!document.querySelector('.tel-bac')) (btn(/Envoyer|Valider/i) ?? { click: () => e.form?.requestSubmit() }).click(); }, 250);
      }
      const fini = btn(/J'ai fini/i); if (fini && !L.length) return fini.click();
      const at = document.querySelector('.jx-atelier canvas, .jx-carte-cadre canvas');
      if (vu(at) || at?.offsetParent) {
        const r = at.getBoundingClientRect(), o = (a, d) => ({ bubbles: true, cancelable: true, pointerId: 6, pointerType: 'touch', isPrimary: true, buttons: d, clientX: r.left + r.width * a[0], clientY: r.top + r.height * a[1] }), a = [R(), R()], z = [R(), R()];
        at.dispatchEvent(new PointerEvent('pointerdown', o(a, 1))); if (document.querySelector('.jx-atelier')) at.dispatchEvent(new PointerEvent('pointermove', o(z, 1)));
        at.dispatchEvent(new PointerEvent('pointerup', o(document.querySelector('.jx-atelier') ? z : a, 0))); at.dispatchEvent(new MouseEvent('click', o(a, 0)));
        const va = btn(/Valider/i); if (va && R() < 0.5) va.click(); if (R() < 0.8) return;
      }
      const ch = [...document.querySelectorAll('.tel-choix button')].filter(vu); if (ch.length && R() < 0.5) return ch[Math.floor(R() * ch.length)].click();
      const bz = [...document.querySelectorAll('.buzzer, .tel-buzz')].find(vu); if (bz && R() < 0.06) bz.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, pointerId: 6 }));
    } catch (e) { console.error('singe', e.message); }
  }, 700 + R() * 500);
}).catch(() => {});
const avanceJeu = (f) => f.evaluate(() => {
  const V = (window.__vu ??= {}), l = [...document.querySelectorAll('button')].filter((e) => !e.disabled && e.offsetParent), now = Date.now();
  const R = [[/Continuer le quiz/i, 2500], [/Lancer le blind test|C.est parti|Commencer|Lancer/i, 2500], [/Reprendre/i, 1500], [/Voir le podium|Suivant|Suivante|Compter les points|Voir le résultat|Révéler la suite|Continuer|Match suivant|Finale/i, 2500], [/Révéler|Passer|Temps écoulé|Terminer/i, 16000]];
  for (const [re, ms] of R) {
    const e = l.find((x) => re.test(x.textContent) && !/quitter|arrêter/i.test(x.textContent)); if (!e) continue;
    const k = e.textContent.trim() + (document.querySelector('.app')?.className ?? '') + document.body.innerText.replace(/\d+/g, '').length; if (!V[k]) { for (const z in V) delete V[z]; V[k] = now; } if (now - V[k] < ms) return null;
    delete V[k]; e.click(); return e.textContent.trim().slice(0, 40);
  }
  return null;
}).catch(() => null);

async function joueJiggly(n, incident) {
  let H = await cadre(hote, 'partie'); if (!H) return souci('le jeu ne s\'ouvre pas sur le grand écran');
  const debut = Date.now(); let sig = '', depuis = Date.now(), fait = false, dernier = '', vus = 0;
  for (const t of presents()) { const f = await cadre(t.p, 'tel', 20000); if (f) vus++; else souci(`${t.nom} : le jeu ne s'ouvre pas sur son téléphone`); }
  log(`  jeu ouvert sur ${vus} téléphones`);
  for (;;) {
    if ((await etat()).phase !== 'question') return;
    H = hote.frames().find((x) => x.url().includes('#/integre/partie')) ?? H;
    for (const t of presents()) { const f = t.p.frames().find((x) => x.url().includes('#/integre/tel')); if (f) void singeJeu(f); }
    const x = await H.evaluate(() => document.body.innerText.replace(/\d+/g, '#').replace(/\s+/g, ' ').slice(0, 900)).catch(() => '');
    if (x !== sig) { sig = x; depuis = Date.now(); }
    const c = await avanceJeu(H); if (c && c !== dernier) { dernier = c; log('  écran :', c); }
    if (incident && !fait && Date.now() - debut > 14000) { fait = true; await photo(hote, `${n}-jeu`); await photo(T(1).p, `${n}-jeu-tel`); await incident(); }
    if (!fait && !incident && Date.now() - debut > 14000) { fait = true; await photo(hote, `${n}-jeu`); await photo(T(1).p, `${n}-jeu-tel`); }
    // PopBuzz dure jusqu'à 100 points : avec des réponses au hasard, personne n'y arrive → on teste « Arrêter le jeu »
    if (quiz.questions[+n - DE].blindbuzz.config.jeu === 'pop' && Date.now() - debut > 75000) { log('  l\'animateur arrête le jeu en route'); await suivant(); if (!(await attendPhase(['reveal'], 8000))) souci('« Arrêter le jeu » ne marche pas'); await sleep(800); await photo(hote, `${n}-arret`); return; }
    if (Date.now() - depuis > 100000 || Date.now() - debut > 20 * 60000) { await photo(hote, `${n}-bloque`); souci(`jeu bloqué : plus rien ne bouge. Écran : ${x.slice(0, 300)}`); await suivant(); await sleep(1000); return; }
    await sleep(700);
  }
}

// ---------- incidents (numéro de diapo du quiz entier) ----------
let avant = null; // points retenus avant une déconnexion
const incidents = CALME ? {} : {
  // pendant la question, avant les réponses
  pendant: {
    8: async () => { avant = await sauve(); await T(3).ferme(); await repondVraiment(T(7), 'choice'); await T(7).ferme(); log('  Chloé et Gaëlle perdent leur téléphone'); },
    10: async () => {
      await T(5).p.setOfflineMode(true); await sleep(500); log('  Emma n\'a plus de réseau et répond quand même'); await repondVraiment(T(5), 'match'); await sleep(4000); await T(5).p.setOfflineMode(false);
    },
    11: async () => { for (const k of [1, 2, 4]) await repondVraiment(T(k), 'choice'); const s1 = await sauve(), q = s1.order[s1.idx]; await rechargeEcran(); const s2 = await sauve(); ok(s2.idx === s1.idx && Object.keys(s2.answers[q] ?? {}).length === 3, 'grand écran rechargé en pleine question : même question, 3 réponses gardées'); },
    12: async () => { await clic(hote, 'Pause'); await sleep(1200); ok(await T(1).p.evaluate(() => /Pause/.test(document.body.innerText)), 'pause visible sur les téléphones'); await clic(hote, 'Reprendre'); await clic(hote, '\\+10 s'); await sleep(500); },
    15: async () => { const z = new Tel('Zoé'); await z.entre('<b>Zoé</b> 🎉🎉🎉🎉🎉'); await wf(z.p, () => document.querySelector('.app')?.dataset.phase === 'question', 15000).then(() => log('✔ une retardataire arrive en pleine question'), () => souci('la retardataire reste bloquée')); attendus++; await photo(z.p, '15-retardataire'); await z.ferme(); log('  … et repart aussitôt'); },
    20: async () => { const r = reseau.recu; for (const t of presents()) await t.p.evaluate(() => document.dispatchEvent(new Event('visibilitychange'))); await sleep(3000); log(`  10 téléphones rallumés en même temps : ${((reseau.recu - r) / 1e6).toFixed(1)} Mo reçus`); },
    24: async () => { await sleep(6500); await T(2).p.reload({ waitUntil: 'domcontentloaded' }); await sleep(1500); await singe(T(2).p); log('  Bruno recharge sa page en plein mini-jeu'); },
    26: async () => { await sleep(7000); avant = await sauve(); await T(4).ferme(); await T(6).ferme(); log('  Dylan et Farid quittent en plein mini-jeu sans limite de temps'); },
    34: async () => { await sleep(8000); await rechargeEcran(); await sleep(1500); const e = await etat(); ok(e.phase === 'question' || e.phase === 'reveal', 'grand écran rechargé en plein mini-jeu'); },
    46: async () => { await sleep(9000); await T(9).p.reload({ waitUntil: 'domcontentloaded' }); await sleep(2500); await singe(T(9).p); log('  Inès recharge sa page pendant la course'); },
  },
  // juste avant la diapo
  debut: {
    9: async () => {
      await T(3).ouvre(false); ok(await wf(T(3).p, () => !!document.querySelector('.app')?.dataset.phase, 12000).then(() => 1, () => 0), 'Chloé rouvre la page sur le même téléphone : elle est de retour sans rien taper');
      await sleep(4000); await revientAilleurs(T(7), 'gaelle'); await sleep(1500); const s = await sauve();
      ok(pointsDe(s, 'Chloé') >= pointsDe(avant, 'Chloé') && pointsDe(s, 'Gaëlle') >= pointsDe(avant, 'Gaëlle'), `points gardés (Chloé ${pointsDe(avant, 'Chloé')} → ${pointsDe(s, 'Chloé')}, Gaëlle ${pointsDe(avant, 'Gaëlle')} → ${pointsDe(s, 'Gaëlle')})`);
    },
    13: async () => { await T(8).ferme(); await sleep(1500); await T(8).entre(); await sleep(2500); const s = await sauve(), l = Object.values(s.players).filter((p) => /Hugo/.test(p.name)); if (!ok(l.length === 1, `Hugo change de téléphone en moins de 3 s : ${l.map((p) => `${p.name} (${p.score} pts)`).join(' et ')}`)) attendus = Object.keys(s.players).length; },
    27: async () => { await T(4).ouvre(false); await revientAilleurs(T(6)); await sleep(1000); const s = await sauve(); ok(pointsDe(s, 'Farid') >= pointsDe(avant, 'Farid') && pointsDe(s, 'Dylan') >= pointsDe(avant, 'Dylan'), 'Dylan et Farid ont gardé leurs points'); },
  },
  jeu: {
    53: async () => { await T(2).ferme(); await T(9).ferme(); await sleep(3000); await T(2).ouvre(false); await sleep(5000); await revientAilleurs(T(9), 'INES'); for (const k of [2, 9]) ok(!!(await cadre(T(k).p, 'tel')), `${T(k).nom} retrouve le blind test en cours`); },
    57: async () => { await rechargeEcran(); ok(!!(await cadre(hote, 'partie')), 'grand écran rechargé en plein jeu JigglyBuzz : le jeu revient'); },
    61: async () => { await T(3).p.reload({ waitUntil: 'domcontentloaded' }); ok(!!(await cadre(T(3).p, 'tel')), 'Chloé recharge pendant le Petit Bac et revient dedans'); },
    62: async () => { await T(10).ferme(); log('  Jean-Michel abandonne en plein tournoi'); },
  },
};

let pin = '';
try {
  await hote.goto(`${BASE}#/host`, { waitUntil: 'networkidle2', timeout: 60000 });
  await hote.evaluate((q) => new Promise((ok2, ko) => { const o = indexedDB.open('ouizz'); o.onerror = () => ko(o.error); o.onsuccess = () => { const r = o.result.transaction('quizzes', 'readwrite').objectStore('quizzes').put(q, q.id); r.onsuccess = () => ok2(1); r.onerror = () => ko(r.error); }; }), quiz);
  await hote.goto('about:blank'); await hote.goto(`${BASE}#/run/${quiz.id}`, { waitUntil: 'domcontentloaded' });
  await wf(hote, () => document.body.innerText.includes('Options de la partie'), 20000);
  const pb = await hote.evaluate(() => document.querySelector('.problems')?.innerText); if (pb) souci(pb);
  await clic(hote, 'Ouvrir la salle'); await wf(hote, () => !!document.querySelector('.pin'));
  pin = (await hote.$eval('.pin', (e) => e.textContent)).replace(/\D/g, ''); ou = 'salle';
  await Promise.all(tels.map((t, i) => sleep(i * 250).then(() => t.entre())));
  await wf(hote, (n) => document.querySelectorAll('.player-chip').length === n, 30000, NOMS.length).catch(() => souci('les 10 joueurs ne sont pas tous arrivés'));
  log(`10 téléphones dans la salle (${quiz.questions.length} diapos)`); await photo(hote, '00-salle');

  let dejaVu = -1;
  for (let garde = 0; garde < 2000; garde++) {
    const s0 = await hote.evaluate((id) => { const s = JSON.parse(localStorage.getItem(`ouizz.host.${id}`) ?? 'null'); return s && s.idx; }, quiz.id);
    const { phase } = await etat(); if (phase === 'podium') break;
    if (phase === 'lobby') { await suivant(); await sleep(700); continue; }
    if (phase === 'ready') { await attendPhase(['question'], 9000); await sleep(150); continue; }
    if (phase === 'question') {
      await sleep(600); const s = await sauve(); if (!s) break;
      const q = quiz.questions[s.idx], n = DE + s.idx, nn = String(n).padStart(2, '0'); ou = `diapo ${n} (${q.type}${q.minigame ? ` ${q.minigame}` : ''}${q.blindbuzz ? ` ${q.blindbuzz.config?.jeu}` : ''})`;
      if (s.idx === dejaVu) { await sleep(300); await suivant(); await sleep(500); continue; }
      if (s.idx > dejaVu + 1 && dejaVu >= 0) souci(`une diapo a été sautée (de ${DE + dejaVu} à ${n})`);
      dejaVu = s.idx; const debutR = { ...reseau }, t1 = Date.now(); log(`— ${ou} ${(q.title ?? '').slice(0, 45)}`);
      if (incidents.debut?.[n]) await incidents.debut[n]();
      if (q.type === 'blindbuzz') await joueJiggly(nn, incidents.jeu?.[n]);
      else {
        await images(); await photo(hote, `${nn}-a`);
        if (q.type === 'slide') { await suivant(); await sleep(600); }
        else {
          for (const t of presents()) await wf(t.p, () => document.querySelector('.app')?.dataset.phase === 'question', 8000).catch(() => souci(`${t.nom} ne voit pas la question`));
          await photo(T(1).p, `${nn}-tel`);
          if (q.type === 'minigame') {
            for (const t of presents()) await singe(t.p);
            if (incidents.pendant?.[n]) await incidents.pendant[n]();
            const max = q.time > 0 && !['maxime', 'flap', 'belos', 'paul', 'rocket'].includes(q.minigame) ? (q.time + 12) * 1000 : 240000, d = Date.now(); let reste;
            for (;;) {
              if ((await etat()).phase !== 'question') break;
              reste = (await Promise.all(presents().map(async (t) => ((await aRepondu(t)) ? null : t.nom)))).filter(Boolean);
              if (!reste.length) { if (!(await attendPhase(['reveal'], 20000))) { souci('tous les joueurs présents ont fini, mais la manche ne se termine pas toute seule'); await suivant(); } break; }
              if (Date.now() - d > max) { souci(`le mini-jeu dure trop longtemps (encore en jeu : ${reste.join(', ')})`); await photo(tels.find((t) => t.nom === reste[0]).p, `${nn}-long`); await suivant(); break; }
              await sleep(500);
            }
          } else {
            if (incidents.pendant?.[n]) await incidents.pendant[n]();
            const muets = !CALME && n === 6 ? [T(9), T(10)] : [];
            await Promise.all(presents().filter((t) => !muets.includes(t)).map(async (t) => { await sleep(hasard(100, 3500)); if (!(await aRepondu(t))) await repondVraiment(t, q.type); }));
            if (!CALME && n === 6) { await T(1).p.evaluate(() => { for (let k = 0; k < 40; k++) document.querySelectorAll('.react-bar button')[k % 5]?.click(); }); log('  Alice bombarde l\'écran de réactions'); }
            if (!(await attendPhase(['reveal'], muets.length ? 25000 : 17000))) { souci('tout le monde a répondu mais le résultat n\'arrive pas'); await suivant(); }
          }
        }
      }
      if (q.type !== 'slide') {
        await attendPhase(['reveal'], 6000); await sleep(900);
        const fin = await controle();
        if (fin) {
          const rep = Object.keys(fin.answers[q.id] ?? {}).length; log(`  ${rep} réponses, ${((Date.now() - t1) / 1000).toFixed(0)} s, réseau ${((reseau.recu - debutR.recu) / 1e6).toFixed(1)} Mo reçus`);
          if (!CALME && n === 10) ok(!!fin.answers[q.id]?.[Object.values(fin.players).find((p) => p.name === 'Emma').pid], 'la réponse donnée sans réseau par Emma a été comptée');
        }
        await images(); await photo(hote, `${nn}-b`); await photo(T(1).p, `${nn}-tel-b`);
        if (!CALME && n === 14) { await hote.keyboard.press('Space'); await hote.keyboard.press('Space'); log('  double appui sur Espace'); await sleep(900); continue; }
        await suivant(); await sleep(500);
      }
      continue;
    }
    if (phase === 'reveal' || phase === 'leaderboard') { await sleep(500); if (phase === 'leaderboard' && (s0 ?? 0) % 6 === 0) await photo(hote, `${String(DE + (s0 ?? 0)).padStart(2, '0')}-classement`); await suivant(); await sleep(500); }
    else await sleep(400);
  }
  ou = 'podium'; await sleep(4500); await photo(hote, '99-podium'); await photo(T(1).p, '99-tel');
  log('Podium :', (await hote.evaluate(() => [...document.querySelectorAll('.podium .step')].map((x) => x.innerText.replace(/\s+/g, ' ')))).join(' | '));
  for (const t of presents()) { const x = await t.phase(); if (x.phase !== 'podium') souci(`${t.nom} ne voit pas le podium (${x.phase})`); }
} catch (e) { souci(`ARRÊT : ${e.message.slice(0, 400)}`); await photo(hote, 'arret'); }
await b.close().catch(() => {});
log(`Réseau : ${(reseau.recu / 1e6).toFixed(1)} Mo reçus en tout, ${reseau.refus} refus, ${reseau.coupures} coupures`);
if (debords.length) console.log(`\nGRAND ÉCRAN QUI DÉBORDE\n- ${debords.join('\n- ')}`);
console.log(soucis.length ? `\n${soucis.length} SOUCI(S)\n- ${soucis.join('\n- ')}` : '\nTOUT EST BON');
process.exit(soucis.length ? 1 : 0);
