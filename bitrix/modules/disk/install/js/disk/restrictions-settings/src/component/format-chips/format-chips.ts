import { Loc } from 'main.core';
import { defineComponent, markRaw, type PropType } from 'ui.vue3';
import { LiveAnnouncer } from 'ui.a11y';
import { Chip, ChipDesign, ChipSize } from 'ui.system.chip.vue';

import { type FormatPolicy } from '../../model/format-policy/format-policy';

import './format-chips.css';

const GLOBAL_PREFIX = 'global';

/**
 * The resulting list of the policy. A chip is the only place a single extension is taken away -
 * by the cross or by Delete on the chip itself: a preset that brought it stays chosen, so it can
 * be brought back.
 *
 * The chip of the design system is a div with no role of its own, and a name on a roleless node is
 * dropped by the browsers, so the roles of a list are given here - the name of the chip holds only
 * with them.
 */
export const FormatChips = defineComponent({
	name: 'DiskRestrictionsSettingsFormatChips',
	components: {
		Chip,
	},
	props: {
		policy: {
			type: Object as PropType<FormatPolicy>,
			required: true,
		},
		// The global rule keeps the test ids of the first version, which the scenarios still look for.
		testIdPrefix: {
			type: String,
			default: GLOBAL_PREFIX,
		},
		idPrefix: {
			type: String,
			default: GLOBAL_PREFIX,
		},
		disabled: {
			type: Boolean,
			default: false,
		},
	},
	setup(): Object
	{
		return { ChipDesign, ChipSize };
	},
	data(): { chipElements: Map<string, HTMLElement> }
	{
		// Nothing on the screen is drawn from it, and a chip is no state to watch.
		return { chipElements: markRaw(new Map<string, HTMLElement>()) };
	},
	computed: {
		listId(): string
		{
			return `disk-restrictions-settings-formats-${this.idPrefix}-chips`;
		},
	},
	methods: {
		testId(name: string): string
		{
			return this.testIdPrefix === GLOBAL_PREFIX
				? `disk-restrictions-formats-${name}`
				: `disk-restrictions-formats-${this.testIdPrefix}-${name}`;
		},
		chipLabel(extension: string): string
		{
			return Loc.getMessage('DISK_RESTRICTIONS_SETTINGS_FORMATS_CHIP_ARIA', {
				'#EXTENSION#': extension,
			}) ?? '';
		},
		/**
		 * The cross of the design system answers the mouse alone, so the keyboard takes the
		 * extension away by Delete or Backspace on the chip.
		 */
		handleKeydown(extension: string, event: KeyboardEvent): void
		{
			if (this.disabled || (event.key !== 'Delete' && event.key !== 'Backspace'))
			{
				return;
			}

			event.preventDefault();
			this.handleClear(extension);
		},
		handleClear(extension: string): void
		{
			const heldFocus = this.holdsFocus(extension);
			const successor = this.successorOf(extension);

			this.policy.removeExtension(extension);

			LiveAnnouncer.announce(Loc.getMessage('DISK_RESTRICTIONS_SETTINGS_FORMATS_REMOVED_ANNOUNCE', {
				'#ITEM#': extension,
			}) ?? '');

			if (heldFocus && successor !== null)
			{
				this.moveFocusTo(successor);
			}
		},
		/**
		 * A chip is remembered by the extension it carries, never by its place among the nodes: the
		 * order of the box and the number of nodes a chip is drawn with belong to the design system.
		 */
		rememberChip(extension: string, chip: { $el?: unknown } | null): void
		{
			const element = chip?.$el;
			if (element instanceof HTMLElement)
			{
				this.chipElements.set(extension, element);

				return;
			}

			this.chipElements.delete(extension);
		},
		holdsFocus(extension: string): boolean
		{
			const chip = this.chipElements.get(extension);

			return chip !== undefined && chip.contains(document.activeElement);
		},
		/**
		 * The chip that held the focus goes away with the extension, and the focus would fall out
		 * of the list altogether: it is taken over by the chip that follows, or by the one before
		 * when the last chip is the one removed, so the list can be cleared one Delete after another.
		 */
		successorOf(extension: string): string | null
		{
			const index = this.policy.extensions.indexOf(extension);
			if (index < 0)
			{
				return null;
			}

			return this.policy.extensions[index + 1] ?? this.policy.extensions[index - 1] ?? null;
		},
		moveFocusTo(extension: string): void
		{
			void this.$nextTick(() => {
				this.chipElements.get(extension)?.focus();
			});
		},
	},
	template: `
		<div
			class="disk-restrictions-settings-format-chips"
			:class="{ '--empty': policy.extensions.length === 0 }"
			:id="listId"
			role="list"
			:data-testid="testId('chips-box')"
		>
			<Chip
				v-for="extension in policy.extensions"
				:key="extension"
				:ref="(chip) => rememberChip(extension, chip)"
				:text="extension"
				:design="disabled ? ChipDesign.Disabled : ChipDesign.Tinted"
				:size="ChipSize.Md"
				:withClear="!disabled"
				role="listitem"
				:aria-label="chipLabel(extension)"
				:data-testid="testId('chip-' + extension)"
				@clear="handleClear(extension)"
				@keydown="handleKeydown(extension, $event)"
			/>
		</div>
	`,
});
