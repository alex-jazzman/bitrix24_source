import { Type } from 'main.core';
import { defineComponent } from 'ui.vue3';

import { vOverflowHint } from '../../../lib/overflow-hint/overflow-hint';
import { type PercentValue, type ProgressStyle } from '../../../model/grid/types';
import { cellProps } from '../cell-props';

import './percent-ring-cell.css';

/**
 * The geometry of the ring in a box of 30: a stroke along the middle circle between the radii 13 and
 * 6.63. The gaps at the ends of the arc are 2 wide; along the circle they are measured in the units
 * of pathLength, 100.
 */
const RING_RADIUS = (13 + 6.63) / 2;
const RING_WIDTH = 13 - 6.63;
const GAP_WIDTH = 2;
const RING = Object.freeze({
	radius: RING_RADIUS,
	width: RING_WIDTH,
	gapWidth: RING_WIDTH + 2 * GAP_WIDTH,
	gap: (GAP_WIDTH / (2 * Math.PI * RING_RADIUS)) * 100,
});

const TONES: Set<string> = new Set(['default', 'success', 'warning', 'alert']);

/** What the cell shows: the share and the tone of its arc. */
export type PercentRingLook = {
	percent: number,
	tone: ProgressStyle,
};

/**
 * The share of a value and its tone: the source decides what share is good and says so by the
 * style; a plain number, or a style the ring does not know, takes the default tone.
 */
export function getPercentRingLook(value: PercentValue | number | null): PercentRingLook | null
{
	if (Type.isNumber(value))
	{
		return Number.isFinite(value) ? { percent: value, tone: 'default' } : null;
	}

	if (!Type.isPlainObject(value) || !Type.isNumber(value.value) || !Number.isFinite(value.value))
	{
		return null;
	}

	return { percent: value.value, tone: TONES.has(value.style ?? '') ? value.style as ProgressStyle : 'default' };
}

/** The length of the arc out of 100: a share beyond the ends of the scale fills the ring or leaves it empty. */
export function getRingArc(percent: number): number
{
	return Math.min(100, Math.max(0, percent));
}

/**
 * A percent as a ring of the share before the number. The design system has no flat ring: its round
 * progress is a diagram with a gradient, a shadow and an animation, made anew for every cell.
 */
export const PercentRingCell = defineComponent({
	name: 'UiDataGridPercentRingCell',
	directives: {
		'overflow-hint': vOverflowHint,
	},
	props: cellProps,
	setup()
	{
		return {
			RING,
		};
	},
	computed: {
		look(): PercentRingLook | null
		{
			const value = this.value;
			const isPercent = Type.isNumber(value) || Type.isPlainObject(value);

			return getPercentRingLook(isPercent ? value as PercentValue | number : null);
		},
		arc(): number
		{
			return getRingArc(this.look?.percent ?? 0);
		},
	},
	// The gaps lie under the arc in the colour of the row, so a hovered or selected row shows through
	// them. Turned back a quarter, the arc starts at twelve and goes clockwise; the end of a dash cannot
	// go past twelve, so the gap before the start of the arc is a dash of its own at the end of the circle.
	template: `
		<div
			v-if="look"
			class="ui-data-grid-percent-ring-cell"
			:class="'--' + look.tone"
			:data-testid="'ui-data-grid-percent-ring-' + rowId + '-' + column.id"
		>
			<svg class="ui-data-grid-percent-ring-cell__ring" viewBox="0 0 30 30" aria-hidden="true" focusable="false">
				<circle
					class="ui-data-grid-percent-ring-cell__track"
					cx="15"
					cy="15"
					:r="RING.radius"
					:stroke-width="RING.width"
					fill="none"
				/>
				<g v-if="arc > 0" transform="rotate(-90 15 15)">
					<circle
						class="ui-data-grid-percent-ring-cell__gap"
						cx="15"
						cy="15"
						:r="RING.radius"
						:stroke-width="RING.gapWidth"
						:stroke-dasharray="(arc + RING.gap) + ' 100'"
						pathLength="100"
						fill="none"
					/>
					<circle
						class="ui-data-grid-percent-ring-cell__gap"
						cx="15"
						cy="15"
						:r="RING.radius"
						:stroke-width="RING.gapWidth"
						:stroke-dasharray="'0 ' + (100 - RING.gap) + ' ' + RING.gap + ' 0'"
						pathLength="100"
						fill="none"
					/>
					<circle
						class="ui-data-grid-percent-ring-cell__arc"
						cx="15"
						cy="15"
						:r="RING.radius"
						:stroke-width="RING.width"
						:stroke-dasharray="arc + ' 100'"
						pathLength="100"
						fill="none"
					/>
				</g>
			</svg>
			<span
				v-overflow-hint
				class="ui-text --sm --truncate ui-data-grid-percent-ring-cell__text"
			>{{ look.percent }}<span class="ui-data-grid-percent-ring-cell__sign">%</span></span>
		</div>
	`,
});
