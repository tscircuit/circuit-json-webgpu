import polygonClipping, { type Ring } from "polygon-clipping"
import type { Point } from "../types"

export function getContourPolygons(
  outerRing: Point[],
  holeRings: Point[][],
): Point[][][] {
  if (holeRings.length === 0) return [[outerRing]]
  let touchesBoundary = false
  const outerCount = outerRing.length
  outerLoop: for (let i = 0; i < outerCount; i++) {
    const a = outerRing[i]
    const b = outerRing[(i + 1) % outerCount]
    if (!a || !b) continue
    const abx = b.x - a.x
    const aby = b.y - a.y
    const abLenSq = abx * abx + aby * aby
    for (const hole of holeRings) {
      for (const pt of hole) {
        let distSq: number
        if (abLenSq === 0) {
          const dx = pt.x - a.x
          const dy = pt.y - a.y
          distSq = dx * dx + dy * dy
        } else {
          const rawT = ((pt.x - a.x) * abx + (pt.y - a.y) * aby) / abLenSq
          const clampedT = Math.max(0, Math.min(1, rawT))
          const dx = pt.x - (a.x + clampedT * abx)
          const dy = pt.y - (a.y + clampedT * aby)
          distSq = dx * dx + dy * dy
        }
        if (distSq <= 1e-12) {
          touchesBoundary = true
          break outerLoop
        }
      }
    }
  }
  if (!touchesBoundary) {
    return [[outerRing, ...holeRings]]
  }
  const closedOuter: Ring = outerRing.map((pt) => [
    Math.round(pt.x * 1e9) / 1e9,
    Math.round(pt.y * 1e9) / 1e9,
  ])
  if (closedOuter[0]) closedOuter.push(closedOuter[0])
  const closedHoles: Ring[][] = holeRings.map((hole) => {
    const snapped: Ring = hole.map((pt) => [
      Math.round(pt.x * 1e9) / 1e9,
      Math.round(pt.y * 1e9) / 1e9,
    ])
    if (snapped[0]) snapped.push(snapped[0])
    return [snapped]
  })
  return polygonClipping
    .difference([closedOuter], ...closedHoles)
    .map((poly) =>
      poly.map((ring) => ring.slice(0, -1).map(([x, y]) => ({ x, y }))),
    )
}
