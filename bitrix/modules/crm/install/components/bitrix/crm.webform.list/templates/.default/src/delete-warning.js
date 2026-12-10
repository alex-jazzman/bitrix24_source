import { ajax as Ajax, Loc, Text, Type } from 'main.core';

export function normalizeFormIds(ids: Array): number[]
{
	if (!Type.isArray(ids))
	{
		return [];
	}

	return ids
		.map((id) => parseInt(id, 10))
		.filter((id) => id > 0)
	;
}

export function loadFormBindings(formIds: number[]): Promise<Array>
{
	if (formIds.length === 0)
	{
		return Promise.resolve([]);
	}

	// ids go as form data: a JSON body is not bound to the action arguments;
	// BX.Promise does not wait for a returned promise, so the chain is native
	return Promise.resolve(Ajax.runAction('crm.api.startCatalog.getFormBindings', {
		data: { formIds },
	}))
		.then((response) => {
			const bindings = response?.data?.bindings;

			return Type.isArray(bindings) ? bindings : [];
		})
		.catch(() => [])
	;
}

export function getBoundTypeTitles(bindings: Array): string[]
{
	const titles = [];
	bindings.forEach((binding) => {
		const types = Type.isArray(binding?.types) ? binding.types : [];
		types.forEach((type) => {
			const title = type?.title;
			if (Type.isStringFilled(title) && !titles.includes(title))
			{
				titles.push(title);
			}
		});
	});

	return titles;
}

/**
 * Asks which smart processes create their items by the forms and passes the warning text to the confirm.
 * When the feature is off, there is no lookup and the confirm gets null.
 * When there are no bindings or the request fails, the confirm also gets null.
 */
export function confirmFormsDelete(
	formIds: number[],
	boundMessageCode: string,
	showConfirm: (message: ?string) => Promise,
	isSmartProcessStartFormsEnabled: boolean = false,
): Promise
{
	if (!isSmartProcessStartFormsEnabled)
	{
		return Promise.resolve(showConfirm(null));
	}

	return loadFormBindings(formIds).then((bindings) => {
		const titles = getBoundTypeTitles(bindings);
		if (titles.length === 0)
		{
			return showConfirm(null);
		}

		return showConfirm(Loc.getMessage(boundMessageCode, {
			'#TYPES#': titles.map((title) => Text.encode(title)).join(', '),
		}));
	});
}

/**
 * Deletes exactly the forms the warning was built for: the selection is taken once before the bindings request,
 * when enabled, and is not read again after the confirm. The request goes to the same group delete handler as
 * removeSelected().
 */
export function removeSelectedForms(
	grid: ?Object,
	showConfirm: (message: ?string) => Promise,
	isSmartProcessStartFormsEnabled: boolean = false,
): Promise
{
	const formIds = normalizeFormIds(grid ? grid.getRows().getSelectedIds() : []);

	// eslint-disable-next-line @bitrix24/bitrix24-rules/no-native-dialogs
	return confirmFormsDelete(
		formIds,
		'CRM_WEBFORM_LIST_DELETE_LIST_BOUND_CONFIRM',
		showConfirm,
		isSmartProcessStartFormsEnabled,
	).then(() => {
		if (grid && formIds.length > 0)
		{
			grid.sendRowAction('delete', { ID: formIds });
		}
	});
}
