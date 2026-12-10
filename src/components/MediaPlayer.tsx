// Affichage des médias : image, vidéo YouTube ou fichier vidéo.
// Mode « son seulement » (blind test) : la vidéo joue cachée, on ne voit qu'une animation musicale.
// L'animateur peut mettre en pause, reprendre, recommencer ou dévoiler la vidéo ;
// la lecture se met en pause automatiquement quand quelqu'un buzze.
import { useEffect, useRef, useState } from 'react';
import type { Media } from '../types';
import { youtubeId } from '../util';

export interface PlayerControl { paused?: boolean; restartKey?: number; reveal?: boolean }

export function ytEmbedUrl(media: Media, autoplay = true): string | null {
  const id = youtubeId(media.src);
  if (!id) return null;
  const start = media.start ?? Number(media.src.match(/[?&]t=(\d+)/)?.[1] ?? 0);
  const p = new URLSearchParams({ autoplay: autoplay ? '1' : '0', rel: '0', enablejsapi: '1', playsinline: '1', modestbranding: '1' });
  if (start) p.set('start', String(start));
  if (media.end) p.set('end', String(media.end));
  if (typeof location !== 'undefined') p.set('origin', location.origin);
  return `https://www.youtube.com/embed/${id}?${p}`;
}

export type PlayState = 'loading' | 'playing' | 'paused';

/** Écoute les messages du lecteur YouTube (API iframe sans script) : état de lecture (-1, 0 fin, 1 lecture, 2 pause, 3 chargement, 5 prêt). */
export function useYouTubeEvents(frame: React.RefObject<HTMLIFrameElement | null>, onState: (yt: number) => void, onReady?: () => void) {
  const cb = useRef({ onState, onReady });
  cb.current = { onState, onReady };
  useEffect(() => {
    let heard = false;
    const onMsg = (e: MessageEvent) => {
      if (!frame.current || e.source !== frame.current.contentWindow) return;
      let data: { event?: string; info?: unknown } | null = null;
      try { data = typeof e.data === 'string' ? JSON.parse(e.data) : e.data; } catch { return; }
      if (!data?.event) return;
      heard = true;
      if (data.event === 'onReady' || data.event === 'initialDelivery') cb.current.onReady?.();
      if (data.event === 'onStateChange' && typeof data.info === 'number') cb.current.onState(data.info);
      if (data.event === 'infoDelivery' && data.info && typeof (data.info as { playerState?: number }).playerState === 'number') cb.current.onState((data.info as { playerState: number }).playerState);
    };
    window.addEventListener('message', onMsg);
    // « poignée de main » : on redemande les événements jusqu'à ce que le lecteur réponde
    const hello = setInterval(() => {
      if (heard) return clearInterval(hello);
      frame.current?.contentWindow?.postMessage(JSON.stringify({ event: 'listening', id: 1, channel: 'widget' }), '*');
    }, 400);
    return () => { window.removeEventListener('message', onMsg); clearInterval(hello); };
  }, [frame]);
}

/** Visuel du blind test : « Ça charge… » tant que le son n'a pas démarré, puis les barres « Écoute bien… ». */
export function AudioOnlyVisual({ state }: { state: PlayState }) {
  const loading = state === 'loading';
  return (
    <div className={`audio-only ${state === 'paused' ? 'is-paused' : ''} ${loading ? 'is-loading' : ''}`}>
      {loading
        ? <div className="ao-loading"><span className="ao-spinner" /><span className="ao-dots"><i /><i /><i /></span></div>
        : <div className="eq">{Array.from({ length: 7 }, (_, i) => <i key={i} style={{ animationDelay: `${i * 0.12}s`, background: `var(--a${(i % 6) + 1})` }} />)}</div>}
      <div className="audio-label">{loading ? '⏳ Ça charge…' : state === 'paused' ? '⏸ En pause' : '🎧 Écoute bien…'}</div>
    </div>
  );
}

/**
 * Lecteur YouTube du blind test sur le grand écran, monté une seule fois par question (hors des écrans de phase) :
 * - préchargé sans jouer pendant les résultats de la question d'avant et le temps de lecture → démarrage quasi immédiat ;
 * - caché (son seulement) ou posé par-dessus l'emplacement [data-blind-slot] quand on montre la vidéo, sans recharger.
 */
