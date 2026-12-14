// One table for every kind in the world: what a Build Helper edits to change
// what touching something does. Adding a kind to `Kind` without an entry
// here fails to compile (`satisfies Record<Kind, ...>`).

/** The kinds a tile entity (not the player) can be. */
export type Kind = "gem" | "lava"

/** What touching a kind does, read by `Touch` (see `src/sim/systems.ts`). */
export interface KindEffect {
  /** `"collect"` scores a point and removes the entity; `"harm"` ends the round as lost. */
  readonly onTouch: "collect" | "harm"
}

export const KINDS = {
  gem: { onTouch: "collect" },
  lava: { onTouch: "harm" }
} satisfies Record<Kind, KindEffect>
