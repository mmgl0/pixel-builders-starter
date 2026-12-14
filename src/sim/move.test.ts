import { expect, test } from "bun:test"
import { Clock, Ops } from "@typeonce/ritmo"
import { Keyboard, Touch } from "@typeonce/ritmo-browser"
import { Actions, ControlsInput, idleDevices, keys, makeControls } from "../controls.ts"
import { Game, GameFlow, LAYOUT, saves, step } from "./schema.ts"
import { ReadPlayers, ReadRound, setup, update } from "./systems.ts"

const names = { buttons: ["home", "confirm"], sticks: ["move"] } as const

const play = (
  keyboard: Keyboard.Timeline<typeof keys>,
  touch: Touch.Timeline<"home" | "confirm", "move">,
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
    resources: { Time: Clock.start(step), Input: Actions.idle(idleDevices), Score: { count: 0 } },
    machines: Game.Runtime.machines(Game.Runtime.machine(GameFlow, { _tag: "Title" }))
  })
  if (!made.ok) throw new Error("runtime did not start")
  expect(made.value.tick(setup).ok).toBe(true)
  for (let i = 0; i < frames; i++) expect(made.value.tick(update).ok).toBe(true)
  const [player] = made.value.inspect(ReadPlayers)
  if (!player) throw new Error("no player")
  return { player, round: made.value.inspect(ReadRound) }
}

test("the game opens on the title screen and the player does not move", () => {
  const { player, round } = play([], [{ frame: 0, sticks: { move: { x: 1, y: 0 } } }], 30)
  expect(round.flow._tag).toBe("Title")
  expect(player).toEqual(LAYOUT.start)
})

test("a tap on confirm starts the round", () => {
  const { round } = play([], [{ frame: 0, press: ["confirm"] }], 5)
  expect(round.flow._tag).toBe("Playing")
})

test("once playing, the move stick walks the player", () => {
  const { player } = play(
    [],
    [{ frame: 0, press: ["confirm"] }, { frame: 5, sticks: { move: { x: 1, y: 0 } } }],
    35
  )
  expect(player.x).toBeGreaterThan(LAYOUT.start.x)
})

/** Steers straight toward a point, frame by frame, well past the frames needed to reach it at `PLAYER.speed`. */
const walkTo = (from: { readonly x: number; readonly y: number }, to: { readonly x: number; readonly y: number }) => {
  const dx = to.x - from.x
  const dy = to.y - from.y
  const length = Ops.hypot(dx, dy) || 1
  return { sticks: { move: { x: dx / length, y: dy / length } } }
}

test("walking onto every gem while dodging lava wins the round", () => {
  const [gemA, gemB, gemC] = LAYOUT.tiles.filter((tile) => tile.kind === "gem")
  if (!gemA || !gemB || !gemC) throw new Error("expected three gems in the layout")
  const { round } = play(
    [],
    [
      { frame: 0, press: ["confirm"] },
      { frame: 1, ...walkTo(LAYOUT.start, gemA) },
      { frame: 150, ...walkTo(gemA, gemB) },
      { frame: 300, ...walkTo(gemB, gemC) }
    ],
    500
  )
  expect(round.flow._tag).toBe("Won")
})

test("walking onto lava loses the round and says why", () => {
  const lava = LAYOUT.tiles.find((tile) => tile.kind === "lava")
  if (!lava) throw new Error("expected lava in the layout")
  const { round } = play([], [{ frame: 0, press: ["confirm"] }, { frame: 1, ...walkTo(LAYOUT.start, lava) }], 200)
  expect(round.flow._tag).toBe("Lost")
  expect(round.flow._tag === "Lost" && round.flow.reason).toBe("lava")
})

test("a tap on the lost screen restarts the round at the start position with no gems missing", () => {
  const lava = LAYOUT.tiles.find((tile) => tile.kind === "lava")
  if (!lava) throw new Error("expected lava in the layout")
  const { player, round } = play(
    [],
    [
      { frame: 0, press: ["confirm"] },
      { frame: 1, ...walkTo(LAYOUT.start, lava) },
      { frame: 200, sticks: { move: null } },
      { frame: 201, press: ["confirm"] }
    ],
    210
  )
  expect(round.flow._tag).toBe("Playing")
  expect(player).toEqual(LAYOUT.start)
  expect(round.score).toBe(0)
})
