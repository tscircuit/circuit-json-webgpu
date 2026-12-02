import polygonClipping, { type Polygon } from "polygon-clipping"
import type { Color, Mesh, Point } from "./types"
import { getCircleSegmentCount } from "./get-circle-segment-count"
import { PackedMeshArray } from "./packed-mesh-array"
import {
  type PolygonTriangulation,
  triangulatePolygon,
} from "./triangulate-polygon"

const VERTEX_STRIDE = 8
export const COPPER_POUR_CATEGORY = 1
export const POUR_COVERED_TRACE_CATEGORY = 2

/** Tessellation is camera-independent and runs only when circuit data changes. */
export class MeshBuilder {
  private vertices = new PackedMeshArray(Float32Array)
  private indices = new PackedMeshArray(Uint32Array)
  constructor(
    public color: Color = [1, 1, 1, 1],
    public element = 0,
    public category = 0,
  ) {}
  polygon(
    rings: Point[][],
    triangulate: (
      rings: Point[][],
    ) => PolygonTriangulation | undefined = triangulatePolygon,
  ) {
    const triangulation = triangulate(rings)
    if (!triangulation) return
    const { points, triangles } = triangulation
    const base = this.vertices.length / VERTEX_STRIDE
    const [red, green, blue, alpha] = this.color
    const { element, category } = this
    this.vertices.append(
      (points.length / 2) * VERTEX_STRIDE,
      ({ chunk, chunkOffset, sourceOffset, length }) => {
        let pointIndex = (sourceOffset / VERTEX_STRIDE) * 2
        const end = chunkOffset + length
        for (let offset = chunkOffset; offset < end; offset += VERTEX_STRIDE) {
          chunk[offset] = points[pointIndex]
          chunk[offset + 1] = points[pointIndex + 1]
          chunk[offset + 2] = red
          chunk[offset + 3] = green
          chunk[offset + 4] = blue
          chunk[offset + 5] = alpha
          chunk[offset + 6] = element
          chunk[offset + 7] = category
          pointIndex += 2
        }
      },
    )
    this.indices.append(
      triangles.length,
      ({ chunk, chunkOffset, sourceOffset, length }) => {
        for (let index = 0; index < length; index++) {
          chunk[chunkOffset + index] = base + triangles[sourceOffset + index]
        }
      },
    )
  }
  line(a: Point, b: Point, width: number) {
    if (!(width > 0)) return
    const points = capsule(a, b, width)
    this.polygon([points])
  }
  path(points: Point[], width: number, closed = false) {
    for (let i = 1; i < points.length; i++)
      this.line(points[i - 1], points[i], width)
    if (closed && points.length > 2) this.line(points.at(-1)!, points[0], width)
  }
  fabricationPath(points: Point[], width: number, filled: boolean) {
    if (points.length < 2) return
    const polygons: Polygon[] = []
    if (filled && points.length >= 3)
      polygons.push([points.map((p) => [p.x, p.y])])
    if (width > 0) {
      const route = filled ? [...points, points[0]] : points
      for (let i = 1; i < route.length; i++)
        polygons.push([
          capsule(route[i - 1], route[i], width).map((p) => [p.x, p.y]),
        ])
    }
    if (!polygons.length) return
    // Round-cap trigonometry can place shared vertices a few ULPs apart. Snap
    // before clipping so coincident edges agree; 1e-9 mm is far below the
    // precision of the Float32 mesh uploaded to the GPU.
    const snapped = polygons.map((polygon) =>
      polygon.map((ring) =>
        ring.map<[number, number]>(([x, y]) => [
          Math.round(x * 1e9) / 1e9,
          Math.round(y * 1e9) / 1e9,
        ]),
      ),
    )
    // Tessellate the union, not overlapping triangles: source-over blending
    // must apply the note's alpha only once even at crossings and filled edges.
    for (const polygon of polygonClipping.union(
      snapped[0],
      ...snapped.slice(1),
    ))
      this.polygon(polygon.map((ring) => ring.map(([x, y]) => ({ x, y }))))
  }
  build(): Mesh {
    return {
      vertices: this.vertices.toTypedArray(),
      indices: this.indices.toTypedArray(),
    }
  }
}
function capsule(a: Point, b: Point, width: number): Point[] {
  const angle = Math.atan2(b.y - a.y, b.x - a.x),
    r = width / 2
  const points: Point[] = []
  for (let i = 0; i <= 12; i++) {
    const t = angle + Math.PI / 2 + (i * Math.PI) / 12
    points.push({ x: a.x + r * Math.cos(t), y: a.y + r * Math.sin(t) })
  }
  for (let i = 0; i <= 12; i++) {
    const t = angle - Math.PI / 2 + (i * Math.PI) / 12
    points.push({ x: b.x + r * Math.cos(t), y: b.y + r * Math.sin(t) })
  }
  return points
}
export function rotate(p: Point, center: Point, degrees = 0): Point {
  const t = (degrees * Math.PI) / 180,
    x = p.x - center.x,
    y = p.y - center.y
  return {
    x: center.x + x * Math.cos(t) - y * Math.sin(t),
    y: center.y + x * Math.sin(t) + y * Math.cos(t),
  }
}
export function ellipse(
  center: Point,
  width: number,
  height = width,
  rotation = 0,
): Point[] {
  if (!(width > 0 && height > 0)) return []
  return Array.from({ length: 96 }, (_, index) => {
    const angleRadians = (index * 2 * Math.PI) / 96
    return rotate(
      {
        x: center.x + (Math.cos(angleRadians) * width) / 2,
        y: center.y + (Math.sin(angleRadians) * height) / 2,
      },
      center,
      rotation,
    )
  })
}

