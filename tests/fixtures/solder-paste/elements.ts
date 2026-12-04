import type { CircuitJson } from "../../../lib"

export const solderPasteElements = [
  {
    type: "pcb_solder_paste",
    pcb_solder_paste_id: "rounded-top",
    shape: "rect",
    layer: "top",
    x: -3,
    y: 0,
    width: 2,
    height: 1.5,
    corner_radius: 0.4,
  },
  {
    type: "pcb_solder_paste",
    pcb_solder_paste_id: "square-top",
    shape: "rect",
    layer: "top",
    x: 3,
    y: 0,
    width: 2,
    height: 1.5,
    corner_radius: 0,
  },
  {
    type: "pcb_solder_paste",
    pcb_solder_paste_id: "rounded-bottom",
    shape: "rotated_rect",
    layer: "bottom",
    x: -3,
    y: 0,
    width: 2,
    height: 1.5,
    corner_radius: 0.4,
    ccw_rotation: 30,
  },
  {
    type: "pcb_solder_paste",
    pcb_solder_paste_id: "square-bottom",
    shape: "rect",
    layer: "bottom",
    x: 3,
    y: 0,
    width: 2,
    height: 1.5,
  },
] satisfies CircuitJson

export const pasteViewport = { minX: -6, maxX: 6, minY: -2, maxY: 2 }
export const pasteTransform = { a: 60, b: 0, c: 0, d: -60, e: 360, f: 120 }
