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
  /** Admin flag (Hozy). Cloud: profiles.is_admin, not editable by members. */
  isAdmin?: boolean;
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

export type StickerKind = 'image' | 'gif' | 'video';

export interface Sticker {
  id: string;
  ownerId: string;
  name: string;
  media: string;
  createdAt: number;
  kind: StickerKind;
  mime?: string;
  duration?: number;
  /** published to the community list */
  isPublic: boolean;
  publishedAt?: number;
}

export interface StickerOptions {
  kind?: StickerKind;
  mime?: string;
  duration?: number;
  /** publish to the community immediately after saving */
  publish?: boolean;
}

/** A user-owned copy in the Saved list. Survives unpublish/delete of the original. */
export interface SavedSticker {
  id: string;
  ownerId: string;
  name: string;
  media: string;
  kind: StickerKind;
  mime?: string;
  duration?: number;
  createdAt: number;
  /** original community sticker id this was saved from */
  sourceStickerId?: string;
  sourceOwnerId?: string;
}

export interface NewSavedStickerInput {
  name: string;
  media: string;
  kind?: StickerKind;
  mime?: string;
  duration?: number;
  sourceStickerId?: string;
  sourceOwnerId?: string;
}

export type ReportTargetType = 'sticker' | 'message' | 'gift' | 'account';
export type ReportReason = 'sexual' | 'bullying' | 'hate' | 'violence' | 'spam' | 'other';
export type ReportStatus = 'open' | 'dismissed' | 'removed';

export interface Report {
  id: string;
  reporterId: string;
  targetType: ReportTargetType;
  targetId: string;
  targetOwnerId?: string;
  reason: ReportReason;
  details?: string;
  // snapshot so the admin still sees what was reported after an edit/delete
  stickerName?: string;
  stickerMedia?: string;
  stickerKind?: StickerKind;
  createdAt: number;
  hideAt: number;
  status: ReportStatus;
  resolvedAt?: number;
  resolvedBy?: string;
}

export interface NewReportInput {
  targetType: ReportTargetType;
  targetId: string;
  reason: ReportReason;
  details?: string;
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
  savedStickers: SavedSticker[];
  reports: Report[];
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
