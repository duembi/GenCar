/**
 * SI unit type aliases (AGENTS.md §4).
 * All physics and simulation values use strict SI units.
 */

export type Meters = number;
export type Seconds = number;
export type Kilograms = number;
export type Radians = number;
export type Joules = number;
export type Newtons = number;
export type MetersPerSecond = number;
export type MetersPerSecondSq = number;
export type RadiansPerSecond = number;

export interface Vec2 {
  readonly x: number;
  readonly y: number;
}
