export type Lang = 'ar' | 'en';
export type ThemePref = 'light' | 'dark' | 'system';

export interface User {
  id: string;
  username: string;
  nickname: string;
  avatar: string; // emoji or media/data url
  accent: string; // hex
  createdAt: number;
  passwordHash?: string; // mock backend only
  /** mock backend: true while the account still uses a temporary password */
  mustChangePassword?: boolean;
  /** mock backend: set once the user chooses their own password */
  passwordChangedAt?: number;
}

export interface ChatPrefs {
  bgColor: string;
  bubbleColor: string;
  bgImage?: string; // media ref or data url
  bgBlur: number; // 0..100
}

export type NotificationKind = 'message' | 'media' | 'gift' | 'surprise' | 'online' | 'system';

export interface NotificationPrefs {
  message: boolean;
  media: boolean;
  gift: boolean;
  surprise: boolean;
  online: boolean;
  sound: boolean;
}

export interface UserSettings {
  lang: Lang;
  theme: ThemePref;
  chat: ChatPrefs;
  notifications: NotificationPrefs;
  partnerNickname?: string; // optional override of how I see the partner
}

export type MessageKind = 'text' | 'image' | 'video' | 'file' | 'voice' | 'sticker';

export interface Message {
  id: string;
  chatId: string;
  senderId: string;
  kind: MessageKind;
  text?: string;
  media?: string; // media ref or data url
  fileName?: string;
  fileSize?: number;
  mime?: string;
  duration?: number; // seconds (voice/video)
  bigEmoji?: boolean;
  reactions: Record<string, string[]>; // emoji -> userIds
  createdAt: number;
  deliveredAt?: number;
  readAt?: number | null;
}

export interface Chat {
  id: string;
  participants: string[];
}

export type GiftType = 'card' | 'surprise' | 'page' | 'media' | 'github';

export interface GitHubInfo {
  repo: string;
  url: string;
  description: string;
  homepage: string;
  pushedAt: string;
  topics: string[];
  stars: number;
}

export interface Gift {
  id: string;
  type: GiftType;
  template: string;
  fromId: string;
  toId: string;
  title: string;
  message: string;
  media?: string[];
  createdAt: number;
  readAt?: number | null;
  github?: GitHubInfo;
}

export interface Sticker {
  id: string;
  ownerId: string;
  name: string;
  media: string;
  createdAt: number;
}

export interface AppNotification {
  id: string;
  userId: string;
  kind: NotificationKind;
  createdAt: number;
  readAt?: number | null;
  actorId?: string;
  /** media kind for `media` notifications */
  metaKind?: 'image' | 'video' | 'file' | 'voice' | 'sticker';
  preview?: string;
  giftId?: string;
  messageId?: string;
  /** only for system notifications */
  title?: string;
  body?: string;
}

export interface Device {
  id: string;
  userId: string;
  name: string;
  platform: string;
  lastSeenAt: number;
  push: boolean;
}

export interface Invite {
  code: string;
  createdBy: string;
  usedBy?: string;
  createdAt: number;
  note?: string;
}

export interface DBShape {
  users: User[];
  chats: Chat[];
  messages: Message[];
  gifts: Gift[];
  stickers: Sticker[];
  notifications: AppNotification[];
  devices: Device[];
  invites: Invite[];
  settings: Record<string, UserSettings>;
  githubRead: Record<string, number>; // gh gift id -> readAt
  githubHidden: string[];
  meta: { createdAt: number; friendsGifting: boolean };
}

export interface NewGiftInput {
  type: Exclude<GiftType, 'github'>;
  template: string;
  title: string;
  message: string;
  media?: string[];
}

export interface NewMessageInput {
  kind: MessageKind;
  text?: string;
  media?: string;
  fileName?: string;
  fileSize?: number;
  mime?: string;
  duration?: number;
  bigEmoji?: boolean;
}
