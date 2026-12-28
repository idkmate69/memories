import type { GiftType } from '../backend/types';

export interface GiftTemplate {
  id: string;
  type: GiftType;
  nameAr: string;
  nameEn: string;
  emoji: string;
  /** css gradient for card background */
  background: string;
  /** foreground text color */
  ink: string;
  sub: string; // secondary text color rgba
  deco: string[];
}

export const CARD_TEMPLATES: GiftTemplate[] = [
  {
    id: 'love', type: 'card', nameAr: 'قلبي لك', nameEn: 'My heart is yours', emoji: '❤️',
    background: 'linear-gradient(140deg, #ff5f7e 0%, #ff8fa3 45%, #ffb3c6 100%)', ink: '#ffffff', sub: 'rgba(255,255,255,.82)', deco: ['❤️', '💕', '✨', '💗'],
  },
  {
    id: 'rose', type: 'card', nameAr: 'وردة', nameEn: 'A rose', emoji: '🌹',
    background: 'linear-gradient(140deg, #ffe4ec 0%, #ffc2d4 50%, #ffd9e3 100%)', ink: '#8a1740', sub: 'rgba(138,23,64,.7)', deco: ['🌹', '🌸', '💮', '🍃'],
  },
  {
    id: 'hug', type: 'card', nameAr: 'حضن دافئ', nameEn: 'Warm hug', emoji: '🤗',
    background: 'linear-gradient(140deg, #ffb347 0%, #ffcc80 50%, #ffe0b2 100%)', ink: '#5d3300', sub: 'rgba(93,51,0,.72)', deco: ['🤗', '🧸', '🌤️', '💛'],
  },
  {
    id: 'miss', type: 'card', nameAr: 'اشتقت لك', nameEn: 'Missing you', emoji: '🌙',
    background: 'linear-gradient(140deg, #2b2f77 0%, #4a4fa3 50%, #7b6fc7 100%)', ink: '#ffffff', sub: 'rgba(255,255,255,.8)', deco: ['🌙', '⭐', '✨', '🪐'],
  },
  {
    id: 'apology', type: 'card', nameAr: 'آسف', nameEn: 'Sorry', emoji: '🕊️',
    background: 'linear-gradient(140deg, #d7f2ec 0%, #bfe6e0 50%, #e8f7f4 100%)', ink: '#0f4c4c', sub: 'rgba(15,76,76,.7)', deco: ['🕊️', '🤍', '🌿', '🫧'],
  },
  {
    id: 'celebrate', type: 'card', nameAr: 'مبروك', nameEn: 'Congrats', emoji: '🎉',
    background: 'linear-gradient(140deg, #7c3aed 0%, #a855f7 45%, #f0abfc 100%)', ink: '#ffffff', sub: 'rgba(255,255,255,.82)', deco: ['🎉', '🎊', '🥳', '✨'],
  },
  {
    id: 'morning', type: 'card', nameAr: 'صباح الخير', nameEn: 'Good morning', emoji: '☀️',
    background: 'linear-gradient(140deg, #56ccf2 0%, #9be7ff 50%, #e0f7ff 100%)', ink: '#083b54', sub: 'rgba(8,59,84,.72)', deco: ['☀️', '☁️', '🌤️', '🤍'],
  },
  {
    id: 'forever', type: 'card', nameAr: 'للأبد', nameEn: 'Forever', emoji: '💍',
    background: 'linear-gradient(140deg, #1f2937 0%, #374151 40%, #b48a3c 130%)', ink: '#fff7e6', sub: 'rgba(255,247,230,.78)', deco: ['💍', '🌙', '✨', '🥂'],
  },
];

