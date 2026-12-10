/**
 * Service zones of a pool: the strip above the lanes and the strip below them, in model pixels.
 * The model carries no lane geometry at all, so both are stated here and repeat the layout of the
 * body (block-pool.css). The title and the buttons of a pool stand above the block, as those of a
 * backdrop do, so nothing but the border and the padding lies over the first lane.
 */

// container border 1 + body padding 6 (block-pool.css)
export const CHROME_TOP = 7;

// body padding 6 + container border 1
export const CHROME_BOTTOM = 7;

/** The floor of one lane: under it the caption and the actions inside stop being readable. */
export const LANE_MIN = 124;

/**
 * The floor of the resize for a pool with one lane and nothing below it. Follows the lane floor: the
 * height of a pool is the sum of the heights of its lanes and its service zones, so a floor of its
 * own would either contradict the lane one or never be reached. Stays under the 288 a new pool is
 * born with (`NodeSettings` of the poolnode description), so an oversized one can be squeezed back.
 */
export const POOL_MIN_HEIGHT = CHROME_TOP + CHROME_BOTTOM + LANE_MIN;

/**
 * The top row of a lane: the caption with its pencil on the left, the plus and the cross on the right,
 * and nothing in between. Its lower edge from the top of the lane: the card inset 3 (half of
 * --ui-space-stack-2xs2) + 4 (--ui-space-inset-2xs) to the row, and the row itself 20 (--ui-size-lg) -
 * pool-lane.css. An activity whose card reaches above that edge over the caption or the buttons is
 * let down to it; the menu strip over the card takes no pointer while it is hidden (block-layout.css).
 */
export const LANE_CAPTION_BOTTOM = 27;

// Across the pool the lanes start at its border 1 and the padding 6 of its body (block-pool.css).
export const LANE_INSET_X = 7;

// The caption and the buttons keep --ui-space-inline-xs 8 from the sides of the lane (pool-lane.css).
export const LANE_ROW_INSET_X = 8;

// The pencil after the caption: the gap --ui-space-inline-2xs 4 and the button 20 (pool-lane.js).
export const LANE_CAPTION_PENCIL_WIDTH = 24;

// The plus and the cross: two buttons of 20 and the gap --ui-space-inline-sm 12 between them.
export const LANE_ACTIONS_WIDTH = 52;

/**
 * The model does not know how wide the caption is drawn, so its text is counted: a character of
 * --ui-font-size-md 14 in the medium weight is taken at 9, a little above the average glyph, so a
 * caption is rather over- than underestimated. The caption never grows past its max-width in
 * pool-lane.css: the lane less three insets and the buttons.
 */
export const LANE_CAPTION_GLYPH_WIDTH = 9;

/**
 * How far the pointer travels from a press on the caption of a lane, in screen pixels, before the press
 * becomes a drag of the lane: under it the press stays a click, a double click or the start of a rename.
 * The same distance tells a click from a drag of a block (`DRAG_THRESHOLD` of the block mediator).
 */
export const LANE_REORDER_THRESHOLD = 5;

/** The ceiling of the lanes: at it the menu items that add one are not offered at all. */
export const MAX_POOL_LANES = 5;

/**
 * How long the lane an insert added stays marked, in milliseconds. The timer that drops the mark and
 * the animation that shows it are the same number: the component writes it into a custom property.
 */
export const LANE_HIGHLIGHT_DURATION = 1200;
