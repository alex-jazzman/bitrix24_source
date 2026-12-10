import type BaseButton from './base-button';
import { type ButtonTagValue } from './button/button-tag';
import { type ButtonSizeValue } from './button/button-size';
import { type ButtonCounterOptions } from './button-counter';

export type SerializedHandler = { code?: string; event?: string; handler?: string; context?: string };
// Method syntax keeps handler parameters bivariant: a handler declared for a base button or for a narrower
// event type stays assignable, and every button class stays assignable to BaseButton.
export type ButtonEventHandler<TButton> = {
	bivarianceHack(this: TButton, button: TButton, event: Event): unknown;
}['bivarianceHack'];
export type ButtonClickHandler<TButton> = {
	bivarianceHack(this: TButton, button: TButton, event: MouseEvent): unknown;
}['bivarianceHack'];
export type ButtonProps = Record<string, string | number | boolean | null>;
export type ButtonDataset = Record<string, string | number | null>;

export type BaseButtonOptions<TButton = BaseButton<BaseButtonOptions<never>, never>, THandler = never> = {
	useAirDesign?: boolean;
	tag?: ButtonTagValue | null;
	baseClass?: string;
	text?: string | null;
	props?: ButtonProps;
	counter?: number | string | null;
	/** Use only with the useAirDesign: true option. */
	leftCounter?: ButtonCounterOptions | null;
	/** Use only with the useAirDesign: true option. */
	rightCounter?: ButtonCounterOptions | null;
	link?: string;
	maxWidth?: number;
	className?: string;
	disabled?: boolean;
	onclick?: ButtonClickHandler<TButton> | THandler | null;
	events?: Record<string, ButtonEventHandler<TButton> | THandler | null>;
	dataset?: ButtonDataset;
	buttonNode?: HTMLElement | null;
	textNode?: HTMLElement | null;
	counterNode?: HTMLElement | null;
	size?: ButtonSizeValue | null;
};
