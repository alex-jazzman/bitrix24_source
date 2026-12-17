import { Dom, Event, Loc, Reflection } from 'main.core';
import { EventEmitter, type BaseEvent } from 'main.core.events';
import { LiveAnnouncer } from 'ui.a11y';

import {
	isConfirmRequiredError,
	isDeniedError,
	isInUseError,
	isNotFoundError,
	RuleError,
} from '../../const/rule-error/rule-error';
import { rowRuleService } from '../../infrastructure/service/row-rule-service/row-rule-service';
import { notifyFailure } from '../../lib/notify-failure/notify-failure';
import { RowRulePopup } from '../rule-popup/rule-popup';
import { showDeleteConfirm } from './delete-confirm';

export type RowRulesGridParams = {
	gridId: string,
	// Shows the page anew: the state of a section without the right or the feature is decided by the page.
	reloadPage?: () => void,
};

type Grid = {
	getId: () => string,
	getContainer: () => HTMLElement | null,
	reload: (url?: string) => void,
};

type Filter = {
	getFilterFieldsValues: () => Record<string, unknown>,
	getApi: () => { extendFilter: (fields: Record<string, unknown>) => void },
};

/**
 * The payload of a user cell of the grid: a click on a user marked in the filter takes them out of it.
 */
export type UserCellPayload = {
	ID: number,
	TITLE: string,
	IS_FILTERED: boolean,
};

type GridData = {
	getParent: () => Grid,
	getResponse: () => Element | null,
};

const CREATE_BUTTON_SELECTOR = 'button[onclick*="RowRulesGrid.Instance.create"]';
// The grid keeps a hidden template row for the rows it adds itself; it is not a rule.
const ROW_SELECTOR = '.main-grid-row-body[data-id]:not([hidden])';
const ROW_ACTION_SELECTOR = '.main-grid-row-action-button';
// A click on these does its own thing and does not open the rule.
const ROW_CONTROL_SELECTOR = [
	'a, button, input, select, textarea, label, [role="button"], [data-bic-focus-role]',
	ROW_ACTION_SELECTOR,
].join(', ');
const AUTHOR_FIELD_ID = 'CREATED_BY_ID';
const EDITOR_FIELD_ID = 'UPDATED_BY_ID';

function getMessage(code: string): string
{
	return Loc.getMessage(code) ?? '';
}

/**
 * Actions of the main.ui.grid of the row rules: the create button and the row menu call it.
 * The grid is reloaded after a rule is saved or deleted; there is no optimistic update.
 */
export class RowRulesGrid
{
	static Instance: RowRulesGrid | null = null;

	readonly #gridId: string;
	readonly #reloadPage: () => void;
	#lastRequest: GridData | null = null;

	constructor(params: RowRulesGridParams)
	{
		this.#gridId = params.gridId;
		this.#reloadPage = params.reloadPage ?? ((): void => window.location.reload());
	}

