import { CounterColor as ButtonCounterColor, CounterSize as ButtonCounterSize, CounterStyle as ButtonCounterStyle } from 'ui.cnt';
import 'ui.icon-set.main';
import 'ui.icon-set.outline';

import BaseButton from './base-button';
import { type BaseButtonOptions } from './base-button-options';
import { ButtonCounter, type ButtonCounterOptions } from './button-counter';
import ButtonManager from './button-manager';
import AirButtonStyle from './button/air-button-style';
import Button from './button/button';
import ButtonColor from './button/button-color';
import ButtonIcon from './button/button-icon';
import ButtonIconPosition from './button/button-icon-position';
import { type ButtonOptions, type SystemMenuOptions } from './button/button-options';
import ButtonSize from './button/button-size';
import ButtonState from './button/button-state';
import ButtonStyle from './button/button-style';
import ButtonTag from './button/button-tag';
import AddButton from './button/presets/add-button';
import ApplyButton from './button/presets/apply-button';
import CancelButton from './button/presets/cancel-button';
import CloseButton from './button/presets/close-button';
import CreateButton from './button/presets/create-button';
import SaveButton from './button/presets/save-button';
import SendButton from './button/presets/send-button';
import SettingsButton from './button/presets/settings-button';
import IButton from './ibutton';
import AddSplitButton from './split-button/presets/add-split-button';
import ApplySplitButton from './split-button/presets/apply-split-button';
import CancelSplitButton from './split-button/presets/cancel-split-button';
import CloseSplitButton from './split-button/presets/close-split-button';
import CreateSplitButton from './split-button/presets/create-split-button';
import SaveSplitButton from './split-button/presets/save-split-button';
import SendSplitButton from './split-button/presets/send-split-button';
import SplitButton from './split-button/split-button';
import { type SplitButtonOptions } from './split-button/split-button-options';
import SplitButtonState from './split-button/split-button-state';
import SplitSubButton from './split-button/split-sub-button';
import { type SplitSubButtonOptions } from './split-button/split-sub-button-options';
import SplitSubButtonType from './split-button/split-sub-button-type';

// import './ui.buttons.css';
// import './ui.air-buttons.css';

export type {
	BaseButtonOptions,
	ButtonOptions,
	SystemMenuOptions,
	SplitButtonOptions,
	SplitSubButtonOptions,
	ButtonCounterOptions,
};

export {
	IButton,
	BaseButton,
	Button,
	SplitButton,
	SplitSubButton,
	ButtonManager,
	ButtonIcon,
	ButtonIconPosition,
	ButtonSize,
	ButtonState,
	ButtonColor,
	ButtonStyle,
	AirButtonStyle,
	ButtonTag,
	SplitButtonState,
	SplitSubButtonType,
	AddButton,
	ApplyButton,
	CancelButton,
	CloseButton,
	CreateButton,
	SaveButton,
	SendButton,
	SettingsButton,
	AddSplitButton,
	ApplySplitButton,
	CancelSplitButton,
	CloseSplitButton,
	CreateSplitButton,
	SaveSplitButton,
	SendSplitButton,
	ButtonCounter,
	ButtonCounterColor,
	ButtonCounterSize,
	ButtonCounterStyle,
};

export type { ButtonSizeValue } from './button/button-size';
export type { ButtonTagValue } from './button/button-tag';
export type { ButtonColorValue } from './button/button-color';
export type { ButtonIconValue } from './button/button-icon';
export type { ButtonIconPositionValue } from './button/button-icon-position';
export type { ButtonStyleValue } from './button/button-style';
export type { AirButtonStyleValue } from './button/air-button-style';
export type { ButtonStateValue } from './button/button-state';
export type { SplitButtonStateValue } from './split-button/split-button-state';
export type { SplitSubButtonTypeValue } from './split-button/split-sub-button-type';
export type {
	SystemMenuItem,
	SystemMenuSection,
	SystemMenuRichHeader,
	SystemMenuInstance,
	SystemMenuConstructor,
} from './button/button-options';
export type { SerializedHandler } from './base-button-options';
export type { SerializedButtonOptions, SerializedMenuOptions } from './button-manager';
