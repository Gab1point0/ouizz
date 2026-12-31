// Grand écran de l'animateur : préparation, salle d'attente (QR code), questions, résultats, podium.
import { musicKey, sameMusic, SlideMusicPlayer } from '../slideMusic';
import { QTitle } from '../minigames/Title';
import { questionTime } from '../minigames';
import { speak, stopSpeaking } from '../speech';
import { Rich } from '../components/Rich';
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { appUrl, Confetti, go, Modal, QR, ReactionsLayer, Timer, type FloatingReaction } from '../components/common';
import { qlookOf, resolveLook, Styled } from '../style';
import { MinigameStage, Results, StageAnswers, StageMedia } from '../components/results';
import { BBStage } from '../components/BlindBuzz';
import { BB_SITE } from '../blindbuzz';
import { BlindPlayer, MediaView, type PlayState } from '../components/MediaPlayer';
import { clearSavedGame, HostGame, loadSavedGame, newPin, type HostSnapshot } from '../game/host';
import { openTransport } from '../net/transport';
import { isScored, QT, questionProblems } from '../qtypes';
import { play, playPodiumJingle, setMusicEnabled, setSoundEnabled, setSoundPack, startMusic, startQuestionMusic, stopMusic } from '../sfx';
import { saveReport, saveSettings } from '../storage';
import { CheckingPage, useLatestQuiz } from '../components/Versions';
import { themeStyle } from '../themes';
import { DEFAULT_SETTINGS, type GameSettings, type Quiz } from '../types';
import { download, uid, youtubeId } from '../util';
import type { Question } from '../types';

export function HostPage({ quizId, preview }: { quizId: string; preview?: { pin: string; q: number } }) {
  // l'aperçu montre ce qui est dans l'éditeur ; une vraie partie vérifie d'abord qu'on a la dernière version
  const [game, setGame] = useState<HostGame | null>(null);
  const { quiz, skip } = useLatestQuiz(quizId, !preview, !preview && !game);
  useEffect(() => () => { game?.destroy(); stopMusic(); }, [game]);
  // aperçu (éditeur) : mode test, son coupé, ordre d'origine, ouverture directe sur la question demandée
  useEffect(() => {
    if (!preview || !quiz || game || !quiz.questions.length) return;
    const settings: GameSettings = { ...DEFAULT_SETTINGS, ...quiz.settings, shuffleQuestions: false, sounds: false, music: false };
    setSoundEnabled(false);
    setMusicEnabled(false);
    setSoundPack(quiz.style?.soundPack);
    const g = new HostGame(quiz, settings, openTransport(preview.pin, true), { pin: preview.pin, local: true, preview: true });
    g.start();
    const q = Math.max(0, Math.min(quiz.questions.length - 1, preview.q));
    if (q > 0) g.goTo(q);
    setGame(g);
  }, [preview, quiz, game]);

  if (quiz === undefined) return <CheckingPage skip={skip} />;
  if (quiz === null) return <div className="app" style={themeStyle()}><div className="page">Quiz introuvable. <a href="#/host">Retour</a></div></div>;
  if (!game && preview) return <div className="app" style={themeStyle(quiz.theme)}><div className="page">Préparation de l’aperçu…</div></div>;
  if (!game) {
    return <Setup quiz={quiz} onStart={(settings, local, resume) => {
      const pin = resume?.pin ?? newPin();
      const t = openTransport(pin, resume?.local ?? local);
      void saveSettings(quiz.id, settings);
      setSoundEnabled(settings.sounds);
      setMusicEnabled(settings.music);
      setSoundPack(quiz.style?.soundPack);
      setGame(new HostGame(quiz, settings, t, { pin, local: resume?.local ?? local, resume }));
    }} />;
  }
  return <GameScreen game={game} onQuit={() => { game.destroy(); stopMusic(); go('/host'); }} />;
}

