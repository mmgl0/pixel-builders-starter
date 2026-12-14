import { Clock, Descriptor, Schema, Snapshot } from "@typeonce/ritmo"
import type { InputCapture } from "@typeonce/ritmo-browser"
import { z } from "zod"
import { ControlsInput } from "../controls.ts"

/** World units are pixels of the art grid: the world is `WORLD.width` by `WORLD.height`. */
export const WORLD = { width: 320, height: 180 } as const
export const PLAYER = { size: 12, speed: 90 } as const

export const step = Clock.hz(60)
export const Time = Clock.resource("Game/Time", step)

/** Where the player stands, the center of the square. Saved with the world. */
export const Position = Descriptor.ConstructedComponent(z.object({ x: z.number(), y: z.number() }))("Game/Position")

/** This run's input, copied in by `InputCapture`. Rebuilt every run, never saved. */
export const Input = Descriptor.TransientResource<InputCapture.SnapshotOf<typeof ControlsInput>>()("Game/Input")

export const Game = Schema.bind(
  Schema.fragment({ components: { Position }, resources: { Time, Input } }),
  Schema.defineRoot("Game")
)

/**
 * Pins the saved shape: a change to `Position` fails `ritmo-devtools lint` until a migration is added
 * and the new fingerprint is pasted here.
 */
export const saves = Snapshot.migrations("59994bdefa536a9b")
