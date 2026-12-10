import { useCallback, useEffect, useRef, useState } from 'react';
import { GameEngine, type DebugStats, type HudSnapshot, type Toast } from '../game/GameEngine';
import type { MatchConfig, MatchResult } from '../types/game';
import type { UpgradeOption } from '../game/systems/upgrades';
import type { SessionPhase } from '../game/session/GameSession';
import type { Balance } from '../config/balance.config';
import { useStore } from '../app/store';
import { audio } from '../game/audio/AudioManager';
import { Hud } from './Hud';
import { LevelUpModal } from './LevelUpModal';
import { PauseMenu } from './PauseMenu';
import { ResultScreen } from './ResultScreen';
import { Toasts, type ToastItem } from './Toasts';
import { DebugOverlay } from './DebugOverlay';
import { applyMatchResult, type MatchRewards } from '../progression/progression';

interface Props {
  cfg: MatchConfig;
  balance?: Balance;
  debug: boolean;
  onExit: () => void;
  onPhase: (p: SessionPhase, bossActive: boolean) => void;
  onRestart: () => MatchConfig;
}

declare global {
  interface Window {
    __ZR_DEBUG__?: { engine: GameEngine };
  }
}

let toastSeq = 0;

export function GameScreen({ cfg, balance, debug, onExit, onPhase, onRestart }: Props) {
  const { save, update, t } = useStore();
  const wrapRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const engineRef = useRef<GameEngine | null>(null);
  const offeredRef = useRef<string[]>([]);
  // the same options are re-sent after a pause or a banish; count each offered card only once
  const countedRef = useRef(new WeakSet<UpgradeOption>());
  const quittingRef = useRef(false);
  const [hud, setHud] = useState<HudSnapshot | null>(null);
  const [options, setOptions] = useState<UpgradeOption[] | null>(null);
  const [result, setResult] = useState<{ r: MatchResult; rewards: MatchRewards } | null>(null);
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const [dbg, setDbg] = useState<DebugStats | null>(null);
  const settingsRef = useRef(save.settings);
  settingsRef.current = save.settings;
  const onPhaseRef = useRef(onPhase);
  onPhaseRef.current = onPhase;

  const pushToast = useCallback((tt: Toast) => {
    const id = ++toastSeq;
    setToasts((arr) => [...arr.slice(-3), { ...tt, key: id }]);
    setTimeout(() => setToasts((arr) => arr.filter((x) => x.key !== id)), tt.kind === 'boss' ? 3200 : 2600);
  }, []);

  useEffect(() => {
    const wrap = wrapRef.current!;
    const canvas = canvasRef.current!;
    const s = settingsRef.current;
    const engine = new GameEngine(
      wrap,
      canvas,
      cfg,
      { ...s },
      {
        onHud: setHud,
        onLevelUp: (opts) => {
          for (const o of opts)
            if (!countedRef.current.has(o)) {
              countedRef.current.add(o);
              offeredRef.current.push(o.id);
            }
          setOptions([...opts]);
        },
        onEnd: (r) => {
          let rewards: MatchRewards | null = null;
          update((d) => {
            rewards = applyMatchResult(d, r, offeredRef.current);
          }, true);
          offeredRef.current = [];
          for (const a of rewards!.newAchievements) pushToast({ kind: 'achievement', id: a });
          setOptions(null);
          if (quittingRef.current) {
            quittingRef.current = false;
            onExit();
            return;
          }
          setResult({ r, rewards: rewards! });
        },
        onToast: pushToast,
        onDebug: setDbg,
        onPhase: (p) => {
          if (p !== 'levelup') setOptions(null);
          onPhaseRef.current(
            p,
            engine.session.world.bosses.some((b) => b.boss && !b.boss.mini),
          );
        },
      },
      balance,
    );
    engine.debug = debug;
    engine.input.onMuteKey = () => update((d) => void (d.settings.muted = !d.settings.muted));
    engineRef.current = engine;
    if (debug || new URLSearchParams(location.search).has('debug')) window.__ZR_DEBUG__ = { engine };
    engine.start();
    return () => {
      engine.dispose();
      engineRef.current = null;
      if (window.__ZR_DEBUG__?.engine === engine) delete window.__ZR_DEBUG__;
    };
    // the engine lives for the whole screen; config changes go through restart()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    engineRef.current?.applySettings({ ...save.settings });
  }, [save.settings]);

  const engine = () => engineRef.current;

  const restart = () => {
    const next = onRestart();
    setResult(null);
    setOptions(null);
    offeredRef.current = [];
    update((d) => void d.analytics.replays++);
    engine()?.restart(next);
  };

  const phase = hud?.phase;

  return (
    <div className="game-wrap" ref={wrapRef} data-testid="game">
      <canvas ref={canvasRef} className="game-canvas" aria-label="game" />
      {hud && (
        <Hud
          hud={hud}
          t={t}
          onPause={() => engine()?.pause('user')}
          onSkill={() => engine()?.activateSkill()}
        />
      )}
      {phase === 'countdown' && hud && (
        <div className="countdown" aria-live="polite">
          {Math.ceil(hud.countdown) > 0 ? Math.ceil(hud.countdown) : t('hud.countdownGo')}
          <div className="countdown-hint">{t('menu.howTo')}</div>
        </div>
      )}
      <Toasts items={toasts} t={t} />
      {options && phase === 'levelup' && hud && (
        <LevelUpModal
          options={options}
          hud={hud}
          t={t}
          onChoose={(i) => {
            audio.play('click');
            engine()?.chooseUpgrade(i);
          }}
          onReroll={() => engine()?.reroll()}
          onSkip={() => engine()?.skip()}
          onBanish={(i) => engine()?.banish(i)}
        />
      )}
      {phase === 'paused' && hud && (
        <PauseMenu
          hud={hud}
          t={t}
          onResume={() => engine()?.resume()}
          onRestart={() => {
            quittingRef.current = false;
            restart();
          }}
          onQuit={() => {
            quittingRef.current = true;
            engine()?.quit();
          }}
        />
      )}
      {result && (
        <ResultScreen
          result={result.r}
          rewards={result.rewards}
          t={t}
          onAgain={restart}
          onLobby={onExit}
          personalBest={save.personalBest[result.r.mode]}
        />
      )}
      {(debug || save.settings.showFps) && dbg && <DebugOverlay d={dbg} full={debug} />}
    </div>
  );
}
