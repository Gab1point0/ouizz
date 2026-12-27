// Aperçu de l'éditeur avec un jeu BlindBuzz : les joueurs de test arrivent et la partie démarre sans aucun clic.
// Usage (PowerShell, serveurs « ouizz » 5200 et « buzzik » 5230 lancés) : node tests/apercu-blindbuzz-e2e.mjs --only=pop,mime  (rien = tous les jeux)
import puppeteer from 'puppeteer-core';

const EDGE = 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', BASE = 'http://localhost:5200/';
const TABS = { blind: 'BlindBuzz', time: 'TimeBuzz', quizz: 'QuizzBuzz', avant: 'Avant ou', bluff: 'BluffBuzz', draw: 'DrawBuzz', mime: 'MimeBuzz', geo: 'GéoBuzz', pop: 'PopBuzz', bac: 'BacBuzz', apero: 'ApéroBuzz' };
const only = process.argv.find((a) => a.startsWith('--only='))?.slice(7).split(',') ?? Object.keys(TABS);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const b = await puppeteer.launch({ executablePath: EDGE, headless: true, args: ['--mute-audio', '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--disable-backgrounding-occluded-windows'] });
let ko = 0;
const clic = async (f, re, sel = 'button', t = 20000) => {
  await f.waitForFunction((r, s) => [...document.querySelectorAll(s)].some((x) => !x.disabled && new RegExp(r, 'i').test(x.textContent)), { timeout: t, polling: 80 }, re, sel).catch(() => { throw new Error(`bouton ${re}`); });
  await f.evaluate((r, s) => [...document.querySelectorAll(s)].find((x) => !x.disabled && new RegExp(r, 'i').test(x.textContent)).click(), re, sel);
};

for (const jeu of only) {
  const ctx = await b.createBrowserContext(), p = await ctx.newPage(), err = [];
  try {
    await p.setViewport({ width: 1600, height: 900 });
    p.on('pageerror', (e) => err.push(e.message));
    const cadre = async (s, n = 1) => {
      for (let i = 0; i < 300; i++) { const l = p.frames().filter((x) => x.url().includes(s)); if (l.length >= n) return l; await sleep(80); }
      throw new Error(`cadre ${s} (${n} attendus)`);
    };
    await p.goto(`${BASE}#/host`, { waitUntil: 'domcontentloaded', timeout: 60000 });
    await p.evaluate(async () => {
      const { saveQuiz } = await import('/src/storage.ts');
      const n = Date.now();
      await saveQuiz({ id: 'ap', title: 'Aperçu', theme: 'craie', createdAt: n, updatedAt: n, questions: [{ id: 'q1', type: 'blindbuzz', title: '', time: 0, points: 1, blindbuzz: { score: 'premier' } }] });
    });
    await p.goto(`${BASE}#/edit/ap`);
    await clic(p, 'Choisir le jeu');
    const [c] = await cadre('#/integre/choix');
    await clic(c, TABS[jeu], '.app-tab');
    if (jeu === 'apero') { await clic(c, '18|oui|entrer|alcool'); await clic(c, 'tribunal', '.ap-jeu-c'); }
    await sleep(300);
    await clic(c, 'Mettre dans la diapo');
    await p.waitForSelector('.bb-card');
    await sleep(900);
    // PopBuzz : le jeu est la 2e question. Un seul téléphone d'abord, les autres arrivent quand on avance avec « Suivant »
    if (jeu === 'pop') {
      await p.evaluate(async () => {
        const { getQuiz, saveQuiz } = await import('/src/storage.ts');
        const z = await getQuiz('ap');
        z.questions.unshift({ id: 'vf', type: 'truefalse', title: 'La Terre est ronde', time: 20, points: 1, correctBool: true });
        await saveQuiz(z);
      });
      await p.goto('about:blank');
      await p.goto(`${BASE}#/edit/ap`);
    }
    await clic(p, 'Aperçu');
    if (jeu === 'pop') {
      const [G] = await cadre('preview=');
      await sleep(1500);
      if ((await p.$$('.phone-shell iframe')).length !== 1) throw new Error('question ordinaire : un seul téléphone attendu');
      for (let i = 0; i < 8 && !p.frames().some((f) => f.url().includes('#/integre/partie')); i++) {
        await clic(G, '.', '.stage-bottom .btn-big', 2000).catch(() => {});
        await sleep(700);
      }
    }
    const t0 = Date.now(), [H] = await cadre('#/integre/partie');
    await H.waitForSelector('[data-integre="attente"]', { timeout: 30000 });
    const joueurs = await p.$$eval('.phone-shell iframe', (l) => l.length);
    if (joueurs < 2) throw new Error('moins de 2 joueurs de test');
    await cadre('#/integre/tel', joueurs);
    await H.waitForFunction(() => document.querySelector('.app') && !document.querySelector('[data-integre="attente"]'), { timeout: 25000, polling: 80 })
      .catch(async () => { throw new Error(`le jeu ne démarre pas : ${(await H.evaluate(() => document.body.innerText)).slice(0, 200)}`); });
    const s = ((Date.now() - t0) / 1000).toFixed(1);
    await sleep(4000);
    await p.evaluate(() => document.querySelectorAll('.preview-players button')[1].click());
    await sleep(500);
    await p.screenshot({ path: `.tmp/shots/apercu-${jeu}.png` });
    if (err.length) throw new Error(err.join(' | '));
    console.log(`OK ${jeu} : ${joueurs} joueurs de test, partie lancée seule en ${s} s`);
  } catch (e) {
    ko++;
    console.log(`ÉCHEC ${jeu} : ${e.message}`);
    await p.screenshot({ path: `.tmp/shots/apercu-${jeu}.png` }).catch(() => {});
  }
  await ctx.close();
}
await b.close();
process.exit(ko ? 1 : 0);
