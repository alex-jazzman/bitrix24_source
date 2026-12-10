import { BIcon, Solid } from 'ui.icon-set.api.vue';
import 'ui.icon-set.solid';
import { HeadlineXs, Text2Xs } from 'ui.system.typography.vue';

import './dropdown-menu-option.css';

// Matches --editor-chart-menu-option-mark-size: the glyph takes the whole slot of the ring.
const CHECK_ICON_SIZE = 24;

// @vue/component
export const DropdownMenuOption = {
	name: 'DropdownMenuOption',
	components:
	{
		BIcon,
		HeadlineXs,
		Text2Xs,
	},
	props:
	{
		title:
		{
			type: String,
			default: '',
		},
		description:
		{
			type: String,
			default: '',
		},
		isActive:
		{
			type: Boolean,
			default: false,
		},
		// The item runs an operation of its own and waits for it: the state belongs to the control
		// the keyboard stands on, not to the row around it.
		busy: {
			type: Boolean,
			default: false,
		},
		// The item switches a state on and off instead of running an operation: such a control tells
		// that state itself, while an item that acts can only point at the state in force.
		toggle: {
			type: Boolean,
			default: false,
		},
		// The operation of the item is refused for now. Told in ARIA and not by the disabled attribute on
		// purpose: a disabled control leaves the Tab order, and the keyboard would then meet an item that
		// silently disappears from the menu it is walking. Announced as unavailable, it stays reachable.
		disabled: {
			type: Boolean,
			default: false,
		},
	},
	setup(): Object
	{
		return {
			Solid,
			CHECK_ICON_SIZE,
		};
	},
	computed:
	{
		// The row answers a click, so it is a control and is reached by Tab as one. An item that
		// answers nothing stays plain text: a button that does nothing only wastes a stop of Tab.
		isAction(): boolean
		{
			return Boolean(this.$attrs.onClick);
		},
		// A refusal only an assistive technology hears is a refusal the eye is not told about, so the
		// same answer drives the drawing of the row.
		isDisabled(): boolean
		{
			return this.disabled && this.isAction;
		},
		// The mark of the row is a border and a check, so the state travels in ARIA as well:
		// pressed for a switch, current for an item the state in force belongs to.
		ariaPressed(): ?string
		{
			if (!this.toggle || !this.isAction)
			{
				return null;
			}

			return this.isActive ? 'true' : 'false';
		},
		ariaCurrent(): ?string
		{
			return !this.toggle && this.isActive ? 'true' : null;
		},
	},
	methods:
	{
		// The click handler of the item is bound by its owner and lands on the row around the control, so
		// the refusal is enforced on the way down: stopping the event here is what keeps a refused item from
		// running the operation of a click that a pointer or the keyboard still delivers. The footer stands
		// in the same row outside the control, so it refuses the same way.
		handleClickCapture(event: MouseEvent): void
		{
			if (!this.disabled)
			{
				return;
			}

			event.preventDefault();
			event.stopPropagation();
		},
	},
	// The footer stands inside the card but outside its control: what it holds has controls of its own,
	// and a control nested into a button is neither reachable by the keyboard nor valid markup.
	template: `
		<li
			class="editor-chart-dropdown-menu-option"
			:class="{ '--selected': isActive, '--disabled': isDisabled, '--with-footer': Boolean($slots.footer) }"
		>
			<component
				:is="isAction ? 'button' : 'div'"
				:type="isAction ? 'button' : null"
				class="editor-chart-dropdown-menu-option__control"
				:aria-busy="busy ? 'true' : null"
				:aria-disabled="isDisabled ? 'true' : null"
				:aria-pressed="ariaPressed"
				:aria-current="ariaCurrent"
				@click.capture="handleClickCapture"
			>
				<span class="editor-chart-dropdown-menu-option__icon">
					<slot name="icon"/>
				</span>
				<span class="editor-chart-dropdown-menu-option__content">
					<HeadlineXs tag="span" class="editor-chart-dropdown-menu-option__title">
						{{ title }}
					</HeadlineXs>
					<Text2Xs class="editor-chart-dropdown-menu-option__description">
						{{ description }}
					</Text2Xs>
				</span>
				<span
					class="editor-chart-dropdown-menu-option__mark"
					:class="{ '--selected': isActive }"
				>
					<BIcon
						v-if="isActive"
						class="editor-chart-dropdown-menu-option__check"
						:name="Solid.CIRCLE_CHECK"
						:size="CHECK_ICON_SIZE"
						color="var(--ui-color-accent-extra-darkblue)"
						aria-hidden="true"
					/>
				</span>
			</component>
			<span
				v-if="$slots.footer"
				class="editor-chart-dropdown-menu-option__footer"
				@click.capture="handleClickCapture"
			>
				<slot name="footer"/>
			</span>
		</li>
	`,
};
