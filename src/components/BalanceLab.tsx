import { useState } from 'react';
import { useStore } from '../app/store';
import { Header } from './CharacterSelect';
import {
  cloneBalance,
  DEFAULT_BALANCE,
  enemyHpMult,
  isBalance,
  xpToNext,
  type Balance,
} from '../config/balance.config';
import { CHARACTERS } from '../config/characters.config';
import { BASE_WEAPONS } from '../config/weapons.config';
import { simulateMatch, weaponDps } from '../game/sim/headless';
import { download } from '../utils/format';

interface Row {
  character: string;
  runs: number;
  victory: number;
  survival: number;
  defeat: number;
  avgTime: number;
  avgLevel: number;
  avgKills: number;
  evolutions: number;
}

/** Developer Balance Lab: headless seeded simulations, DPS comparison, curves and JSON overrides. */
export function BalanceLab({
  onBack,
  override,
  setOverride,
}: {
  onBack: () => void;
  override: Balance | null;
  setOverride: (b: Balance | null) => void;
}) {
  const { t } = useStore();
  const [runs, setRuns] = useState(3);
  const [rows, setRows] = useState<Row[]>([]);
  const [dps, setDps] = useState<{ id: string; l1: number; l5: number }[]>([]);
  const [busy, setBusy] = useState('');
  const [json, setJson] = useState(() => JSON.stringify(override ?? DEFAULT_BALANCE, null, 2));
  const [msg, setMsg] = useState('');
  const balance = override ?? DEFAULT_BALANCE;

  const runSims = async () => {
    const out: Row[] = [];
    for (const c of CHARACTERS) {
      const row: Row = {
        character: c.id,
        runs,
        victory: 0,
        survival: 0,
        defeat: 0,
        avgTime: 0,
        avgLevel: 0,
        avgKills: 0,
        evolutions: 0,
      };
      for (let i = 0; i < runs; i++) {
        setBusy(`${c.id} ${i + 1}/${runs}`);
        await new Promise((r) => setTimeout(r, 0)); // keep the UI responsive between matches
        const r = simulateMatch({ character: c.id, seed: 1000 + i, balance });
        row[r.outcome]++;
        row.avgTime += r.time / runs;
        row.avgLevel += r.level / runs;
        row.avgKills += r.kills / runs;
        row.evolutions += r.evolutions.length;
      }
      out.push(row);
      setRows([...out]);
    }
    setBusy('');
  };

  const runDps = async () => {
    const out: { id: string; l1: number; l5: number }[] = [];
    for (const w of BASE_WEAPONS) {
      setBusy(w.id);
      await new Promise((r) => setTimeout(r, 0));
      out.push({
        id: w.id,
        l1: Math.round(weaponDps(w.id, 1, 20, balance)),
        l5: Math.round(weaponDps(w.id, 5, 20, balance)),
      });
      setDps([...out].sort((a, b) => b.l5 - a.l5));
    }
    setBusy('');
  };

  const maxDps = Math.max(1, ...dps.map((d) => d.l5));
  return (
    <div className="screen lab" data-testid="balance-lab">
      <Header title={t('lab.title')} onBack={onBack} />
      <p className="hint">{t('lab.desc')}</p>
      <div className="seg wrap">
        <label>
          {t('lab.runs')}{' '}
          <input
            type="number"
            min={1}
            max={20}
            value={runs}
            onChange={(e) => setRuns(Math.max(1, Math.min(20, +e.target.value)))}
          />
        </label>
        <button className="btn small primary" disabled={!!busy} onClick={runSims}>
          {t('lab.run')}
        </button>
        <button className="btn small" disabled={!!busy} onClick={runDps}>
          DPS
        </button>
        {busy && <span className="pill">⏳ {busy}</span>}
      </div>
      {rows.length > 0 && (
        <table className="bench-table">
          <thead>
            <tr>
              <th>Character</th>
              <th>W / S / D</th>
              <th>Avg time</th>
              <th>Avg Lv</th>
              <th>Avg kills</th>
              <th>Evos</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.character}>
                <td>{t(`character.${r.character}.name`)}</td>
                <td>
                  {r.victory} / {r.survival} / {r.defeat}
                </td>
                <td>{r.avgTime.toFixed(0)}s</td>
                <td>{r.avgLevel.toFixed(1)}</td>
                <td>{r.avgKills.toFixed(0)}</td>
                <td>{r.evolutions}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      {dps.length > 0 && (
        <>
          <h3>{t('lab.dps')}</h3>
          <ul className="dmg-bars">
            {dps.map((d) => (
              <li key={d.id}>
                <span className="dmg-name">{t(`weapon.${d.id}.name`)}</span>
                <span className="dmg-track">
                  <span className="dmg-fill" style={{ width: `${(d.l5 / maxDps) * 100}%` }} />
                </span>
                <span className="dmg-val">
                  {d.l1} / {d.l5}
                </span>
              </li>
            ))}
          </ul>
        </>
      )}
      <h3>{t('lab.curves')}</h3>
      <div className="curves">
        <div>
          <b>{t('lab.xpCurve')}</b>
          <p className="mono">{Array.from({ length: 30 }, (_, i) => xpToNext(balance, i + 1)).join(' ')}</p>
        </div>
        <div>
          <b>{t('lab.spawnCurve')}</b>
          <p className="mono">
            {balance.stages.map((s) => `${s.start}s:${s.budgetPerSec}/max${s.maxActive}`).join('  ')}
          </p>
        </div>
        <div>
          <b>Enemy HP ×</b>
          <p className="mono">
            {[0, 30, 60, 90, 120, 150, 180]
              .map((s) => `${s}s:${enemyHpMult(balance, s).toFixed(2)}`)
              .join('  ')}
          </p>
        </div>
      </div>
      <h3>{t('lab.config')}</h3>
      <textarea className="json" value={json} onChange={(e) => setJson(e.target.value)} spellCheck={false} />
      <div className="seg wrap">
        <button
          className="btn small primary"
          onClick={() => {
            try {
              const parsed: unknown = JSON.parse(json);
              if (!isBalance(parsed)) throw new Error();
              setOverride(cloneBalance(parsed));
              setMsg(t('lab.applied'));
            } catch {
              setMsg(t('lab.invalid'));
            }
          }}
        >
          {t('lab.apply')}
        </button>
        <button
          className="btn small"
          onClick={() => {
            setOverride(null);
            setJson(JSON.stringify(DEFAULT_BALANCE, null, 2));
            setMsg('');
          }}
        >
          {t('lab.resetDefault')}
        </button>
        <button className="btn small" onClick={() => download('zr180-balance.json', json)}>
          {t('lab.export')}
        </button>
      </div>
      {msg && <p className="hint">{msg}</p>}
    </div>
  );
}
