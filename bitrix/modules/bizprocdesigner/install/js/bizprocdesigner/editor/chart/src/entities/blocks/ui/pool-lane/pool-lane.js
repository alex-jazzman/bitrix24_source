import { Event, Loc } from 'main.core';
import { toValue } from 'ui.vue3';
import { useBlockDiagram, useContextMenu } from 'bizprocdesigner.block-diagram';
import { Outline } from 'ui.icon-set.api.vue';
import { type MenuItemOptions } from 'ui.vue3.components.menu';

import { IconButton } from '../../../../shared/ui';

import { poolLaneTitle } from '../../lib';

import './pool-lane.css';

const MENU_ARIA_LABEL_MESSAGE_ID = 'BIZPROCDESIGNER_EDITOR_POOL_BLOCK_LANE_MENU_ARIA_LABEL';
const RENAME_ARIA_LABEL_MESSAGE_ID = 'BIZPROCDESIGNER_EDITOR_POOL_BLOCK_LANE_RENAME_ARIA_LABEL';
const DELETE_ARIA_LABEL_MESSAGE_ID = 'BIZPROCDESIGNER_EDITOR_POOL_BLOCK_LANE_DELETE_ARIA_LABEL';
const DELETE_POOL_ARIA_LABEL_MESSAGE_ID = 'BIZPROCDESIGNER_EDITOR_POOL_BLOCK_LANE_DELETE_POOL_ARIA_LABEL';
const TITLE_ARIA_LABEL_MESSAGE_ID = 'BIZPROCDESIGNER_EDITOR_POOL_BLOCK_LANE_TITLE_ARIA_LABEL';
const TITLE_INPUT_ARIA_LABEL_MESSAGE_ID = 'BIZPROCDESIGNER_EDITOR_POOL_BLOCK_LANE_TITLE_POPUP_ARIA_LABEL';

// In model pixels, so the gap between the button and its menu holds at any scale of the canvas.
const MENU_OFFSET_TOP = 4;
const MENU_BUTTON_SIZE = 20;
// Explicit trap, not the default one: the default is only put on when the installation has
// ui.a11y.useFocusTrapInDialogs turned on, and without it the keyboard never gets into the menu.
const MENU_FOCUS_TRAP = { initialFocus: 'container' };

// The press, not the click, ends the editing: the control under the cursor gets its click only
// after this one, so it acts on a name that is already saved and already put into the history.
// Any button ends it, so a right press that opens the pool menu saves the name too.
const OUTSIDE_COMMIT_EVENT = 'mousedown';

type Setup = {
	iconSet: { [string]: string },
	canvasRoot: Object,
	menuButtonSize: number,
	showMenu: (
		point: { clientX: number, clientY: number },
		options: ?{ items: Array<MenuItemOptions> },
	) => void,
};

// What the menu of the lane was last opened from: the button, or the caption by the right click or
// the keyboard.
type MenuOpener = 'button' | 'title' | 'root' | null;

type PoolLaneData = {
	editedTitle: string,
	focusRestored: boolean,
	menuOpener: MenuOpener,
};

// While an IME composes, Enter accepts the suggested variant and Escape drops it: both keys belong
// to the composition, not to the editor, and the field still holds the value from before it.
// Engines older than isComposing report the same state as keyCode 229.
function isComposingKey(event: KeyboardEvent): boolean
{
	return event.isComposing === true || event.keyCode === 229;
}

