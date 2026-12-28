export interface MemoriesDesktopBridge {
  isDesktop: true;
  platform: string;
  notify: (payload: { title: string; body: string; tag?: string }) => void;
  onNotificationClick: (listener: (data: { tag?: string }) => void) => () => void;
  flashFrame: (flag: boolean) => void;
  getAutoLaunch: () => Promise<boolean>;
  setAutoLaunch: (enabled: boolean) => Promise<boolean>;
  openExternal: (url: string) => Promise<boolean>;
  getVersion: () => Promise<string>;
}

declare global {
  interface Window {
    memoriesDesktop?: MemoriesDesktopBridge;
  }
}

export {};
