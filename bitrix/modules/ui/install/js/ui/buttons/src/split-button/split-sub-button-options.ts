import { type BaseButtonOptions } from '../base-button-options';
import { type AirButtonStyleValue } from '../button/air-button-style';
import type SplitButton from './split-button';
import type SplitSubButton from './split-sub-button';
import { type ButtonNativeSwitcherOptions } from './split-button-options';
import { type SplitSubButtonTypeValue } from './split-sub-button-type';

export type SplitSubButtonOptions<THandler = never> = BaseButtonOptions<SplitSubButton, THandler> & {
	buttonType?: SplitSubButtonTypeValue;
	splitButton?: SplitButton;
	switcherOptions?: ButtonNativeSwitcherOptions | true;
	style?: AirButtonStyleValue;
};
