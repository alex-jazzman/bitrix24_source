/* eslint-disable */
/**
 * What the application hands over to the use case: the type of the item, the element the employee
 * pressed and the context of the place he pressed it in.
 */
type FormOpener = {
	execute: (entityTypeId: number, opener: HTMLElement | null, context: EntryContext) => Promise<void>;
};

type EntryContext = Record<string, number | string>;

declare namespace BX.Crm.StartCatalog {
	/**
	 * The extension works on a page of another module, so it touches neither the markup of the catalog
	 * nor its javascript: one delegated handler that answers the rows of this module only.
	 *
	 * Creating an item of a smart process begins in places with no markup of ours at all - the plus of a
	 * kanban column is one of them - so the same layer opens by name as well.
	 */
	class StartCatalog {
		static bind(openForm?: FormOpener | null): void;
		/**
		 * The entry every place that creates an item comes through: one layer and one request, whether
		 * the employee pressed a row of the catalog or a button that carries no markup of ours.
		 */
		static open(entityTypeId: number, opener?: HTMLElement | null, context?: EntryContext): Promise<void>;
		static unbind(): void;
	}

	/**
	 * The name the other places of creation call: the extension answers to `BX.Crm.StartCatalog.open`.
	 */
	const open: (entityTypeId: number, opener?: HTMLElement | null, context?: EntryContext) => Promise<void>;
}
