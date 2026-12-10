import { Loc, Reflection, Runtime, Text } from 'main.core';

// The classes of the message box are read off their globals when a dialog opens, as in forgotten-list.js;
// the bare import keeps the extension among the dependencies of the template.
import 'ui.dialogs.messagebox';

// The employee picker is loaded only when an employee is to be picked: the list does not need it otherwise.
const EMPLOYEE_PICKER_EXTENSION = 'ui.entity-selector';

export type Employee = {
	id: number,
	name: string,
};

/** Asks to stop the given number of processes; a refusal, the cross and Esc answer false. */
export function confirmStop(count: number): Promise<boolean>
{
	return askToConfirm(
		Loc.getMessage('BIZPROC_TEMPLATE_PROCESSES_BULK_STOP_CONFIRM_TITLE'),
		Loc.getMessagePlural('BIZPROC_TEMPLATE_PROCESSES_BULK_STOP_CONFIRM', count, { '#COUNT#': String(count) }),
		Loc.getMessage('BIZPROC_TEMPLATE_PROCESSES_BULK_STOP_CONFIRM_BUTTON'),
	);
}

/** Asks to hand the tasks of the given number of processes over to the employee. */
export function confirmDelegate(count: number, employeeName: string): Promise<boolean>
{
	// the message box writes its message as markup
	return askToConfirm(
		Loc.getMessage('BIZPROC_TEMPLATE_PROCESSES_BULK_DELEGATE_CONFIRM_TITLE'),
		Loc.getMessagePlural(
			'BIZPROC_TEMPLATE_PROCESSES_BULK_DELEGATE_CONFIRM',
			count,
			{ '#COUNT#': String(count), '#NAME#': Text.encode(employeeName) },
		),
		Loc.getMessage('BIZPROC_TEMPLATE_PROCESSES_BULK_DELEGATE'),
	);
}

/**
 * Lets one employee of the intranet be picked; a picker closed without a choice answers null.
 * The picker is loaded first, and a failed load rejects, so the caller gives its panel back.
 */
export function pickEmployee(anchor: HTMLElement): Promise<Employee | null>
{
	return Runtime.loadExtension(EMPLOYEE_PICKER_EXTENSION).then(({ Dialog }) => showEmployeePicker(Dialog, anchor));
}

function showEmployeePicker(Dialog: Function, anchor: HTMLElement): Promise<Employee | null>
{
	return new Promise((resolve) => {
		let settled = false;
		const settle = (employee: Employee | null): void => {
			if (!settled)
			{
				settled = true;
				resolve(employee);
			}
		};

		const dialog = new Dialog({
			targetNode: anchor,
			multiple: false,
			// the search field takes the focus, so a typed space goes into it instead of picking the highlighted one
			enableSearch: true,
			entities: [
				{
					id: 'user',
					options: {
						intranetUsersOnly: true,
						emailUsers: false,
						inviteEmployeeLink: false,
						inviteGuestLink: false,
					},
				},
			],
			events: {
				'Item:onSelect': (event) => {
					const { item } = event.getData();

					settle({ id: Number(item.getId()), name: String(item.getTitle()) });
				},
				// the picker of a single choice hides right after the choice, so the hide comes after it
				onHide: () => {
					settle(null);
					dialog.destroy();
				},
			},
		});

		dialog.show();
	});
}

/** Tells the most processes one action takes; resolves when the message is closed. */
export function showLimit(limit: number): Promise<void>
{
	const { MessageBox, MessageBoxButtons } = Reflection.getClass('BX.UI.Dialogs');

	return new Promise((resolve) => {
		const messageBox = new MessageBox({
			message: Loc.getMessage('BIZPROC_TEMPLATE_PROCESSES_BULK_LIMIT', { '#LIMIT#': String(limit) }),
			buttons: MessageBoxButtons.OK,
			useAirDesign: true,
			popupOptions: {
				closeByEsc: true,
				events: {
					onClose: () => resolve(),
				},
			},
		});

		messageBox.show();
	});
}

/**
 * The confirmation of MessageBox.confirm, built by hand for the options it does not take: Esc closes it,
 * and every way of closing it settles the answer.
 */
function askToConfirm(title: string, message: string, okCaption: string): Promise<boolean>
{
	const { MessageBox, MessageBoxButtons } = Reflection.getClass('BX.UI.Dialogs');

	return new Promise((resolve) => {
		let confirmed = false;

		const messageBox = new MessageBox({
			message,
			title,
			okCaption,
			buttons: MessageBoxButtons.OK_CANCEL,
			useAirDesign: true,
			onOk: () => {
				confirmed = true;

				return true;
			},
			popupOptions: {
				closeByEsc: true,
				events: {
					onClose: () => resolve(confirmed),
				},
			},
		});

		messageBox.show();
	});
}
