import {Loc, Text, Type, ajax} from 'main.core';
import {MessageBox, MessageBoxButtons} from 'ui.dialogs.messagebox';

type ErrorResponse = {
	data: string,
	errors: Array,
	status: string
}

type ErrorAlertOptions = {
	restoreFocus?: () => ?HTMLElement,
	targetContainer?: HTMLElement
}

const ERROR_DIALOG_MIN_WIDTH = 400;
const ERROR_DIALOG_MAX_WIDTH = 420;
const ERROR_DIALOG_HORIZONTAL_GAP = 20;

export class RequestSender
{
	sendRequest(controller: string, action: string, data = {}, analyticsLabel = {}): Promise
	{
		return new Promise((resolve, reject) => {
			ajax.runAction(
				'bitrix:tasks.scrum.' + controller + '.' + action,
				{
					data: data,
					analyticsLabel: analyticsLabel
				}
			).then(resolve, reject);
		});
	}

	getDataForSprintCompletionForm(data): Promise
	{
		return this.sendRequest('sprint', 'getDataForSprintCompletionForm', data);
	}

	completeSprint(data): Promise
	{
		return this.sendRequest(
			'sprint',
			'completeSprint',
			data,
			{
				scrum: 'Y',
				action: 'finish_sprint',
			}
		);
	}

	showErrorAlert(response: ErrorResponse, alertTitle?: string, options: ErrorAlertOptions = {})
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

				const message = firstError.message + ' ' + errorCode;
				const title = (alertTitle ? alertTitle : Loc.getMessage('TASKS_SCRUM_ERROR_TITLE_POPUP'));
				this.createErrorMessageBox(message, title, options).show();
			}
		}
	}

	createErrorMessageBox(message: string, title: string, options: ErrorAlertOptions): MessageBox
	{
		const description = document.createElement('div');
		description.id = `tasks-scrum-sprint-completion-error-${Text.getRandom()}`;
		description.textContent = message;

		let messageBox = null;
		const focusTrap = {
			looped: true,
			initialFocus: () => messageBox.getOkButton().getContainer(),
		};
		if (options.restoreFocus)
		{
			focusTrap.restoreFocus = options.restoreFocus;
		}

		const popupOptions = {
			role: 'alertdialog',
			ariaLabel: title,
			ariaDescribedBy: description.id,
			closeByEsc: true,
			focusTrap,
		};
		if (options.targetContainer)
		{
			popupOptions.targetContainer = options.targetContainer;
		}
		const { minWidth, maxWidth } = this.getErrorDialogWidth(options);

		messageBox = MessageBox.create({
			title,
			message: description,
			buttons: MessageBoxButtons.OK,
			minWidth,
			maxWidth,
			popupOptions,
		});
		messageBox.getPopupWindow().getPopupContainer().dataset.testid = 'tasks-scrum-sprint-completion-error-dialog';

		return messageBox;
	}

	getErrorDialogWidth(options: ErrorAlertOptions): { minWidth: number, maxWidth: number }
	{
		const targetContainerWidth = options.targetContainer?.clientWidth ?? 0;
		const viewportWidth = window.innerWidth || document.documentElement.clientWidth;
		let availableWidth = Math.max(targetContainerWidth, viewportWidth);
		if (targetContainerWidth > 0 && viewportWidth > 0)
		{
			availableWidth = Math.min(targetContainerWidth, viewportWidth);
		}

		if (availableWidth <= 0)
		{
			return {
				minWidth: ERROR_DIALOG_MIN_WIDTH,
				maxWidth: ERROR_DIALOG_MAX_WIDTH,
			};
		}

		const dialogWidth = Math.max(0, availableWidth - ERROR_DIALOG_HORIZONTAL_GAP);

		return {
			minWidth: Math.min(ERROR_DIALOG_MIN_WIDTH, dialogWidth),
			maxWidth: Math.min(ERROR_DIALOG_MAX_WIDTH, dialogWidth),
		};
	}
}
