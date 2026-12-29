import { useCallback, useEffect, useMemo, useRef, useState, type ChangeEvent, type KeyboardEvent, type ReactElement, type ReactNode } from 'react';
import {
  Camera,
  Check,
  CheckCheck,
  ChevronRight,
  Download,
  File as FileIcon,
  Film,
  FolderOpen,
  Image as ImageIcon,
  Images,
  Loader2,
  Mic,
  MoreHorizontal,
  Palette,
  Pause,
  Play,
  Plus,
  Send,
  Smile,
  Square,
  Sticker as StickerIcon,
  Trash2,
  X,
} from 'lucide-react';
import { useApp } from '../store/AppContext';
import { useI18n, type TranslationKey } from '../i18n';
import { Avatar } from '../components/Avatar';
import { Sheet, ConfirmDialog } from '../components/Sheet';
import { useMediaUrl, resolveRefToBlob } from '../lib/useMediaUrl';
import { uploadBlob } from '../lib/mediaStore';
import { StickerMedia } from '../components/StickerMedia';
import { stickerMimeOf } from '../lib/stickers';
import { bytes, clamp, cx, hexToRgb, isLightColor, isBigEmoji, seconds, uid } from '../lib/utils';
import { formatDayLabel, formatRelative, formatTime } from '../lib/format';
import type { Message } from '../backend/types';

const QUICK_EMOJIS = ['❤️', '😂', '👍', '🥰', '😘', '🥺', '🤗', '🔥', '😍', '✨', '🌙', '🌸'];
const REACTION_EMOJIS = ['❤️', '😂', '👍', '😮', '🥺', '😍', '🔥', '🙏'];
const BG_PRESETS = [
  { key: 'chatPresetDefault', value: '' },
  { key: 'chatPresetDawn', value: '#fff1e6' },
  { key: 'chatPresetRose', value: '#ffe9ef' },
  { key: 'chatPresetMint', value: '#e6f7f0' },
  { key: 'chatPresetSand', value: '#f6efe3' },
  { key: 'chatPresetLavender', value: '#f0edff' },
  { key: 'chatPresetOcean', value: '#e2f4fb' },
  { key: 'chatPresetNight', value: '#1b2338' },
] as const;
const BUBBLE_PRESETS = [
  { key: 'chatPresetSky', value: '#0fb5d6' },
  { key: 'chatPresetViolet', value: '#8b5cf6' },
  { key: 'chatPresetRose', value: '#ff6b9a' },
  { key: 'chatPresetMint', value: '#10b981' },
  { key: 'chatPresetAmber', value: '#f59e0b' },
  { key: 'chatPresetCoral', value: '#fb7185' },
  { key: 'chatPresetGraphite', value: '#475569' },
] as const;

const MAX_IMAGE = 20;
const MAX_VIDEO = 80;
const MAX_FILE = 50;

