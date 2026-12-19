import { expect, test } from "bun:test"
import type { PcbFabricationNoteDimension } from "circuit-json"
import { compileCircuitJson } from "../lib"
import { MeshBuilder } from "../lib/geometry"
import { drawPcbDimension } from "../lib/pcb-dimension/draw-pcb-dimension"
import { getPcbDimensionGeometry } from "../lib/pcb-dimension/get-pcb-dimension-geometry"
import { flattenPolygon, triangulatePolygon } from "../lib/triangulate-polygon"

test("flattenPolygon and triangulatePolygon ignore empty and degenerate hole rings", () => {
  const outer = [
    { x: 0, y: 0 },
    { x: 10, y: 0 },
    { x: 10, y: 10 },
    { x: 0, y: 10 },
  ]
  const validHole = [
    { x: 2, y: 2 },
    { x: 2, y: 4 },
    { x: 4, y: 4 },
    { x: 4, y: 2 },
  ]

  const flatWithEmptyHole = flattenPolygon([outer, []])!
  expect(flatWithEmptyHole.holes).toEqual([])
  expect(flatWithEmptyHole.points).toHaveLength(8)

  const triWithEmptyHole = triangulatePolygon([outer, []])!
  const triOuterOnly = triangulatePolygon([outer])!
  expect(triWithEmptyHole.triangles).toEqual(triOuterOnly.triangles)

  const flatWithDegenerateAndValidHole = flattenPolygon([
    outer,
    [{ x: 1, y: 1 }],
    validHole,
  ])!
  expect(flatWithDegenerateAndValidHole.holes).toEqual([4])
  const triWithDegenerateHole = triangulatePolygon([
    outer,
    [{ x: 1, y: 1 }],
    validHole,
  ])!
  const triWithValidHole = triangulatePolygon([outer, validHole])!
  expect(triWithDegenerateHole.triangles).toEqual(triWithValidHole.triangles)
})

test("drawPcbDimension restores mesh.color so colored dimensions do not leak onto subsequent elements", () => {
  const mesh = new MeshBuilder()
  mesh.color = [0.2, 0.4, 0.6, 1]

  const coloredDimension: PcbFabricationNoteDimension = {
    type: "pcb_fabrication_note_dimension",
    pcb_fabrication_note_dimension_id: "dim_red",
    pcb_component_id: "comp_1",
    layer: "top",
    from: { x: 0, y: 0 },
    to: { x: 10, y: 0 },
    text: "10mm",
    font: "tscircuit2024",
    font_size: 1,
    arrow_size: 1,
    color: "#ff0000",
  }

  drawPcbDimension({ mesh, pcbDimension: coloredDimension })
  expect(mesh.color).toEqual([0.2, 0.4, 0.6, 1])

  // Also verify via compileCircuitJson that a second uncolored dimension keeps default color
  const defaultDimension: PcbFabricationNoteDimension = {
    ...coloredDimension,
    pcb_fabrication_note_dimension_id: "dim_default",
    from: { x: 0, y: 5 },
    to: { x: 10, y: 5 },
    color: undefined,
  }
  const scene = compileCircuitJson([coloredDimension, defaultDimension], {
    layerColors: { top_fabrication: [0.1, 0.2, 0.3, 1] },
  })
  const fabLayer = scene.layers.find((l) => l.name === "top_fabrication")!
  const defaultElementIndex = scene.elementIds.indexOf("dim_default")
  const defaultVertices: number[][] = []
  for (let i = 0; i < fabLayer.paint.vertices.length; i += 8) {
    if (fabLayer.paint.vertices[i + 6] === defaultElementIndex) {
      defaultVertices.push([
        fabLayer.paint.vertices[i + 2],
        fabLayer.paint.vertices[i + 3],
        fabLayer.paint.vertices[i + 4],
        fabLayer.paint.vertices[i + 5],
      ])
    }
  }
  expect(defaultVertices.length).toBeGreaterThan(0)
  expect(defaultVertices[0][0]).toBeCloseTo(0.1, 5)
  expect(defaultVertices[0][1]).toBeCloseTo(0.2, 5)
  expect(defaultVertices[0][2]).toBeCloseTo(0.3, 5)
})

test("getPcbDimensionGeometry guards non-finite text_ccw_rotation so drawPcbDimension does not emit NaN vertices", () => {
  const dimension: PcbFabricationNoteDimension = {
    type: "pcb_fabrication_note_dimension",
    pcb_fabrication_note_dimension_id: "dim_nan_rot",
    pcb_component_id: "comp_1",
    layer: "top",
    from: { x: 0, y: 0 },
    to: { x: 10, y: 0 },
    text: "10mm",
    font: "tscircuit2024",
    font_size: 1,
    arrow_size: 1,
    text_ccw_rotation: Number.NaN,
  }

  const geometry = getPcbDimensionGeometry({ pcbDimension: dimension })
  expect(Number.isFinite(geometry.label!.ccwRotationDegrees)).toBe(true)
  expect(geometry.label!.ccwRotationDegrees).toBe(0)

  const mesh = new MeshBuilder()
  expect(() =>
    drawPcbDimension({ mesh, pcbDimension: dimension }),
  ).not.toThrow()
})
