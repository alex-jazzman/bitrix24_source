import { Dom } from 'main.core';
import { type BaseEvent } from 'main.core.events';
import 'ui.buttons';
import { Draggable } from 'ui.draganddrop.draggable';
import { BIcon, Outline } from 'ui.icon-set.api.vue';
import 'ui.icon-set.outline';
import { BInput, InputDesign, InputSize } from 'ui.system.input.vue';
import { Text3Xs } from 'ui.system.typography.vue';
import { hint } from 'ui.vue3.directives.hint';
import { locMixin } from 'ui.vue3.mixins.loc-mixin';

import { BUTTON_STYLE_PHRASES } from '../../constants';
import {
	addButton,
	canAddButton,
	moveButton,
	orderButtons,
	removeButton,
	reorderButtons,
	setButtonStyle,
	setButtonTitle,
} from '../../lib/buttons';
import { type TaskNodeButton, type TaskNodeSettings } from '../../types';

import './buttons-editor.css';

const MOVE_UP = -1;
const MOVE_DOWN = 1;
const HINT_MAX_WIDTH = 320;
const CARD_SELECTOR = '.bizproc-task-node-buttons__card';
const DRAG_HANDLE_SELECTOR = '.bizproc-task-node-buttons__drag-handle';
// The default of the library: the options of `Draggable` ask for it explicitly.
const DRAG_TRANSITION_DURATION = 150;
// Own mark of the card a drop would land on: the class the library sets is internal to it.
const CARD_OVER_CLASS = '--over';

/** The card the drag entered or left, as `ui.draganddrop.draggable` names it in its events. */
type DragCardEvent = BaseEvent<{ enter?: HTMLElement, out?: HTMLElement }>;

type ComponentThis = {
	buttons: TaskNodeButton[],
	settings: TaskNodeSettings,
	touchedIds: string[],
	orderedButtons: TaskNodeButton[],
	canAdd: boolean,
	hasTitleError: (button: TaskNodeButton) => boolean,
	cardOrder: () => string[],
	onDragEnter: (event: DragCardEvent) => void,
	onDragOut: (event: DragCardEvent) => void,
	onDragEnd: () => void,
	dragList?: { destroy: () => void } | null,
	overCard?: HTMLElement | null,
	loc: (code: string, replacements?: Record<string, string>) => string,
	$refs: { list?: HTMLElement },
	$emit: (event: string, buttons: TaskNodeButton[]) => void,
};

/**
 * The buttons of the task: the answers the executor gives and the branches the process continues by.
 * The order of the cards is the order of the buttons in the task and the priority of a tie between
 * answers; the slot of a button - and with it its port - never changes (MAP-01).
 */
