// « Clint's Dating Sim » : des gens apparaissent n'importe où à l'écran pendant un court instant.
// Il faut toucher UNIQUEMENT les petits adultes (proportions d'adulte, juste plus petits) :
// les hommes portent une casquette, les femmes une robe ou une jupe.
// Pièges : les grands (sans casquette, femmes en pantalon) et les personnes âgées. Bonne cible +1, piège −1 (jamais sous 0).
// À la moitié du temps, la daronne de Clint débarque au milieu : plus personne n'apparaît tant qu'on ne l'a pas
// fait fuir en la touchant MOM_HITS fois rapidement (sans toucher pendant 0,7 s, le compteur redescend).
import { useEffect, useRef, useState } from 'react';
import type { MinigameProps } from './index';

import { COUNTDOWN } from './countdown';
const SAFETY = 700;
const FIELD_W = 100; // unités : % de la largeur
const FIELD_H = 130; // hauteur de la zone en % de la largeur (zone 100 × 130)
export const MOM_HITS = 10;
const MOM_DECAY_AFTER = 700; // ms sans toucher avant que le compteur redescende
const MOM_DECAY_EVERY = 300;
interface Mom { phase: 'none' | 'here' | 'gone'; hits: number; last: number; decay: number; at: number; hitAt: number }

type Kind = 'small' | 'tall' | 'elder';
export interface Pop { id: number; kind: Kind; girl: boolean; x: number; y: number; h: number; look: number; until: number; born: number; hit?: 'ok' | 'bad' }

const SKINS = ['#f6c9a3', '#e8b48a', '#c98e62', '#8d5a3b', '#f1d0b5'];
const HAIRS = ['#3b2416', '#6b4423', '#1b1b1b', '#c9a15a', '#8a3b1d'];
const TOPS = ['#e63946', '#2a9d8f', '#457b9d', '#f4a261', '#8e5bd6', '#ef476f'];
const PANTS = ['#2f4b8a', '#3d3d3d', '#6b705c', '#264653'];
const CAPS = ['#e63946', '#1d7a46', '#1f4e9c', '#f4a261', '#111111'];

/** Personnage en vue de face, proportions adultes (tête ≈ 1/7 de la taille). */
export function Person({ p }: { p: Pop }) {
  const skin = SKINS[p.look % SKINS.length];
  const hair = p.kind === 'elder' ? '#e8e8e8' : HAIRS[(p.look >> 2) % HAIRS.length];
  const top = TOPS[(p.look >> 1) % TOPS.length];
  const pants = PANTS[(p.look >> 3) % PANTS.length];
  const cap = CAPS[(p.look >> 4) % CAPS.length];
  const small = p.kind === 'small';
  const dress = small && p.girl && p.look % 2 === 0; // robe ; sinon jupe pour les petites femmes
  const O = '#2b1d14';
  return (
    <svg viewBox="0 0 60 160" className="ds-svg" aria-hidden>
      <g stroke={O} strokeWidth="2.2" strokeLinejoin="round" strokeLinecap="round">
        {/* jambes */}
        {small && p.girl
          ? <><rect x="22" y="104" width="6" height="44" rx="3" fill={skin} /><rect x="32" y="104" width="6" height="44" rx="3" fill={skin} /></>
          : <><rect x="20" y="92" width="9" height="56" rx="3" fill={pants} /><rect x="31" y="92" width="9" height="56" rx="3" fill={pants} /></>}
        {/* chaussures */}
        <path d="M17 146 h12 v6 h-14 q0-6 2-6 Z" fill="#1b1b1b" /><path d="M31 146 h12 q2 0 2 6 h-14 Z" fill="#1b1b1b" />
        {/* bras */}
        <rect x="9" y="50" width="7" height="44" rx="3.5" fill={top} />
        <rect x="44" y="50" width="7" height="44" rx="3.5" fill={top} />
        <circle cx="47.5" cy="96" r="4" fill={skin} />
        <circle cx="12.5" cy="96" r="4" fill={skin} />
        {/* buste */}
        {dress
          ? <path d="M16 48 h28 l8 62 h-44 Z" fill={top} />
          : <rect x="15" y="47" width="30" height="48" rx="7" fill={top} />}
        {small && p.girl && !dress && <path d="M15 90 h30 l7 22 h-44 Z" fill={pants === '#3d3d3d' ? '#d6336c' : '#3d3d3d'} />}
        {/* cou + tête (petite par rapport au corps : adulte) */}
        <rect x="26" y="37" width="8" height="11" fill={skin} />
        {p.girl && p.kind !== 'elder' && <path d="M17 26 q13 -24 26 0 v22 h-6 v-14 h-14 v14 h-6 Z" fill={hair} />}
        <circle cx="30" cy="25" r="12.5" fill={skin} />
        {/* cheveux */}
        {p.kind === 'elder'
          ? <path d="M17.5 24 q2 -9 6 -10 M42.5 24 q-2 -9 -6 -10" fill="none" stroke={hair} strokeWidth="5" />
          : !p.girl && <path d="M17.5 23 q1 -14 12.5 -14 q11.5 0 12.5 14 q-6 -6 -12.5 -6 q-6.5 0 -12.5 6 Z" fill={hair} />}
        {p.girl && p.kind !== 'elder' && <path d="M17.5 22 q2 -13 12.5 -13 q10.5 0 12.5 13 q-8 -7 -18 -4 Z" fill={hair} />}
        {/* casquette des petits hommes */}
        {small && !p.girl && <><path d="M17 20 q0 -12 13 -12 q13 0 13 12 Z" fill={cap} /><path d="M30 19 h18 q2 0 1 3 h-19 Z" fill={cap} /></>}
      </g>
      {/* visage */}
      <circle cx="25.5" cy="25" r="1.6" fill={O} /><circle cx="34.5" cy="25" r="1.6" fill={O} />
      <path d="M26 31 q4 3 8 0" fill="none" stroke={O} strokeWidth="1.6" strokeLinecap="round" />
      {!p.girl && p.kind !== 'elder' && (p.look % 3 === 0) && <path d="M21 29 q9 12 18 0 q-2 8 -9 8 q-7 0 -9 -8 Z" fill={hair} opacity=".85" />}
      {p.kind === 'elder' && <g fill="none" stroke={O} strokeWidth="1.4"><circle cx="25.5" cy="25" r="4" /><circle cx="34.5" cy="25" r="4" /><path d="M29.5 25 h1" /></g>}
      {p.kind === 'elder' && <path d="M52 92 v58 M52 92 q0 -6 -6 -6" fill="none" stroke="#7a4b23" strokeWidth="3.5" strokeLinecap="round" />}
    </svg>
  );
}

