// « Tester les mini-jeux » (#/jeux) : jouer seul à n'importe quel mini-jeu, sans créer de partie.
// Sur un grand écran : QR code + liste. Sur un téléphone : la liste seulement. #/jeux/<id> = un jeu (règles, partie, score, rejouer).
// La mise en page de la partie est celle du téléphone d'un joueur (Player.tsx), pour tester dans les vraies conditions.
import { useCallback, useEffect, useRef, useState } from 'react';
import { appUrl, go, QR } from '../components/common';
import { MINIGAMES, questionTime, type MinigameDef } from '../minigames';
import { QTitle } from '../minigames/Title';
import { play } from '../sfx';
import { themeStyle } from '../themes';
import { PhoneTimer } from './Player';

const bestKey = (id: string) => `ouizz.test.${id}`;
const readBest = (id: string): number | null => { try { const v = localStorage.getItem(bestKey(id)); return v === null ? null : Number(v); } catch { return null; } };
const saveBest = (id: string, v: number) => { try { localStorage.setItem(bestKey(id), String(v)); } catch { /* navigation privée */ } };
/** « 67 » est aussi l'unité d'un jeu : « 6 × 67 » plutôt que « 6 67 ». */
const points = (d: MinigameDef, v: number) => `${v} ${d.unit === '67' ? '× 67' : d.unit}`;
const duration = (d: MinigameDef) => (d.endless ? 'Sans limite de temps' : `${d.time} s`);

export function TestGamesPage({ id }: { id?: string }) {
  const def = MINIGAMES.find((m) => m.id === id);
  return <div className="app" style={themeStyle('craie')}>{def ? <OneGame key={def.id} def={def} /> : <List />}</div>;
}

function Scan({ path, text }: { path: string; text: string }) {
  return (
    <div className="card center col test-qr">
      <b>{text}</b>
      <QR text={`${appUrl()}#${path}`} size={220} />
      <span className="small muted">Ouvre l’appareil photo du téléphone et vise le QR code.</span>
    </div>
  );
}

function List() {
  return (
    <>
      <div className="toolbar">
        <button className="btn btn-sm" onClick={() => go('/')}>← Accueil</button>
        <h2 style={{ fontSize: '1.2em' }}>Tester les mini-jeux</h2>
      </div>
      <div className="page test-page">
        <Scan path="/jeux" text="Joue sur ton téléphone" />
        <div className="test-list">
          {MINIGAMES.map((m) => {
            const best = readBest(m.id);
            return (
              <button key={m.id} className="card test-item" onClick={() => go(`/jeux/${m.id}`)}>
                <span className="test-icon">{m.icon}</span>
                <span className="grow"><b>{m.titleParts?.[0] ?? m.name}</b><span className="small muted">{duration(m)}{best !== null && ` · record : ${points(m, best)}`}</span></span>
                <span aria-hidden className="muted">›</span>
              </button>
            );
          })}
        </div>
      </div>
    </>
  );
}

function OneGame({ def }: { def: MinigameDef }) {
  const [run, setRun] = useState<{ n: number; endsAt: number } | null>(null);
  const [result, setResult] = useState<{ score: number; record: boolean } | null>(null);
  const [best, setBest] = useState(() => readBest(def.id));
  const sent = useRef(0);
  const secs = questionTime({ type: 'minigame', time: def.time, minigame: def.id });
  useEffect(() => { def.preload?.().catch(() => { /* le jeu réessaiera */ }); }, [def]);
  const start = () => { play('start'); setResult(null); setRun((r) => ({ n: (r?.n ?? 0) + 1, endsAt: def.endless ? Infinity : Date.now() + secs * 1000 })); window.scrollTo(0, 0); };
  const finish = useCallback((n: number, raw: number) => {
    if (sent.current === n) return; // un seul score par partie
    sent.current = n;
    const score = Math.max(0, Math.round(raw)), old = readBest(def.id), record = score > 0 && (old === null || score > old);
    if (record || old === null) { saveBest(def.id, Math.max(score, old ?? 0)); setBest(Math.max(score, old ?? 0)); }
    setResult({ score, record });
  }, [def]);
  const n = run?.n ?? 0;
  const onFinish = useCallback((score: number) => finish(n, score), [finish, n]);
  const playing = run && !result;

  return (
    <div className="phone test-one">
      <div className="phone-top">
        <button className="btn btn-sm" onClick={() => go('/jeux')}>← Jeux</button>
        <span className="grow" />
        {best !== null && <span className="chip">Record : {points(def, best)}</span>}
      </div>
      {playing && !def.endless && <PhoneTimer endsAt={run.endsAt} total={secs * 1000} />}
      <div className="card center" style={{ fontWeight: 800, fontSize: '1.15em', padding: 12 }}><QTitle title={def.name} minigame={def.id} /></div>
      <div className="phone-main">
        {playing && <def.Component key={run.n} endsAt={run.endsAt} onFinish={onFinish} />}
        {!run && (
          <div className="col center anim-pop" style={{ alignItems: 'center', gap: 16 }}>
            <div className="big-emoji">{def.icon}</div>
            <p style={{ margin: 0, fontSize: '1.1em' }}>{def.howTo}</p>
            <div className="muted small">{duration(def)}</div>
            <button className="btn btn-primary btn-big" style={{ width: '100%' }} onClick={start}>Jouer</button>
            <Scan path={`/jeux/${def.id}`} text="Ou joue à ce jeu sur ton téléphone" />
          </div>
        )}
        {result && (
          <div className="col center anim-pop" style={{ alignItems: 'center', gap: 14 }}>
            <div className="big-emoji">{result.record ? '🏆' : def.icon}</div>
            <div style={{ fontSize: '2.6em', fontWeight: 900, lineHeight: 1.1 }}>{points(def, result.score)}</div>
            {result.record && <b>Nouveau record sur cet appareil !</b>}
            <button className="btn btn-primary btn-big" style={{ width: '100%' }} onClick={start}>Rejouer</button>
            <button className="btn" style={{ width: '100%' }} onClick={() => go('/jeux')}>Choisir un autre jeu</button>
          </div>
        )}
      </div>
    </div>
  );
}
