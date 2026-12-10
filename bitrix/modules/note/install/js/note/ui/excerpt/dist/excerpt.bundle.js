/* eslint-disable */
this.BX = this.BX || {};
this.BX.Note = this.BX.Note || {};
(function (exports, main_core, ui_vue3) {
	'use strict';

	const EXCERPT_KINDS = Object.freeze(['h1', 'h2', 'h3', 'p', 'li', 'ol', 'todo', 'done', 'quote', 'callout', 'code', 'table', 'image', 'diagram', 'hr']);
	const KINDS = new Set(EXCERPT_KINDS);
	const BARE_KINDS = new Set(['image', 'diagram', 'hr']);

	/**
	 * The opening blocks of a text as the server sends them for a small page of it: a line per block, its
	 * kind, a space and its text (for a picture, the id of its file). A line of an unknown kind is read as a
	 * paragraph whole.
	 *
	 * @param {string} excerpt
	 * @returns {Array<{kind: string, text: string, cells: string[]}>}
	 */
	function parseExcerpt(excerpt) {
		return String(excerpt ?? '').split('\n').map(line => readLine(line)).filter(Boolean);
	}
	function readLine(line) {
		const space = line.indexOf(' ');
		const head = space === -1 ? line : line.slice(0, space);
		if (!KINDS.has(head)) {
			const text = line.trim();
			return text === '' ? null : {
				kind: 'p',
				text,
				cells: []
			};
		}
		const text = space === -1 ? '' : line.slice(space + 1).trim();
		if (text === '' && !BARE_KINDS.has(head)) {
			return null;
		}
		return head === 'table' ? {
			kind: head,
			text: '',
			cells: text.split('\t')
		} : {
			kind: head,
			text,
			cells: []
		};
	}

	const SIZES = new Set(['card', 'preview']);
	const WHOLE_BLOCKS = '.--image, .--diagram, .--table, .--hr, .--code';

	// Whole lines of a block above the edge; a picture, a row of a table or a rule is whole or absent.
	function linesAbove(block, bottom) {
		if (block.matches(WHOLE_BLOCKS)) {
			return 0;
		}
		const style = getComputedStyle(block);
		const lineHeight = parseFloat(style.lineHeight);
		if (!Number.isFinite(lineHeight) || lineHeight <= 0) {
			return 0;
		}
		const textTop = block.getBoundingClientRect().top + (parseFloat(style.paddingTop) || 0) + (parseFloat(style.borderTopWidth) || 0);
		return Math.floor((bottom - textTop) / lineHeight);
	}

	/**
	 * A small page of the opening blocks of a text: the thumbnail of a template card or the column of the
	 * search preview. With `fit` the page fills the height it is given and ends at the last whole line that
	 * fits: a block below the edge is hidden, a block cut by the edge keeps the lines above it. Nothing scrolls.
	 */
	const NoteExcerptPage = ui_vue3.defineComponent({
		name: 'NoteExcerptPage',
		props: {
			excerpt: {
				type: String,
				default: ''
			},
			// File id => address of a picture; a picture without one stays a plate.
			pictures: {
				type: [Object, Array],
				default: () => ({})
			},
			size: {
				type: String,
				default: 'card'
			},
			fit: {
				type: Boolean,
				default: false
			}
		},
		computed: {
			blocks() {
				return parseExcerpt(this.excerpt);
			},
			diagramLabel() {
				return main_core.Loc.getMessage('NOTE_UI_EXCERPT_DIAGRAM');
			},
			sizeClass() {
				return `--${SIZES.has(this.size) ? this.size : 'card'}`;
			}
		},
		watch: {
			excerpt() {
				this.refit();
			},
			pictures() {
				this.refit();
			}
		},
		mounted() {
			if (!this.fit) {
				return;
			}
			this.fitLines();
			if (typeof ResizeObserver !== 'undefined') {
				this.resizeObserver = new ResizeObserver(() => this.scheduleFit());
				this.resizeObserver.observe(this.$el);
			}
		},
		beforeUnmount() {
			this.resizeObserver?.disconnect();
			this.resizeObserver = null;
			if (this.fitFrame) {
				cancelAnimationFrame(this.fitFrame);
				this.fitFrame = 0;
			}
		},
		methods: {
			pictureOf(block) {
				return block.kind === 'image' ? this.pictures?.[block.text] ?? '' : '';
			},
			isTask(block) {
				return block.kind === 'todo' || block.kind === 'done';
			},
			blockClass(block) {
				return this.pictureOf(block) === '' ? [`--${block.kind}`] : [`--${block.kind}`, '--picture'];
			},
			// A picture that does not load leaves the plate under it, as one the page has no address for.
			dropPicture(event) {
				const picture = event.target;
				picture.hidden = true;
				this.refit();
			},
			// The content changed: the next pass is due even at the same size.
			refit() {
				this.fitSignature = '';
				this.$nextTick(this.scheduleFit);
			},
			// One pass a frame, however many triggers came in it.
			scheduleFit() {
				if (!this.fit || this.fitFrame) {
					return;
				}
				this.fitFrame = requestAnimationFrame(() => {
					this.fitFrame = 0;
					this.fitLines();
				});
			},
			fitLines() {
				if (!this.fit || !this.$el?.isConnected) {
					return;
				}
				const rect = this.$el.getBoundingClientRect();
				const signature = `${rect.width}x${rect.height}`;
				if (signature === this.fitSignature) {
					return;
				}
				this.fitSignature = signature;
				const blocks = [...this.$el.querySelectorAll(':scope > .note-excerpt__block')];
				for (const block of blocks) {
					block.hidden = false;
					main_core.Dom.style(block, '-webkit-line-clamp', null);
				}

				// All the geometry is read before the first block is hidden: one layout for the whole pass.
				const bottom = this.$el.getBoundingClientRect().bottom;
				const cutIndex = blocks.findIndex(block => block.getBoundingClientRect().bottom > bottom);
				if (cutIndex === -1) {
					return;
				}
				const lines = linesAbove(blocks[cutIndex], bottom);
				for (const block of blocks.slice(cutIndex + 1)) {
					block.hidden = true;
				}
				if (lines < 1) {
					blocks[cutIndex].hidden = true;
				} else {
					main_core.Dom.style(blocks[cutIndex], '-webkit-line-clamp', String(lines));
				}
			}
		},
		// language=Vue
		template: `
		<span class="note-excerpt" :class="sizeClass" data-testid="note-excerpt">
			<span
				v-for="(block, index) in blocks"
				:key="index"
				class="note-excerpt__block"
				:class="blockClass(block)"
				:role="isTask(block) ? 'checkbox' : null"
				:aria-checked="isTask(block) ? String(block.kind === 'done') : null"
				:aria-readonly="isTask(block) ? 'true' : null"
			>
				<img
					v-if="pictureOf(block) !== ''"
					class="note-excerpt__picture"
					:src="pictureOf(block)"
					alt=""
					loading="lazy"
					decoding="async"
					data-testid="note-excerpt-picture"
					@error="dropPicture"
				>
				<template v-else-if="block.kind === 'table'">
					<span
						v-for="(cell, cellIndex) in block.cells"
						:key="cellIndex"
						class="note-excerpt__cell"
					>{{ cell }}</span>
				</template>
				<template v-else-if="block.kind === 'diagram'">{{ diagramLabel }}</template>
				<template v-else-if="block.kind !== 'image'">{{ block.text }}</template>
			</span>
		</span>
	`
	});

	exports.EXCERPT_KINDS = EXCERPT_KINDS;
	exports.NoteExcerptPage = NoteExcerptPage;
	exports.parseExcerpt = parseExcerpt;

})(this.BX.Note.Ui = this.BX.Note.Ui || {}, BX, BX.Vue3);
//# sourceMappingURL=excerpt.bundle.js.map