export function ChatScreen() {
  const app = useApp();
  const { t, lang } = useI18n();
  const {
    user, partner, partnerName, partnerOnline, partnerLastSeen, now, messages, chatId,
    settings, updateSettings, updateProfile, sendMessage, markChatRead, setReaction, setTab, toast, markGithubRead,
  } = app;

  const [text, setText] = useState('');
  const [plusOpen, setPlusOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [stickersOpen, setStickersOpen] = useState(false);
  const [reactionFor, setReactionFor] = useState<string | null>(null);
  const [lightbox, setLightbox] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const [recording, setRecording] = useState(false);
  const [recElapsed, setRecElapsed] = useState(0);
  const [confirmBgRemove, setConfirmBgRemove] = useState(false);

  const scrollRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const photoRef = useRef<HTMLInputElement>(null);
  const videoRef = useRef<HTMLInputElement>(null);
  const cameraRef = useRef<HTMLInputElement>(null);
  const bgRef = useRef<HTMLInputElement>(null);

  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const streamRef = useRef<MediaStream | null>(null);
  const cancelRecordRef = useRef(false);
  const recordStartRef = useRef(0);
  const recordTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const chatPrefs = settings.chat;
  const bubbleInk = isLightColor(chatPrefs.bubbleColor) ? '#1b2434' : '#ffffff';
  const myStickers = useMemo(() => app.db.stickers.filter((s) => s.ownerId === user?.id), [app.db.stickers, user?.id]);

  // mark incoming as read while this screen is open
  useEffect(() => {
    if (!user || !chatId) return;
    const hasUnread = messages.some((m) => m.senderId !== user.id && !m.readAt);
    if (hasUnread) void markChatRead();
    // Also mark GitHub gifts as seen? no, gifts have their own screen.
    void markGithubRead;
  }, [messages, user, chatId, markChatRead]);

  // scroll to bottom on new messages / opening
  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    el.scrollTop = el.scrollHeight;
  }, [messages.length, chatId]);

  // autosize textarea
  useEffect(() => {
    const ta = textareaRef.current;
    if (!ta) return;
    ta.style.height = 'auto';
    ta.style.height = `${Math.min(ta.scrollHeight, 118)}px`;
  }, [text]);

  // cleanup recorder on unmount
  useEffect(() => {
    return () => {
      if (recordTimerRef.current) clearInterval(recordTimerRef.current);
      streamRef.current?.getTracks().forEach((tr) => tr.stop());
    };
  }, []);

  const prevCount = useRef(messages.length);

  if (!user || !partner) return null;
  const isOnline = partnerOnline;
  const statusLabel = isOnline ? t('onlineNow') : formatRelative(partnerLastSeen, lang, now);

  const doSend = useCallback(
    async (input: Parameters<typeof sendMessage>[0]) => {
      try {
        await sendMessage(input);
      } catch {
        toast(t('uploadFailed'), '⚠️');
      }
    },
    [sendMessage, toast, t]
  );

  const handleSendText = async () => {
    const value = text.trim();
    if (!value || sending) return;
    setSending(true);
    setText('');
    await doSend({ kind: 'text', text: value, bigEmoji: isBigEmoji(value) });
    setSending(false);
    textareaRef.current?.focus();
  };

  const sendQuickEmoji = async (emoji: string) => {
    await doSend({ kind: 'text', text: emoji, bigEmoji: true });
    if (recordTimerRef.current) clearInterval(recordTimerRef.current);
  };

  const onKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      void handleSendText();
    }
  };

  const uploadAndSend = async (file: File, kind: 'image' | 'video' | 'file') => {
    const limitMb = kind === 'image' ? MAX_IMAGE : kind === 'video' ? MAX_VIDEO : MAX_FILE;
    if (file.size > limitMb * 1024 * 1024) {
      toast(t('fileTooLarge', { n: limitMb }), '⚠️');
      return;
    }
    try {
      const ref = await uploadBlob(file);
      await doSend({
        kind,
        media: ref,
        fileName: file.name,
        fileSize: file.size,
        mime: file.type || 'application/octet-stream',
      });
    } catch {
      toast(t('uploadFailed'), '⚠️');
    }
  };

  const onPickFiles = async (e: ChangeEvent<HTMLInputElement>, kind: 'image' | 'video' | 'file') => {
    const files = Array.from(e.target.files ?? []);
    e.target.value = '';
    if (!files.length) return;
    setPlusOpen(false);
    for (const f of files) {
      const actualKind: 'image' | 'video' | 'file' = kind === 'file' && f.type.startsWith('image/') ? 'image' : kind === 'file' && f.type.startsWith('video/') ? 'video' : kind;
      await uploadAndSend(f, actualKind);
    }
  };

  // ---------- voice recording ----------
  const stopRecording = (cancel = false) => {
    cancelRecordRef.current = cancel;
    if (recordTimerRef.current) {
      clearInterval(recordTimerRef.current);
      recordTimerRef.current = null;
    }
    const rec = recorderRef.current;
    if (rec && rec.state !== 'inactive') {
      try {
        rec.stop();
      } catch {
        /* ignore */
      }
    }
    setRecording(false);
  };

  const startRecording = async () => {
    if (recording) return;
    try {
      if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
        toast(t('micUnsupported'), '🎙️');
        return;
      }
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;
      const preferred = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/ogg;codecs=opus'];
      const mime = preferred.find((m) => MediaRecorder.isTypeSupported?.(m)) || '';
      const rec = mime ? new MediaRecorder(stream, { mimeType: mime }) : new MediaRecorder(stream);
      recorderRef.current = rec;
      chunksRef.current = [];
      cancelRecordRef.current = false;
      recordStartRef.current = Date.now();
      setRecElapsed(0);
      rec.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) chunksRef.current.push(ev.data);
      };
      rec.onstop = async () => {
        stream.getTracks().forEach((tr) => tr.stop());
        streamRef.current = null;
        recorderRef.current = null;
        if (cancelRecordRef.current) return;
        const elapsed = (Date.now() - recordStartRef.current) / 1000;
        const blob = new Blob(chunksRef.current, { type: rec.mimeType || 'audio/webm' });
        chunksRef.current = [];
        if (blob.size < 400 || elapsed < 0.4) return;
        try {
          const ref = await uploadBlob(blob);
          await doSend({ kind: 'voice', media: ref, duration: Math.max(1, Math.round(elapsed)), mime: blob.type, fileSize: blob.size });
        } catch {
          toast(t('uploadFailed'), '⚠️');
        }
      };
      rec.start();
      setRecording(true);
      setPlusOpen(false);
      recordTimerRef.current = setInterval(() => {
        const elapsed = (Date.now() - recordStartRef.current) / 1000;
        setRecElapsed(elapsed);
        if (elapsed >= 120) {
          toast(t('recordingTooLong'), '⏱️');
          stopRecording(false);
        }
      }, 200);
    } catch {
      toast(t('micDenied'), '🎙️');
      setRecording(false);
    }
  };

  const toggleRecording = () => {
    if (recording) stopRecording(false);
    else void startRecording();
  };

  // ---------- background image ----------
  const onPickBg = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (file.size > MAX_IMAGE * 1024 * 1024) {
      toast(t('fileTooLarge', { n: MAX_IMAGE }), '⚠️');
      return;
    }
    try {
      const ref = await uploadBlob(file);
      await updateSettings((s) => ({ ...s, chat: { ...s.chat, bgImage: ref } }));
    } catch {
      toast(t('uploadFailed'), '⚠️');
    }
  };

  // ---------- render list ----------
  const rendered: ReactElement[] = [];
  let lastDay = '';
  let lastSender = '';

  for (const m of messages) {
    const day = new Date(m.createdAt).toDateString();
    if (day !== lastDay) {
      lastDay = day;
      lastSender = '';
      rendered.push(
        <div key={`day-${m.id}`} className="day-chip">
          {formatDayLabel(m.createdAt, lang, now)}
        </div>
      );
    }
    const mine = m.senderId === user.id;
    const showAvatar = !mine && lastSender !== m.senderId;
    lastSender = m.senderId;
    rendered.push(
      <MessageBubble
        key={m.id}
        m={m}
        mine={mine}
        showAvatar={showAvatar}
        senderAvatar={partner.avatar}
        senderName={partnerName}
        lang={lang}
        userLang={lang}
        t={t}
        now={now}
        onOpenLightbox={(url) => setLightbox(url)}
        onToggleReaction={(emoji) => void setReaction(m.id, emoji)}
        onOpenReactions={() => setReactionFor(m.id)}
      />
    );
  }

  const reactionTarget = reactionFor ? messages.find((m) => m.id === reactionFor) : null;
  const bgUrlForStyle = chatPrefs.bgImage;
  const blurPx = (clamp(chatPrefs.bgBlur, 0, 100) / 100) * 28;
  const isDefaultBg = !chatPrefs.bgColor;
  const dark = document.documentElement.dataset.theme === 'dark';
  const canvasBg = isDefaultBg ? undefined : dark ? `color-mix(in srgb, ${chatPrefs.bgColor} 22%, var(--chat-fallback))` : chatPrefs.bgColor;

  return (
    <div className="chat-screen" style={{ ['--bubble' as string]: chatPrefs.bubbleColor, ['--bubble-ink' as string]: bubbleInk }}>
      {/* header */}
      <div className="chat-header">
        <button className="icon-btn" onClick={() => setTab('home')} aria-label={t('back')}>
          <ChevronRight size={23} className="ltr:rotate-180" />
        </button>
        <div className="relative">
          <Avatar avatar={partner.avatar} name={partnerName} size={42} showPresence online={isOnline} />
        </div>
        <div className="flex-1 min-w-0">
          <div className="font-extrabold text-[15.5px] leading-tight truncate">{partnerName}</div>
          <div className="text-[11.5px] font-semibold truncate" style={{ color: isOnline ? 'var(--ok)' : 'var(--ink-3)' }}>
            {statusLabel}
          </div>
        </div>
        <button className="icon-btn" onClick={() => setSettingsOpen(true)} aria-label={t('chatSettings')}>
          <MoreHorizontal size={22} />
        </button>
      </div>

      {/* messages canvas */}
      <div
        ref={scrollRef}
        className={cx('chat-canvas thin-scroll', isDefaultBg && 'no-bgcolor')}
        style={canvasBg ? { ['--chat-bg' as string]: canvasBg } : undefined}
        onClick={() => setReactionFor(null)}
      >
        {bgUrlForStyle && <ChatBgImage refStr={bgUrlForStyle} blurPx={blurPx} />}
        {!isDefaultBg && dark && <div className="chat-bg-tint" />}
        <div className="chat-body">
          {messages.length === 0 ? (
            <div className="empty-state" style={{ marginTop: '8vh' }}>
              <div className="empty-emoji">💌</div>
              <div className="empty-title">{t('chatEmptyTitle')}</div>
              <div className="text-[13px] muted max-w-[260px] leading-6">{t('chatEmptySub')}</div>
            </div>
          ) : (
            rendered
          )}
        </div>
      </div>

      {/* composer */}
      <div className="chat-composer-wrap">
        <div className="chat-composer-inner">
          {!recording && (
            <div className="emoji-strip scrollbar-none" aria-label={t('chatEmojiRow')}>
              {QUICK_EMOJIS.map((e) => (
                <button key={e} className="emoji-chip" onClick={() => void sendQuickEmoji(e)} aria-label={e}>
                  {e}
                </button>
              ))}
            </div>
          )}

          {recording ? (
            <div className="flex items-center gap-2.5 px-3 py-2 rounded-[24px]" style={{ background: 'var(--surface)', border: '1px solid var(--line)', boxShadow: 'var(--shadow-sm)' }}>
              <button className="icon-btn" onClick={() => stopRecording(true)} aria-label={t('cancel')} style={{ color: 'var(--danger)' }}>
                <Trash2 size={19} />
              </button>
              <span className="pulse" style={{ width: 10, height: 10, borderRadius: '50%', background: 'var(--danger)' }} />
              <div className="flex-1 min-w-0">
                <div className="text-[13px] font-extrabold" style={{ color: 'var(--danger)' }}>{t('recording')} <span dir="ltr" className="font-mono">{seconds(recElapsed)}</span></div>
                <div className="text-[11px] muted font-semibold truncate">{t('recordingHint')}</div>
              </div>
              <button className="composer-send" style={{ background: 'linear-gradient(135deg,#fb7185,#e11d48)' }} onClick={() => stopRecording(false)} aria-label={t('micStop')}>
                <Send size={19} className="rtl:-scale-x-100" />
              </button>
            </div>
          ) : (
            <div className="composer">
              <button className="composer-btn" onClick={() => setPlusOpen(true)} aria-label={t('msgPlus')}>
                <Plus size={22} />
              </button>
              <div className="composer-input">
                <textarea
                  ref={textareaRef}
                  rows={1}
                  value={text}
                  onChange={(e) => setText(e.target.value)}
                  onKeyDown={onKeyDown}
                  placeholder={t('chatPlaceholder')}
                  aria-label={t('chatPlaceholder')}
                />
              </div>
              {text.trim() ? (
                <button className="composer-send" onClick={() => void handleSendText()} disabled={sending} aria-label={t('send')}>
                  {sending ? <Loader2 size={19} className="animate-spin-slow" /> : <Send size={19} className="rtl:-scale-x-100" />}
                </button>
              ) : (
                <button className="composer-btn" onClick={toggleRecording} aria-label={t('micLabel')} title={t('micLabel')}>
                  <Mic size={21} />
                </button>
              )}
            </div>
          )}
        </div>
      </div>

      {/* hidden inputs */}
      <input ref={fileRef} type="file" multiple className="hidden" onChange={(e) => void onPickFiles(e, 'file')} />
      <input ref={photoRef} type="file" accept="image/*" multiple className="hidden" onChange={(e) => void onPickFiles(e, 'image')} />
      <input ref={videoRef} type="file" accept="video/*" className="hidden" onChange={(e) => void onPickFiles(e, 'video')} />
      <input ref={cameraRef} type="file" accept="image/*" capture="environment" className="hidden" onChange={(e) => void onPickFiles(e, 'image')} />
      <input ref={bgRef} type="file" accept="image/*" className="hidden" onChange={(e) => void onPickBg(e)} />

      {/* plus sheet */}
      <Sheet open={plusOpen} onClose={() => setPlusOpen(false)} title={t('msgPlus')}>
        <div className="grid grid-cols-4 gap-2.5 pb-2">
          <PlusItem icon={<FolderOpen size={22} />} label={t('plusFiles')} color="#0ea5e9" onClick={() => fileRef.current?.click()} />
          <PlusItem icon={<ImageIcon size={22} />} label={t('plusPhotos')} color="#8b5cf6" onClick={() => photoRef.current?.click()} />
          <PlusItem icon={<Film size={22} />} label={t('plusVideo')} color="#ec4899" onClick={() => videoRef.current?.click()} />
          <PlusItem icon={<Camera size={22} />} label={t('plusCamera')} color="#10b981" onClick={() => cameraRef.current?.click()} />
          <PlusItem
            icon={<StickerIcon size={22} />}
            label={t('plusSticker')}
            color="#f59e0b"
            onClick={() => { setPlusOpen(false); setTab('stickers'); }}
          />
          <PlusItem
            icon={<Images size={22} />}
            label={t('stickersLibrary')}
            color="#14b8a6"
            onClick={() => { setPlusOpen(false); setStickersOpen(true); }}
          />
          <PlusItem
            icon={<Palette size={22} />}
            label={t('plusBackground')}
            color="#6366f1"
            onClick={() => { setPlusOpen(false); setSettingsOpen(true); }}
          />
        </div>
      </Sheet>

      {/* saved stickers picker */}
      <Sheet open={stickersOpen} onClose={() => setStickersOpen(false)} title={t('stickersLibrary')}>
        {myStickers.length === 0 ? (
          <div className="empty-state">
            <div className="empty-emoji">💟</div>
            <div className="empty-title">{t('stickersEmpty')}</div>
            <div className="text-[12.5px] muted leading-6">{t('stickersEmptySub')}</div>
            <button className="btn btn-primary btn-sm mt-2" onClick={() => { setStickersOpen(false); setTab('stickers'); }}>
              <StickerIcon size={15} /> {t('stickersTitle')}
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-4 gap-2 pb-2 max-h-[46dvh] overflow-y-auto thin-scroll">
            {myStickers.map((st) => (
              <button
                key={st.id}
                className="checker rounded-2xl p-1.5 border-0 aspect-square grid place-items-center transition-transform active:scale-90"
                onClick={async () => {
                  setStickersOpen(false);
                  await doSend({ kind: 'sticker', media: st.media, mime: stickerMimeOf(st) });
                }}
                title={st.name}
              >
                <StickerMedia media={st.media} kind={st.kind} mime={st.mime} alt={st.name} />
              </button>
            ))}
          </div>
        )}
      </Sheet>

      {/* reactions picker */}
      <Sheet open={!!reactionTarget} onClose={() => setReactionFor(null)} title={t('addReaction')}>
        <div className="flex flex-wrap gap-2 justify-center pb-3">
          {REACTION_EMOJIS.map((e) => (
            <button
              key={e}
              className="w-12 h-12 rounded-2xl grid place-items-center text-[25px] transition-transform active:scale-90"
              style={{ background: 'var(--surface-2)', border: '1px solid var(--line)' }}
              onClick={() => {
                if (reactionTarget) {
                  void setReaction(reactionTarget.id, e);
                  setReactionFor(null);
                }
              }}
            >
              {e}
            </button>
          ))}
        </div>
        {reactionTarget && reactionTarget.reactions && Object.keys(reactionTarget.reactions).length > 0 && (
          <div className="flex items-center justify-center gap-2 pt-2" style={{ borderTop: '1px solid var(--line)' }}>
            <span className="text-xs muted font-semibold">{t('removeReaction')}</span>
            {Object.keys(reactionTarget.reactions).map((e) => (
              <button
                key={e}
                className="px-2.5 py-1 rounded-full text-[14px]"
                style={{ background: 'var(--surface-2)', border: '1px solid var(--line)' }}
                onClick={() => { void setReaction(reactionTarget.id, e); setReactionFor(null); }}
              >
                {e}
              </button>
            ))}
          </div>
        )}
      </Sheet>

      {/* chat settings sheet */}
      <ChatSettingsSheet
        open={settingsOpen}
        onClose={() => setSettingsOpen(false)}
        onPickBg={() => bgRef.current?.click()}
        onAskRemoveBg={() => setConfirmBgRemove(true)}
        meNickname={user.nickname}
        meAvatar={user.avatar}
        meUsername={user.username}
        onSaveNickname={async (nick) => { await updateProfile({ nickname: nick }); toast(t('saved'), '✅'); }}
      />
      <ConfirmDialog
        open={confirmBgRemove}
        onClose={() => setConfirmBgRemove(false)}
        title={t('chatBgRemoveConfirm')}
        confirmLabel={t('chatBgImage')}
        cancelLabel={t('cancel')}
        danger
        onConfirm={() => void updateSettings((s) => ({ ...s, chat: { ...s.chat, bgImage: undefined } }))}
      />

      {/* lightbox */}
      {lightbox && (
        <div
          className="fixed inset-0 z-[80] grid place-items-center p-4"
          style={{ background: 'rgba(3,8,18,.9)', backdropFilter: 'blur(6px)' }}
          onClick={() => setLightbox(null)}
        >
          <button className="icon-btn absolute top-4 end-4" style={{ color: '#fff', background: 'rgba(255,255,255,.12)' }} onClick={() => setLightbox(null)} aria-label={t('close')}>
            <X size={22} />
          </button>
          <img src={lightbox} alt="" className="max-w-full max-h-full rounded-2xl object-contain" onClick={(e) => e.stopPropagation()} />
        </div>
      )}
    </div>
  );
}

