import {Loc, Text, Type, ajax} from 'main.core';
import {MessageBox, MessageBoxButtons} from 'ui.dialogs.messagebox';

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

const ERROR_DIALOG_MIN_WIDTH = 400;
const ERROR_DIALOG_MAX_WIDTH = 420;
const ERROR_DIALOG_HORIZONTAL_GAP = 20;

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

	getEpicInfo(data: RequestParams): Promise
	{
		return this.sendRequest('epic', 'getEpicInfo', data);
	}

	getDodInfo(data: RequestParams): Promise
	{
		return this.sendRequest('dod', 'getDodInfo', data);
	}

	getTeamSpeedInfo(data: RequestParams): Promise
	{
		return this.sendRequest('sprint', 'getTeamSpeedInfo', data);
	}

	getTutorInfo(data: RequestParams): Promise
	{
		return this.sendRequest('info', 'getTutorInfo', data);
	}

	getBurnDownInfo(data: RequestParams): Promise
	{
		return this.sendRequest('sprint', 'getBurnDownInfo', data);
	}

	getMarketPath(): Promise
	{
		return this.sendRequest('info', 'getMarketPath');
	}

	showErrorAlert(response: ErrorResponse, alertTitle?: string)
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
				const title = (alertTitle ? alertTitle : Loc.getMessage('TSM_ERROR_POPUP_TITLE'));
				this.createErrorMessageBox(message, title).show();
			}
		}
	}

	createErrorMessageBox(message: string, title: string): MessageBox
	{
		const description = document.createElement('div');
		description.id = `tasks-scrum-methodology-error-${Text.getRandom()}`;
		description.textContent = message;
		const { minWidth, maxWidth } = this.getErrorDialogWidth();

		let messageBox = null;
		messageBox = MessageBox.create({
			title,
			message: description,
			buttons: MessageBoxButtons.OK,
			minWidth,
			maxWidth,
			popupOptions: {
				role: 'alertdialog',
				ariaLabel: title,
				ariaDescribedBy: description.id,
				closeByEsc: true,
				focusTrap: {
					looped: true,
					initialFocus: () => messageBox.getOkButton().getContainer(),
				},
			},
		});
		messageBox.getPopupWindow().getPopupContainer().dataset.testid = 'tasks-scrum-methodology-error-dialog';

		return messageBox;
	}

	getErrorDialogWidth(): { minWidth: number, maxWidth: number }
	{
		const viewportWidth = window.innerWidth || document.documentElement.clientWidth;
		if (viewportWidth <= 0)
		{
			return {
				minWidth: ERROR_DIALOG_MIN_WIDTH,
				maxWidth: ERROR_DIALOG_MAX_WIDTH,
			};
		}

		const dialogWidth = Math.max(0, viewportWidth - ERROR_DIALOG_HORIZONTAL_GAP);

		return {
			minWidth: Math.min(ERROR_DIALOG_MIN_WIDTH, dialogWidth),
			maxWidth: Math.min(ERROR_DIALOG_MAX_WIDTH, dialogWidth),
		};
	}
}
