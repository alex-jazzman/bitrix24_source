import { Runtime } from 'main.core';

export type SelectUsers = (options: { target: HTMLElement, selectedIds: Array<number> }) => Promise<Array<number>>;

/**
 * The dialog is passed in rather than imported: `ui.entity-selector` is loaded on the first «Add» only, and the
 * harness of the unit tests of a template cannot reach the namespaces of extensions.
 */
export function createSelectUsers(Dialog: Function): SelectUsers
{
	return ({ target, selectedIds }) => new Promise((resolve) => {
		const known = new Set(selectedIds.map((id) => Number(id)));

		const dialog = new Dialog({
			targetNode: target,
			context: 'bp-workflow-observers',
			entities: [{ id: 'user' }],
			multiple: true,
			enableSearch: true,
			preselectedItems: selectedIds.map((id) => ['user', id]),
			events: {
				onHide: (event) => {
					const picked = dialog.getSelectedItems()
						.filter((item) => item.getEntityId() === 'user')
						.map((item) => Number(item.getId()))
						.filter((id) => Number.isInteger(id) && id > 0 && !known.has(id))
					;

					event.getTarget().destroy();
					// the popup of the dialog does not give the focus back without a tag selector of its own
					if (target.isConnected)
					{
						target.focus();
					}
					resolve([...new Set(picked)]);
				},
			},
		});

		dialog.show();
	});
}

export function loadSelectUsers(): Promise<SelectUsers>
{
	return Runtime.loadExtension('ui.entity-selector').then(({ Dialog }) => createSelectUsers(Dialog));
}
