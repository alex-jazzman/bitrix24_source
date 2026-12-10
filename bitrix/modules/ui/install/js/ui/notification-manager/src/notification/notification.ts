import { Type, Loc } from 'main.core';
import Uuid from '../helpers/uuid';

import type { NotificationOptions } from './notification-options';

/**
 * @memberof BX.UI.NotificationManager
 */
export default class Notification
{
	static SEPARATOR: string = 'u1F9D1';

	uid: string = '';
	category: string = '';
	title: string = '';
	text: string = '';
	icon: string = '';
	inputPlaceholderText: string | undefined;
	button1Text: string | undefined;
	button2Text: string | undefined;

	constructor(options: NotificationOptions)
	{
		this.setUid(options.id);
		this.setCategory(options.category);
		this.setTitle(options.title);
		this.setText(options.text);
		this.setIcon(options.icon);
		this.setInputPlaceholderText(options.inputPlaceholderText);
		this.createButtons(options.button1Text, options.button2Text);
	}

	static encodeIdToUid(id: string): string
	{
		return id + Notification.SEPARATOR + Uuid.getV4();
	}

	static decodeUidToId(uid: string): string
	{
		const id = uid.split(Notification.SEPARATOR);
		id.pop();

		return id.join(Notification.SEPARATOR);
	}

	setUid(id: unknown): void
	{
		if (!Type.isStringFilled(id))
		{
			throw new Error('NotificationManager: Cannot create a notification without an ID');
		}

		this.uid = Notification.encodeIdToUid(id);
	}

	getUid(): string
	{
		return this.uid;
	}

	getId(): string
	{
		return Notification.decodeUidToId(this.uid);
	}

	setCategory(category: unknown): void
	{
		this.category = Type.isStringFilled(category) ? category : '';
	}

	getCategory(): string
	{
		return this.category;
	}

	setTitle(title: unknown): void
	{
		this.title = Type.isStringFilled(title) ? title : '';
	}

	getTitle(): string
	{
		return this.title;
	}

	setText(text: unknown): void
	{
		this.text = Type.isStringFilled(text) ? text : '';
	}

	getText(): string
	{
		return this.text;
	}

	setIcon(icon: unknown): void
	{
		this.icon = Type.isStringFilled(icon) ? icon : '';
	}

	getIcon(): string
	{
		return this.icon;
	}

	setInputPlaceholderText(inputPlaceholderText: unknown): void
	{
		if (Type.isString(inputPlaceholderText))
		{
			this.inputPlaceholderText = inputPlaceholderText;
		}
	}

	getInputPlaceholderText(): string | undefined
	{
		return this.inputPlaceholderText;
	}

	createButtons(button1Text: unknown, button2Text: unknown): void
	{
		if (this.getInputPlaceholderText())
		{
			this.setButton1Text(Loc.getMessage('UI_NOTIFICATION_MANAGER_REPLY'));
			this.setButton2Text(Loc.getMessage('UI_NOTIFICATION_MANAGER_CLOSE'));
		}
		else
		{
			this.setButton1Text(button1Text);
			this.setButton2Text(button2Text);
		}
	}

	setButton1Text(button1Text: unknown): void
	{
		if (Type.isStringFilled(button1Text))
		{
			this.button1Text = button1Text;
		}
	}

	getButton1Text(): string | undefined
	{
		return this.button1Text;
	}

	setButton2Text(button2Text: unknown): void
	{
		if (Type.isStringFilled(button2Text))
		{
			this.button2Text = button2Text;
		}
	}

	getButton2Text(): string | undefined
	{
		return this.button2Text;
	}
}
