import { Dom, Event, Loc, Tag, Type } from 'main.core';

import { fillForgottenCell, fillStateCell } from './health-cells';

const ACTION_NAME = 'getTemplatesActivity';
const GRID_UPDATED_EVENT = 'Grid::updated';

const ACTIVITY_TEST_ID = 'bizproc-template-processes-activity';
const STATE_TEST_ID = 'bizproc-template-processes-state';
const FORGOTTEN_TEST_ID = 'bizproc-template-processes-forgotten';

/** The cells of the three columns the server drew in their loading state and nobody has filled yet. */
const LOADING_CELL_SELECTOR = [ACTIVITY_TEST_ID, STATE_TEST_ID, FORGOTTEN_TEST_ID]
	.map((testId) => `[data-testid="${testId}"][aria-busy="true"]`)
	.join(', ')
;

/** What a number becomes when nobody counted it: the cell does not make a zero up. */
const NO_NUMBER = '—';

/** The counts are whole, and BX.util.number_format falls back to two decimals and a dot for the groups. */
const DECIMALS = 0;
const DECIMAL_SEPARATOR = '.';

type ActivityItem = {
	templateId: number,
	running: number | null,
	started: number | null,
	forgotten?: number | null,
	state?: 'attention' | 'ok' | 'unknown',
};

type ActivityColumnOptions = {
	componentName: string,
	gridId: string,
	thousandsSeparator: string,
	onForgottenOpen?: (anchor: HTMLElement, templateId: number) => void,
};

export class ActivityColumn
{
	#componentName: string;
	#gridId: string;
	#thousandsSeparator: string;
	#requestNumber: number = 0;
	#onForgottenOpen: ?(anchor: HTMLElement, templateId: number) => void;

	constructor(options: ActivityColumnOptions)
	{
		this.#componentName = options.componentName;
		this.#gridId = options.gridId;
		// an empty string is a legal separator of a culture, so the type is checked instead of truthiness
		this.#thousandsSeparator = Type.isString(options.thousandsSeparator) ? options.thousandsSeparator : '';
		this.#onForgottenOpen = Type.isFunction(options.onForgottenOpen) ? options.onForgottenOpen : null;
	}

