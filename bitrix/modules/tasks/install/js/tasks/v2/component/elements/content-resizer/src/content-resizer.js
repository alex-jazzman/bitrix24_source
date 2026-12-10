import { Dom, Event } from 'main.core';

import './content-resizer.css';

const toPx = (value: string, fallback: number): number => {
	const parsed = Number.parseFloat(value);

	return Number.isFinite(parsed) ? parsed : fallback;
};

// @vue/component
export const ContentResizer = {
	name: 'ContentResizer',
	props: {
		testId: {
			type: String,
			default: '',
		},
	},
	emits: ['endResize'],
	data(): Object
	{
		return {
			startMouseX: 0,
			startWidth: 0,
		};
	},
	methods: {
		startResize(event: MouseEvent): void
		{
			Event.bind(window, 'pointermove', this.resize);
			Event.bind(window, 'mouseup', this.endResize);
			Dom.style(document.body, 'userSelect', 'none');

			const parent = this.$el.parentElement;
			const style = getComputedStyle(parent);

			this.minWidth = toPx(style.minWidth, 0);
			this.maxWidth = toPx(style.maxWidth, Infinity);
			this.startMouseX = event.clientX;
			this.startWidth = parent.offsetWidth;
		},
		resize(event: PointerEvent): void
		{
			event.preventDefault();

			const width = this.startWidth + event.clientX - this.startMouseX;

			// past a limit the gesture origin moves onto it, so the column follows the pointer back at once
			if (width > this.maxWidth)
			{
				this.startWidth = this.maxWidth;
				this.startMouseX = event.clientX;
			}
			else if (width < this.minWidth)
			{
				this.startWidth = this.minWidth;
				this.startMouseX = event.clientX;
			}

			const clamped = Math.min(Math.max(width, this.minWidth), this.maxWidth);

			Dom.style(this.$el.parentElement, 'width', `${clamped}px`);
		},
		endResize(): void
		{
			Event.unbind(window, 'pointermove', this.resize);
			Event.unbind(window, 'mouseup', this.endResize);
			Dom.style(document.body, 'userSelect', null);

			this.$emit('endResize', this.$el.parentElement.offsetWidth);
		},
	},
	template: `
		<div
			class="b24-content-resizer"
			:data-testid="testId || null"
			aria-hidden="true"
			@mousedown.left="startResize"
		/>
	`,
};
