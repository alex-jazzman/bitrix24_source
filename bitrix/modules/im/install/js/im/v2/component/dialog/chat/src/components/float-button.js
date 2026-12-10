import { CounterManager } from 'im.v2.lib.counter';

export const FloatButtonColor = Object.freeze({
	accent: 'accent',
	alert: 'alert',
	success: 'success',
});

export const FloatButtonIcon = Object.freeze({
	chevronDown: 'chevron-down',
	heart: 'heart',
	atSymbol: 'at-symbol',
	comment: 'comment',
});

// @vue/component
export const FloatButton = {
	name: 'FloatButton',
	props:
	{
		counter: {
			type: Number,
			default: 0,
		},
		color: {
			type: String,
			required: false,
			default: FloatButtonColor.accent,
			validator: (value) => {
				return Object.values(FloatButtonColor).includes(value);
			},
		},
		icon: {
			type: String,
			required: true,
			validator: (value) => {
				return Object.values(FloatButtonIcon).includes(value);
			},
		},
		// Only a name makes the button native: a Tab stop a screen reader cannot name is worse than none.
		ariaLabel: {
			type: String,
			default: null,
		},
	},
	computed:
	{
		isNativeButton(): boolean
		{
			return Boolean(this.ariaLabel);
		},
		// The glyph and the counter are decoration beside the name: left in the tree of a named button,
		// they would only be read out after it as a bare number.
		decorationHidden(): ?boolean
		{
			return this.isNativeButton ? true : null;
		},
		buttonClassname(): string[]
		{
			return [
				'bx-im-dialog-chat__float-button',
				`--color-${this.color}`,
				`--icon-${this.icon}`,
			];
		},
		formattedCounter(): string
		{
			if (this.counter === 0)
			{
				return '';
			}

			return CounterManager.formatCounter(this.counter);
		},
	},
	// Explicit tabindex: without full keyboard access in the OS, WebKit skips a bare button on Tab.
	template: `
		<component
			:is="isNativeButton ? 'button' : 'div'"
			:class="buttonClassname"
			:type="isNativeButton ? 'button' : null"
			:tabindex="isNativeButton ? 0 : null"
			:aria-label="ariaLabel"
		>
			<span class="bx-im-dialog-chat__float-button_icon" :aria-hidden="decorationHidden"></span>
			<span v-if="counter" class="bx-im-dialog-chat__float-button_counter" :aria-hidden="decorationHidden">
				{{ formattedCounter }}
			</span>
		</component>
	`,
};
