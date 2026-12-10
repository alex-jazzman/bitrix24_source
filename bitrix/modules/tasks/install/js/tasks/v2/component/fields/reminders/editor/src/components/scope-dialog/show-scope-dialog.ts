import { Loc } from 'main.core';
import {
	AirButtonStyle,
	Button,
	ButtonColor,
	ButtonSize,
	ButtonState,
	CancelButton,
	type ButtonOptions,
} from 'ui.buttons';
import { MessageBox } from 'ui.dialogs.messagebox';

import { type ScopeDialogOptions } from 'tasks.v2.component.fields.reminders';
import { type ReminderMutationScope } from 'tasks.v2.provider.service.reminders-service';

import './show-scope-dialog.css';

type DialogButtonOptions = Omit<ButtonOptions, 'collapsedIcon' | 'onclick'> & {
	onclick: () => void,
};

type ScopeDialogPopupOptions = {
	id?: string,
	closeIcon: boolean,
	closeIconSize: 'large',
	closeByEsc: boolean,
	ariaLabel: string,
	focusTrap: boolean,
	events: {
		onClose: () => void,
	},
};

const scopeDialogId = 'tasks-v2-reminders-scope-dialog';
const clearExceptionsDialogId = 'tasks-v2-reminders-clear-exceptions-dialog';

function createDialogButton<T extends Button>(
	ButtonClass: new (options: ButtonOptions) => T,
	{ onclick, ...options }: DialogButtonOptions,
): T
{
	const buttonOptions = {
		size: ButtonSize.MEDIUM,
		useAirDesign: true,
		wide: true,
		...options,
		onclick: () => {
			onclick();

			return {};
		},
	};

	// @ts-expect-error ui.buttons marks the runtime-optional collapsedIcon as required.
	return new ButtonClass(buttonOptions);
}

function createButton(options: DialogButtonOptions): Button
{
	return createDialogButton(Button, options);
}

function createCancelButton(options: DialogButtonOptions): CancelButton
{
	return createDialogButton(CancelButton, options);
}

function createPopupOptions(
	{ id, title, onClose }: { id?: string, title: string, onClose: () => void },
): ScopeDialogPopupOptions
{
	return {
		...(id ? { id } : {}),
		closeIcon: true,
		closeIconSize: 'large',
		closeByEsc: true,
		// MessageBox does not tie its title bar to the dialog container, and main.popup enables
		// its focus trap only under the opt-in ui.a11y setting. Both are passed explicitly.
		ariaLabel: title,
		focusTrap: true,
		events: {
			onClose,
		},
	};
}

export function showScopeDialog({
	action,
	allowOccurrence = true,
	allowSeries = true,
}: ScopeDialogOptions): Promise<ReminderMutationScope | null>
{
	return new Promise((resolve) => {
		const complete = createSingleResolver(resolve);
		const title = Loc.getMessage(`TASKS_V2_REMINDERS_SCOPE_${action.toUpperCase()}_TITLE`) ?? '';
		const box = MessageBox.create({
			title,
			message: getScopeMessage(allowOccurrence, allowSeries),
			useAirDesign: true,
			popupOptions: createPopupOptions({
				id: scopeDialogId,
				title,
				onClose: () => complete(null),
			}),
			buttons: [
				createButton({
					text: Loc.getMessage('TASKS_V2_REMINDERS_SCOPE_OCCURRENCE') ?? '',
					color: ButtonColor.PRIMARY,
					...(allowOccurrence ? {} : { state: ButtonState.DISABLED }),
					dataset: {
						testid: 'tasks-reminders-scope-occurrence-btn',
					},
					onclick: () => {
						if (!allowOccurrence)
						{
							return;
						}

						complete('occurrence');
						box.close();
					},
				}),
				createButton({
					text: Loc.getMessage(
						action === 'delete'
							? 'TASKS_V2_REMINDERS_SCOPE_SERIES_DELETE'
							: 'TASKS_V2_REMINDERS_SCOPE_SERIES',
					) ?? '',
					color: ButtonColor.LIGHT_BORDER,
					style: AirButtonStyle.OUTLINE,
					...(allowSeries ? {} : { state: ButtonState.DISABLED }),
					dataset: {
						testid: 'tasks-reminders-scope-series-btn',
					},
					onclick: () => {
						if (!allowSeries)
						{
							return;
						}

						complete('series');
						box.close();
					},
				}),
				createCancelButton({
					text: Loc.getMessage('TASKS_V2_REMINDERS_CANCEL') ?? '',
					style: AirButtonStyle.PLAIN,
					dataset: {
						testid: 'tasks-reminders-scope-cancel-btn',
					},
					onclick: () => {
						complete(null);
						box.close();
					},
				}),
			],
		});

		box.show();
	});
}

export function showClearFutureExceptionsDialog(): Promise<boolean>
{
	return new Promise((resolve) => {
		const complete = createSingleResolver(resolve);
		const title = Loc.getMessage('TASKS_V2_REMINDERS_CLEAR_EXCEPTIONS_TITLE') ?? '';
		const box = MessageBox.create({
			title,
			message: Loc.getMessage('TASKS_V2_REMINDERS_CLEAR_EXCEPTIONS_MESSAGE') ?? '',
			useAirDesign: true,
			popupOptions: createPopupOptions({
				id: clearExceptionsDialogId,
				title,
				onClose: () => complete(false),
			}),
			buttons: [
				createButton({
					text: Loc.getMessage('TASKS_V2_REMINDERS_CLEAR_EXCEPTIONS_CONFIRM') ?? '',
					color: ButtonColor.PRIMARY,
					dataset: {
						testid: 'tasks-reminders-clear-exceptions-confirm-btn',
					},
					onclick: () => {
						complete(true);
						box.close();
					},
				}),
				createCancelButton({
					text: Loc.getMessage('TASKS_V2_REMINDERS_CANCEL') ?? '',
					style: AirButtonStyle.OUTLINE,
					dataset: {
						testid: 'tasks-reminders-clear-exceptions-cancel-btn',
					},
					onclick: () => {
						complete(false);
						box.close();
					},
				}),
			],
		});

		box.show();
	});
}

function createSingleResolver<T>(resolve: (value: T) => void): (value: T) => void
{
	let isResolved = false;

	return (value: T): void => {
		if (isResolved)
		{
			return;
		}

		isResolved = true;
		resolve(value);
	};
}

function getScopeMessage(allowOccurrence: boolean, allowSeries: boolean): string
{
	if (!allowOccurrence)
	{
		return Loc.getMessage('TASKS_V2_REMINDERS_SCOPE_SERIES_ONLY_HINT') ?? '';
	}

	if (!allowSeries)
	{
		return Loc.getMessage('TASKS_V2_REMINDERS_SCOPE_OCCURRENCE_ONLY_HINT') ?? '';
	}

	return Loc.getMessage('TASKS_V2_REMINDERS_SCOPE_MESSAGE') ?? '';
}