// @vue/component
export const PoolLane = {
	name: 'PoolLane',
	components: {
		IconButton,
	},
	props: {
		// the pool the lane belongs to: lane ids repeat from pool to pool, the block id does not
		blockId: {
			type: String,
			required: true,
		},
		// one item of node.poolLanes: an id and, once it is given one, a title
		lane: {
			type: Object,
			required: true,
		},
		// the lanes of a pool are numbered from one, their array from zero
		index: {
			type: Number,
			required: true,
		},
		/** @type Array<MenuItemOptions> */
		menuItems: {
			type: Array,
			default: () => ([]),
		},
		// set for the lane an insert has just added, and dropped again by the feature that set it
		highlighted: {
			type: Boolean,
			default: false,
		},
		// set for the lane a drag of an activity aims at, and dropped with the end of the gesture
		dropTarget: {
			type: Boolean,
			default: false,
		},
		// the mode belongs to the pool: the pencil and the caption itself switch the same one on
		editing: {
			type: Boolean,
			default: false,
		},
		// the cross takes the whole pool away - the lane is its only one and empty - and says so
		deletesPool: {
			type: Boolean,
			default: false,
		},
		// the name of the pool, for the cross that deletes it
		poolTitle: {
			type: String,
			default: '',
		},
		// the lane can be carried to another place by its caption, and the caption shows it
		reorderable: {
			type: Boolean,
			default: false,
		},
		selected: {
			type: Boolean,
			default: false,
		},
		scale: {
			type: Number,
			default: 1,
		},
	},
	emits: ['editRequest', 'confirm', 'cancel', 'delete', 'titlePress'],
	setup(): Setup
	{
		// Nameless on purpose: a named menu holds the top panel of its block open, and the lane would
		// then fight the pool for that panel.
		const { showMenu } = useContextMenu();
		const { blockDiagramRef } = useBlockDiagram();

		return {
			iconSet: Outline,
			canvasRoot: blockDiagramRef,
			menuButtonSize: MENU_BUTTON_SIZE,
			showMenu,
		};
	},
	data(): PoolLaneData
	{
		return {
			editedTitle: '',
			focusRestored: false,
			menuOpener: null,
		};
	},
	computed: {
		title(): string
		{
			return poolLaneTitle(this.lane, this.index);
		},
		// The names of the buttons say which lane they belong to: read one after another, the buttons of
		// a pool are told apart by nothing else. A phrase that failed to load comes back as null, and the
		// attribute takes a string.
		menuAriaLabel(): string
		{
			return Loc.getMessage(MENU_ARIA_LABEL_MESSAGE_ID, { '#TITLE#': this.title }) ?? '';
		},
		renameAriaLabel(): string
		{
			return Loc.getMessage(RENAME_ARIA_LABEL_MESSAGE_ID, { '#TITLE#': this.title }) ?? '';
		},
		deleteAriaLabel(): string
		{
			return (this.deletesPool
				? Loc.getMessage(DELETE_POOL_ARIA_LABEL_MESSAGE_ID, { '#TITLE#': this.poolTitle })
				: Loc.getMessage(DELETE_ARIA_LABEL_MESSAGE_ID, { '#TITLE#': this.title })
			) ?? '';
		},
		// a phrase that failed to load comes back as null, and the attribute takes a string
		titleAriaLabel(): string
		{
			return Loc.getMessage(TITLE_ARIA_LABEL_MESSAGE_ID) ?? '';
		},
		// a phrase that failed to load comes back as null, and the attribute takes a string
		titleInputAriaLabel(): string
		{
			return Loc.getMessage(TITLE_INPUT_ARIA_LABEL_MESSAGE_ID, { '#TITLE#': this.title }) ?? '';
		},
		// The field grows with the name, so the caption keeps its place and size while it is typed in.
		titleInputStyle(): { [string]: string }
		{
			const length = Math.max(this.editedTitle.length, this.title.length, 1);

			return { width: `${length + 1}ch` };
		},
		// The write lock and the feature code empty the array: the lane then offers no edits at all.
		hasMenu(): boolean
		{
			return this.menuItems.length > 0;
		},
	},
	watch: {
		editing(editing: boolean): void
		{
			if (editing)
			{
				this.startEditing();
			}
			else
			{
				this.stopEditing();
			}
		},
	},
	mounted(): void
	{
		// the edit mode may come with the very first render, not only as a prop change
		if (this.editing)
		{
			this.startEditing();
		}
	},
	beforeUnmount(): void
	{
		this.unbindOutsideCommit();
	},
	methods: {
		// The menu of the lane opens on its caption: by the right click at the pointer, from the
		// keyboard under the caption.
		onTitleContextMenu(event: MouseEvent): void
		{
			if (!this.hasMenu || this.editing)
			{
				return;
			}

			event.preventDefault();
			event.stopPropagation();
			this.menuOpener = 'title';
			this.showMenu(
				{ clientX: event.clientX, clientY: event.clientY },
				{ items: this.menuItems, focusTrap: MENU_FOCUS_TRAP },
			);
		},
		openContextMenuAt(point?: { clientX: number, clientY: number }): void
		{
			if (!this.hasMenu || this.editing)
			{
				return;
			}

			this.menuOpener = 'root';
			const { left = 0, bottom = 0 } = this.$refs.titleBox?.getBoundingClientRect() ?? {};
			this.showMenu(point ?? { clientX: left, clientY: bottom + (MENU_OFFSET_TOP * this.scale) }, {
				items: this.menuItems,
				focusTrap: MENU_FOCUS_TRAP,
			});
		},
		// The press may start the drag of the lane, and it goes on bubbling: it still selects the pool.
		onTitlePress(event: MouseEvent): void
		{
			this.$emit('titlePress', event);
		},
		onMenuButtonClick(): void
		{
			this.menuOpener = 'button';
			const buttonEl = this.$refs.menuButton?.$el;
			const { left = 0, bottom = 0 } = buttonEl?.getBoundingClientRect() ?? {};

			this.showMenu(
				{ clientX: left, clientY: bottom + (MENU_OFFSET_TOP * this.scale) },
				{ items: this.menuItems, focusTrap: MENU_FOCUS_TRAP },
			);
		},
		onTitleKeydown(event: KeyboardEvent): void
		{
			const isMenuKey = event.key === 'ContextMenu' || (event.shiftKey && event.key === 'F10');
			if (!isMenuKey || !this.hasMenu || this.editing)
			{
				return;
			}

			event.preventDefault();
			this.menuOpener = 'title';
			const { left = 0, bottom = 0 } = this.$refs.titleBox?.getBoundingClientRect() ?? {};
			this.showMenu(
				{ clientX: left, clientY: bottom + (MENU_OFFSET_TOP * this.scale) },
				{ items: this.menuItems, focusTrap: MENU_FOCUS_TRAP },
			);
		},
		startEditing(): void
		{
			// The field opens with the caption as it is shown, the numbered one too, so it is selected
			// and typed over at once, the way the name of the pool is.
			this.editedTitle = this.title;
			this.bindOutsideCommit();

			this.$nextTick(() => {
				this.$refs.titleInput?.focus();
				this.$refs.titleInput?.select();
			});
		},
		/**
		 * Takes the focus a neighbour gave up: the cross of a deleted lane leaves with its lane. The focus
		 * is handed over, not navigated to, so the caption shows no ring of the keyboard navigation.
		 */
		focusTitle(): void
		{
			const title = this.$refs.titleBox;
			if (!title)
			{
				return;
			}

			this.focusRestored = true;
			title.focus({ preventScroll: true });
			if (document.activeElement !== title)
			{
				this.focusRestored = false;
			}
		},
		/**
		 * Puts the focus back on what the menu was opened from, once an item of it moved the lane: moving
		 * the element in the DOM takes the focus away from it. Handed over like `focusTitle`, with no ring of
		 * the keyboard navigation; a lane whose menu was never opened keeps out of it.
		 */
		focusMenuOpener(): void
		{
			switch (this.menuOpener)
			{
				case 'title':
					this.focusTitle();
					break;
				case 'button':
					this.$refs.menuButton?.$el?.focus({ preventScroll: true });
					break;
				case 'root':
					toValue(this.canvasRoot)?.focus?.({ preventScroll: true });
					break;
				default:
					break;
			}
		},
		stopEditing(): void
		{
			// the focused field goes away with the edit: the focus has to move to the caption itself
			const focusedElement = document.activeElement;
			const holdsFocus = this.isInsideTitleEditor(focusedElement);
			this.unbindOutsideCommit();

			if (holdsFocus)
			{
				// the focus is given back, not navigated to: no ring of the keyboard navigation for it
				this.focusRestored = document.activeElement !== this.$refs.titleBox;
				this.$nextTick(() => {
					if (document.activeElement !== focusedElement && document.activeElement !== document.body)
					{
						this.focusRestored = false;

						return;
					}

					const target = toValue(this.canvasRoot) ?? this.$refs.titleBox;
					target?.focus({ preventScroll: true });
					if (document.activeElement !== target)
					{
						// only a blur of the caption drops the mark, and a focus that never landed brings none
						this.focusRestored = false;
					}
				});
			}
		},
		bindOutsideCommit(): void
		{
			// capture: the press is caught before the pressed control stops it or acts on it
			Event.bind(document, OUTSIDE_COMMIT_EVENT, this.onPressOutside, { capture: true });
		},
		unbindOutsideCommit(): void
		{
			Event.unbind(document, OUTSIDE_COMMIT_EVENT, this.onPressOutside, { capture: true });
		},
		requestEdit(): void
		{
			if (this.editing)
			{
				return;
			}

			this.$emit('editRequest');
		},
		onConfirm(): void
		{
			const title = this.editedTitle.trim();
			// The number belongs to the place, not to the lane: a lane without a name of its own keeps
			// none when the numbered caption is confirmed as it was.
			if (!this.lane.title && title === this.title)
			{
				this.onCancel();

				return;
			}

			this.$emit('confirm', title);
		},
		onCancel(): void
		{
			this.$emit('cancel');
		},
		// the default action stays with the composition, so it is dropped only for a key the
		// editor itself takes
		onEnterKey(event: KeyboardEvent): void
		{
			if (isComposingKey(event))
			{
				return;
			}

			event.preventDefault();
			this.onConfirm();
		},
		onEscapeKey(event: KeyboardEvent): void
		{
			if (isComposingKey(event))
			{
				return;
			}

			event.preventDefault();
			this.onCancel();
		},
		onBlur(): void
		{
			// the caption is left: the next focus on it is navigation again and shows the ring
			this.focusRestored = false;
		},
		isInsideTitleEditor(target: ?EventTarget): boolean
		{
			return this.$refs.titleBox?.contains(target) === true
				|| this.$refs.titleInput?.contains(target) === true;
		},
		onPressOutside(event: MouseEvent): void
		{
			if (!this.isInsideTitleEditor(event.target))
			{
				this.onConfirm();
			}
		},
	},
	template: `
		<div
			class="editor-chart-pool-lane"
			:class="{ '--highlighted': highlighted, '--drop-target': dropTarget, '--selected': selected }"
			:style="{ '--editor-chart-lane-zoom': scale > 0 ? scale : 1 }"
			:data-testid="$testId('bizprocdesigner-pool-lane', blockId, lane.id)"
		>
			<div class="editor-chart-pool-lane__header">
				<input
					v-if="editing"
					ref="titleInput"
					v-model="editedTitle"
					type="text"
					class="editor-chart-pool-lane__title --editing"
					:style="titleInputStyle"
					:placeholder="title"
					:aria-label="titleInputAriaLabel"
					:data-testid="$testId('bizprocdesigner-pool-lane-title-input', blockId, lane.id)"
					@mousedown.stop
					@dblclick.stop
					@keydown.enter="onEnterKey"
					@keydown.esc="onEscapeKey"
				/>
				<div
					v-else
					ref="titleBox"
					class="editor-chart-pool-lane__title"
					:class="{ '--focus-restored': focusRestored, '--reorderable': reorderable }"
					:data-testid="$testId('bizprocdesigner-pool-lane-title', blockId, lane.id)"
					role="group"
					tabindex="-1"
					:aria-keyshortcuts="hasMenu ? 'Enter Shift+F10' : 'Enter'"
					:aria-label="titleAriaLabel"
					@mousedown="onTitlePress"
					@contextmenu="onTitleContextMenu"
					@bizprocdesigner:lane-edit="requestEdit"
					@bizprocdesigner:lane-menu="openContextMenuAt($event.detail)"
					@keydown="onTitleKeydown"
					@dblclick.stop="requestEdit"
					@keydown.enter.self.prevent="requestEdit"
					@blur="onBlur"
				>{{ title }}</div>
				<IconButton
					v-if="hasMenu && !editing"
					class="editor-chart-pool-lane__action"
					:size="menuButtonSize"
					:iconName="iconSet.EDIT_M"
					:tabindex="-1"
					:color="'var(--ui-color-base-3)'"
					:aria-label="renameAriaLabel"
					:data-testid="$testId('bizprocdesigner-pool-lane-rename', blockId, lane.id)"
					@click="requestEdit"
				/>
			</div>
			<div
				v-if="hasMenu && !editing"
				class="editor-chart-pool-lane__actions"
			>
				<IconButton
					ref="menuButton"
					class="editor-chart-pool-lane__action"
					:size="menuButtonSize"
					:iconName="iconSet.PLUS_M"
					:tabindex="-1"
					:color="'var(--ui-color-base-3)'"
					:aria-label="menuAriaLabel"
					aria-haspopup="menu"
					:data-testid="$testId('bizprocdesigner-pool-lane-menu', blockId, lane.id)"
					@click="onMenuButtonClick"
				/>
				<IconButton
					class="editor-chart-pool-lane__action"
					:size="menuButtonSize"
					:iconName="iconSet.CROSS_M"
					:tabindex="-1"
					:color="'var(--ui-color-base-3)'"
					:aria-label="deleteAriaLabel"
					:data-testid="$testId('bizprocdesigner-pool-lane-delete', blockId, lane.id)"
					@click="$emit('delete')"
				/>
			</div>
			<div class="editor-chart-pool-lane__area"></div>
		</div>
	`,
};
