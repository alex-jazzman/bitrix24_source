import { Event, Text, Type } from 'main.core';

import { FormLayer } from '../component/form-layer/form-layer';
import { OpenForm } from '../feature/open-form/open-form';
import { RefreshSurface } from '../feature/refresh-surface/refresh-surface';
import { type EntryContext, SubmittedItem } from '../feature/submitted-item/submitted-item';
import { FormEmbedService } from '../infrastructure/service/form-embed/form-embed';

const ENTITY_TYPE_ATTRIBUTE = 'data-crm-start-catalog-entity-type-id';
const FORM_ATTRIBUTE = 'data-crm-start-catalog-form-id';
const CONTEXT_ATTRIBUTE = 'data-crm-start-catalog-context';

/**
 * Where the employee started from: the parent item, the funnel and the stage the card would have
 * filled in by itself. The form cannot be prefilled, so the context waits for the item it created.
 * The module writes it and keeps it to the keys of the card.
 */
export type { EntryContext };

/**
 * What the application hands over to the use case: the type of the item, the element the employee
 * pressed and the context of the place he pressed it in.
 */
export type FormOpener = {
	execute: (entityTypeId: number, opener: HTMLElement | null, context: EntryContext) => Promise<void>,
};

/**
 * The extension works on a page of another module, so it touches neither the markup of the catalog
 * nor its javascript: one delegated handler that answers the rows of this module only.
 *
 * Creating an item of a smart process begins in places with no markup of ours at all - the plus of a
 * kanban column is one of them - so the same layer opens by name as well.
 */
export class StartCatalog
{
	static #handler: ((event: MouseEvent) => void) | null = null;
	static #openForm: FormOpener | null = null;

	static bind(openForm: FormOpener | null = null): void
	{
		if (openForm !== null)
		{
			StartCatalog.#openForm = openForm;
		}

		if (StartCatalog.#handler !== null)
		{
			return;
		}

		StartCatalog.#handler = (event: MouseEvent): void => {
			const row = StartCatalog.#findRow(event);
			// a row whose form is gone is an ordinary link and stays one
			if (row === null || !Type.isStringFilled(row.getAttribute(FORM_ATTRIBUTE)))
			{
				return;
			}

			event.preventDefault();
			void StartCatalog.open(
				Text.toInteger(row.getAttribute(ENTITY_TYPE_ATTRIBUTE)),
				row,
				StartCatalog.#readContext(row),
			);
		};

		Event.bind(document, 'click', StartCatalog.#handler);
	}

	/**
	 * The entry every place that creates an item comes through: one layer and one request, whether
	 * the employee pressed a row of the catalog or a button that carries no markup of ours.
	 */
	static open(
		entityTypeId: number,
		opener: HTMLElement | null = null,
		context: EntryContext = {},
	): Promise<void>
	{
		return StartCatalog.#getOpenForm().execute(entityTypeId, opener, context);
	}

	static unbind(): void
	{
		StartCatalog.#openForm = null;

		if (StartCatalog.#handler === null)
		{
			return;
		}

		Event.unbind(document, 'click', StartCatalog.#handler);
		StartCatalog.#handler = null;
	}

	static #getOpenForm(): FormOpener
	{
		StartCatalog.#openForm ??= new OpenForm(
			new FormLayer(),
			new FormEmbedService(),
			new SubmittedItem(),
			new RefreshSurface(),
		);

		return StartCatalog.#openForm;
	}

	static #readContext(row: HTMLElement): EntryContext
	{
		const value = row.getAttribute(CONTEXT_ATTRIBUTE);
		if (!Type.isStringFilled(value))
		{
			return {};
		}

		let context: unknown = null;
		try
		{
			context = JSON.parse(value);
		}
		catch
		{
			// the form is worth more to the employee than the place he opened it from
			return {};
		}

		return Type.isPlainObject(context) ? context as EntryContext : {};
	}

	static #findRow(event: MouseEvent): HTMLElement | null
	{
		// the employee asked the browser for the link itself: a new tab, a new window, a download
		if (
			event.defaultPrevented
			|| event.button !== 0
			|| event.altKey
			|| event.ctrlKey
			|| event.metaKey
			|| event.shiftKey
		)
		{
			return null;
		}

		const target = event.target;

		return Type.isElementNode(target)
			? (target as Element).closest<HTMLElement>(`[${ENTITY_TYPE_ATTRIBUTE}]`)
			: null
		;
	}
}

/**
 * The name the other places of creation call: the extension answers to `BX.Crm.StartCatalog.open`.
 */
export const open = (
	entityTypeId: number,
	opener: HTMLElement | null = null,
	context: EntryContext = {},
): Promise<void> => {
	return StartCatalog.open(entityTypeId, opener, context);
};
