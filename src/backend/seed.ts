import type { DBShape } from './types';
import { defaultSettings } from '../lib/format';
import { hashPassword } from '../lib/utils';

export const SEED_USERNAMES = {
  hozy: 'hozy_501',
  malak: '6oo6il',
} as const;

export const SEED_PASSWORDS = {
  hozy: 'Hozy@Memories2026',
  // Temporary password for Malak's first sign-in; she is asked to pick her own right after.
  malak: 'Malak@2026',
};

export function seedDevices(now: number) {
  return [
    {
      id: 'dev-hozy-pc',
      userId: 'hozy',
      name: 'Memories for Windows',
      platform: 'Windows 10',
      lastSeenAt: now - 12 * 60000,
      push: true,
    },
    {
      id: 'dev-malak-phone',
      userId: 'malak',
      name: 'Redmi Note 14 Pro 5G',
      platform: 'Android',
      lastSeenAt: now - 6 * 60000,
      push: true,
    },
  ];
}

export const APP_VERSION = '1.0.0';
export const GITHUB_GIFTS_ACCOUNT = 'idkmate69';
export const GITHUB_GIFTS_TOPIC = 'gift';

export function svgUrl(svg: string): string {
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg.replace(/\s+/g, ' ').trim())}`;
}

export const SEED_IMAGES = {
  sunset: svgUrl(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 600">
    <defs>
      <linearGradient id="sky" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stop-color="#2b1055"/><stop offset="0.45" stop-color="#d76d77"/><stop offset="0.78" stop-color="#ffaf7b"/><stop offset="1" stop-color="#ffe29f"/>
      </linearGradient>
      <radialGradient id="sun" cx="0.5" cy="0.5" r="0.5"><stop offset="0" stop-color="#fff7d6"/><stop offset="1" stop-color="#ffcf6b" stop-opacity="0"/></radialGradient>
    </defs>
    <rect width="800" height="600" fill="url(#sky)"/>
    <circle cx="560" cy="360" r="190" fill="url(#sun)"/>
    <circle cx="560" cy="360" r="62" fill="#fff1c9"/>
    <path d="M0 470 Q200 400 400 465 T800 450 V600 H0Z" fill="#3b1d52" opacity=".78"/>
    <path d="M0 520 Q220 470 440 520 T800 505 V600 H0Z" fill="#1d0f33" opacity=".9"/>
    <g fill="#fff" opacity=".85"><circle cx="110" cy="90" r="2.5"/><circle cx="220" cy="60" r="1.8"/><circle cx="330" cy="120" r="2.2"/><circle cx="470" cy="70" r="2"/><circle cx="650" cy="110" r="2.4"/><circle cx="710" cy="50" r="1.7"/></g>
    <path d="M170 170 c-18 -40 -78 -26 -64 24 c10 36 64 66 64 66 s54 -30 64 -66 c14 -50 -46 -64 -64 -24Z" fill="#fff" opacity=".9"/>
    <text x="170" y="530" text-anchor="middle" font-family="Segoe UI, sans-serif" font-size="34" fill="#ffe8ef" font-weight="700">H &amp; M</text>
  </svg>`),
  rose: svgUrl(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 600 600">
    <defs><radialGradient id="bg" cx="0.5" cy="0.4" r="0.8"><stop offset="0" stop-color="#fff5f7"/><stop offset="1" stop-color="#ffd9e3"/></radialGradient>
    <linearGradient id="p" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#ff7aa2"/><stop offset="1" stop-color="#d81b60"/></linearGradient></defs>
    <rect width="600" height="600" rx="48" fill="url(#bg)"/>
    <g transform="translate(300 250)">
      <path d="M0 60 C-120 -40 -190 40 -90 100 C-40 130 0 90 0 60 C0 90 40 130 90 100 C190 40 120 -40 0 60Z" fill="#4caf7d" opacity=".85"/>
      <circle cx="0" cy="0" r="118" fill="url(#p)"/>
      <circle cx="-18" cy="-20" r="82" fill="#ff5c8d" opacity=".85"/>
      <circle cx="8" cy="8" r="48" fill="#c2185b" opacity=".8"/>
      <path d="M-60 -52 C-20 -90 45 -80 62 -38" fill="none" stroke="#ffd0de" stroke-width="10" stroke-linecap="round" opacity=".8"/>
      <path d="M0 170 C6 260 -10 330 -40 380" fill="none" stroke="#2e7d52" stroke-width="12" stroke-linecap="round"/>
      <path d="M-8 250 C40 230 80 250 100 280 C60 300 20 290 -8 268Z" fill="#43a36e"/>
    </g>
    <text x="300" y="560" text-anchor="middle" font-family="Segoe UI, sans-serif" font-size="30" fill="#b0134f" font-weight="700">Just for you</text>
  </svg>`),
  memory1: svgUrl(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 700 500">
    <defs><linearGradient id="a" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#a8edea"/><stop offset="1" stop-color="#fed6e3"/></linearGradient></defs>
    <rect width="700" height="500" fill="url(#a)"/>
    <circle cx="520" cy="130" r="58" fill="#fff3c4"/><circle cx="520" cy="130" r="90" fill="#fff3c4" opacity=".35"/>
    <path d="M0 360 Q170 280 340 350 T700 330 V500 H0Z" fill="#7fc8c4" opacity=".75"/>
    <path d="M0 410 Q200 360 420 420 T700 400 V500 H0Z" fill="#4f9ea3" opacity=".8"/>
    <g fill="#264653"><circle cx="290" cy="360" r="22"/><rect x="282" y="378" width="16" height="62" rx="7"/><circle cx="335" cy="365" r="20"/><rect x="328" y="382" width="15" height="56" rx="7"/></g>
    <path d="M262 300 q42 -34 84 0" fill="none" stroke="#e76f8f" stroke-width="7" stroke-linecap="round" opacity=".8"/>
    <text x="350" y="90" text-anchor="middle" font-family="Segoe UI, sans-serif" font-size="26" fill="#1d6f74" font-weight="700">our little moments</text>
  </svg>`),
  memory2: svgUrl(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 700 500">
    <defs><linearGradient id="b" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fde2e4"/><stop offset="1" stop-color="#f8c8dc"/></linearGradient></defs>
    <rect width="700" height="500" fill="url(#b)"/>
    <g fill="#ff8fab" opacity=".9"><path d="M220 200 c-14 -30 -60 -20 -50 18 c8 28 50 52 50 52 s42 -24 50 -52 c10 -38 -36 -48 -50 -18Z"/><path d="M470 150 c-10 -22 -44 -14 -36 14 c6 20 36 38 36 38 s30 -18 36 -38 c8 -28 -26 -36 -36 -14Z"/><path d="M520 330 c-12 -26 -52 -17 -43 16 c7 24 43 45 43 45 s36 -21 43 -45 c9 -33 -31 -42 -43 -16Z"/></g>
    <g fill="#fff" opacity=".85"><circle cx="120" cy="110" r="26"/><circle cx="160" cy="130" r="34"/><circle cx="205" cy="112" r="24"/><rect x="112" y="128" width="108" height="34" rx="17"/></g>
    <g fill="#fff" opacity=".7"><circle cx="560" cy="230" r="16"/><circle cx="585" cy="245" r="22"/><circle cx="615" cy="232" r="15"/><rect x="556" y="242" width="72" height="24" rx="12"/></g>
    <text x="350" y="440" text-anchor="middle" font-family="Segoe UI, sans-serif" font-size="32" fill="#b03060" font-weight="700">You + Me</text>
  </svg>`),
  heartSticker: svgUrl(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 256 256">
    <g fill="#ff5c8d">
      <circle cx="128" cy="70" r="20"/><circle cx="96" cy="86" r="20"/><circle cx="160" cy="86" r="20"/><circle cx="70" cy="114" r="20"/><circle cx="186" cy="114" r="20"/>
      <circle cx="60" cy="146" r="20"/><circle cx="196" cy="146" r="20"/><circle cx="76" cy="176" r="20"/><circle cx="180" cy="176" r="20"/><circle cx="100" cy="200" r="20"/><circle cx="156" cy="200" r="20"/><circle cx="128" cy="220" r="20"/>
    </g>
    <g fill="#ffb3c9"><circle cx="104" cy="104" r="8"/><circle cx="152" cy="104" r="8"/></g>
  </svg>`),
  sparkleSticker: svgUrl(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 256 256">
    <g fill="#ffc247"><path d="M128 20 l18 48 48 18 -48 18 -18 48 -18 -48 -48 -18 48 -18Z"/></g>
    <g fill="#7cd4f5"><path d="M60 150 l10 26 26 10 -26 10 -10 26 -10 -26 -26 -10 26 -10Z"/><path d="M196 160 l9 22 22 9 -22 9 -9 22 -9 -22 -22 -9 22 -9Z"/></g>
    <g fill="#ff8fab"><circle cx="128" cy="86" r="6"/></g>
  </svg>`),
  avatarHozy: svgUrl(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 128 128"><rect width="128" height="128" rx="64" fill="#0ea5e9"/><text x="64" y="86" font-size="64" text-anchor="middle">🌙</text></svg>`),
};