export function adaptiveCircle({
  center,
  diameterMm,
}: {
  center: Point
  diameterMm: number
}): Point[] {
  if (!(diameterMm > 0)) return []
  const radiusMm = diameterMm / 2
  const segmentCount = getCircleSegmentCount(radiusMm)

  return Array.from({ length: segmentCount }, (_, index) => {
    const angleRadians = (index * 2 * Math.PI) / segmentCount
    return {
      x: center.x + Math.cos(angleRadians) * radiusMm,
      y: center.y + Math.sin(angleRadians) * radiusMm,
    }
  })
}
export function rectangle(
  center: Point,
  width: number,
  height: number,
  radius = 0,
  rotation = 0,
): Point[] {
  if (!(width > 0 && height > 0)) return []
  radius = Math.max(0, Math.min(radius, width / 2, height / 2))
  const points: Point[] = []
  for (let corner = 0; corner < 4; corner++) {
    const sx = corner === 0 || corner === 3 ? 1 : -1
    const sy = corner < 2 ? 1 : -1
    const steps = radius ? 24 : 1
    for (let i = 0; i < steps; i++) {
      const t = ((corner + i / (steps - 1 || 1)) * Math.PI) / 2
      points.push(
        rotate(
          {
            x: center.x + sx * (width / 2 - radius) + radius * Math.cos(t),
            y: center.y + sy * (height / 2 - radius) + radius * Math.sin(t),
          },
          center,
          rotation,
        ),
      )
    }
  }
  return points
}
/** DXF-style bulges used by Circuit JSON BRep rings, including major arcs. */
export function expandBrepRing(
  vertices: (Point & { bulge?: number })[],
): Point[] {
  const points: Point[] = []
  for (let i = 0; i < vertices.length; i++) {
    const a = vertices[i],
      b = vertices[(i + 1) % vertices.length]
    points.push({ x: a.x, y: a.y })
    const bulge = a.bulge ?? 0,
      dx = b.x - a.x,
      dy = b.y - a.y
    if (!bulge || (!dx && !dy)) continue
    const sweep = 4 * Math.atan(bulge)
    const center = {
      x: (a.x + b.x) / 2 - (dy * (1 - bulge * bulge)) / (4 * bulge),
      y: (a.y + b.y) / 2 + (dx * (1 - bulge * bulge)) / (4 * bulge),
    }
    const angle = Math.atan2(a.y - center.y, a.x - center.x),
      r = Math.hypot(a.x - center.x, a.y - center.y)
    const steps = Math.max(2, Math.ceil(Math.abs(sweep) / (Math.PI / 48)))
    for (let j = 1; j < steps; j++)
      points.push({
        x: center.x + r * Math.cos(angle + (sweep * j) / steps),
        y: center.y + r * Math.sin(angle + (sweep * j) / steps),
      })
  }
  return points
}

