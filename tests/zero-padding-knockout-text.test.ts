import fs from "node:fs"
import path from "node:path"
import { expect, test } from "bun:test"
import { MeshBuilder } from "../lib/geometry"
import { drawText } from "../lib/text/draw-text"

test("carves zero-padding knockout glyphs cleanly on mirrored and rotated text", () => {
  const buildTextMesh = (extra: Record<string, unknown>) => {
    const builder = new MeshBuilder()
    drawText(builder, {
      type: "pcb_copper_text",
      text: "B!",
      font_size: 10,
      layer: "top",
      anchor_position: { x: 0, y: 0 },
      ...extra,
    })
    return builder.build()
  }

  const getMeshArea = (mesh: ReturnType<typeof buildTextMesh>) => {
    let sum = 0
    for (let i = 0; i < mesh.indices.length; i += 3) {
      const idxA = mesh.indices[i] ?? 0
      const idxB = mesh.indices[i + 1] ?? 0
      const idxC = mesh.indices[i + 2] ?? 0
      const ax = mesh.vertices[idxA * 8] ?? 0
      const ay = mesh.vertices[idxA * 8 + 1] ?? 0
      const bx = mesh.vertices[idxB * 8] ?? 0
      const by = mesh.vertices[idxB * 8 + 1] ?? 0
      const cx = mesh.vertices[idxC * 8] ?? 0
      const cy = mesh.vertices[idxC * 8 + 1] ?? 0
      sum += Math.abs((bx - ax) * (cy - ay) - (by - ay) * (cx - ax)) / 2
    }
    return sum
  }

  const renderMeshTriangles = (
    mesh: ReturnType<typeof buildTextMesh>,
    offsetX: number,
  ) => {
    const polys: string[] = []
    for (let i = 0; i < mesh.indices.length; i += 3) {
      const idxA = mesh.indices[i] ?? 0
      const idxB = mesh.indices[i + 1] ?? 0
      const idxC = mesh.indices[i + 2] ?? 0
      const ax = ((mesh.vertices[idxA * 8] ?? 0) + offsetX).toFixed(4)
      const ay = (-(mesh.vertices[idxA * 8 + 1] ?? 0)).toFixed(4)
      const bx = ((mesh.vertices[idxB * 8] ?? 0) + offsetX).toFixed(4)
      const by = (-(mesh.vertices[idxB * 8 + 1] ?? 0)).toFixed(4)
      const cx = ((mesh.vertices[idxC * 8] ?? 0) + offsetX).toFixed(4)
      const cy = (-(mesh.vertices[idxC * 8 + 1] ?? 0)).toFixed(4)
      polys.push(`<polygon points="${ax},${ay} ${bx},${by} ${cx},${cy}"/>`)
    }
    return polys.join("")
  }

  const normal = buildTextMesh({})
  const xs: number[] = []
  const ys: number[] = []
  for (let i = 0; i < normal.vertices.length; i += 8) {
    xs.push(normal.vertices[i] ?? 0)
    ys.push(normal.vertices[i + 1] ?? 0)
  }
  const expectedBoxArea =
    (Math.max(...xs) - Math.min(...xs)) * (Math.max(...ys) - Math.min(...ys))
  const zeroPadding = { left: 0, right: 0, top: 0, bottom: 0 }

  const bottomKnockout = buildTextMesh({
    layer: "bottom",
    is_knockout: true,
    knockout_padding: zeroPadding,
  })
  expect(getMeshArea(bottomKnockout) + getMeshArea(normal)).toBeCloseTo(
    expectedBoxArea,
    3,
  )

  const rotatedKnockout = buildTextMesh({
    ccw_rotation: 180,
    is_knockout: true,
    knockout_padding: zeroPadding,
  })
  expect(getMeshArea(rotatedKnockout) + getMeshArea(normal)).toBeCloseTo(
    expectedBoxArea,
    3,
  )

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="520" height="240" viewBox="-16 -8 32 16">
  <rect x="-16" y="-8" width="32" height="16" fill="#14181f"/>
  <g fill="#4da3ff">${renderMeshTriangles(bottomKnockout, -7.5)}</g>
  <g fill="#e65c4f">${renderMeshTriangles(rotatedKnockout, 7.5)}</g>
</svg>\n`
  const snapPath = path.join(
    import.meta.dir,
    "__snapshots__",
    "zero-padding-knockout-text.snap.svg",
  )
  expect(svg).toBe(fs.readFileSync(snapPath, "utf8"))
})
