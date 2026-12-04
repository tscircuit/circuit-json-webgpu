import { afterAll, beforeAll, expect, test } from "bun:test"
import { mkdir } from "node:fs/promises"
import { fileURLToPath } from "node:url"
import { Resvg } from "@resvg/resvg-js"
import { convertCircuitJsonToPcbSvg } from "circuit-to-svg-rounded-paste"
import type { Browser } from "playwright"
import { PNG } from "pngjs"
import { createServer, type ViteDevServer } from "vite"
import type { RenderOptions } from "../lib"
import { launchWebGpuBrowser } from "../scripts/lib/launch-webgpu-browser"
import {
  pasteTransform,
  pasteViewport,
  solderPasteElements,
} from "./fixtures/solder-paste/elements"
import { featureSnapshot } from "./parity/snapshot"

let server: ViteDevServer | undefined
let browser: Browser | undefined
let frames: Record<string, string>
let uploads: number
let diagnostics: unknown[]

const pixel = (frame: string, x: number, y: number) => {
  const image = PNG.sync.read(Buffer.from(frame, "base64"))
  const offset = (y * image.width + x) * 4
  return [...image.data.subarray(offset, offset + 4)]
}

beforeAll(async () => {
  server = await createServer({
    root: fileURLToPath(new URL("../", import.meta.url)),
    server: { host: "127.0.0.1", port: 0, hmr: false },
    logLevel: "error",
  })
  await server.listen()
  browser = await launchWebGpuBrowser()
  const page = await browser.newPage()
  const errors: string[] = []
  page.on("pageerror", (error) => errors.push(error.message))
  await page.goto(server.resolvedUrls!.local[0])
  await page.waitForFunction(() => window.gpuTest)
  const result = await page.evaluate(
    async ({ elements, transform }) => {
      const canvas = document.querySelector("canvas")!
      canvas.width = 720
      canvas.height = 240
      const { drawer } = window.gpuTest
      const options = {
        transform,
        background: [0, 0, 0, 1] as const,
        selectedLayer: "top",
        hiddenLayerOpacity: 0,
        layers: ["top_paste", "bottom_paste"],
        showSolderPaste: true,
      }
      drawer.drawElements(elements, { ...options, showSolderPaste: undefined })
      const initialUploads = drawer.stats.geometryUploads
      const frames: Record<string, string> = {}
      const capture = async (name: string, options: RenderOptions) => {
        drawer.render(options)
        await drawer.flush()
        frames[name] = canvas.toDataURL("image/png").split(",")[1]
      }
      await capture("default", {})
      await capture("top", options)
      await capture("bottom", { selectedLayer: "bottom" })
      const hidden = { showSolderPaste: false, selectedLayer: "bottom" }
      await capture("hidden", hidden)
      const shown = { showSolderPaste: true, selectedLayer: "top" }
      await capture("filtered", { ...shown, layers: ["top"] })
      await capture("xray", {
        layers: undefined,
        xRayElementIds: ["rounded-top"],
      })
      const visibilityUploads = drawer.stats.geometryUploads - initialUploads
      drawer.setCircuitJson([
        {
          type: "pcb_board",
          pcb_board_id: "board",
          center: { x: 0, y: 0 },
          width: 12,
          height: 4,
          num_layers: 2,
          thickness: 1.6,
          material: "fr4",
        },
        {
          type: "pcb_smtpad",
          pcb_smtpad_id: "copper",
          shape: "rect",
          layer: "top",
          x: -3,
          y: 0,
          width: 4,
          height: 2,
          is_covered_with_solder_mask: true,
        },
        ...elements,
      ])
      await capture("overlay", {
        showSolderMask: true,
        xRayElementIds: [],
      })
      return {
        frames,
        uploads: visibilityUploads,
        diagnostics: drawer.diagnostics,
      }
    },
    { elements: solderPasteElements, transform: pasteTransform },
  )
  expect(errors).toEqual([])
  frames = result.frames
  uploads = result.uploads
  diagnostics = result.diagnostics
  await mkdir(new URL("./actual/parity/", import.meta.url), { recursive: true })
  for (const layer of ["top", "bottom"] as const) {
    const svg = convertCircuitJsonToPcbSvg(solderPasteElements, {
      width: 720,
      height: 240,
      viewport: pasteViewport,
      layer,
      showSolderPaste: true,
      drawPaddingOutsideBoard: false,
      includeVersion: false,
      backgroundColor: "#000000",
      colorOverrides: { boardOutline: "transparent" },
    })
    const reference = PNG.sync.read(new Resvg(svg).render().asPng())
    const gpu = PNG.sync.read(Buffer.from(frames[layer], "base64"))
    const key = `solder-paste-${layer}-rounded-and-square`
    const snapshot = await featureSnapshot(key, reference, gpu, key)
    expect(snapshot.pass).toBe(true)
  }
}, 30_000)

afterAll(async () => {
  await browser?.close()
  await server?.close()
})

test("WebGPU shows rounded paste on either side and keeps zero-radius corners square", () => {
  expect(diagnostics).toEqual([])
  for (const side of ["top", "bottom"]) {
    expect(pixel(frames[side], 180, 120)).toEqual([105, 105, 105, 255])
    expect(pixel(frames[side], 540, 120)).toEqual([105, 105, 105, 255])
    expect(pixel(frames[side], 481, 76)).toEqual([105, 105, 105, 255])
  }
  expect(pixel(frames.top, 121, 76)).toEqual([0, 0, 0, 255])
  for (const name of ["default", "hidden", "filtered", "xray"]) {
    expect(pixel(frames[name], 180, 120)).toEqual([0, 0, 0, 255])
  }
  expect(pixel(frames.overlay, 180, 120)).toEqual([105, 105, 105, 255])
  expect(pixel(frames.overlay, 260, 120)).toEqual([12, 55, 33, 255])
  expect(uploads).toBe(0)
})