	/**
	 * The ajax reload of the grid replaces the rows and does not run the script of the template again, so
	 * the new cells are asked for here. Grid::updated is global: the id of the grid is checked. The grid
	 * fires it the legacy way, and other modules re-emit it through EventEmitter, so both payloads are read.
	 */
	subscribe(): void
	{
		Event.EventEmitter.subscribe(GRID_UPDATED_EVENT, (event) => {
			const payload = event.getCompatData() ?? event.getData();
			const grid = Type.isArray(payload) ? payload[0] : payload;

			if (grid?.getId?.() === this.#gridId)
			{
				this.load();
			}
		});
	}

	/**
	 * One request for the whole rendering, whatever the number of its rows and of the columns shown: the
	 * activity, the state and the forgotten processes share it. Only the answer of the latest request is
	 * laid out: an earlier one belongs to rows that may have left the page already.
	 */
	load(): Promise<void>
	{
		return this.#requestLoadingCells().then(() => {});
	}

	/**
	 * Asks again for the state and the forgotten processes of one template, after a bulk action changed
	 * them: its two cells go back to their loading state and are filled by the request load() sends. The
	 * answer is fresh when no later request has gone since; then the new number of the forgotten processes
	 * is given back, or null when the cell has no number to open.
	 */
	reloadTemplate(templateId: number): Promise<{ fresh: boolean, anchor: ?HTMLElement }>
	{
		const cells = [STATE_TEST_ID, FORGOTTEN_TEST_ID]
			.map((testId) => this.#cellOf(testId, templateId))
			.filter((cell) => Type.isDomNode(cell))
		;

		if (cells.length === 0)
		{
			return Promise.resolve({ fresh: false, anchor: null });
		}

		cells.forEach((cell) => this.#unsettle(cell));

		return this.#requestLoadingCells().then((fresh) => {
			const anchor = fresh
				? this.#cellOf(FORGOTTEN_TEST_ID, templateId)?.querySelector('[data-role="open-forgotten"]')
				: null
			;

			return { fresh, anchor: anchor ?? null };
		});
	}

	/** Resolves whether the answer was laid out, that is whether no later request had gone by then. */
	#requestLoadingCells(): Promise<boolean>
	{
		this.#requestNumber++;
		const requestNumber = this.#requestNumber;

		const cells = [...document.querySelectorAll(LOADING_CELL_SELECTOR)];
		const templateIds = this.#collectTemplateIds(cells);

		if (templateIds.length === 0)
		{
			return Promise.resolve(true);
		}

		return BX.ajax.runComponentAction(this.#componentName, ACTION_NAME, {
			mode: 'class',
			data: { templateIds },
		})
			.then((response) => this.#readItems(response?.data))
			.catch(() => new Map())
			.then((items: Map<number, ActivityItem>) => {
				if (requestNumber !== this.#requestNumber)
				{
					return false;
				}

				cells.forEach((cell) => this.#fillCell(cell, items.get(this.#templateIdOf(cell)) ?? null));

				return true;
			})
		;
	}

	#cellOf(testId: string, templateId: number): ?HTMLElement
	{
		return document.querySelector(`[data-testid="${testId}"][data-template-id="${Number(templateId)}"]`);
	}

	/**
	 * Gives the cell back the loading state the server draws: busy, with a skeleton in its value slot.
	 * Cleaning the slot takes the old number out, so the list cannot stay bound to it.
	 */
	#unsettle(cell: HTMLElement): void
	{
		const block = cell.dataset.testid;
		const slot = cell.querySelector('[data-role="value"]') ?? cell;

		Dom.clean(slot);
		Dom.append(Tag.render`<span class="${block}__skeleton" aria-hidden="true"></span>`, slot);
		Dom.attr(cell, 'aria-busy', 'true');
	}

	#collectTemplateIds(cells: HTMLElement[]): number[]
	{
		const templateIds = cells.map((cell) => this.#templateIdOf(cell)).filter((id) => id > 0);

		return [...new Set(templateIds)];
	}

	#templateIdOf(cell: HTMLElement): number
	{
		const templateId = Number(cell.dataset.templateId);

		return Number.isInteger(templateId) ? templateId : 0;
	}

	/** An answer of another shape is read as an answer about no template at all. */
	#readItems(data): Map<number, ActivityItem>
	{
		const items = new Map();

		if (!Type.isPlainObject(data) || !Type.isArray(data.items))
		{
			return items;
		}

		data.items.forEach((item) => {
			if (Type.isPlainObject(item) && Type.isNumber(item.templateId))
			{
				items.set(item.templateId, item);
			}
		});

		return items;
	}

	#fillCell(cell: HTMLElement, item: ActivityItem | null): void
	{
		switch (cell.dataset.testid)
		{
			case STATE_TEST_ID:
				fillStateCell(cell, item?.state ?? null);
				break;

			case FORGOTTEN_TEST_ID:
				fillForgottenCell(cell, Type.isNumber(item?.forgotten) ? item.forgotten : null, {
					format: (value) => this.#formatNumber(value),
					onOpen: this.#onForgottenOpen,
				});
				break;

			default:
				this.#fill(cell, item);
		}
	}

	/** Writing a line takes the skeleton of the loading state out with it. */
	#fill(cell: HTMLElement, item: ActivityItem | null): void
	{
		const running = Type.isNumber(item?.running) ? this.#formatNumber(item.running) : NO_NUMBER;

		this.#setLine(cell, 'running', Loc.getMessage(
			'BIZPROC_TEMPLATE_PROCESSES_ACTIVITY_RUNNING',
			{ '#COUNT#': running },
		));
		this.#setLine(cell, 'started', this.#describeStarts(item?.started));

		Dom.attr(cell, 'aria-busy', null);
	}

	/** A missing number of the starts means an uncovered window or a failed read - both are "unavailable". */
	#describeStarts(started: number | null): string
	{
		if (!Type.isNumber(started))
		{
			return Loc.getMessage('BIZPROC_TEMPLATE_PROCESSES_ACTIVITY_UNAVAILABLE');
		}

		if (started === 0)
		{
			return Loc.getMessage('BIZPROC_TEMPLATE_PROCESSES_ACTIVITY_NO_STARTS');
		}

		const starts = Loc.getMessagePlural(
			'BIZPROC_TEMPLATE_PROCESSES_ACTIVITY_STARTS',
			started,
			{ '#COUNT#': this.#formatNumber(started) },
		);

		return Loc.getMessage('BIZPROC_TEMPLATE_PROCESSES_ACTIVITY_STARTED', { '#VALUE#': starts });
	}

	/** A portal running thousands of processes reads its numbers grouped the way its culture groups them. */
	#formatNumber(value: number): string
	{
		return BX.util.number_format(value, DECIMALS, DECIMAL_SEPARATOR, this.#thousandsSeparator);
	}

	#setLine(cell: HTMLElement, role: string, text: string): void
	{
		const line = cell.querySelector(`[data-role="${role}"]`);

		if (Type.isDomNode(line))
		{
			line.textContent = text;
		}
	}
}
