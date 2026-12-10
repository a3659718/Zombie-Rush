import { useRef, useState } from 'react';
import { useStore, saveManager } from '../app/store';
import { BASE_WEAPONS, WEAPON_BY_ID } from '../config/weapons.config';
import { EVOLUTIONS } from '../config/evolutions.config';
import { PASSIVE_BY_ID } from '../config/passives.config';
import { ENEMIES } from '../config/enemies.config';
import { BOSSES } from '../config/bosses.config';
import { ACHIEVEMENTS } from '../config/achievements.config';
import { META_UPGRADES } from '../config/game.config';
import { buyMeta } from '../progression/progression';
import { Header } from './CharacterSelect';
import { causeName, download, fmtNum, fmtTime } from '../utils/format';
import { LANGUAGES } from '../i18n';
import type { Settings } from '../storage/schema';
import { GAME } from '../config/game.config';

export function Collection({ onBack }: { onBack: () => void }) {
  const { save, t } = useStore();
  const [tab, setTab] = useState<'weapons' | 'evolutions' | 'bestiary'>('weapons');
  const seen = new Set(save.lifetime.weaponsSeen);
  const evoSeen = new Set(save.lifetime.evolutionsSeen);
  return (
    <div className="screen" data-testid="collection">
      <Header title={t('menu.collection')} onBack={onBack} />
      <div className="seg">
        <button
          className={`btn small ${tab === 'weapons' ? 'active' : ''}`}
          onClick={() => setTab('weapons')}
        >
          {t('collection.weapons')}
        </button>
        <button
          className={`btn small ${tab === 'evolutions' ? 'active' : ''}`}
          onClick={() => setTab('evolutions')}
          data-testid="tab-evolutions"
        >
          {t('collection.evolutions')}
        </button>
        <button
          className={`btn small ${tab === 'bestiary' ? 'active' : ''}`}
          onClick={() => setTab('bestiary')}
        >
          {t('collection.bestiary')}
        </button>
      </div>
      {tab === 'weapons' && (
        <>
          <p className="hint">
            {t('collection.discovered', {
              a: BASE_WEAPONS.filter((w) => seen.has(w.id)).length,
              b: BASE_WEAPONS.length,
            })}
          </p>
          <div className="codex-grid">
            {BASE_WEAPONS.map((w) => (
              <div key={w.id} className={`codex ${seen.has(w.id) ? '' : 'unseen'}`}>
                <span className="codex-icon">{w.icon}</span>
                <b>{t(`weapon.${w.id}.name`)}</b>
                <small className={`rarity rarity-${w.rarity}`}>{t(`rarity.${w.rarity}`)}</small>
                <small>{t(`weapon.${w.id}.desc`)}</small>
                <small className="mono">
                  DMG {w.base.damage} · CD {w.base.cooldown}s · ×{w.base.count}
                </small>
              </div>
            ))}
          </div>
        </>
      )}
      {tab === 'evolutions' && (
        <>
          <p className="hint">{t('collection.howEvolve')}</p>
          <p className="hint">
            {t('collection.discovered', {
              a: EVOLUTIONS.filter((e) => evoSeen.has(e.result)).length,
              b: EVOLUTIONS.length,
            })}
          </p>
          <ul className="evo-list">
            {EVOLUTIONS.map((e) => {
              const res = WEAPON_BY_ID[e.result];
              const known = evoSeen.has(e.result);
              return (
                <li key={e.id} className={known ? '' : 'unseen'}>
                  <span>
                    {WEAPON_BY_ID[e.weapon].icon} + {PASSIVE_BY_ID[e.passive].icon} →{' '}
                    {known ? res.icon : '❓'}
                  </span>
                  <span>
                    {t('collection.recipe', {
                      weapon: t(`weapon.${e.weapon}.name`),
                      passive: t(`passive.${e.passive}.name`),
                      result: known ? t(`weapon.${e.result}.name`) : t('collection.unknown'),
                    })}
                  </span>
                  {known && <small>{t(`weapon.${e.result}.desc`)}</small>}
                </li>
              );
            })}
          </ul>
        </>
      )}
      {tab === 'bestiary' && (
        <>
          <h3>{t('collection.enemies')}</h3>
          <div className="codex-grid">
            {ENEMIES.map((e) => (
              <div key={e.id} className="codex">
                <span className="codex-dot" style={{ background: e.color, borderColor: e.accent }} />
                <b>{t(`enemy.${e.id}.name`)}</b>
                <small>{t(`enemy.${e.id}.desc`)}</small>
                <small className="mono">
                  HP {e.hp} · SPD {e.speed} · DMG {e.damage}
                </small>
              </div>
            ))}
          </div>
          <h3>{t('collection.bosses')}</h3>
          <div className="codex-grid">
            {BOSSES.map((b) => (
              <div key={b.id} className="codex">
                <span className="codex-dot big" style={{ background: b.color, borderColor: b.accent }} />
                <b>{t(`boss.${b.id}.name`)}</b>
                <small>{t(`boss.${b.id}.desc`)}</small>
                {save.lifetime.bossesDefeated.includes(b.id) && <small>✔ {t('collection.defeated')}</small>}
              </div>
            ))}
          </div>
        </>
      )}
    </div>
  );
}

