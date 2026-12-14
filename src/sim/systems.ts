import { Clock } from "@typeonce/ritmo"
import { InputCapture } from "@typeonce/ritmo-browser"
import { ControlsInput } from "../controls.ts"
import { KINDS } from "./kinds.ts"
import { squaresOverlap } from "./overlap.ts"
import { GameFlow, Input, LAYOUT, PLAYER, Player, Position, Score, TILE, Game, TileKind, TileScope, Time, WORLD } from "./schema.ts"

const player = Game.Query({ selection: { position: Game.Query.write(Position) }, with: [Player] })
const tiles = Game.Query({ selection: { position: Game.Query.read(Position), kind: Game.Query.read(TileKind) } })

const isPlaying = Game.Condition.inState(GameFlow, "Playing")

export const SpawnPlayer = Game.System(
  "Game/SpawnPlayer",
  { commands: Game.System.commands(Game.System.spawns(Position, Player)) },
  ({ commands }) => {
    commands.spawn(Game.Command.spawn([Position, LAYOUT.start], [Player, {}]))
  }
)

/**
 * Lays out this round's gems and lava from `LAYOUT.tiles` and resets the
 * score and the player's position. Runs on every entry into `Playing`;
 * `TileScope`'s `despawnOnEnter` clears the previous round's tiles first,
 * so a restart is identical to a fresh round (`game-rules`: "A round
 * starts the same way every time").
 */
export const SpawnRound = Game.System(
  "Game/SpawnRound",
  {
    queries: { player },
    resources: { score: Game.System.writeResource(Score) },
    commands: Game.System.commands(Game.System.spawns(Position, TileKind))
  },
  ({ queries, resources, commands }) => {
    resources.score.set({ count: 0 })
    const { data } = queries.player
    for (const entity of queries.player.each()) {
      data.position.set(entity, { x: LAYOUT.start.x, y: LAYOUT.start.y })
    }
    for (const tile of LAYOUT.tiles) {
      commands.spawnIn(TileScope, Game.Command.spawn([Position, { x: tile.x, y: tile.y }], [TileKind, { kind: tile.kind }]))
    }
  }
)

/** The move vector (length at most 1, from keys or the touch stick) walks the player, kept inside the world. */
export const MovePlayer = Game.System(
  "Game/MovePlayer",
  {
    queries: { player },
    resources: { time: Game.System.readResource(Time), input: Game.System.readResource(Input) },
    when: [isPlaying]
  },
  ({ queries, resources }) => {
    const { dt } = resources.time.get()
    const move = resources.input.get().vectors.move
    const half = PLAYER.size / 2
    const { data } = queries.player
    for (const entity of queries.player.each()) {
      const { x, y } = data.position.get(entity)
      data.position.set(entity, {
        x: Math.min(WORLD.width - half, Math.max(half, x + move.x * PLAYER.speed * dt)),
        y: Math.min(WORLD.height - half, Math.max(half, y + move.y * PLAYER.speed * dt))
      })
    }
  }
)

/**
 * Checks the player against every tile: a gem scores and despawns, lava
 * queues a loss. Lava wins a same-step tie with the last gem
 * (`game-rules`: "Lava and the last gem in the same step"), checked after
 * every gem this step is already despawned, so a win is only queued when
 * no lava was touched.
 */
