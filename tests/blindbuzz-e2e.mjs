// Une diapo « Jeu JigglyBuzz » (type blindbuzz) de bout en bout : choix du jeu dans l'éditeur, quiz avec 4 téléphones, partie jouée, points gagnés dans Ouizz.
// Usage (depuis PowerShell, serveurs « ouizz » 5200 et « buzzik » 5230 lancés) :
//   node tests/blindbuzz-e2e.mjs --only=blind|ecrit|equipes|time|quizz|avant|bluff|draw|mime|geo|pop|bac|apero [--online] [--score=podium|prorata]
//   --only=blind --ancien=tel|modifie : diapo enregistrée le 24/12/2026, avant les changements de nom du site, jouée telle quelle ou modifiée d'abord
//   (les lancer en parallèle ; --online = vrai réseau Supabase). Captures : .tmp/shots/bb-<jeu>-*.png
import fs from 'node:fs';
import puppeteer from 'puppeteer-core';

const arg = (n, d) => process.argv.find((a) => a.startsWith(`--${n}=`))?.slice(n.length + 3) ?? d;
const JEU = arg('only', 'blind'), SCORE = arg('score', 'premier'), ONLINE = process.argv.includes('--online'), ANCIEN = arg('ancien', '');
const VIEILLE = { config: { jeu: 'blind', nom: 'Un peu de tout', nombre: 10, filtres: { categories: [], difficulties: [1, 2], keywords: [] }, reglages: { mode: 'buzzer', target: 'titre', gages: false } }, resume: { jeu: 'BlindBuzz', emoji: '🎵', titre: 'Un peu de tout', details: ['10 musiques'], min: 1, auto: true } };
const TAB = { ecrit: 'blind', equipes: 'blind' }[JEU] ?? JEU;
const BASE = 'http://localhost:5200/', NOMS = ['Alice', 'Bruno', 'Chloé', 'David'];
const EDGE = 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
fs.mkdirSync('.tmp/shots', { recursive: true });
const errors = []; let etape = 'ouverture';
const verif = (ok, quoi) => { if (!ok) errors.push(`${etape} : ${quoi}`); };
const b = await puppeteer.launch({ executablePath: EDGE, headless: true, args: ['--mute-audio', '--autoplay-policy=no-user-gesture-required', '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--disable-backgrounding-occluded-windows'] });
const surveille = (p, nom) => {
  p.on('pageerror', (e) => errors.push(`${etape} ${nom} : ${e.message}`));
  p.on('console', (m) => { if (m.type() === 'error' && !/favicon|Failed to load/.test(m.text())) errors.push(`${etape} ${nom} : ${m.text().slice(0, 300)}`); });
  p.on('dialog', (d) => { dialogues.push(d.message()); void d.accept(); });
};
const dialogues = [];
const texte = (p) => p.evaluate(() => document.body.innerText).catch(() => '?');
const souci = async (p, quoi) => { throw new Error(`${etape} : ${quoi}. Écran : ${(await texte(p)).replace(/\s+/g, ' ').slice(0, 400)}`); };
const attends = (p, re, t = 15000) => p.waitForFunction((r) => new RegExp(r, 'i').test(document.body.innerText), { timeout: t, polling: 80 }, re).catch(() => souci(p, `« ${re} » jamais vu`));
const voit = (p, sel, t = 15000) => p.waitForFunction((s) => !!document.querySelector(s), { timeout: t, polling: 80 }, sel).catch(() => souci(p, `${sel} jamais vu`));
const clic = async (p, re, sel = 'button') => {
  await p.waitForFunction((r, s) => [...document.querySelectorAll(s)].some((x) => !x.disabled && new RegExp(r, 'i').test(x.textContent)), { timeout: 15000, polling: 80 }, re, sel).catch(() => souci(p, `bouton « ${re} » introuvable`));
  await p.evaluate((r, s) => [...document.querySelectorAll(s)].find((x) => !x.disabled && new RegExp(r, 'i').test(x.textContent)).click(), re, sel);
};
const shot = async (p, nom) => { await p.bringToFront(); await sleep(600); await p.screenshot({ path: `.tmp/shots/bb-${JEU}-${nom}.png` }); };
/** le cadre BlindBuzz d'une page */
const cadre = async (p, role, t = 20000) => {
  const f0 = Date.now();
  while (Date.now() - f0 < t) { const f = p.frames().find((x) => x.url().includes(`#/integre/${role}`)); if (f) { await voit(f, '.app'); return f; } await sleep(80); }
  return souci(p, `cadre ${role} jamais ouvert`);
};
const phaseOuizz = (p, ph, t = 20000) => p.waitForFunction((x) => document.querySelector('.app')?.dataset.phase === x, { timeout: t, polling: 80 }, ph).catch(() => souci(p, `phase ${ph} jamais atteinte`));
const buzze = (f) => f.evaluate(() => document.querySelector('.buzzer').dispatchEvent(new PointerEvent('pointerdown', { bubbles: true })));

