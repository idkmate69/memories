export function cx(...parts: Array<string | false | null | undefined>): string {
  return parts.filter(Boolean).join(' ');
}

export function clamp(n: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, n));
}

export function bytes(n?: number): string {
  if (!n) return '';
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  return `${(n / 1024 / 1024).toFixed(1)} MB`;
}

export function seconds(total: number): string {
  const s = Math.max(0, Math.round(total));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

export function hexToRgb(hex: string): [number, number, number] {
  let h = hex.replace('#', '').trim();
  if (h.length === 3) h = h.split('').map((c) => c + c).join('');
  const num = parseInt(h, 16);
  if (Number.isNaN(num)) return [15, 181, 214];
  return [(num >> 16) & 255, (num >> 8) & 255, num & 255];
}

export function rgba(hex: string, alpha: number): string {
  const [r, g, b] = hexToRgb(hex);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

export function isLightColor(hex: string): boolean {
  const [r, g, b] = hexToRgb(hex);
  return (0.299 * r + 0.587 * g + 0.114 * b) / 255 > 0.62;
}

export function shade(hex: string, amount: number): string {
  const [r, g, b] = hexToRgb(hex).map((v) => clamp(Math.round(v + amount), 0, 255));
  return `#${[r, g, b].map((v) => v.toString(16).padStart(2, '0')).join('')}`;
}

export function uid(prefix = 'id'): string {
  const rand =
    typeof crypto !== 'undefined' && 'randomUUID' in crypto
      ? crypto.randomUUID().slice(0, 8)
      : Math.random().toString(36).slice(2, 10);
  return `${prefix}-${Date.now().toString(36)}-${rand}`;
}

export async function hashPassword(password: string): Promise<string> {
  const data = new TextEncoder().encode(`memories::${password}`);
  if (typeof crypto !== 'undefined' && crypto.subtle) {
    const buf = await crypto.subtle.digest('SHA-256', data);
    return Array.from(new Uint8Array(buf))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
  }
  // Tiny fallback (only for non-secure test environments)
  let h = 2166136261;
  for (const b of data) {
    h ^= b;
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0).toString(16);
}

export function randomPassword(length = 14): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789!@#$%';
  const arr = new Uint32Array(length);
  crypto.getRandomValues(arr);
  return Array.from(arr)
    .map((n) => chars[n % chars.length])
    .join('');
}

/** Detect if a text is made only of a few emoji (so it can be rendered big). */
export function isBigEmoji(text: string): boolean {
  const t = text.trim();
  if (!t) return false;
  try {
    const seg = new Intl.Segmenter('en', { granularity: 'grapheme' });
    // Ignore plain whitespace between emoji ("❤️ 🥺" is still just emoji).
    const parts = Array.from(seg.segment(t), (s) => s.segment).filter((p) => p.trim().length > 0);
    if (parts.length === 0 || parts.length > 3) return false;
    return parts.every((p) => {
      if (!/\p{Extended_Pictographic}|\p{Regional_Indicator}|\u20E3/u.test(p)) return false;
      // Keycap emoji (1️⃣, #️⃣) keep their base digit/hash; any other letter or digit means text.
      const rest = p.replace(/[0-9#*]\uFE0F?\u20E3/g, '');
      return rest.length === 0 || !/[a-zA-Z0-9\u0600-\u06FF]/.test(rest);
    });
  } catch {
    return t.length <= 12 && /^\p{Extended_Pictographic}+$/u.test(t);
  }
}

/** Resize an image file to a small data URL (for avatars). */
export async function fileToSmallDataUrl(file: File, size = 160, quality = 0.82): Promise<string> {
  const url = URL.createObjectURL(file);
  try {
    const img = await loadImage(url);
    const canvas = document.createElement('canvas');
    const scale = Math.min(1, size / Math.max(img.naturalWidth, img.naturalHeight));
    canvas.width = Math.max(1, Math.round(img.naturalWidth * scale));
    canvas.height = Math.max(1, Math.round(img.naturalHeight * scale));
    const ctx = canvas.getContext('2d')!;
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL('image/jpeg', quality);
  } finally {
    URL.revokeObjectURL(url);
  }
}

export function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('image-load-failed'));
    img.src = src;
  });
}

export function isTouchDevice(): boolean {
  return typeof window !== 'undefined' && ('ontouchstart' in window || navigator.maxTouchPoints > 0);
}

export function isElectron(): boolean {
  const bridge = typeof window !== 'undefined' ? window.memoriesDesktop : undefined;
  if (bridge?.isDesktop) return true;
  return typeof navigator !== 'undefined' && /Electron/i.test(navigator.userAgent);
}

export function platformName(): string {
  if (typeof navigator === 'undefined') return 'Web';
  if (isElectron()) return 'Windows';
  const ua = navigator.userAgent;
  if (/Android/i.test(ua)) return 'Android';
  if (/iPhone|iPad|iPod/i.test(ua)) return 'iOS';
  if (/Windows/i.test(ua)) return 'Windows Web';
  if (/Mac/i.test(ua)) return 'macOS';
  return 'Web';
}
