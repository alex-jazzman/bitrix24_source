import { Type, Dom } from 'main.core';
import {
	Button as UIButton,
	ButtonColor,
	ButtonSize,
	ButtonState,
	ButtonIcon,
	ButtonIconPosition,
	AirButtonStyle,
	ButtonCounterColor,
	ButtonCounterStyle,
	ButtonTag,
	type AirButtonStyleValue,
	type ButtonIconValue,
	type ButtonSizeValue,
	type ButtonStateValue,
	type ButtonTagValue,
} from 'ui.buttons';
import { Set as IconSet, Outline } from 'ui.icon-set.api.core';
import { defineComponent, markRaw, type PropType } from 'ui.vue3';

type ButtonData = {
	isMounted: boolean;
};

const allIcons = new Set<unknown>([ButtonIcon, IconSet, Outline].flatMap((it) => Object.values(it)));
const iconValidator = (val: unknown): boolean => Type.isNil(val) || allIcons.has(val);

type StateProps = {
	loading: boolean;
	disabled: boolean;
	state?: ButtonStateValue | null;
};

// Waiting, disabled and the state prop share one state slot of ui.buttons. The slot is derived from all three
// at once, so props changed in one update give the same button whatever order their watchers run in.
const applyState = (button: UIButton, { loading, disabled, state }: StateProps): void => {
	if (loading)
	{
		button.setWaiting(true);

		return;
	}

	button.setWaiting(false);
	// A bare Boolean prop bound to undefined stays undefined, and setDisabled() takes undefined for true.
	button.setDisabled(Boolean(disabled));

	if (!disabled)
	{
		button.setState(state ?? null);
	}
};

type IconProps = {
	leftIcon: string | null;
	rightIcon: string | null;
	collapsedIcon: string | null;
};

// The left, the right and the collapsed icon share the slots of ui.buttons: one class for a ButtonIcon and one node
// for an icon of ui.icon-set. The slots are cleared and filled in the order of a new button, so icons changed after
// mount give the same button as a fresh mount.
const applyIcons = (button: UIButton, { leftIcon, rightIcon, collapsedIcon }: IconProps): void => {
	button.setCollapsedIcon(null);
	button.setIcon(null, ButtonIconPosition.LEFT);
	button.setIcon(null, ButtonIconPosition.RIGHT);

	if (collapsedIcon)
	{
		// ui.buttons draws a collapsed icon from ButtonIcon only: an icon of ui.icon-set leaves a plain square.
		button.setCollapsedIcon(collapsedIcon as ButtonIconValue);
	}

	if (leftIcon)
	{
		button.setIcon(leftIcon, ButtonIconPosition.LEFT);
	}

	if (rightIcon)
	{
		button.setIcon(rightIcon, ButtonIconPosition.RIGHT);
	}
};