try {
  const hote = (await b.pages())[0]; surveille(hote, 'écran'); await hote.setViewport({ width: 1366, height: 768 });

  // ---------- éditeur : on choisit le jeu ----------
  etape = 'éditeur';
  await hote.goto(`${BASE}#/host`, { waitUntil: 'domcontentloaded', timeout: 60000 });
  await hote.evaluate(async (score, vieille) => {
    const { saveQuiz } = await import('/src/storage.ts');
    const { newQuestion } = await import('/src/qtypes.ts');
    const now = Date.now();
    const bb = { ...newQuestion('blindbuzz'), id: 'bb1' }; Object.assign(bb.blindbuzz, { score }, vieille); if (vieille.resume) bb.title = vieille.resume.titre;
    await saveQuiz({ id: 'bbtest', title: 'Test BlindBuzz', theme: 'craie', createdAt: now, updatedAt: now, questions: [bb, { id: 'vf', type: 'truefalse', title: 'La Terre est ronde', time: 20, points: 1, correctBool: true }] });
  }, SCORE, ANCIEN ? VIEILLE : {});
  await hote.goto(`${BASE}#/edit/bbtest`);
  if (ANCIEN) await voit(hote, '.bb-card'); else await attends(hote, 'Choisis le jeu ');
  if (ANCIEN !== 'tel') {
  await clic(hote, ANCIEN ? 'Changer' : 'Choisir le jeu');
  const choix = await cadre(hote, 'choix');
  if (!ANCIEN) await clic(choix, { blind: 'BlindBuzz', time: 'TimeBuzz', quizz: 'QuizzBuzz', avant: 'Avant ou', bluff: 'BluffBuzz', draw: 'DrawBuzz', mime: 'MimeBuzz', geo: 'GéoBuzz', pop: 'PopBuzz', bac: 'BacBuzz', apero: 'ApéroBuzz' }[TAB], '.app-tab');
  await voit(choix, `[data-jeu="${TAB}"]`);
  if (JEU === 'ecrit') await clic(choix, 'Écrit', '.seg-btn');
  if (JEU === 'equipes') await clic(choix, '^2$|2 équipes', '[data-jeu] details .seg-btn, [data-jeu] details .chip-btn');
  if (JEU === 'apero') { await clic(choix, '18|oui|entrer|alcool'); await voit(choix, '.ap-jeu-c'); await clic(choix, 'Tribunal|tribunal', '.ap-jeu-c'); }
  await sleep(300); await shot(hote, '0-choix');
  verif((await choix.evaluate(() => document.documentElement.scrollWidth - innerWidth)) <= 1, 'le choix du jeu déborde en largeur');
  await clic(choix, 'Mettre dans la diapo');
  await sleep(300);
  }
  await voit(hote, '.bb-card'); await sleep(900); await shot(hote, '0-editeur');
  const carte = await hote.$eval('.bb-card', (e) => e.innerText.replace(/\s+/g, ' ')); console.log(`  diapo : ${carte}`);
  verif(!/Choisis le jeu/.test(await texte(hote)), 'l\'éditeur signale encore un problème');
  // partie courte
  await hote.evaluate(async () => {
    const { getQuiz, saveQuiz } = await import('/src/storage.ts');
    const z = await getQuiz('bbtest'), c = z.questions[0].blindbuzz.config;
    if ('nombre' in c) c.nombre = 2;
    if (c.reglages) Object.assign(c.reglages, { listenTime: c.jeu === 'blind' && c.reglages.mode === 'buzzer' ? 8 : 12, revealTime: 2, answerTime: 5, specials: false });
    if (c.o) Object.assign(c.o, { manches: 2, tours: 1, nombre: 2, but: 10, mode: c.jeu === 'geo' ? 'carte' : c.o.mode });
    await saveQuiz(z);
  });

  // ---------- quiz : 4 téléphones ----------
  etape = 'salle';
  await hote.goto('about:blank'); await hote.goto(`${BASE}#/run/bbtest`, { waitUntil: 'domcontentloaded' }); await attends(hote, 'Options de la partie');
  verif(!/À corriger/.test(await texte(hote)), 'la salle signale une question à corriger');
  if (!ONLINE) await hote.evaluate(() => [...document.querySelectorAll('label')].find((l) => l.textContent.includes('Mode test')).querySelector('input').click());
  await clic(hote, 'Ouvrir la salle'); await voit(hote, '.pin');
  const pin = (await hote.$eval('.pin', (e) => e.textContent)).replace(/\D/g, '');
  const pages = {}, T = {};
  const entrer = async (nom) => {
    const p = await (ONLINE ? await b.createBrowserContext() : b).newPage(); surveille(p, nom); await p.setViewport({ width: 390, height: 800, hasTouch: true, isMobile: true });
    await p.goto(`${BASE}#/j/${pin}${ONLINE ? '' : '?l=1'}`, { waitUntil: 'domcontentloaded' }); await voit(p, 'input[maxlength="20"]');
    await p.$eval('input[maxlength="20"]', (e) => e.select()); await p.type('input[maxlength="20"]', nom); await clic(p, 'C’est parti'); pages[nom] = p;
  };
  for (const n of NOMS) await entrer(n);
  await hote.waitForFunction(() => document.querySelectorAll('.player-chip').length === 4, { timeout: 15000, polling: 80 });
  await clic(hote, 'Commencer'); await phaseOuizz(hote, 'ready'); await shot(hote, '1-pret'); await clic(hote, 'Afficher les réponses');

  // ---------- le jeu s'ouvre partout ----------
  etape = 'ouverture du jeu';
  let H = await cadre(hote, 'partie');
  await voit(H, '[data-integre="attente"]', 30000);
  await H.waitForFunction(() => document.querySelectorAll('.in-joueurs .ok').length === 4, { timeout: 30000, polling: 80 }).catch(() => souci(H, 'les 4 téléphones ne sont pas arrivés'));
  await clic(H, 'Attendre'); // sinon la partie part seule après 3 s, pendant les captures
  for (const n of NOMS) T[n] = await cadre(pages[n], 'tel');
  await shot(hote, '2-attente'); await shot(pages.Alice, '2-tel');
  verif((await hote.evaluate(() => document.documentElement.scrollHeight - innerHeight)) <= 1, 'le grand écran déborde en hauteur');
  verif((await H.evaluate(() => document.documentElement.scrollWidth - innerWidth)) <= 1, 'l\'attente déborde en largeur');
  // ni la barre d'espace ni la flèche ne coupent la partie
  await hote.evaluate(() => window.dispatchEvent(new KeyboardEvent('keydown', { key: ' ', bubbles: true }))).catch(() => {});
  verif((await hote.evaluate(() => document.querySelector('.app').dataset.phase)) === 'question', 'la barre d\'espace a coupé le jeu');
  await clic(H, 'C.est parti|Commencer');
  const { Alice: A, Bruno: B } = T, tous = Object.values(T), tousP = (f) => Promise.all(tous.map(f));
  const banque = await H.evaluate(async () => { const x = await (await fetch('bank/bank.json')).json(); return { tracks: x.tracks.map((t) => ({ id: t.id, title: t.title, year: t.year })), jeux: x.jeux }; });
  const piste = async (i) => { const id = await H.evaluate((k) => JSON.parse(localStorage.getItem('buzzik.integre.game')).s.trackIds[k], i); return banque.tracks.find((t) => t.id === id); };
  const stage = (ph, t = 20000) => H.waitForFunction((x) => document.querySelector('.app')?.dataset.phase === x, { timeout: t, polling: 60 }, ph).catch(() => souci(H, `phase ${ph} du jeu jamais atteinte`));
  let gagnants = ['Alice'];
  etape = 'partie';

  if (JEU === 'blind' || JEU === 'equipes' || JEU === 'quizz') {
    if (JEU === 'equipes') { await attends(H, 'Lancer le blind test'); await shot(hote, '3-equipes'); await shot(pages.Alice, '3-tel-equipes'); await clic(H, 'Lancer le blind test'); }
    for (let i = 0; i < 2; i++) {
      await voit(A, '.phase-listen .buzzer:not(:disabled)', 25000);
      if (!i) { await shot(hote, '3-jeu'); await shot(pages.Alice, '3-tel'); }
      if (i && JEU === 'blind') {
        etape = 'écran rechargé en pleine partie';
        await hote.reload({ waitUntil: 'domcontentloaded' }); await clic(hote, 'Reprendre cette partie'); await phaseOuizz(hote, 'question');
        H = await cadre(hote, 'partie'); await attends(H, 'Reprendre|pause', 30000); await shot(hote, '4-reprise'); await clic(H, 'Reprendre'); await voit(A, '.phase-listen .buzzer:not(:disabled)', 25000);
      }
      if (i && JEU === 'quizz') {
        etape = 'téléphone rechargé, et une arrivée en cours de partie';
        await pages.Chloé.reload({ waitUntil: 'domcontentloaded' }); T.Chloé = await cadre(pages.Chloé, 'tel'); await voit(T.Chloé, '.phase-listen .buzzer, .phase-reveal, .phase-listen', 20000);
        await entrer('Emma'); const E = await cadre(pages.Emma, 'tel'); await voit(E, '.app[class*="phase-"]', 20000); await attends(H, 'Emma', 20000); await shot(hote, '4-arrivee');
        await voit(A, '.phase-listen .buzzer:not(:disabled)', 25000);
      }
      await buzze(A); await clic(A, 'voir la réponse'); await clic(A, 'Oui'); await sleep(400);
    }
    for (let k = 0; k < 60 && (await H.evaluate(() => document.querySelector('.app')?.dataset.phase)) !== 'end'; k++) { await clic(H, 'Révéler|Suivant|Continuer').catch(() => {}); await sleep(300); }
    if (JEU === 'equipes') gagnants = null; // l'équipe d'Alice
  } else if (JEU === 'ecrit' || JEU === 'time') {
    for (let i = 0; i < 2; i++) {
      await stage('listen', 25000); await tousP((f) => voit(f, '.type-input:not(:disabled)'));
      const t = await piste(i);
      await A.type('.type-input', JEU === 'time' ? String(t.year) : t.title); await A.evaluate(() => document.querySelector('.type-input').form.requestSubmit());
      if (!i) { await sleep(500); await shot(hote, '3-jeu'); await shot(pages.Alice, '3-tel'); }
      if (JEU === 'time') for (const f of tous.slice(1)) { await f.type('.type-input', String(t.year - 25)); await f.evaluate(() => document.querySelector('.type-input').form.requestSubmit()); }
      await stage('reveal', 25000);
    }
  } else if (JEU === 'apero') {
    await voit(H, '.ap-scene'); await shot(hote, '3-jeu');
  }
  if (JEU === 'avant') {
    for (let m = 1; m <= 12; m++) {
      etape = `manche ${m}`; await attends(H, `Manche ${m}\\b`); await voit(H, '.jx-oeuvre');
      const [x, y] = await H.$$eval('.jx-oeuvre h2', (l) => l.map((e) => e.textContent));
      await A.waitForFunction((a) => document.querySelector('.salle-tel')?.dataset.q === 'choix' && document.body.innerText.includes(a), { timeout: 8000, polling: 80 }, x).catch(() => souci(A, 'pas de choix'));
      if (m === 1) { await shot(hote, '3-jeu'); await shot(pages.Alice, '3-tel'); }
      const an = (z) => Math.min(...banque.tracks.filter((t) => t.title === z && t.year !== undefined).map((t) => t.year)), bon = an(x) < an(y) ? 0 : 1;
      for (const [i, f] of tous.entries()) if ((await f.$$('.tel-choix button')).length === 2) await f.evaluate((k) => document.querySelectorAll('.tel-choix button')[k].click(), i ? 1 - bon : bon);
      await voit(H, '.jx-annee');
      if (/Voir le résultat/.test(await texte(H))) { await clic(H, 'Voir le résultat'); break; }
      await clic(H, 'Suivante');
    }
  }
  if (JEU === 'bluff') {
    gagnants = ['Bruno'];
    for (let m = 1; m <= 2; m++) {
      etape = `question ${m}`; await attends(H, `Manche ${m} / 2`); await tousP((f) => voit(f, '.tel-saisie input'));
      const n = (s) => s.toLowerCase().normalize('NFD').replace(/[^a-z0-9]/g, ''), q = await H.$eval('.jx-bluff-q', (e) => e.innerText);
      const L = banque.jeux.bluff.find((x) => n(q) === n(x[1])); verif(!!L, `question inconnue ${q}`);
      const ecrit = ['un trombone doré', 'un accordéon à piston', 'une girafe en plastique', 'le maire de Bourges'];
      for (const [i, f] of tous.entries()) { await f.type('.tel-saisie input', ecrit[i]); await clic(f, 'Envoyer'); }
      await attends(H, 'Quelle est la vraie réponse');
      if (m === 1) { await shot(hote, '3-jeu'); await shot(pages.Alice, '3-tel'); }
      for (const [i, f] of tous.entries()) { await voit(f, '.tel-choix button'); const c = await f.$$eval('.tel-choix button', (l) => l.map((e) => e.textContent.trim())); await f.evaluate((k) => document.querySelectorAll('.tel-choix button')[k].click(), Math.max(0, c.indexOf(i === 1 ? L[2] : ecrit[1]))); }
      await attends(H, 'Révéler la suite|Question suivante|Voir le podium');
      for (let k = 0; k < 8 && !/Question suivante|Voir le podium/.test(await texte(H)); k++) { await clic(H, 'Révéler la suite').catch(() => {}); await sleep(250); }
      await clic(H, 'Question suivante|Voir le podium');
    }
  }
  if (JEU === 'draw') {
    gagnants = null;
    for (let m = 1; m <= 4; m++) {
      etape = `dessin ${m}`; await attends(H, `Manche ${m} / 4`); await attends(H, 'choisit son mot');
      const nom = await H.$eval('.jx-question b', (e) => e.textContent), D = T[nom], autre = nom === 'Alice' ? B : A;
      await voit(D, '.tel-choix button'); await D.evaluate(() => document.querySelector('.tel-choix button').click()); await voit(D, '.jx-atelier canvas');
      await pages[nom].bringToFront();
      const cv = await D.$('.jx-atelier canvas'), r = await cv.boundingBox(), M = pages[nom].mouse;
      await M.move(r.x + r.width * 0.2, r.y + r.height * 0.2); await M.down(); await M.move(r.x + r.width * 0.8, r.y + r.height * 0.7, { steps: 8 }); await M.up(); await sleep(700);
      if (m === 1) { await shot(hote, '3-jeu'); await shot(pages[nom], '3-tel'); }
      const encre = await H.$eval('.jx-dessin > canvas', (c) => { const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let k = 0; for (let i = 0; i < d.length; i += 4) if (d[i + 1] < 128) k++; return k; });
      verif(encre > 300, `le dessin n'arrive pas au grand écran (${encre})`);
      await autre.waitForFunction(() => { const x = document.querySelector('.tel-buzz'); return x && !x.disabled; }, { timeout: 8000, polling: 80 });
      await autre.evaluate(() => document.querySelector('.tel-buzz').dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }))); await voit(D, '.jx-verdict'); await clic(D, 'Bon');
      await clic(H, 'Dessin suivant|Voir le podium');
    }
  }
  if (JEU === 'mime') {
    gagnants = null; await attends(H, 'Les équipes'); await shot(hote, '3-jeu'); await clic(H, "C'est parti");
    for (let tour = 1, fini = false; tour <= 40 && !fini; tour++) {
      etape = `tour ${tour}`; await attends(H, 'fait deviner'); const nom = await H.$eval('.jx-question b', (e) => e.textContent), D = T[nom];
      await clic(D, "C'est parti, chrono"); await voit(H, '.ring');
      for (let k = 0; k < 25; k++) {
        await D.waitForFunction(() => /Trouvé !/.test(document.body.innerText) || document.querySelector('.salle-tel').dataset.q === 'info', { timeout: 45000, polling: 40 });
        if ((await D.evaluate(() => document.querySelector('.salle-tel').dataset.q)) === 'info') break;
        const c = await D.$eval('.tel-prive b', (e) => e.textContent); await clic(D, 'Trouvé');
        await D.waitForFunction((x) => document.querySelector('.salle-tel').dataset.q === 'info' || (document.querySelector('.tel-choix') && document.querySelector('.tel-prive b')?.textContent !== x), { timeout: 8000, polling: 40 }, c);
      }
      await attends(H, "carte.* pour l'équipe", 45000); fini = /Voir le podium/.test(await texte(H)); await clic(H, 'Équipe suivante|Manche suivante|Voir le podium');
    }
  }
  if (JEU === 'geo') {
    gagnants = null;
    for (let m = 1; m <= 2; m++) {
      etape = `question ${m}`; await attends(H, `Manche ${m} / 2`); await tousP((f) => voit(f, '.jx-carte-cadre canvas')); await sleep(700);
      for (const [i, n] of NOMS.entries()) { await pages[n].bringToFront(); const r = await (await T[n].$('.jx-carte-cadre canvas')).boundingBox(); await pages[n].mouse.click(r.x + r.width * (0.35 + 0.1 * i), r.y + r.height * 0.45); if (!i && m === 1) await shot(pages[n], '3-tel'); await clic(T[n], 'Valider'); }
      await attends(H, 'Suivante|Voir le podium'); if (m === 1) { await sleep(1200); await shot(hote, '3-jeu'); }
      if (m === 1) {
        etape = 'écran rechargé en pleine partie';
        await hote.reload({ waitUntil: 'domcontentloaded' }); await clic(hote, 'Reprendre cette partie'); await phaseOuizz(hote, 'question');
        H = await cadre(hote, 'partie'); await attends(H, 'Suivante|Manche 1', 30000);
      }
      await clic(H, 'Suivante|Voir le podium');
    }
  }
  if (JEU === 'pop') {
    const PAYS = await H.evaluate(async () => (await import('/src/jeux/pays.ts')).PAYS);
    for (let m = 1; m <= 6 && !/Fin de la partie/i.test(await texte(H)); m++) {
      etape = `question ${m}`; await attends(H, `Question ${m}\\b`); await voit(H, '.jx-pop-chrono .ring');
      const { src, x } = await H.evaluate(() => ({ src: document.querySelector('.jx-pop-scene img')?.src ?? '', x: document.querySelector('.jx-pop-scene p')?.textContent }));
      const h = /pop-([a-z0-9]+)\.jpg/.exec(src)?.[1], dr = /drapeaux\/(\w\w)\.svg/.exec(src)?.[1];
      const rep = dr ? PAYS.find((q) => q[0] === dr)[1] : banque.jeux.pop.find((q) => (h ? q.i?.includes(h) : q.x === x)).r;
      await tousP((f) => voit(f, '.tel-pop[data-pop="q"] input')); if (m === 1) { await shot(hote, '3-jeu'); await shot(pages.Alice, '3-tel'); }
      for (const f of tous) { await f.type('.tel-saisie input', rep); await clic(f, 'Envoyer'); await sleep(120); }
      await attends(H, 'Alice a trouvé en'); await clic(H, 'Suivante|Voir le podium').catch(() => {}); await sleep(300);
    }
  }

  if (JEU === 'bac') {
    gagnants = ['Alice'];
    for (let m = 1; m <= 2; m++) {
      etape = `manche ${m}`; await attends(H, `Manche ${m}\\b`); await voit(H, '.jx-bac-tete .ring'); await tousP((f) => voit(f, '.tel-bac input'));
      const L = await H.$eval('.jx-bac-lettre', (e) => e.textContent), nb = (await H.$$('.jx-bac-cats li')).length;
      for (const [i, n] of NOMS.entries()) for (let k = 0; k < (i ? 1 : nb); k++) { await T[n].evaluate((x) => document.querySelectorAll('.tel-bac input')[x].focus(), k); await pages[n].keyboard.type(L + ['amovar', 'icorne', 'udique', 'oriste'][i]); }
      if (m === 1) { await shot(hote, '3-jeu'); await shot(pages.Alice, '3-tel'); }
      await clic(T.Alice, "J'ai fini"); await voit(H, '.jx-bac-mots button', 20000);
      if (m === 1) await shot(hote, '4-correction');
      for (let k = 1; k <= nb; k++) { await attends(H, `catégorie ${k}`); await clic(H, k < nb ? 'Catégorie suivante' : 'Compter les points'); }
      await clic(H, 'Lettre suivante|Voir le podium');
    }
  }

  // ---------- retour au quiz ----------
  etape = 'fin du jeu';
  if (JEU === 'apero') { await clic(H, 'Terminer le jeu'); }
  else {
    await attends(H, 'Continuer le quiz', 45000); await sleep(1500); await shot(hote, '5-fin'); await shot(pages.Alice, '5-tel-fin');
    await attends(hote, 'Voir les gagnants');
    if (JEU === 'geo') {
      etape = 'écran rechargé après la fin'; await hote.reload({ waitUntil: 'domcontentloaded' }); await clic(hote, 'Reprendre cette partie'); await attends(hote, 'La partie est terminée'); await clic(hote, 'Voir les gagnants');
    } else await clic(H, 'Continuer le quiz');
  }
  etape = 'révélation'; await phaseOuizz(hote, 'reveal');
  if (JEU === 'apero') { await attends(hote, 'Qui a gagné|médailles'); await clic(hote, '👑|🥇', '.bb-row:first-child button'); await sleep(200); gagnants = null; }
  await shot(hote, '6-gagnants');
  const lignes = await hote.$$eval('.bb-row', (l) => l.map((e) => e.innerText.replace(/\s+/g, ' ').trim())); console.log('  ', lignes.join('  |  '));
  await clic(hote, 'Suivant'); await phaseOuizz(hote, 'leaderboard'); await sleep(900); await shot(hote, '7-classement');
  const scores = await hote.evaluate(() => JSON.parse(localStorage.getItem('ouizz.host.bbtest')).players), pts = Object.fromEntries(Object.values(scores).map((p) => [p.name, p.score]));
  console.log('  points Ouizz :', JSON.stringify(pts));
  verif(Object.values(pts).some((v) => v === 1000), `personne n'a 1000 points : ${JSON.stringify(pts)}`);
  if (SCORE === 'premier') verif(Object.values(pts).every((v) => v === 0 || v === 1000), 'des points intermédiaires en mode « gagnant seulement »');
  if (gagnants) verif(gagnants.every((n) => pts[n] === 1000), `${gagnants} devrait avoir gagné`);
  if (JEU === 'equipes') verif(Object.values(pts).filter((v) => v === 1000).length === 2, 'les deux membres de l\'équipe gagnante doivent marquer');
  const g = Object.entries(pts).find(([, v]) => v === 1000)?.[0]; if (g) { await attends(pages[g], 'Tu as gagné le jeu'); await shot(pages[g], '7-tel-gagnant'); }
  // le quiz continue normalement
  etape = 'question suivante'; await clic(hote, 'Question suivante'); await phaseOuizz(hote, 'ready'); await clic(hote, 'Afficher les réponses'); await attends(pages.Bruno, 'Vrai'); await clic(pages.Bruno, 'Vrai');
  await hote.waitForFunction(() => document.querySelector('.counter b')?.textContent === '1', { timeout: 8000, polling: 80 });
  verif(!dialogues.length, `fenêtre de confirmation inattendue : ${dialogues}`);
} catch (e) {
  errors.push(e.message.startsWith(etape) ? e.message : `${etape} : ${e.message}`);
  for (const [i, p] of (await b.pages()).entries()) await p.screenshot({ path: `.tmp/shots/bb-${JEU}-err${i}.png` }).catch(() => {});
}
await b.close();
console.log(errors.length ? `ÉCHEC (${JEU})\n- ${[...new Set(errors)].slice(0, 10).join('\n- ')}` : `OK : ${JEU}`);
process.exit(errors.length ? 1 : 0);
