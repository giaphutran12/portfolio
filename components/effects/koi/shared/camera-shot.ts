/** What the eye sees: the middle of the picture, and how close it is. */
export interface Shot {
  x: number
  y: number
  /** Screen pixels for one pixel of the drawing. */
  zoom: number
}
