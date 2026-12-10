import {Loc, Text, Type, Event, ajax} from 'main.core';
import {InteractivityChecker, RESTORE_FOCUS_EVENT} from 'ui.a11y';
import {MessageBox, MessageBoxButtons} from 'ui.dialogs.messagebox';

type ErrorResponse = {
	data: string,
	errors: Array,
	status: string
}

export type AlertOptions = {
	initiator?: HTMLElement,
	targetContainer?: HTMLElement,
}

export class RequestSender
{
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

	showErrorAlert(response: ErrorResponse, alertTitle?: string, options: AlertOptions = {})
	{
		if (Type.isUndefined(response.errors))
		{
			console.error(response);

			return;
		}

		if (response.errors.length)
		{
			const firstError = response.errors.shift();
			if (firstError)
			{
				const errorCode = (firstError.code ? firstError.code : '');

				const message = Text.encode(firstError.message + ' ' + errorCode);
				const title = (alertTitle ? alertTitle : Loc.getMessage('TSE_ERROR_POPUP_TITLE'));

				this.showErrorMessageBox(message, title, options);
			}
		}
	}

	showErrorMessageBox(message: string, title: string, options: AlertOptions): void
	{
		const initiators = [options.initiator, this.getActiveElement()];

		const messageBox = new MessageBox({
			title,
			message,
			modal: true,
			buttons: MessageBoxButtons.OK,
			popupOptions: {
				closeByEsc: true,
				ariaLabel: title,
				targetContainer: this.getTargetContainer(options.targetContainer),
				focusTrap: {
					restoreFocus: () => {
						const target = this.getRestoreFocusTarget(
							messageBox.getPopupWindow().getPopupContainer(),
							initiators,
						);

						this.keepCurrentFocus(target);

						return target;
					},
				},
			},
		});

		messageBox.getPopupWindow().getPopupContainer().dataset.testid = 'tasks-scrum-epic-error-dialog';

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
			return activeElement;
		}

		return this.getFirstFocusTarget(initiators);
	}

	keepCurrentFocus(target: ?HTMLElement): void
	{
		if (!Type.isElementNode(target) || target !== this.getActiveElement())
		{
			return;
		}

		const suppressFocusRestore = (event) => {
			event.preventDefault();
			Event.unbind(target, RESTORE_FOCUS_EVENT, suppressFocusRestore);
		};

		Event.bind(target, RESTORE_FOCUS_EVENT, suppressFocusRestore);
		setTimeout(() => Event.unbind(target, RESTORE_FOCUS_EVENT, suppressFocusRestore));
	}

	isFocusTarget(element: ?HTMLElement): boolean
	{
		return Type.isElementNode(element) && InteractivityChecker.isFocusable(element);
	}
}
