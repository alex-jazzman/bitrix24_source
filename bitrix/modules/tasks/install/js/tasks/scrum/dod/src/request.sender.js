import { Event, Loc, Text, Type, ajax } from 'main.core';
import { InteractivityChecker, RESTORE_FOCUS_EVENT } from 'ui.a11y';
import {MessageBox, MessageBoxButtons} from 'ui.dialogs.messagebox';

type Params = {
	initiator?: HTMLElement,
}

type AlertOptions = {
	initiator?: HTMLElement,
	fallbackInitiator?: HTMLElement,
	targetContainer?: HTMLElement,
}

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

const MESSAGE_BOX_VIEWPORT_MARGIN = 16;
const MESSAGE_BOX_MAX_WIDTH = 420;

export function getMessageBoxPopupSize(targetContainer: ?HTMLElement): Object
{
	const ownerDocument = targetContainer?.ownerDocument || document;
	const ownerViewportWidth = ownerDocument.defaultView?.innerWidth;
	const targetWidth = targetContainer?.clientWidth;
	const widths = [targetWidth, ownerViewportWidth].filter(width => Type.isNumber(width) && width > 0);
	const availableWidth = widths.length > 0 ? Math.min(...widths) : MESSAGE_BOX_MAX_WIDTH;

	return {
		minWidth: 0,
		maxWidth: Math.max(
			0,
			Math.min(MESSAGE_BOX_MAX_WIDTH, availableWidth - MESSAGE_BOX_VIEWPORT_MARGIN * 2),
		),
	};
}

export class RequestSender
{
	constructor(params: Params = {})
	{
		this.initiator = params.initiator;
	}

	sendRequest(controller: string, action: string, data = {}): Promise
	{
		return new Promise((resolve, reject) => {
			ajax.runAction(
				'bitrix:tasks.scrum.' + controller + '.' + action,
				{
					data: data
				}
			).then(resolve, reject);
		});
	}

	isNecessary(data: RequestParams): Promise
	{
		return this.sendRequest('doD', 'isNecessary', data);
	}

	getSettings(data: RequestParams): Promise
	{
		return this.sendRequest('doD', 'getSettings', data);
	}

	getChecklist(data: RequestParams): Promise
	{
		return this.sendRequest('doD', 'getChecklist', data);
	}

	saveSettings(data: RequestParams): Promise
	{
		return this.sendRequest('doD', 'saveSettings', data);
	}

	getList(data: RequestParams): Promise
	{
		return this.sendRequest('doD', 'getList', data);
	}

	saveList(data: RequestParams): Promise
	{
		return this.sendRequest('doD', 'saveList', data);
	}

	createType(data): Promise
	{
		return this.sendRequest('type', 'createType', data);
	}

	changeTypeName(data): Promise
	{
		return this.sendRequest('type', 'changeTypeName', data);
	}

	removeType(data): Promise
	{
		return this.sendRequest('type', 'removeType', data);
	}

	showErrorAlert(response: ErrorResponse, alertTitle?: string, options: AlertOptions = {})
	{
		if (Type.isUndefined(response.errors))
		{
			console.error(response);

			return;
		}

		if (response.errors.length)
		{
			const firstError = response.errors[0];
			if (firstError)
			{
				const errorCode = (firstError.code ? firstError.code : '');

				const message = Text.encode(firstError.message + ' ' + errorCode);
				const title = (alertTitle ? alertTitle : Loc.getMessage('TSD_ERROR_POPUP_TITLE'));
				this.showErrorMessageBox(message, title, options);
			}
		}
	}

	showErrorMessageBox(message: string, title: string, options: AlertOptions): void
	{
		const activeElement = this.getActiveElement();
		const directInitiator = this.isFocusTarget(options.initiator) ? options.initiator : activeElement;
		const fallbackInitiator = options.fallbackInitiator || activeElement;
		const externalInitiator = this.isFocusTarget(this.initiator) ? this.initiator : null;
		const initiators = [directInitiator, externalInitiator, fallbackInitiator];
		const targetContainer = this.getTargetContainer(options.targetContainer);
		let messageBox = null;

		messageBox = new MessageBox({
			title,
			message,
			modal: true,
			buttons: MessageBoxButtons.OK,
			popupOptions: {
				...getMessageBoxPopupSize(targetContainer),
				closeByEsc: true,
				bindElement: this.getFirstFocusTarget(initiators),
				ariaLabel: title,
				targetContainer,
				focusTrap: {
					restoreFocus: () => {
						return this.getRestoreFocusTarget(
							messageBox.getPopupWindow().getPopupContainer(),
							initiators,
						);
					},
				},
			},
		});

		messageBox.show();
	}

	getTargetContainer(targetContainer?: HTMLElement): HTMLElement
	{
		if (Type.isElementNode(targetContainer) && targetContainer.isConnected)
		{
			return targetContainer;
		}

		return document.body;
	}

	getActiveElement(): ?HTMLElement
	{
		const activeElement = document.activeElement;

		return Type.isElementNode(activeElement) && activeElement.isConnected ? activeElement : null;
	}

	getFirstFocusTarget(initiators: Array<?HTMLElement>): ?HTMLElement
	{
		return initiators.find((initiator) => this.isFocusTarget(initiator)) || null;
	}

	getRestoreFocusTarget(surface: HTMLElement, initiators: Array<?HTMLElement>): ?HTMLElement
	{
		const activeElement = this.getActiveElement();
		if (
			this.isFocusTarget(activeElement)
			&& Type.isElementNode(surface)
			&& !surface.contains(activeElement)
		)
		{
			Event.bindOnce(
				activeElement,
				RESTORE_FOCUS_EVENT,
				(event) => event.preventDefault(),
			);

			return activeElement;
		}

		return this.getFirstFocusTarget(initiators);
	}

	isFocusTarget(element: ?HTMLElement): boolean
	{
		return Type.isElementNode(element) && InteractivityChecker.isFocusable(element);
	}
}
