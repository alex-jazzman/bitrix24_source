import './css/position-stripe.css';

const WINDOW_SIZE = 4;
const STRIPE_HEIGHT = 30;
const SEGMENT_GAP = 2;
const FADE_SIZE = 5;
// One segment is drawn on either side of the window: the tape slides a step at a time, and both
// neighbours of the window show through while it moves.
const WINDOW_MARGIN = 1;

// @vue/component
export const PositionStripe = {
	name: 'PositionStripe',
	props:
	{
		total: {
			type: Number,
			required: true,
		},
		// Zero-based position of the pin the bar is showing.
		index: {
			type: Number,
			required: true,
		},
	},
	computed:
	{
		visibleCount(): number
		{
			return Math.max(1, Math.min(this.total, WINDOW_SIZE));
		},
		// Up to the window size the segments fill the height; past it the stripe becomes a scrolling tape.
		segmentHeight(): number
		{
			return (STRIPE_HEIGHT - (this.visibleCount - 1) * SEGMENT_GAP) / this.visibleCount;
		},
		step(): number
		{
			return this.segmentHeight + SEGMENT_GAP;
		},
		// The active segment is held second from the top, clamped at both ends of the tape.
		windowStart(): number
		{
			if (this.total <= this.visibleCount)
			{
				return 0;
			}

			return Math.min(Math.max(this.index - 1, 0), this.total - this.visibleCount);
		},
		// Only the window and its two neighbours are drawn: the tape is as long as the set of the chat,
		// and a segment outside that slice never comes into view.
		renderCount(): number
		{
			return Math.min(this.total, this.visibleCount + (WINDOW_MARGIN * 2));
		},
		renderStart(): number
		{
			return Math.min(Math.max(this.windowStart - WINDOW_MARGIN, 0), this.total - this.renderCount);
		},
		renderedIndexes(): number[]
		{
			return Array.from({ length: this.renderCount }, (unused, offset: number) => this.renderStart + offset);
		},
		hasSegmentsAbove(): boolean
		{
			return this.windowStart > 0;
		},
		hasSegmentsBelow(): boolean
		{
			return this.windowStart + this.visibleCount < this.total;
		},
		// The fade is only on the side where the pins go on.
		maskImage(): string
		{
			const top = this.hasSegmentsAbove ? `transparent 0, #000 ${FADE_SIZE}px` : '#000 0';
			const bottom = this.hasSegmentsBelow ? `#000 calc(100% - ${FADE_SIZE}px), transparent 100%` : '#000 100%';

			return `linear-gradient(to bottom, ${top}, ${bottom})`;
		},
		containerStyle(): Object
		{
			return { maskImage: this.maskImage, WebkitMaskImage: this.maskImage };
		},
		// The drawn slice is held down at the place it takes on the whole tape, so the shift of the tape
		// stays the one it would be with every segment of the chat in the DOM.
		trackStyle(): Object
		{
			return {
				paddingTop: `${this.renderStart * this.step}px`,
				transform: `translateY(-${this.windowStart * this.step}px)`,
			};
		},
		segmentStyle(): Object
		{
			return { height: `${this.segmentHeight}px` };
		},
	},
	created()
	{
		// the window the tape was last drawn at is kept out of the reactive state: it decides nothing
		// that is drawn, it only tells a step of the tape from a jump across it
		this.renderedWindowStart = this.windowStart;
	},
	updated()
	{
		this.renderedWindowStart = this.windowStart;
	},
	methods:
	{
		// The tape carries the window and its two neighbours alone, so a jump further than that has
		// nothing left to slide through: the drawn slice is outside the window for almost the whole
		// shift, and the window stands empty until the very end of it. Such a jump is put in place at
		// once - the segments it would have slid through are not in the DOM to be seen anyway.
		hasWindowJumped(): boolean
		{
			return Math.abs(this.windowStart - this.renderedWindowStart) > WINDOW_MARGIN;
		},
	},
	template: `
		<span
			class="bx-im-dialog-chat__pin-stripe"
			:style="containerStyle"
			aria-hidden="true"
			data-testid="im-pinned-position-stripe"
		>
			<span
				class="bx-im-dialog-chat__pin-stripe_track"
				:class="{ '--snap': hasWindowJumped() }"
				:style="trackStyle"
			>
				<span
					v-for="pinIndex in renderedIndexes"
					:key="pinIndex"
					class="bx-im-dialog-chat__pin-stripe_segment"
					:class="{ '--active': pinIndex === index }"
					:style="segmentStyle"
				></span>
			</span>
		</span>
	`,
};
