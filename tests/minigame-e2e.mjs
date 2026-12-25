// Test : une partie avec les 3 mini-jeux, 2 joueurs (mode test local). Captures dans .tmp/shots/mg-*.png
// Usage : node tests/minigame-e2e.mjs [url] [ids séparés par des virgules, ex. granit]
import fs from 'node:fs';
import puppeteer from 'puppeteer-core';

const BASE = (process.argv[2] || 'http://localhost:5200/').replace(/#.*$/, '');
const ALL = { '67': [12, '67 Challenge'], maxime: [14, 'Maxime pendant l’ellipse'], dating: [14, 'Clint’s Dating Sim'], flap: [14, 'Flap Emile'], calcul: [30, 'Calcul mental'], belos: [14, 'Belos vs Spiders'], granit: [90, 'Creuse un granit'], goast: [40, 'Invoque le GOAST'], paul: [0, 'Cours, Paul, cours !'], paillou: [48, 'Cul sec, Paillou !'] };
const IDS = process.argv[3] ? process.argv[3].split(',') : Object.keys(ALL);
const OUT = '.tmp/shots';
fs.mkdirSync(OUT, { recursive: true });
const EDGE = 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const wf = (p, fn, t = 20000, ...a) => p.waitForFunction(fn, { polling: 150, timeout: t }, ...a);
const browser = await puppeteer.launch({ executablePath: EDGE, headless: true, args: ['--mute-audio', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--disable-backgrounding-occluded-windows'] });
const click = (p, t) => p.evaluate((t) => { const b = [...document.querySelectorAll('button')].find((x) => x.textContent.includes(t) && !x.disabled); b?.click(); return !!b; }, t);
const errors = [];
let ok = true;
const check = (c, m) => { console.log(`${c ? '✔' : '✘'} ${m}`); if (!c) ok = false; };

try {
  const ctx = await browser.createBrowserContext();
  const host = await ctx.newPage();
  host.on('pageerror', (e) => errors.push('host: ' + e.message));
  await host.setViewport({ width: 1366, height: 768 });
  await host.goto(`${BASE}#/host`, { waitUntil: 'networkidle0' });
  await host.evaluate(async (list) => {
    const { saveQuiz } = await import('/src/storage.ts');
    const now = Date.now();
    await saveQuiz({ id: 'mgtest', title: 'Test mini-jeux', theme: 'craie', createdAt: now, updatedAt: now,
      questions: list.map(([id, time, title], i) => ({ id: `m${i + 1}`, type: 'minigame', minigame: id, time, title, points: 1 })) });
  }, IDS.map((id) => [id, ...ALL[id]]));
  await host.goto(`${BASE}#/run/mgtest`, { waitUntil: 'networkidle0' });
  await wf(host, () => document.body.innerText.includes('Options de la partie'));
  await host.evaluate(() => [...document.querySelectorAll('label')].find((l) => l.textContent.includes('Mode test'))?.querySelector('input')?.click());
  await click(host, 'Ouvrir la salle');
  await host.waitForSelector('.pin');
  const pin = (await host.$eval('.pin', (e) => e.textContent)).replace(/\D/g, '');

  const players = [];
  for (const name of ['Rapide', 'Lent']) {
    const p = await ctx.newPage();
    p.on('pageerror', (e) => errors.push(name + ': ' + e.message));
    await p.setViewport({ width: 390, height: 844, isMobile: true, hasTouch: true });
    await p.goto(`${BASE}#/j/${pin}?l=1`, { waitUntil: 'networkidle0' });
    await p.waitForSelector('input[maxlength="20"]');
    await p.$eval('input[maxlength="20"]', (el) => el.select());
    await p.type('input[maxlength="20"]', name);
    await click(p, 'C’est parti');
    players.push(p);
  }
  await wf(host, () => document.querySelectorAll('.player-chip').length >= 2);
  await host.bringToFront();
  await click(host, 'Commencer');

  for (const [i, id] of IDS.entries()) {
    await host.bringToFront();
    await wf(host, () => ['ready', 'question'].includes(document.querySelector('.app')?.dataset.phase));
    if (await host.evaluate(() => document.querySelector('.app')?.dataset.phase === 'ready')) await host.evaluate(() => document.querySelector('.stage-bottom .btn-primary')?.click());
    await wf(host, () => document.querySelector('.app')?.dataset.phase === 'question');
    const [fast, slow] = players;
    await fast.bringToFront();
    await wf(fast, (id) => !!document.querySelector(id === '67' ? '.mg-hand' : ['maxime', 'flap', 'belos', 'paul'].includes(id) ? '.mg-runner canvas' : id === 'calcul' ? '.mc-pad' : id === 'granit' ? '.mg-granit canvas' : id === 'goast' ? '.mg-ritual canvas' : id === 'paillou' ? '.mg-paillou canvas' : '.ds-field'), 10000, id);
    await sleep(5200); // compte à rebours (5 s)
    if (id === '67') {
      // le joueur rapide tape 40 fois en alternant, le lent 10 fois
      for (const [p, n] of [[fast, 40], [slow, 10]]) {
        await p.bringToFront();
        await p.evaluate(async (n) => {
          const hands = document.querySelectorAll('.mg-hand');
          for (let k = 0; k < n; k++) { hands[k % 2].dispatchEvent(new PointerEvent('pointerdown', { bubbles: true })); await new Promise((r) => setTimeout(r, 25)); }
        }, n);
      }
      await fast.bringToFront();
      await fast.screenshot({ path: `${OUT}/mg-67-telephone.png` });
    } else if (id === 'belos') {
      // le rapide tourne en rond au joystick (vrai glisser au doigt dans le coin en bas à droite)
      const box = await (await fast.$('.mg-runner canvas')).boundingBox();
      const cx = box.x + box.width * (298 / 360), cy = box.y + box.height * (418 / 480), R = box.width * (40 / 360);
      await fast.mouse.move(cx, cy); await fast.mouse.down();
      for (let k = 0; k < 60; k++) { await fast.mouse.move(cx + Math.cos(k / 4) * R, cy + Math.sin(k / 4) * R); await new Promise((r) => setTimeout(r, 70)); }
      await fast.screenshot({ path: `${OUT}/mg-belos-telephone.png` });
      await fast.mouse.up();
    } else if (id === 'paul') {
      // vrais glissers au doigt (souris) : le rapide regarde la route et change de voie, le lent ne fait rien
      const st = (p) => p.evaluate(() => { const s = window.__paul.sim; return { dist: s.dist, lives: s.lives, lane: s.lane, score: s.score, got: s.got, over: s.over, time: s.time }; });
      await fast.waitForFunction(() => window.__paul?.sim.time > 0.2, { polling: 50, timeout: 15000 });
      const b = await (await fast.$('.mg-runner-area')).boundingBox();
      check(b.y + b.height <= 844, 'paul : la scène tient dans l’écran du téléphone');
      const swipe = async (dx, dy = 0) => { const x = b.x + b.width / 2, y = b.y + b.height * 0.6; await fast.mouse.move(x, y); await fast.mouse.down(); await fast.mouse.move(x + dx * 40, y + dy * 40); await fast.mouse.up(); };
      const l0 = (await st(fast)).lane;
      await swipe(-1); check((await st(fast)).lane === l0 - 1, 'paul : glisser à gauche');
      await swipe(1); check((await st(fast)).lane === l0, 'paul : glisser à droite');
      await fast.mouse.click(b.x + b.width * 0.8, b.y + b.height * 0.6); check((await st(fast)).lane === l0 + 1, 'paul : toucher le côté droit');
      await fast.mouse.click(b.x + b.width * 0.2, b.y + b.height * 0.6); check((await st(fast)).lane === l0, 'paul : toucher le côté gauche');
      await swipe(0, -1); check(await fast.evaluate(() => { const s = window.__paul.sim; return !s.ground && s.vy > 0; }), 'paul : glisser vers le haut = saut');
      await swipe(0, 1); await fast.waitForFunction(() => window.__paul.sim.rolling, { polling: 10, timeout: 1500 }); check(true, 'paul : glisser vers le bas = plongeon puis roulade');
      // suit le passage prévu : voie libre, saut, roulade, rampe
      const end = Date.now() + 26000, used = new Set(); let shot = '', moves = 0, roof = 0;
      while (Date.now() < end) {
        const go = await fast.evaluate(() => {
          const s = window.__paul.sim;
          if (s.over) return { over: true };
          const row = s.track.safe.find((r) => r.end > s.dist - 0.4), t = (row.z - s.dist) / s.speed;
          const w = window; w.__done ??= 0;
          if (s.lane !== row.lane) return { d: [Math.sign(row.lane - s.lane), 0], y: s.y };
          if (w.__done !== row.z && row.act === 'jump' && t < 0.3 && s.ground) { w.__done = row.z; return { d: [0, -1], act: 'saut', y: s.y }; }
          if (w.__done !== row.z && row.act === 'duck' && t < 0.25) { w.__done = row.z; return { d: [0, 1], act: 'roulade', y: s.y }; }
          return { y: s.y, act: row.act === 'ramp' && s.floor > 3 ? 'toit' : undefined };
        });
        if (go.over) break;
        if (go.act) used.add(go.act);
        if (go.act === 'toit' && !shot) { shot = 'toit'; await fast.screenshot({ path: `${OUT}/mg-paul-telephone.png` }); }
        if (go.d) { await swipe(...go.d); moves++; if (go.d[0]) await sleep(60); }
        await sleep(12);
      }
      // shaker : on en pose un devant Paul et il fonce dans un tram, qui s'envole
      const smash = await fast.evaluate(async () => {
        const s = window.__paul.sim, z = s.dist; if (s.over) return null;
        s.track.obstacles = s.track.obstacles.filter((o) => o.z > z + 90); s.track.items.unshift({ id: 9001, kind: 'shaker', lane: s.lane, z: z + 3, y: s.y });
        const tram = { id: 9002, kind: 'tram', lane: s.lane, z: z + 24, skin: 1 }; s.track.obstacles.unshift(tram);
        const lives = s.lives; for (let i = 0; i < 100 && !tram.gone; i++) await new Promise((r) => setTimeout(r, 50));
        return { gone: tram.gone, same: s.lives === lives, hud: document.querySelector('.paul-power.prot')?.innerText ?? '' };
      });
      await fast.screenshot({ path: `${OUT}/mg-paul-shaker.png` });
      check(smash?.gone && smash.same && /Invincible/.test(smash.hud), `paul : shaker, le tram s’envole ${JSON.stringify(smash)}`);
      console.log('  gestes utiles :', [...used].join(', '), moves);
      check(used.has('saut') && used.has('roulade'), 'paul : sauts et roulades en jeu');
      const a = await st(fast);
      check(a.dist > 200 && moves > 3, `paul : le rapide court ${JSON.stringify(a)}`);
      check(a.score === Math.floor(a.dist) + a.got.coin * 100 + a.got.dumbbell * 300 + a.got.bucket * 500, 'paul : points = mètres + objets');
      // le lent, sur un petit téléphone, fonce tout droit : 3 chocs, la police le rattrape, le score part tout seul
      await slow.setViewport({ width: 375, height: 600, isMobile: true, hasTouch: true });
      await slow.bringToFront();
      check(await slow.evaluate(() => { const r = document.querySelector('.mg-runner-area').getBoundingClientRect(); return r.height > 250 && r.bottom - document.querySelector('.mg-runner-area').offsetParent.scrollTop < innerHeight + 200; }), 'paul : affiché sur un petit téléphone');
      await slow.waitForFunction(() => window.__paul?.sim.over, { polling: 100, timeout: 90000 });
      await sleep(2300);
      await slow.screenshot({ path: `${OUT}/mg-paul-capture.png` });
      await slow.waitForFunction(() => document.body.innerText.includes('Réponse envoyée') || !document.querySelector('.mg-paul'), { polling: 100, timeout: 8000 });
      check(true, 'paul : score envoyé après la capture');
    } else if (id === 'paillou') {
      // vrais glissers (souris) : le rapide suit la zone verte et rote tard, le lent penche tout d'un coup puis laisse monter les gaz
      const st = (p) => p.evaluate(() => { const s = window.__paillou.sim; return { n: s.n, l: s.litres, score: s.score, spilled: s.spilled, cleans: s.cleans, burps: s.burps, gas: s.gas, phase: s.phase }; });
      const area = async (p) => (await p.$('.mg-runner-area')).boundingBox();
      await fast.waitForFunction(() => window.__paillou.sim.time > 0.1, { polling: 50, timeout: 8000 });
      const b = await area(fast), x = b.x + b.width / 2;
      check(await fast.evaluate(() => document.querySelector('.paillou-burp').getBoundingClientRect().bottom <= innerHeight), 'paillou : tout tient dans l’écran');
      const press = (p) => p.evaluate(() => document.querySelector('.paillou-burp').dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, pointerId: 77 })));
      await press(fast); check((await st(fast)).burps === 0, 'paillou : trop tôt pour roter');
      let held = false, shots = new Set();
      const end = Date.now() + 24000;
      while (Date.now() < end) {
        const s = await fast.evaluate(() => { const { sim, RANGE, MAX_TILT } = window.__paillou; return { phase: sim.phase, gas: sim.gas, id: sim.glass.id, fill: sim.fill, y: 0.92 - ((sim.need + sim.glass.win * 0.75) / MAX_TILT) * RANGE }; });
        if (s.phase === 'swap') { if (held) { await fast.mouse.up(); held = false; } }
        else {
          if (!held) { await fast.mouse.move(x, b.y + b.height * 0.92); await fast.mouse.down(); held = true; }
          await fast.mouse.move(x, b.y + b.height * s.y);
          if (s.gas > 0.88 && s.phase === 'drink') { await press(fast); if (!shots.has('rot')) { shots.add('rot'); await sleep(200); await fast.screenshot({ path: `${OUT}/mg-paillou-rot.png` }); } }
          else if (s.id === 'chope' && s.fill < 0.5 && !shots.has('chope')) { shots.add('chope'); await fast.screenshot({ path: `${OUT}/mg-paillou-telephone.png` }); }
        }
        await sleep(12);
      }
      if (held) await fast.mouse.up();
      const a = await st(fast);
      check(a.n >= 3 && a.cleans >= 2 && a.burps >= 1 && a.score > 300, `paillou : le rapide enchaîne ${JSON.stringify(a)}`);
      await slow.setViewport({ width: 375, height: 600, isMobile: true, hasTouch: true });
      await slow.bringToFront(); await sleep(300);
      check(await slow.evaluate(() => document.querySelector('.paillou-burp').getBoundingClientRect().bottom <= innerHeight), 'paillou : bouton visible sur un petit téléphone');
      const q = await area(slow);
      await slow.mouse.move(q.x + q.width / 2, q.y + q.height * 0.9); await slow.mouse.down(); await slow.mouse.move(q.x + q.width / 2, q.y + q.height * 0.35); await sleep(500);
      await slow.screenshot({ path: `${OUT}/mg-paillou-deborde.png` });
      await slow.mouse.up();
      const z = await st(slow); check(z.spilled > 20, `paillou : trop penché, ça déborde ${JSON.stringify(z)}`);
      await slow.evaluate(() => { window.__paillou.sim.gas = 0.6; });
      await slow.click('.paillou-burp'); check((await st(slow)).burps === 1, 'paillou : vrai appui sur le bouton = rot');
      await fast.bringToFront();
      await fast.waitForFunction(() => window.__paillou.fx.finaleAt && Date.now() - window.__paillou.fx.finaleAt > 1500, { polling: 30, timeout: 30000 });
      await fast.screenshot({ path: `${OUT}/mg-paillou-final.png` });
    } else if (id === 'granit') {
      // le lent creuse au centre puis tape 3 fois sur le diamant (3 vies perdues) ; le rapide casse toute la roche en vrais clics
      const tapCenter = async (p, n) => { const b = await (await p.$('.mg-granit canvas')).boundingBox(); for (let k = 0; k < n; k++) { await p.mouse.click(b.x + b.width / 2, b.y + b.height / 2); await sleep(120); } };
      await fast.screenshot({ path: `${OUT}/mg-granit-debut.png` });
      // Wilson le mineur donne un coup de pioche toutes les 4 à 6,5 s
      await fast.waitForFunction(() => window.__granit.st.wSwing > 0 && Date.now() - window.__granit.st.wSwing > 380, { polling: 20, timeout: 12000 });
      await fast.screenshot({ path: `${OUT}/mg-granit-wilson.png` });
      await fast.waitForFunction(() => Date.now() - window.__granit.st.wSwing > 480, { polling: 10, timeout: 3000 });
      await fast.screenshot({ path: `${OUT}/mg-granit-wilson-tac.png` });
      await sleep(400);
      check(await fast.evaluate(() => window.__granit.st.removed) >= 1, 'granit : Wilson a cassé un bloc');
      await slow.bringToFront();
      await tapCenter(slow, 3);
      const before = await slow.evaluate(() => window.__granit.st.lives);
      await tapCenter(slow, 3);
      const after = await slow.evaluate(() => ({ lives: window.__granit.st.lives, over: window.__granit.st.over, removed: window.__granit.st.removed }));
      check(before === 3 && after.lives === 0 && after.over === 'dead', `granit : diamant touché 3 fois → plus de vies ${JSON.stringify(after)}`);
      await slow.screenshot({ path: `${OUT}/mg-granit-perdu.png` });
      await fast.bringToFront();
      const box = await (await fast.$('.mg-granit canvas')).boundingBox();
      const k = box.width / 360;
      let shot = false, taps = 0;
      for (let step = 0; step < 900; step++) {
        const t = await fast.evaluate(() => {
          const g = window.__granit; if (g.st.over) return null;
          const caps = g.items.current.filter((it) => it.kind === 'cap' && it.z > 0.15);
          if (!caps.length) return { rotate: true };
          const it = caps[caps.length - 1];
          return { x: (it.pts[0][0] + it.pts[1][0] + it.pts[2][0]) / 3, y: (it.pts[0][1] + it.pts[1][1] + it.pts[2][1]) / 3 };
        });
        if (!t) break;
        if (t.rotate) {
          const sx = box.x + box.width * 0.25, sy = box.y + box.height * (0.3 + (step % 3) * 0.2);
          await fast.mouse.move(sx, sy); await fast.mouse.down();
          for (let j = 1; j <= 8; j++) await fast.mouse.move(sx + j * 18, sy + (step % 2 ? j * 6 : -j * 4));
          await fast.mouse.up(); await sleep(350);
          continue;
        }
        await fast.mouse.click(box.x + t.x * k, box.y + t.y * k); taps++;
        if (!shot && taps === 70) { await fast.screenshot({ path: `${OUT}/mg-granit-telephone.png` }); shot = true; }
        await sleep(25);
      }
      const end = await fast.evaluate(() => ({ removed: window.__granit.st.removed, lives: window.__granit.st.lives, over: window.__granit.st.over }));
      check(taps < 240, `granit : Wilson a aidé (${240 - taps} blocs)`);
      check(end.over === 'win' && end.lives === 3, `granit : roche entièrement creusée sans toucher le diamant (${taps} touches) ${JSON.stringify(end)}`);
      await sleep(600);
      await fast.screenshot({ path: `${OUT}/mg-granit-gagne.png` });
    } else if (id === 'goast') {
      // vrai tracé à la souris : le rapide recopie les symboles (en tremblant un peu), le lent gribouille puis en réussit un
      const draw = async (p, strokes, amp) => {
        const b = await (await p.$('.mg-ritual canvas')).boundingBox(), k = b.width / 360;
        let n = 0;
        const X = ([x, y]) => [b.x + (80 + x * 2 + Math.sin(n / 5) * amp) * k, b.y + (182 + y * 2 + Math.cos(n / 6) * amp) * k];
        for (const s of strokes) {
          await p.mouse.move(...X(s[0])); await p.mouse.down();
          for (let i = 1; i < s.length; i++) for (let j = 1; j <= 4; j++) { n++; await p.mouse.move(...X([s[i - 1][0] + (s[i][0] - s[i - 1][0]) * j / 4, s[i - 1][1] + (s[i][1] - s[i - 1][1]) * j / 4])); }
          await p.mouse.up();
        }
      };
      const go = async (p) => { const b = await (await p.$('.ritual-go')).boundingBox(); await p.mouse.click(b.x + b.width / 2, b.y + b.height / 2); };
      const model = (p) => p.evaluate(() => { const r = window.__ritual; return r.sigils[r.st.index % r.sigils.length].strokes; });
      const info = (p) => p.evaluate(() => { const { index, tries, done, score, sum } = window.__ritual.st; return { index, tries, done, score, sum }; });
      await fast.screenshot({ path: `${OUT}/mg-goast-debut.png` });
      await slow.setViewport({ width: 375, height: 600, isMobile: true, hasTouch: true }); // petit téléphone
      await slow.bringToFront();
      await sleep(300);
      check(await slow.evaluate(() => document.querySelector('.ritual-go').getBoundingClientRect().bottom <= innerHeight), 'goast : boutons visibles sur un petit téléphone');
      const junk = [Array.from({ length: 30 }, (_, i) => [i % 2 ? 95 : 5, i * 3])];
      await draw(slow, junk, 0); await go(slow);
      const s1 = await info(slow);
      check(s1.done === 0 && s1.index === 0 && s1.tries === 1, `goast : gribouillis refusé ${JSON.stringify(s1)}`);
      await sleep(150); await slow.screenshot({ path: `${OUT}/mg-goast-rate.png` });
      await draw(slow, junk, 0); await go(slow);
      check((await info(slow)).index === 1, 'goast : au 2e échec, symbole suivant');
      await draw(slow, await model(slow), 9); await go(slow);
      const s2 = await info(slow);
      check(s2.done === 1 && s2.score > 0, `goast : un dessin bancal rapporte un peu ${JSON.stringify(s2)}`);
      await fast.bringToFront();
      for (let i = 0; i < 40; i++) {
        if (await fast.evaluate(() => window.__ritual.st.finaleAt > 0)) break;
        const m = await model(fast);
        await draw(fast, m, 3);
        if (i === 3) await fast.screenshot({ path: `${OUT}/mg-goast-calecon.png` });
        if (i === 4) await fast.screenshot({ path: `${OUT}/mg-goast-telephone.png` });
        await go(fast);
        if (i === 5) { await sleep(150); await fast.screenshot({ path: `${OUT}/mg-goast-valide.png` }); }
        if (i === 12) await fast.screenshot({ path: `${OUT}/mg-goast-avance.png` });
        if (i === 15) await fast.screenshot({ path: `${OUT}/mg-goast-tous.png` });
        await sleep(150);
      }
      const f = await info(fast);
      check(f.done >= 6 && f.sum / f.done > 0.8, `goast : dessins soignés bien notés ${JSON.stringify(f)}`);
      await fast.waitForFunction(() => window.__ritual.st.finaleAt && Date.now() - window.__ritual.st.finaleAt > 1700, { polling: 30, timeout: 40000 });
      await fast.screenshot({ path: `${OUT}/mg-goast-final.png` });
      await slow.bringToFront();
      await sleep(250);
      await slow.screenshot({ path: `${OUT}/mg-goast-final-petit.png` });
    } else if (id === 'calcul') {
      // le rapide tape 67 dix fois (avec une erreur au début), le lent ne fait que 3 calculs
      for (const [p, n] of [[fast, 10], [slow, 3]]) {
        await p.bringToFront();
        await p.evaluate(async (n) => {
          const key = (k) => [...document.querySelectorAll('.mc-key')].find((b) => b.textContent === k).dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }));
          key('1'); key('2'); await new Promise((r) => setTimeout(r, 450)); // mauvaise réponse
          for (let k = 0; k < n; k++) { key('6'); key('7'); await new Promise((r) => setTimeout(r, 80)); }
        }, n);
      }
      await fast.bringToFront();
      await fast.screenshot({ path: `${OUT}/mg-calcul-telephone.png` });
    } else if (id === 'flap') {
      // le rapide tape régulièrement pour voler
      await fast.evaluate(async () => { const a = document.querySelector('.mg-runner-area'); for (let k = 0; k < 18; k++) { a.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true })); await new Promise((r) => setTimeout(r, 380)); } });
      await fast.screenshot({ path: `${OUT}/mg-flap-telephone.png` });
    } else if (id === 'maxime') {
      // sauts réguliers pour le rapide ; le lent ne fait rien
      await fast.evaluate(async () => { const b = [...document.querySelectorAll('.mg-btn')].find((x) => x.textContent.includes('Sauter')); for (let k = 0; k < 6; k++) { b.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true })); await new Promise((r) => setTimeout(r, 700)); } });
      await fast.screenshot({ path: `${OUT}/mg-maxime-telephone.png` });
    } else {
      // le rapide touche les petits adultes, le lent touche tout ce qui bouge
      // à la moitié du temps, la daronne arrive : le rapide la tape 10 fois vite pour la faire fuir
      let momShot = false;
      for (const [p, smart] of [[fast, true], [slow, false]]) {
        await p.bringToFront();
        const t0 = Date.now();
        for (let k = 0; smart ? Date.now() - t0 < 9000 : k < 20; k++) {
          const momHere = await p.evaluate(() => !!document.querySelector('.ds-mom-zone:not(.gone)'));
          if (momHere && smart) {
            if (!momShot) { await sleep(500); await p.screenshot({ path: `${OUT}/mg-dating-daronne.png` }); momShot = true; }
            const r = await p.evaluate(async () => { let n = 0; for (let i = 0; i < 12; i++) { const z = document.querySelector('.ds-mom-zone:not(.gone)'); if (!z) break; z.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true })); n++; await new Promise((r) => setTimeout(r, 60)); } return { n, gone: !!document.querySelector('.ds-mom-zone.gone') }; });
            check(r.n === 10 && r.gone, `dating : daronne partie après 10 touches rapides ${JSON.stringify(r)}`);
            await sleep(300);
            await p.screenshot({ path: `${OUT}/mg-dating-daronne-fuite.png` });
            continue;
          }
          await p.evaluate((smart) => document.querySelector(smart ? '.ds-small:not(.ds-hit-ok)' : '.ds-tall:not(.ds-hit-bad), .ds-elder:not(.ds-hit-bad)')?.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true })), smart);
          await sleep(120);
        }
      }
      check(momShot, 'dating : la daronne est apparue');
      await fast.bringToFront();
      await fast.screenshot({ path: `${OUT}/mg-dating-telephone.png` });
    }
    await host.bringToFront();
    await host.screenshot({ path: `${OUT}/mg-${id}-ecran-jeu.png` });
    const endless = ['maxime', 'flap', 'belos', 'paul'].includes(id);
    if (endless) {
      // jeux de survie : pas de chrono ; on vérifie qu'il n'y en a pas, puis l'animateur révèle à la main
      const timer = await host.evaluate(() => { const el = document.querySelector('.timer, .timer-bar, .timer-number'); return el ? `${document.querySelector('.app')?.dataset.phase} ${el.outerHTML.slice(0, 160)}` : ''; });
      check(!timer, `${id} : pas de limite de temps ${timer}`);
      // le joueur « rapide » joue jusqu'à perdre ses 3 vies (page au premier plan pour que le jeu tourne)
      await fast.bringToFront();
      await fast.waitForFunction(() => !document.querySelector('.mg-runner') || /Plus de vies|Crash|tombé|Rattrapé/.test(document.querySelector('.mg-overlay')?.textContent ?? ''), { polling: 300, timeout: 120000 });
      await sleep(800);
      await host.bringToFront();
      // (si tout le monde a déjà perdu, la manche s'est révélée toute seule)
      await host.evaluate(() => { if (document.querySelector('.app')?.dataset.phase === 'question') document.querySelector('.stage-bottom .btn-primary')?.click(); });
    }
    await wf(host, () => document.querySelector('.app')?.dataset.phase === 'reveal', 30000);
    await sleep(1000);
    await host.screenshot({ path: `${OUT}/mg-${id}-ecran-resultats.png` });
    const rows = await host.$$eval('.mg-score-row', (els) => els.map((e) => e.innerText.replace(/\s+/g, ' ').trim()));
    console.log(`  ${id} :`, rows.join(' | '));
    check(endless ? rows.length >= 1 : rows.length === 2, `${id} : scores affichés`);
    if (id !== 'maxime' && id !== 'flap') check(/Rapide/.test(rows[0] ?? ''), `${id} : le meilleur joueur est premier`);
    if (i < IDS.length - 1) {
      for (let k = 0; k < 3; k++) {
        await host.evaluate(() => document.querySelector('.stage-bottom .btn-primary')?.click());
        await sleep(600);
        if (await host.evaluate(() => ['ready', 'question'].includes(document.querySelector('.app')?.dataset.phase))) break;
      }
    }
  }
} catch (e) {
  ok = false;
  console.error('ERREUR', e.message);
} finally {
  await browser.close();
}
if (errors.length) { console.log('Erreurs JS :', errors); ok = false; }
console.log(ok ? 'RÉUSSI' : 'ÉCHEC');
process.exit(ok ? 0 : 1);
