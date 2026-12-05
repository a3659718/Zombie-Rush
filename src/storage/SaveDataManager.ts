import { defaultSave, type Language, type SaveData } from './schema';
import { migrate, sanitizeSave } from './validate';

export const SAVE_KEY = 'zr180.save';
export const BACKUP_KEY = 'zr180.save.corrupt';

export interface StorageLike {
  getItem(k: string): string | null;
  setItem(k: string, v: string): void;
  removeItem(k: string): void;
}

function detectLanguage(): Language {
  const langs = typeof navigator !== 'undefined' ? (navigator.languages ?? [navigator.language]) : [];
  return langs.some((l) => /^zh/i.test(l)) ? 'zh-TW' : 'en';
}

/**
 * Versioned local save. Writes are debounced (never per frame), quota errors are handled by
 * trimming history, and corrupted data is backed up before falling back to defaults.
 * Local data is user-editable and is never treated as trustworthy for global rankings.
 */
export class SaveDataManager {
  data: SaveData;
  lastError: string | null = null;
  recoveredFromCorruption = false;
  private timer: ReturnType<typeof setTimeout> | null = null;
  private listeners = new Set<(d: SaveData) => void>();

  constructor(
    private readonly storage: StorageLike | null = typeof localStorage !== 'undefined' ? localStorage : null,
  ) {
    this.data = this.load();
  }

  load(): SaveData {
    if (!this.storage) return defaultSave(detectLanguage());
    let raw: string | null;
    try {
      raw = this.storage.getItem(SAVE_KEY);
    } catch {
      this.lastError = 'storage-unavailable';
      return defaultSave(detectLanguage());
    }
    if (!raw) return defaultSave(detectLanguage());
    try {
      return sanitizeSave(migrate(JSON.parse(raw)));
    } catch {
      // corrupted JSON: keep a copy for debugging, start fresh
      try {
        this.storage.setItem(BACKUP_KEY, raw.slice(0, 200000));
      } catch {
        /* ignore */
      }
      this.recoveredFromCorruption = true;
      return defaultSave(detectLanguage());
    }
  }

  subscribe(fn: (d: SaveData) => void): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  update(mut: (d: SaveData) => void, immediate = false): void {
    mut(this.data);
    this.data = { ...this.data };
    for (const l of this.listeners) l(this.data);
    if (immediate) this.flush();
    else this.schedule();
  }

  private schedule(): void {
    if (this.timer) clearTimeout(this.timer);
    this.timer = setTimeout(() => this.flush(), 300);
  }

  flush(): boolean {
    if (this.timer) {
      clearTimeout(this.timer);
      this.timer = null;
    }
    if (!this.storage) return false;
    const write = () => this.storage!.setItem(SAVE_KEY, JSON.stringify(this.data));
    try {
      write();
      this.lastError = null;
      return true;
    } catch {
      // quota exceeded: drop bulky history/analytics arrays and retry once
      this.data.history = this.data.history.slice(-5);
      this.data.analytics.deathTimes = this.data.analytics.deathTimes.slice(-20);
      this.data.analytics.levels = this.data.analytics.levels.slice(-20);
      try {
        write();
        this.lastError = 'storage-trimmed';
        return true;
      } catch {
        this.lastError = 'storage-full';
        return false;
      }
    }
  }

  exportJson(): string {
    return JSON.stringify(
      { ...this.data, exportedAt: new Date().toISOString(), app: 'zombie-rush-180' },
      null,
      2,
    );
  }

  /** Imports untrusted JSON. Returns false if it isn't a recognizable save. */
  importJson(text: string): boolean {
    if (text.length > 2_000_000) return false;
    let parsed: unknown;
    try {
      parsed = JSON.parse(text);
    } catch {
      return false;
    }
    if (!parsed || typeof parsed !== 'object' || !('version' in (parsed as object))) return false;
    this.data = sanitizeSave(migrate(parsed));
    for (const l of this.listeners) l(this.data);
    this.flush();
    return true;
  }

  reset(): void {
    const lang = this.data.settings.language;
    this.data = defaultSave(lang);
    for (const l of this.listeners) l(this.data);
    this.flush();
  }
}
