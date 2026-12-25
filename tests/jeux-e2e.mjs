// « Tester les mini-jeux » : accueil → liste → chaque jeu se lance au doigt sur un écran de téléphone, puis un score complet et « Rejouer ».
// node tests/jeux-e2e.mjs [adresse]
import puppeteer from 'puppeteer-core';
import fs from 'node:fs';
const URL0 = process.argv[2] ?? 'http://localhost:5200/';
fs.mkdirSync('.tmp/shots/jeux', { recursive: true });
const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: true });
let ko = 0;
const bad = (...m) => { ko++; console.log('✗', ...m); };
const phone = async () => { const ctx = await b.createBrowserContext(), p = await ctx.newPage(); await p.setViewport({ width: 375, height: 720, deviceScaleFactor: 2, isMobile: true, hasTouch: true }); p.on('pageerror', (e) => bad('erreur', e.message)); return p; };
const tap = async (p, text) => { const h = await p.waitForFunction((t) => [...document.querySelectorAll('button')].find((x) => x.textContent.includes(t) && x.offsetParent), { timeout: 10000 }, text); await h.asElement().tap(); };
const sees = (p, t, ms = 10000) => p.waitForFunction((x) => document.body.innerText.includes(x), { timeout: ms }, t);
try {
  // grand écran : QR code visible, bonne adresse affichée dans la liste
  const pc = await b.newPage(); await pc.setViewport({ width: 1280, height: 800 }); await pc.goto(URL0, { waitUntil: 'networkidle0' });
  await pc.screenshot({ path: '.tmp/shots/jeux/accueil.png' });
  await (await pc.waitForFunction(() => [...document.querySelectorAll('button')].find((x) => x.textContent.includes('Tester les mini-jeux')))).asElement().click();
  await pc.waitForSelector('.test-qr svg'); await pc.screenshot({ path: '.tmp/shots/jeux/pc.png' });
  if (!(await pc.$eval('.test-qr', (e) => e.offsetParent !== null))) bad('QR code invisible sur grand écran');
  const ids = await pc.evaluate(() => document.querySelectorAll('.test-item').length); console.log(ids, 'jeux dans la liste');
  // téléphone : tous les jeux, 4 à la fois
  const first = await phone(); await first.goto(`${URL0}#/jeux`, { waitUntil: 'networkidle0' }); await first.screenshot({ path: '.tmp/shots/jeux/tel-liste.png' });
  if (await first.$eval('.test-qr', (e) => e.offsetParent !== null)) bad('QR code affiché sur téléphone');
  const todo = [...Array(ids).keys()];
  await Promise.all([0, 1, 2, 3].map(async () => {
    const p = await phone();
    for (let i = todo.shift(); i !== undefined; i = todo.shift()) {
      try {
        await p.goto(`${URL0}#/jeux`, { waitUntil: 'domcontentloaded' }); await p.waitForSelector('.test-item');
        await p.evaluate((k) => document.querySelectorAll('.test-item')[k].click(), i);
        const id = await p.evaluate(() => location.hash.split('/').pop());
        await new Promise((r) => setTimeout(r, 500)); await tap(p, 'Jouer'); await new Promise((r) => setTimeout(r, 6200));
        const st = await p.evaluate(() => { const m = document.querySelector('.phone-main'), d = document.documentElement; return { vide: !m?.children.length || m.getBoundingClientRect().height < 200, large: d.scrollWidth > innerWidth + 1, bas: d.scrollHeight - innerHeight, fini: document.body.innerText.includes('Rejouer'), pasLance: [...document.querySelectorAll('button')].some((x) => x.textContent === 'Jouer') }; });
        await p.screenshot({ path: `.tmp/shots/jeux/${id}.png` });
        if (st.vide || st.large || st.fini || st.pasLance) bad(id, JSON.stringify(st)); else console.log('✓', id, st.bas > 0 ? `(dépasse de ${st.bas} px en bas)` : '');
      } catch (e) { bad('jeu', i, e.message); }
    }
  }));
  // une partie entière : score, record, rejouer
  await first.goto(`${URL0}#/jeux/67`); await tap(first, 'Jouer'); await new Promise((r) => setTimeout(r, 5300));
  for (let i = 0; i < 12; i++) { await first.evaluate((k) => document.querySelectorAll('.mg-hand')[k % 2]?.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, pointerId: 1 })), i); await new Promise((r) => setTimeout(r, 120)); }
  await sees(first, 'Rejouer', 25000); await first.screenshot({ path: '.tmp/shots/jeux/score.png' });
  console.log('fin de partie :', await first.evaluate(() => document.querySelector('.phone-main').innerText.replace(/\n+/g, ' | ')));
  await tap(first, 'Rejouer'); await first.waitForSelector('.mg-67'); await tap(first, '← Jeux'); await sees(first, 'record :');
} catch (e) { bad(e.message); }
await b.close();
console.log(ko ? `ÉCHEC (${ko})` : 'RÉUSSI'); process.exit(ko ? 1 : 0);
