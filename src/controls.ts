// The game's input, declared once: actions, never keys. Keyboard for desktop
// development, a floating touch stick for the iPad. Declarations only; the
// page builds the devices in `src/main.ts`.
import { Controls, Keyboard, Touch, type InputCapture } from "@typeonce/ritmo-browser"
import { Descriptor } from "@typeonce/ritmo"

export const Actions = Controls.actions({ buttons: ["home", "confirm"], vectors: ["move"] })

export const keys = {
  home: [" "],
  confirm: ["Enter", " "],
  move: Keyboard.vector({
    up: ["ArrowUp", "w"],
    down: ["ArrowDown", "s"],
    left: ["ArrowLeft", "a"],
    right: ["ArrowRight", "d"]
  })
} as const

/**
 * The whole screen is the stick's region. `confirm` is a fixed, clearly
 * sized button (bottom center) that starts or restarts the round on the
 * title and end screens (`game-flow`: "A tap plays again"). A button
 * always takes a finger before a stick underneath it, so `confirm` stays
 * small: a full-screen button would make `move` unusable while playing.
 * Tapping it during `Playing` queues a `confirm` that the flow ignores
 * outside `Title`/`Won`/`Lost`.
 */
export const touchLayout = ({ width, height }: Touch.Size) => ({
  sticks: { move: { region: { left: 0, top: 0, width, height }, radius: 70 } },
  buttons: {
    // Sends the player back to the middle; thumb-reachable, bottom right.
    home: { center: { x: width - 56, y: height - 56 }, radius: 36 },
    confirm: { center: { x: width / 2, y: height - 56 }, radius: 48 }
  }
})

export const makeTouch = (target: Touch.TouchTarget, host: Touch.BlurHost) => Touch.actions(target, host, touchLayout)

export const makeControls = (devices: {
  readonly keyboard: Keyboard.Actions<typeof keys>
  readonly touch: ReturnType<typeof makeTouch>
}) => Actions.merge(devices)

export const ControlsInput = Descriptor.Service<InputCapture.SourceOf<ReturnType<typeof makeControls>>>()("Game/Controls")

export const idleDevices = {
  keyboard: Keyboard.idle(keys),
  touch: Touch.idle({ buttons: ["home", "confirm"], sticks: ["move"] })
}
