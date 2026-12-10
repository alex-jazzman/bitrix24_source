import { type Switcher } from 'ui.switcher';
import { type ButtonOptionsBase } from '../button/button-options';
import type ButtonTag from '../button/button-tag';
import { type ButtonTagValue } from '../button/button-tag';
import { type SplitSubButtonOptions } from './split-sub-button-options';
import { type SplitSubButtonTypeValue } from './split-sub-button-type';
import { type SplitButtonStateValue } from './split-button-state';
import type SplitButton from './split-button';

export type ButtonNativeSwitcherOptions = NonNullable<ConstructorParameters<typeof Switcher>[0]>;

export type SplitButtonSwitcherButtonOptions = Omit<ButtonNativeSwitcherOptions, 'useAirDesign' | 'size'>;
// SplitButton overwrites the type and owner of a part, and a part inside SplitButton is never an input.
type SplitButtonSlotOptions<THandler> = Omit<
	SplitSubButtonOptions<THandler>, 'baseClass' | 'buttonType' | 'splitButton' | 'tag'
> & {
	tag?: Exclude<ButtonTagValue, typeof ButtonTag.INPUT | typeof ButtonTag.SUBMIT>;
};
export type SplitButtonOptions<THandler = never> = Omit<
	ButtonOptionsBase<SplitButtonStateValue, SplitButton, THandler>, 'tag' | 'round' | 'baseClass'
> & {
	// A part always gets its own base class, the main part gets the style of SplitButton,
	// and a menu part throws on a text caption.
	mainButton?: Omit<SplitButtonSlotOptions<THandler>, 'style' | 'useAirDesign'>;
	menuButton?: Omit<SplitButtonSlotOptions<THandler>, 'text'>;
	switcher?: SplitButtonSwitcherButtonOptions | true | null;
	menuTarget?: SplitSubButtonTypeValue;
};
// SplitButton itself fills the type and owner of its parts.
type SplitButtonOwnedSlotOptions = Pick<SplitSubButtonOptions, 'buttonType' | 'splitButton'>;
export type NormalizedSplitButtonOptions = SplitButtonOptions & {
	mainButton?: SplitButtonOwnedSlotOptions;
	menuButton?: SplitButtonOwnedSlotOptions;
	tag?: ButtonTagValue;
	baseClass?: string;
};
