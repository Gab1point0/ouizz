// Les cadres BlindBuzz : choix du jeu (éditeur), partie (grand écran), manette (téléphone), et l'écran des gagnants.
import { useEffect, useMemo, useRef, useState } from 'react';
import { BB_SCORES, BB_SITE, bbUrl, readLines, readResume, type BBPlayer, type BBResume, type BBRole, type BBSlide, type FromBB, type ToBB } from '../blindbuzz';
import type { HostGame, HostPlayer } from '../game/host';
import { isScored } from '../qtypes';
import type { Question } from '../types';
import { useLatest } from './common';

/** Le cadre lui-même. On n'écoute que lui, et on ne parle qu'à BlindBuzz. */
function BBFrame({ role, init, onMessage, frame }: { role: BBRole; init: () => ToBB; onMessage?: (m: FromBB) => void; frame?: React.RefObject<HTMLIFrameElement | null> }) {
  const own = useRef<HTMLIFrameElement>(null);
  const ref = frame ?? own;
  const [late, setLate] = useState(false);
  const cb = useLatest({ init, onMessage });
  useEffect(() => {
    const origin = new URL(bbUrl()).origin;
    const t = setTimeout(() => setLate(true), 12000);
    const on = (e: MessageEvent) => {
      if (!ref.current || e.source !== ref.current.contentWindow || e.origin !== origin) return;
      const m = e.data as ({ app?: string } & FromBB) | null;
      if (m?.app !== 'blindbuzz') return;
      if (m.t !== 'pret') { cb.current.onMessage?.(m); return; }
      if (m.role !== role) return;
      clearTimeout(t);
      setLate(false);
      ref.current.contentWindow?.postMessage({ app: 'ouizz', ...cb.current.init() }, origin);
      if (role === 'partie') ref.current.focus(); // les raccourcis du clavier vont au jeu
    };
    window.addEventListener('message', on);
    return () => { window.removeEventListener('message', on); clearTimeout(t); };
  }, [role, cb, ref]);
  return (
    <>
      {late && <div className="bb-late">{BB_SITE} met du temps à s’ouvrir. Vérifie la connexion Internet, ou recharge la page.</div>}
      <iframe ref={ref} className="bb-frame" title={BB_SITE} src={`${bbUrl()}#/integre/${role}`} allow="autoplay; fullscreen; screen-wake-lock; clipboard-write" />
    </>
  );
}

// ---------- éditeur ----------
export function BBEditor({ q, setQ }: { q: Question; setQ: (fn: (q: Question) => Question) => void }) {
  const [open, setOpen] = useState(false);
  const bb: BBSlide = q.blindbuzz ?? { score: 'premier' };
  const r = bb.resume;
  const set = (p: Partial<BBSlide>, title?: string) => setQ((x) => ({ ...x, title: title ?? x.title, blindbuzz: { ...(x.blindbuzz ?? { score: 'premier' }), ...p } }));
  const chosen = (config: unknown, resume: BBResume) => {
    // le titre suit le jeu choisi, sauf si on en a écrit un à la main
    set({ config, resume }, !q.title.trim() || q.title === r?.titre ? resume.titre : undefined);
    setOpen(false);
  };
  return (
    <div className="card col">
      <div className="small muted">Une vraie partie de {BB_SITE} se joue dans cette diapo : blind test, quiz, dessin, mime… Les téléphones y entrent tout seuls, et le gagnant marque des points dans le quiz.</div>
      {r ? (
        <div className="bb-card">
          <span className="bb-card-emoji">{r.emoji}</span>
          <div className="grow">
            <b>{r.titre}</b>
            <div className="small muted">{[...(r.jeu !== r.titre ? [r.jeu] : []), ...r.details, ...(r.min > 1 ? [`${r.min} joueurs minimum`] : [])].join(' · ')}</div>
          </div>
          <button className="btn btn-primary" onClick={() => setOpen(true)}>✏️ Changer</button>
        </div>
      ) : <button className="btn btn-primary btn-big" style={{ alignSelf: 'flex-start' }} onClick={() => setOpen(true)}>🎮 Choisir le jeu</button>}
      <div className="small" style={{ fontWeight: 700, marginTop: 4 }}>À la fin du jeu, qui gagne des points dans le quiz ?</div>
      <div className="type-grid">
        {BB_SCORES.map((s) => (
          <button key={s.id} className={`type-btn ${bb.score === s.id ? 'active' : ''}`} onClick={() => set({ score: s.id })}>
            <span><b>{s.label}</b><br /><span className="muted">{s.help}</span></span>
          </button>
        ))}
      </div>
      {r && !r.auto && <div className="small muted">🍻 Ce jeu ne compte pas les points : à la fin, c’est toi qui désignes le gagnant sur le grand écran.</div>}
      {open && (
        <div className="bb-modal">
          <div className="preview-bar"><b>🎮 Choisir un jeu {BB_SITE}</b><span className="spacer" /><button className="btn btn-sm" onClick={() => setOpen(false)}>✕ Fermer</button></div>
          <BBFrame role="choix" init={() => ({ t: 'init', role: 'choix', config: bb.config })} onMessage={(m) => {
            if (m.t !== 'choix') return;
            const resume = readResume(m.resume);
            if (resume) chosen(m.config, resume);
          }} />
        </div>
      )}
    </div>
  );
}

// ---------- grand écran ----------
const toBB = (game: HostGame) => (p: HostPlayer): BBPlayer => ({ pid: p.pid, name: p.name, emoji: p.avatar, on: game.isOnline(p) });

