import { Loc } from 'main.core';
import { PageContext } from 'ui.page-context';

const MODULE_ID = 'note';
const KEY = 'document';

export type PageContextDocument = {
	id: number,
	title: string,
	collectionId: number,
	collectionTitle: string,
	canEdit: boolean,
};

type PageContextStore = {
	set(moduleId: string, key: string, value: unknown): void,
	delete(moduleId: string, key: string): void,
};

/**
 * Tells the BitrixGPT chat of the page which article is open: im attaches the page context to every
 * message the user sends to the chat.
 */
export class PageContextPublisher
{
	#pageContext: PageContextStore;
	#enabled: boolean;
	#lastKey: string = '';

	constructor(
		{ pageContext = PageContext, enabled = false }: { pageContext?: PageContextStore, enabled: boolean } = {},
	)
	{
		this.#pageContext = pageContext;
		this.#enabled = Boolean(enabled);
	}

	publish(doc: PageContextDocument): void
	{
		if (!this.#enabled)
		{
			return;
		}

		const value = {
			product: Loc.getMessage('NOTE_EDITOR_INTERACTIVE_BLOCK_PRODUCT_NAME') ?? '',
			id: Number(doc.id) || 0,
			title: String(doc.title ?? ''),
			collectionId: Number(doc.collectionId) || 0,
			collectionTitle: String(doc.collectionTitle ?? ''),
			canEdit: Boolean(doc.canEdit),
		};
		const key = JSON.stringify(value);
		if (key === this.#lastKey)
		{
			return;
		}

		this.#lastKey = key;
		this.#pageContext.set(MODULE_ID, KEY, value);
	}

	// A switch of the layout: the panel of the chat comes and goes with it. What was told is taken back on the way out.
	setEnabled(enabled: boolean): void
	{
		if (!enabled)
		{
			this.clear();
		}

		this.#enabled = Boolean(enabled);
	}

	clear(): void
	{
		if (this.#lastKey === '')
		{
			return;
		}

		this.#lastKey = '';
		this.#pageContext.delete(MODULE_ID, KEY);
	}
}
