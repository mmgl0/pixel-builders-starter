// The entry for `ritmo-devtools lint`: a headless debug runtime of the game with scripted devices.
import { Clock } from "@typeonce/ritmo"
import * as HostClock from "@typeonce/ritmo/HostClock"
import { Keyboard, Touch } from "@typeonce/ritmo-browser"
import { Actions, ControlsInput, idleDevices, keys, makeControls } from "./controls.ts"
import { Game, GameFlow, saves, step } from "./sim/schema.ts"
import { setup, update } from "./sim/systems.ts"

export const lintTarget = () => {
  const controls = makeControls({
    keyboard: Keyboard.scripted(keys, []),
    touch: Touch.scripted({ buttons: ["home", "confirm"], sticks: ["move"] }, [])
  } as never)
  const made = Game.Runtime.make({
    saves,
    services: Game.Runtime.services(Game.Runtime.service(ControlsInput, controls)),
    resources: { Time: Clock.start(step), Input: Actions.idle(idleDevices), Score: { count: 0 } },
    machines: Game.Runtime.machines(Game.Runtime.machine(GameFlow, { _tag: "Title" })),
    debug: { hostClock: HostClock.test() }
  })
  if (!made.ok) throw new Error("The lint runtime could not start")
  return { runtime: made.value, schedules: { setup, update } }
}
