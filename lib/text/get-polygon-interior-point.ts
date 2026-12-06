import type { Point } from "../types"

export function getPolygonInteriorPoint(rawRing: Point[]): Point {
  const rawCount = rawRing.length
  if (rawCount === 0) return { x: 0, y: 0 }
  const ring = rawRing.filter((pt, idx) => {
    const prev = rawRing[(idx + rawCount - 1) % rawCount]
    return !prev || Math.hypot(pt.x - prev.x, pt.y - prev.y) > 1e-12
  })
  const ringCount = ring.length
  if (ringCount < 3) return rawRing[0] ?? { x: 0, y: 0 }
  let minIdx = 0
  for (let i = 1; i < ringCount; i++) {
    const candidate = ring[i]
    const best = ring[minIdx]
    if (
      candidate &&
      best &&
      (candidate.x < best.x || (candidate.x === best.x && candidate.y < best.y))
    ) {
      minIdx = i
    }
  }
  const prevIdx = (minIdx + ringCount - 1) % ringCount
  const nextIdx = (minIdx + 1) % ringCount
  const prev = ring[prevIdx]
  const curr = ring[minIdx]
  const next = ring[nextIdx]
  if (!prev || !curr || !next) return rawRing[0] ?? { x: 0, y: 0 }
  const dPrevX = prev.x - curr.x
  const dPrevY = prev.y - curr.y
  const dNextX = next.x - curr.x
  const dNextY = next.y - curr.y
  const lenPrev = Math.hypot(dPrevX, dPrevY)
  const lenNext = Math.hypot(dNextX, dNextY)
  if (lenPrev === 0 || lenNext === 0) return curr
  const bisX = dPrevX / lenPrev + dNextX / lenNext
  const bisY = dPrevY / lenPrev + dNextY / lenNext
  const bisLen = Math.hypot(bisX, bisY)
  if (bisLen === 0) return curr
  const dirX = bisX / bisLen
  const dirY = bisY / bisLen
  let maxStep = Math.min(lenPrev, lenNext) * 0.25
  for (let i = 0; i < ringCount; i++) {
    const a = ring[i]
    const b = ring[(i + 1) % ringCount]
    if (!a || !b || i === prevIdx || i === minIdx) continue
    const ex = b.x - a.x
    const ey = b.y - a.y
    const denom = dirX * ey - dirY * ex
    if (denom === 0) continue
    const relX = a.x - curr.x
    const relY = a.y - curr.y
    const rayDist = (relX * ey - relY * ex) / denom
    const segRatio = (relX * dirY - relY * dirX) / denom
    if (rayDist > 1e-12 && segRatio >= -1e-9 && segRatio <= 1 + 1e-9) {
      maxStep = Math.min(maxStep, rayDist * 0.5)
    }
  }
  const step = Math.min(maxStep, Math.min(lenPrev, lenNext) * 1e-3)
  return {
    x: curr.x + dirX * step,
    y: curr.y + dirY * step,
  }
}
