import { expect, test } from "bun:test"
import { squaresOverlap } from "./overlap.ts"

test("squares centered on the same point overlap", () => {
  expect(squaresOverlap(0, 0, 10, 0, 0, 10)).toBe(true)
})

test("squares far apart do not overlap", () => {
  expect(squaresOverlap(0, 0, 10, 100, 100, 10)).toBe(false)
})

test("squares whose edges exactly touch count as overlapping", () => {
  // Centers 10 apart, each side 10: edges meet exactly (5 + 5 = 10).
  expect(squaresOverlap(0, 0, 10, 10, 0, 10)).toBe(true)
})

test("squares just past touching do not overlap", () => {
  expect(squaresOverlap(0, 0, 10, 10.01, 0, 10)).toBe(false)
})

test("different sizes overlap by their combined half-widths", () => {
  // Half sizes 6 and 2 = reach 8; centers 7.9 apart overlaps, 8.1 apart does not.
  expect(squaresOverlap(0, 0, 12, 7.9, 0, 4)).toBe(true)
  expect(squaresOverlap(0, 0, 12, 8.1, 0, 4)).toBe(false)
})