// ---------------- Préparation ----------------
function Setup({ quiz, onStart }: { quiz: Quiz; onStart: (s: GameSettings, local: boolean, resume?: HostSnapshot) => void }) {
  const [s, setS] = useState<GameSettings>({ ...DEFAULT_SETTINGS, ...quiz.settings });
  const [local, setLocal] = useState(false);
  const saved = useMemo(() => loadSavedGame(quiz.id), [quiz.id]);
  const problems = quiz.questions.map((q, i) => ({ i, p: questionProblems(q) })).filter((x) => x.p.length);
  const set = <K extends keyof GameSettings>(k: K, v: GameSettings[K]) => setS((x) => ({ ...x, [k]: v }));
  const Check = ({ k, label, help }: { k: keyof GameSettings; label: string; help?: string }) => (
    <label className="check"><input type="checkbox" checked={!!s[k]} onChange={(e) => set(k, e.target.checked as never)} /> <span>{label}{help && <span className="muted small"> — {help}</span>}</span></label>
  );
  return (
    <Styled look={resolveLook(quiz.theme, quiz.style)}>
      <div className="page" style={{ position: 'relative', zIndex: 1, maxWidth: 760 }}>
        <div className="row" style={{ marginBottom: 16 }}>
          <button className="btn btn-ghost" onClick={() => go('/host')}>← Mes quiz</button>
          <span className="spacer" />
          <button className="btn" onClick={() => go(`/edit/${quiz.id}`)}>Modifier le quiz</button>
        </div>
        <div className="card col anim-pop">
          <h1>{quiz.title || 'Quiz sans titre'}</h1>
          <div className="muted">{quiz.questions.length} question{quiz.questions.length > 1 ? 's' : ''} · modifié le {new Date(quiz.updatedAt).toLocaleString('fr-FR', { dateStyle: 'short', timeStyle: 'short' })}</div>
          {saved && (
            <div className="card" style={{ background: 'var(--bg2)' }}>
              <b>Une partie est en cours</b> (code {saved.pin}, {Object.keys(saved.players).length} joueurs, question {saved.idx + 1}).
              <div className="row" style={{ marginTop: 8 }}>
                <button className="btn btn-primary" onClick={() => onStart(saved.settings, saved.local, saved)}>Reprendre cette partie</button>
                <button className="btn" onClick={() => { clearSavedGame(quiz.id); location.reload(); }}>L’abandonner</button>
              </div>
            </div>
          )}
          {problems.length > 0 && (
            <div className="problems">⚠ À corriger : {problems.map((x) => `question ${x.i + 1} (${x.p[0]})`).join(' ; ')}</div>
          )}
          <h3 style={{ marginTop: 8 }}>Options de la partie</h3>
          <Check k="showOnPhones" label="Questions et réponses affichées sur les téléphones" help="sinon seulement les lettres, il faut regarder l’écran" />
          <Check k="speedBonus" label="Bonus de rapidité" help="répondre vite rapporte plus" />
          <Check k="streakBonus" label="Bonus de série" help="+100 par bonne réponse d’affilée" />
          <Check k="autoReveal" label="Révéler dès que tout le monde a répondu" />
          <Check k="leaderboard" label="Classement après chaque question" />
          <Check k="showLast" label="Montrer le dernier au classement" help="« Le dernier, actuellement, c’est… »" />
          <Check k="showFastest" label="Montrer le plus rapide à trouver la bonne réponse" />
          <Check k="shuffleQuestions" label="Mélanger l’ordre des questions" />
          <Check k="shuffleAnswers" label="Mélanger l’ordre des réponses" />
          <Check k="sounds" label="Sons" />
          <Check k="music" label="Musique d’attente" />
          <div className="row">
            <label className="field" style={{ width: 200 }}>Temps de lecture avant les réponses
              <select className="select" value={s.readTime} onChange={(e) => set('readTime', Number(e.target.value))}>
                {[0, 2, 3, 5, 8].map((v) => <option key={v} value={v}>{v ? `${v} s` : 'aucun'}</option>)}
              </select>
            </label>
            <label className="field" style={{ width: 200 }}>Équipes
              <select className="select" value={s.teams} onChange={(e) => set('teams', Number(e.target.value))}>
                <option value={0}>Chacun pour soi</option>
                {[2, 3, 4].map((v) => <option key={v} value={v}>{v} équipes (réparties automatiquement)</option>)}
              </select>
            </label>
          </div>
          <label className="check small muted"><input type="checkbox" checked={local} onChange={(e) => setLocal(e.target.checked)} /> Mode test sans Internet (les « joueurs » sont d’autres onglets de ce navigateur)</label>
          <button className="btn btn-primary btn-big" disabled={!quiz.questions.length} onClick={() => onStart(s, local)}>Ouvrir la salle d’attente</button>
        </div>
      </div>
    </Styled>
  );
}

// ---------------- Partie ----------------
/** Re-rendu à chaque changement de la partie (et toutes les 4 s : statut en ligne des joueurs). */
function useGame(game: HostGame) {
  const [, setTick] = useState(0);
  useEffect(() => game.subscribe(() => setTick((x) => x + 1)), [game]);
}

/**
 * Tout doit tenir sur le grand écran sans défiler, quelle que soit la télé : on réduit d'abord l'image, puis le contenu,
 * ou on met l'image à côté des réponses si le texte reste ainsi plus grand. Le titre et les boutons gardent leur taille.
 */
function useFitStage(screen: string) {
  const ref = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const fit = () => {
      const body = el.querySelector<HTMLElement>(':scope > .stage-body');
      if (!body) return;
      const over = () => el.offsetHeight > innerHeight + 1;
      /** règle l'écran et renvoie la taille du contenu (1 = taille normale) */
      const settle = (side: boolean) => {
        body.style.zoom = '';
        body.classList.toggle('fit-side', side);
        for (const k of [1, 0.85, 0.7, 0.55, 0.45]) { el.style.setProperty('--media-k', String(k)); if (!over()) return 1; }
        let z = 1;
        while (over() && z > 0.3) { z -= 0.05; body.style.zoom = z.toFixed(2); }
        return z;
      };
      if (innerWidth < 900) { body.style.zoom = ''; body.classList.remove('fit-side'); el.style.removeProperty('--media-k'); return; } // animé depuis un téléphone : on fait défiler
      const z = settle(false);
      if (z < 1 && body.children.length > 1 && body.querySelector(':scope > .stage-media') && settle(true) <= z) settle(false);
    };
    let raf = 0;
    const later = () => { cancelAnimationFrame(raf); raf = requestAnimationFrame(fit); };
    fit();
    const mo = new MutationObserver(later);
    mo.observe(el, { childList: true, subtree: true });
    el.addEventListener('load', later, true); // images et GIF
    window.addEventListener('resize', later);
    void document.fonts?.ready.then(later);
    return () => { cancelAnimationFrame(raf); mo.disconnect(); el.removeEventListener('load', later, true); window.removeEventListener('resize', later); };
  }, [screen]);
  return ref;
}

