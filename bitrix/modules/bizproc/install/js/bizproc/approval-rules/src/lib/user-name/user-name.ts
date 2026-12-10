import { Type } from 'main.core';
import { Dialog, type DialogOptions } from 'ui.entity-selector';

import { SELECTOR_CONTEXT, USER_ENTITY } from '../../const/approval';

/**
 * Names of employees by their ids. The actions of `bizproc.ApprovalRules` answer with ids alone, and
 * the names come from the very providers of `ui.entity-selector` every picker of the portal is built
 * on: a dialog that is never shown resolves the ids and is released right away.
 */

type NameItem = {
	getTitle: () => string,
};

type NameDialog = {
	getItem: (item: [string, number]) => NameItem | null,
	destroy: () => void,
};

export type NameDialogFactory = (
	userIds: number[],
	events: { onLoad: () => void, onLoadError: () => void },
) => NameDialog;

/**
 * A name asked for once serves the whole life of the editor. A miss is remembered as well - an id
 * the providers do not know (a deleted employee) is not asked for again on every redraw.
 */
const NAMES: Map<number, string | null> = new Map();

function createNameDialog(
	userIds: number[],
	events: { onLoad: () => void, onLoadError: () => void },
): NameDialog
{
	// the dialog is never shown, so it needs no node to be shown at
	const options = {
		context: SELECTOR_CONTEXT,
		preselectedItems: userIds.map((userId: number) => [USER_ENTITY, userId]),
		entities: [{ id: USER_ENTITY }],
		events,
	};

	return new Dialog(options as unknown as DialogOptions) as unknown as NameDialog;
}

function loadNames(userIds: number[], createDialog: NameDialogFactory): Promise<void>
{
	return new Promise((resolve) => {
		let dialog: NameDialog | null = null;
		const finish = (read: boolean) => {
			if (read)
			{
				userIds.forEach((userId: number) => {
					NAMES.set(userId, dialog?.getItem([USER_ENTITY, userId])?.getTitle() ?? null);
				});
			}

			dialog?.destroy();
			resolve();
		};

		dialog = createDialog(userIds, {
			onLoad: () => finish(true),
			// a broken load leaves nothing remembered, so the next call asks for the names again
			onLoadError: () => finish(false),
		});
	});
}

function readNames(userIds: number[]): Map<number, string>
{
	const names: Map<number, string> = new Map();

	userIds.forEach((userId: number) => {
		const name = NAMES.get(userId);
		if (Type.isStringFilled(name))
		{
			names.set(userId, name as string);
		}
	});

	return names;
}

/**
 * @param userIds ids of the employees the names are asked for
 * @param createDialog the factory of the resolving dialog; the tests hand their own
 * @return the names that are known, by id; an id nobody knows is simply absent
 */
export async function resolveUserNames(
	userIds: number[],
	createDialog: NameDialogFactory = createNameDialog,
): Promise<Map<number, string>>
{
	const unknown = [...new Set(userIds)].filter((userId: number) => userId > 0 && !NAMES.has(userId));
	if (unknown.length > 0)
	{
		await loadNames(unknown, createDialog);
	}

	return readNames(userIds);
}
