import { Component, lazy, Suspense, useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { StoreProvider, useStore, saveManager } from './store';
import { APP_TRANSITIONS, StateMachine, type AppState } from '../game/core/StateMachine';
import { MainMenu, type MenuPage } from '../components/MainMenu';
import { CharacterSelect } from '../components/CharacterSelect';
import { MatchSetup } from '../components/MatchSetup';
import { Achievements, Collection, SettingsScreen, Stats, Upgrades } from '../components/InfoScreens';
import { GameScreen } from '../components/GameScreen';
import { UpdateBanner } from '../components/UpdateBanner';
import { buildMatchConfig } from '../progression/progression';
import type { MatchConfig } from '../types/game';
import type { Balance } from '../config/balance.config';
import { audio } from '../game/audio/AudioManager';
import type { SessionPhase } from '../game/session/GameSession';

// Developer tools are loaded on demand so players never download them (or the headless
// simulator they use). The service worker still precaches these chunks for offline use.
const Benchmark = lazy(() => import('../components/Benchmark').then((m) => ({ default: m.Benchmark })));
const BalanceLab = lazy(() => import('../components/BalanceLab').then((m) => ({ default: m.BalanceLab })));

export const appMachine = new StateMachine<AppState>('BOOT', APP_TRANSITIONS);

type View =
  | { kind: 'menu'; page: MenuPage }
  | { kind: 'game'; cfg: MatchConfig; key: number }
  | { kind: 'bench' }
  | { kind: 'lab' };

const PAGE_STATE: Record<MenuPage, AppState> = {
  main: 'MAIN_MENU',
  characters: 'CHARACTER_SELECTION',
  setup: 'MATCH_SETUP',
  settings: 'SETTINGS',
  collection: 'MAIN_MENU',
  achievements: 'MAIN_MENU',
  stats: 'MAIN_MENU',
  upgrades: 'MAIN_MENU',
};

function initialView(): View {
  const q = new URLSearchParams(location.search);
  if (q.has('bench')) return { kind: 'bench' };
  if (q.has('lab')) return { kind: 'lab' };
  return { kind: 'menu', page: 'main' };
}

function Shell() {
  const { save, t } = useStore();
  const [view, setView] = useState<View>(initialView);
  const [labOverride, setLabOverride] = useState<Balance | null>(null);
  const [notice, setNotice] = useState<string | null>(() =>
    saveManager.recoveredFromCorruption
      ? 'app.saveRecovered'
      : saveManager.lastError === 'storage-full'
        ? 'app.storageFull'
        : null,
  );
  const debug = useRef(new URLSearchParams(location.search).has('debug')).current;
  const seq = useRef(0);

  useEffect(() => {
    appMachine.transition('ASSET_LOADING');
    appMachine.transition('MAIN_MENU');
  }, []);

  const goMenu = useCallback((page: MenuPage) => {
    const st = PAGE_STATE[page];
    if (!appMachine.transition(st)) appMachine.force(st);
    setView({ kind: 'menu', page });
  }, []);

  const play = useCallback(() => {
    audio.unlock();
    const s = saveManager.data;
    const cfg = buildMatchConfig(s);
    if (!appMachine.transition('COUNTDOWN')) appMachine.force('COUNTDOWN');
    setView({ kind: 'game', cfg, key: ++seq.current });
  }, []);

  const onPhase = useCallback((p: SessionPhase, bossActive: boolean) => {
    const map: Record<SessionPhase, AppState> = {
      countdown: 'COUNTDOWN',
      playing: bossActive ? 'BOSS_BATTLE' : 'PLAYING',
      levelup: 'LEVEL_UP_SELECTION',
      paused: 'PAUSED',
      ended: 'MATCH_ENDED',
    };
    const st = map[p];
    if (!appMachine.transition(st)) appMachine.force(st);
    if (p === 'ended') appMachine.transition('RESULT_SCREEN');
  }, []);

  return (
    <div className="app" data-state={appMachine.state}>
      {notice && (
        <div className="notice" role="status" onClick={() => setNotice(null)}>
          {t(notice)} ✕
        </div>
      )}
      <UpdateBanner />
      {view.kind === 'game' && (
        <GameScreen
          key={view.key}
          cfg={view.cfg}
          balance={view.cfg.mode === 'daily' ? undefined : (labOverride ?? undefined)}
          debug={debug}
          onExit={() => goMenu('main')}
          onPhase={onPhase}
          onRestart={() => {
            appMachine.transition('COUNTDOWN');
            const prev = view.cfg;
            // replay the same setup with a fresh seed (daily keeps its fixed seed)
            return prev.mode === 'daily' ? prev : { ...buildMatchConfig(saveManager.data), mode: prev.mode };
          }}
        />
      )}
      {(view.kind === 'bench' || view.kind === 'lab') && (
        <Suspense fallback={<div className="screen" aria-busy="true" />}>
          {view.kind === 'bench' && <Benchmark onBack={() => goMenu('settings')} />}
          {view.kind === 'lab' && (
            <BalanceLab
              onBack={() => goMenu('settings')}
              override={labOverride}
              setOverride={setLabOverride}
            />
          )}
        </Suspense>
      )}
      {view.kind === 'menu' && (
        <div className="menu-scroll">
          {view.page === 'main' && <MainMenu go={goMenu} onPlay={play} />}
          {view.page === 'characters' && <CharacterSelect onBack={() => goMenu('main')} />}
          {view.page === 'setup' && <MatchSetup onBack={() => goMenu('main')} onPlay={play} />}
          {view.page === 'collection' && <Collection onBack={() => goMenu('main')} />}
          {view.page === 'achievements' && <Achievements onBack={() => goMenu('main')} />}
          {view.page === 'stats' && <Stats onBack={() => goMenu('main')} />}
          {view.page === 'upgrades' && <Upgrades onBack={() => goMenu('main')} />}
          {view.page === 'settings' && (
            <SettingsScreen
              onBack={() => goMenu('main')}
              onBench={() => setView({ kind: 'bench' })}
              onLab={() => setView({ kind: 'lab' })}
            />
          )}
        </div>
      )}
      <span hidden data-testid="lang">
        {save.settings.language}
      </span>
    </div>
  );
}

interface EBState {
  error: Error | null;
}

/** Top-level error boundary: ERROR -> RECOVERY -> MAIN_MENU without losing the save. */
class ErrorBoundary extends Component<{ children: ReactNode }, EBState> {
  state: EBState = { error: null };
  static getDerivedStateFromError(error: Error): EBState {
    return { error };
  }
  componentDidCatch(error: Error): void {
    appMachine.force('ERROR');
    console.error('[ZombieRush180] fatal UI error', error);
    saveManager.flush();
  }
  render() {
    if (this.state.error) {
      const zh = saveManager.data.settings.language === 'zh-TW';
      return (
        <div className="screen error-screen" role="alert">
          <h1>🧟 {zh ? '發生錯誤' : 'Something went wrong'}</h1>
          <p>
            {zh
              ? '遊戲發生未預期的錯誤，你的存檔進度是安全的。'
              : 'The game hit an unexpected error. Your saved progress is safe.'}
          </p>
          <pre className="mono">{String(this.state.error.message).slice(0, 300)}</pre>
          <button
            className="btn primary"
            onClick={() => {
              appMachine.force('RECOVERY');
              appMachine.transition('MAIN_MENU');
              this.setState({ error: null });
            }}
          >
            {zh ? '回到主選單' : 'Back to menu'}
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}

export function App() {
  return (
    <StoreProvider>
      <ErrorBoundary>
        <Shell />
      </ErrorBoundary>
    </StoreProvider>
  );
}
