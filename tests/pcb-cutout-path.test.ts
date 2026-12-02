import { expect, test } from "bun:test"
import { compileCircuitJson } from "../lib/compile-circuit"
import { slotPathPolygons } from "../lib/geometry"

test("compiles continuous and dashed pcb_cutout path milled slots without diagnostics", () => {
  const scene = compileCircuitJson([
    {
      type: "pcb_board",
      pcb_board_id: "board_slots",
      center: { x: 0, y: 0 },
      width: 20,
      height: 15,
      thickness: 1.6,
      num_layers: 2,
      material: "fr4",
    },
    {
      type: "pcb_copper_pour",
      pcb_copper_pour_id: "pour_top",
      layer: "top",
      shape: "rect",
      center: { x: 0, y: 0 },
      width: 18,
      height: 12,
    },
    {
      type: "pcb_cutout",
      pcb_cutout_id: "cutout_continuous_l_slot",
      shape: "path",
      route: [
        { x: -4, y: 0 },
        { x: 0, y: 0 },
        { x: 0, y: 3 },
      ],
      slot_width: 1.2,
    },
    {
      type: "pcb_cutout",
      pcb_cutout_id: "cutout_dashed_tabs",
      shape: "path",
      route: [
        { x: -6, y: -4 },
        { x: 6, y: -4 },
      ],
      slot_width: 0.8,
      slot_length: 2,
      space_between_slots: 1,
      slot_corner_radius: 0,
    },
  ] as any)

  expect(scene.diagnostics).toEqual([])

  const drillLayer = scene.layers.find((layer) => layer.name === "drill")
  const boardLayer = scene.layers.find((layer) => layer.name === "board")
  const topLayer = scene.layers.find((layer) => layer.name === "top")
  const edgeCutsLayer = scene.layers.find((layer) => layer.name === "edge_cuts")

  expect(drillLayer).toBeDefined()
  expect(drillLayer!.paint.indices.length).toBeGreaterThan(0)
  expect(boardLayer!.erase.indices.length).toBeGreaterThan(0)
  expect(topLayer!.erase.indices.length).toBeGreaterThan(0)
  expect(edgeCutsLayer!.paint.indices.length).toBeGreaterThan(0)

  const dashedPolys = slotPathPolygons({
    route: [
      { x: 0, y: 0 },
      { x: 8, y: 0 },
    ],
    slotWidth: 1,
    slotLength: 2,
    spaceBetweenSlots: 1,
    slotCornerRadius: 0,
  })
  // [0..2], [3..5], [6..8] => 3 distinct rectangular slot polygons
  expect(dashedPolys).toHaveLength(3)
})