export function slotPathPolygons({
  route,
  slotWidth,
  slotLength,
  spaceBetweenSlots,
  slotCornerRadius,
}: {
  route: Point[]
  slotWidth: number
  slotLength?: number
  spaceBetweenSlots?: number
  slotCornerRadius?: number
}): Point[][][] {
  if (!Array.isArray(route) || route.length < 2 || !(slotWidth > 0)) return []
  const cornerRadius = Math.max(
    0,
    Math.min(slotCornerRadius ?? slotWidth / 2, slotWidth / 2),
  )

  const snapRing = (ring: Point[]): [number, number][] =>
    ring.map(({ x, y }) => [
      Math.round(x * 1e9) / 1e9,
      Math.round(y * 1e9) / 1e9,
    ])

  const polygons: Polygon[] = []
  const isDashed =
    typeof slotLength === "number" &&
    slotLength > 0 &&
    typeof spaceBetweenSlots === "number" &&
    spaceBetweenSlots >= 0 &&
    slotLength + spaceBetweenSlots > 0

  if (isDashed) {
    const segs: { a: Point; b: Point; len: number; startDist: number }[] = []
    let totalLen = 0
    for (let i = 1; i < route.length; i++) {
      const a = route[i - 1],
        b = route[i]
      const len = Math.hypot(b.x - a.x, b.y - a.y)
      if (len > 0) {
        segs.push({ a, b, len, startDist: totalLen })
        totalLen += len
      }
    }
    const stride = slotLength + spaceBetweenSlots
    for (let dashStart = 0; dashStart < totalLen - 1e-9; dashStart += stride) {
      const dashEnd = Math.min(dashStart + slotLength, totalLen)
      if (!(dashEnd > dashStart)) break
      for (const seg of segs) {
        const segEnd = seg.startDist + seg.len
        const s0 = Math.max(dashStart, seg.startDist)
        const s1 = Math.min(dashEnd, segEnd)
        if (!(s1 > s0)) continue
        const t0 = (s0 - seg.startDist) / seg.len
        const t1 = (s1 - seg.startDist) / seg.len
        const p0 = {
          x: seg.a.x + (seg.b.x - seg.a.x) * t0,
          y: seg.a.y + (seg.b.y - seg.a.y) * t0,
        }
        const p1 = {
          x: seg.a.x + (seg.b.x - seg.a.x) * t1,
          y: seg.a.y + (seg.b.y - seg.a.y) * t1,
        }
        const subLen = s1 - s0
        const angleDeg = (Math.atan2(p1.y - p0.y, p1.x - p0.x) * 180) / Math.PI
        polygons.push([
          snapRing(
            rectangle(
              { x: (p0.x + p1.x) / 2, y: (p0.y + p1.y) / 2 },
              subLen,
              slotWidth,
              Math.min(cornerRadius, subLen / 2),
              angleDeg,
            ),
          ),
        ])
        if (s0 > dashStart + 1e-9) {
          polygons.push([snapRing(ellipse(p0, slotWidth))])
        }
      }
    }
  } else {
    const first = route[0],
      last = route[route.length - 1]
    const isClosed =
      route.length > 2 && Math.hypot(first.x - last.x, first.y - last.y) <= 1e-6
    const segIndices: number[] = []
    for (let i = 1; i < route.length; i++) {
      if (
        Math.hypot(route[i].x - route[i - 1].x, route[i].y - route[i - 1].y) > 0
      ) {
        segIndices.push(i)
      }
    }
    for (let k = 0; k < segIndices.length; k++) {
      const i = segIndices[k]
      const a = route[i - 1],
        b = route[i]
      const len = Math.hypot(b.x - a.x, b.y - a.y)
      const dx = (b.x - a.x) / len,
        dy = (b.y - a.y) / len
      const extStart = !isClosed && k === 0 ? cornerRadius : 0
      const extEnd = !isClosed && k === segIndices.length - 1 ? cornerRadius : 0
      const p0 = { x: a.x - dx * extStart, y: a.y - dy * extStart }
      const p1 = { x: b.x + dx * extEnd, y: b.y + dy * extEnd }
      const fullLen = len + extStart + extEnd
      const angleDeg = (Math.atan2(dy, dx) * 180) / Math.PI
      polygons.push([
        snapRing(
          rectangle(
            { x: (p0.x + p1.x) / 2, y: (p0.y + p1.y) / 2 },
            fullLen,
            slotWidth,
            Math.min(
              k === 0 || k === segIndices.length - 1 ? cornerRadius : 0,
              fullLen / 2,
            ),
            angleDeg,
          ),
        ),
      ])
      if (k > 0) {
        polygons.push([snapRing(ellipse(a, slotWidth))])
      }
    }
    if (isClosed && segIndices.length > 0) {
      polygons.push([snapRing(ellipse(first, slotWidth))])
    }
  }

  if (!polygons.length) return []
  return polygonClipping
    .union(polygons[0], ...polygons.slice(1))
    .map((poly) => poly.map((ring) => ring.map(([x, y]) => ({ x, y }))))
}
