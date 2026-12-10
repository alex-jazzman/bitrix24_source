import { Chip, ChipDesign, ChipSize } from 'ui.system.chip.vue';
// The Vue radio ships no bundle of its own and lives in the namespace of the vanilla one, while its
// own `rel` points at the polyfill instead of that parent — so without pulling the parent in the
// namespace is simply absent and this bundle dies on load. The two other consumers of the Vue radio
// (ui.accessrights.v2, safetools.admin) declare the same pair.
import 'ui.system.radiobutton';
import { RadioButton, RadioButtonSize } from 'ui.system.radiobutton.vue';
import { TextSm } from 'ui.system.typography.vue';
import './event-filter-popup.css';

// One row of the filter: { type, label }.
// The radio needs a group name, and a name is global to the document — two panels open at once
// would otherwise share one radio group and unselect each other.
let instanceCounter = 0;

/**
 * Event-type filter of the history panel: a radio that resets the narrowing and one chip per type
 * the role is allowed to see. Nothing here talks to the server — a chip press only reports the
 * choice, and the panel decides what of it has to be loaded.
 *
 * The popup renders right after its own trigger, so Tab leaves it the way the browser wants and
 * nothing routes focus by hand. Arrow keys are the addition, not the replacement: the radio and
 * the chips are focusable elements of their own.
 */
export const EventFilterPopupComponent = {
	name: 'NoteDocumentHistoryEventFilterPopup',
	components: {
		Chip,
		RadioButton,
		TextSm,
	},
	props: {
		// Every type the role may see, in the order the panel offers them.
		options: {
			type: Array,
			default: () => [],
		},
		// The chosen types. Empty means nothing is narrowed and every event is shown — that is the
		// state the reset row stands for, and no chip is lit in it.
		selected: {
			type: Array,
			default: () => [],
		},
		messages: {
			/** @type HistoryMessages */
			type: Object,
			required: true,
		},
	},
	emits: ['reset', 'toggle', 'close'],
	setup(): Object
	{
		return { ChipDesign, ChipSize, RadioButtonSize };
	},
	created(): void
	{
		instanceCounter += 1;
		this.resetGroup = `note-history-event-filter-${instanceCounter}`;
		// The radio draws no text of its own: its name is the caption next to it.
		this.resetLabelId = `${this.resetGroup}-reset-label`;
	},
	computed: {
		isResetSelected(): boolean
		{
			return this.selected.length === 0;
		},
	},
	methods: {
		isSelected(type: string): boolean
		{
			return this.selected.includes(type);
		},
		focusFirst(): void
		{
			this.focusableItems()[0]?.focus();
		},
		focusableItems(): Array<HTMLElement>
		{
			const root = this.$el;

			return root instanceof HTMLElement
				? [...root.querySelectorAll('.ui-radio-button__input, .note-event-filter-popup__chip')]
				: [];
		},
		moveFocus(step: number): void
		{
			const items = this.focusableItems();
			if (items.length === 0)
			{
				return;
			}

			const current = items.indexOf(document.activeElement);
			const next = Math.max(0, Math.min(items.length - 1, (current < 0 ? 0 : current) + step));
			items[next]?.focus();
		},
		focusEdge(index: number): void
		{
			const items = this.focusableItems();
			items[index < 0 ? items.length - 1 : 0]?.focus();
		},
		handleKeydown(event: KeyboardEvent): void
		{
			switch (event.key)
			{
				case 'ArrowDown':
				case 'ArrowRight':
					event.preventDefault();
					this.moveFocus(1);
					break;
				case 'ArrowUp':
				case 'ArrowLeft':
					event.preventDefault();
					this.moveFocus(-1);
					break;
				case 'Home':
					event.preventDefault();
					this.focusEdge(0);
					break;
				case 'End':
					event.preventDefault();
					this.focusEdge(-1);
					break;
				case ' ':
					// A chip answers Enter on its own; Space is the second half of the pair every
					// button-like control is expected to answer, and it must not scroll the panel.
					this.activateFocusedChip(event);
					break;
				case 'Escape':
					event.preventDefault();
					this.$emit('close', { refocusTrigger: true });
					break;
				default:
					break;
			}
		},
		activateFocusedChip(event: KeyboardEvent): void
		{
			const chip = document.activeElement?.closest?.('.note-event-filter-popup__chip');
			const index = chip instanceof HTMLElement ? this.focusableItems().indexOf(chip) : -1;
			if (index < 0)
			{
				return;
			}

			event.preventDefault();
			// The radio holds the first focusable slot, so the chips start one later.
			this.$emit('toggle', this.options[index - 1]?.type);
		},
		handleFocusOut(event: FocusEvent): void
		{
			const nextFocus = event.relatedTarget;
			// On iOS a tap does not focus the element it lands on, so `relatedTarget` is null and
			// closing here would race the trigger's own click and reopen the popup. Taps outside are
			// the caller's business (its outside-click listener); this branch is Tab only.
			if (!(nextFocus instanceof HTMLElement))
			{
				return;
			}

			// A press on what takes no focus inside the popup - the text of "All events" - hands the
			// focus to the nearest focusable ancestor, the panel. That is not leaving the filter, and
			// closing here would take the row away before its click lands. Tab never goes there.
			if (this.$el instanceof HTMLElement && nextFocus.contains(this.$el))
			{
				return;
			}

			// The trigger is a sibling of this popup, not a part of it, so focus landing on it reads as
			// "focus left" — and closing here would race the trigger's own click, which then reopens
			// what was just closed. Focus anywhere inside the anchor the popup lives in still counts
			// as being in the filter.
			const anchor = this.$el instanceof HTMLElement ? this.$el.parentElement : null;
			const scope = anchor instanceof HTMLElement ? anchor : this.$el;

			if (scope instanceof HTMLElement && !scope.contains(nextFocus))
			{
				this.$emit('close', { refocusTrigger: false });
			}
		},
	},
	// language=Vue
	template: `
		<div
			class="note-event-filter-popup"
			role="group"
			:aria-label="messages.historyFilterTitle"
			data-testid="kb-change-history-web-event-filter-menu"
			@keydown="handleKeydown"
			@focusout="handleFocusOut"
		>
			<div
				class="note-event-filter-popup__reset"
				data-testid="kb-change-history-web-event-filter-reset-row"
				@click="$emit('reset')"
			>
				<RadioButton
					:group="resetGroup"
					:model-value="isResetSelected"
					:size="RadioButtonSize.Sm"
					:aria-labelledby="resetLabelId"
					data-testid="kb-change-history-web-event-filter-reset"
					@update:modelValue="$emit('reset')"
				/>
				<TextSm :id="resetLabelId" data-testid="kb-change-history-web-event-filter-reset-label">
					{{ messages.historyFilterAllEvents }}
				</TextSm>
			</div>
			<div
				class="note-event-filter-popup__divider"
				data-testid="kb-change-history-web-event-filter-divider"
			></div>
			<div class="note-event-filter-popup__chips" data-testid="kb-change-history-web-event-filter-chips">
				<Chip
					v-for="(option, index) in options"
					:key="option.type"
					class="note-event-filter-popup__chip"
					role="button"
					:text="option.label"
					:size="ChipSize.Sm"
					:design="isSelected(option.type) ? ChipDesign.Filled : ChipDesign.Outline"
					:aria-pressed="isSelected(option.type) ? 'true' : 'false'"
					:data-testid="'kb-change-history-web-event-chip-' + index"
					rounded
					@click="$emit('toggle', option.type)"
				/>
			</div>
		</div>
	`,
};
