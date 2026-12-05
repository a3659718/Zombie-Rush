import { useEffect, useState } from 'react';
import { useStore } from '../app/store';
import { accountLevel } from '../progression/progression';
import { accountXpForLevel } from '../config/game.config';
import { CHARACTER_BY_ID } from '../config/characters.config';
import { MAP_BY_ID } from '../config/maps.config';
import { audio } from '../game/audio/AudioManager';

export type MenuPage =
  'main' | 'characters' | 'setup' | 'collection' | 'achievements' | 'stats' | 'upgrades' | 'settings';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
}

export function MainMenu({ go, onPlay }: { go: (p: MenuPage) => void; onPlay: () => void }) {
  const { save, update, t } = useStore();
  const [installEvt, setInstallEvt] = useState<BeforeInstallPromptEvent | null>(null);
  useEffect(() => {
    const h = (e: Event) => {
      e.preventDefault();
      setInstallEvt(e as BeforeInstallPromptEvent);
    };
    window.addEventListener('beforeinstallprompt', h);
    return () => window.removeEventListener('beforeinstallprompt', h);
  }, []);
  const lvl = accountLevel(save);
  const cur = save.accountXp - accountXpForLevel(lvl);
  const need = accountXpForLevel(lvl + 1) - accountXpForLevel(lvl);
  const ch = CHARACTER_BY_ID[save.selectedCharacter];
  const map = MAP_BY_ID[save.selectedMap];
  const click = () => {
    audio.unlock();
    audio.play('click');
  };
  return (
    <div className="screen main-menu" data-testid="main-menu">
      <div className="topbar">
        <span className="pill" title="Account level">
          ⭐ {t('menu.level')} {lvl}{' '}
          <span className="mini-bar">
            <span style={{ width: `${(cur / need) * 100}%` }} />
          </span>
        </span>
        <span className="pill" data-testid="coins">
          🪙 {save.coins}
        </span>
        <button
          className="pill btn-lang"
          data-testid="lang-toggle"
          onClick={() =>
            update((d) => void (d.settings.language = d.settings.language === 'en' ? 'zh-TW' : 'en'))
          }
        >
          🌐 {t('menu.language')}
        </button>
        <button
          className="pill"
          aria-label="mute"
          onClick={() => update((d) => void (d.settings.muted = !d.settings.muted))}
        >
          {save.settings.muted ? '🔇' : '🔊'}
        </button>
      </div>
      <div className="logo">
        <div className="logo-zombie" aria-hidden>
          🧟
        </div>
        <h1 data-testid="title">{t('app.title')}</h1>
        <p className="slogan">{t('app.slogan')}</p>
      </div>
      <button
        className="btn primary big"
        data-testid="play-now"
        onClick={() => {
          click();
          onPlay();
        }}
      >
        ▶ {t('menu.play')}
      </button>
      <p className="selection-line">
        {t(`mode.${save.selectedMode}.name`)} · {t(`character.${ch.id}.name`)} · {t(`map.${map.id}.name`)} ·{' '}
        {t(`difficulty.${save.selectedDifficulty}`)}
      </p>
      <div className="menu-grid">
        <button className="btn" data-testid="nav-characters" onClick={() => (click(), go('characters'))}>
          🧑‍🚀 {t('menu.characters')}
        </button>
        <button className="btn" data-testid="nav-setup" onClick={() => (click(), go('setup'))}>
          🗺️ {t('menu.modes')}
        </button>
        <button className="btn" data-testid="nav-collection" onClick={() => (click(), go('collection'))}>
          📖 {t('menu.collection')}
        </button>
        <button className="btn" onClick={() => (click(), go('upgrades'))}>
          ⬆️ {t('menu.upgrades')}
        </button>
        <button className="btn" onClick={() => (click(), go('achievements'))}>
          🏆 {t('menu.achievements')}
        </button>
        <button className="btn" onClick={() => (click(), go('stats'))}>
          📊 {t('menu.stats')}
        </button>
        <button className="btn" data-testid="nav-settings" onClick={() => (click(), go('settings'))}>
          ⚙️ {t('menu.settings')}
        </button>
        {installEvt && (
          <button
            className="btn"
            onClick={async () => {
              await installEvt.prompt();
              setInstallEvt(null);
            }}
          >
            📲 {t('menu.install')}
          </button>
        )}
      </div>
      <p className="howto">{t('menu.howTo')}</p>
      <p className="privacy">{t('menu.privacy')}</p>
    </div>
  );
}
