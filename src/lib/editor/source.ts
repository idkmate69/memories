import { EDITOR_SIZE } from './model';

/**
 * A playable/seekable visual source for the video editor.
 * Video files are driven by a hidden <video>; animated GIFs are decoded frame by frame
 * with the browser's ImageDecoder (Chromium) so they can be rendered and exported as WebM.
 */
export interface FrameSource {
  kind: 'video' | 'gif';
  duration: number;
  width: number;
  height: number;
  /** the element/canvas to pass to renderComposite as the base frame */
  currentSource(): CanvasImageSource | null;
  /** current playhead time while playing / after a seek */
  time(): number;
  /** prepare playback from t0 (seeks, then starts playing) */
  start(t0: number): Promise<void>;
  /** stop playback and resolve once settled */
  pause(): void;
  /** seek to t while paused; resolves when the new frame is ready */
  seek(t: number): Promise<void>;
  /** advance internal clock; call each animation frame. Returns false when playback reached `stopAt` */
  tick(stopAt?: number): boolean;
  setStopAt(t: number): void;
  dispose(): void;
}

function once(target: EventTarget, event: string, timeoutMs = 8000): Promise<void> {
  return new Promise((resolve, reject) => {
    const timer = window.setTimeout(() => {
      cleanup();
      reject(new Error(`timeout waiting for ${event}`));
    }, timeoutMs);
    const onOk = () => {
      cleanup();
      resolve();
    };
    const onErr = () => {
      cleanup();
      reject(new Error(`media error while waiting for ${event}`));
    };
    const cleanup = () => {
      window.clearTimeout(timer);
      target.removeEventListener(event, onOk);
      target.removeEventListener('error', onErr);
    };
    target.addEventListener(event, onOk, { once: true });
    target.addEventListener('error', onErr, { once: true });
  });
}

function makeHiddenVideo(url: string): HTMLVideoElement {
  const v = document.createElement('video');
  v.src = url;
  v.muted = true;
  v.defaultMuted = true;
  v.playsInline = true;
  v.preload = 'auto';
  v.setAttribute('playsinline', '');
  v.style.position = 'fixed';
  v.style.left = '-9999px';
  v.style.top = '0';
  v.style.width = '2px';
  v.style.height = '2px';
  v.style.opacity = '0';
  v.style.pointerEvents = 'none';
  document.body.appendChild(v);
  return v;
}

export async function createVideoSource(url: string): Promise<FrameSource> {
  const video = makeHiddenVideo(url);
  await once(video, 'loadeddata');
  const duration = Number.isFinite(video.duration) && video.duration > 0 ? video.duration : 1;
  let stopAt = duration;
  let playing = false;

  const seek = async (t: number): Promise<void> => {
    const clamped = Math.max(0, Math.min(duration - 0.01, t));
    if (Math.abs(video.currentTime - clamped) < 0.012 && video.readyState >= 2) return;
    const wait = once(video, 'seeked', 4000).catch(() => undefined);
    try {
      video.currentTime = clamped;
    } catch {
      /* ignore */
    }
    await wait;
  };

  const source: FrameSource = {
    kind: 'video',
    duration,
    width: video.videoWidth || EDITOR_SIZE,
    height: video.videoHeight || EDITOR_SIZE,
    currentSource: () => (video.readyState >= 2 ? video : null),
    time: () => video.currentTime,
    async start(t0: number) {
      playing = false;
      await seek(t0);
      playing = true;
      try {
        await video.play();
      } catch {
        playing = false;
        throw new Error('PLAYBACK_FAILED');
      }
    },
    pause() {
      playing = false;
      video.pause();
    },
    seek,
    tick(stop: number = stopAt) {
      if (!playing) return false;
      if (video.ended || video.currentTime >= stop - 0.004) {
        playing = false;
        video.pause();
        return false;
      }
      return true;
    },
    setStopAt(t: number) {
      stopAt = t;
    },
    dispose() {
      playing = false;
      video.pause();
      video.removeAttribute('src');
      video.load();
      video.remove();
    },
  };
  return source;
}

interface GifFrame {
  bitmap: ImageBitmap;
  start: number; // seconds
  end: number;
}

