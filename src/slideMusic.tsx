// Musique personnalisée d'une question (« diapositive ») : un morceau de l'appli, un lien YouTube (son seulement) ou un fichier audio.
// Sur le grand écran, la musique démarre avec la question et continue pendant la réponse et le classement.
// Si la question suivante a LA MÊME musique, elle continue sans recommencer (même clé → même lecteur).
import { useEffect, useRef } from 'react';
import { TRACKS } from './sfx';
import type { SlideMusic } from './types';
import { youtubeId } from './util';
import { useYouTubeEvents } from './components/MediaPlayer';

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
  const p = new URLSearchParams({ autoplay: '0', loop: '1', playlist: id, controls: '0', rel: '0', enablejsapi: '1', playsinline: '1' });
  if (m.start) p.set('start', String(Math.round(m.start)));
  if (typeof location !== 'undefined') p.set('origin', location.origin);
  return `https://www.youtube.com/embed/${id}?${p}`;
}

/**
 * Lecteur de la musique d'une question (grand écran), monté avec key={musicKey(...)}.
 * active=false : préchargé sans jouer (musique de la question suivante) → au lancement de la question, il ne reste qu'à appuyer sur « lecture ».
 * Même clé d'une question à l'autre = même lecteur : la musique continue sans recommencer.
 */
export function SlideMusicPlayer({ music, active }: { music: SlideMusic; active: boolean }) {
  const audio = useRef<HTMLAudioElement>(null);
  const frame = useRef<HTMLIFrameElement>(null);
  const yt = useRef(-1);
  const vol = Math.max(0.05, Math.min(1, music.volume ?? 0.6));
  const cmd = (func: string, args: unknown[] = []) => frame.current?.contentWindow?.postMessage(JSON.stringify({ event: 'command', func, args }), '*');
  useYouTubeEvents(frame, (st) => { yt.current = st; });

  // fichier / morceau de l'appli : préchargé et calé sur le début dès le montage
  useEffect(() => {
    const a = audio.current;
    if (!a) return;
    const seek = () => { if (music.start && a.duration > music.start) a.currentTime = music.start; };
    if (a.readyState >= 1) seek(); else a.addEventListener('loadedmetadata', seek, { once: true });
    a.load?.();
  }, [music.src, music.start]);
  // lecture (avec fondu) quand la question démarre, pause si on coupe le son
  useEffect(() => {
    const a = audio.current;
    if (!a) return;
    if (!active) { a.pause(); return; }
    a.volume = 0;
    void a.play().catch(() => {});
    let k = 0;
    const id = setInterval(() => { k = Math.min(1, k + 0.08); a.volume = vol * k; if (k >= 1) clearInterval(id); }, 60);
    return () => clearInterval(id);
  }, [active, vol]);
  useEffect(() => () => { audio.current?.pause(); }, []);

  // YouTube : lecteur chargé sans jouer ; on insiste sur « lecture » jusqu'à ce que ça joue vraiment
  useEffect(() => {
    if (music.kind !== 'youtube') return;
    if (!active) { cmd('pauseVideo'); return; }
    const go = () => { cmd('setVolume', [Math.round(vol * 100)]); if (yt.current !== 1) cmd('playVideo'); };
    go();
    const id = setInterval(go, 600);
    return () => clearInterval(id);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active, vol, music.kind]);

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
