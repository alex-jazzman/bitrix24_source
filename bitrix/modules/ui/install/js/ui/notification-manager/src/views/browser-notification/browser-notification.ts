import { Type, Tag, Loc, Dom, Text } from 'main.core';
import { Balloon } from 'ui.notification';
import BrowserNotificationAction from './browser-notification-action';

import type { BrowserNotificationActionOptions } from './browser-notification-action';

import 'ui.design-tokens';
import './browser-notification.css';

export type BrowserNotificationData = {
	title: string;
	text: string;
	icon: string;
	inputPlaceholderText?: string;
	closedByUserHandler?: () => void;
	clickHandler?: () => void;
	contextClickHandler?: () => void;
	userInputHandler?: (userInput: string) => void;
};

type ReplyRefs = {
	root: HTMLElement;
	toggle: HTMLElement;
	row: HTMLElement;
	input: HTMLInputElement;
};

export default class BrowserNotification extends Balloon
{
	static KEY_CODE = {
		ENTER: 13,
		ESC: 27,
	};

	userInputContainerNode: HTMLElement | null = null;
	userInputNode: HTMLInputElement | null = null;
	replyToggleButton: HTMLElement | null = null;
	showUserInput: boolean = false;

	getNotificationData(): BrowserNotificationData
	{
		return this.getData() as BrowserNotificationData;
	}

	setActions(actions: unknown): void
	{
		this.actions = [];

		if (Type.isArray(actions))
		{
			(actions as BrowserNotificationActionOptions[]).forEach((action) => {
				this.actions.push(new BrowserNotificationAction(this, action));
			});
		}
	}

	getContainer(): HTMLElement
	{
		if (this.container !== null)
		{
			return this.container;
		}

		const onMouseEnter = () => this.handleMouseEnter();
		const onMouseLeave = () => this.handleMouseLeave();

		this.container = Tag.render`
			<div
				class="ui-notification-manager-browser-balloon"
				onmouseenter="${onMouseEnter}"
				onmouseleave="${onMouseLeave}"
			>
				${this.render()}
			</div>
		` as HTMLElement;

		return this.container;
	}

	render(): HTMLElement
	{
		this.animationClassName = 'ui-notification-manager-browser-balloon-animate';

		const width = this.getWidth();
		const contentWidth = Type.isNumber(width) ? `${width}px` : width;

		return Tag.render`
			<div
				class="ui-notification-manager-browser-content"
				style="width: ${contentWidth}"
			>
				<div
					class="ui-notification-manager-browser-message"
					onclick="${this.handleContentClick.bind(this)}"
					oncontextmenu="${this.handleContextClick.bind(this)}"
				>
					${this.getIconNode()}
					<div class="ui-notification-manager-browser-column">
						${this.getTitleNode()}
						${this.getTextNode()}
						${this.getUserInputContainerNode()}
						${this.getActionsNode()}
					</div>
				</div>
				${this.getCloseButtonNode()}
			</div>
		` as HTMLElement;
	}

	getTitleNode(): HTMLElement | string
	{
		if (!Type.isStringFilled(this.getNotificationData().title))
		{
			return '';
		}

		return Dom.create({
			tag: 'div',
			attrs: { className: 'ui-notification-manager-browser-title' },
			text: this.getNotificationData().title,
		});
	}

	getTextNode(): HTMLElement | string
	{
		if (!Type.isStringFilled(this.getNotificationData().text))
		{
			return '';
		}

		return Dom.create({
			tag: 'div',
			attrs: { className: 'ui-notification-manager-browser-text' },
			text: this.getNotificationData().text,
		});
	}

	getIconNode(): HTMLElement | string
	{
		if (!Type.isStringFilled(this.getNotificationData().icon))
		{
			return '';
		}

		return Dom.create({
			tag: 'div',
			children: [
				Dom.create({
					tag: 'img',
					style: { height: '44px', width: '44px' },
					attrs: {
						className: 'ui-notification-manager-browser-icon',
						src: this.getNotificationData().icon,
					},
				}),
			],
		});
	}

	getActionsNode(): HTMLElement | string
	{
		const actions = this.getActions().map((action) => action.getContainer());
		if (!Type.isArrayFilled(actions))
		{
			return '';
		}

		return Tag.render`
			<div class="ui-notification-manager-browser-actions">
				${actions}
			</div>
		` as HTMLElement;
	}