/* ---------------- background image ---------------- */
function ChatBgImage({ refStr, blurPx }: { refStr: string; blurPx: number }) {
  const url = useMediaUrl(refStr);
  if (!url) return null;
  return (
    <div className="chat-bg-layer">
      <img src={url} alt="" style={{ filter: `blur(${blurPx}px)`, transform: `scale(${1.06 + blurPx / 140})` }} draggable={false} />
    </div>
  );
}

/* ---------------- plus item ---------------- */
function PlusItem({ icon, label, color, onClick }: { icon: ReactNode; label: string; color: string; onClick: () => void }) {
  return (
    <button className="flex flex-col items-center gap-2 py-3 rounded-[20px] border transition-transform active:scale-95" style={{ background: 'var(--surface-2)', borderColor: 'var(--line)' }} onClick={onClick}>
      <span className="w-11 h-11 rounded-2xl grid place-items-center text-white" style={{ background: `linear-gradient(135deg, ${color}, ${color}cc)` }}>{icon}</span>
      <span className="text-[11.5px] font-bold leading-4 text-center">{label}</span>
    </button>
  );
}

/* ---------------- message bubble ---------------- */
interface BubbleProps {
  m: Message;
  mine: boolean;
  showAvatar: boolean;
  senderAvatar: string;
  senderName: string;
  lang: 'ar' | 'en';
  userLang: 'ar' | 'en';
  now: number;
  t: (key: TranslationKey, vars?: Record<string, string | number>) => string;
  onOpenLightbox: (url: string) => void;
  onToggleReaction: (emoji: string) => void;
  onOpenReactions: () => void;
}