export function BlindPlayer({ media, play, paused, restartKey, onState }: { media: Media; play: boolean; paused: boolean; restartKey: number; onState: (s: PlayState) => void }) {
  const frame = useRef<HTMLIFrameElement>(null);
  const box = useRef<HTMLDivElement>(null);
  const [ready, setReady] = useState(false);
  const yt = useRef(-1);
  const startedRef = useRef(false);
  const url = ytEmbedUrl(media, false);
  const cmd = (func: string, args: unknown[] = []) => frame.current?.contentWindow?.postMessage(JSON.stringify({ event: 'command', func, args }), '*');
  const report = () => {
    if (!play) return;
    onState(paused ? 'paused' : yt.current === 1 ? 'playing' : 'loading');
  };
  useYouTubeEvents(frame, (st) => { yt.current = st; report(); }, () => setReady(true));
  // le lecteur répond parfois avant l'événement onReady : on retente la lecture régulièrement tant que ça ne joue pas
  useEffect(() => {
    if (!play) { if (startedRef.current) cmd('pauseVideo'); return; }
    report();
    if (paused) { cmd('pauseVideo'); return; }
    const go = () => { if (yt.current !== 1) { cmd('playVideo'); startedRef.current = true; } };
    go();
    const id = setInterval(go, 700);
    return () => clearInterval(id);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [play, paused, ready]);
  // recommencer l'extrait
  useEffect(() => {
    if (!restartKey) return;
    cmd('seekTo', [media.start ?? 0, true]); cmd('playVideo');
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [restartKey]);
  // se poser sur l'emplacement de la vidéo s'il existe (vidéo montrée), sinon rester caché
  useEffect(() => {
    let raf = 0;
    const place = () => {
      const el = box.current;
      const slot = document.querySelector('[data-blind-slot]') as HTMLElement | null;
      if (el) {
        if (slot) {
          const r = slot.getBoundingClientRect();
          Object.assign(el.style, { left: `${r.left}px`, top: `${r.top}px`, width: `${r.width}px`, height: `${r.height}px`, opacity: '1', pointerEvents: 'auto', zIndex: '20' });
          el.className = 'blind-player shown';
        } else if (el.className !== 'blind-player hidden-player') {
          el.removeAttribute('style');
          el.className = 'blind-player hidden-player';
        }
      }
      raf = requestAnimationFrame(place);
    };
    raf = requestAnimationFrame(place);
    return () => cancelAnimationFrame(raf);
  }, []);
  if (!url) return null;
  return (
    <div ref={box} className="blind-player hidden-player" aria-hidden>
      <iframe ref={frame} className="stage-video" src={url} allow="autoplay; encrypted-media; fullscreen" allowFullScreen title="vidéo du blind test" />
    </div>
  );
}

export function MediaView({ media, className = 'stage-media', control, autoplay = true }: { media?: Media; className?: string; control?: PlayerControl; autoplay?: boolean }) {
  if (!media?.src) return null;
  if (media.kind === 'image') return <img className={className} src={media.src} alt="" />;
  return <VideoPlayer media={media} control={control} autoplay={autoplay} />;
}

function VideoPlayer({ media, control = {}, autoplay = true }: { media: Media; control?: PlayerControl; autoplay?: boolean }) {
  const frame = useRef<HTMLIFrameElement>(null);
  const video = useRef<HTMLVideoElement>(null);
  const yt = ytEmbedUrl(media, autoplay);
  const hidden = media.audioOnly && !control.reveal;
  const [playing, setPlaying] = useState(false);
  useYouTubeEvents(frame, (st) => setPlaying(st === 1));

  const cmd = (func: string, args: unknown[] = []) => {
    frame.current?.contentWindow?.postMessage(JSON.stringify({ event: 'command', func, args }), '*');
  };

  // pause / reprise
  useEffect(() => {
    if (control.paused === undefined) return;
    if (yt) cmd(control.paused ? 'pauseVideo' : 'playVideo');
    else if (video.current) { if (control.paused) video.current.pause(); else void video.current.play().catch(() => {}); }
  }, [control.paused, yt]);

  // recommencer
  useEffect(() => {
    if (!control.restartKey) return;
    const start = media.start ?? 0;
    if (yt) { cmd('seekTo', [start, true]); cmd('playVideo'); }
    else if (video.current) { video.current.currentTime = start; void video.current.play().catch(() => {}); }
  }, [control.restartKey]);

  const player = yt
    ? <iframe ref={frame} className="stage-video" src={yt} allow="autoplay; encrypted-media; fullscreen" allowFullScreen title="vidéo"
 />
    : <video ref={video} className="stage-video" src={media.src} controls={!hidden} autoPlay={autoplay} onPlaying={() => setPlaying(true)}
        onLoadedMetadata={(e) => { if (media.start) e.currentTarget.currentTime = media.start; }}
        onTimeUpdate={(e) => { if (media.end && e.currentTarget.currentTime >= media.end) e.currentTarget.pause(); }} />;

  // le lecteur reste le même élément quand on le dévoile : la musique continue sans recommencer
  return (
    <>
      {hidden && <AudioOnlyVisual state={control.paused ? 'paused' : playing ? 'playing' : 'loading'} />}
      {/* caché : taille minimale exigée par YouTube, quasi transparent */}
      <div className={hidden ? 'hidden-player' : 'video-wrap'} aria-hidden={hidden}>{player}</div>
    </>
  );
}
