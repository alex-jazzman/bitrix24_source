import { Dom, Event, Loc, Type, ajax } from 'main.core';
import { InteractivityChecker } from 'ui.a11y';
import { MessageBox, MessageBoxButtons } from 'ui.dialogs.messagebox';

type RequestParams = {
	groupId: number,
	taskId: number,
	typeId?: number
}

type ErrorResponse = {
	data: string,
	errors: Array,
	status: string
}

type ErrorContext = {
	targetContainer?: HTMLElement,
	trigger?: HTMLElement,
	onShow?: Function,
	onClose?: Function,
}

const MESSAGE_BOX_MIN_WIDTH = 400;
const MESSAGE_BOX_MAX_WIDTH = 420;
const MESSAGE_BOX_VIEWPORT_MARGIN = 16;

function getMessageBoxWidthOptions(): { minWidth: number, maxWidth: number }
{
	const viewportWidth = window.visualViewport?.width ?? window.innerWidth;
	const availableWidth = Type.isNumber(viewportWidth)
		? Math.max(0, viewportWidth - MESSAGE_BOX_VIEWPORT_MARGIN)
		: MESSAGE_BOX_MAX_WIDTH
	;

	return {
		minWidth: Math.min(MESSAGE_BOX_MIN_WIDTH, availableWidth),
		maxWidth: Math.min(MESSAGE_BOX_MAX_WIDTH, availableWidth),
	};
}

export class RequestSender
{
	sendRequest(controller: string, action: string, data = {}): Promise
	{
		return new Promise((resolve, reject) => {
			ajax.runAction(
				`bitrix:tasks.scrum.${controller}.${action}`,
				{
					data,
				},
			)
				.then(resolve)
				.catch(reject)
			;
		});
	}

	getMeetings(data: RequestParams): Promise
	{
		return this.sendRequest('calendar', 'getMeetings', data);
	}

	getChat(data: RequestParams): Promise
	{
		return this.sendRequest('calendar', 'getChat', data);
	}

	saveEventInfo(data: RequestParams): Promise
	{
		return this.sendRequest('calendar', 'saveEventInfo', data);
	}

	closeTemplates(data: RequestParams): Promise
	{
		return this.sendRequest('calendar', 'closeTemplates', data);
	}

	showErrorAlert(response: ErrorResponse, alertTitle?: string, context: ErrorContext = {})
	{
		if (!Type.isPlainObject(response) || !Type.isArray(response.errors))
		{
			console.error(response);

			return;
		}

		if (response.errors.length > 0)
		{
			const firstError = response.errors[0];
			if (firstError)
			{
				const errorCode = firstError.code || '';

				const message = `${firstError.message} ${errorCode}`;
				const title = alertTitle || Loc.getMessage('TSM_MEETINGS_ERROR_POPUP_TITLE');

				this.showError(message, title, context);
			}
		}
	}

	showError(message: string, title: string, context: ErrorContext = {}): MessageBox
	{
		const trigger = Type.isElementNode(context.trigger) ? context.trigger : null;
		const targetContainer = (
			Type.isElementNode(context.targetContainer) && context.targetContainer.isConnected
				? context.targetContainer
				: undefined
		);
		const { minWidth, maxWidth } = getMessageBoxWidthOptions();
		let messageBox = null;
		const resizeTarget = window.visualViewport ?? window;
		let resizeHandlerIsBound = false;
		const resizeHandler = () => {
			if (!messageBox)
			{
				return;
			}

			const popup = messageBox.getPopupWindow();
			if (popup.isDestroyed())
			{
				return;
			}

			const widthOptions = getMessageBoxWidthOptions();
			popup.setMinWidth(widthOptions.minWidth);
			popup.setMaxWidth(widthOptions.maxWidth);

			if (popup.isShown())
			{
				popup.adjustPosition({ forceBindPosition: true });
				if (popup.hasOverlay())
				{
					popup.hideOverlay();
					popup.resizeOverlay();
					popup.showOverlay();
				}
			}
		};

		const cleanupResizeHandler = () => {
			if (!resizeHandlerIsBound)
			{
				return;
			}

			resizeHandlerIsBound = false;
			Event.unbind(resizeTarget, 'resize', resizeHandler);
		};

		const popupOptions = {
			ariaLabel: title,
			closeByEsc: true,
			cacheable: false,
			targetContainer,
			focusTrap: {
				initialFocus: 'first-tabbable',
				restoreFocus: () => {
					return InteractivityChecker.isFocusable(trigger) ? trigger : null;
				},
			},
			events: {
				onClose: () => {
					cleanupResizeHandler();
					const popup = messageBox.getPopupWindow();
					const popupContainer = popup.getPopupContainer();
					const activeElement = popupContainer.ownerDocument.activeElement;
					const focusMoved = (
						Type.isElementNode(activeElement)
						&& activeElement !== popupContainer.ownerDocument.body
						&& !popupContainer.contains(activeElement)
					);

					if (focusMoved)
					{
						popup.getFocusTrap()?.setRestoreFocus(false);
					}

					if (Type.isFunction(context.onClose))
					{
						context.onClose(messageBox);
					}
				},
				onDestroy: cleanupResizeHandler,
			},
		};

		messageBox = MessageBox.create({
			message,
			title,
			buttons: MessageBoxButtons.OK,
			minWidth,
			maxWidth,
			popupOptions,
		});
		Dom.attr(
			messageBox.getPopupWindow().getPopupContainer(),
			'data-testid',
			'scrum-meetings-error-dialog',
		);
		Event.bind(resizeTarget, 'resize', resizeHandler);
		resizeHandlerIsBound = true;
		if (Type.isFunction(context.onShow))
		{
			context.onShow(messageBox);
		}
		messageBox.show();

		return messageBox;
	}
}
