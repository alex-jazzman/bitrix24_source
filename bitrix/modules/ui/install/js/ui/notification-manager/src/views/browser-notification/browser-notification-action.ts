import { Type } from 'main.core';
import { Action, type ActionOptions, type Balloon } from 'ui.notification';
import { Button, type ButtonOptions } from 'ui.buttons';

export type BrowserNotificationActionOptions = ActionOptions & {
	buttonType?: string;
};

export default class BrowserNotificationAction extends Action
{
	static BASE_BUTTON_CLASS = 'ui-notification-manager-browser-button';
	static TYPE_ACCEPT: string = 'accept';

	buttonClass: string = '';

	constructor(balloon: Balloon, options: BrowserNotificationActionOptions)
	{
		super(balloon, options);

		this.setButtonClass(options.buttonType);
	}

	getContainer(): HTMLElement
	{
		if (this.container !== null)
		{
			return this.container;
		}

		const buttonOptions: ButtonOptions = {
			text: this.getTitle() ?? '',
		};

		const click = this.events.click;
		if (Type.isFunction(click))
		{
			buttonOptions.onclick = (button: Button, event: MouseEvent) => {
				event.stopPropagation();

				click(event);
			};
		}

		const button = new Button(buttonOptions);

		button.removeClass('ui-btn');
		button.addClass(BrowserNotificationAction.BASE_BUTTON_CLASS);
		button.addClass(this.getButtonClass());

		this.container = button.getContainer();

		return this.container;
	}

	static getButtonTypes(): string[]
	{
		return [
			BrowserNotificationAction.TYPE_ACCEPT,
		];
	}

	static isSupportedButtonType(buttonType: unknown): boolean
	{
		return Type.isString(buttonType) && BrowserNotificationAction.getButtonTypes().includes(buttonType);
	}

	setButtonClass(buttonType: string | undefined): void
	{
		this.buttonClass = BrowserNotificationAction.isSupportedButtonType(buttonType)
			? `${BrowserNotificationAction.BASE_BUTTON_CLASS}-${buttonType}`
			: ''
		;
	}

	getButtonClass(): string
	{
		return this.buttonClass;
	}
}
