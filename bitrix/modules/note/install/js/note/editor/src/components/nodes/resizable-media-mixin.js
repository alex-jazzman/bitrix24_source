import { Dom, Loc, Type } from 'main.core';

// Width is stored as a percentage of the container. Resize is dragged in px (natural for the mouse)
// then converted to %. Float media cap at 70% so wrapped text keeps a column; others fill to 100%.
export const MIN_PCT = 10;
export const FLOAT_MAX_PCT = 70;
export const MAX_PCT = 100;
export const KEYBOARD_RESIZE_STEP_PCT = 5;
// Height is stored in px and only for blocks resized on both axes (an HTML frame): a page has no
// proportions of its own to derive it from.
export const HEIGHT_MIN_PX = 160;
export const HEIGHT_MAX_PX = 2000;
export const HEIGHT_DEFAULT_PX = 480;

export function clampMediaHeight(value: mixed): number
{
	const height = Number(value);
	if (!Number.isFinite(height) || height <= 0)
	{
		return HEIGHT_DEFAULT_PX;
	}

	return limitMediaHeight(height);
}

// A dragged height keeps to the bounds whatever the pointer did, past the top of the block included.
function limitMediaHeight(px: number): number
{
	return Math.round(Math.min(Math.max(px, HEIGHT_MIN_PX), HEIGHT_MAX_PX));
}