const SEED_FILE = `data:text/plain;charset=utf-8,${encodeURIComponent(
  'خطتنا لرحلة نهاية الأسبوع 💙\n\n1. نروح لمقهى نحبه سوا\n2. نتمشى وقت الغروب\n3. نصور صور جديدة للذكريات\n4. نرجع البيت ناكل شي حلو\n\n— Hozy'
)}`;

export async function createSeedDb(): Promise<DBShape> {
  const now = Date.now();
  const [hozyHash, malakHash] = await Promise.all([
    hashPassword(SEED_PASSWORDS.hozy),
    hashPassword(SEED_PASSWORDS.malak),
  ]);
  const chatId = 'dm:hozy:malak';
  const min = 60000;

  const db: DBShape = {
    users: [
      {
        id: 'hozy',
        username: SEED_USERNAMES.hozy,
        nickname: 'Hozy',
        avatar: '🌙',
        accent: '#0ea5e9',
        createdAt: now - 200 * 86400000,
        passwordHash: hozyHash,
        isAdmin: true,
      },
      {
        id: 'malak',
        username: SEED_USERNAMES.malak,
        nickname: 'Malak',
        avatar: '🌸',
        accent: '#ec4899',
        createdAt: now - 200 * 86400000,
        passwordHash: malakHash,
        mustChangePassword: true,
        isAdmin: false,
      },
    ],
    chats: [{ id: chatId, participants: ['hozy', 'malak'] }],
    messages: [
      {
        id: 'msg-seed-1', chatId, senderId: 'hozy', kind: 'text', text: 'مساء الخير يا ملاك 🌙', reactions: {},
        createdAt: now - 95 * min, deliveredAt: now - 95 * min, readAt: now - 94 * min,
      },
      {
        id: 'msg-seed-2', chatId, senderId: 'malak', kind: 'text', text: 'مساء النور يا Hozy ❤️', reactions: { '❤️': ['hozy'] },
        createdAt: now - 93 * min, deliveredAt: now - 93 * min, readAt: now - 92 * min,
      },
      {
        id: 'msg-seed-3', chatId, senderId: 'hozy', kind: 'image', media: SEED_IMAGES.sunset, text: 'شفت هالغروب وتذكرتك', reactions: { '🥺': ['malak'], '❤️': ['malak'] },
        createdAt: now - 80 * min, deliveredAt: now - 80 * min, readAt: now - 78 * min,
      },
      {
        id: 'msg-seed-4', chatId, senderId: 'malak', kind: 'text', text: '🥺❤️', bigEmoji: true, reactions: {},
        createdAt: now - 77 * min, deliveredAt: now - 77 * min, readAt: now - 76 * min,
      },
      {
        id: 'msg-seed-5', chatId, senderId: 'malak', kind: 'file', media: SEED_FILE, fileName: 'خطتنا_لرحلة.txt', fileSize: 190, mime: 'text/plain', text: 'جهزت لنا خطة رحلة نهاية الأسبوع 😍', reactions: {},
        createdAt: now - 60 * min, deliveredAt: now - 60 * min, readAt: now - 55 * min,
      },
      {
        id: 'msg-seed-6', chatId, senderId: 'hozy', kind: 'text', text: 'خطة جميلة! أنا مسؤول عن المفاجأة 🎁', reactions: {},
        createdAt: now - 20 * min, deliveredAt: now - 20 * min, readAt: null,
      },
    ],
    gifts: [
      {
        id: 'gift-seed-1', type: 'card', template: 'love', fromId: 'hozy', toId: 'malak',
        title: 'لأنك أجمل شيء صار لي',
        message: 'ملاك…\nكل يوم يمر فيني وأنا أشكر الله على وجودك. ضحكتك تخلي أي يوم ثقيل يخف، وصوتك أحلى بداية ونهاية لأي شيء.\n\nهذي أول بطاقة من "Memories"، ومو آخرها. ❤️',
        media: [SEED_IMAGES.sunset], createdAt: now - 25 * min, readAt: null,
      },
      {
        id: 'gift-seed-2', type: 'surprise', template: 'box', fromId: 'hozy', toId: 'malak',
        title: 'مفاجأة صغيرة',
        message: 'افتحيها بس ما توقعي شنو داخلها… 🎀\n\nتذكرة ليلة سينما + فيلمك المفضل + شي حلو من يديني.',
        media: [SEED_IMAGES.heartSticker], createdAt: now - 24 * 60 * min, readAt: now - 20 * 60 * min,
      },
      {
        id: 'gift-seed-3', type: 'card', template: 'rose', fromId: 'malak', toId: 'hozy',
        title: 'وردتي لك 🌹',
        message: 'Hozy…\nشكراً لأنك دايم تحس فيني وتصنع من اليوم العادي شي جميل. هذي الوردة إلك، وكل اللي بعدها.',
        media: [SEED_IMAGES.rose], createdAt: now - 26 * 60 * min, readAt: now - 24 * 60 * min,
      },
      {
        id: 'gift-seed-4', type: 'page', template: 'story', fromId: 'malak', toId: 'hozy',
        title: 'قصتنا',
        message: 'بدت الحكاية بضحكة عابرة…\n\nومع الأيام صارت كل تفصيلة فيك مكان أحبه. طريقتك لما تهتم، صوتك لما تناديني، وحتى سكوتك يكون فيه أمان.\n\nهالصفحة مو بس عن الماضي، هي وعد إن قدامنا ذكريات أكثر وأحلى. شكراً لأنك أنت.\n\n— ملاك',
        media: [SEED_IMAGES.memory1, SEED_IMAGES.memory2], createdAt: now - 30 * 60 * min, readAt: now - 28 * 60 * min,
      },
    ],
    stickers: [
      {
        id: 'stk-seed-1', ownerId: 'hozy', name: 'قلب منور', media: SEED_IMAGES.heartSticker,
        createdAt: now - 3 * 3600000, kind: 'image', mime: 'image/svg+xml', isPublic: true, publishedAt: now - 3 * 3600000,
      },
      {
        id: 'stk-seed-2', ownerId: 'malak', name: 'سپاركل', media: SEED_IMAGES.sparkleSticker,
        createdAt: now - 2 * 3600000, kind: 'image', mime: 'image/svg+xml', isPublic: true, publishedAt: now - 2 * 3600000,
      },
    ],
    savedStickers: [],
    reports: [],
    notifications: [
      {
        id: 'ntf-seed-1', userId: 'malak', kind: 'gift', actorId: 'hozy', giftId: 'gift-seed-1', createdAt: now - 25 * min, readAt: null,
      },
      {
        id: 'ntf-seed-2', userId: 'malak', kind: 'surprise', actorId: 'hozy', giftId: 'gift-seed-2', createdAt: now - 24 * 60 * min, readAt: now - 20 * 60 * min,
      },
      {
        id: 'ntf-seed-3', userId: 'hozy', kind: 'gift', actorId: 'malak', giftId: 'gift-seed-3', createdAt: now - 26 * 60 * min, readAt: now - 24 * 60 * min,
      },
      {
        id: 'ntf-seed-4', userId: 'hozy', kind: 'message', actorId: 'malak', messageId: 'msg-seed-5', metaKind: 'file', preview: 'خطتنا_لرحلة.txt', createdAt: now - 60 * min, readAt: null,
      },
    ],
    devices: seedDevices(now),
    invites: [{ code: 'MALAK-INVITE', createdBy: 'hozy', usedBy: 'malak', createdAt: now - 200 * 86400000, note: 'Malak' }],
    settings: {
      hozy: defaultSettings('ar'),
      malak: defaultSettings('ar'),
    },
    githubRead: {},
    githubHidden: [],
    meta: { createdAt: now, friendsGifting: false },
  };
  return db;
}