// @vue/component
export const ButtonsEditor = {
	name: 'BizprocTaskNodeButtonsEditor',
	components: {
		BIcon,
		BInput,
		BxText3Xs: Text3Xs,
	},
	directives: { hint },
	mixins: [locMixin],
	props: {
		buttons: {
			/** @type TaskNodeButton[] */
			type: Array,
			required: true,
		},
		settings: {
			/** @type TaskNodeSettings */
			type: Object,
			required: true,
		},
	},
	emits: ['update:buttons'],
	setup(): Record<string, unknown>
	{
		return { Outline, InputDesign, InputSize, MOVE_UP, MOVE_DOWN };
	},
	data(): { touchedIds: string[] }
	{
		return {
			touchedIds: [],
		};
	},
	computed:
	{
		orderedButtons(this: ComponentThis): TaskNodeButton[]
		{
			return orderButtons(this.buttons);
		},
		canAdd(this: ComponentThis): boolean
		{
			return canAddButton(this.buttons, this.settings);
		},
		styles(this: ComponentThis): string[]
		{
			return this.settings.buttonStyles;
		},
		addHintOptions(this: ComponentThis): Record<string, unknown> | null
		{
			return this.canAdd
				? null
				: {
					text: this.loc('BIZPROC_TASK_NODE_ACTIVITY_BUTTON_ADD_LIMIT_HINT', {
						'#LIMIT#': String(this.settings.buttonsLimit),
					}),
					popupOptions: { maxWidth: HINT_MAX_WIDTH, offsetTop: 4 },
				}
			;
		},
		dragHintOptions(this: ComponentThis): Record<string, unknown>
		{
			return {
				text: this.loc('BIZPROC_TASK_NODE_ACTIVITY_BUTTON_DRAG_HINT'),
				popupOptions: { maxWidth: HINT_MAX_WIDTH, offsetTop: 4 },
			};
		},
	},
	/**
	 * The cards are dragged by the shared library of the platform (`ui.draganddrop.draggable`): a drag
	 * starts on the handle only, so the title of a card stays an ordinary text field.
	 */
	mounted(this: ComponentThis): void
	{
		const container = this.$refs.list;
		if (!container)
		{
			return;
		}

		const dragList = new Draggable({
			container,
			draggable: CARD_SELECTOR,
			dragElement: DRAG_HANDLE_SELECTOR,
			type: Draggable.MOVE,
			// A card leaves the list of the node by the delete action only, never by a drop.
			dropzone: [],
			transitionDuration: DRAG_TRANSITION_DURATION,
		});

		dragList.subscribe('enter', this.onDragEnter);
		dragList.subscribe('out', this.onDragOut);
		dragList.subscribe('end', this.onDragEnd);

		this.dragList = dragList;
		this.overCard = null;
	},
	beforeUnmount(this: ComponentThis): void
	{
		this.dragList?.destroy();
		this.dragList = null;
		this.overCard = null;
	},
	methods:
	{
		styleTitle(this: ComponentThis, style: string): string
		{
			// Own key only: a style named after a member of `Object.prototype` carries no phrase.
			const phraseCode = Object.hasOwn(BUTTON_STYLE_PHRASES, style) ? BUTTON_STYLE_PHRASES[style] : '';

			return phraseCode ? this.loc(phraseCode) : style;
		},
		isSelectedStyle(this: ComponentThis, button: TaskNodeButton, style: string): boolean
		{
			return button.style === style;
		},
		/**
		 * A button without a title is refused by the save (ERR-004), so the card says it before the save
		 * does. A freshly added card stays silent until the author leaves the field.
		 */
		hasTitleError(this: ComponentThis, button: TaskNodeButton): boolean
		{
			return this.touchedIds.includes(button.id) && button.title.trim() === '';
		},
		titleError(this: ComponentThis, button: TaskNodeButton): string
		{
			return this.hasTitleError(button)
				? this.loc('BIZPROC_TASK_NODE_ACTIVITY_BUTTON_TITLE_REQUIRED')
				: ''
			;
		},
		onTitleInput(this: ComponentThis, buttonId: string, title: string): void
		{
			this.$emit('update:buttons', setButtonTitle(this.buttons, buttonId, title));
		},
		onTitleBlur(this: ComponentThis, buttonId: string): void
		{
			if (!this.touchedIds.includes(buttonId))
			{
				this.touchedIds.push(buttonId);
			}
		},
		onStyleSelect(this: ComponentThis, buttonId: string, style: string): void
		{
			this.$emit('update:buttons', setButtonStyle(this.buttons, buttonId, style, this.settings));
		},
		onMove(this: ComponentThis, buttonId: string, offset: number): void
		{
			this.$emit('update:buttons', moveButton(this.buttons, buttonId, offset));
		},
		/** The order of the cards on the screen, the drag of the library included. */
		cardOrder(this: ComponentThis): string[]
		{
			const container = this.$refs.list;

			return container
				? [...container.children]
					.map((card) => (card as HTMLElement).dataset.buttonId)
					.filter((buttonId): buttonId is string => Boolean(buttonId))
				: []
			;
		},
		/**
		 * The card a drop would land on is highlighted by the constructor itself, off the events of the
		 * library, so the highlight does not depend on the name of a class the library keeps to itself.
		 */
		onDragEnter(this: ComponentThis, event: DragCardEvent): void
		{
			const card = event.getData()?.enter ?? null;
			if (card !== null)
			{
				Dom.addClass(card, CARD_OVER_CLASS);
				this.overCard = card;
			}
		},
		onDragOut(this: ComponentThis, event: DragCardEvent): void
		{
			const card = event.getData()?.out ?? null;
			if (card !== null)
			{
				Dom.removeClass(card, CARD_OVER_CLASS);
			}

			if (this.overCard === card)
			{
				this.overCard = null;
			}
		},
		/**
		 * The library has already left the cards in the order they were dropped in, so the order of the
		 * DOM is the order the author sees. It becomes the order of the answers - and nothing else: the
		 * slot of a button, and with it its port, stays where it was (MAP-01).
		 */
		onDragEnd(this: ComponentThis): void
		{
			// a drop leaves no `out` for the card it landed on, so the mark of the constructor goes here
			if (this.overCard)
			{
				Dom.removeClass(this.overCard, CARD_OVER_CLASS);
				this.overCard = null;
			}

			this.$emit('update:buttons', reorderButtons(this.buttons, this.cardOrder()));
		},
		onAdd(this: ComponentThis): void
		{
			this.$emit('update:buttons', addButton(this.buttons, this.settings));
		},
		onRemove(this: ComponentThis, buttonId: string): void
		{
			this.touchedIds = this.touchedIds.filter((id) => id !== buttonId);
			this.$emit('update:buttons', removeButton(this.buttons, buttonId));
		},
	},
	template: `
		<div class="bizproc-task-node-buttons" data-testid="bizproc-task-node-buttons">
			<BxText3Xs class="bizproc-task-node-buttons__hint">
				{{ loc('BIZPROC_TASK_NODE_ACTIVITY_BUTTONS_HINT') }}
			</BxText3Xs>

			<div ref="list" class="bizproc-task-node-buttons__list" data-testid="bizproc-task-node-button-list">
				<div
					v-for="(button, index) in orderedButtons"
					:key="button.id"
					class="bizproc-task-node-buttons__card"
					:data-button-id="button.id"
					:data-testid="'bizproc-task-node-button-card-' + button.slot"
				>
					<div class="bizproc-task-node-buttons__row">
						<div
							v-hint="dragHintOptions"
							class="bizproc-task-node-buttons__drag-handle"
							:data-testid="'bizproc-task-node-button-drag-' + button.slot"
							aria-hidden="true"
						>
							<BIcon :name="Outline.DRAG_M" :size="20"/>
						</div>
						<BInput
							class="bizproc-task-node-buttons__title bizproc-task-node-field"
							:modelValue="button.title"
							:size="InputSize.Sm"
							:design="InputDesign.Grey"
							stretched
							required
							:label="loc('BIZPROC_TASK_NODE_ACTIVITY_BUTTON_TITLE')"
							:ariaLabel="loc('BIZPROC_TASK_NODE_ACTIVITY_BUTTON_TITLE')"
							:placeholder="loc('BIZPROC_TASK_NODE_ACTIVITY_BUTTON_TITLE_PLACEHOLDER')"
							:error="titleError(button)"
							:data-testid="'bizproc-task-node-button-title-' + button.slot"
							@update:modelValue="onTitleInput(button.id, $event)"
							@blur="onTitleBlur(button.id)"
						/>
						<div class="bizproc-task-node-buttons__actions">
							<button
								type="button"
								class="bizproc-task-node-buttons__action"
								:class="{ '--disabled': index === 0 }"
								:aria-disabled="index === 0"
								:aria-label="loc('BIZPROC_TASK_NODE_ACTIVITY_BUTTON_MOVE_UP')"
								:data-testid="'bizproc-task-node-button-move-up-' + button.slot"
								@click="onMove(button.id, MOVE_UP)"
							>
								<BIcon :name="Outline.CHEVRON_TOP_M" :size="18" aria-hidden="true"/>
							</button>
							<button
								type="button"
								class="bizproc-task-node-buttons__action"
								:class="{ '--disabled': index === orderedButtons.length - 1 }"
								:aria-disabled="index === orderedButtons.length - 1"
								:aria-label="loc('BIZPROC_TASK_NODE_ACTIVITY_BUTTON_MOVE_DOWN')"
								:data-testid="'bizproc-task-node-button-move-down-' + button.slot"
								@click="onMove(button.id, MOVE_DOWN)"
							>
								<BIcon :name="Outline.CHEVRON_DOWN_M" :size="18" aria-hidden="true"/>
							</button>
							<button
								type="button"
								class="bizproc-task-node-buttons__action"
								:aria-label="loc('BIZPROC_TASK_NODE_ACTIVITY_BUTTON_DELETE')"
								:data-testid="'bizproc-task-node-button-delete-' + button.slot"
								@click="onRemove(button.id)"
							>
								<BIcon :name="Outline.TRASHCAN" :size="18" aria-hidden="true"/>
							</button>
						</div>
					</div>

					<div
						class="bizproc-task-node-buttons__styles"
						role="radiogroup"
						:aria-label="loc('BIZPROC_TASK_NODE_ACTIVITY_BUTTON_STYLE_LABEL')"
					>
						<button
							v-for="style in styles"
							:key="style"
							type="button"
							role="radio"
							class="bizproc-task-node-buttons__style ui-btn ui-btn-sm ui-btn-no-caps"
							:class="[style, { '--selected': isSelectedStyle(button, style) }]"
							:aria-checked="isSelectedStyle(button, style)"
							:data-testid="'bizproc-task-node-button-style-' + button.slot + '-' + style"
							@click="onStyleSelect(button.id, style)"
						>
							{{ styleTitle(style) }}
						</button>
					</div>
				</div>
			</div>

			<button
				v-hint="addHintOptions"
				type="button"
				class="bizproc-task-node-buttons__add"
				:class="{ '--disabled': !canAdd }"
				:aria-disabled="!canAdd"
				data-testid="bizproc-task-node-button-add"
				@click="onAdd"
			>
				<BIcon :name="Outline.PLUS_M" :size="20" aria-hidden="true"/>
				<span>{{ loc('BIZPROC_TASK_NODE_ACTIVITY_BUTTON_ADD') }}</span>
			</button>
		</div>
	`,
};
