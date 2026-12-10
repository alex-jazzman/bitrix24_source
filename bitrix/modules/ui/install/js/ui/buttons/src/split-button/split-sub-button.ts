import { Dom, Type } from 'main.core';
import { Switcher, SwitcherSize, SwitcherColor, AirSwitcherStyle } from 'ui.switcher';

import BaseButton from '../base-button';
import { type ButtonProps, type ButtonDataset } from '../base-button-options';
import { updateCollapsedTooltip } from '../button/button';
import type SplitButton from './split-button';
import { type ButtonNativeSwitcherOptions } from './split-button-options';
import SplitButtonState, { type SplitButtonStateValue } from './split-button-state';
import { type SplitSubButtonOptions } from './split-sub-button-options';
import SplitSubButtonType, { type SplitSubButtonTypeValue } from './split-sub-button-type';

// A module function: the base constructor calls setDisabled() before private methods of the class are installed.
function isSplitButtonPart(button: SplitSubButton): boolean
{
	const splitButton = button.splitButton;
	if (!splitButton)
	{
		return false;
	}

	return [
		splitButton.getMainButton(),
		splitButton.getMenuButton(),
		splitButton.getSwitcherButton(),
	].includes(button);
}

/**
 * @namespace {BX.UI}
 */
export default class SplitSubButton extends BaseButton<SplitSubButtonOptions>
{
	declare buttonType: SplitSubButtonTypeValue | undefined;
	declare splitButton: SplitButton | undefined;
	declare switcher: Switcher | undefined;

