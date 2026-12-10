/* eslint-disable */
this.BX = this.BX || {};
this.BX.Tasks = this.BX.Tasks || {};
this.BX.Tasks.V2 = this.BX.Tasks.V2 || {};
this.BX.Tasks.V2.Component = this.BX.Tasks.V2.Component || {};
(function (exports, main_core) {
	'use strict';

	const toPx = (value, fallback) => {
		const parsed = Number.parseFloat(value);
		return Number.isFinite(parsed) ? parsed : fallback;
	};

	// @vue/component
	const ContentResizer = {
		name: 'ContentResizer',
		props: {
			testId: {
				type: String,
				default: ''
			}
		},
		emits: ['endResize'],
		data() {
			return {
				startMouseX: 0,
				startWidth: 0
			};
		},
		methods: {
			startResize(event) {
				main_core.Event.bind(window, 'pointermove', this.resize);
				main_core.Event.bind(window, 'mouseup', this.endResize);
				main_core.Dom.style(document.body, 'userSelect', 'none');
				const parent = this.$el.parentElement;
				const style = getComputedStyle(parent);
				this.minWidth = toPx(style.minWidth, 0);
				this.maxWidth = toPx(style.maxWidth, Infinity);
				this.startMouseX = event.clientX;
				this.startWidth = parent.offsetWidth;
			},
			resize(event) {
				event.preventDefault();
				const width = this.startWidth + event.clientX - this.startMouseX;

				// past a limit the gesture origin moves onto it, so the column follows the pointer back at once
				if (width > this.maxWidth) {
					this.startWidth = this.maxWidth;
					this.startMouseX = event.clientX;
				} else if (width < this.minWidth) {
					this.startWidth = this.minWidth;
					this.startMouseX = event.clientX;
				}
				const clamped = Math.min(Math.max(width, this.minWidth), this.maxWidth);
				main_core.Dom.style(this.$el.parentElement, 'width', `${clamped}px`);
			},
			endResize() {
				main_core.Event.unbind(window, 'pointermove', this.resize);
				main_core.Event.unbind(window, 'mouseup', this.endResize);
				main_core.Dom.style(document.body, 'userSelect', null);
				this.$emit('endResize', this.$el.parentElement.offsetWidth);
			}
		},
		template: `
		<div
			class="b24-content-resizer"
			:data-testid="testId || null"
			aria-hidden="true"
			@mousedown.left="startResize"
		/>
	`
	};

	exports.ContentResizer = ContentResizer;

})(this.BX.Tasks.V2.Component.Elements = this.BX.Tasks.V2.Component.Elements || {}, BX);
//# sourceMappingURL=content-resizer.bundle.js.map