function GameScreen({ game, onQuit }: { game: HostGame; onQuit: () => void }) {
  useGame(game);
  const [reactions, setReactions] = useState<FloatingReaction[]>([]);
  const [showAnswer, setShowAnswer] = useState(false);
  const [sound, setSound] = useState(game.s.settings.sounds);
  const [qrOpen, setQrOpen] = useState(false);
  const reportSaved = useRef(false);
  const s = game.s;
  const stageRef = useFitStage(`${s.phase}:${s.idx}:${s.sub ?? ''}`);
  const q = game.question;
  const pq = q ? game.pubQuestion(q) : undefined;
  const joinUrl = `${appUrl()}#/j/${s.pin}${s.local ? '?l=1' : ''}`;

  useEffect(() => {
    game.onReact = (pid, e) => {
      const id = Math.random();
      setReactions((r) => [...r.slice(-30), { id, e, left: 5 + Math.random() * 90 }]);
      setTimeout(() => setReactions((r) => r.filter((x) => x.id !== id)), 2700);
      void pid;
    };
    game.onEvent = (e) => {
      if (e === 'join') play('join');
      else if (e === 'answer') play('answer');
      else if (e === 'tick') play('tick');
      else if (e === 'reveal') play('reveal');
      else if (e === 'start') play('start');
      else if (e === 'buzz') play('buzz');
    };
  }, [game]);

  useEffect(() => {
    const qq = game.question;
    const st = resolveLook(game.quiz.theme, game.quiz.style).style;
    const custom = !!qq?.music && ['ready', 'question', 'reveal', 'leaderboard'].includes(s.phase);
    if (custom) stopMusic(); // la musique personnalisée de la question remplace les musiques de l'appli
    else if (s.phase === 'lobby') startMusic(st.music ?? 'calm');
    else if (s.phase === 'question' && qq && qq.type !== 'slide' && qq.type !== 'buzzer' && qq.type !== 'blindbuzz' && qq.media?.kind !== 'video' && st.questionMusic !== 'none') startQuestionMusic();
    else if (s.phase !== 'podium') stopMusic();
    if (s.phase === 'podium') {
      playPodiumJingle();
      if (!reportSaved.current) {
        reportSaved.current = true;
        const table = game.resultsTable();
        void saveReport({
          id: uid(), quizId: game.quiz.id, quizTitle: game.quiz.title, date: Date.now(),
          players: table.map(({ name, avatar, score, correct, team }) => ({ name, avatar, score, correct, team })),
          questions: s.order.map((qid) => {
            const qq = game.qs[qid];
            const recs = Object.values(s.answers[qid] ?? {});
            return { title: qq.title, type: qq.type, scored: isScored(qq), answers: recs.length, successRate: isScored(qq) && qq.type !== 'draw' && qq.type !== 'blindbuzz' && recs.length ? recs.filter((r) => (r.f ?? 0) >= 0.999).length / recs.length : null };
          }),
          table: table.map((r) => ({ name: r.name, perQ: r.perQ })),
        });
      }
    }
  }, [s.phase, s.idx, game, s.order, s.answers]);

  useEffect(() => { setShowAnswer(false); }, [s.idx]);

  // ---- lecture des vidéos / blind test ----
  const [userPaused, setUserPaused] = useState(false);
  const [restartKey, setRestartKey] = useState(0);
  const [showVideo, setShowVideo] = useState(false);
  useEffect(() => { setUserPaused(false); setShowVideo(false); }, [s.idx]);

  // ---- lecture à voix haute : une fois quand la question s'affiche ----
  const spokenIdx = useRef(-1);
  useEffect(() => {
    if ((s.phase === 'ready' || s.phase === 'question') && q?.speech && spokenIdx.current !== s.idx && sound) {
      spokenIdx.current = s.idx;
      speak(q.speech.text, q.speech.lang);
    }
    if (s.phase !== 'ready' && s.phase !== 'question') stopSpeaking();
  }, [s.phase, s.idx, q, sound]);
  useEffect(() => () => stopSpeaking(), []);
  const hasVideo = q?.media?.kind === 'video';
  const buzzing = q?.type === 'buzzer' && (s.buzz.queue.length > 0 || !!s.buzz.winner);
  // pause : bouton de l'animateur, pause de la partie, ou quelqu'un a buzzé (reprend si sa réponse est fausse)
  const mediaPaused = hasVideo ? userPaused || s.pausedLeft !== undefined || buzzing : undefined;
  const mediaControl = { paused: mediaPaused, restartKey, reveal: showVideo };
  // musique personnalisée de la question : de la question jusqu'au classement ; même musique à la suite = elle continue
  const slideMusic = q?.music && ['ready', 'question', 'reveal', 'leaderboard'].includes(s.phase) ? q.music : undefined;

  // ---- blind test YouTube : un seul lecteur, préchargé avant la question ----
  const isBlind = (x?: Question) => !!x && x.media?.kind === 'video' && !!x.media.audioOnly && !!youtubeId(x.media.src);
  const nextQ = s.idx + 1 < s.order.length ? game.qs[s.order[s.idx + 1]] : undefined;
  // musique de la question suivante préchargée (sans jouer) pour démarrer pile au lancement
  const upcomingMusic = s.phase !== 'podium' ? nextQ?.music : undefined;
  const musicPlayers: { m: NonNullable<Question['music']>; active: boolean }[] = [];
  if (slideMusic) musicPlayers.push({ m: slideMusic, active: true });
  if (upcomingMusic && !sameMusic(upcomingMusic, slideMusic)) musicPlayers.push({ m: upcomingMusic, active: false });
  const blindQ = isBlind(q) && (s.phase === 'ready' || s.phase === 'question' || s.phase === 'reveal') ? q
    : (s.phase === 'lobby' || s.phase === 'reveal' || s.phase === 'leaderboard' || (s.phase === 'question' && !isBlind(q))) && isBlind(nextQ) ? nextQ : undefined;
  const blindPlay = !!blindQ && blindQ === q && (s.phase === 'question' || (s.phase === 'reveal' && !!q?.media?.revealVideo));
  const [blindState, setBlindState] = useState<PlayState>('loading');
  useEffect(() => { setBlindState('loading'); }, [blindQ?.id]);
  const blindView = isBlind(q) && s.phase === 'question' ? { state: blindState, show: showVideo } : undefined;

  // jeu BlindBuzz en cours : ni le clavier ni un clic trop rapide ne doivent couper la partie
  // aperçu : l'éditeur ajoute des joueurs de test si cette question en demande plusieurs
  useEffect(() => { if (game.preview && window.parent !== window) window.parent.postMessage({ ouizzPreviewIdx: s.idx }, location.origin); }, [game, s.idx]);
  // un double appui ne doit pas sauter un écran
  const lastNext = useRef(0);
  const advance = () => { if (Date.now() - lastNext.current < 450) return; lastNext.current = Date.now(); game.next(); };
  const advanceRef = useRef(advance);
  advanceRef.current = advance;
  const bbPlaying = q?.type === 'blindbuzz' && s.phase === 'question' && !s.bb?.[q.id]?.lignes;
  const next = () => {
    if (bbPlaying && q.blindbuzz?.resume?.auto && !confirm(`Le jeu ${BB_SITE} n’est pas terminé. L’arrêter maintenant ? Tu pourras désigner le gagnant toi-même.`)) return;
    advance();
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement).tagName === 'INPUT') return;
      if (e.key === ' ' || e.key === 'ArrowRight' || e.key === 'Enter') { e.preventDefault(); if (!bbPlaying && !e.repeat) advanceRef.current(); }
      if (e.key === 'f') toggleFullscreen();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [game, bbPlaying]);

  const players = game.ranking();
  const online = players.filter((p) => game.isOnline(p));
  const total = q ? (s.sub === 'vote' ? Math.max(20, Math.round(q.time / 2)) : s.phase === 'ready' ? s.settings.readTime : questionTime(q)) * 1000 : 0;

  const nextLabel: Record<string, string> = {
    lobby: 'Commencer', ready: 'Afficher les réponses', question: q?.type === 'slide' ? 'Suivant' : q?.type === 'blindbuzz' ? (bbPlaying ? 'Arrêter le jeu' : 'Voir les gagnants') : s.sub === 'ideas' ? 'Passer au vote' : 'Révéler',
    reveal: 'Suivant', leaderboard: 'Question suivante', podium: '',
  };

  const controls = (
    <div className={`stage-bottom ${s.phase === 'question' && q?.type === 'blindbuzz' ? 'bb-bar' : ''}`}>
      <span className="chip" title="Connexion">{game.status === 'online' ? '🟢' : '🟠'} {s.local ? 'mode test' : 'en ligne'}</span>
      <span className="chip">Code {s.pin}</span>
      {s.phase !== 'lobby' && <button className="btn btn-sm" onClick={() => setQrOpen(true)} title="Réafficher le QR code pour (re)rejoindre la partie">📱 QR code</button>}
      <button className="btn btn-sm" onClick={toggleFullscreen} title="Plein écran (F)">⛶</button>
      <button className="btn btn-sm" onClick={() => { setSoundEnabled(!sound); setSound(!sound); }}>{sound ? '🔊' : '🔇'}</button>
      {s.phase === 'question' && hasVideo && (
        <>
          <button className="btn btn-sm" onClick={() => setUserPaused((x) => !x)}>{mediaPaused ? '▶ Son' : '⏸ Son'}</button>
          <button className="btn btn-sm" onClick={() => { setUserPaused(false); setRestartKey((k) => k + 1); }}>↺ Rejouer l’extrait</button>
          {q?.media?.audioOnly && <button className="btn btn-sm" onClick={() => setShowVideo((x) => !x)}>{showVideo ? '🙈 Cacher la vidéo' : '👁 Montrer la vidéo'}</button>}
        </>
      )}
      {(s.phase === 'question' || s.phase === 'ready') && q?.speech && <button className="btn btn-sm" onClick={() => speak(q.speech!.text, q.speech!.lang)}>🗣 Réécouter</button>}
      {(s.phase === 'question' || s.phase === 'ready') && q?.type !== 'slide' && !(q?.type === 'blindbuzz' && s.phase === 'question') && (
        <>
          {(s.endsAt > 0 || s.pausedLeft !== undefined) && <button className="btn btn-sm" onClick={() => game.togglePause()}>{s.pausedLeft !== undefined ? '▶ Reprendre' : '⏸ Pause'}</button>}
          <button className="btn btn-sm" onClick={() => game.addTime(10)}>+10 s</button>
        </>
      )}
      <span className="spacer" />
      {s.phase !== 'podium' && s.phase !== 'lobby' && !bbPlaying && <button className="btn btn-sm btn-ghost" onClick={() => { if (confirm('Terminer la partie maintenant et afficher le podium ?')) game.endGame(); }}>Terminer</button>}
      {s.phase !== 'podium' && (
        <button className={`btn btn-big ${bbPlaying ? '' : 'btn-primary'}`} onClick={next} disabled={s.phase === 'lobby' && !players.length}>
          {nextLabel[s.phase]} →
        </button>
      )}
    </div>
  );

  const inQuestion = s.phase === 'ready' || s.phase === 'question' || s.phase === 'reveal';
  const look = resolveLook(game.quiz.theme, game.quiz.style, inQuestion && q ? qlookOf(q) : undefined);
  const logo = look.logo ? <img src={look.logo} alt="" className="stage-logo" /> : null;

  return (
    <Styled look={look} attrs={{ 'data-phase': s.phase, 'data-qtype': q?.type }}>
      <ReactionsLayer items={reactions} />
      {musicPlayers.map((x) => <SlideMusicPlayer key={musicKey(x.m)} music={x.m} active={x.active && sound} />)}
      {blindQ?.media && <BlindPlayer key={blindQ.id} media={blindQ.media} play={blindPlay} paused={s.phase === 'question' ? !!mediaPaused : false} restartKey={blindQ === q ? restartKey : 0} onState={setBlindState} />}
      {qrOpen && (
        <Modal onClose={() => setQrOpen(false)}>
          <div className="col center" style={{ alignItems: 'center', gap: 12 }}>
            <h2 style={{ margin: 0 }}>Rejoindre la partie</h2>
            <QR text={joinUrl} size={300} />
            <div className="pin" style={{ fontSize: '2.6em', fontWeight: 900, letterSpacing: '.08em' }}>{s.pin}</div>
            <div className="muted">Scanne le QR code, ou va sur <b>{appUrl().replace(/^https?:\/\//, '')}</b> et tape le code.<br />Un joueur déconnecté reprend sa partie en remettant le même pseudo.</div>
            <button className="btn btn-primary" onClick={() => setQrOpen(false)}>Fermer</button>
          </div>
        </Modal>
      )}
      <div ref={stageRef} key={`${s.phase}:${s.idx}:${s.sub ?? ''}`} className={`stage tr-${look.transition}`}>
        {s.phase === 'lobby' && (
          <>
            <div className="stage-top">
              {logo ?? <span className="logo">Ou<b>izz</b></span>}
              <span className="spacer" />
              <button className="btn btn-sm btn-ghost" onClick={onQuit}>Quitter</button>
            </div>
            <div className="row" style={{ justifyContent: 'center', gap: 30 }}>
              <div className="pin-box anim-pop">
                <div>
                  <div className="muted">Va sur <b>{appUrl().replace(/^https?:\/\//, '')}</b> ou scanne le QR code</div>
                  <div className="muted">Code de la partie :</div>
                  <div className="pin">{s.pin.slice(0, 3)} {s.pin.slice(3)}</div>
                </div>
                <QR text={joinUrl} size={210} />
              </div>
            </div>
            <h1 className="center">{game.quiz.title}</h1>
            {look.style.lobbyMessage && <div className="center anim-fade" style={{ fontSize: '1.3em', whiteSpace: 'pre-wrap' }}>{look.style.lobbyMessage}</div>}
            <div className="center" style={{ fontSize: '1.4em', fontWeight: 800 }}>{players.length} joueur{players.length > 1 ? 's' : ''} {players.length === 0 && <span className="muted">— en attente…</span>}</div>
            <div className="players">
              {players.map((p) => (
                <div key={p.pid} className={`player-chip anim-pop ${game.isOnline(p) ? '' : 'off'}`} title="Cliquer pour retirer ce joueur"
                  style={p.team !== undefined ? { borderColor: game.teamScores().find((t) => t.id === p.team)?.color, borderWidth: 3 } : undefined}
                  onClick={() => { if (confirm(`Retirer ${p.name} de la partie ?`)) game.kick(p.pid); }}>
                  <span className="av">{p.avatar}</span>{p.name}
                </div>
              ))}
            </div>
            <div className="spacer" />
            {s.local && <div className="center small muted">Mode test : ouvre <a href={joinUrl} target="_blank" rel="noreferrer">ce lien</a> dans d’autres onglets pour simuler des joueurs.</div>}
            {controls}
          </>
        )}

        {s.phase === 'ready' && q && (
          <>
            <div className="stage-top">{logo}<span className="chip">Question {s.idx + 1}/{s.order.length}</span><span className="spacer" />{q.points === 2 && <span className="badge">Points doublés ×2</span>}</div>
            <div className="stage-body col" style={{ flexDirection: 'column' }}>
              <div className="anim-pop" style={{ fontSize: '4em' }}>{q.blindbuzz?.resume?.emoji ?? QT[q.type].icon}</div>
              <div className="chip anim-slide" style={{ fontSize: '1.2em' }}>{QT[q.type].label}</div>
              <div className="stage-title anim-slide d2" style={{ maxWidth: 1100 }}><QTitle title={q.title} minigame={q.minigame} /></div>
              <Timer endsAt={s.endsAt} total={total} paused={s.pausedLeft} size={80} />
            </div>
            {controls}
          </>
        )}

        {s.phase === 'question' && q?.type === 'blindbuzz' && <div className="bb-stage"><BBStage game={game} q={q} sound={sound} />{controls}</div>}

        {s.phase === 'question' && q && pq && q.type !== 'blindbuzz' && (
          <>
            <div className="stage-top">
              {logo}
              <span className="chip">{q.type === 'slide' ? 'Diapositive' : `Question ${s.idx + 1}/${s.order.length}`}</span>
              {q.type !== 'slide' && <span className="chip">{QT[q.type].icon} {QT[q.type].label}{s.sub === 'vote' ? ' — vote' : ''}</span>}
              {q.points === 2 && <span className="badge">×2</span>}
              <span className="spacer" />
              {q.type !== 'slide' && q.type !== 'buzzer' && <div className="counter"><b>{Object.keys(game.currentAnswers).length}</b>réponse{Object.keys(game.currentAnswers).length > 1 ? 's' : ''} / {online.length}</div>}
              {(s.endsAt > 0 || s.pausedLeft !== undefined) && <Timer endsAt={s.endsAt} total={total} paused={s.pausedLeft} />}
            </div>
            {(q.title || q.type !== 'slide') && <div className="stage-title anim-down"><QTitle title={q.title} minigame={q.minigame} /></div>}
            <div className={`stage-body layout-${look.layout}`}>
              <StageMedia q={q} control={mediaControl} blind={blindView} />
              {q.type === 'slide' && q.body && <div className="card anim-slide" style={{ fontSize: '1.5em', whiteSpace: 'pre-wrap', maxWidth: 1100 }}><Rich text={q.body} /></div>}
              {q.type === 'buzzer' ? (
                <BuzzPanel game={game} showAnswer={showAnswer} onToggle={() => setShowAnswer((x) => !x)} />
              ) : ['poll', 'wordcloud', 'open', 'scale', 'ranking', 'points100'].includes(q.type) && Object.keys(game.currentAnswers).length > 0 ? (
                <Results game={game} q={q} pq={pq} reveal={false} />
              ) : q.type === 'brainstorm' ? (
                s.sub === 'vote' ? <Results game={game} q={q} pq={pq} reveal={false} /> : <div className="big-emoji">💡 {Object.keys(game.currentAnswers).length}</div>
              ) : q.type === 'draw' ? (
                <div className="big-emoji anim-pulse">🎨</div>
              ) : (
                q.type === 'minigame' ? <MinigameStage game={game} q={q} /> : <StageAnswers q={q} pq={pq} />
              )}
            </div>
            {controls}
          </>
        )}

        {s.phase === 'reveal' && q && pq && (
          <>
            <div className="stage-top">
              {logo}
              <span className="chip">Question {s.idx + 1}/{s.order.length}</span>
              <span className="chip">{QT[q.type].icon} {QT[q.type].label}</span>
              {s.settings.showFastest !== false && <FastestChip game={game} />}
              <span className="spacer" />
              {q.type !== 'blindbuzz' && <div className="counter"><b>{Object.keys(game.answersFor(q.id)).length}</b>réponses</div>}
            </div>
            <div className="stage-title"><QTitle title={q.title} minigame={q.minigame} /></div>
            <div className="stage-body" style={{ flexDirection: 'column' }}>
              {q.media?.kind === 'video' && q.media.audioOnly && q.media.revealVideo && (isBlind(q) ? <div className="blind-slot" data-blind-slot /> : <MediaView media={{ ...q.media, audioOnly: false }} />)}
              {q.revealImage ? (
                <div className="reveal-split">
                  <div className="reveal-split-main"><Results game={game} q={q} pq={pq} reveal /></div>
                  <img className="reveal-image anim-pop" src={q.revealImage} alt="" />
                </div>
              ) : <Results game={game} q={q} pq={pq} reveal />}
              {q.note && <div className="card anim-slide" style={{ maxWidth: 900 }}>💡 {q.note}</div>}
            </div>
            {controls}
          </>
        )}

        {s.phase === 'leaderboard' && (
          <>
            <div className="stage-top"><h1>Classement</h1><span className="spacer" /><span className="chip">après {s.idx + 1} question{s.idx ? 's' : ''}</span></div>
            <div className="stage-body" style={{ flexDirection: 'column', justifyContent: 'flex-start' }}>
              {s.settings.teams > 0 && <TeamBoard game={game} />}
              <Leaderboard game={game} />
            </div>
            {controls}
          </>
        )}

        {s.phase === 'podium' && <Podium game={game} onQuit={onQuit} />}
      </div>
    </Styled>
  );
}

function toggleFullscreen() {
  if (document.fullscreenElement) void document.exitFullscreen();
  else void document.documentElement.requestFullscreen?.().catch(() => {});
}

function BuzzPanel({ game, showAnswer, onToggle }: { game: HostGame; showAnswer: boolean; onToggle: () => void }) {
  const b = game.s.buzz;
  const q = game.question!;
  const first = b.queue[0] ? game.s.players[b.queue[0]] : null;
  return (
    <div className="col" style={{ alignItems: 'center', gap: 16 }}>
      {first ? (
        <div className="card center anim-pop" style={{ minWidth: 340 }}>
          <div style={{ fontSize: '4em' }}>{first.avatar}</div>
          <h2>{first.name} a buzzé !</h2>
          <div className="row" style={{ justifyContent: 'center', marginTop: 12 }}>
            <button className="btn btn-big" style={{ background: '#20b486', color: '#fff' }} onClick={() => { play('correct'); game.judgeBuzz(true); }}>✔ Bonne réponse</button>
            <button className="btn btn-big" style={{ background: '#e03131', color: '#fff' }} onClick={() => { play('wrong'); game.judgeBuzz(false); }}>✘ Mauvaise</button>
          </div>
        </div>
      ) : <div className="big-emoji anim-pulse">🔔</div>}
      {b.queue.length > 1 && <div className="muted">Ensuite : {b.queue.slice(1).map((pid) => game.s.players[pid]?.name).join(', ')}</div>}
      {b.locked.length > 0 && <div className="muted small">Éliminés : {b.locked.map((pid) => game.s.players[pid]?.name).join(', ')}</div>}
      {q.buzzAnswer && <button className="btn btn-sm btn-ghost" onClick={onToggle}>{showAnswer ? `Réponse : ${q.buzzAnswer}` : '👁 Voir la réponse (pour toi)'}</button>}
    </div>
  );
}

const secs = (ms: number) => `${(ms / 1000).toFixed(1).replace('.', ',')} s`;

/** « ⚡ Plus rapide : Léa · 2,4 s » — premier à avoir donné la bonne réponse. */
function FastestChip({ game }: { game: HostGame }) {
  const f = game.fastestCorrect();
  if (!f) return null;
  return <span className="chip anim-pop" style={{ background: '#ffd23f', color: '#1b2433', fontWeight: 800 }}>⚡ Plus rapide : {f.player.avatar} {f.player.name} · {secs(f.at)}</span>;
}

function Leaderboard({ game }: { game: HostGame }) {
  const all = game.ranking();
  const list = all.slice(0, 10);
  // derniers : tous ceux à égalité avec le dernier (rien si tout le monde est à égalité)
  const lastScore = all.length >= 2 ? all[all.length - 1].score : null;
  const lasts = lastScore === null ? [] : all.filter((p) => p.score === lastScore);
  const last = lasts.length && lasts.length < all.length ? lasts : null;
  const names = (ps: typeof all) => ps.map((p) => `${p.avatar} ${p.name}`).join(', ').replace(/, ([^,]*)$/, ' et $1');
  const fast = game.s.settings.showFastest !== false ? game.fastestCorrect() : null;
  return (
    <>
    {fast && (
      <div className="card center anim-pop" style={{ marginBottom: 12, background: '#ffd23f', color: '#1b2433', fontWeight: 800, fontSize: '1.15em' }}>
        ⚡ Premier à trouver la bonne réponse : {fast.player.avatar} {fast.player.name} <span style={{ fontWeight: 600 }}>en {secs(fast.at)}</span>
      </div>
    )}
    <div className="lb">
      {list.map((p, i) => (
        <div key={p.pid} className="lb-row anim-slide" style={{ animationDelay: `${i * 0.07}s`, background: i === 0 ? 'var(--accent)' : undefined, color: i === 0 ? '#fff' : undefined }}>
          <span className="rank" style={i === 0 ? { color: '#fff' } : undefined}>{i + 1}</span>
          <span style={{ fontSize: '1.3em' }}>{p.avatar}</span>
          <span className="grow">{p.name} {p.streak >= 2 && <span className="small">🔥{p.streak}</span>}</span>
          {p.lastGain > 0 && <span className="gain" style={i === 0 ? { color: '#fff' } : undefined}>+{p.lastGain}</span>}
          {p.prevRank > i + 1 && <span className="small">▲{p.prevRank - (i + 1)}</span>}
          <span>{p.score}</span>
        </div>
      ))}
    </div>
    {last && game.s.settings.showLast !== false && (
      <div className="card center anim-slide" style={{ marginTop: 14, animationDelay: `${list.length * 0.07 + 0.2}s`, fontSize: '1.15em' }}>
        🐢 {last.length > 1 ? 'Les derniers, actuellement, ce sont' : 'Le dernier, actuellement, c’est'} <b>{names(last)}</b> avec <b>{lastScore} point{(lastScore ?? 0) > 1 ? 's' : ''}</b>
      </div>
    )}
    </>
  );
}

function TeamBoard({ game }: { game: HostGame }) {
  const teams = game.teamScores();
  return (
    <div className="row" style={{ justifyContent: 'center', marginBottom: 10 }}>
      {teams.map((t, i) => (
        <div key={t.id} className="card center anim-pop" style={{ borderTop: `6px solid ${t.color}`, minWidth: 160 }}>
          <div className="muted small">{i + 1}{i ? 'e' : 're'} · {t.members} joueur{t.members > 1 ? 's' : ''}</div>
          <div style={{ fontWeight: 900, fontSize: '1.4em', color: t.color }}>{t.name}</div>
          <div style={{ fontWeight: 800 }}>{t.score} pts</div>
        </div>
      ))}
    </div>
  );
}

function Podium({ game, onQuit }: { game: HostGame; onQuit: () => void }) {
  const [table, setTable] = useState(false);
  const r = game.ranking();
  const order = [r[1], r[0], r[2]];
  const heights = ['32vh', '42vh', '24vh'];
  const exportCsv = () => {
    const rows = game.resultsTable();
    const head = ['Rang', 'Joueur', 'Score', 'Bonnes réponses', ...game.s.order.map((qid, i) => `Q${i + 1} ${game.qs[qid].title.replace(/[;\n]/g, ' ')}`)];
    const lines = rows.map((x, i) => [i + 1, x.name, x.score, x.correct, ...x.perQ.map((v) => (v === null ? '' : v))].join(';'));
    download(`resultats-${game.quiz.title || 'quiz'}.csv`, '﻿' + [head.join(';'), ...lines].join('\n'), 'text/csv');
  };
  return (
    <>
      {game.quiz.style?.confettiOnPodium !== false && <Confetti />}
      <div className="stage-top"><h1>🏆 {game.quiz.title}</h1><span className="spacer" />
        <button className="btn btn-sm" onClick={() => setTable((x) => !x)}>{table ? 'Podium' : 'Tous les résultats'}</button>
        <button className="btn btn-sm" onClick={exportCsv}>Exporter (Excel/CSV)</button>
        <button className="btn btn-sm" onClick={onQuit}>Terminer</button>
      </div>
      {game.s.settings.teams > 0 && <TeamBoard game={game} />}
      {game.quiz.style?.endMessage && <div className="center anim-slide" style={{ fontSize: '1.4em', fontWeight: 700, whiteSpace: 'pre-wrap' }}>{game.quiz.style.endMessage}</div>}
      {!table ? (
        <div className="stage-body" style={{ alignItems: 'flex-end' }}>
          <div className="podium">
            {order.map((p, i) => p ? (
              <div key={p.pid} className="step anim-rise" style={{ height: heights[i], animationDelay: `${[0.8, 1.6, 0][i]}s`, borderTop: `8px solid ${['#adb5bd', '#f4b400', '#cd7f32'][i]}` }}>
                <div className="av anim-pop" style={{ animationDelay: `${[1.2, 2, 0.4][i]}s` }}>{p.avatar}</div>
                <div style={{ fontSize: '1.4em' }}>{p.name}</div>
                <div className="muted">{p.score} pts</div>
                <div style={{ fontSize: '2.5em', marginTop: 'auto' }}>{['🥈', '🥇', '🥉'][i]}</div>
              </div>
            ) : <div key={i} style={{ width: 'min(200px, 28vw)' }} />)}
          </div>
        </div>
      ) : (
        <div className="card" style={{ overflow: 'auto' }}>
          <table className="results">
            <thead><tr><th>#</th><th>Joueur</th><th>Score</th><th>Bonnes</th>{game.s.order.map((qid, i) => <th key={qid} title={game.qs[qid].title}>Q{i + 1}</th>)}</tr></thead>
            <tbody>
              {game.resultsTable().map((x, i) => (
                <tr key={x.pid}><td>{i + 1}</td><td>{x.avatar} {x.name}</td><td><b>{x.score}</b></td><td>{x.correct}</td>{x.perQ.map((v, k) => <td key={k}>{v === null ? '–' : v}</td>)}</tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