export function BBStage({ game, q, sound }: { game: HostGame; q: Question; sound: boolean }) {
  const frame = useRef<HTMLIFrameElement>(null);
  const g = game.s.bb?.[q.id];
  // page de l'animateur rechargée après la fin du jeu : le classement est déjà là, on ne relance rien
  const [over] = useState(() => !!g?.lignes);
  const send = (m: ToBB) => frame.current?.contentWindow?.postMessage({ app: 'ouizz', ...m }, new URL(bbUrl()).origin);
  const joueurs = game.activePlayers.map(toBB(game));
  const key = JSON.stringify(joueurs);
  useEffect(() => { send({ t: 'joueurs', joueurs: JSON.parse(key) as BBPlayer[] }); }, [key]);
  // bouton 🔇 du quiz (au départ, seul l'aperçu est muet : l'option « Sons » ne concerne que les bruitages d'Ouizz)
  const first = useRef(true);
  useEffect(() => { if (first.current) { first.current = false; return; } send({ t: 'son', coupe: !sound }); }, [sound]);
  if (!g) return null;
  if (over) return <div className="stage-body col" style={{ flexDirection: 'column' }}><div className="big-emoji">🏁</div><h2>La partie est terminée</h2><div className="muted">Clique sur « Voir les gagnants ».</div></div>;
  return (
    <BBFrame role="partie" frame={frame}
      init={() => ({ t: 'init', role: 'partie', config: q.blindbuzz?.config, pin: g.pin, local: game.s.local, cle: g.cle, joueurs, muet: game.preview && !sound })}
      onMessage={(m) => {
        if (m.t === 'fin') game.setBlindbuzzLines(m.cle, readLines(m.lignes));
        if (m.t === 'suite') game.endBlindbuzz(m.cle);
      }} />
  );
}

const MEDALS = ['🥇', '🥈', '🥉'];
/** Révélation : le classement du jeu et les points gagnés dans le quiz, ou le choix du gagnant à la main. */
export function BBResults({ game, q }: { game: HostGame; q: Question }) {
  const g = game.s.bb?.[q.id];
  const recs = game.answersFor(q.id);
  const byHand = !g?.lignes || !!g.main;
  const rang = useMemo(() => new Map((g?.lignes ?? []).map((l) => [l.pid, l])), [g?.lignes]);
  const players = game.activePlayers.slice().sort((a, b) => (rang.get(a.pid)?.rang ?? 99) - (rang.get(b.pid)?.rang ?? 99) || a.joinedAt - b.joinedAt);
  const medals = (q.blindbuzz?.score ?? 'premier') === 'premier' ? 1 : 3;
  if (byHand && game.s.phase === 'reveal') {
    return (
      <div className="col" style={{ alignItems: 'center', gap: 14, width: 'min(900px, 100%)' }}>
        <div className="chip" style={{ fontSize: '1.2em' }}>{isScored(q) ? (medals === 1 ? 'Qui a gagné ? Clique sur 👑 (plusieurs si égalité)' : 'Donne les médailles du jeu') : 'Partie terminée !'}</div>
        <div className="col mg-scores" style={{ width: '100%', gap: 8 }}>
          {players.map((p) => {
            const mine = g?.lignes?.find((l) => l.pid === p.pid)?.rang;
            return (
              <div key={p.pid} className="bb-row">
                <b className="grow">{p.avatar} {p.name}</b>
                {(recs[p.pid]?.g ?? 0) > 0 && <b>+{recs[p.pid].g}</b>}
                {isScored(q) && Array.from({ length: medals }, (_, i) => (
                  <button key={i} className={`btn btn-sm ${mine === i + 1 ? 'btn-primary' : ''}`} style={{ fontSize: '1.2em', opacity: mine === i + 1 ? 1 : 0.55 }} onClick={() => game.setBlindbuzzRank(p.pid, i + 1)}>{medals === 1 ? '👑' : MEDALS[i]}</button>
                ))}
              </div>
            );
          })}
        </div>
      </div>
    );
  }
  const list = players.filter((p) => rang.has(p.pid));
  if (!list.length) return <div className="center muted" style={{ fontSize: '1.4em' }}>Personne n’a joué…</div>;
  return (
    <div className="col mg-scores" style={{ width: 'min(900px, 100%)', gap: 8 }}>
      {!list.some((p) => (recs[p.pid]?.g ?? 0) > 0) && isScored(q) && <div className="center muted" style={{ fontSize: '1.2em' }}>Personne n’a marqué : pas de gagnant cette fois.</div>}
      {list.map((p, i) => {
        const l = rang.get(p.pid)!;
        return (
          <div key={p.pid} className={`bb-row anim-slide d${Math.min(i + 1, 8)}`}>
            <span className="rank">{l.rang === 1 ? '👑' : l.rang}</span>
            <b className="grow">{p.avatar} {p.name}</b>
            {l.score !== undefined && <span className="muted">{l.score} pt{Math.abs(l.score) > 1 ? 's' : ''} au jeu</span>}
            {(recs[p.pid]?.g ?? 0) > 0 && <b className="bb-gain">+{recs[p.pid].g}</b>}
          </div>
        );
      })}
    </div>
  );
}

// ---------- téléphone ----------
export function BBPhone({ pin, local, me }: { pin: string; local: boolean; me: BBPlayer }) {
  return <div className="bb-phone"><BBFrame role="tel" init={() => ({ t: 'init', role: 'tel', pin, local, moi: me })} /></div>;
}