export const Touch = Game.System(
  "Game/Touch",
  {
    queries: { player, tiles },
    resources: { score: Game.System.writeResource(Score) },
    nextMachines: { flow: Game.System.nextState(GameFlow) },
    commands: Game.System.commands(Game.System.despawns(TileKind)),
    when: [isPlaying]
  },
  ({ queries, resources, commands, nextMachines }) => {
    const { data: playerData } = queries.player
    const { data: tileData } = queries.tiles
    let touchedLava = false
    let remainingGems = 0
    let ranPlayer = false
    for (const playerEntity of queries.player.each()) {
      ranPlayer = true
      const player = playerData.position.get(playerEntity)
      for (const tile of queries.tiles.each()) {
        const position = tileData.position.get(tile)
        const { kind } = tileData.kind.get(tile)
        const overlaps = squaresOverlap(player.x, player.y, PLAYER.size, position.x, position.y, TILE.size)
        if (kind === "gem") {
          if (overlaps) {
            commands.despawn(tile)
            resources.score.update(({ count }) => ({ count: count + 1 }))
          } else {
            remainingGems++
          }
        } else if (KINDS[kind].onTouch === "harm" && overlaps) {
          touchedLava = true
        }
      }
    }
    if (touchedLava) {
      nextMachines.flow.transition({ from: "Playing", to: "Lost", data: { reason: "lava" } })
    } else if (ranPlayer && remainingGems === 0) {
      nextMachines.flow.transition({ from: "Playing", to: "Won", data: { score: resources.score.get().count } })
    }
  }
)

/**
 * `confirm` starts the round from `Title`, and restarts it from `Won` /
 * `Lost`, but only once the move stick has been released since the round
 * ended: a thumb still down from moving must not restart it
 * (`game-flow`: "Thumb still down at the moment of losing"). `everAtRest`
 * is `local`, so it does not need saving and resets with every run.
 */
export const Confirm = Game.System(
  "Game/Confirm",
  {
    local: () => ({ everAtRest: true }),
    resources: { input: Game.System.readResource(Input) },
    nextMachines: { flow: Game.System.nextState(GameFlow) },
    machines: { flow: Game.System.machine(GameFlow) }
  },
  ({ resources, local, machines, nextMachines }) => {
    const input = resources.input.get()
    const atRest = input.vectors.move.x === 0 && input.vectors.move.y === 0
    if (machines.flow.get()._tag === "Playing") {
      local.everAtRest = atRest
      return
    }
    if (!local.everAtRest) {
      if (atRest) local.everAtRest = true
      return
    }
    if (!input.actions.confirm.pressed) return
    if (machines.flow.get()._tag === "Title") {
      nextMachines.flow.transition({ from: "Title", to: "Playing" })
    } else if (machines.flow.get()._tag === "Won") {
      nextMachines.flow.transition({ from: "Won", to: "Playing" })
    } else if (machines.flow.get()._tag === "Lost") {
      nextMachines.flow.transition({ from: "Lost", to: "Playing" })
    }
  }
)

export const setup = Game.Schedule(SpawnPlayer, Game.Schedule.applyDeferred())

export const update = Game.Schedule(
  Clock.system(Game, { name: "Game/AdvanceTime", resource: Time }),
  InputCapture.system(Game, { name: "Game/CaptureInput", source: ControlsInput, resource: Input }),
  MovePlayer,
  Touch,
  Confirm,
  Game.Schedule.applyStateTransitions(
    Game.Schedule.transitions(Game.Schedule.onEnter(GameFlow, "Playing", [SpawnRound, Game.Schedule.applyDeferred()]))
  )
)

/** What the page draws: plain data, read once per frame. */
export const ReadPlayers = Game.Inspector(
  "Game/ReadPlayers",
  { queries: { players: Game.Query({ selection: { position: Game.Query.read(Position) }, with: [Player] }) } },
  ({ queries }) => queries.players.each().map((entity) => queries.players.data.position.get(entity))
)

/** What the page draws: every tile's position and kind. */
export const ReadTiles = Game.Inspector(
  "Game/ReadTiles",
  { queries: { tiles: Game.Query({ selection: { position: Game.Query.read(Position), kind: Game.Query.read(TileKind) } }) } },
  ({ queries }) =>
    queries.tiles.each().map((entity) => ({ ...queries.tiles.data.position.get(entity), kind: queries.tiles.data.kind.get(entity).kind }))
)

/** The round's flow and score, for the title, HUD, and end screens. */
export const ReadRound = Game.Inspector(
  "Game/ReadRound",
  { machines: { flow: Game.System.machine(GameFlow) }, resources: { score: Game.System.readResource(Score) } },
  ({ machines, resources }) => ({ flow: machines.flow.get(), score: resources.score.get().count })
)
