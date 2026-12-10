import { type Property } from '../../const/type';
import {isReadOnly, isSelectable} from '../../lib/property/property';
import { type WriteTarget } from '../../lib/write-target/write-target';

export type SelectionContext = {
	documentType?: string[],
	extra?: Record<string, unknown>,
	/**
	 * The name the framework runs this field under. A provider serving a whole form at once tells
	 * a decoration of one field from a decoration of another by it: the markup names nothing that
	 * holds for every type - the dropdown of a list never names the control insertion attaches to -
	 * and the property carries no name of its own.
	 */
	fieldName?: string,
	/**
	 * The node an inserted value goes into. BackendRenderer.#initSelectors names it: the node of the
	 * markup carrying the role of the insert target, where that node is one a selector can write
	 * into (see isWriteTarget). The provider is told which node that is instead of looking for it in
	 * the markup it is handed. Absent otherwise, and a provider without a target writes nowhere.
	 */
	writeTarget?: WriteTarget,
};

/**
 * What the window is opened with. A provider opening on its own writes into no node of the
 * field, so this is the whole of the exchange: the value it stands on goes in, the value the
 * person picked comes back.
 *
 * Closing the window is the provider's own business and never the caller's: an applied value takes
 * the window down, and the caller is told of the apply alone. Every provider answers the same way
 * here, so one field behaves alike wherever it is rendered - a window left standing on an apply
 * invites a second pick that silently displaces the first.
 */
export type OpenSelectionOptions = {
	// The value the window opens on. Empty means "open blank".
	initialValue: string,
	/**
	 * Called on apply and only then; closing the window without applying calls nothing. The window
	 * is taken down as soon as this returns, so the caller neither closes it nor is asked to.
	 */
	onApply: (value: string) => void,
};

export interface SelectionProvider
{
	isAvailable(): boolean;

	supports(property: Property): boolean;

	/**
	 * Wraps the given control node into the provider's own markup and returns the wrapper.
	 *
	 * The node handed in has to come back inside the result: either that very node, or a copy
	 * that kept its attributes.
	 */
	decorate(
		controlNode: HTMLElement,
		property: Property,
		context: SelectionContext,
	): HTMLElement;

	decorateByRole(
		role: string,
		controlNode: HTMLElement,
		property: Property,
		context: SelectionContext,
	): HTMLElement;

	/**
	 * Takes down what the provider holds outside the fields it decorated - markup of its own, a
	 * window standing in the body. Called when the manager is destroyed and not when a single
	 * field is released: one provider serves every field of a manager, so there is nothing here
	 * that belongs to one of them. A provider holding nothing outside the fields declares none.
	 */
	release?(): void;

	/**
	 * Opens the selection over the anchor without touching the markup of the field: nothing is
	 * wrapped, nothing is written, and the value the person picked travels back through
	 * options.onApply alone.
	 *
	 * Optional, like release(): a provider that declares none answers "cannot open", and a field
	 * of such a provider gets no handler on its button (see BaseField.#opens).
	 */
	openSelection?(
		anchor: HTMLElement,
		property: Property,
		context: SelectionContext,
		options: OpenSelectionOptions,
	): void;
}

/**
 * Whether the provider decorates the fields of this property at all. Asked by the path rendering
 * fields drawn by the server, which has no registered type to gate insertion with its own
 * showsInsertButtons().
 */
export function canApplySelectionDecorator(property: Property, provider: SelectionProvider): boolean
{
	return !isReadOnly(property) && isSelectable(property) && provider.isAvailable() && provider.supports(property);
}
