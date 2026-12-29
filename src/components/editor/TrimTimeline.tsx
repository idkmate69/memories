import { useRef, type PointerEvent as ReactPointerEvent } from 'react';
import { useI18n } from '../../i18n';
import { MAX_STICKER_SECONDS } from '../../lib/stickers';
import { clampNum } from '../../lib/editor/model';

interface Props {
  duration: number;
  start: number;
  end: number;
  current: number;
  maxDuration?: number;
  disabled?: boolean;
  onChange: (start: number, end: number) => void;
  onScrub: (t: number) => void;
}

const MIN_CLIP = 0.25;

/** Two-handle trim timeline (time runs left → right regardless of UI language). */
export function TrimTimeline({ duration, start, end, current, maxDuration = MAX_STICKER_SECONDS, disabled, onChange, onScrub }: Props) {
  const { t } = useI18n();
  const trackRef = useRef<HTMLDivElement>(null);
  const dragRef = useRef<{ mode: 'start' | 'end' | 'scrub'; pointerId: number } | null>(null);
  const dur = Math.max(0.1, duration);

  const timeAt = (clientX: number): number => {
    const rect = trackRef.current!.getBoundingClientRect();
    const ratio = clampNum((clientX - rect.left) / rect.width, 0, 1);
    return ratio * dur;
  };

  const applyHandle = (mode: 'start' | 'end', time: number) => {
    if (mode === 'start') {
      let s = clampNum(time, 0, Math.max(0, end - MIN_CLIP));
      if (end - s > maxDuration) s = Math.max(0, end - maxDuration);
      onChange(s, end);
      onScrub(s);
    } else {
      let e = clampNum(time, Math.min(dur, start + MIN_CLIP), dur);
      if (e - start > maxDuration) e = Math.min(dur, start + maxDuration);
      onChange(start, e);
      onScrub(e);
    }
  };

  const onHandleDown = (mode: 'start' | 'end') => (e: ReactPointerEvent<HTMLDivElement>) => {
    if (disabled) return;
    e.preventDefault();
    e.stopPropagation();
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      /* ignore */
    }
    dragRef.current = { mode, pointerId: e.pointerId };
    if (mode === 'start') applyHandle('start', start);
    else applyHandle('end', end);
  };

  const onHandleMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== e.pointerId || drag.mode === 'scrub') return;
    applyHandle(drag.mode, timeAt(e.clientX));
  };

  const endDrag = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (dragRef.current?.pointerId === e.pointerId) dragRef.current = null;
  };

  const onTrackDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (disabled) return;
    e.preventDefault();
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      /* ignore */
    }
    dragRef.current = { mode: 'scrub', pointerId: e.pointerId };
    onScrub(clampNum(timeAt(e.clientX), start, end));
  };
  const onTrackMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== e.pointerId || drag.mode !== 'scrub') return;
    onScrub(clampNum(timeAt(e.clientX), start, end));
  };

  const left = (start / dur) * 100;
  const width = ((end - start) / dur) * 100;
  const playhead = (clampNum(current, 0, dur) / dur) * 100;

  return (
    <div dir="ltr" style={{ opacity: disabled ? 0.6 : 1 }}>
      <div className="flex items-center justify-between mb-2 px-0.5" dir="ltr">
        <span className="pill pill-accent tabular-nums">{t('edDuration', { s: (end - start).toFixed(1) })}</span>
        <span className="text-[11.5px] muted font-bold tabular-nums">{start.toFixed(1)}s — {end.toFixed(1)}s / {dur.toFixed(1)}s</span>
      </div>
      <div
        ref={trackRef}
        className="relative rounded-[16px] select-none overflow-visible"
        style={{
          height: 54,
          background: 'repeating-linear-gradient(90deg, var(--surface-3) 0 14px, var(--surface-2) 14px 28px)',
          border: '1px solid var(--line)',
          touchAction: 'none',
          cursor: disabled ? 'default' : 'pointer',
        }}
        onPointerDown={onTrackDown}
        onPointerMove={onTrackMove}
        onPointerUp={endDrag}
        onPointerCancel={endDrag}
        data-testid="trim-track"
      >
        {/* selected range */}
        <div
          className="absolute top-0 bottom-0 rounded-[14px]"
          style={{
            left: `${left}%`,
            width: `${width}%`,
            background: 'color-mix(in srgb, var(--accent) 26%, transparent)',
            border: '2px solid var(--accent)',
            boxShadow: 'inset 0 0 0 999px rgba(15,181,214,0.04)',
          }}
        />
        {/* playhead */}
        <div className="absolute top-0 bottom-0" style={{ left: `${playhead}%`, width: 2, marginLeft: -1, background: 'var(--pink)', boxShadow: '0 0 6px rgba(255,92,141,.8)', pointerEvents: 'none' }} />
        {/* start handle */}
        <div
          role="slider"
          aria-label="trim start"
          aria-valuemin={0}
          aria-valuemax={dur}
          aria-valuenow={start}
          className="absolute top-[-6px] bottom-[-6px] grid place-items-center cursor-ew-resize"
          style={{ left: `${left}%`, width: 24, marginLeft: -12, touchAction: 'none', zIndex: 3 }}
          onPointerDown={onHandleDown('start')}
          onPointerMove={onHandleMove}
          onPointerUp={endDrag}
          onPointerCancel={endDrag}
        >
          <div className="w-[18px] h-full rounded-[8px] grid place-items-center" style={{ background: 'var(--surface)', border: '2.5px solid var(--accent)', boxShadow: '0 2px 8px rgba(0,0,0,.22)' }}>
            <span style={{ width: 3, height: 16, borderRadius: 2, background: 'var(--accent)', boxShadow: '3px 0 0 var(--accent)', transform: 'translateX(-1.5px)' }} />
          </div>
        </div>
        {/* end handle */}
        <div
          role="slider"
          aria-label="trim end"
          aria-valuemin={0}
          aria-valuemax={dur}
          aria-valuenow={end}
          className="absolute top-[-6px] bottom-[-6px] grid place-items-center cursor-ew-resize"
          style={{ left: `${left + width}%`, width: 24, marginLeft: -12, touchAction: 'none', zIndex: 4 }}
          onPointerDown={onHandleDown('end')}
          onPointerMove={onHandleMove}
          onPointerUp={endDrag}
          onPointerCancel={endDrag}
        >
          <div className="w-[18px] h-full rounded-[8px] grid place-items-center" style={{ background: 'var(--surface)', border: '2.5px solid var(--accent)', boxShadow: '0 2px 8px rgba(0,0,0,.22)' }}>
            <span style={{ width: 3, height: 16, borderRadius: 2, background: 'var(--accent)', boxShadow: '3px 0 0 var(--accent)', transform: 'translateX(-1.5px)' }} />
          </div>
        </div>
      </div>
      <div className="text-[11.5px] muted font-semibold mt-2 leading-5" dir="auto">{t('edTrimHint')}</div>
    </div>
  );
}
