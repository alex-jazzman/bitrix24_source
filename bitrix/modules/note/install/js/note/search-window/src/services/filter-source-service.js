import { ajax, Event, Loc, Type } from 'main.core';

export class FilterSourceService
{
	#dynamicSearch = {};

	load(kind, { signal } = {})
	{
		return this.#request(kind, null, signal);
	}

	search(kind, query, { signal } = {})
	{
		return this.#request(kind, query, signal);
	}

	isDynamicSearch(kind)
	{
		return this.#dynamicSearch[kind] !== false;
	}

	#entity(kind)
	{
		if (kind === 'collection')
		{
			return {
				id: 'note-collection',
				options: { accessLevel: 'view' },
				dynamicLoad: true,
				dynamicSearch: true,
				fillRecentItems: false,
			};
		}

		return { id: 'note-user', options: { activeUsers: null }, dynamicLoad: true, dynamicSearch: true };
	}

	async #request(kind, query, signal)
	{
		const entity = this.#entity(kind);
		const json = { dialog: { id: 'note-search-window-filter', entities: [entity] } };

		const userId = Number(Loc.getMessage('USER_ID'));
		if (kind === 'people' && userId > 0)
		{
			json.dialog.preselectedItems = [['note-user', userId]];
		}

		if (!Type.isNull(query))
		{
			json.searchQuery = { queryWords: query.trim().split(/\s+/).filter(Boolean), query };
		}

		const response = await this.#send(
			Type.isNull(query) ? 'ui.entityselector.load' : 'ui.entityselector.doSearch',
			json,
			signal,
		);
		const dialog = response?.data?.dialog;
		if (!dialog || (Type.isArrayFilled(dialog.errors)))
		{
			throw new Error(dialog?.errors?.[0]?.message || 'Filter request failed');
		}
		const metadata = dialog.entities?.find((item) => item.id === entity.id);
		if (metadata)
		{
			this.#dynamicSearch[kind] = metadata.dynamicSearch;
		}

		return (dialog.items ?? []).filter((item) => item.entityId === entity.id).map((item) => ({
			id: Number(item.id),
			title: item.title,
			...(kind === 'collection' ? { emoji: item.customData?.emoji ?? '' } : {
				avatar: item.avatar ?? '',
				...(item.customData?.color ? { color: item.customData.color } : {}),
			}),
		}));
	}

	#send(action, json, signal)
	{
		let xhr = null;
		let abort = null;
		const request = new Promise((resolve, reject) => {
			abort = () => {
				reject(new DOMException('Request aborted', 'AbortError'));
				xhr?.abort();
			};

			if (signal?.aborted)
			{
				abort();

				return;
			}

			if (signal)
			{
				Event.bind(signal, 'abort', abort, { once: true });
			}
			Promise.resolve(ajax.runAction(action, {
				json,
				onrequeststart: (requestXhr) => {
					xhr = requestXhr;
					if (signal?.aborted)
					{
						xhr.abort();
					}
				},
			})).then(resolve).catch(reject);
		});

		return request.finally(() => {
			if (signal)
			{
				Event.unbind(signal, 'abort', abort);
			}
		});
	}
}