export async function createGifSource(blob: Blob): Promise<FrameSource> {
  const DecoderCtor = (window as unknown as { ImageDecoder?: new (init: { data: BufferSource; type: string }) => ImageDecoderLike }).ImageDecoder;
  if (!DecoderCtor) throw new Error('NO_IMAGE_DECODER');
  const buffer = await blob.arrayBuffer();
  const decoder = new DecoderCtor({ data: buffer, type: blob.type || 'image/gif' });
  const track = await decoder.tracks.ready.then(() => decoder.tracks.selectedTrack);
  const frameCount = track?.frameCount ?? 1;
  if (!frameCount) throw new Error('NO_FRAMES');

  // Decode all frames up front (GIFs here are ≤10MB). Cap the stored duration at the first 5 seconds
  // plus a frame, since no sticker can ever be longer than MAX_STICKER_SECONDS.
  const frames: GifFrame[] = [];
  let clock = 0;
  for (let i = 0; i < frameCount; i++) {
    const { image } = await decoder.decode({ frameIndex: i });
    const durUs = Number(image.duration ?? 100000);
    const dur = Math.max(0.02, Math.min(2, (Number.isFinite(durUs) ? durUs : 100000) / 1_000_000));
    const bitmap = await createImageBitmap(image);
    image.close();
    frames.push({ bitmap, start: clock, end: clock + dur });
    clock += dur;
    if (clock > 6) break;
  }
  const duration = clock;
  const width = frames[0].bitmap.width || EDITOR_SIZE;
  const height = frames[0].bitmap.height || EDITOR_SIZE;
  const work = document.createElement('canvas');
  work.width = width;
  work.height = height;
  const wctx = work.getContext('2d')!;

  let currentFrame = -1;
  let loaded = false;
  let curTime = 0;
  let playing = false;
  let startWall = 0;
  let startFrom = 0;
  let stopAt = duration;
  let token = 0;

  const frameAt = (t: number): number => {
    for (let i = frames.length - 1; i >= 0; i--) {
      if (t >= frames[i].start) return i;
    }
    return 0;
  };
  const drawFrame = (idx: number): void => {
    if (idx < 0 || idx >= frames.length) return;
    if (idx !== currentFrame) {
      wctx.clearRect(0, 0, width, height);
      wctx.drawImage(frames[idx].bitmap, 0, 0);
      currentFrame = idx;
    }
    loaded = true;
  };

  const source: FrameSource = {
    kind: 'gif',
    duration,
    width,
    height,
    currentSource: () => (loaded ? work : null),
    time: () => curTime,
    async start(t0: number) {
      token += 1;
      curTime = Math.max(0, Math.min(duration, t0));
      drawFrame(frameAt(curTime));
      startFrom = curTime;
      startWall = performance.now();
      playing = true;
    },
    pause() {
      playing = false;
    },
    async seek(t: number) {
      token += 1;
      playing = false;
      curTime = Math.max(0, Math.min(duration, t));
      drawFrame(frameAt(curTime));
    },
    tick(stop: number = stopAt) {
      if (!playing) return false;
      const t = startFrom + (performance.now() - startWall) / 1000;
      if (t >= stop - 0.002) {
        curTime = Math.min(duration, stop);
        drawFrame(frameAt(curTime));
        playing = false;
        return false;
      }
      curTime = t;
      drawFrame(frameAt(t));
      return true;
    },
    setStopAt(t: number) {
      stopAt = t;
    },
    dispose() {
      playing = false;
      for (const f of frames) f.bitmap.close();
      frames.length = 0;
      try {
        decoder.close();
      } catch {
        /* ignore */
      }
    },
  };
  return source;
}

/* Minimal structural types for the Chromium ImageDecoder API (not in TS DOM lib yet). */
interface ImageDecoderLike {
  tracks: { ready: Promise<void>; selectedTrack: { frameCount: number } | null };
  decode(opts: { frameIndex: number }): Promise<{ image: VideoFrame & { duration?: number | null } }>;
  close(): void;
}

export function pickWebmMime(): string | null {
  if (typeof MediaRecorder === 'undefined') return null;
  const candidates = ['video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm'];
  for (const m of candidates) {
    try {
      if (MediaRecorder.isTypeSupported(m)) return m;
    } catch {
      /* ignore */
    }
  }
  return null;
}

/**
 * Render a silent, looping 512×512 WebM clip of `source` between t0 and t1 in real time.
 * `draw` receives a canvas context already sized 512×512 and should draw the full composite.
 */
export async function recordSourceToWebM(
  source: FrameSource,
  t0: number,
  t1: number,
  draw: (ctx: CanvasRenderingContext2D, source: FrameSource) => void
): Promise<Blob> {
  const mime = pickWebmMime();
  if (!mime) throw new Error('MEDIA_RECORDER_UNSUPPORTED');
  const canvas = document.createElement('canvas');
  canvas.width = EDITOR_SIZE;
  canvas.height = EDITOR_SIZE;
  const ctx = canvas.getContext('2d')!;
  const stream = canvas.captureStream(30);
  const recorder = new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: 2_500_000 });
  const chunks: Blob[] = [];
  recorder.ondataavailable = (e) => {
    if (e.data && e.data.size > 0) chunks.push(e.data);
  };
  const stopped = new Promise<void>((resolve) => {
    recorder.onstop = () => resolve();
  });

  source.setStopAt(t1);
  await source.start(t0);
  draw(ctx, source);
  recorder.start();

  await new Promise<void>((resolve) => {
    let frames = 0;
    const loop = () => {
      frames += 1;
      const alive = source.tick(t1) && frames < 30 * 12;
      if (alive) draw(ctx, source);
      if (!alive) {
        // one more paint so the final frame is captured, then give the recorder a beat to flush
        draw(ctx, source);
        window.setTimeout(resolve, 120);
        return;
      }
      requestAnimationFrame(loop);
    };
    requestAnimationFrame(loop);
  });

  try {
    if (recorder.state !== 'inactive') recorder.stop();
  } catch {
    /* ignore */
  }
  await stopped;
  source.pause();
  for (const track of stream.getTracks()) track.stop();
  const blob = new Blob(chunks, { type: mime.split(';')[0] });
  if (!blob.size) throw new Error('EMPTY_RECORDING');
  return blob;
}
