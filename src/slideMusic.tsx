// Musique personnalisée d'une question (« diapositive ») : un morceau de l'appli, un lien YouTube (son seulement) ou un fichier audio.
// Sur le grand écran, la musique démarre avec la question et continue pendant la réponse et le classement.
// Si la question suivante a LA MÊME musique, elle continue sans recommencer (même clé → même lecteur).
import { useEffect, useRef } from 'react';
import { TRACKS } from './sfx';
import type { SlideMusic } from './types';
import { youtubeId } from './util';

export const APP_TRACKS: { id: string; label: string }[] = [
  { id: 'calm', label: 'Calme' }, { id: 'party', label: 'Festive' }, { id: 'retro', label: 'Rétro 8-bit' }, { id: 'suspense', label: 'Suspense' },
  { id: 'lounge', label: 'Lounge' }, { id: 'thinking', label: 'Réflexion' }, { id: 'podium', label: 'Podium' },
];

/** Identité d'une musique : deux questions avec la même clé partagent le même lecteur (pas de redémarrage). */
export const musicKey = (m: SlideMusic) => `${m.kind}|${m.kind === 'file' ? `${m.src.length}:${m.src.slice(-64)}` : m.src}|${m.start ?? 0}`;

export const sameMusic = (a?: SlideMusic, b?: SlideMusic) => !!a && !!b && musicKey(a) === musicKey(b);

export function musicLabel(m: SlideMusic): string {
  if (m.kind === 'app') return `🎵 ${APP_TRACKS.find((t) => t.id === m.src)?.label ?? m.src}`;
  if (m.kind === 'youtube') return `▶️ ${m.name || 'YouTube'}`;
  return `📁 ${m.name || 'Fichier audio'}`;
}

export const audioUrl = (m: SlideMusic) => (m.kind === 'app' ? `./music/${TRACKS[m.src] ?? m.src}.mp3` : m.src);

function ytLoopUrl(m: SlideMusic): string | null {
  const id = youtubeId(m.src);
  if (!id) return null;
  const p = new URLSearchParams({ autoplay: '1', loop: '1', playlist: id, controls: '0', rel: '0', enablejsapi: '1', playsinline: '1' });
  if (m.start) p.set('start', String(Math.round(m.start)));
  if (typeof location !== 'undefined') p.set('origin', location.origin);
  return `https://www.youtube.com/embed/${id}?${p}`;
}

/** Lecteur de la musique de la question (grand écran). Monté avec key={musicKey(...)} pour continuer d'une question à l'autre. */
export function SlideMusicPlayer({ music }: { music: SlideMusic }) {
  const audio = useRef<HTMLAudioElement>(null);
  const frame = useRef<HTMLIFrameElement>(null);
  const vol = Math.max(0.05, Math.min(1, music.volume ?? 0.6));

  // fichier / morceau de l'appli : boucle avec fondu d'entrée
  useEffect(() => {
    const a = audio.current;
    if (!a) return;
    a.volume = 0;
    const start = () => {
      if (music.start && a.duration > music.start) a.currentTime = music.start;
      void a.play().catch(() => {});
    };
    if (a.readyState >= 1) start(); else a.addEventListener('loadedmetadata', start, { once: true });
    let k = 0;
    const id = setInterval(() => { k = Math.min(1, k + 0.08); a.volume = vol * k; if (k >= 1) clearInterval(id); }, 60);
    return () => { clearInterval(id); a.pause(); };
  }, [music.src, music.start, vol]);

  // YouTube : volume réglé par l'API (on le renvoie quelques fois, le temps que le lecteur soit prêt)
  useEffect(() => {
    if (music.kind !== 'youtube') return;
    let n = 0;
    const id = setInterval(() => {
      const w = frame.current?.contentWindow;
      w?.postMessage(JSON.stringify({ event: 'listening', id: 1 }), '*');
      w?.postMessage(JSON.stringify({ event: 'command', func: 'setVolume', args: [Math.round(vol * 100)] }), '*');
      w?.postMessage(JSON.stringify({ event: 'command', func: 'playVideo', args: [] }), '*');
      if (++n > 12) clearInterval(id);
    }, 500);
    return () => clearInterval(id);
  }, [music.src, vol, music.kind]);

  if (music.kind === 'youtube') {
    const url = ytLoopUrl(music);
    if (!url) return null;
    return <div className="hidden-player" aria-hidden><iframe ref={frame} className="stage-video" src={url} allow="autoplay; encrypted-media" title="musique" /></div>;
  }
  return <audio ref={audio} src={audioUrl(music)} loop preload="auto" />;
}

// ---- écoute dans l'éditeur (fichier ou morceau de l'appli ; YouTube s'écoute dans son lecteur visible)
let preview: HTMLAudioElement | null = null;
export function previewSlideMusic(m: SlideMusic | null): boolean {
  if (preview) { preview.pause(); preview = null; }
  if (!m || m.kind === 'youtube') return false;
  const a = new Audio(audioUrl(m));
  a.volume = Math.max(0.05, Math.min(1, m.volume ?? 0.6));
  a.addEventListener('loadedmetadata', () => { if (m.start && a.duration > m.start) a.currentTime = m.start; }, { once: true });
  void a.play().catch(() => {});
  preview = a;
  setTimeout(() => { if (preview === a) { a.pause(); preview = null; } }, 15000);
  return true;
}
export const stopSlideMusicPreview = () => previewSlideMusic(null);