	getUserInputContainerNode(): HTMLElement | string
	{
		const { inputPlaceholderText } = this.getNotificationData();
		if (!Type.isString(inputPlaceholderText))
		{
			return '';
		}

		const onInputReplyClick = (event: Event) => event.stopPropagation();

		const id = Text.encode(this.getId());
		const placeholderText = Text.encode(inputPlaceholderText);

		const { root, toggle, row, input } = Tag.render<ReplyRefs>`
			<div class="ui-notification-manager-browser-actions">
				<div class="ui-notification-manager-browser-column ui-notification-manager-browser-column-wide">
					<div class="ui-notification-manager-browser-row">
						<button
							class="ui-notification-manager-browser-button"
							id="ui-notification-manager-browser-reply-toggle-${id}"
							ref="toggle"
							onclick="${this.toggleUserInputContainerNode.bind(this)}"
						>
							<span class="ui-btn-text">${Loc.getMessage('UI_NOTIFICATION_MANAGER_REPLY')}</span>
						</button>
					</div>
					<div
						class="ui-notification-manager-browser-row ui-notification-manager-browser-row-reply"
						id="ui-notification-manager-browser-reply-container-${id}"
						ref="row"
					>
						<div class="ui-notification-manager-browser-reply-wrapper">
							<input
								type="text"
								class="ui-notification-manager-browser-input-reply"
								placeholder="${placeholderText}"
								id="ui-notification-manager-browser-reply-${id}"
								ref="input"
								onkeyup="${this.handleUserInputEnter.bind(this)}"
								onclick="${onInputReplyClick}"
								disabled
							>
						</div>
						<div
							class="ui-notification-manager-browser-button-reply"
							onclick="${this.handleUserInputClick.bind(this)}"
						/>
					</div>
				</div>
			</div>
		`;

		// The nodes are kept from each render: a redraw of the balloon replaces them, and their ids may need escaping.
		this.replyToggleButton = toggle;
		this.userInputContainerNode = row;
		this.userInputNode = input;
		this.showUserInput = false;

		return root;
	}

	toggleUserInputContainerNode(event: Event): void
	{
		event.stopPropagation();

		const replyToggleButton = this.replyToggleButton as HTMLElement;
		const userInputContainerNode = this.userInputContainerNode as HTMLElement;
		const userInputNode = this.userInputNode as HTMLInputElement;

		this.showUserInput = !this.showUserInput;
		if (this.showUserInput)
		{
			this.setAutoHide(false);
			this.deactivateAutoHide();

			Dom.style(replyToggleButton, 'display', 'none');
			Dom.addClass(userInputContainerNode, 'ui-notification-manager-browser-row-reply-animate');
			userInputNode.disabled = false;
			userInputNode.focus();
		}
		else
		{
			this.setAutoHide(true);
			this.activateAutoHide();

			Dom.style(replyToggleButton, 'display', 'block');
			Dom.removeClass(userInputContainerNode, 'ui-notification-manager-browser-row-reply-animate');
			userInputNode.disabled = true;
		}
	}

	getCloseButtonNode(): HTMLElement | string
	{
		if (!this.isCloseButtonVisible())
		{
			return '';
		}

		return Tag.render`
			<div
				class="ui-notification-manager-browser-button-close"
				onclick="${this.handleCloseBtnClick.bind(this)}"
			/>
		` as HTMLElement;
	}

	handleCloseBtnClick(event?: Event): void
	{
		event?.stopPropagation();

		const { closedByUserHandler } = this.getNotificationData();
		if (Type.isFunction(closedByUserHandler))
		{
			closedByUserHandler();
		}

		super.handleCloseBtnClick();
	}

	handleContentClick(): void
	{
		const { clickHandler } = this.getNotificationData();
		if (Type.isFunction(clickHandler))
		{
			clickHandler();
		}

		this.close();
	}

	handleContextClick(event: Event): void
	{
		event.preventDefault();

		const { contextClickHandler } = this.getNotificationData();
		if (Type.isFunction(contextClickHandler))
		{
			contextClickHandler();
		}
	}

	handleUserInputEnter(event: KeyboardEvent): void
	{
		const { userInputHandler, closedByUserHandler } = this.getNotificationData();
		if (!Type.isFunction(userInputHandler))
		{
			return;
		}

		const userInput = (event.target as HTMLInputElement).value;

		if (event.keyCode === BrowserNotification.KEY_CODE.ENTER && userInput !== '')
		{
			userInputHandler(userInput);
			this.close();

			return;
		}

		if (event.keyCode === BrowserNotification.KEY_CODE.ESC && userInput === '')
		{
			if (Type.isFunction(closedByUserHandler))
			{
				closedByUserHandler();
			}

			this.close();
		}
	}

	handleUserInputClick(event: Event): void
	{
		event.stopPropagation();

		const { userInputHandler } = this.getNotificationData();
		if (!Type.isFunction(userInputHandler))
		{
			return;
		}

		const userInput = (this.userInputNode as HTMLInputElement).value;

		if (userInput !== '')
		{
			userInputHandler(userInput);
			this.close();
		}
	}
}