	/**
	 * Without the right or the feature the page answers a request of the grid with its own state instead of the grid:
	 * then the whole page is shown anew, the same as on its load.
	 */
	bindGridEvents(): void
	{
		const container = this.#gridContainer();
		if (container)
		{
			Event.bind(container, 'click', (event: MouseEvent): void => this.#handleRowClick(event));
		}

		EventEmitter.subscribe('Grid::beforeRequest', (event: BaseEvent): void => {
			const [data] = event.getCompatData() as [GridData];
			if (data?.getParent?.()?.getId() === this.#gridId)
			{
				this.#lastRequest = data;
			}
		});
		EventEmitter.subscribe('Grid::updated', (event: BaseEvent): void => {
			const [grid] = event.getCompatData() as [Grid];
			if (grid?.getId?.() !== this.#gridId || this.#lastRequest === null)
			{
				return;
			}

			const hasGrid = this.#lastRequest.getResponse() !== null;
			this.#lastRequest = null;
			if (!hasGrid)
			{
				this.#reloadPage();
			}
		});
	}

	create(): RowRulePopup
	{
		return this.#openPopup(null);
	}

	open(id: number): RowRulePopup
	{
		return this.#openPopup(id);
	}

	// A new rule with the definition of the given one; the original is left as it is.
	copy(id: number): RowRulePopup
	{
		return RowRulePopup.open({
			copyOf: id,
			onSaved: (): void => this.reload(),
			onGone: (): void => this.reload(),
			onDenied: (): void => this.#reloadPage(),
		});
	}

	/**
	 * An unused rule is deleted at once. A used one is deleted after the user confirms the cells it is removed from:
	 * the server answers with them and a token, the token deletes it. A failure offers a retry unless it is a refusal.
	 */
	async remove(id: number, confirmToken?: string): Promise<void>
	{
		const rowIndex = this.#rows().findIndex((row) => row.dataset.id === String(id));
		try
		{
			await rowRuleService.delete(id, confirmToken);
		}
		catch (reason)
		{
			const error = RuleError.from(reason);
			if (isConfirmRequiredError(error) && error.confirmToken !== null)
			{
				// The places changed since the last question: the new ones are asked about again.
				const isConfirmed = await showDeleteConfirm(
					error.places,
					error.usageCount ?? error.places.length,
					(): HTMLElement | null => this.#rowActionButton(id),
				);
				if (isConfirmed)
				{
					await this.remove(id, error.confirmToken);
				}

				return;
			}

			if (isInUseError(error))
			{
				// The rule became used, and the user may not edit table rights: the row shows it once reloaded.
				this.reload();
				notifyFailure(error.message, null);

				return;
			}

			if (isNotFoundError(error))
			{
				// Someone else has deleted it already: the grid only has to catch up.
				this.reload();
				notifyFailure(error.message, null);

				return;
			}

			if (isDeniedError(error))
			{
				this.#reloadPage();

				return;
			}

			notifyFailure(error.message, (): void => void this.remove(id, confirmToken));

			return;
		}

		// The menu of the deleted row was the focus: it goes to a row left in its place or to the create button.
		this.reload((): void => this.#focusAfterRemove(rowIndex));
		LiveAnnouncer.announce(getMessage('BICONNECTOR_ROW_RULES_DELETED_ARIA'));
	}

	/**
	 * The author cell puts its author into the filter or takes them out of it, as the other grids of the workplace do.
	 */
	handleCreatedByClick(user: UserCellPayload): void
	{
		this.#toggleUserInFilter(AUTHOR_FIELD_ID, user);
	}

	/**
	 * The same for the user who changed a rule last.
	 */
	handleUpdatedByClick(user: UserCellPayload): void
	{
		this.#toggleUserInFilter(EDITOR_FIELD_ID, user);
	}

	reload(onUpdated?: () => void): void
	{
		const gridManager = Reflection.getClass('BX.Main.gridManager') as {
			getInstanceById: (id: string) => Grid | null,
		} | null;
		const grid = gridManager?.getInstanceById(this.#gridId) ?? null;
		if (grid === null)
		{
			return;
		}

		if (onUpdated)
		{
			// The reload of main.ui.grid takes no callback: the end of it is the event of the grid.
			const handler = (event: BaseEvent): void => {
				const [updated] = event.getCompatData() as [Grid];
				if (updated?.getId?.() === this.#gridId)
				{
					EventEmitter.unsubscribe('Grid::updated', handler);
					onUpdated();
				}
			};
			EventEmitter.subscribe('Grid::updated', handler);
		}

		grid.reload();
	}

	/**
	 * A click on a row opens its rule; the menu of the row stays the way to it from the keyboard.
	 */
	#handleRowClick(event: MouseEvent): void
	{
		if (!(event.target instanceof Element) || event.target.closest(ROW_CONTROL_SELECTOR) !== null)
		{
			return;
		}

		const row = event.target.closest<HTMLElement>(ROW_SELECTOR);
		const id = Number.parseInt(row?.dataset.id ?? '', 10);
		const isTextSelected = (window.getSelection()?.toString() ?? '') !== '';
		if (!(id > 0) || isTextSelected)
		{
			return;
		}

		this.open(id);
	}

	#gridContainer(): HTMLElement | null
	{
		const gridManager = Reflection.getClass('BX.Main.gridManager') as {
			getInstanceById: (id: string) => Grid | null,
		} | null;

		return gridManager?.getInstanceById(this.#gridId)?.getContainer() ?? null;
	}

	#rows(): HTMLElement[]
	{
		const container = this.#gridContainer();

		return container ? [...container.querySelectorAll<HTMLElement>(ROW_SELECTOR)] : [];
	}

	// "Cancel" leaves the row in place: the focus goes back to its menu button, the menu itself is closed already.
	#rowActionButton(id: number): HTMLElement | null
	{
		const row = this.#rows().find((node) => node.dataset.id === String(id));

		return row?.querySelector<HTMLElement>(ROW_ACTION_SELECTOR)
			?? [...document.querySelectorAll<HTMLElement>(CREATE_BUTTON_SELECTOR)].find((button) => Dom.isShown(button))
			?? null;
	}

	#focusAfterRemove(rowIndex: number): void
	{
		const rows = this.#rows();
		const row = rows[Math.min(Math.max(rowIndex, 0), rows.length - 1)] ?? null;
		// The stub of an empty grid repeats the create button of the toolbar, so the one shown is taken.
		const target = row?.querySelector<HTMLElement>(ROW_ACTION_SELECTOR)
			?? [...document.querySelectorAll<HTMLElement>(CREATE_BUTTON_SELECTOR)].find((button) => Dom.isShown(button));
		if (!target)
		{
			return;
		}

		// The first answer of the grid brings its load animation, which keeps the grid hidden for a moment, and a hidden
		// element takes no focus: then the focus waits for the end of the animation.
		const container = this.#gridContainer();
		if (container && getComputedStyle(target).visibility === 'hidden')
		{
			Event.bindOnce(container, 'animationend', (): void => target.focus());

			return;
		}

		target.focus();
	}

	#toggleUserInFilter(fieldId: string, user: UserCellPayload): void
	{
		const filterManager = Reflection.getClass('BX.Main.filterManager') as {
			getById: (id: string) => Filter | null,
		} | null;
		const filter = filterManager?.getById(this.#gridId) ?? null;
		if (filter === null)
		{
			return;
		}

		const fields = filter.getFilterFieldsValues();
		let values = Array.isArray(fields[fieldId]) ? [...fields[fieldId] as Array<string | number>] : [];
		let labels = Array.isArray(fields[`${fieldId}_label`]) ? [...fields[`${fieldId}_label`] as string[]] : [];
		const isUser = (value: string | number): boolean => Number.parseInt(String(value), 10) === user.ID;

		if (user.IS_FILTERED)
		{
			// Values and labels are parallel arrays: the label goes by the position of its value.
			labels = labels.length === values.length ? labels.filter((label, index) => !isUser(values[index])) : labels;
			values = values.filter((value) => !isUser(value));
		}
		else if (!values.some((value) => isUser(value)))
		{
			values.push(user.ID);
			labels.push(user.TITLE);
		}

		this.#keepFocusInRowAfterUpdate();
		filter.getApi().extendFilter({ [fieldId]: values, [`${fieldId}_label`]: labels });
	}

	/**
	 * The grid draws its rows anew on a filter change, so the focus goes back to the same cell of the same row,
	 * or to the first such cell if that row is filtered out.
	 */
	#keepFocusInRowAfterUpdate(): void
	{
		const active = document.activeElement as HTMLElement | null;
		const role = active?.dataset.bicFocusRole ?? '';
		if (active === null || role === '')
		{
			return;
		}

		const rowId = active.closest<HTMLElement>(ROW_SELECTOR)?.dataset.id ?? '';
		const handler = (event: BaseEvent): void => {
			const [updated] = event.getCompatData() as [Grid];
			if (updated?.getId?.() !== this.#gridId)
			{
				return;
			}

			EventEmitter.unsubscribe('Grid::updated', handler);
			const selector = `[data-bic-focus-role="${role}"]`;
			const row = this.#rows().find((node) => node.dataset.id === rowId);
			const target = row?.querySelector<HTMLElement>(selector)
				?? this.#gridContainer()?.querySelector<HTMLElement>(selector)
				?? null;
			target?.focus();
		};
		EventEmitter.subscribe('Grid::updated', handler);
	}

	#openPopup(id: number | null): RowRulePopup
	{
		return RowRulePopup.open({
			id: id ?? undefined,
			onSaved: (): void => this.reload(),
			onGone: (): void => this.reload(),
			onDenied: (): void => this.#reloadPage(),
		});
	}
}