// @vue/component
export const Button = defineComponent({
	name: 'UiButton',
	props: {
		id: {
			type: String,
			default: '',
		},
		idKey: {
			type: String,
			default: '',
		},
		class: {
			type: String as PropType<string | undefined>,
			default: undefined,
		},
		text: {
			type: String,
			default: '',
		},
		link: {
			type: String,
			default: '',
		},
		tag: {
			// The values of ButtonTag are numbers; the string type is there for the empty default only.
			type: [String, Number] as PropType<ButtonTagValue | ''>,
			default: '',
			validator(val: unknown): boolean
			{
				return val === '' || (Object.values(ButtonTag) as unknown[]).includes(val);
			},
		},
		size: {
			type: String as PropType<ButtonSizeValue | null | undefined>,
			default: undefined,
			validator(val: unknown): boolean
			{
				return Type.isNil(val) || (Object.values(ButtonSize) as unknown[]).includes(val);
			},
		},
		state: {
			type: String as PropType<ButtonStateValue | null | undefined>,
			default: undefined,
			validator(val: unknown): boolean
			{
				return Type.isNil(val) || (Object.values(ButtonState) as unknown[]).includes(val);
			},
		},
		style: {
			type: String as PropType<AirButtonStyleValue | null>,
			required: false,
			default: null,
			validator(val: unknown): boolean
			{
				return Type.isNil(val) || (Object.values(AirButtonStyle) as unknown[]).includes(val);
			},
		},
		noCaps: {
			type: Boolean,
			default: true,
		},
		disabled: Boolean,
		loading: Boolean,
		dropdown: Boolean,
		wide: Boolean,
		collapsed: Boolean,
		type: {
			type: String,
			required: false,
			default: 'button',
			validator: (type: string): boolean => ['button', 'submit', 'reset'].includes(type),
		},
		dataset: {
			type: Object as PropType<Record<string, string | number | null>>,
			default: () => ({}),
		},
		leftIcon: {
			type: String as PropType<string | null>,
			default: null,
			validator: iconValidator,
		},
		rightIcon: {
			type: String as PropType<string | null>,
			default: null,
			validator: iconValidator,
		},
		collapsedIcon: {
			// Consumers pass icons of ui.icon-set as well (mail.client.compose-form), so the prop keeps taking them,
			// although ui.buttons draws a collapsed icon from ButtonIcon only.
			type: String as PropType<string | null>,
			default: null,
			validator: iconValidator,
		},
		leftCounterColor: {
			type: String as PropType<string | null>,
			required: false,
			default: null,
		},
		rightCounterColor: {
			type: String as PropType<string | null>,
			required: false,
			default: null,
		},
		leftCounterValue: {
			type: Number,
			default: 0,
		},
		rightCounterValue: {
			type: Number,
			default: 0,
		},
		removeLeftCorners: {
			type: Boolean,
			default: false,
		},
		removeRightCorners: {
			type: Boolean,
			default: false,
		},
		shimmer: {
			type: Boolean,
			default: false,
		},
	},
	emits: ['click', 'clickSecondary'],
	setup(props, { emit }): { button: UIButton }
	{
		const button = new UIButton({
			id: props.idKey || props.id,
			className: props.class,
			props: { id: props.id },
			text: props.text,
			link: props.link,
			// ui.buttons falls back to its default tag for any value outside ButtonTag.
			tag: props.tag === '' ? null : props.tag,
			size: props.size,
			useAirDesign: true,
			noCaps: props.noCaps,
			onclick: () => {
				emit('click');
			},
			dataset: props.dataset,
			dropdown: props.dropdown,
			disabled: props.disabled,
			style: props.style ?? undefined,
			wide: props.wide,
			removeLeftCorners: props.removeLeftCorners,
			removeRightCorners: props.removeRightCorners,
			// A disabled button keeps the disabled look: the state prop takes the slot only once disabled is lifted.
			state: props.disabled ? undefined : props.state,
		});

		if (props.collapsed)
		{
			button.setCollapsed(true);
		}

		applyIcons(button, props);

		if (props.leftCounterValue > 0)
		{
			button.setLeftCounter({
				value: props.leftCounterValue,
				style: props.leftCounterColor,
			});
		}

		if (props.rightCounterValue > 0)
		{
			button.setRightCounter({
				value: props.rightCounterValue,
				style: props.rightCounterColor,
			});
		}

		if (props.shimmer)
		{
			button.startShimmer();
		}

		// Watchers do not run for the initial values, so a button mounted with loading already on
		// would never reach setWaiting() — the initial state belongs here, next to the others.
		if (props.loading)
		{
			button.setWaiting(true);
		}

		// Consumers keep the instance from $refs in their reactive state, and a proxy breaks its private fields.
		return { button: markRaw(button) };
	},
	data(): ButtonData
	{
		return {
			isMounted: false,
		};
	},
	watch: {
		text(text): void
		{
			this.button.setText(text);

			if (this.collapsed)
			{
				this.button.setCollapsed(true);
			}
		},
		size(size): void
		{
			// ui.buttons drops the size class on null only; undefined would leave the old one.
			this.button.setSize(size ?? null);
		},
		state(): void
		{
			applyState(this.button, this);
		},
		collapsedIcon(): void
		{
			applyIcons(this.button, this);
		},
		disabled(): void
		{
			applyState(this.button, this);
		},
		loading(): void
		{
			applyState(this.button, this);
		},
		leftIcon(): void
		{
			applyIcons(this.button, this);
		},
		rightIcon(): void
		{
			applyIcons(this.button, this);
		},
		// The same default ui.buttons gives a counter created without a style.
		leftCounterColor(color: string | null): void
		{
			this.button.getLeftCounter()?.setStyle(color ?? ButtonCounterStyle.FILLED_ALERT);
		},
		rightCounterColor(color: string | null): void
		{
			this.button.getRightCounter()?.setStyle(color ?? ButtonCounterStyle.FILLED_ALERT);
		},
		leftCounterValue(value: number): void
		{
			const counter = this.button.getLeftCounter();
			if (value > 0 && counter)
			{
				counter.setValue(value);
			}
			else if (value > 0)
			{
				this.button.setLeftCounter({
					value,
					style: this.leftCounterColor,
				});
			}
			else
			{
				this.button.setLeftCounter(null);
			}
		},
		rightCounterValue(value: number): void
		{
			const counter = this.button.getRightCounter();
			if (value > 0 && counter)
			{
				counter.setValue(value);
			}
			else if (value > 0)
			{
				this.button.setRightCounter({
					value,
					style: this.rightCounterColor,
				});
			}
			else
			{
				this.button.setRightCounter(null);
			}
		},
		wide(wide: boolean): void
		{
			this.button.setWide(wide);
		},
		style(style: AirButtonStyleValue | null): void
		{
			// The same fallback ui.buttons applies to a button created without a style.
			this.button.setStyle(style ?? AirButtonStyle.FILLED);
		},
		dropdown(dropdown: boolean): void
		{
			this.button.setDropdown(dropdown);
		},
		noCaps(noCaps: boolean): void
		{
			this.button.setNoCaps(noCaps);
		},
		collapsed(collapsed: boolean): void
		{
			this.button.setCollapsed(collapsed);
		},
		removeLeftCorners(remove: boolean): void
		{
			this.button.setLeftCorners(remove === false);
		},
		removeRightCorners(remove: boolean): void
		{
			this.button.setRightCorners(remove === false);
		},
		shimmer(shimmer: boolean): void
		{
			if (shimmer)
			{
				this.button.startShimmer();
			}
			else
			{
				this.button.stopShimmer();
			}
		},
		type(type): void
		{
			const container = this.button.getContainer();
			if (container.tagName === 'BUTTON')
			{
				Dom.attr(container, 'type', type);
			}
		},
	},
	mounted(): void
	{
		const button = this.button.render();

		// The type belongs to a <button> only: an input keeps its own, a link or a div takes none. The element is
		// checked, not getTag(): ui.buttons draws a <button> for a tag it has no element of its own for (SPAN).
		if (button.tagName === 'BUTTON')
		{
			Dom.attr(button, 'type', this.type);
		}

		(this.$refs.placeholder as HTMLElement).after(button);

		this.isMounted = true;
	},
	unmounted(): void
	{
		this.button.getContainer().remove();
	},
	// The ref must not be named button: a template ref writes into the setup binding of the same name.
	template: `
		<button v-if="!isMounted" ref="placeholder"/>
	`,
});

export {
	ButtonColor,
	ButtonSize,
	ButtonIcon,
	AirButtonStyle,
	ButtonCounterColor,
	ButtonCounterStyle,
	ButtonState,
	ButtonTag,
};