// Shared resize / align / overlay-pill logic. Host component must provide a `hasMedia` computed.
// A host resized on both axes overrides `resizeAxes` with 'both' and `sizeEl()` with the element that
// carries the height; the height then travels as the second argument of `onResize`. Its handles split the
// axes: a side changes the width, the bottom the height, a bottom corner both.
export const ResizableMediaMixin = {
	data(): Object
	{
		return {
			dragging: false,
			draftWidth: null,
			startX: 0,
			startWidth: 0,
			side: 'right',
			pendingClientX: 0,
			rafId: null,
			pointerId: null,
			captureEl: null,
			// Extra translateX applied to the overlay pill so it stays within .note-editor-content.
			overlayTranslateX: 0,
			clampRafId: null,
			measuredWidth: null,
			startY: 0,
			startHeight: 0,
			startContainerWidth: 0,
			pendingClientY: 0,
			draftHeight: null,
		};
	},
	computed: {
		resizeAxes(): string
		{
			return 'width';
		},
		resizesHeight(): boolean
		{
			return this.resizeAxes === 'both';
		},
		resizeHeightValue(): number
		{
			return clampMediaHeight(this.attrs?.height);
		},
		isFloat(): boolean
		{
			return this.align === 'left' || this.align === 'right';
		},
		showHandles(): boolean
		{
			return this.editable
				&& this.selected
				&& this.hasMedia
				&& !this.isResolving
				&& !this.isUnavailable;
		},
		// Align pill — shown only while the media node is selected.
		showOverlay(): boolean
		{
			return this.editable
				&& this.selected
				&& this.hasMedia
				&& !this.isResolving
				&& !this.isUnavailable;
		},
		alignTitles(): Object
		{
			return {
				left: Loc.getMessage('NOTE_EDITOR_TOOLBAR_ALIGN_LEFT'),
				center: Loc.getMessage('NOTE_EDITOR_TOOLBAR_ALIGN_CENTER'),
				right: Loc.getMessage('NOTE_EDITOR_TOOLBAR_ALIGN_RIGHT'),
			};
		},
		resizeTitles(): Object
		{
			return {
				left: Loc.getMessage('NOTE_EDITOR_MEDIA_RESIZE_LEFT'),
				right: Loc.getMessage('NOTE_EDITOR_MEDIA_RESIZE_RIGHT'),
			};
		},
		resizeMin(): number
		{
			return MIN_PCT;
		},
		resizeMax(): number
		{
			return this.isFloat ? FLOAT_MAX_PCT : MAX_PCT;
		},
		resizeStep(): number
		{
			return KEYBOARD_RESIZE_STEP_PCT;
		},
		resizeValue(): number
		{
			const storedWidth = Number(this.width);
			const currentWidth = Number.isFinite(storedWidth) && storedWidth > 0
				? storedWidth
				: this.measuredWidth
			;
			const width = Number.isFinite(currentWidth) && currentWidth > 0
				? currentWidth
				: this.resizeMax
			;

			return Math.round(Math.min(Math.max(width, this.resizeMin), this.resizeMax) * 100) / 100;
		},
		overlayStyle(): Object
		{
			const shift = this.overlayTranslateX;
			return { transform: `translateX(calc(-50% + ${shift}px))` };
		},
	},
	watch: {
		showOverlay(visible)
		{
			if (visible)
			{
				// Wait for DOM to render the pill before measuring.
				this.$nextTick(() => {
					// The block may be gone by now - a file switched to a plaque redraws as another node view.
					if (!this.showOverlay || this.$.isUnmounted)
					{
						return;
					}

					this.scheduleClamp();
					this.attachClampListeners();
				});
			}
			else
			{
				this.detachClampListeners();
				this.overlayTranslateX = 0;
			}
		},
		// Re-clamp whenever width or alignment changes while the pill is visible.
		width()
		{
			if (this.showOverlay)
			{
				this.scheduleClamp();
			}
		},
		align()
		{
			if (this.showOverlay)
			{
				this.scheduleClamp();
			}
		},
	},
	beforeUnmount(): void
	{
		this.detachDragListeners();
		this.detachClampListeners();
		if (this.rafId !== null)
		{
			cancelAnimationFrame(this.rafId);
			this.rafId = null;
		}
		if (this.clampRafId !== null)
		{
			cancelAnimationFrame(this.clampRafId);
			this.clampRafId = null;
		}
	},
	methods: {
		// Pill clamp: keep .note-editor-media-overlay within .note-editor-content bounds.
		clampOverlay(): void
		{
			this.syncResizeValue();

			const overlay = this.$el?.querySelector('.note-editor-media-overlay');
			const content = this.$el?.closest?.('.note-editor-content');
			if (!overlay || !content)
			{
				this.overlayTranslateX = 0;
				return;
			}

			const MARGIN = 4;
			const oRect = overlay.getBoundingClientRect();
			const cRect = content.getBoundingClientRect();

			// The pill is currently shifted by overlayTranslateX; derive its base (untransformed)
			// edges by subtracting the applied shift, so the result is absolute from the center.
			const baseLeft = oRect.left - this.overlayTranslateX;
			const baseRight = oRect.right - this.overlayTranslateX;

			const overLeft = cRect.left + MARGIN - baseLeft;
			const overRight = baseRight - (cRect.right - MARGIN);

			let shift = 0;
			if (overLeft > 0)
			{
				shift = overLeft;
			}
			else if (overRight > 0)
			{
				shift = -overRight;
			}

			this.overlayTranslateX = shift;
		},
		scheduleClamp(): void
		{
			if (this.clampRafId !== null)
			{
				return;
			}
			this.clampRafId = requestAnimationFrame(() => {
				this.clampRafId = null;
				this.clampOverlay();
			});
		},
		attachClampListeners(): void
		{
			window.addEventListener('resize', this.scheduleClamp, { passive: true });
			// Scroll on the main content scroller (document capture, as per project convention).
			document.addEventListener('scroll', this.scheduleClamp, { passive: true, capture: true });
		},
		detachClampListeners(): void
		{
			window.removeEventListener('resize', this.scheduleClamp);
			document.removeEventListener('scroll', this.scheduleClamp, { capture: true });
		},
		// The block element (this.dom in the NodeView) carries the width; media fills it 100%.
		// Resolved via data-type attribute so this mixin is node-agnostic.
		blockEl(): HTMLElement | null
		{
			return this.$el?.closest?.('[data-type]') || null;
		},
		containerWidth(): number
		{
			const parent = this.blockEl()?.parentElement;
			if (!parent)
			{
				return 0;
			}

			// Use the content-box width (the reference a `%` width resolves against), not clientWidth:
			// the prose container has horizontal padding (heading-anchor gutter), so clientWidth is
			// wider than the % base. Computing the committed % off clientWidth made every drop ~11%
			// too small, so the media always snapped narrower on release.
			const cs = getComputedStyle(parent);

			return parent.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
		},
		syncResizeValue(): void
		{
			const block = this.blockEl();
			const containerWidth = this.containerWidth();
			if (!block || containerWidth <= 0 || block.offsetWidth <= 0)
			{
				return;
			}

			const width = (block.offsetWidth / containerWidth) * 100;
			this.measuredWidth = Math.round(Math.min(Math.max(width, this.resizeMin), this.resizeMax) * 100) / 100;
		},
		resizeWithKeyboard(width: number, height?: number): void
		{
			this.measuredWidth = width;
			if (!Type.isFunction(this.onResize))
			{
				return;
			}

			if (this.resizesHeight)
			{
				this.onResize(width, clampMediaHeight(height ?? this.resizeHeightValue));

				return;
			}

			this.onResize(width);
		},
		// The element whose height a both-axes drag changes; the block itself by default.
		sizeEl(): HTMLElement | null
		{
			return this.blockEl();
		},
		startResize(side: string, event: PointerEvent): void
		{
			event.preventDefault();
			event.stopPropagation();

			const block = this.blockEl();
			this.side = side;
			this.startX = event.clientX;
			this.startWidth = block ? block.offsetWidth : 0;
			this.draftWidth = this.startWidth;
			this.dragging = true;
			if (this.resizesHeight)
			{
				// Everything the drag frames need is read here, once: a frame then only writes styles.
				this.startY = event.clientY;
				this.pendingClientX = event.clientX;
				this.pendingClientY = event.clientY;
				this.startHeight = this.resizeHeightValue;
				this.draftHeight = this.startHeight;
				this.startContainerWidth = this.containerWidth();
			}

			// Pointer Events cover mouse + touch with one path; capture keeps the drag glued to the
			// handle even when the finger/cursor leaves it (touch on mobile would otherwise lose it).
			this.pointerId = event.pointerId;
			this.captureEl = event.currentTarget instanceof HTMLElement ? event.currentTarget : null;
			if (this.captureEl && this.pointerId != null)
			{
				try { this.captureEl.setPointerCapture(this.pointerId); }
				catch { /* capture is best-effort */ }
			}

			// Tell the NodeView to suspend responsive recompute — it would fight the live drag width.
			if (Type.isFunction(this.onResizeActive))
			{
				this.onResizeActive(true);
			}

			document.addEventListener('pointermove', this.onDrag);
			document.addEventListener('pointerup', this.stopResize);
			document.addEventListener('pointercancel', this.stopResize);
		},
		onDrag(event: PointerEvent): void
		{
			this.pendingClientX = event.clientX;
			this.pendingClientY = event.clientY;
			if (this.rafId !== null)
			{
				return;
			}

			if (this.resizesHeight)
			{
				this.rafId = requestAnimationFrame(() => this.applyDragFrame());

				return;
			}

			this.rafId = requestAnimationFrame(() => {
				this.rafId = null;
				const containerW = this.containerWidth();
				if (containerW <= 0)
				{
					return;
				}

				const cap = this.isFloat ? FLOAT_MAX_PCT : MAX_PCT;
				const minPx = (containerW * MIN_PCT) / 100;
				const maxPx = (containerW * cap) / 100;
				const delta = this.pendingClientX - this.startX;
				const raw = this.side === 'left' ? this.startWidth - delta : this.startWidth + delta;
				const px = Math.round(Math.min(Math.max(raw, minPx), maxPx));
				this.draftWidth = px;

				// Live preview straight on the block (px); the commit below converts to %.
				const block = this.blockEl();
				if (block)
				{
					block.style.width = `${px}px`;
				}

				// Let the NodeView recompute stacking against the live width every frame.
				if (Type.isFunction(this.onResizeProgress))
				{
					this.onResizeProgress();
				}
			});
		},
		// One frame of a both-axes drag: width and height from the pointer, written to the styles, with no
		// layout read - the sizes it needs were taken when the drag started.
		applyDragFrame(): void
		{
			this.rafId = null;
			this.takeDragPosition();
			const block = this.blockEl();
			if (block && this.startContainerWidth > 0 && this.dragChangesWidth())
			{
				Dom.style(block, 'width', `${this.draftWidth}px`);
			}

			const sizeEl = this.sizeEl();
			if (sizeEl && this.dragChangesHeight())
			{
				Dom.style(sizeEl, 'height', `${this.draftHeight}px`);
			}
		},
		dragChangesWidth(): boolean
		{
			return this.side !== 'bottom';
		},
		dragChangesHeight(): boolean
		{
			return this.side === 'bottom' || this.side === 'corner-left' || this.side === 'corner-right';
		},
		// The size of a both-axes drag at the last known position of the pointer.
		takeDragPosition(): void
		{
			const containerW = this.startContainerWidth;
			if (containerW > 0 && this.dragChangesWidth())
			{
				// A block in the middle of the column grows to both sides: the edge under the pointer keeps up
				// with it only if the width changes twice as much. A float grows away from its side alone.
				const delta = (this.pendingClientX - this.startX) * (this.isFloat ? 1 : 2);
				const fromLeft = this.side === 'left' || this.side === 'corner-left';
				const raw = fromLeft ? this.startWidth - delta : this.startWidth + delta;
				const minPx = (containerW * MIN_PCT) / 100;
				const maxPx = (containerW * (this.isFloat ? FLOAT_MAX_PCT : MAX_PCT)) / 100;
				this.draftWidth = Math.round(Math.min(Math.max(raw, minPx), maxPx));
			}

			this.draftHeight = this.dragChangesHeight()
				? limitMediaHeight(this.startHeight + this.pendingClientY - this.startY)
				: this.startHeight
			;
		},
		stopResize(event?: PointerEvent): void
		{
			this.detachDragListeners();
			if (this.rafId !== null)
			{
				cancelAnimationFrame(this.rafId);
				this.rafId = null;
			}

			// The release counts where it happened, and so does a move whose frame has not run yet.
			if (this.resizesHeight && this.dragging)
			{
				if (event?.type === 'pointerup' && Number.isFinite(event.clientX) && Number.isFinite(event.clientY))
				{
					this.pendingClientX = event.clientX;
					this.pendingClientY = event.clientY;
				}
				this.takeDragPosition();
			}

			const containerW = this.resizesHeight ? this.startContainerWidth : this.containerWidth();
			const finalPx = this.draftWidth;
			const finalHeight = this.draftHeight;
			this.dragging = false;
			this.draftWidth = null;
			this.draftHeight = null;

			// Resume responsive recompute before committing, so the post-commit layout re-applies
			// the final width (and re-evaluates stacking) instead of leaving the raw drag px.
			if (Type.isFunction(this.onResizeActive))
			{
				this.onResizeActive(false);
			}

			if (!Type.isFunction(this.onResize) || !Number.isInteger(finalPx) || finalPx <= 0 || containerW <= 0)
			{
				return;
			}

			const cap = this.isFloat ? FLOAT_MAX_PCT : MAX_PCT;
			// Keep two decimals (0.01% steps) so the committed width doesn't snap to a visible %-grid.
			const rawPct = (finalPx / containerW) * 100;
			const pct = Math.round(Math.min(Math.max(rawPct, MIN_PCT), cap) * 100) / 100;
			if (this.resizesHeight)
			{
				// The bottom keeps the width the block has, not one measured back from pixels.
				if (this.side === 'bottom')
				{
					this.onResize(this.resizeValue, clampMediaHeight(finalHeight));

					return;
				}

				this.onResize(pct, clampMediaHeight(finalHeight));

				return;
			}

			this.onResize(pct);
		},
		detachDragListeners(): void
		{
			document.removeEventListener('pointermove', this.onDrag);
			document.removeEventListener('pointerup', this.stopResize);
			document.removeEventListener('pointercancel', this.stopResize);

			if (this.captureEl && this.pointerId != null)
			{
				try { this.captureEl.releasePointerCapture(this.pointerId); }
				catch { /* already released */ }
			}
			this.captureEl = null;
			this.pointerId = null;
		},
		setAlign(value: string): void
		{
			if (Type.isFunction(this.onAlign))
			{
				this.onAlign(value);
			}
		},
	},
};
