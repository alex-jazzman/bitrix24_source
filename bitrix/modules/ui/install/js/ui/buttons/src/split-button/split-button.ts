import { Type, Tag } from 'main.core';
import { type ButtonCounterOptions } from '../button-counter';
import { type Switcher } from 'ui.switcher';

import Button from '../button/button';
import { type ButtonOptions } from '../button/button-options';
import SplitSubButton from './split-sub-button';
import SplitButtonState, { type SplitButtonStateValue } from './split-button-state';
import ButtonState from '../button/button-state';
import ButtonSize from '../button/button-size';
import SplitSubButtonType, { type SplitSubButtonTypeValue } from './split-sub-button-type';
import ButtonTag from '../button/button-tag';
import { getSwitcherSizeByButtonSize } from './helpers/get-switcher-size';
import { type SplitButtonOptions, type NormalizedSplitButtonOptions } from './split-button-options';

/**
 * @namespace {BX.UI}
 */
export default class SplitButton extends Button<NormalizedSplitButtonOptions, SplitButtonStateValue, SplitSubButton>
{
	static BASE_CLASS: string = 'ui-btn-split';
	declare mainButton: SplitSubButton;
	declare menuButton: SplitSubButton;
	declare switcherButton: SplitSubButton | undefined;
	declare menuTarget: SplitSubButtonTypeValue;
	#isAdjustingMenuPosition: boolean = false;

	constructor(options?: SplitButtonOptions)
	{
		const buttonOptions: NormalizedSplitButtonOptions = Type.isPlainObject(options) ? options : {};

		if (Type.isStringFilled(buttonOptions.link))
		{
			buttonOptions.mainButton = Type.isPlainObject(buttonOptions.mainButton) ? buttonOptions.mainButton : {};
			buttonOptions.mainButton.link = buttonOptions.link;
			delete buttonOptions.link;
		}

		buttonOptions.tag = ButtonTag.DIV;
		buttonOptions.baseClass = SplitButton.BASE_CLASS;

		super(buttonOptions as ButtonOptions);

		if (Type.isPlainObject(this.options.switcher) && Type.isBoolean(this.options.switcher.disabled))
		{
			this.getSwitcher()?.disable(this.options.switcher.disabled, false);
		}

		const mainDisabled = this.getMainButton().isDisabled();
		const menuDisabled = this.getMenuButton().isDisabled();
		if (Type.isNull(this.getState()) && (mainDisabled || menuDisabled))
		{
			this.setState(
				mainDisabled && menuDisabled
					? SplitButtonState.DISABLED
					: (mainDisabled ? SplitButtonState.MAIN_DISABLED : SplitButtonState.MENU_DISABLED),
			);
		}
	}

	init(): void
	{
		const mainOptions = Type.isPlainObject(this.options.mainButton) ? this.options.mainButton : {};
		const menuOptions = Type.isPlainObject(this.options.menuButton) ? this.options.menuButton : {};
		mainOptions.buttonType = SplitSubButtonType.MAIN;
		mainOptions.splitButton = this;

		menuOptions.buttonType = SplitSubButtonType.MENU;
		menuOptions.splitButton = this;

		this.mainButton = new SplitSubButton({
			...mainOptions,
			useAirDesign: this.options.useAirDesign,
			style: this.options.style,
		});

		this.menuButton = new SplitSubButton(menuOptions);
		this.menuTarget = SplitSubButtonType.MAIN;

		if (this.options.menuTarget === SplitSubButtonType.MENU)
		{
			this.menuTarget = SplitSubButtonType.MENU;
		}

		if (Type.isPlainObject(this.options.switcher) || this.options.switcher === true)
		{
			const addSwitcherOptions = Type.isPlainObject(this.options.switcher) ? this.options.switcher : {};
			const buttonSize = Type.isStringFilled(this.options.size) ? this.options.size : ButtonSize.MEDIUM;

			this.switcherButton = new SplitSubButton({
				buttonType: SplitSubButtonType.SWITCHER,
				splitButton: this,
				switcherOptions: {
					...addSwitcherOptions,
					disabled: this.options.disabled,
					size: getSwitcherSizeByButtonSize(buttonSize),
					useAirDesign: this.options.useAirDesign === true,
				},
			});
		}

		super.init();
	}

