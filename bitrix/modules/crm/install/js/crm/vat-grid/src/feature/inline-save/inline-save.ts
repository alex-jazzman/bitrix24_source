import { Type } from 'main.core';

type GridRequestArgs = {
	gridId?: string,
	data?: Record<string, unknown>,
	cancelRequest?: boolean,
};

export type InlineFields = Record<string, Record<string, unknown>>;

export class InlineSave
{
	#gridId: string;
	#start: (ids: number[], fields: InlineFields) => boolean;
	#getSelectedIds: () => Array<string | number>;
	#isAllSelected: () => boolean;
	#onIntercept: () => void;
	#onInvalid: (reason: 'all' | 'invalid') => void;

	constructor(
		gridId: string,
		start: (ids: number[], fields: InlineFields) => boolean,
		getSelectedIds: () => Array<string | number>,
		isAllSelected: () => boolean,
		onIntercept: () => void,
		onInvalid: (reason: 'all' | 'invalid') => void,
	)
	{
		this.#gridId = gridId;
		this.#start = start;
		this.#getSelectedIds = getSelectedIds;
		this.#isAllSelected = isAllSelected;
		this.#onIntercept = onIntercept;
		this.#onInvalid = onInvalid;
		// eslint-disable-next-line @bitrix24/bitrix24-rules/no-bx
		BX.addCustomEvent(window, 'Grid::beforeRequest', this.#onBeforeRequest);
	}

	destroy(): void
	{
		// eslint-disable-next-line @bitrix24/bitrix24-rules/no-bx
		BX.removeCustomEvent(window, 'Grid::beforeRequest', this.#onBeforeRequest);
	}

	#onBeforeRequest = (_gridData: unknown, args: GridRequestArgs): void => {
		if (args?.gridId !== this.#gridId || !args.data)
		{
			return;
		}

		const data = args.data;
		const rawFields = data.FIELDS;
		if (data[`action_button_${this.#gridId}`] !== 'edit' || !Type.isPlainObject(rawFields))
		{
			return;
		}

		const selected = Array.isArray(data.ID) ? data.ID : this.#getSelectedIds();
		const ids = [...new Set(selected.map((value) => Number(value)))].filter(
			(id) => Number.isSafeInteger(id) && id > 0,
		);
		const fields: InlineFields = Object.create(null);
		for (const id of ids)
		{
			const value = (rawFields as Record<string, unknown>)[String(id)];
			if (Type.isPlainObject(value))
			{
				fields[String(id)] = { ...(value as Record<string, unknown>) };
			}
		}

		// The grid reads this flag from the same mutable request object.
		// eslint-disable-next-line no-param-reassign
		args.cancelRequest = true;
		this.#onIntercept();
		if (this.#isAllSelected())
		{
			this.#onInvalid('all');

			return;
		}

		if (ids.length > 0 && Object.keys(fields).length === ids.length)
		{
			try
			{
				if (this.#start(ids, fields))
				{
					return;
				}
			}
			catch
			{
				// The canceled grid request must still leave the editor usable.
			}
		}

		this.#onInvalid('invalid');
	};
}
