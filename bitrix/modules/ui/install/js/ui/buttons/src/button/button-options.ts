import { type Menu, type MenuItem, type Popup } from 'main.popup';
import { type CounterOptions } from 'ui.cnt';
import {
	type Actions,
	type Animated,
	type ContactCenter,
	type CRM,
	type Disk,
	type DiskCompact,
	type Editor,
	type Main,
	type Outline,
	type SmallOutline,
	type Social,
	type Solid,
	type Special,
} from 'ui.icon-set.api.core';

import type Button from './button';
import { type BaseButtonOptions } from '../base-button-options';
import { type ButtonColorValue } from './button-color';
import { type ButtonIconValue } from './button-icon';
import { type ButtonIconPositionValue } from './button-icon-position';
import { type ButtonStateValue } from './button-state';
import { type AirButtonStyleValue } from './air-button-style';

type ButtonObjectConstructorOptions<T> = T extends {
	new (...args: infer A): object;
	new (...args: infer B): object;
} ? Extract<NonNullable<A[0] | B[0]>, object> : never;

type ButtonNativeMenuOptions = ButtonObjectConstructorOptions<typeof Menu>;
type ButtonNativePopupOptions = ButtonObjectConstructorOptions<typeof Popup>;
type ButtonNativeMenuItemOptions = ConstructorParameters<typeof MenuItem>[0];

// Names that Icon from ui.icon-set.api.core accepts: setIcon() renders them with it.
type IconSetValue<T> = T[keyof T];
type ButtonIconSetValue = IconSetValue<typeof Actions> | IconSetValue<typeof Animated>
	| IconSetValue<typeof ContactCenter> | IconSetValue<typeof CRM> | IconSetValue<typeof Disk>
	| IconSetValue<typeof DiskCompact> | IconSetValue<typeof Editor> | IconSetValue<typeof Main>
	| IconSetValue<typeof Outline> | IconSetValue<typeof SmallOutline> | IconSetValue<typeof Social>
	| IconSetValue<typeof Solid> | IconSetValue<typeof Special>;

// Menu items come from markup and PHP payloads too, where counter style, color and size are plain strings
type SystemMenuCounterOptions = Omit<CounterOptions, 'style' | 'color' | 'secondaryColor' | 'size'> & {
	style?: string;
	color?: string;
	secondaryColor?: string;
	size?: string;
};

// THandler is SerializedHandler only for the PHP payload that ButtonManager converts:
// main.popup ignores a non-function onclick and throws on a non-function listener in events.
export type LegacyMenuItemOptions<THandler = never> = Omit<
	ButtonNativeMenuItemOptions,
	'onclick' | 'events' | 'items'
> & {
	onclick?: ButtonNativeMenuItemOptions['onclick'] | THandler | null;
	events?: Record<string, ((event: Event) => unknown) | THandler>;
	items?: LegacyMenuItemOptions<THandler>[];
};
export type LegacyMenuOptions<THandler = never> = Omit<ButtonNativeMenuOptions, 'items' | 'animation'> & {
	items?: LegacyMenuItemOptions<THandler>[];
	animation?: ButtonNativeMenuOptions['animation'] | null;
};
export type SystemMenuSection = {
	code?: string;
	title?: string;
	design?: 'default' | 'accent';
	[option: string]: unknown;
};
// THandler is SerializedHandler only for the PHP payload that ButtonManager converts:
// at runtime ui.system.menu calls these callbacks as functions.
export type SystemMenuExtraIcon<THandler = never> = {
	icon?: string;
	onClick?: ((this: SystemMenuExtraIcon) => unknown) | THandler | null;
	isSelected?: boolean;
	[option: string]: unknown;
};
export type SystemMenuItem<THandler = never> = {
	id?: string;
	title?: string;
	subtitle?: string;
	design?: 'default' | 'accent-1' | 'accent-2' | 'alert' | 'copilot' | 'disabled' | 'bitrix-gpt';
	sectionCode?: string;
	dataset?: Record<string, string | number | null>;
	icon?: string;
	badgeText?: { title?: string; color?: string };
	counter?: SystemMenuCounterOptions;
	extraIcon?: SystemMenuExtraIcon<THandler>;
	subMenu?: SystemMenuOptions<THandler>;
	uiButtonOptions?: Omit<ButtonOptionsBase<ButtonStateValue, Button, THandler>, 'systemMenu' | 'menu'> & {
		systemMenu?: SystemMenuOptions<THandler> | false;
		menu?: LegacyMenuOptions<THandler> | false;
	};
	isSelected?: boolean;
	isLocked?: boolean;
	disabled?: boolean;
	closeOnSubItemClick?: boolean;
	svg?: SVGElement;
	onClick?: ((this: SystemMenuItem) => unknown) | THandler | null;
	[option: string]: unknown;
};
export type SystemMenuRichHeader<THandler = never> = {
	design?: 'default' | 'copilot';
	title?: string;
	subtitle?: string;
	icon?: string;
	onClick?: ((this: HTMLElement, event: Event) => unknown) | THandler | null;
	[option: string]: unknown;
};
/**
 * Native ui.system.menu options, described structurally: ui.system.menu depends on ui.buttons, so its types
 * cannot be imported. ui.system.menu is the source of truth for the listed fields, the rest are passed to it as is.
 * The bindElement option is not supported: the menu is always bound to the button element.
 */
export type SystemMenuOptions<THandler = never> = Omit<ButtonNativePopupOptions, 'events' | 'bindElement'> & {
	items: SystemMenuItem<THandler>[];
	sections?: SystemMenuSection[];
	richHeader?: SystemMenuRichHeader<THandler>;
	closeOnItemClick?: boolean;
	events?: {
		onClose?: (() => unknown) | THandler | null;
		onDestroy?: (() => unknown) | THandler | null;
		[event: string]: unknown;
	};
	[option: string]: unknown;
};
export type SystemMenuInstance = {
	getOptions(): SystemMenuOptions;
	getPopup(): Popup | null;
	getPopupContainer(): HTMLElement | null;
	show(bindElement: HTMLElement, options?: { viaKeyboard?: boolean }): void;
	updateItems(items: SystemMenuItem[]): void;
	adjustPositionTree(): void;
	close(): void;
	destroy(): void;
};
export type SystemMenuConstructor = new (options: SystemMenuOptions) => SystemMenuInstance;
export type ButtonOptionsBase<TState, TButton, THandler = never> = BaseButtonOptions<TButton, THandler> & {
	color?: ButtonColorValue | null;
	icon?: ButtonIconValue | ButtonIconSetValue;
	// Consumers pass '' for "no collapsed icon"; the constructor ignores it.
	collapsedIcon?: ButtonIconValue | '';
	state?: TState | null;
	id?: string | null;
	menu?: LegacyMenuOptions<THandler> | false;
	systemMenu?: SystemMenuOptions<THandler> | false;
	context?: unknown;
	noCaps?: boolean;
	round?: boolean;
	dropdown?: boolean;
	dependOnTheme?: boolean;
	/** Use only with the useAirDesign: true option. */
	style?: AirButtonStyleValue;
	wide?: boolean;
	/** Use only with the useAirDesign: true option. */
	iconPosition?: ButtonIconPositionValue;
	/** Use only with the useAirDesign: true option. */
	removeLeftCorners?: boolean;
	/** Use only with the useAirDesign: true option. */
	removeRightCorners?: boolean;
};
export type ButtonOptions = ButtonOptionsBase<ButtonStateValue, Button>;