	constructor(options?: SplitSubButtonOptions)
	{
		const buttonOptions = Type.isPlainObject(options) ? options : {};
		buttonOptions.baseClass = buttonOptions.buttonType === SplitSubButtonType.MAIN
			? SplitSubButtonType.MAIN
			: SplitSubButtonType.MENU
		;

		if (buttonOptions.buttonType === SplitSubButtonType.SWITCHER)
		{
			buttonOptions.baseClass += ' --switcher';
		}

		super(buttonOptions);

		if (this.isSwitcherButton())
		{
			const additionalSwitcherOptions = Type.isPlainObject(this.options.switcherOptions)
				? this.options.switcherOptions
				: {}
			;

			this.#initSwitcher({
				...additionalSwitcherOptions,
				size: additionalSwitcherOptions.size,
				useAirDesign: additionalSwitcherOptions.useAirDesign === true,
			});
		}

		if (this.isInputType())
		{
			throw new Error('BX.UI.SplitSubButton: Split button cannot be an input tag.');
		}
	}

	static Type = SplitSubButtonType;

	init(): void
	{
		this.buttonType = this.options.buttonType;
		this.splitButton = this.options.splitButton;

		super.init();
	}

	/**
	 * @public
	 * @return {SplitButton}
	 */
	getSplitButton(): SplitButton
	{
		return this.splitButton as SplitButton;
	}

	/**
	 * @public
	 * @return {boolean}
	 */
	isMainButton(): boolean
	{
		return this.buttonType === SplitSubButtonType.MAIN;
	}

	/**
	 * @public
	 * @return {boolean}
	 */
	isMenuButton(): boolean
	{
		return this.buttonType === SplitSubButtonType.MENU;
	}

	isSwitcherButton(): boolean
	{
		return this.buttonType === SplitSubButtonType.SWITCHER;
	}

	setText(text?: string | null): this
	{
		if (Type.isString(text) && this.isMenuButton())
		{
			throw new Error('BX.UI.SplitButton: a menu button doesn\'t support a text caption.');
		}

		super.setText(text);
		if (this.isMainButton() && this.splitButton)
		{
			updateCollapsedTooltip(this.splitButton);
		}

		return this;
	}

	setProps(props?: ButtonProps): this
	{
		super.setProps(props);
		if (this.isMainButton() && this.splitButton)
		{
			updateCollapsedTooltip(this.splitButton);
		}

		return this;
	}

	setDataSet(props?: ButtonDataset): this
	{
		super.setDataSet(props);
		if (this.isMainButton() && this.splitButton)
		{
			updateCollapsedTooltip(this.splitButton);
		}

		return this;
	}

	#renderSwitcher(container: HTMLElement): void
	{
		Dom.clean(container);

		return this.switcher?.renderTo(container);
	}

	#initSwitcher(switcherOptions: ButtonNativeSwitcherOptions = {}): void
	{
		if (switcherOptions.node)
		{
			this.switcher = new Switcher({
				node: switcherOptions.node,
				checked: Dom.hasClass(switcherOptions.node, Switcher.classNameOff) === false,
			});

			return;
		}

		this.switcher = new Switcher({
			size: SwitcherSize.medium,
			color: SwitcherColor.green,
			style: AirSwitcherStyle.FILLED,
			...switcherOptions,
		});

		this.#renderSwitcher(this.getContainer());

		Dom.attr(this.getContainer(), 'tabindex', -1);
	}

	getContainer(): HTMLElement
	{
		const container = super.getContainer();

		if (this.isSwitcherButton())
		{
			Dom.attr(this.button, 'tabindex', -1);
		}

		return container;
	}

	getSwitcher(): Switcher | undefined
	{
		return this.switcher;
	}

	/**
	 * @public
	 * @param {boolean} [flag=true]
	 * @return {this}
	 */
	setActive(flag?: boolean): this
	{
		this.toggleState(
			flag,
			SplitButtonState.ACTIVE,
			SplitButtonState.MAIN_ACTIVE,
			SplitButtonState.MENU_ACTIVE,
		);

		return this;
	}

	/**
	 * @public
	 * @return {boolean}
	 */
	isActive(): boolean
	{
		if (!this.splitButton)
		{
			return Dom.hasClass(this.getContainer(), SplitButtonState.ACTIVE);
		}

		const state = this.splitButton.getState();
		if (state === SplitButtonState.ACTIVE)
		{
			return true;
		}

		if (this.isMainButton())
		{
			return state === SplitButtonState.MAIN_ACTIVE;
		}

		return state === SplitButtonState.MENU_ACTIVE;
	}

	/**
	 * @public
	 * @param {boolean} [flag=true]
	 * @return {this}
	 */
	setDisabled(flag: boolean = true): this
	{
		// The base constructor applies the disabled option while SplitButton.init() is still creating its parts,
		// and the split button cannot render its container yet.
		if (isSplitButtonPart(this))
		{
			this.toggleState(
				flag,
				SplitButtonState.DISABLED,
				SplitButtonState.MAIN_DISABLED,
				SplitButtonState.MENU_DISABLED,
			);
		}

		this.getSwitcher()?.disable(flag);

		super.setDisabled(flag);

		if (this.isSwitcherButton())
		{
			Dom.attr(this.getContainer(), 'tabindex', -1);
		}

		return this;
	}

	/**
	 * @public
	 * @param {boolean} flag
	 * @return {this}
	 */
	setHovered(flag?: boolean): this
	{
		this.toggleState(
			flag,
			SplitButtonState.HOVER,
			SplitButtonState.MAIN_HOVER,
			SplitButtonState.MENU_HOVER,
		);

		return this;
	}

	/**
	 * @public
	 * @return {boolean}
	 */
	isHovered(): boolean
	{
		if (!this.splitButton)
		{
			return Dom.hasClass(this.getContainer(), SplitButtonState.HOVER);
		}

		const state = this.splitButton.getState();
		if (state === SplitButtonState.HOVER)
		{
			return true;
		}

		if (this.isMainButton())
		{
			return state === SplitButtonState.MAIN_HOVER;
		}

		return state === SplitButtonState.MENU_HOVER;
	}

	/**
	 * @private
	 * @param flag
	 * @param globalState
	 * @param mainState
	 * @param menuState
	 */
	toggleState(
		flag: boolean | undefined,
		globalState: SplitButtonStateValue,
		mainState: SplitButtonStateValue,
		menuState: SplitButtonStateValue,
	)
	{
		if (!this.splitButton)
		{
			Dom.toggleClass(this.getContainer(), globalState, flag !== false);

			return;
		}

		const state = this.splitButton.getState();
		if (flag === false)
		{
			if (state === globalState)
			{
				this.splitButton.setState(this.isMainButton() ? menuState : mainState);
			}
			else
			{
				this.splitButton.setState(null);
			}
		}
		else if (state === mainState && this.isMenuButton())
		{
			this.splitButton.setState(globalState);
		}
		else if (state === menuState && this.isMainButton())
		{
			this.splitButton.setState(globalState);
		}
		else if (state !== globalState)
		{
			this.splitButton.setState(this.isMainButton() ? mainState : menuState);
		}
	}
}