export function Achievements({ onBack }: { onBack: () => void }) {
  const { save, t } = useStore();
  return (
    <div className="screen" data-testid="achievements">
      <Header title={t('menu.achievements')} onBack={onBack} />
      <ul className="ach-list">
        {ACHIEVEMENTS.map((a) => {
          const done = !!save.achievements[a.id];
          const prog = done ? 1 : a.progress(save.lifetime);
          return (
            <li key={a.id} className={done ? 'done' : ''}>
              <span className="ach-icon">{done ? a.icon : '🔒'}</span>
              <div>
                <b>{t(`achievement.${a.id}.name`)}</b>
                <small>{t(`achievement.${a.id}.desc`)}</small>
                <span className="mini-bar wide">
                  <span style={{ width: `${Math.round(prog * 100)}%` }} />
                </span>
              </div>
              <span className="pill">🪙 {a.reward}</span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

function topN(rec: Record<string, number>, n: number): [string, number][] {
  return Object.entries(rec)
    .sort((a, b) => b[1] - a[1])
    .slice(0, n);
}

export function Stats({ onBack }: { onBack: () => void }) {
  const { save, t } = useStore();
  const L = save.lifetime;
  const A = save.analytics;
  const name = (id: string) => {
    for (const k of [
      `weapon.${id}.name`,
      `passive.${id}.name`,
      `enemy.${id}.name`,
      `boss.${id}.name`,
      `character.${id}.name`,
    ]) {
      const s = t(k);
      if (s !== k) return s;
    }
    return id;
  };
  const avg = (a: number[]) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : 0);
  return (
    <div className="screen" data-testid="stats">
      <Header title={t('stats.title')} onBack={onBack} />
      <div className="result-grid">
        <div className="stat">
          <div className="stat-label">{t('stats.matches')}</div>
          <div className="stat-value">{L.matches}</div>
        </div>
        <div className="stat">
          <div className="stat-label">{t('stats.kills')}</div>
          <div className="stat-value">{fmtNum(L.kills)}</div>
        </div>
        <div className="stat">
          <div className="stat-label">{t('stats.victories')}</div>
          <div className="stat-value">{L.victories}</div>
        </div>
        <div className="stat">
          <div className="stat-label">{t('stats.survival')}</div>
          <div className="stat-value">{L.survivalClears}</div>
        </div>
        <div className="stat">
          <div className="stat-label">{t('stats.bestTime')}</div>
          <div className="stat-value">{fmtTime(L.bestTime)}</div>
        </div>
        <div className="stat">
          <div className="stat-label">{t('stats.playTime')}</div>
          <div className="stat-value">{fmtTime(L.totalPlayTime)}</div>
        </div>
      </div>
      <h3>{t('stats.best')}</h3>
      <ul className="plain">
        {Object.entries(save.personalBest).map(([mode, b]) =>
          b ? (
            <li key={mode}>
              {t(`mode.${mode}.name`)}: {t(`result.${b.outcome}`)} · {fmtTime(b.time)} · 💀 {b.kills}
            </li>
          ) : null,
        )}
      </ul>
      <h3>{t('stats.history')}</h3>
      {save.history.length === 0 ? (
        <p className="hint">{t('stats.none')}</p>
      ) : (
        <ul className="plain history">
          {[...save.history].reverse().map((h) => (
            <li key={h.at}>
              <span className={`tag outcome-${h.outcome}`}>{t(`result.${h.outcome}`)}</span>{' '}
              {t(`mode.${h.mode}.name`)} · {t(`character.${h.character}.name`)} · {t(`map.${h.map}.name`)} ·{' '}
              {fmtTime(h.time)} · 💀{h.kills} · Lv{h.level} · 🪙{h.coins}
            </li>
          ))}
        </ul>
      )}
      <h3>{t('stats.analytics')}</h3>
      {L.matches === 0 ? (
        <p className="hint">{t('stats.none')}</p>
      ) : (
        <div className="analytics">
          <p>
            {t('stats.avgLevel')}: <b>{avg(A.levels).toFixed(1)}</b> · {t('stats.deathTimes')}:{' '}
            <b>{A.deathTimes.length ? fmtTime(avg(A.deathTimes)) : '-'}</b> · {t('stats.replays')}:{' '}
            <b>{A.replays}</b>
          </p>
          <p>
            {t('stats.pickRate')}:{' '}
            {topN(A.pickCounts, 6)
              .map(([id, n]) => `${name(id)} ${n}/${A.offerCounts[id] ?? n}`)
              .join(' · ')}
          </p>
          <p>
            {t('stats.deathCauses')}:{' '}
            {topN(A.deathCauses, 5)
              .map(([id, n]) => `${causeName(id, t)} ×${n}`)
              .join(' · ') || '-'}
          </p>
          <p>
            {t('stats.bossClear')}:{' '}
            {Object.entries(A.bossStats)
              .map(([id, b]) => `${name(id)} ${b.clears}/${b.attempts}`)
              .join(' · ') || '-'}
          </p>
          <p>
            {t('stats.characterUse')}:{' '}
            {topN(A.characterCounts, 8)
              .map(([id, n]) => `${name(id)} ${n}`)
              .join(' · ')}
          </p>
        </div>
      )}
    </div>
  );
}

export function Upgrades({ onBack }: { onBack: () => void }) {
  const { save, update, t } = useStore();
  return (
    <div className="screen" data-testid="upgrades">
      <Header title={t('meta.title')} onBack={onBack} />
      <p className="hint">{t('meta.desc')}</p>
      <p className="hint">🪙 {save.coins}</p>
      <ul className="ach-list">
        {META_UPGRADES.map((m) => {
          const lvl = save.metaLevels[m.id] ?? 0;
          const maxed = lvl >= m.maxLevel;
          const cost = m.cost(lvl);
          const val =
            m.id === 'pickup'
              ? Math.round(m.perLevel * 100 * Math.max(1, lvl))
              : m.perLevel * Math.max(1, lvl);
          return (
            <li key={m.id}>
              <span className="ach-icon">{m.icon}</span>
              <div>
                <b>{t(`meta.${m.id}`, { n: val })}</b>
                <small>
                  Lv {lvl} / {m.maxLevel}
                </small>
              </div>
              <button
                className="btn small"
                disabled={maxed || save.coins < cost}
                onClick={() => update((d) => void buyMeta(d, m.id), true)}
              >
                {maxed ? t('menu.max') : `🪙 ${cost}`}
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

export function SettingsScreen({
  onBack,
  onBench,
  onLab,
}: {
  onBack: () => void;
  onBench: () => void;
  onLab: () => void;
}) {
  const { save, update, t } = useStore();
  const [msg, setMsg] = useState('');
  const [confirmReset, setConfirmReset] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const s = save.settings;
  const set = <K extends keyof Settings>(k: K, v: Settings[K]) => update((d) => void (d.settings[k] = v));
  return (
    <div className="screen settings" data-testid="settings">
      <Header title={t('settings.title')} onBack={onBack} />
      <section>
        <h3>{t('settings.language')}</h3>
        <div className="seg">
          {LANGUAGES.map((l) => (
            <button
              key={l.id}
              className={`btn small ${s.language === l.id ? 'active' : ''}`}
              onClick={() => set('language', l.id)}
              data-testid={`lang-${l.id}`}
            >
              {l.label}
            </button>
          ))}
        </div>
      </section>
      <section>
        <h3>{t('settings.audio')}</h3>
        <label>
          {t('settings.music')}{' '}
          <input
            type="range"
            min={0}
            max={1}
            step={0.05}
            value={s.musicVolume}
            onChange={(e) => set('musicVolume', +e.target.value)}
          />
        </label>
        <label>
          {t('settings.sfx')}{' '}
          <input
            type="range"
            min={0}
            max={1}
            step={0.05}
            value={s.sfxVolume}
            onChange={(e) => set('sfxVolume', +e.target.value)}
          />
        </label>
        <label className="check">
          <input type="checkbox" checked={s.muted} onChange={(e) => set('muted', e.target.checked)} />{' '}
          {t('settings.mute')}
        </label>
      </section>
      <section>
        <h3>{t('settings.graphics')}</h3>
        <div className="seg">
          {(['auto', 'low', 'medium', 'high'] as const).map((q) => (
            <button
              key={q}
              className={`btn small ${s.quality === q ? 'active' : ''}`}
              onClick={() => set('quality', q)}
            >
              {t(`settings.${q}`)}
            </button>
          ))}
        </div>
        <label className="check">
          <input
            type="checkbox"
            checked={s.damageNumbers}
            onChange={(e) => set('damageNumbers', e.target.checked)}
          />{' '}
          {t('settings.damageNumbers')}
        </label>
        <label className="check">
          <input
            type="checkbox"
            checked={s.screenShake}
            onChange={(e) => set('screenShake', e.target.checked)}
          />{' '}
          {t('settings.screenShake')}
        </label>
        <label className="check">
          <input
            type="checkbox"
            checked={s.reducedMotion}
            onChange={(e) => set('reducedMotion', e.target.checked)}
          />{' '}
          {t('settings.reducedMotion')}
        </label>
        <label>
          {t('settings.particles')}{' '}
          <input
            type="range"
            min={0}
            max={1}
            step={0.1}
            value={s.particleDensity}
            onChange={(e) => set('particleDensity', +e.target.value)}
          />
        </label>
        <label>
          {t('settings.flash')}{' '}
          <input
            type="range"
            min={0}
            max={1}
            step={0.1}
            value={s.flashIntensity}
            onChange={(e) => set('flashIntensity', +e.target.value)}
          />
        </label>
        <label className="check">
          <input type="checkbox" checked={s.showFps} onChange={(e) => set('showFps', e.target.checked)} />{' '}
          {t('settings.showFps')}
        </label>
      </section>
      <section>
        <h3>{t('settings.controls')}</h3>
        <p className="hint">{t('settings.joystick')}</p>
        <div className="seg">
          {(['floating', 'fixed'] as const).map((j) => (
            <button
              key={j}
              className={`btn small ${s.joystick === j ? 'active' : ''}`}
              onClick={() => set('joystick', j)}
            >
              {t(`settings.${j}`)}
            </button>
          ))}
        </div>
      </section>
      <section>
        <h3>{t('settings.data')}</h3>
        <div className="seg wrap">
          <button
            className="btn small"
            onClick={() =>
              download(
                `zombie-rush-180-save-${new Date().toISOString().slice(0, 10)}.json`,
                saveManager.exportJson(),
              )
            }
          >
            ⬇ {t('settings.export')}
          </button>
          <button className="btn small" onClick={() => fileRef.current?.click()}>
            ⬆ {t('settings.import')}
          </button>
          <input
            ref={fileRef}
            type="file"
            accept="application/json,.json"
            hidden
            onChange={async (e) => {
              const f = e.target.files?.[0];
              if (!f) return;
              const ok = saveManager.importJson(await f.text());
              setMsg(ok ? t('settings.importOk') : t('settings.importFail'));
              e.target.value = '';
            }}
          />
          <button
            className="btn small danger"
            data-testid="reset-progress"
            onClick={() => {
              if (!confirmReset) {
                setConfirmReset(true);
                return;
              }
              saveManager.reset();
              setConfirmReset(false);
              setMsg(t('settings.resetDone'));
            }}
          >
            🗑 {confirmReset ? t('settings.resetConfirm') : t('settings.reset')}
          </button>
        </div>
        {msg && <p className="hint">{msg}</p>}
      </section>
      <section>
        <h3>{t('settings.devTools')}</h3>
        <div className="seg wrap">
          <button className="btn small" onClick={onBench}>
            📈 {t('settings.benchmark')}
          </button>
          <button className="btn small" onClick={onLab}>
            🧪 {t('settings.balanceLab')}
          </button>
          <a className="btn small" href="?debug=1">
            🐞 {t('settings.debug')}
          </a>
        </div>
      </section>
      <p className="hint">
        {t('settings.version')} {GAME.version} ({__BUILD_TIME__})
      </p>
    </div>
  );
}
