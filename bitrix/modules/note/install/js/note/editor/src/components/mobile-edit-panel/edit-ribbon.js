import { Loc, Type } from 'main.core';
import { BIcon } from 'ui.icon-set.api.vue';
import 'ui.icon-set.editor';
import 'ui.icon-set.outline';

import { getEditHistory } from '../../services/edit-history';
import {
	RibbonChevronIcon,
	SELECTION_ITEMS,
	resolveRibbonItems,
	type RibbonItem,
} from './ribbon-items';
import { showSelectHintOnce } from './select-hint';
import { takeFirstTime } from './shown-once';
import './edit-ribbon.css';

// The nudge of the first ribbon: by a button, there and back.
const NUDGE_STORAGE_KEY = 'note-editor-mobile-ribbon-nudge';
const NUDGE_DISTANCE = 44;
const NUDGE_DURATION = 900;
const NUDGE_DELAY = 400;

type RibbonButton = {
	item: RibbonItem,
	label: string,
	active: boolean,
	enabled: boolean,
};

/**
 * The formatting ribbon of the edit panel of the phone. The state of the buttons follows the caret
 * through `editorTick`; a press never takes the focus from the text, so the keyboard stays.
 * On a selection the ribbon holds only what formats the selected text, all of it in sight.
 */
export const EditRibbon = {
	name: 'NoteMobileEditRibbon',
	components: { BIcon, RibbonChevronIcon },
	props: {
		editor: {
			type: Object,
			default: null,
		},
		editorTick: {
			type: Number,
			default: 0,
		},
		selecting: {
			type: Boolean,
			default: false,
		},
		// The group whose menu is on screen: its button is lit while the menu stays.
		openGroup: {
			type: String,
			default: '',
		},
		// The link card is on screen: the button of the link opened it.
		linkOpen: {
			type: Boolean,
			default: false,
		},
		// The caret is in the title of the article, a plain field as on the web: nothing formats it.
		inTitle: {
			type: Boolean,
			default: false,
		},
	},
	emits: ['link', 'group', 'file'],
	computed: {
		buttons(): Array<RibbonButton>
		{
			const editorTick = this.editorTick;
			void editorTick;
			const editor = this.editor;

			const items = this.selecting ? SELECTION_ITEMS : resolveRibbonItems(editor);
			const usable = Boolean(editor) && !this.inTitle;

			return items.map((item: RibbonItem): RibbonButton => ({
				item,
				label: Loc.getMessage(item.labelKey) ?? '',
				active: usable ? item.isActive(editor) === true : false,
				enabled: usable ? item.isEnabled(editor) === true : false,
			}));
		},
		ribbonLabel(): string
		{
			return Loc.getMessage('NOTE_EDITOR_MOBILE_RIBBON_ARIA') ?? '';
		},
	},
	mounted(): void
	{
		this.nudge = null;
		this.nudgeTimer = setTimeout(() => this.nudgeOnce(), NUDGE_DELAY);
	},
	beforeUnmount(): void
	{
		clearTimeout(this.nudgeTimer);
		this.stopNudge();
	},
	methods: {
		// The first ribbon of the browser goes aside by a button and back: it shows that it scrolls. A ribbon
		// that has nothing past its edge, a selection and a reduced motion have none, and a touch stops it.
		nudgeOnce(): void
		{
			const scroller = this.$el.parentElement;
			const reducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches === true;
			if (
				!(scroller instanceof HTMLElement)
				|| this.selecting
				|| reducedMotion
				|| scroller.scrollWidth <= scroller.clientWidth + 1
				|| !Type.isFunction(this.$el.animate)
				|| !takeFirstTime(NUDGE_STORAGE_KEY)
			)
			{
				return;
			}

			this.nudge = this.$el.animate(
				[
					{ transform: 'translateX(0px)' },
					{ transform: `translateX(-${NUDGE_DISTANCE}px)`, offset: 0.5 },
					{ transform: 'translateX(0px)' },
				],
				{ duration: NUDGE_DURATION, easing: 'ease-in-out' },
			);
			this.nudge.onfinish = () => this.stopNudge();
			scroller.addEventListener('pointerdown', this.stopNudge, { capture: true, once: true });
		},
		stopNudge(): void
		{
			this.$el.parentElement?.removeEventListener('pointerdown', this.stopNudge, { capture: true });
			this.nudge?.cancel();
			this.nudge = null;
		},
		isIconName(value: Object | string): boolean
		{
			return Type.isString(value);
		},
		// "Цвет" opens a panel in place of the keyboard, not a menu: it only tells that the panel is open.
		popupKind(item: RibbonItem): ?string
		{
			return item.event === 'group' && item.id !== 'color' ? 'menu' : null;
		},
		expandedState(item: RibbonItem): ?string
		{
			if (item.event === 'group')
			{
				return String(this.openGroup === item.id);
			}

			return item.event === 'link' ? String(this.linkOpen) : null;
		},
		press(button: RibbonButton): void
		{
			const { item } = button;
			if (!this.editor || !button.enabled || this.inTitle)
			{
				return;
			}

			const storedMark = item.storedMark === true && this.editor.state?.selection.empty === true;
			if (item.event)
			{
				this.emitItemEvent(item);
			}
			else
			{
				item.run?.(this.editor, getEditHistory(this.editor));
			}

			if (storedMark)
			{
				showSelectHintOnce();
			}
		},
		emitItemEvent(item: RibbonItem): void
		{
			if (item.event === 'group')
			{
				this.$emit('group', item.id);

				return;
			}

			this.$emit(item.event);
		},
	},
	// language=Vue
	template: `
		<div
			class="note-mobile-edit-ribbon"
			:class="{ '--selection': selecting }"
			role="toolbar"
			:aria-label="ribbonLabel"
		>
			<template v-for="button in buttons" :key="button.item.id">
				<button
					type="button"
					class="note-mobile-edit-ribbon__button"
					:class="{
						'--group': button.item.kind === 'group',
						'--active': button.active || openGroup === button.item.id,
					}"
					:data-testid="'note-mobile-edit-ribbon-' + button.item.id"
					:data-ribbon-item="button.item.id"
					:aria-label="button.label"
					:aria-pressed="button.item.toggle ? String(button.active) : null"
					:aria-haspopup="popupKind(button.item)"
					:aria-expanded="expandedState(button.item)"
					:disabled="!button.enabled"
					@pointerdown.prevent
					@click="press(button)"
				>
					<span
						class="note-editor-toolbar-button"
						:data-note-editor-active="String(button.active || openGroup === button.item.id)"
					>
						<BIcon v-if="isIconName(button.item.icon)" :name="button.item.icon" :size="20" />
						<component v-else :is="button.item.icon" />
						<RibbonChevronIcon v-if="button.item.chevron" />
					</span>
				</button>
			</template>
		</div>
	`,
};
