import { Event, Loc, Type } from 'main.core';
import { BIcon } from 'ui.icon-set.api.vue';
import 'ui.icon-set.outline';

import './start-block.css';

const FOLLOW_LIMIT_MS = 1000;

export type StartAction = {
	id: string,
	icon: string,
	title: string,
	run: () => void,
	disabled?: boolean,
};

/**
 * "Where to start" under the empty text of an article. It has no heading of its own: the hint of the
 * empty text above names it while it is on offer. The rows are whatever actions the page hands
 * over: only the ones the user may take, in the order given.
 */
export const StartBlockComponent = {
	name: 'NoteEditorStartBlock',
	components: {
		BIcon,
	},
	props: {
		actions: {
			type: Array,
			default: () => [],
		},
	},
	data(): Object
	{
		return {
			place: null,
		};
	},
	computed: {
		label(): string
		{
			return Loc.getMessage('NOTE_EDITOR_START_TITLE_ARIA') || '';
		},
		placeStyle(): Object
		{
			if (!this.place)
			{
				return { visibility: 'hidden' };
			}

			return {
				top: `${this.place.top}px`,
				left: `${this.place.left}px`,
				width: `${this.place.width}px`,
			};
		},
	},
	mounted(): void
	{
		// The block lies over the empty field of the text instead of taking its own room: the text keeps
		// the height it has with words in it, so nothing below moves when the first letter comes or goes.
		const host = this.$el.parentElement?.querySelector('.note-editor-document-host');
		if (!host || !Type.isFunction(window.ResizeObserver))
		{
			return;
		}
		this.host = host;
		this.frame = this.$el.parentElement;
		this.measure = this.measure.bind(this);
		this.resizeObserver = new ResizeObserver(this.measure);
		this.resizeObserver.observe(host);
		this.resizeObserver.observe(this.frame);
		// Entering edit mode opens the toolbar above the text: the text slides down while no size under
		// observation changes, so the block follows it frame by frame until the transitions settle.
		this.runningTransitions = 0;
		this.onTransitionRun = this.onTransitionRun.bind(this);
		this.onTransitionDone = this.onTransitionDone.bind(this);
		Event.bind(this.frame, 'transitionrun', this.onTransitionRun);
		Event.bind(this.frame, 'transitionend', this.onTransitionDone);
		Event.bind(this.frame, 'transitioncancel', this.onTransitionDone);
		this.measure();
	},
	beforeUnmount(): void
	{
		this.resizeObserver?.disconnect();
		if (this.frame)
		{
			Event.unbind(this.frame, 'transitionrun', this.onTransitionRun);
			Event.unbind(this.frame, 'transitionend', this.onTransitionDone);
			Event.unbind(this.frame, 'transitioncancel', this.onTransitionDone);
		}
		cancelAnimationFrame(this.followFrame);
	},
	methods: {
		onTransitionRun(event: TransitionEvent): void
		{
			if (this.$el.contains(event.target))
			{
				return;
			}
			this.runningTransitions++;
			this.follow();
		},
		onTransitionDone(event: TransitionEvent): void
		{
			if (this.$el.contains(event.target))
			{
				return;
			}
			this.runningTransitions = Math.max(0, this.runningTransitions - 1);
			this.measure();
		},
		follow(): void
		{
			if (this.followFrame)
			{
				return;
			}
			// A transition whose end never comes must not keep the loop running for the life of the block.
			const until = performance.now() + FOLLOW_LIMIT_MS;
			const step = () => {
				this.measure();
				if (performance.now() > until)
				{
					this.runningTransitions = 0;
				}
				this.followFrame = this.runningTransitions > 0 ? requestAnimationFrame(step) : 0;
			};

			this.followFrame = requestAnimationFrame(step);
		},
		measure(): void
		{
			const line = this.host?.querySelector('.ProseMirror > :first-child');
			const frame = this.$el.parentElement;
			if (!line || !frame || this.$el.nodeType !== Node.ELEMENT_NODE)
			{
				return;
			}
			// The column changes its width with the format of the page while the frame and the host keep theirs.
			if (line !== this.observedLine)
			{
				if (this.observedLine)
				{
					this.resizeObserver?.unobserve(this.observedLine);
				}
				this.observedLine = line;
				this.resizeObserver?.observe(line);
			}
			const lineBox = line.getBoundingClientRect();
			const frameBox = frame.getBoundingClientRect();
			const place = {
				top: Math.round(lineBox.bottom - frameBox.top),
				left: Math.round(lineBox.left - frameBox.left),
				width: Math.round(lineBox.width),
			};
			if (place.top !== this.place?.top || place.left !== this.place?.left || place.width !== this.place?.width)
			{
				this.place = place;
			}
		},
	},
	// language=Vue
	template: `
		<section
			v-if="actions.length > 0"
			class="note-editor-start"
			:style="placeStyle"
			:aria-label="label"
			data-testid="note-start-block"
		>
			<div class="note-editor-start__rows">
				<button
					v-for="action in actions"
					:key="action.id"
					type="button"
					class="note-editor-start__row"
					:data-testid="'note-start-' + action.id"
					:aria-disabled="action.disabled ? 'true' : null"
					@click="action.disabled || action.run()"
				>
					<BIcon class="note-editor-start__icon" :name="action.icon" :size="22" aria-hidden="true" />
					<span class="note-editor-start__row-text">{{ action.title }}</span>
				</button>
			</div>
		</section>
	`,
};
