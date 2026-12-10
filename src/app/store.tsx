import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { SaveDataManager } from '../storage/SaveDataManager';
import type { SaveData } from '../storage/schema';
import { makeT, type TFn } from '../i18n';
import { audio } from '../game/audio/AudioManager';

export const saveManager = new SaveDataManager();

interface Store {
  save: SaveData;
  update: (fn: (d: SaveData) => void, immediate?: boolean) => void;
  t: TFn;
}

const Ctx = createContext<Store | null>(null);

export function StoreProvider({ children }: { children: ReactNode }) {
  const [save, setSave] = useState(saveManager.data);
  useEffect(() => saveManager.subscribe(setSave), []);
  const lang = save.settings.language;
  const t = useMemo(() => makeT(lang), [lang]);
  useEffect(() => {
    document.documentElement.lang = lang;
    document.title = lang === 'zh-TW' ? '三分鐘殭屍生存戰 · Zombie Rush: 180' : 'Zombie Rush: 180';
  }, [lang]);
  const s = save.settings;
  useEffect(() => {
    audio.musicVolume = s.musicVolume;
    audio.sfxVolume = s.sfxVolume;
    audio.setMuted(s.muted);
  }, [s.musicVolume, s.sfxVolume, s.muted]);
  useEffect(() => {
    // Mobile Safari / installed PWAs are often killed from the app switcher without a pagehide;
    // becoming hidden is the last reliable moment to persist the debounced save.
    const flush = () => saveManager.flush();
    const onVis = () => {
      if (document.visibilityState === 'hidden') flush();
    };
    window.addEventListener('pagehide', flush);
    document.addEventListener('visibilitychange', onVis);
    return () => {
      window.removeEventListener('pagehide', flush);
      document.removeEventListener('visibilitychange', onVis);
    };
  }, []);
  const value = useMemo<Store>(
    () => ({ save, update: (fn, imm) => saveManager.update(fn, imm), t }),
    [save, t],
  );
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useStore(): Store {
  const s = useContext(Ctx);
  if (!s) throw new Error('StoreProvider missing');
  return s;
}
