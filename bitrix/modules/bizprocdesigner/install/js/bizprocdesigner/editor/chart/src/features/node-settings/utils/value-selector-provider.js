import { Type } from 'main.core';

import { withChartPinia } from '../../../shared/stores/chart-pinia';
import { openEditorSourcePicker, type NodeContext } from './expression-builder-sources';

/**
 * The old value selector behind the `...` button of a field the framework of `bizproc.fields` drew.
 *
 * The framework keeps two points of insertion on a field and asks a provider for each of them: the
 * value constructor stands behind the `sigma` button, and this one behind `...` — the very selector a
 * legacy field of the same form opens by a click the panel catches itself (see bp-selector-button.js).
 * Without a provider here the framework still draws the button, but nothing opens on it: the click is
 * caught by `data-role="bp-selector-button"`, and a button of the framework carries no such role.
 *
 * The selector itself is not built here: `openEditorSourcePicker()` is the one place the editor opens
 * it from, and the window of the value constructor picks its sources through the same call — a second
 * way in would answer over a node context of its own making.
 *
 * Nothing of the field is written into: the picked value is handed back through `options.onApply`, and
 * the framework writes it into the control by the rule the control declares (`BaseField.applyInsertedValue`
 * -> `writeApplied`). Writing into the input directly — what the legacy handler does, having no field to
 * speak to — would leave the value of the field, its mode and its widget out of step with what is on
 * the screen.
 */
export class ValueSelectorProvider
{
	#getNodeContext: () => ?NodeContext;
	// The way to close the pick that stands open now, as the selector handed it over. One to a
	// provider: the provider serves every field of one manager, and only one of them is picking.
	#closeSelector: ?() => void = null;

	/**
	 * The context of the node is asked for at every opening and not kept: it is what the sources of
	 * the selector are collected over, and the form it belongs to goes on editing under an open field.
	 */
	constructor(getNodeContext: () => ?NodeContext)
	{
		this.#getNodeContext = getNodeContext;
	}

	/** The selector travels with the editor: a form that got this provider has the whole entry. */
	isAvailable(): boolean
	{
		return true;
	}

	/**
	 * Every type the framework offers insertion for. The selector answers with a reference, and what
	 * the field does with it is the field's own business — the same rule the value constructor keeps.
	 */
	supports(): boolean
	{
		return true;
	}

	/**
	 * Nothing is wrapped and nothing is drawn: the button of this point belongs to the framework, and
	 * the whole of this provider is what opens on it. Declared because the interface asks for it —
	 * the decoration path serves the fields the server drew, and those go to the value constructor
	 * (see FieldManager, the choice of the provider for BackendRenderer).
	 */
	decorate(controlNode: HTMLElement): HTMLElement
	{
		return controlNode;
	}

	decorateByRole(_role: string, controlNode: HTMLElement): HTMLElement
	{
		return controlNode;
	}

	/**
	 * Opens the selector over the button of the field. `options.initialValue` is left out on purpose:
	 * the selector picks a source and opens on nothing, unlike the constructor, which goes on building
	 * the expression the field already holds.
	 */
	openSelection(anchor: HTMLElement, _property: Object, _context: Object, options: Object): void
	{
		// The pick that stood before this one is over: the selector lives in `document.body`, and two
		// of them open at once would write into one field one after the other.
		this.#close();

		// The way to close this very pick, kept apart from the one of the provider. Closing the previous
		// selector settles its promise (`resolveOnClose`), while the opening that replaced it is written
		// down synchronously - so by the time the handler below runs, the reference of the provider may
		// already belong to a selector standing on the screen.
		let closeThis = null;

		withChartPinia(() => openEditorSourcePicker(
			this.#getNodeContext(),
			anchor,
			(close: () => void) => {
				closeThis = close;
				this.#closeSelector = close;
			},
		))
			.then((value: ?string) => {
				if (this.#closeSelector === closeThis)
				{
					this.#closeSelector = null;
				}

				// Nothing picked: the dialog was closed, and the selector answers so instead of leaving
				// the promise unsettled (`resolveOnClose`).
				if (Type.isStringFilled(value))
				{
					options.onApply(value);
				}
			})
			.catch((error) => {
				console.error(
					'[bizprocdesigner.editor.chart] the value selector could not be opened over a field '
					+ 'of the framework',
					error,
				);
			})
		;
	}

	/**
	 * The hook `FieldManager.destroy()` calls after the fields: the selector stands in `document.body`
	 * and would outlive the form that opened it. Idempotent, and the provider opens again afterwards.
	 */
	release(): void
	{
		this.#close();
	}

	#close(): void
	{
		const close = this.#closeSelector;
		this.#closeSelector = null;
		close?.();
	}
}
