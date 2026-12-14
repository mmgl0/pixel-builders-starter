// The browser host: builds the devices and runtime, runs the fixed loop, draws.
// Nothing here changes the world except through the input devices.
import { Clock } from "@typeonce/ritmo"
import * as FixedLoop from "@typeonce/ritmo/FixedLoop"
import { BrowserTickSource, Keyboard } from "@typeonce/ritmo-browser"
import { Actions, ControlsInput, idleDevices, keys, makeControls, makeTouch } from "./controls.ts"
import { Game, GameFlow, saves, PLAYER, TILE, step, WORLD } from "./sim/schema.ts"
import { ReadPlayers, ReadRound, ReadTiles, setup, update } from "./sim/systems.ts"

const canvas = document.querySelector<HTMLCanvasElement>("#game")
const ctx = canvas?.getContext("2d")
if (!canvas || !ctx) throw new Error("The page has no canvas")

const keyboard = Keyboard.actions(window, keys)
const touch = makeTouch(canvas, window)

const made = Game.Runtime.make({
  saves,
  services: Game.Runtime.services(Game.Runtime.service(ControlsInput, makeControls({ keyboard, touch }))),
  resources: { Time: Clock.start(step), Input: Actions.idle(idleDevices), Score: { count: 0 } },
  machines: Game.Runtime.machines(Game.Runtime.machine(GameFlow, { _tag: "Title" }))
})
if (!made.ok) throw new Error("The game could not start")
const runtime = made.value
const first = runtime.tick(setup)
if (!first.ok) throw new Error("The game could not set up")

/** Keeps the canvas at the screen's real pixels so the art stays sharp on a retina iPad. */
const fit = () => {
  const ratio = window.devicePixelRatio || 1
  canvas.width = Math.round(canvas.clientWidth * ratio)
  canvas.height = Math.round(canvas.clientHeight * ratio)
}
fit()
window.addEventListener("resize", fit)

/**
 * Hides Safari's address and tab bars on the first tap. iPad Safari allows full screen only from a
 * user gesture, and names the call `webkitRequestFullscreen`. iPhone Safari has no full screen for a page.
 */
type FullscreenTarget = HTMLElement & { webkitRequestFullscreen?: () => void }
type FullscreenDocument = Document & { webkitFullscreenElement?: Element | null }
const goFullscreen = () => {
  const page = document as FullscreenDocument
  if (page.fullscreenElement || page.webkitFullscreenElement) return
  const root = document.documentElement as FullscreenTarget
  if (root.requestFullscreen) root.requestFullscreen().catch(() => {})
  else root.webkitRequestFullscreen?.()
}
canvas.addEventListener("touchend", goFullscreen)
canvas.addEventListener("click", goFullscreen)

const draw = () => {
  const ratio = window.devicePixelRatio || 1
  // The art grid is scaled by a whole number of device pixels, centered; fractions stay in the simulation.
  const scale = Math.max(1, Math.floor(Math.min(canvas.width / WORLD.width, canvas.height / WORLD.height)))
  const left = Math.floor((canvas.width - WORLD.width * scale) / 2)
  const top = Math.floor((canvas.height - WORLD.height * scale) / 2)

  ctx.imageSmoothingEnabled = false
  ctx.fillStyle = "#14121f"
  ctx.fillRect(0, 0, canvas.width, canvas.height)
  ctx.fillStyle = "#2a2540"
  ctx.fillRect(left, top, WORLD.width * scale, WORLD.height * scale)

  const tileHalf = TILE.size / 2
  for (const { x, y, kind } of runtime.inspect(ReadTiles)) {
    ctx.fillStyle = kind === "gem" ? "#06d6a0" : "#ef476f"
    ctx.fillRect(left + Math.round(x - tileHalf) * scale, top + Math.round(y - tileHalf) * scale, TILE.size * scale, TILE.size * scale)
  }

  const half = PLAYER.size / 2
  ctx.fillStyle = "#ffd166"
  for (const { x, y } of runtime.inspect(ReadPlayers)) {
    ctx.fillRect(left + Math.round(x - half) * scale, top + Math.round(y - half) * scale, PLAYER.size * scale, PLAYER.size * scale)
  }

  const round = runtime.inspect(ReadRound)
  ctx.fillStyle = "#f4f1de"
  ctx.font = `${8 * scale}px monospace`
  ctx.textAlign = "left"
  ctx.fillText(`Gems: ${round.score}`, left + 4 * scale, top + 12 * scale)

  if (round.flow._tag !== "Playing") {
    ctx.fillStyle = "rgba(20, 18, 31, 0.75)"
    ctx.fillRect(left, top, WORLD.width * scale, WORLD.height * scale)
    ctx.fillStyle = "#f4f1de"
    ctx.textAlign = "center"
    ctx.font = `${16 * scale}px monospace`
    const title = round.flow._tag === "Title" ? "Pixel Builders Starter"
      : round.flow._tag === "Won" ? "You got every gem!"
      : "You touched lava"
    ctx.fillText(title, left + (WORLD.width * scale) / 2, top + (WORLD.height * scale) / 2 - 10 * scale)
    ctx.font = `${8 * scale}px monospace`
    if (round.flow._tag !== "Title") {
      const score = round.flow._tag === "Won" ? round.flow.score : round.score
      ctx.fillText(`Score: ${score}`, left + (WORLD.width * scale) / 2, top + (WORLD.height * scale) / 2 + 10 * scale)
    }
  }

  // Touch controls, in CSS pixels: the stick under the thumb, and the home button.
  const view = touch.view()
  ctx.save()
  ctx.scale(ratio, ratio)
  ctx.globalAlpha = 0.5
  ctx.fillStyle = "#f4f1de"
  const stick = view.sticks.move
  if (stick) {
    ctx.fillRect(stick.origin.x - 4, stick.origin.y - 4, 8, 8)
    ctx.fillRect(stick.knob.x - 14, stick.knob.y - 14, 28, 28)
  }
  const home = view.layout.buttons.home
  ctx.globalAlpha = view.buttons.home.held ? 0.9 : 0.4
  ctx.fillRect(home.center.x - home.radius, home.center.y - home.radius, home.radius * 2, home.radius * 2)

  // The confirm button only matters off the playing screen: draw it there, with its label on it,
  // so the Builder taps the button and not the middle of the screen.
  if (round.flow._tag !== "Playing") {
    const confirm = view.layout.buttons.confirm
    ctx.globalAlpha = view.buttons.confirm.held ? 1 : 0.9
    ctx.fillStyle = "#ffd166"
    ctx.beginPath()
    ctx.arc(confirm.center.x, confirm.center.y, confirm.radius, 0, Math.PI * 2)
    ctx.fill()
    ctx.fillStyle = "#14121f"
    ctx.font = "bold 16px monospace"
    ctx.textAlign = "center"
    ctx.textBaseline = "middle"
    ctx.fillText(round.flow._tag === "Title" ? "START" : "AGAIN", confirm.center.x, confirm.center.y)
  }
  ctx.restore()
}

const loop = FixedLoop.start({
  source: BrowserTickSource.make(window),
  step,
  maxFrameSeconds: 0.25,
  maxStepsPerFrame: 5,
  update: () => runtime.tick(update),
  render: draw,
  onFailure: (failure) => console.error(failure)
})
if (!loop.ok) throw new Error("The loop could not start")
