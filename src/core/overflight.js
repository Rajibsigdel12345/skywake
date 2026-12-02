// Skywake I125 - overflight bonus (P7, scope-check-I124) (pure, no three/DOM, no RNG).
//
// Passing close above a large asteroid's crown awards a small score: the
// altitude climb gets a positive payoff (I124 deck/altitude trade-off), not
// only defensive avoidance. The trigger is a pure geometric z-crossing: on the
// frame where the rock's relative z (rock.z - ship.z) flips from ahead (>0) to
// at-or-behind (<=0), the ship's position is tested:
//   altitude: ship.y - rock.y >= rock.radius + cfg.clear   (above the crown
//              with a clear margin; L crowns are >= 2.34 u, so this implies the
//              ship is well off the deck - a deck-level pass never pays)
//   lateral:  |ship.x - rock.x| <= rock.radius + cfg.lateral (a pass OVER, not a
//              wide fly-by)
// A trigger awards cfg.score exactly ONCE per rock (st.done). No RNG is drawn:
// the world stream stays byte-identical to pre-I125.
//
// overflightCheck(ship, rock, st, cfg) -> { triggered, reason[, score] }
//   ship/rock: { x, y, z } (+ rock.radius, rock.size)
//   st: per-rock mutable state owned by the caller: { prevDz: number|null, done: boolean }
//   cfg: { sizes: string[], clear: number, lateral: number, score: number }
//   reason: "size" | "done" | "nan" | "no-cross" | "below" | "lateral" | "ok"
export function overflightCheck(ship, rock, st, cfg) {
  if (!cfg || !Array.isArray(cfg.sizes) || cfg.sizes.indexOf(rock.size) === -1)
    return { triggered: false, reason: "size" };
  if (!st || st.done) return { triggered: false, reason: "done" };
  const dz = rock.z - ship.z;
  if (
    !Number.isFinite(dz) || !Number.isFinite(ship.x) || !Number.isFinite(ship.y) ||
    !Number.isFinite(rock.x) || !Number.isFinite(rock.y) ||
    !Number.isFinite(rock.radius) || rock.radius < 0 ||
    !Number.isFinite(cfg.clear) || cfg.clear < 0 ||
    !Number.isFinite(cfg.lateral) || cfg.lateral < 0
  )
    return { triggered: false, reason: "nan" }; // NaN frame: st.prevDz left untouched
  const crossed = st.prevDz !== null && st.prevDz > 0 && dz <= 0;
  st.prevDz = dz;
  if (!crossed) return { triggered: false, reason: "no-cross" };
  if (ship.y - rock.y < rock.radius + cfg.clear) return { triggered: false, reason: "below" };
  if (Math.abs(ship.x - rock.x) > rock.radius + cfg.lateral) return { triggered: false, reason: "lateral" };
  st.done = true;
  return { triggered: true, reason: "ok", score: cfg.score };
}
