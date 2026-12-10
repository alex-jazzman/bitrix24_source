import { Dom, Runtime, Type } from 'main.core';
import {SelectorManager, InlineSelector, SelectorContext, tryGetGlobalContext} from 'bizproc.automation';
import {type Property} from '../../../const/type';
import {
	type OpenSelectionOptions,
	type SelectionContext,
	type SelectionProvider,
} from '../../../model/selection/selection';
import {isAutomationAvailable} from '../../../lib/automation/automation';
import { AnchoredInlineSelector } from './anchored-inline-selector';

/**
 * One property object is handed to decorateByRole() once per node of the field it describes -
 * BackendRenderer.#initSelectors walks every [data-role] inside the placeholder - so serializing
 * it per node repeats identical work. Keyed by the object, so the entry goes with the field.
 */
const serializedProperties: WeakMap<Property, string> = new WeakMap();

/**
 * The selection standing over an anchor: the picker, the anchor it was seated on, and the observer
 * watching for that anchor to leave the document. Held together because the teardown needs all
 * three at once - the anchor is put back the way it was found, the picker is destroyed and the
 * watching stops with them (see #closeSelection).
 */
type OpenedSelection = {
	selector: AnchoredInlineSelector,
	anchor: HTMLElement,
	observer: MutationObserver,
};

export class AutomationSelectionProvider implements SelectionProvider
{
	#openedSelection: OpenedSelection | null = null;

	isAvailable(): boolean
	{
		return isAutomationAvailable();
	}

	supports(_property: Property): boolean
	{
		return true;
	}

	decorate(
		controlNode: HTMLElement,
		property: Property,
		context: SelectionContext,
	): HTMLElement
	{
		return this.decorateByRole(SelectorManager.SELECTOR_ROLE_INLINE, controlNode, property, context);
	}

