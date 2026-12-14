import { expect, test } from "bun:test"
import { Clock } from "@typeonce/ritmo"
import { Keyboard, Touch } from "@typeonce/ritmo-browser"
import { Actions, ControlsInput, idleDevices, keys, makeControls } from "../controls.ts"
import { Game, saves, PLAYER, step, WORLD } from "./schema.ts"
import { ReadPlayers, setup, update } from "./systems.ts"

const names = { buttons: ["home"], sticks: ["move"] } as const

const play = (
  keyboard: Keyboard.Timeline<typeof keys>,
  touch: Touch.Timeline<"home", "move">,
  frames: number
) => {
  // The same controls as the page, with scripted devices in place of the live ones.
  const controls = makeControls({
    keyboard: Keyboard.scripted(keys, keyboard),
    touch: Touch.scripted(names, touch)
  } as never)
  const made = Game.Runtime.make({
    saves,
    services: Game.Runtime.services(Game.Runtime.service(ControlsInput, controls)),
    resources: { Time: Clock.start(step), Input: Actions.idle(idleDevices) }
  })
  if (!made.ok) throw new Error("runtime did not start")
  expect(made.value.tick(setup).ok).toBe(true)
  for (let i = 0; i < frames; i++) expect(made.value.tick(update).ok).toBe(true)
  const [player] = made.value.inspect(ReadPlayers)
  if (!player) throw new Error("no player")
  return player
}

const middle = { x: WORLD.width / 2, y: WORLD.height / 2 }

test("the player starts in the middle and stays put with no input", () => {
  expect(play([], [], 60)).toEqual(middle)
})

test("a thumb dragged right on the touch stick walks the player right", () => {
  const player = play([], [{ frame: 0, sticks: { move: { x: 1, y: 0 } } }], 60)
  expect(player.x).toBeCloseTo(middle.x + PLAYER.speed, 0)
  expect(player.y).toBe(middle.y)
})

test("half tilt walks half as fast", () => {
  const player = play([], [{ frame: 0, sticks: { move: { x: 0, y: 0.5 } } }], 60)
  expect(player.y).toBeCloseTo(middle.y + PLAYER.speed / 2, 0)
})

test("arrow keys walk the player on a desktop", () => {
  const player = play([{ frame: 0, press: ["move.left"] }], [], 30)
  expect(player.x).toBeCloseTo(middle.x - PLAYER.speed / 2, 0)
})

test("the player cannot leave the world", () => {
  const player = play([], [{ frame: 0, sticks: { move: { x: 1, y: 1 } } }], 600)
  expect(player).toEqual({ x: WORLD.width - PLAYER.size / 2, y: WORLD.height - PLAYER.size / 2 })
})

test("the home button sends the player back to the middle", () => {
  const player = play([], [
    { frame: 0, sticks: { move: { x: 1, y: 0 } } },
    { frame: 30, sticks: { move: null }, press: ["home"] },
    { frame: 31, release: ["home"] }
  ], 40)
  expect(player).toEqual(middle)
})
