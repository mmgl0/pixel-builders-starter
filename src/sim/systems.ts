import { Clock } from "@typeonce/ritmo"
import { InputCapture } from "@typeonce/ritmo-browser"
import { ControlsInput } from "../controls.ts"
import { Game, Input, PLAYER, Position, Time, WORLD } from "./schema.ts"

const player = Game.Query({ selection: { position: Game.Query.write(Position) } })

export const SpawnPlayer = Game.System(
  "Game/SpawnPlayer",
  { commands: Game.System.commands(Game.System.spawns(Position)) },
  ({ commands }) => {
    commands.spawn(Game.Command.spawn([Position, { x: WORLD.width / 2, y: WORLD.height / 2 }]))
  }
)

/** The move vector (length at most 1, from keys or the touch stick) walks the player, kept inside the world; `home` returns to the middle. */
export const MovePlayer = Game.System(
  "Game/MovePlayer",
  {
    queries: { player },
    resources: { time: Game.System.readResource(Time), input: Game.System.readResource(Input) }
  },
  ({ queries, resources }) => {
    const { dt } = resources.time.get()
    const input = resources.input.get()
    const move = input.vectors.move
    const home = input.actions.home.pressed
    const half = PLAYER.size / 2
    const { data } = queries.player
    for (const entity of queries.player.each()) {
      const { x, y } = data.position.get(entity)
      if (home) {
        data.position.set(entity, { x: WORLD.width / 2, y: WORLD.height / 2 })
        continue
      }
      data.position.set(entity, {
        x: Math.min(WORLD.width - half, Math.max(half, x + move.x * PLAYER.speed * dt)),
        y: Math.min(WORLD.height - half, Math.max(half, y + move.y * PLAYER.speed * dt))
      })
    }
  }
)

export const setup = Game.Schedule(SpawnPlayer, Game.Schedule.applyDeferred())

export const update = Game.Schedule(
  Clock.system(Game, { name: "Game/AdvanceTime", resource: Time }),
  InputCapture.system(Game, { name: "Game/CaptureInput", source: ControlsInput, resource: Input }),
  MovePlayer
)

/** What the page draws: plain data, read once per frame. */
export const ReadPlayers = Game.Inspector(
  "Game/ReadPlayers",
  { queries: { players: Game.Query({ selection: { position: Game.Query.read(Position) } }) } },
  ({ queries }) => queries.players.each().map((entity) => queries.players.data.position.get(entity))
)
