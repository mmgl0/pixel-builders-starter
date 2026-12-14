// Axis-aligned square overlap. `@typeonce/ritmo-math`'s `Box2` has no
// box-box test (only `overlapsCircle`), so this is a small pure function
// instead, per design.md Decision 5.

/** Whether two squares, given by their centers and full side length, touch or overlap (edges count as touching). */
export const squaresOverlap = (
  ax: number,
  ay: number,
  aSize: number,
  bx: number,
  by: number,
  bSize: number
): boolean => {
  const reach = (aSize + bSize) / 2
  return Math.abs(ax - bx) <= reach && Math.abs(ay - by) <= reach
}
