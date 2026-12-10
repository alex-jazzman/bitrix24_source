import { Event, Loc } from 'main.core';
import { BIcon, Outline } from 'ui.icon-set.api.vue';

import { getEditHistory } from '../../services/edit-history';
import { GROUP_VARIANTS, chooseVariant, type GroupVariant } from './group-variants';
import './group-menu.css';

const GROUP_TITLES = Object.freeze({
	heading: 'NOTE_EDITOR_TOOLBAR_HEADINGS',
	list: 'NOTE_EDITOR_TOOLBAR_LISTS',
	align: 'NOTE_EDITOR_MOBILE_RIBBON_ALIGN',
	script: 'NOTE_EDITOR_MOBILE_RIBBON_SCRIPT',
});

// A list of a group: 208 wide, kept 8 off the edges of the screen.
const LIST_WIDTH = 208;
const EDGE = 8;

// Where the header of the page ends: the headers themselves where they are on screen (fixed like the panel, so in the
// same coordinates of Safari over the keyboard; a hidden one ends at 0), else the height of a header from the top.
const HEADERS = '.note-shell-header-row-wrap, .note-page-header';

function headerBottom(): number
{
	const headers = [...document.querySelectorAll(HEADERS)];
	if (headers.length > 0)
	{
		return Math.max(0, ...headers.map((header) => header.getBoundingClientRect().bottom));
	}

	return Number.parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--note-mobile-header-h')) || 0;
}

type MenuItem = {
	variant: GroupVariant,
	label: string,
	active: boolean,
	enabled: boolean,
};

/**
 * The menu of a group "▾" of the ribbon: a list right over its button that neither covers the ribbon nor leaves
 * the screen, and on a low screen scrolls instead of going under the header. The focus stays in the text, so the
 * keyboard stays up; a choice runs the command and closes the menu.
 */
export const GroupMenu = {
	name: 'NoteMobileGroupMenu',
	components: { BIcon },
	props: {
		editor: {
			type: Object,
			default: null,
		},
		editorTick: {
			type: Number,
			default: 0,
		},
		group: {
			type: String,
			required: true,
		},
	},
	emits: ['close'],
	data(): Object
	{
		return {
			placement: null,
		};
	},
	computed: {
		placementStyle(): ?Object
		{
			if (!this.placement)
			{
				return null;
			}

			return {
				left: `${this.placement.left}px`,
				maxHeight: `${this.placement.maxHeight}px`,
			};
		},
		title(): string
		{
			return Loc.getMessage(GROUP_TITLES[this.group] ?? '') ?? '';
		},
		items(): Array<MenuItem>
		{
			return (GROUP_VARIANTS[this.group] ?? []).map((variant) => this.describe(variant));
		},
		checkIcon(): string
		{
			return Outline.CHECK_M;
		},
	},
	mounted(): void
	{
		this.place();
		Event.bind(window, 'resize', this.place);
		if (window.visualViewport)
		{
			Event.bind(window.visualViewport, 'resize', this.place);
		}
	},
	beforeUnmount(): void
	{
		Event.unbind(window, 'resize', this.place);
		if (window.visualViewport)
		{
			Event.unbind(window.visualViewport, 'resize', this.place);
		}
	},
	methods: {
		place(): void
		{
			const panel = this.$el.parentElement;
			const anchor = panel?.querySelector(`[data-ribbon-item="${this.group}"]`);
			if (!anchor)
			{
				return;
			}

			const button = anchor.getBoundingClientRect();
			const left = Math.min(
				Math.max(button.left + button.width / 2 - LIST_WIDTH / 2, EDGE),
				document.documentElement.clientWidth - EDGE - LIST_WIDTH,
			);
			// The box of the panel, not of the menu: the menu may still be in its entrance animation.
			const box = panel.getBoundingClientRect();
			const bottom = box.top - Number.parseFloat(getComputedStyle(this.$el).marginBottom || '0');

			this.placement = {
				left: Math.round(left - box.left),
				maxHeight: Math.floor(bottom - headerBottom()),
			};
		},
		describe(variant: GroupVariant): MenuItem
		{
			const editorTick = this.editorTick;
			void editorTick;
			const editor = this.editor;

			return {
				variant,
				label: Loc.getMessage(variant.labelKey) ?? '',
				active: editor ? variant.isActive(editor) === true : false,
				enabled: editor ? editor.isEditable === true && variant.isEnabled(editor) === true : false,
			};
		},
		choose(item: MenuItem): void
		{
			if (!this.editor || !item.enabled)
			{
				return;
			}

			chooseVariant(item.variant, this.editor, getEditHistory(this.editor));
			this.$emit('close');
		},
	},
	// language=Vue
	template: `
		<div
			class="note-mobile-group-menu"
			:class="'--' + group"
			:data-testid="'note-mobile-group-menu-' + group"
			:style="placementStyle"
			@pointerdown.prevent
		>
			<div
				class="note-mobile-group-menu__items"
				role="menu"
				:aria-label="title"
			>
				<button
					v-for="item in items"
					:key="item.variant.id"
					type="button"
					class="note-mobile-group-menu__item"
					:class="{ '--active': item.active }"
					role="menuitemradio"
					:data-testid="'note-mobile-group-menu-' + item.variant.id"
					:aria-checked="String(item.active)"
					:disabled="!item.enabled"
					@click="choose(item)"
				>
					<span class="note-mobile-group-menu__icon"><component :is="item.variant.icon" /></span>
					<span class="note-mobile-group-menu__label">{{ item.label }}</span>
					<BIcon
						v-if="item.active"
						class="note-mobile-group-menu__check"
						:name="checkIcon"
						:size="24"
					/>
				</button>
			</div>
		</div>
	`,
};