/** La daronne de Clint : grosse dame en robe de chambre à fleurs, bigoudis, verrue, rouleau à pâtisserie. */
export function Mom({ hurt }: { hurt: boolean }) {
  const O = '#2b1d14';
  return (
    <svg viewBox="0 0 140 170" className="ds-svg" aria-hidden>
      <g stroke={O} strokeWidth="2.4" strokeLinejoin="round" strokeLinecap="round">
        {/* pantoufles */}
        <ellipse cx="50" cy="163" rx="16" ry="6" fill="#f28ab2" /><ellipse cx="90" cy="163" rx="16" ry="6" fill="#f28ab2" />
        {/* jambes */}
        <rect x="42" y="140" width="15" height="22" rx="6" fill="#e9b28f" /><rect x="83" y="140" width="15" height="22" rx="6" fill="#e9b28f" />
        {/* robe de chambre */}
        <path d="M70 52 C 18 52 6 100 14 132 Q 18 148 70 148 Q 122 148 126 132 C 134 100 122 52 70 52 Z" fill="#8e6fc4" />
        <path d="M70 60 v86" fill="none" stroke="#6b4f9e" />
        <path d="M30 100 q40 12 80 0" fill="none" stroke="#e8d06a" strokeWidth="5" />
        {/* bras + rouleau à pâtisserie */}
        <path d="M22 78 q-16 18 -6 40 q6 6 12 0 q-4 -16 6 -30" fill="#8e6fc4" />
        <path d="M118 78 q18 8 16 34 q-6 6 -12 0 q0 -16 -8 -24" fill="#8e6fc4" />
        <rect x="114" y="102" width="26" height="9" rx="4" fill="#d9a066" transform="rotate(-35 127 106)" />
        <circle cx="21" cy="117" r="6.5" fill="#e9b28f" /><circle cx="128" cy="113" r="6.5" fill="#e9b28f" />
        {/* cou + double menton + tête */}
        <ellipse cx="70" cy="52" rx="24" ry="10" fill="#e9b28f" />
        <circle cx="70" cy="32" r="25" fill="#e9b28f" />
        {/* cheveux gris-mauve en pétard + bigoudis */}
        <path d="M45 30 q-4 -22 14 -24 q11 -10 24 0 q18 2 12 24 q-6 -12 -12 -12 q-14 6 -26 0 q-8 2 -12 12 Z" fill="#a59ab8" />
        <rect x="50" y="4" width="10" height="7" rx="3" fill="#ff7eb6" /><rect x="64" y="0" width="10" height="7" rx="3" fill="#7ec8ff" /><rect x="78" y="4" width="10" height="7" rx="3" fill="#ffd166" />
        {/* boucles d'oreilles */}
        <circle cx="45" cy="40" r="3" fill="#ffd166" /><circle cx="95" cy="40" r="3" fill="#ffd166" />
      </g>
      {/* visage */}
      <path d={hurt ? 'M57 27 l7 3 M83 27 l-7 3' : 'M55 25 q8 -5 15 1 q7 -6 15 -1'} fill="none" stroke={O} strokeWidth="3" strokeLinecap="round" />
      {hurt
        ? <><path d="M58 32 l5 3 l-5 3 M82 32 l-5 3 l5 3" fill="none" stroke={O} strokeWidth="2.2" strokeLinecap="round" /></>
        : <><circle cx="61" cy="32" r="2.6" fill={O} /><circle cx="79" cy="32" r="2.6" fill={O} /></>}
      <ellipse cx="70" cy="40" rx="6" ry="4.5" fill="#d98a6c" stroke={O} strokeWidth="1.6" />
      <circle cx="68" cy="40.5" r="1" fill={O} /><circle cx="72" cy="40.5" r="1" fill={O} />
      <path d={hurt ? 'M60 50 q10 -6 20 0' : 'M58 50 q12 -7 24 0'} fill="#7a2230" stroke={O} strokeWidth="2" strokeLinejoin="round" />
      <circle cx="86" cy="44" r="2.2" fill="#6b3a26" /><path d="M86 42 l2 -4 M86.5 42 l-1 -4" stroke={O} strokeWidth="0.9" />
      <ellipse cx="53" cy="41" rx="4.5" ry="2.8" fill="#f08c8c" opacity=".6" /><ellipse cx="87" cy="38" rx="4" ry="2.5" fill="#f08c8c" opacity=".6" />
    </svg>
  );
}