	/**
	 * The role decides which selector is built, the write target whether one is built at all: every
	 * selector reached from here decorates through `InlineSelector.renderWith`, which wraps a copy of
	 * the node and writes an inserted value into that copy - into the `.value` of a control holding
	 * text, into an option of a `<select>`. A node holding no value - the container of a user, file
	 * or entity widget, which the host renders and fills itself - would get a working-looking handle
	 * whose insertion lands nowhere.
	 *
	 * The `<select>` is offered as a target and `InlineSelector.onFieldSelect` fills it on its own, so
	 * nothing is done for it here. A `<label>`, which the selector fills too, is no target the
	 * framework declares: a type rendering one brings its own target or a role to decorate by
	 * (DEV-07: target and mode are the field's). The same refusal the adapter of the designer makes.
	 */
	decorateByRole(
		role: string,
		controlNode: HTMLElement,
		property: Property,
		context: SelectionContext,
	): HTMLElement
	{
		if (Type.isNil(context.writeTarget))
		{
			return controlNode;
		}

		const selector = SelectorManager.createSelectorByRole(
			role,
			{ context: this.#buildSelectorContext(context) },
		);

		if (!selector || !(selector instanceof InlineSelector))
		{
			return controlNode;
		}

		this.#writeTargetProperties(controlNode, property);

		return selector.renderWith(controlNode);
	}

	/**
	 * Opens the macro picker over the anchor and answers through `options.onApply`: no node of the
	 * field is decorated and no value is written into one (see `SelectionProvider.openSelection`).
	 *
	 * `options.initialValue` is left unread - the picker lists the fields of the document and
	 * stands on no value of its own, unlike the window the adapter of the designer opens.
	 *
	 * The picker lives exactly as long as its own anchor does, the way the window of the designer
	 * does (see designer-selection.ts, #mountWindow): it is positioned by the anchor, and a field
	 * re-rendered or released under it carries that anchor out of the document without the provider
	 * hearing of it - release() is called while the whole manager is destroyed and never for one
	 * field (FieldManager.applyProperty goes to BaseField.release, a hook of the field alone).
	 */
	openSelection(
		anchor: HTMLElement,
		property: Property,
		context: SelectionContext,
		options: OpenSelectionOptions,
	): void
	{
		// The anchor is drawn by the type, which reaches this entry through an operation of the
		// core rather than through the gate before it (see BaseField.#opens).
		if (!this.isAvailable())
		{
			return;
		}

		// A page that set up no document of an automation form - in the global context or through
		// `context.extra` - leaves the root group of the picker without a title, and DocumentGroup
		// throws on that. The button stays drawn: availability is all the layout asks of it.
		const selectorContext = this.#buildSelectorContext(context);
		if (!Type.isStringFilled(selectorContext.rootGroupTitle))
		{
			return;
		}

		this.#closeSelection();

		// A picker is positioned by its anchor, so an anchor already out of the document has
		// nothing to stand over - the same refusal the adapter of the designer makes before it
		// mounts (designer-selection.ts, #mountWindow).
		if (!anchor.isConnected)
		{
			return;
		}

		this.#writeTargetProperties(anchor, property);

		const selector = new AnchoredInlineSelector({
			context: selectorContext,
			onSelect: (expression: string): void => {
				options.onApply(expression);

				// A pick is reported from inside the dialog of the picker (Item:onBeforeSelect), and
				// ui.entity-selector reads that dialog again once the report comes back
				// (ItemNode.click -> Dialog.shouldClearSearchOnSelect), while Dialog.destroy() leaves
				// an object whose prototype was taken away. So the teardown waits out the event that
				// reported the pick - and no longer, a microtask standing ahead of anything the
				// person can reach next.
				queueMicrotask(() => {
					this.#closeSelectionAndRestoreFocus(selector, anchor);
				});
			},
		});

		selector.renderTo(anchor);

		const observer = new MutationObserver(() => {
			if (!anchor.isConnected)
			{
				this.#closeSelection();
			}
		});

		observer.observe(document.body, { childList: true, subtree: true });

		this.#openedSelection = { selector, anchor, observer };

		selector.openPicker();
	}

	/**
	 * The selection opened over an anchor outlives the form it belongs to otherwise: the manager
	 * calls this while destroying the fields it rendered.
	 */
	release(): void
	{
		this.#closeSelection();
	}

	/**
	 * Everything about the environment of the robots the selector is built with. Read for both
	 * ways in - the decoration of a control and the selection opened over an anchor - because the
	 * environment is a property of the host, and the caller only adds what it knows of its field.
	 */
	#buildSelectorContext(context: SelectionContext): SelectorContext
	{
		const globalContext = tryGetGlobalContext();
		const document = globalContext?.document ?? null;

		const userOptionsProp = Type.isNil(globalContext?.userOptions)
			? {}
			: {userOptions: globalContext.userOptions};

		// The document types its fields as plain objects, the context as the field shape of the
		// selector, and that shape is no part of the public surface of `bizproc.automation` - so the
		// list is named by the very parameter it is passed as instead of by an import reaching inside.
		type SelectorFields = ConstructorParameters<typeof SelectorContext>[0]['fields'];

		return new SelectorContext({
			fields: document ? (Runtime.clone(document.getFields()) as SelectorFields) : [],
			useSwitcherMenu: globalContext?.get('showTemplatePropertiesMenuOnSelecting') === true,
			rootGroupTitle: document?.title ?? '',
			...userOptionsProp,
			...context.extra,
			...(Type.isUndefined(context.documentType) ? {} : {documentType: context.documentType}),
		});
	}

	/**
	 * No more than one selection is open at a time, and the rule is kept here rather than by the
	 * selector: an InlineSelector asked to open again shows the dialog it already built
	 * (see InlineSelector.openMenu), so a second anchor would leave the first picker standing.
	 *
	 * Idempotent: with no selection open there is nothing to take down and nothing left watching.
	 */
	#closeSelection(): void
	{
		if (Type.isNull(this.#openedSelection))
		{
			return;
		}

		const { selector, anchor, observer } = this.#openedSelection;
		this.#openedSelection = null;

		// Ahead of the teardown below: that teardown mutates the document too, and an observer
		// still connected would be called over the selection it has just taken down.
		observer.disconnect();
		this.#clearAnchorState(anchor);
		selector.destroy();
	}

	/**
	 * The teardown of the way in that answers through onApply: the picker goes down on an applied
	 * value, as the window of the designer does (designer-selection.ts, closeAndRestoreFocus), and
	 * the person is put back where the picker was opened from.
	 *
	 * The focus is handed back here and not left to the picker: it is destroyed rather than closed
	 * (InlineSelector keeps its dialog to itself), and a popup taken out from under the focus drops
	 * it on the body. The anchor is gone where the field was re-rendered under the open picker, and
	 * focusing a node outside the document would drop the focus just the same.
	 *
	 * The picker that applied is named rather than looked up: the host runs between the pick and
	 * this microtask - the field takes the value in and announces the change - and a listener of
	 * that change may open a selection of its own or let the provider go. Taking down whatever
	 * stands open by now would close a picker the person is looking at and pull the focus onto the
	 * anchor they have already left.
	 *
	 * A selection opened from the apply handler itself inherits nothing of that: the opening takes
	 * the picker that stands down synchronously (openSelection, closeSelection), so the one that
	 * applied is destroyed before this microtask runs, and what is left here is the new picker.
	 */
	#closeSelectionAndRestoreFocus(selector: AnchoredInlineSelector, anchor: HTMLElement): void
	{
		if (this.#openedSelection?.selector !== selector)
		{
			return;
		}

		this.#closeSelection();

		if (anchor.isConnected)
		{
			anchor.focus();
		}
	}

	/**
	 * Puts the anchor back the way the opening found it. The anchor is markup of the field and
	 * outlives the picker, unlike the copy the decoration path works on: the target properties are
	 * read once, on the way in (InlineSelector.parseTargetProperties), the id of the menu is
	 * written by the selector itself (InlineSelector.openMenu), and none of the three describes
	 * anything once the picker is gone - `data-property` least of all, carrying the whole
	 * serialized property on a node the page can see.
	 *
	 * The state of the surface goes back with them rather than being left to the selector: its own
	 * reset hangs on the `onHide` of the dialog, and destroy() never gets there - Popup.destroy()
	 * skips close(), so no onHide is emitted and the button of a field the person has already left
	 * would keep announcing an open surface (WCAG 4.1.2).
	 */
	#clearAnchorState(anchor: HTMLElement): void
	{
		Dom.attr(anchor, {
			'data-property': null,
			'data-selector-type': null,
			'data-selector-id': null,
		});

		// Written on an anchor already out of the document too: no effect there, and no branch here.
		Dom.attr(anchor, 'aria-expanded', 'false');
	}

	/**
	 * Target properties InlineSelector.parseTargetProperties() reads off the node it is handed.
	 *
	 * Written here and not by the caller because renderWith() works on a Runtime.clone of the
	 * node: an attribute set afterwards stays on the original and never reaches the copy the
	 * selector reads. The selection opened over an anchor clones nothing, and the anchor is the
	 * node read - which is why that way in takes them off again afterwards (see #clearAnchorState).
	 * Unconditional per attribute, so a node that arrived with leftovers of its own - server markup
	 * prints `data-property` - ends up describing the property it is decorated for and nothing else.
	 *
	 * How the value is written - over what the control holds, or at the caret - is not among them:
	 * that is the control's own declaration (`data-select-mode`, printed by the type that rendered
	 * it) and is left exactly as the node carries it. A mode decided here by type would overwrite
	 * the declaration of a control this provider knows nothing about.
	 */
	#writeTargetProperties(controlNode: HTMLElement, property: Property): void
	{
		let serializedProperty = serializedProperties.get(property);

		if (Type.isUndefined(serializedProperty))
		{
			serializedProperty = JSON.stringify(property);
			serializedProperties.set(property, serializedProperty);
		}

		Dom.attr(controlNode, {
			'data-property': serializedProperty,
			'data-selector-type': property.Type,
		});
	}
}
