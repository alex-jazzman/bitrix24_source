import { Router } from 'crm.router';

export function collectCategoryHrefs(menuItems)
{
	const hrefs = new Map();
	for (const item of menuItems)
	{
		const match = /^toolbar-category-(\d+)$/.exec(item.id ?? '');
		if (match)
		{
			hrefs.set(Number(match[1]), item.options?.href ?? '');
		}
	}

	return hrefs;
}

export function resolveDealCategoryHref(categoryId, previousHrefs)
{
	return previousHrefs.get(categoryId) || (Router.Instance.getDealKanbanUrl(categoryId)?.toString() ?? '');
}