export function DatingSim({ endsAt, onFinish }: MinigameProps) {
  const [t0] = useState(() => Date.now());
  const [now, setNow] = useState(Date.now());
  const [pops, setPops] = useState<Pop[]>([]);
  const popsRef = useRef<Pop[]>([]);
  const [score, setScore] = useState(0);
  const [flash, setFlash] = useState<'ok' | 'bad' | null>(null);
  const scoreRef = useRef(0);
  const next = useRef(0);
  const nid = useRef(1);
  const done = useRef(false);
  const startAt = t0 + COUNTDOWN;
  const stopAt = endsAt - SAFETY;
  const momAt = startAt + (stopAt - startAt) / 2;
  const momRef = useRef<Mom>({ phase: 'none', hits: 0, last: 0, decay: 0, at: 0, hitAt: 0 });
  const [mom, setMom] = useState<Mom>(momRef.current);
  const putMom = (m: Mom) => { momRef.current = m; setMom(m); };

  useEffect(() => {
    const id = setInterval(() => {
      const n = Date.now();
      setNow(n);
      if (n >= stopAt) {
        if (!done.current) { done.current = true; popsRef.current = []; setPops([]); onFinish(scoreRef.current); }
        return;
      }
      if (n < startAt) return;
      // la daronne arrive à la moitié du temps (une seule fois) ; tant qu'elle est là, personne n'apparaît
      const m = momRef.current;
      if (m.phase === 'none' && n >= momAt) { popsRef.current = []; setPops([]); putMom({ ...m, phase: 'here', at: n, last: n }); navigator.vibrate?.([100, 60, 100]); return; }
      if (m.phase === 'here') {
        if (m.hits > 0 && n - m.last > MOM_DECAY_AFTER && n - m.decay > MOM_DECAY_EVERY) putMom({ ...m, hits: m.hits - 1, decay: n });
        return;
      }
      const k = Math.min(1, (n - startAt) / Math.max(1, stopAt - startAt)); // 0 → 1 : ça accélère
      // calcul hors de setState (React peut rejouer une fonction de mise à jour : pas d'effet de bord dedans)
      let list = popsRef.current.filter((p) => p.until > n || (p.hit && p.until + 250 > n));
      if (n >= next.current && list.length < 7) {
        next.current = n + 600 - 300 * k;
        const r = Math.random();
        const kind: Kind = r < 0.42 ? 'small' : r < 0.74 ? 'tall' : 'elder';
        const h = kind === 'small' ? 30 : kind === 'tall' ? 56 : 50; // hauteur en % de la largeur
        const w = h * 0.375;
        // une place libre au hasard (sans trop chevaucher les autres)
        let x = 0, y = 0;
        for (let tries = 0; tries < 12; tries++) {
          x = Math.random() * (FIELD_W - w);
          y = h + Math.random() * (FIELD_H - h); // y = position des pieds
          if (!list.some((o) => Math.abs(o.x + o.h * 0.19 - (x + w / 2)) < (o.h * 0.375 + w) / 2 && Math.abs((o.y - o.h / 2) - (y - h / 2)) < (o.h + h) / 2.2)) break;
        }
        list = [...list, { id: nid.current++, kind, girl: Math.random() < 0.5, x, y, h, look: Math.floor(Math.random() * 1000), born: n, until: n + 1500 - 550 * k }];
      }
      if (list.length !== popsRef.current.length || list.some((p, i) => p !== popsRef.current[i])) { popsRef.current = list; setPops(list); }
    }, 50);
    return () => clearInterval(id);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [startAt, stopAt, onFinish]);

  const tap = (p: Pop) => (e: React.PointerEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (p.hit || done.current || Date.now() < startAt) return;
    const ok = p.kind === 'small';
    scoreRef.current = Math.max(0, scoreRef.current + (ok ? 1 : -1));
    setScore(scoreRef.current);
    setFlash(ok ? 'ok' : 'bad');
    setTimeout(() => setFlash(null), 160);
    navigator.vibrate?.(ok ? 10 : 80);
    popsRef.current = popsRef.current.map((x) => (x.id === p.id ? { ...x, hit: ok ? 'ok' as const : 'bad' as const, until: Date.now() } : x));
    setPops(popsRef.current);
  };

  const hitMom = (e: React.PointerEvent) => {
    e.preventDefault();
    e.stopPropagation();
    const m = momRef.current;
    if (m.phase !== 'here' || done.current) return;
    const n = Date.now();
    const hits = m.hits + 1;
    navigator.vibrate?.(15);
    if (hits >= MOM_HITS) { putMom({ ...m, hits, phase: 'gone', at: n, hitAt: n }); next.current = n + 300; return; }
    putMom({ ...m, hits, last: n, hitAt: n });
  };

  const progress = Math.min(1, Math.max(0, (now - startAt) / Math.max(1, stopAt - startAt)));
  const left = Math.max(0, Math.ceil((startAt - now) / 1000));
  return (
    <div className={`mg-dating ${flash ? `mg-flash-${flash}` : ''}`}>
      <div className="mg-67-top">
        <div className="mg-bar"><i style={{ width: `${(1 - progress) * 100}%` }} /></div>
        <div className="mg-67-score"><b key={score} className="anim-pop">{score}</b><span>💘</span></div>
      </div>
      <div className="small muted center">Touche seulement les <b>petits</b> : casquette 🧢 ou robe/jupe 👗. Pas les grands, pas les papis-mamies !</div>
      <div className="ds-field">
        {pops.map((p) => (
          <div key={p.id} className={`ds-person ds-${p.kind} ${p.hit ? `ds-hit-${p.hit}` : ''}`} onPointerDown={tap(p)}
            style={{ left: `${p.x}%`, top: `${((p.y - p.h) / FIELD_H) * 100}%`, width: `${p.h * 0.375}%`, height: `${(p.h / FIELD_H) * 100}%` }}>
            <Person p={p} />
            {p.hit === 'ok' && <span className="ds-fx">+1 💘</span>}
            {p.hit === 'bad' && <span className="ds-fx bad">−1</span>}
          </div>
        ))}
        {mom.phase === 'here' && (
          <div className="ds-mom-zone" onPointerDown={hitMom}>
            <div className="ds-mom-msg anim-pop">😱 Ta daronne est là !<br /><small>Clique pour la faire fuir</small></div>
            <div key={mom.hitAt} className={`ds-mom ${mom.hits ? 'ds-mom-hit' : 'ds-mom-in'}`}><Mom hurt={now - mom.hitAt < 220} /></div>
            <div className="ds-mom-bar"><i style={{ width: `${(mom.hits / MOM_HITS) * 100}%` }} /><span>👊 {mom.hits} / {MOM_HITS}</span></div>
          </div>
        )}
        {mom.phase === 'gone' && now - mom.at < 1400 && (
          <div className="ds-mom-zone gone"><div className="ds-mom ds-mom-out"><Mom hurt /></div><div className="ds-mom-msg">💨 Elle est partie !</div></div>
        )}
        {now < startAt && <div className="mg-overlay"><div className="mg-count anim-pop" key={left}>{left || 'GO'}</div></div>}
        {now >= stopAt && <div className="mg-overlay"><div className="mg-count" style={{ fontSize: '2em' }}>Terminé !<br />{score} 💘</div></div>}
      </div>
    </div>
  );
}
