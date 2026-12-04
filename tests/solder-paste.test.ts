import { expect, test } from "bun:test"
import { compileCircuitJson } from "../lib"
import { area, meshCovers } from "./fixtures/mesh-geometry"
import { solderPasteElements } from "./fixtures/solder-paste/elements"

test.failing(
  "paste compiles into separate layers with rounded, rotated, and square openings",
  () => {
    const original = structuredClone(solderPasteElements)
    const scene = compileCircuitJson(solderPasteElements)
    expect(scene.diagnostics).toEqual([])
    expect(scene.layers.map((layer) => layer.name)).toEqual([
      "top_paste",
      "bottom_paste",
    ])
    const top = scene.layers[0].paint
    expect(meshCovers({ mesh: top, point: { x: -3, y: 0 } })).toBe(true)
    expect(meshCovers({ mesh: top, point: { x: -3.98, y: 0.73 } })).toBe(false)
    expect(meshCovers({ mesh: top, point: { x: 2.02, y: 0.73 } })).toBe(true)
    for (const layer of scene.layers) {
      expect(area(layer.paint)).toBeCloseTo(6 - (4 - Math.PI) * 0.4 ** 2, 2)
      expect(layer.erase.indices).toHaveLength(0)
    }
    expect(solderPasteElements).toEqual(original)
  },
)
