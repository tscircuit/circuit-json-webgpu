import { expect, test } from "bun:test"
import type { PcbSolderPaste } from "circuit-json"
import { compileCircuitJson } from "../lib"
import { area, meshBounds, meshCovers } from "./fixtures/mesh-geometry"

const base = {
  type: "pcb_solder_paste" as const,
  pcb_solder_paste_id: "paste",
  layer: "top" as const,
  x: 0,
  y: 0,
}

for (const paste of [
  { ...base, shape: "circle", radius: 1 },
  { ...base, shape: "oval", width: 4, height: 2 },
  { ...base, shape: "pill", width: 4, height: 2, radius: 0.25 },
  {
    ...base,
    shape: "rotated_pill",
    width: 4,
    height: 2,
    radius: 0.25,
    ccw_rotation: 90,
  },
] satisfies PcbSolderPaste[]) {
  test(`${paste.shape} paste keeps its contour and custom layer color`, () => {
    const scene = compileCircuitJson([paste], {
      layerColors: { top_paste: [0.2, 0.4, 0.6, 1] },
    })
    expect(scene.diagnostics).toEqual([])
    expect(scene.layers.map((layer) => layer.name)).toEqual(["top_paste"])
    const mesh = scene.layers[0].paint
    expect(Array.from(mesh.vertices.slice(2, 6))).toEqual([
      expect.closeTo(0.2, 5),
      expect.closeTo(0.4, 5),
      expect.closeTo(0.6, 5),
      1,
    ])
    if (paste.shape === "circle") {
      expect(area(mesh)).toBeCloseTo(Math.PI, 2)
    } else if (paste.shape === "oval") {
      expect(area(mesh)).toBeCloseTo(2 * Math.PI, 2)
    } else {
      expect(area(mesh)).toBeCloseTo(8 - (4 - Math.PI) * 0.25 ** 2, 2)
      expect(meshBounds(mesh)).toEqual(
        paste.shape === "rotated_pill" ? [-1, 1, -2, 2] : [-2, 2, -1, 1],
      )
    }
  })
}

test("polygon paste preserves holes without creating copper or soldermask", () => {
  const scene = compileCircuitJson([
    {
      type: "pcb_solder_paste",
      pcb_solder_paste_id: "polygon",
      shape: "polygon",
      layer: "bottom",
      points: [
        { x: -2, y: -1 },
        { x: 2, y: -1 },
        { x: 2, y: 1 },
        { x: -2, y: 1 },
      ],
      holes: [
        [
          { x: -0.5, y: -0.5 },
          { x: 0.5, y: -0.5 },
          { x: 0.5, y: 0.5 },
          { x: -0.5, y: 0.5 },
        ],
      ],
    },
  ])
  expect(scene.diagnostics).toEqual([])
  expect(scene.layers.map((layer) => layer.name)).toEqual(["bottom_paste"])
  const mesh = scene.layers[0].paint
  expect(area(mesh)).toBeCloseTo(7, 6)
  expect(meshCovers({ mesh, point: { x: 0, y: 0 } })).toBe(false)
  expect(meshCovers({ mesh, point: { x: 1, y: 0 } })).toBe(true)
})
