import {
	Button as UIButton,
	AirButtonStyle,
	ButtonColor,
	ButtonSize,
	ButtonState,
	ButtonStyle,
	ButtonIcon,
} from 'ui.buttons';
import { Type } from 'main.core';

export const Button = {
	name: 'UiButton',
	emits: ['click'],
	props: {
		text: {
			type: String,
			default: '',
		},
		rightCounter: Object,
		size: String,
		state: {
			type: String,
			default: undefined,
			validator(val): boolean
			{
				return Type.isUndefined(val) || Object.values(ButtonState).includes(val);
			},
		},
		id: String,
		color: String,
		round: Boolean,
		icon: String,
		style: String,
		iconPosition: {
			type: String,
			validator(position: ?string): boolean
			{
				return !position || ['left', 'right'].includes(position);
			},
		},
		useAirDesign: Boolean,
		noCaps: Boolean,
		disabled: Boolean,
		clocking: Boolean,
		waiting: Boolean,
		dataset: Object,
		buttonClass: [String, Array],
		// The real button is built by ui.buttons and replaces the root of this component, so an
		// attribute put on the component lands on its wrapper and never reaches the control that
		// the keyboard and the screen reader work with. These two travel all the way down.
		ariaLabel: String,
		ariaHasPopup: String,
	},
	computed:
	{
		accessibilityProps(): Object
		{
			return {
				...(this.ariaLabel ? { 'aria-label': this.ariaLabel } : {}),
				...(this.ariaHasPopup ? { 'aria-haspopup': this.ariaHasPopup } : {}),
			};
		},
	},
	created(): void
	{
		this.button = new UIButton({
			id: this.id,
			text: this.text,
			size: this.size,
			color: this.color,
			round: this.round,
			icon: this.icon,
			style: this.style,
			iconPosition: this.iconPosition,
			useAirDesign: Boolean(this.useAirDesign),
			noCaps: this.noCaps,
			onclick: () => {
				this.$emit('click');
			},
			dataset: this.dataset,
			props: this.accessibilityProps,
			className: Type.isArray(this.buttonClass) ? this.buttonClass.join(' ') : this.buttonClass,
		});

		if (this.useAirDesign)
		{
			this.button.setAirDesign(true);
		}
	},
	mounted(): void
	{
		const button = this.button?.render();

		const slot = this.$refs.button.firstElementChild;
		if (slot)
		{
			button.append(slot);
		}

		this.$refs.button.replaceWith(button);

		if (this.disabled)
		{
			this.button.setDisabled(this.disabled);
		}
	},
	watch: {
		rightCounter: {
			handler(rightCounterNew): void
			{
				const rightCounterFiltered = rightCounterNew?.value ? rightCounterNew : null;
				this.button?.setRightCounter(rightCounterFiltered);
			},
		},
		text: {
			handler(text): void
			{
				this.button?.setText(text);
			},
		},
		size: {
			handler(size): void
			{
				this.button?.setSize(size);
			},
		},
		color: {
			handler(color): void
			{
				this.button?.setState(color);
			},
		},
		state: {
			handler(state): void
			{
				this.button?.setState(state);
			},
		},
		icon: {
			handler(icon): void
			{
				this.button?.setIcon(icon, this.iconPosition);
			},
		},
		disabled: {
			handler(disabled): void
			{
				this.button?.setDisabled(Boolean(disabled));
			},
			immediate: true,
			flush: 'sync',
		},
		waiting: {
			handler(waiting): void
			{
				if (waiting !== this.button?.isWaiting())
				{
					this.button?.setWaiting(waiting);

					if (!waiting && this.disabled)
					{
						this.button?.setDisabled(true);
					}
				}
			},
			immediate: true,
		},
		style: {
			handler(style): void
			{
				this.button?.setStyle(style);
			},
		},
		clocking: {
			handler(clocking): void
			{
				if (clocking !== this.button?.isClocking())
				{
					this.button?.setClocking(clocking);
				}
			},
			immediate: true,
		},
		dataset: {
			handler(dataset: ?Object, oldDataset: ?Object): void
			{
				const removed = Object.keys(oldDataset ?? {}).filter((key) => !Object.hasOwn(dataset ?? {}, key));

				this.button?.setDataSet({
					...Object.fromEntries(removed.map((key) => [key, null])),
					...dataset,
				});
			},
		},
	},
	template: `
		<span>
			<button ref="button">
				<slot></slot>
			</button>
		</span>
	`,
};

export { AirButtonStyle, ButtonColor, ButtonSize, ButtonStyle, ButtonIcon };
