import { Event } from 'main.core';
import { provide } from 'ui.vue3';
import { BInput, InputDesign, InputSize } from 'ui.system.input.vue';

import { NODE_CARD_DUPLICATE_TEXT_HIDDEN } from '../../../../shared/constants';
import { focusProgrammatically } from '../../../../shared/utils/focus';
import { getCanvasFocusReturn } from '../../../../shared/utils/canvas-action-focus';
import { BlockTopTitle } from '../block-top-title/block-top-title';
import './node-title.css';

type NodeTitleData = {
	editedTitle: string,
	focusRestored: boolean,
	menuKeyPressed: boolean,
};

const TEST_ID = 'bizprocdesigner-node-title';
const INPUT_TEST_ID = 'bizprocdesigner-node-title-input';
// The press, not the click, ends the editing: the control under the cursor gets its click only
// after this one, so it acts on a title that is already saved and already put into the history.
// Any button ends it, so a right press that opens the node context menu saves the title too.
const OUTSIDE_COMMIT_EVENT = 'mousedown';

// While an IME composes, Enter accepts the suggested variant and Escape drops it: both keys
// belong to the composition, not to the editor, and the field still holds the value from before
// it. Engines older than isComposing report the same state as keyCode 229.
function isComposingKey(event: KeyboardEvent): boolean
{
	return event.isComposing === true || event.keyCode === 229;
}

function isMenuKey(event: KeyboardEvent): boolean
{
	return event.key === 'ContextMenu' || (event.shiftKey && event.key === 'F10');
}

// @vue/component
export const NodeTitle = {
	name: 'NodeTitle',
	components: {
		BInput,
		BlockTopTitle,
	},
	props: {
		// several frames share the canvas, so their test ids differ by the block
		blockId: {
			type: String,
			default: '',
		},
		title: {
			type: String,
			default: '',
		},
		description: {
			type: String,
			default: '',
		},
		editing: {
			type: Boolean,
			default: false,
		},
		// only the consumer knows what kind of node it names
		ariaLabel: {
			type: String,
			default: '',
		},
	},
	emits: ['editRequest', 'confirm', 'cancel'],
	setup(): Object
	{
		// The title of a frame or a pool is a focusable group named by its own phrase, not by the title:
		// the title it shows is the only place it is read from, so it is not hidden as a repeat.
		provide(NODE_CARD_DUPLICATE_TEXT_HIDDEN, false);

		return {
			InputDesign,
			InputSize,
		};
	},
	data(): NodeTitleData
	{
		return {
			editedTitle: this.title,
			focusRestored: false,
			menuKeyPressed: false,
		};
	},
	computed: {
		// the group gets no name from its content, and a phrase that failed to load reaches the prop
		// as an empty string, so the visible title is the only name left to give
		accessibleName(): string
		{
			return this.ariaLabel === '' ? this.title : this.ariaLabel;
		},
		testIdSuffix(): string
		{
			return this.blockId === '' ? '' : `-${this.blockId}`;
		},
		rootTestId(): string
		{
			return `${TEST_ID}${this.testIdSuffix}`;
		},
		inputTestId(): string
		{
			return `${INPUT_TEST_ID}${this.testIdSuffix}`;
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
		startEditing(): void
		{
			this.editedTitle = this.title;
			this.bindOutsideCommit();

			this.$nextTick(() => {
				this.$refs.titleInput?.focus();
				// BInput does not expose select(), so full selection goes through its own input
				this.$refs.titleInput?.$el?.querySelector('input')?.select();
			});
		},
		stopEditing(): void
		{
			// The focused input is about to be removed.
			const focusedElement = document.activeElement;
			const holdsFocus = this.$el.contains(focusedElement);
			this.unbindOutsideCommit();

			if (holdsFocus)
			{
				// the focus is given back, not navigated to: no ring of the keyboard navigation for it
				this.focusRestored = document.activeElement !== this.$el;
				this.$nextTick(() => {
					const currentFocus = document.activeElement;
					if (currentFocus !== focusedElement && currentFocus !== document.body)
					{
						this.focusRestored = false;

						return;
					}

					const canvasRoot = this.$el?.closest('.ui-block-diagram');
					const receiver = canvasRoot ?? this.$el;
					if (canvasRoot)
					{
						focusProgrammatically(canvasRoot);
					}
					else
					{
						this.$el?.focus({ preventScroll: true });
					}
					getCanvasFocusReturn()?.complete();
					if (document.activeElement !== receiver)
					{
						// only a blur of the title drops the mark, and a focus that never landed brings none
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
			this.$emit('confirm', this.editedTitle.trim());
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
			// the title is left: the next focus on it is navigation again and shows the ring
			this.focusRestored = false;
			this.menuKeyPressed = false;
		},
		// The menu of the block belongs to the container of the block, which opens it on contextmenu.
		// The keys that ask for the menu send that event from here, under the title: not every
		// platform sends it on its own (Shift+F10 on macOS never does).
		onMenuKeydown(event: KeyboardEvent): void
		{
			if (!isMenuKey(event))
			{
				return;
			}

			event.preventDefault();
			// dropped first, or a mark left by an earlier press would swallow the event sent here
			this.menuKeyPressed = false;
			const { left = 0, bottom = 0 } = this.$el.getBoundingClientRect();
			this.$el.dispatchEvent(new MouseEvent('contextmenu', {
				bubbles: true,
				cancelable: true,
				clientX: left,
				clientY: bottom,
			}));
			// A platform may still send its own contextmenu for the ContextMenu key, whatever the press
			// did (Windows does it on the release): that one would open the menu a second time.
			this.menuKeyPressed = event.key === 'ContextMenu';
		},
		onContextMenu(event: MouseEvent): void
		{
			if (!this.menuKeyPressed)
			{
				return;
			}

			this.menuKeyPressed = false;
			event.preventDefault();
			event.stopPropagation();
		},
		// a pointer asks for the menu itself, and its contextmenu is never the echo of the key
		onPointerDown(): void
		{
			this.menuKeyPressed = false;
		},
		onPressOutside(event: MouseEvent): void
		{
			if (!this.$el.contains(event.target))
			{
				this.onConfirm();
			}
		},
	},
	template: `
		<div
			class="editor-chart-node-title"
			:class="{ '--editing': editing, '--focus-restored': focusRestored }"
			:data-testid="rootTestId"
			role="group"
			:tabindex="editing ? 0 : -1"
			:aria-hidden="editing ? null : true"
			aria-keyshortcuts="Enter Shift+F10"
			:aria-label="accessibleName"
			@dblclick.stop="requestEdit"
			@keydown.enter.self.prevent="requestEdit"
			@keydown.self="onMenuKeydown"
			@contextmenu="onContextMenu"
			@pointerdown="onPointerDown"
			@blur="onBlur"
		>
			<BInput
				v-if="editing"
				ref="titleInput"
				v-model="editedTitle"
				class="editor-chart-node-title__input"
				:design="InputDesign.Naked"
				:size="InputSize.Sm"
				:ariaLabel="accessibleName"
				:data-testid="inputTestId"
				stretched
				@keydown.enter="onEnterKey"
				@keydown.esc="onEscapeKey"
			/>
			<BlockTopTitle
				v-else
				class="editor-chart-node-title__text"
				:title="title"
				:description="description"
			/>
		</div>
	`,
};