	static State = SplitButtonState;

	getContainer(): HTMLElement
	{
		this.button ??= Tag.render`
			<div class="${this.getBaseClass()}">
				${this.getMainButton().getContainer()}
				${(this.getSwitcherButton() ?? this.getMenuButton()).getContainer()}
			</div>
		`;

		return this.button!;
	}

	getMainButton(): SplitSubButton
	{
		return this.mainButton;
	}

	getMenuButton(): SplitSubButton
	{
		return this.menuButton;
	}

	getSwitcherButton(): SplitSubButton | undefined
	{
		return this.switcherButton;
	}

	getSwitcher(): Switcher | undefined
	{
		return this.getSwitcherButton()?.getSwitcher();
	}

	setAirDesign(use: boolean): void
	{
		super.setAirDesign(use);

		this.getSwitcher()?.setAirDesign(use);
	}

	setText(text?: string | null): this
	{
		if (Type.isString(text))
		{
			this.getMainButton().setText(text);
		}

		return this;
	}

	getText(): string
	{
		return this.getMainButton().getText();
	}

	setCounter(counter?: number | string | null): SplitSubButton
	{
		const mainButton = this.getMainButton().setCounter(counter);
		const popup = this.getMenuWindow()?.getPopupWindow();
		if (popup?.isShown() && !this.#isAdjustingMenuPosition)
		{
			this.#isAdjustingMenuPosition = true;
			try
			{
				popup.adjustPosition();
			}
			finally
			{
				this.#isAdjustingMenuPosition = false;
			}
		}

		return mainButton;
	}

	// use only with air buttons
	setLeftCounter(options: ButtonCounterOptions | null): this
	{
		this.getMainButton().setLeftCounter(this.prepareCounterOptions(options));

		return this;
	}

	// use only with air buttons
	setRightCounter(options: ButtonCounterOptions | null): this
	{
		this.getMainButton().setRightCounter(this.prepareCounterOptions(options));

		return this;
	}

	getCounter(): number | string | null
	{
		return this.getMainButton().getCounter();
	}

	setLink(link?: string): SplitSubButton
	{
		return this.getMainButton().setLink(link);
	}

	getLink(): string
	{
		return this.getMainButton().getLink();
	}

	setState(state?: SplitButtonStateValue | null): this
	{
		return this.setProperty('state', state, SplitButtonState);
	}

	setDisabled(disabled: boolean = true): this
	{
		this.setState(disabled ? ButtonState.DISABLED : null);
		this.getMainButton().setDisabled(disabled);
		this.getMenuButton()?.setDisabled(disabled);
		this.getSwitcherButton()?.setDisabled(disabled);

		return this;
	}

	/**
	 * @protected
	 */
	getMenuBindElement(): HTMLElement
	{
		if (this.getMenuTarget() === SplitSubButtonType.MENU)
		{
			return this.getMenuButton().getContainer();
		}

		return this.getContainer();
	}

	/**
	 * @protected
	 */
	handleMenuShow(): void
	{
		this.getMenuButton().setActive(true);
	}

	/**
	 * @protected
	 */
	handleMenuClose(): void
	{
		// a system menu resets only the state it has set itself, a legacy one resets it as it always did
		if (!this.hasSystemMenu() || this.getMenuButton().isActive())
		{
			this.getMenuButton().setActive(false);
		}
	}

	/**
	 * @protected
	 */
	getMenuClickElement(): HTMLElement
	{
		return this.getMenuButton().getContainer();
	}

	getMenuTarget(): SplitSubButtonTypeValue
	{
		return this.menuTarget;
	}

	setDropdown(dropdown: boolean = true): this
	{
		return this;
	}

	isDropdown(): boolean
	{
		return true;
	}
}
