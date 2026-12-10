export class StockFilter
{
	#filterId;
	#filter = null;
	constructor(filterId)
	{
		this.#filterId = filterId;
	}

	destroy()
	{
		this.#filter = null;
	}

	#getFilter()
	{
		this.#filter ??= BX.Main?.filterManager?.getById?.(this.#filterId) ?? null;

		return this.#filter;
	}

	restoreLocal(snapshot)
	{
		const filter = this.#getFilter();
		if (!filter)
		{
			return;
		}
		const fields = {
			...snapshot.native?.fields,
			FIND: snapshot.native?.find ?? '',
		};
		filter.getApi().setFields(fields);
		const input = filter.getSearch?.().getInput?.();
		if (input)
		{
			input.value = snapshot.native?.find ?? '';
		}
	}

	captureNative()
	{
		const filter = this.#getFilter();
		const rawFields = filter?.getFilterFieldsValues?.() ?? {};
		const fields = Object.fromEntries(
			Object.entries(rawFields)
				.filter(([key]) => this.#isAllowedField(key)),
		);
		const find = String(rawFields.FIND ?? filter?.getSearch?.().getInput?.().value ?? '');

		return {
			fields,
			find,
			preset:
			{
				id: null,
				fingerprint: null,
			},
		};
	}

	#isAllowedField(field)
	{
		return ['ENTRY_CATEGORY_ID', 'AUTHOR_ID', 'CLIENT', 'ACTIVITY'].includes(field)
			|| /^CREATED(?:_|$)/.test(field);
	}

	applyNativeChange(patch)
	{
		const filter = this.#getFilter();
		if (!filter)
		{
			return Promise.reject(new Error('Timeline stock filter is not ready'));
		}
		filter.getPopup();
		const native = this.captureNative();
		const fields = {
			...native.fields,
			...patch.fields,
		};
		const find = patch.find === undefined ? native.find : String(patch.find);
		Object.keys(fields).forEach((key) => fields[key] === undefined && delete fields[key]);
		const input = filter.getSearch?.().getInput?.();
		if (input)
		{
			input.value = find;
		}
		const appliedFields = {
			...fields,
			FIND: find,
		};
		const api = filter.getApi();
		api.setFields(appliedFields);
		api.setFilter(
			{
				preset_id: 'tmp_filter',
				checkFields: false,
			},
		);

		return Promise.resolve();
	}

	toggle(bindNode)
	{
		const filter = this.#getFilter();
		if (!filter || !bindNode)
		{
			return false;
		}
		const popup = filter.getPopup();
		if (popup.isShown())
		{
			filter.closePopup();

			return false;
		}

		if (popup.bindElement !== bindNode)
		{
			popup.setBindElement(bindNode);
		}
		popup.adjustPosition({ forceBindPosition: true });
		filter.showPopup();

		return true;
	}
}
