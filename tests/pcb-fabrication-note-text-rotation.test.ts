import { expect, test } from "bun:test"
import { compileCircuitJson } from "../lib"
import { MeshBuilder, rotate } from "../lib/geometry"
import { drawText } from "../lib/text/draw-text"

test("pcb_fabrication_note_text honors ccw_rotation around anchor_position", () => {
  const anchor = { x: 4, y: -3 }

  for (const yAxis of ["up", "down"] as const) {
    const unrotated = new MeshBuilder()
    drawText(
      unrotated,
      {
        type: "pcb_fabrication_note_text",
        text: "MMMMM",
        font_size: 2,
        anchor_position: anchor,
        anchor_alignment: "center",
        layer: "top",
        ccw_rotation: 0,
      },
      yAxis,
    )

    const rotated = new MeshBuilder()
    drawText(
      rotated,
      {
        type: "pcb_fabrication_note_text",
        text: "MMMMM",
        font_size: 2,
        anchor_position: anchor,
        anchor_alignment: "center",
        layer: "top",
        ccw_rotation: 90,
      },
      yAxis,
    )

    const baseVertices = unrotated.build().vertices
    const rotatedVertices = rotated.build().vertices
    expect(rotatedVertices.length).toBeGreaterThan(0)
    expect(rotatedVertices.length).toBe(baseVertices.length)

    const signedAngle = yAxis === "up" ? 90 : -90
    for (let offset = 0; offset < baseVertices.length; offset += 8) {
      const expected = rotate(
        { x: baseVertices[offset] ?? 0, y: baseVertices[offset + 1] ?? 0 },
        anchor,
        signedAngle,
      )
      expect(rotatedVertices[offset]).toBeCloseTo(expected.x, 5)
      expect(rotatedVertices[offset + 1]).toBeCloseTo(expected.y, 5)
    }
  }

  const scene = compileCircuitJson([
    {
      type: "pcb_fabrication_note_text",
      pcb_fabrication_note_text_id: "fab_rot_90",
      pcb_component_id: "pcb_component_1",
      font: "tscircuit2024",
      font_size: 2,
      text: "MMMMM",
      anchor_position: anchor,
      anchor_alignment: "center",
      layer: "top",
      ccw_rotation: 90,
    },
  ])
  expect(scene.diagnostics).toEqual([])
  const fabLayer = scene.layers.find(
    (layer) => layer.name === "top_fabrication",
  )
  expect(fabLayer).toBeDefined()
  const xs: number[] = []
  const ys: number[] = []
  const fabVertices = fabLayer?.paint.vertices ?? new Float32Array()
  for (let offset = 0; offset < fabVertices.length; offset += 8) {
    xs.push(fabVertices[offset] ?? 0)
    ys.push(fabVertices[offset + 1] ?? 0)
  }
  const width = Math.max(...xs) - Math.min(...xs)
  const height = Math.max(...ys) - Math.min(...ys)
  expect(height).toBeGreaterThan(width * 3)
})
