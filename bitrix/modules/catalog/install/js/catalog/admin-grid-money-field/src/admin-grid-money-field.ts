import { type BaseEvent, EventEmitter } from 'main.core.events';
import { Dom, Event, Type } from 'main.core';
import { CurrencyCore } from 'currency.currency-core';
import { formatMoneyForDisplay } from 'catalog.money-rounding';

const MONEY_FIELD_SELECTOR = '.main-grid-editor-money[data-catalog-admin-money="Y"]';
type CurrencyFormat = { DECIMALS?: number | string };
type PublicGridOwner = { publicMode?: boolean };
const registeredGridIds = new Set<string>();

EventEmitter.subscribe('Grid::beforeRequest', (event: BaseEvent): void => {
	const [gridData, request] = event.getData();
	const owner = window[request?.gridId] as unknown as PublicGridOwner | undefined;
	if (
		!registeredGridIds.has(request?.gridId)
		|| owner?.publicMode !== true
		|| Type.isStringFilled(request.url)
	)
	{
		return;
	}

	const baseUrl = gridData?.getParent()?.baseUrl;
	if (Type.isStringFilled(baseUrl))
	{
		request.url = baseUrl;
	}
});

export class AdminGridMoneyField
{
	gridId: string;
	grid: any = null;

	constructor(gridId: string)
	{
		this.gridId = gridId;
		registeredGridIds.add(gridId);
		Event.bind(document, 'input', this.handleMoneyInput, true);
		EventEmitter.subscribe('Grid.MoneyField::change', this.handleMoneyChange);
		EventEmitter.subscribe('Grid::beforeRequest', this.handleBeforeRequest);
	}

	getGrid(): any
	{
		this.grid ??= BX.Main.gridManager.getInstanceById(this.gridId);

		return this.grid;
	}

	getDecimals(currency: string): number
	{
		const decimals = (CurrencyCore.getCurrencyFormat(currency) as CurrencyFormat | null)?.DECIMALS;
		if (Type.isNumber(decimals))
		{
			return decimals;
		}

		if (Type.isStringFilled(decimals))
		{
			const parsed = Number.parseInt(decimals, 10);
			if (!Number.isNaN(parsed))
			{
				return parsed;
			}
		}

		return 2;
	}

	setSaleField(data: Record<string, any>, name: string, productId: string, priceTypeId: string, value: string): void
	{
		const fields = data[name] ?? {};
		const productFields = fields[productId] ?? {};
		Object.assign(productFields, { [priceTypeId]: value });
		Object.assign(fields, { [productId]: productFields });
		Object.assign(data, { [name]: fields });
	}

	setSalePriceData(field: HTMLElement, input: HTMLInputElement, raw: string, data: Record<string, any>): void
	{
		const match = /^CATALOG_PRICE\[(\d+)]\[(\d+)]$/.exec(input.name);
		const currencyControl = field.querySelector<HTMLElement>('.main-grid-editor-money-currency');
		if (!match || !currencyControl)
		{
			return;
		}

		const [, productId, priceTypeId] = match;
		this.setSaleField(data, 'CATALOG_PRICE', productId, priceTypeId, raw);
		this.setSaleField(data, 'CATALOG_CURRENCY', productId, priceTypeId, currencyControl.dataset.value ?? '');
		const hiddenFields = new Set([
			'CATALOG_old_PRICE',
			'CATALOG_old_CURRENCY',
			'CATALOG_PRICE_ID',
			'CATALOG_QUANTITY_FROM',
			'CATALOG_QUANTITY_TO',
			'CATALOG_EXTRA',
		]);
		field.querySelectorAll<HTMLInputElement>('input[type="hidden"]').forEach((hidden): void => {
			for (const name of hiddenFields)
			{
				if (hidden.name === `${name}[${productId}][${priceTypeId}]`)
				{
					this.setSaleField(data, name, productId, priceTypeId, hidden.value);

					break;
				}
			}
		});
	}

	handleMoneyInput = (event: { target: EventTarget | null }): void => {
		const input = event.target as HTMLElement | null;
		if (!Type.isElementNode(input) || !Dom.hasClass(input, 'main-grid-editor-money-price'))
		{
			return;
		}

		const field = input.closest(MONEY_FIELD_SELECTOR);
		if (field && this.getGrid()?.getContainer().contains(field))
		{
			field.setAttribute('data-money-raw', (input as HTMLInputElement).value);
		}
	};

	handleMoneyChange = async (event: BaseEvent): Promise<void> => {
		const { field, values } = event.getData();
		if (!Type.isElementNode(field) || !field.matches(MONEY_FIELD_SELECTOR)
			|| !this.getGrid()?.getContainer().contains(field))
		{
			return;
		}

		const currency = values.currency;
		if (field.dataset.moneyCurrency === currency)
		{
			return;
		}

		field.dataset.moneyCurrency = currency;
		const input = field.querySelector<HTMLInputElement>('.main-grid-editor-money-price');
		const currencyControl = field.querySelector<HTMLElement>('.main-grid-editor-money-currency');
		if (!input || !currencyControl)
		{
			return;
		}

		const raw = field.getAttribute('data-money-raw') ?? input.value;
		const previousInput = input.value;
		if (currency && !CurrencyCore.getCurrencyFormat(currency))
		{
			const loading = CurrencyCore.loadCurrencyFormat(currency);
			if (loading && Type.isFunction(loading.then))
			{
				await loading.then(() => null, () => null);
			}
		}

		if (
			this.getGrid()?.getContainer().contains(field)
			&& field.querySelector('.main-grid-editor-money-price') === input
			&& currencyControl.dataset.value === currency
			&& field.getAttribute('data-money-raw') === raw
			&& input.value === previousInput
		)
		{
			input.value = formatMoneyForDisplay(raw, this.getDecimals(currency));
		}
	};

	handleBeforeRequest = (event: BaseEvent): void => {
		const [, gridData] = event.getData();
		if (gridData?.gridId !== this.gridId || !gridData.data?.FIELDS)
		{
			return;
		}

		const grid = this.getGrid();
		for (const [rowId, rowFields] of Object.entries(gridData.data.FIELDS) as Array<[string, Record<string, any>]>)
		{
			const row = grid?.getRows().getById(rowId);
			if (!row?.isEdit())
			{
				continue;
			}

			row.getNode().querySelectorAll(MONEY_FIELD_SELECTOR).forEach((field: HTMLElement): void => {
				const cellName = field.getAttribute('data-name');
				const raw = field.getAttribute('data-money-raw');
				const priceInput = field.querySelector<HTMLInputElement>('.main-grid-editor-money-price');
				if (cellName === null || raw === null || !priceInput)
				{
					return;
				}

				const moneyData = rowFields[cellName];
				if (moneyData?.PRICE)
				{
					moneyData.PRICE.VALUE = raw;
				}

				this.setSalePriceData(field, priceInput, raw, gridData.data);

				const customFields = rowFields[`${cellName}_custom`];
				if (!customFields)
				{
					return;
				}

				for (const customField of Object.values(customFields) as Array<{ name?: string, value?: string }>)
				{
					if (customField?.name === priceInput.name)
					{
						customField.value = raw;

						break;
					}
				}

				if (Object.prototype.hasOwnProperty.call(customFields, priceInput.name))
				{
					customFields[priceInput.name] = raw;
				}
			});
		}
	};
}
