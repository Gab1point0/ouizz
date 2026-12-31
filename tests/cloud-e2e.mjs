// Test de la sauvegarde en ligne entre deux « appareils » (deux navigateurs séparés).
// Usage : node tests/cloud-e2e.mjs [url]
import puppeteer from 'puppeteer-core';

const BASE = (process.argv[2] || 'http://localhost:5200/').replace(/#.*$/, '');
const EDGE = 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const browser = await puppeteer.launch({ executablePath: EDGE, headless: true, protocolTimeout: 30000 });
const wf = (p, fn, opts = {}, ...a) => p.waitForFunction(fn, { polling: 150, timeout: 20000, ...opts }, ...a);
const clickText = (p, t) => p.evaluate((t) => { const b = [...document.querySelectorAll('button')].find((x) => x.textContent.includes(t) && !x.disabled); b?.click(); return !!b; }, t);
const titles = (p) => p.$$eval('.quiz-card b', (bs) => bs.map((b) => b.textContent));
const errors = [];
let ok = true;
const check = (cond, label) => { console.log(cond ? '✔' : '✘', label); if (!cond) ok = false; };

try {
  const A = await (await browser.createBrowserContext()).newPage();
  const B = await (await browser.createBrowserContext()).newPage();
  for (const [p, n] of [[A, 'A'], [B, 'B']]) p.on('pageerror', (e) => errors.push(`${n}: ${e.message}`));

  // A : active la sauvegarde puis ajoute le quiz de démo
  await A.goto(`${BASE}#/host`, { waitUntil: 'networkidle0' });
  await clickText(A, '☁');
  await wf(A, () => document.body.innerText.includes('Activer (première fois)'));
  await clickText(A, 'Activer (première fois)');
  await wf(A, () => document.body.innerText.includes('Sauvegarde activée'));
  const key = await A.$eval('input[readonly]', (i) => i.value);
  check(/^ouizz-[a-z0-9-]{24}$/.test(key), `code généré (${key.slice(0, 11)}…)`);
  await clickText(A, 'Fermer');
  await clickText(A, 'quiz de démonstration');
  await wf(A, () => document.querySelectorAll('.quiz-card').length === 1);
  // modification dans l'éditeur
  await clickText(A, 'Modifier');
  await A.waitForSelector('.toolbar input');
  await A.$eval('.toolbar input', (el) => el.select());
  await A.type('.toolbar input', 'Quiz synchronisé');
  await wf(A, () => document.body.innerText.includes('Enregistré'));
  await clickText(A, 'Mes quiz');
  await wf(A, () => document.body.innerText.includes('Sauvegardé ✓'), { timeout: 30000 });
  check(true, 'A : envoi terminé');

  // B : nouveau navigateur, récupère avec le code
  await B.goto(`${BASE}#/host`, { waitUntil: 'networkidle0' });
  check((await B.$$('.quiz-card')).length === 0, 'B : aucun quiz au départ');
  await clickText(B, '☁');
  await wf(B, () => document.body.innerText.includes('déjà un code'));
  await clickText(B, 'déjà un code');
  await B.type('.modal input', key);
  await clickText(B, 'Récupérer mes quiz');
  await wf(B, () => document.body.innerText.includes('Code reconnu'));
  await clickText(B, 'Fermer');
  await wf(B, () => document.querySelectorAll('.quiz-card').length === 1);
  const tb = await titles(B);
  check(tb[0] === 'Quiz synchronisé', `B : quiz récupéré avec la modification (« ${tb[0]} »)`);
  // les images (data URL) sont-elles bien arrivées ?
  const qCount = await B.$eval('.quiz-card .small', (e) => e.textContent);
  const nA = await A.$eval('.quiz-card .small', (e) => e.textContent);
  check(qCount === nA && parseInt(qCount, 10) >= 20, `B : contenu complet (${qCount.split('·')[0].trim()})`);

  // ---- l'accident du 31/12/2026 : B garde une vieille copie, A avance, B rouvre et relance ----
  const cur = (p) => p.evaluate(() => new Promise((ok, ko) => {
    const o = indexedDB.open('ouizz');
    o.onerror = () => ko(o.error);
    o.onsuccess = () => { const r = o.result.transaction('quizzes').objectStore('quizzes').getAll(); r.onsuccess = () => { ok(r.result.map((q) => ({ id: q.id, title: q.title, n: q.questions.length, v: q.updatedAt }))); o.result.close(); }; };
  }));
  const saved = (p) => wf(p, () => document.body.innerText.includes('Sauvegardé ✓'), { timeout: 40000 });
  const open = async (p, hash) => { await p.goto('about:blank'); await p.goto(`${BASE}#${hash}`, { waitUntil: 'networkidle0' }); };
  const retitle = async (p, t) => {
    await p.waitForSelector('.toolbar input');
    await p.$eval('.toolbar input', (el) => el.select());
    await p.type('.toolbar input', t);
    await wf(p, () => document.body.innerText.includes('✓ Enregistré'));
  };
  for (const p of [A, B]) p.on('dialog', (d) => d.accept());
  const id = (await cur(A))[0].id;

  // B ouvre l'éditeur sur sa copie, puis A enlève une question et change le titre
  await open(B, `/edit/${id}`);
  await B.waitForSelector('.toolbar input');
  await open(A, `/edit/${id}`);
  await retitle(A, 'Version de A');
  await clickText(A, 'Mes quiz');
  await saved(A);
  // B n'a rien modifié : « Mes quiz » ne doit rien renvoyer, et il reçoit la version de A
  await clickText(B, '← Mes quiz');
  await wf(B, () => document.querySelector('.quiz-card b')?.textContent === 'Version de A', { timeout: 20000 }).catch(() => {});
  check((await titles(B)).join() === 'Version de A', 'B rouvre sa vieille copie sans rien changer : il reçoit celle de A');
  await sleep(4000);
  await open(A, '/host'); await saved(A);
  check((await cur(A)).length === 1 && (await cur(A))[0].title === 'Version de A', 'A garde sa version');

  // lancer une partie avec une vieille copie : la dernière version est prise d'abord
  await open(B, '/jeux');
  await open(A, `/edit/${id}`);
  await retitle(A, 'Version de A bis');
  await clickText(A, 'Mes quiz'); await saved(A);
  await open(B, `/run/${id}`);
  await wf(B, () => document.body.innerText.includes('Options de la partie'), { timeout: 20000 });
  check(await B.$eval('h1', (h) => h.textContent) === 'Version de A bis', 'B lance la partie : c’est la dernière version');
  await clickText(B, 'Ouvrir la salle');
  await sleep(5000);
  await open(A, '/host'); await saved(A);
  check((await cur(A))[0].title === 'Version de A bis' && (await cur(A)).length === 1, 'la partie lancée sur B n’écrase rien');

  // les deux modifient sans se voir (B hors ligne) : rien n'est perdu, deux quiz
  await open(B, `/edit/${id}`); await B.waitForSelector('.toolbar input');
  await B.setOfflineMode(true);
  await retitle(B, 'Version de B');
  await open(A, `/edit/${id}`); await retitle(A, 'Version de A ter'); await clickText(A, 'Mes quiz'); await saved(A);
  await B.setOfflineMode(false);
  await open(B, '/host'); await saved(B);
  let tB = (await cur(B)).map((q) => q.title).sort();
  check(tB.length === 2 && tB[0] === 'Version de A ter' && tB[1].startsWith('Version de B (version '), `conflit : les deux versions sont là (${tB.join(' | ')})`);
  await open(A, '/host'); await saved(A);
  check((await cur(A)).length === 2 && (await cur(A)).find((q) => q.id === id).title === 'Version de A ter', 'A voit les deux aussi');

  // B, éditeur ouvert et inactif, se met à jour tout seul en revenant dessus
  await open(B, `/edit/${id}`); await B.waitForSelector('.toolbar input');
  await open(A, `/edit/${id}`); await retitle(A, 'Version de A 4'); await clickText(A, 'Mes quiz'); await saved(A);
  await sleep(5500);
  await B.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
  await wf(B, () => document.querySelector('.toolbar input')?.value === 'Version de A 4', { timeout: 20000 }).catch(() => {});
  check(await B.$eval('.toolbar input', (i) => i.value) === 'Version de A 4', 'éditeur resté ouvert sur B : mis à jour');

  // historique : une question enlevée se retrouve
  await open(A, `/edit/${id}`); await A.waitForSelector('.toolbar input');
  const n0 = (await cur(A)).find((q) => q.id === id).n;
  await clickText(A, 'Supprimer');
  await wf(A, () => document.body.innerText.includes('✓ Enregistré'));
  await clickText(A, '← Mes quiz'); await saved(A);
  check((await cur(A)).find((q) => q.id === id).n === n0 - 1, 'A enlève une question');
  const menuOf = (p, t) => p.evaluate((t) => { const c = [...document.querySelectorAll('.quiz-card')].find((x) => x.querySelector('b').textContent === t); c.querySelector('.icon-btn').click(); }, t);
  await menuOf(A, 'Version de A 4'); await sleep(300);
  await clickText(A, 'Anciennes versions');
  await A.waitForSelector('.version-row', { timeout: 20000 });
  await A.screenshot({ path: '.tmp/shots/versions.png' });
  await clickText(A, 'Remettre cette version');
  await wf(A, () => document.body.innerText.includes('Version remise en place'), { timeout: 20000 });
  check((await cur(A)).find((q) => q.id === id).n === n0, 'la question enlevée est revenue');
  await clickText(A, 'Fermer'); await sleep(3000); await saved(A);
  await open(B, '/host'); await saved(B);
  check((await cur(B)).find((q) => q.id === id).n === n0, 'B reçoit la version restaurée');
  // on retire la copie pour la suite du test
  await menuOf(B, (await cur(B)).find((q) => q.id !== id).title); await sleep(300);
  await clickText(B, 'Supprimer');
  await wf(B, () => document.querySelectorAll('.quiz-card').length === 1);
  await sleep(3000); await saved(B);

  // B supprime -> A le voit disparaître à la prochaine ouverture
  await clickText(B, '⋯'); await sleep(300);
  await clickText(B, 'Supprimer');
  await wf(B, () => document.querySelectorAll('.quiz-card').length === 0);
  await wf(B, () => document.body.innerText.includes('Sauvegardé ✓'), { timeout: 30000 });
  await A.reload({ waitUntil: 'networkidle0' });
  await wf(A, () => document.querySelectorAll('.quiz-card').length === 0, { timeout: 20000 }).catch(() => {});
  check((await A.$$('.quiz-card')).length === 0, 'A : suppression faite sur B répercutée');
  // un quiz supprimé se retrouve dans l'historique
  await clickText(A, '☁'); await sleep(300);
  await clickText(A, 'Anciennes versions');
  await wf(A, () => document.body.innerText.includes('quiz supprimé'), { timeout: 20000 });
  await A.evaluate(() => [...document.querySelectorAll('.version-row')].find((r) => r.textContent.includes('quiz supprimé')).querySelector('button').click());
  await wf(A, () => document.body.innerText.includes('Version remise en place'), { timeout: 20000 });
  await clickText(A, 'Fermer'); await sleep(3000); await saved(A);
  await open(B, '/host'); await saved(B);
  check((await cur(B)).length === 1, 'quiz supprimé puis remis : B le revoit');
  console.log('empreinte à nettoyer :', (await import('node:crypto')).createHash('sha256').update(key).digest('hex').slice(0, 12));
} catch (e) {
  console.error('ÉCHEC :', e.message);
  ok = false;
} finally {
  if (errors.length) { console.log('Erreurs JS :', errors); ok = false; }
  await browser.close();
  process.exitCode = ok ? 0 : 1;
}
