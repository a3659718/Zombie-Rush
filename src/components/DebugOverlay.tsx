import type { DebugStats } from '../game/GameEngine';

export function DebugOverlay({ d, full }: { d: DebugStats; full: boolean }) {
  if (!full) return <div className="debug fps-only">{d.fps} FPS</div>;
  return (
    <pre className="debug" data-testid="debug-overlay">
      {`FPS ${d.fps}  frame ${d.frameMs}ms  sim ${d.simMs}ms  render ${d.renderMs}ms
tick ${d.tick}  state ${d.state}  stage ${d.stage}
enemies ${d.enemies}  proj ${d.projectiles}  eproj ${d.enemyProjectiles}
particles ${d.particles}  gems ${d.gems}  hazards ${d.hazards}
collision checks/s ${d.collisionQps}  grid queries/s ${d.gridQueriesPerSec}
grid buckets ${d.gridBuckets}
pools ${d.pools}
spawn budget ${d.spawnBudget}  DPS ${d.dps}
quality ${d.quality}  dpr ${d.dpr}  draws ${d.drawCalls}
memory ${d.memory}`}
    </pre>
  );
}