export const SURPRISE_TEMPLATES: GiftTemplate[] = [
  {
    id: 'box', type: 'surprise', nameAr: 'صندوق مفاجآت', nameEn: 'Surprise box', emoji: '🎁',
    background: 'linear-gradient(140deg, #4f46e5 0%, #7c3aed 45%, #ec4899 100%)', ink: '#ffffff', sub: 'rgba(255,255,255,.82)', deco: ['🎁', '🎀', '✨', '💝'],
  },
  {
    id: 'envelope', type: 'surprise', nameAr: 'ظرف مغلق', nameEn: 'Sealed envelope', emoji: '💌',
    background: 'linear-gradient(140deg, #ff7e9d 0%, #ff9eb5 50%, #ffd1dc 100%)', ink: '#ffffff', sub: 'rgba(255,255,255,.85)', deco: ['💌', '💘', '🌸', '✨'],
  },
  {
    id: 'star', type: 'surprise', nameAr: 'نجمة الأمنيات', nameEn: 'Wish star', emoji: '🌟',
    background: 'linear-gradient(140deg, #0f172a 0%, #312e81 55%, #6d28d9 100%)', ink: '#ffffff', sub: 'rgba(255,255,255,.8)', deco: ['🌟', '🌠', '✨', '🪐'],
  },
  {
    id: 'cake', type: 'surprise', nameAr: 'كعكة الاحتفال', nameEn: 'Celebration cake', emoji: '🎂',
    background: 'linear-gradient(140deg, #ffb199 0%, #ff8fab 50%, #ffd6e0 100%)', ink: '#5b1b33', sub: 'rgba(91,27,51,.72)', deco: ['🎂', '🍓', '🎈', '✨'],
  },
];

export const PAGE_TEMPLATES: GiftTemplate[] = [
  {
    id: 'story', type: 'page', nameAr: 'رسالة طويلة', nameEn: 'Long letter', emoji: '📖',
    background: 'linear-gradient(150deg, #fff1f2 0%, #ffe4e6 45%, #fecdd3 100%)', ink: '#4c0519', sub: 'rgba(76,5,25,.72)', deco: ['📖', '🖋️', '🌷', '💌'],
  },
  {
    id: 'album', type: 'page', nameAr: 'ألبوم صور', nameEn: 'Photo album', emoji: '🖼️',
    background: 'linear-gradient(150deg, #e0f2fe 0%, #bae6fd 45%, #f0f9ff 100%)', ink: '#0c4a6e', sub: 'rgba(12,74,110,.72)', deco: ['🖼️', '📷', '🩵', '✨'],
  },
  {
    id: 'loveletter', type: 'page', nameAr: 'رسالة حب', nameEn: 'Love letter', emoji: '💌',
    background: 'linear-gradient(150deg, #f5f3ff 0%, #ede9fe 45%, #fce7f3 100%)', ink: '#3b0764', sub: 'rgba(59,7,100,.72)', deco: ['💌', '💜', '🕊️', '✨'],
  },
];

export const MEDIA_TEMPLATES: GiftTemplate[] = [
  {
    id: 'polaroid', type: 'media', nameAr: 'بولارويد', nameEn: 'Polaroid', emoji: '📸',
    background: 'linear-gradient(140deg, #fef3c7 0%, #fde68a 45%, #fff7ed 100%)', ink: '#78350f', sub: 'rgba(120,53,15,.72)', deco: ['📸', '✨', '💛', '🖼️'],
  },
  {
    id: 'cinema', type: 'media', nameAr: 'سينما', nameEn: 'Cinema', emoji: '🎬',
    background: 'linear-gradient(140deg, #111827 0%, #1e3a8a 55%, #312e81 100%)', ink: '#ffffff', sub: 'rgba(255,255,255,.8)', deco: ['🎬', '🎞️', '🍿', '✨'],
  },
  {
    id: 'frame', type: 'media', nameAr: 'إطار ورد', nameEn: 'Rose frame', emoji: '🖼️',
    background: 'linear-gradient(140deg, #ffe4e6 0%, #fecdd3 45%, #fff1f2 100%)', ink: '#881337', sub: 'rgba(136,19,55,.72)', deco: ['🖼️', '🌷', '💗', '✨'],
  },
];

export const ALL_TEMPLATES: GiftTemplate[] = [...CARD_TEMPLATES, ...SURPRISE_TEMPLATES, ...PAGE_TEMPLATES, ...MEDIA_TEMPLATES];

export function templateMeta(type: GiftType, id: string): GiftTemplate {
  const list =
    type === 'card' ? CARD_TEMPLATES : type === 'surprise' ? SURPRISE_TEMPLATES : type === 'page' ? PAGE_TEMPLATES : type === 'media' ? MEDIA_TEMPLATES : CARD_TEMPLATES;
  return list.find((t) => t.id === id) ?? list[0];
}

export function templateName(tpl: GiftTemplate, lang: 'ar' | 'en'): string {
  return lang === 'ar' ? tpl.nameAr : tpl.nameEn;
}