function MessageBubble(props: BubbleProps) {
  const { m, mine, showAvatar, senderAvatar, lang, onOpenLightbox, onToggleReaction, onOpenReactions, t: tr } = props;
  const mediaUrl = useMediaUrl(m.media);
  const [pressTimer, setPressTimer] = useState<ReturnType<typeof setTimeout> | null>(null);
  const longPressed = useRef(false);

  const longPressStart = () => {
    longPressed.current = false;
    const timer = setTimeout(() => {
      longPressed.current = true;
      onOpenReactions();
    }, 480);
    setPressTimer(timer);
  };
  const longPressEnd = () => {
    if (pressTimer) clearTimeout(pressTimer);
    setPressTimer(null);
  };

  const isSticker = m.kind === 'sticker';
  const isBig = m.kind === 'text' && m.bigEmoji;
  const isMedia = m.kind === 'image' || m.kind === 'video';
  const reactionEntries = Object.entries(m.reactions || {}).filter(([, ids]) => ids.length > 0);
  const hasCaption = !!m.text && m.kind !== 'text' && m.kind !== 'sticker';

  return (
    <div className={cx('msg-row', mine ? 'mine' : 'theirs')} data-msg-id={m.id}>
      {!mine && (showAvatar ? <div className="msg-avatar">{senderAvatar.startsWith('data:') ? <img src={senderAvatar} alt="" /> : senderAvatar}</div> : <div style={{ width: 28, flexShrink: 0 }} />)}
      <div className="msg-col">
        <div
          className={cx('bubble', isSticker && 'sticker-bubble', isBig && 'big-emoji-bubble', isMedia && 'media-bubble', hasCaption && 'has-caption')}
          onDoubleClick={() => onToggleReaction('❤️')}
          onTouchStart={longPressStart}
          onTouchEnd={longPressEnd}
          onTouchMove={longPressEnd}
          onContextMenu={(e) => { e.preventDefault(); onOpenReactions(); }}
        >
          {m.kind === 'text' && <span>{m.text}</span>}

          {m.kind === 'sticker' &&
            (mediaUrl ? (
              m.mime?.startsWith('video/') ? (
                <video
                  src={mediaUrl}
                  style={{ width: 132, height: 132, objectFit: 'contain', display: 'block' }}
                  autoPlay
                  loop
                  muted
                  playsInline
                  preload="auto"
                  data-testid="chat-video-sticker"
                />
              ) : (
                <img src={mediaUrl} alt={tr('msgSticker')} style={{ width: 132, height: 132, objectFit: 'contain', display: 'block' }} draggable={false} />
              )
            ) : (
              <span className="text-xs opacity-70">{tr('imageLoadError')}</span>
            ))}

          {m.kind === 'image' &&
            (mediaUrl ? (
              <img className="msg-media" src={mediaUrl} alt={m.text || tr('msgImage')} onClick={() => onOpenLightbox(mediaUrl)} draggable={false} />
            ) : (
              <div className="px-3 py-6 text-xs muted">{tr('imageLoadError')}</div>
            ))}

          {m.kind === 'video' && (
            mediaUrl ? (
              <video className="msg-media" src={mediaUrl} controls playsInline preload="metadata" style={{ maxHeight: 340 }} />
            ) : (
              <div className="px-3 py-6 text-xs muted">{tr('videoUnsupported')}</div>
            )
          )}

          {m.kind === 'voice' && <VoiceMessage url={mediaUrl} duration={m.duration || 0} mine={mine} id={m.id} tr={tr} />}

          {m.kind === 'file' && (
            <div className="file-row">
              <span className="file-icon"><FileIcon size={20} /></span>
              <div className="min-w-0 flex-1">
                <div className="file-name" title={m.fileName}>{m.fileName || tr('msgFile')}</div>
                <div className="text-[11px] opacity-70 font-semibold">{bytes(m.fileSize)}</div>
              </div>
              <button
                className="icon-btn"
                style={{ width: 34, height: 34, color: 'inherit' }}
                aria-label={tr('download')}
                onClick={async () => {
                  if (!mediaUrl) return;
                  const a = document.createElement('a');
                  a.href = mediaUrl;
                  a.download = m.fileName || 'file';
                  a.click();
                }}
              >
                <Download size={18} />
              </button>
            </div>
          )}

          {hasCaption && <div className="msg-bubble-caption">{m.text}</div>}
        </div>

        {/* reactions */}
        {reactionEntries.length > 0 && (
          <div className="reactions-row">
            {reactionEntries.map(([emoji, ids]) => (
              <button key={emoji} className={cx('reaction-chip', mine && 'mine')} onClick={() => onToggleReaction(emoji)}>
                <span className="text-[13px]">{emoji}</span>
                {ids.length > 1 && <span>{ids.length}</span>}
              </button>
            ))}
          </div>
        )}

        <div className="msg-meta">
          <span>{formatTime(m.createdAt, lang)}</span>
          {mine && (
            <>
              <span className="opacity-50">·</span>
              {m.readAt ? (
                <span className="read-state read"><CheckCheck size={13} /> {tr('msgRead')}</span>
              ) : (
                <span className="read-state"><Check size={13} /> {tr('msgSent')}</span>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}

/* ---------------- voice message ---------------- */
function VoiceMessage({ url, duration, mine, id, tr }: { url?: string; duration: number; mine: boolean; id: string; tr: (key: TranslationKey, vars?: Record<string, string | number>) => string }) {
  const audioRef = useRef<HTMLAudioElement>(null);
  const [playing, setPlaying] = useState(false);
  const [current, setCurrent] = useState(0);
  const bars = useMemo(() => {
    let seed = 0;
    for (let i = 0; i < id.length; i++) seed = (seed * 31 + id.charCodeAt(i)) >>> 0;
    const heights: number[] = [];
    for (let i = 0; i < 27; i++) {
      seed = (seed * 1103515245 + 12345) >>> 0;
      heights.push(7 + (seed % 18));
    }
    return heights;
  }, [id]);
  const total = duration || 1;
  const progress = playing || current > 0 ? clamp(current / total, 0, 1) : 0;
  const playedBars = Math.round(progress * bars.length);

  const toggle = () => {
    const a = audioRef.current;
    if (!a) return;
    if (playing) {
      a.pause();
    } else {
      void a.play().catch(() => setPlaying(false));
    }
  };

  return (
    <div className="voice-row">
      <audio
        ref={audioRef}
        src={url}
        preload="metadata"
        onPlay={() => setPlaying(true)}
        onPause={() => setPlaying(false)}
        onEnded={() => { setPlaying(false); setCurrent(0); }}
        onTimeUpdate={(e) => setCurrent(e.currentTarget.currentTime)}
        onLoadedMetadata={(e) => { if (!duration) setCurrent(0); void e; }}
      />
      <button className="voice-play" onClick={toggle} aria-label={playing ? tr('voicePause') : tr('voicePlay')}>
        {playing ? <Pause size={16} /> : <Play size={16} className="rtl:-scale-x-100" />}
      </button>
      <div className="voice-bars" aria-hidden>
        {bars.map((h, i) => (
          <i key={i} className={cx(i < playedBars && 'played')} style={{ height: h }} />
        ))}
      </div>
      <span className="text-[11.5px] font-bold tabular-nums opacity-80" dir="ltr">
        {seconds(playing || current > 0 ? current : duration)}
      </span>
    </div>
  );
}

/* ---------------- chat settings sheet ---------------- */
interface SettingsSheetProps {
  open: boolean;
  onClose: () => void;
  onPickBg: () => void;
  onAskRemoveBg: () => void;
  meNickname: string;
  meAvatar: string;
  meUsername: string;
  onSaveNickname: (nick: string) => Promise<void>;
}

function ChatSettingsSheet({ open, onClose, onPickBg, onAskRemoveBg, meNickname, onSaveNickname }: SettingsSheetProps) {
  const { t, lang, setLang } = useI18n();
  const { settings, updateSettings, user, partner, partnerName, updateProfile, db, toast } = useApp();
  const [nick, setNick] = useState(meNickname);
  const [savingNick, setSavingNick] = useState(false);
  const [partnerAlias, setPartnerAlias] = useState(settings.partnerNickname ?? '');
  const bgUrl = useMediaUrl(settings.chat.bgImage);
  const chatPrefs = settings.chat;

  useEffect(() => {
    if (open) {
      setNick(meNickname);
      setPartnerAlias(settings.partnerNickname ?? '');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, meNickname]);

  const saveNick = async () => {
    if (!nick.trim() || savingNick) return;
    setSavingNick(true);
    await onSaveNickname(nick.trim());
    setSavingNick(false);
  };

  const setChat = (patch: Partial<typeof chatPrefs>) => updateSettings((s) => ({ ...s, chat: { ...s.chat, ...patch } }));
  void partner; void partnerName; void db; void user; void setLang; void lang;

  return (
    <Sheet open={open} onClose={onClose} title={t('chatSettings')} sub={t('chatSettingsSub')}>
      <div className="flex flex-col gap-5 pb-2">
        {/* background image with the blur wheel directly underneath */}
        <section>
          <div className="label">{t('chatBgImage')}</div>
          {bgUrl ? (
            <div className="rounded-[22px] overflow-hidden p-3" style={{ background: 'var(--surface-2)', border: '1px solid var(--line)' }}>
              <div className="relative rounded-2xl overflow-hidden h-[132px]" style={{ background: '#0b1322' }}>
                <img
                  src={bgUrl}
                  alt=""
                  className="absolute inset-0 w-full h-full object-cover"
                  style={{ filter: `blur(${(clamp(chatPrefs.bgBlur, 0, 100) / 100) * 28}px)`, transform: `scale(${1.06 + chatPrefs.bgBlur / 140})` }}
                />
              </div>
              {/* blur wheel */}
              <div className="mt-3.5 px-1">
                <div className="flex items-center justify-between mb-2">
                  <span className="text-[12.5px] font-bold sub">{t('chatBlur')}</span>
                  <span className="pill pill-accent tabular-nums" style={{ minWidth: 52, justifyContent: 'center' }}>{Math.round(clamp(chatPrefs.bgBlur, 0, 100))}%</span>
                </div>
                <div className="flex items-center gap-2.5">
                  <span className="text-[10.5px] font-extrabold muted">0%</span>
                  <input
                    type="range"
                    min={0}
                    max={100}
                    step={1}
                    value={Math.round(clamp(chatPrefs.bgBlur, 0, 100))}
                    onChange={(e) => void setChat({ bgBlur: Number(e.target.value) })}
                    className="range flex-1"
                    aria-label={t('chatBlur')}
                  />
                  <span className="text-[10.5px] font-extrabold muted">100%</span>
                </div>
              </div>
              <div className="flex gap-2 mt-3.5">
                <button className="btn btn-ghost btn-sm flex-1" onClick={onPickBg}>{t('chatBgChange')}</button>
                <button className="btn btn-danger btn-sm flex-1" onClick={onAskRemoveBg}><Trash2 size={14} /> {t('chatBgRemove')}</button>
              </div>
            </div>
          ) : (
            <button className="dropzone" style={{ padding: '16px 14px' }} onClick={onPickBg}>
              <div className="flex items-center justify-center gap-2 text-[13px] font-extrabold" style={{ color: 'var(--accent-2)' }}>
                <ImageIcon size={17} /> {t('chatBgChoose')}
              </div>
              <div className="text-[11.5px] muted font-semibold mt-1">PNG · JPG · WEBP</div>
            </button>
          )}
        </section>

        {/* bg color */}
        <section>
          <div className="label">{t('chatBgColor')}</div>
          <div className="flex flex-wrap gap-2.5 items-center">
            {BG_PRESETS.map((p) => (
              <button
                key={p.key}
                className={cx('swatch', p.value === '' && 'auto', chatPrefs.bgColor === p.value && 'active')}
                style={p.value ? { background: p.value } : undefined}
                title={t(p.key)}
                aria-label={t(p.key)}
                onClick={() => void setChat({ bgColor: p.value })}
              />
            ))}
          </div>
          <div className="text-[11.5px] muted font-semibold mt-2">{t(BG_PRESETS.find((p) => p.value === chatPrefs.bgColor)?.key ?? 'chatPresetDefault')}</div>
        </section>

        {/* bubble color */}
        <section>
          <div className="label">{t('chatBubbleColor')}</div>
          <div className="flex flex-wrap gap-2.5 items-center">
            {BUBBLE_PRESETS.map((p) => (
              <button
                key={p.key}
                className={cx('swatch', chatPrefs.bubbleColor.toLowerCase() === p.value && 'active')}
                style={{ background: p.value }}
                title={t(p.key)}
                aria-label={t(p.key)}
                onClick={() => void setChat({ bubbleColor: p.value })}
              />
            ))}
          </div>
          {/* live preview */}
          <div className="mt-3 flex items-end gap-2">
            <div className="rounded-[18px] px-3.5 py-2 text-[13px] font-semibold" style={{ background: 'var(--surface)', border: '1px solid var(--line)' }}>{t('chatPlaceholder')}</div>
            <div className="rounded-[18px] px-3.5 py-2 text-[13px] font-bold ms-auto" style={{ background: chatPrefs.bubbleColor, color: isLightColor(chatPrefs.bubbleColor) ? '#1b2434' : '#fff', boxShadow: `0 8px 18px ${hexToRgb(chatPrefs.bubbleColor) ? `rgba(${hexToRgb(chatPrefs.bubbleColor).join(',')},.28)` : 'transparent'}` }}>
              {t('giftSent')}
            </div>
          </div>
        </section>

        <div className="divider" style={{ margin: 0 }} />

        {/* nicknames */}
        <section className="flex flex-col gap-3">
          <div>
            <label className="label">{t('chatNickname')}</label>
            <div className="flex gap-2">
              <input className="field" value={nick} maxLength={40} onChange={(e) => setNick(e.target.value)} placeholder={meNickname} />
              <button className="btn btn-primary" onClick={() => void saveNick()} disabled={savingNick || !nick.trim() || nick.trim() === meNickname}>
                {savingNick ? <Loader2 size={16} className="animate-spin-slow" /> : null} {t('save')}
              </button>
            </div>
            <div className="text-[11px] muted font-semibold mt-1.5">{t('chatNicknameHint')}</div>
          </div>
          <div>
            <label className="label">{t('settingsPartnerNickname')}</label>
            <div className="flex gap-2">
              <input className="field" value={partnerAlias} maxLength={40} onChange={(e) => setPartnerAlias(e.target.value)} placeholder={partner?.nickname ?? ''} />
              <button
                className="btn btn-soft"
                onClick={async () => {
                  await updateSettings((s) => ({ ...s, partnerNickname: partnerAlias.trim() || undefined }));
                  toast(t('settingsSaved'), '✅');
                }}
              >
                {t('save')}
              </button>
            </div>
            <div className="text-[11px] muted font-semibold mt-1.5">{t('settingsPartnerNicknameHint')}</div>
          </div>
        </section>

        <div className="divider" style={{ margin: 0 }} />

        {/* theme & language */}
        <section className="flex flex-col gap-3">
          <div>
            <div className="label">{t('settingsTheme')}</div>
            <div className="segmented">
              {(['light', 'dark', 'system'] as const).map((th) => (
                <button key={th} className={settings.theme === th ? 'active' : ''} onClick={() => void updateSettings((s) => ({ ...s, theme: th }))}>
                  {t(th === 'light' ? 'settingsThemeLight' : th === 'dark' ? 'settingsThemeDark' : 'settingsThemeSystem')}
                </button>
              ))}
            </div>
          </div>
          <div>
            <div className="label">{t('settingsLanguage')}</div>
            <div className="segmented">
              <button className={settings.lang === 'ar' ? 'active' : ''} onClick={() => void updateSettings((s) => ({ ...s, lang: 'ar' }))}>{t('settingsLangAr')}</button>
              <button className={settings.lang === 'en' ? 'active' : ''} onClick={() => void updateSettings((s) => ({ ...s, lang: 'en' }))}>{t('settingsLangEn')}</button>
            </div>
          </div>
        </section>
      </div>
    </Sheet>
  );
}
