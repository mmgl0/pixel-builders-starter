import { Clock, Descriptor, Schema, Snapshot } from "@typeonce/ritmo"
import type { InputCapture } from "@typeonce/ritmo-browser"
import { z } from "zod"
import { ControlsInput } from "../controls.ts"
import type { Kind } from "./kinds.ts"

/** World units are pixels of the art grid: the world is `WORLD.width` by `WORLD.height`. */
export const WORLD = { width: 320, height: 180 } as const
export const PLAYER = { size: 12, speed: 90 } as const
export const TILE = { size: 14 } as const

/**
 * The round's fixed layout: where the player starts, and every gem and
 * lava tile. A literal, not random, so every round is identical
 * (`game-rules`: "A round starts the same way every time").
 */
export const LAYOUT = {
  start: { x: 40, y: WORLD.height / 2 },
  tiles: [
    { kind: "gem", x: 160, y: 40 },
    { kind: "gem", x: 280, y: 90 },
    { kind: "gem", x: 160, y: 140 },
    { kind: "lava", x: 220, y: 90 }
  ]
} satisfies { readonly start: { readonly x: number; readonly y: number }; readonly tiles: ReadonlyArray<{ readonly kind: Kind; readonly x: number; readonly y: number }> }

export const step = Clock.hz(60)
export const Time = Clock.resource("Game/Time", step)

/** Where an entity stands, the center of its square. Saved with the world. */
export const Position = Descriptor.ConstructedComponent(z.object({ x: z.number(), y: z.number() }))("Game/Position")

/** Marks the player entity (there is exactly one). Never saved as data beyond its presence. */
export const Player = Descriptor.ConstructedComponent(z.object({}))("Game/Player")

/** Which kind a tile entity is (`src/sim/kinds.ts`); the player has none. */
export const TileKind = Descriptor.ConstructedComponent(z.object({ kind: z.enum(["gem", "lava"]) }))("Game/TileKind")

/** The player's score this round. Saved with the world. */
export const Score = Descriptor.ConstructedResource(z.object({ count: z.int() }))("Game/Score")

/** This run's input, copied in by `InputCapture`. Rebuilt every run, never saved. */
export const Input = Descriptor.TransientResource<InputCapture.SnapshotOf<typeof ControlsInput>>()("Game/Input")

export const Game = Schema.bind(
  Schema.fragment({
    components: { Position, Player, TileKind },
    resources: { Time, Input, Score }
  }),
  Schema.defineRoot("Game")
)

/**
 * The round's flow. `Lost`/`Won` carry the reason in their own fields
 * (`game-flow`: "The end of a round says why"), so it cannot go stale next
 * to a mode flag. Declaring `transitions` makes a move outside this graph
 * fail to compile.
 */
export const GameFlow = Game.StateMachine(
  "Game/GameFlow",
  {
    Title: {},
    Playing: {},
    Won: z.object({ score: z.int() }),
    Lost: z.object({ reason: z.enum(["lava"]) })
  },
  {
    transitions: {
      Title: ["Playing"],
      Playing: ["Won", "Lost"],
      Won: ["Playing"],
      Lost: ["Playing"]
    }
  }
)

/**
 * Every gem and lava tile belongs here, so entering `Playing` clears the
 * old round's tiles (win, loss, or restart from the title) before
 * `SpawnRound` lays out the new ones.
 */
export const TileScope = Game.EntityScope("Game/Tiles", { despawnOnEnter: [GameFlow, "Playing"] })

/**
 * Pins the saved shape: a change to a saved component or resource fails `ritmo-devtools lint`
 * until a migration is added and the new fingerprint is pasted here. Nothing has shipped yet,
 * so there are no migration steps before this version (design.md Decision 9).
 */
export const saves = Snapshot.migrations("e246a40a4255bff7")
