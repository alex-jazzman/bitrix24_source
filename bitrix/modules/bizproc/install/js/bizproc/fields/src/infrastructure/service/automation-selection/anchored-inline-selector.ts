import { InlineSelector, SelectorContext } from 'bizproc.automation';

/**
 * The part of a picked field this selector answers with. The selector of the automation
 * environment carries a wider shape, and none of the rest reaches the caller here.
 */
type SelectedField = {
	Expression: string,
};

/**
 * Opening the picker as this selector needs it: with no event to hand over. The inherited
 * signature asks for the event of a key press on a text input, and an anchor is reached by a click
 * on a button of the field - there is no such event to give and nothing on the way to the picker
 * reads one.
 *
 * Declared here rather than widened on the base: `InlineSelector` is the selector of every robot
 * of the product and lives in `bizproc.automation`, outside this feature.
 */
type PickerOpening = {
	openMenu(event: KeyboardEvent | null, skipPropertiesSwitcher: boolean): void,
};

/**
 * An inline selector seated on a node holding no value - a button - and answering with the
 * expression of the picked field instead of writing it anywhere. The base selector decorates a
 * carrier of text and fills that carrier; this one only opens the macro picker over an anchor
 * and hands the pick back (see AutomationSelectionProvider.openSelection).
 */
export class AnchoredInlineSelector extends InlineSelector
{
	#onSelect: (expression: string) => void;

	constructor(props: { context: SelectorContext, onSelect: (expression: string) => void })
	{
		// No custom selector: the base reads one in renderWith() alone, which this way in never takes.
		super({ context: props.context, customSelectorFn: null });

		this.#onSelect = props.onSelect;
	}

	/**
	 * Opens the macro picker at once, past the properties switcher: the switcher stands in for the
	 * picker while the carrier of the value is empty, and an anchor carries no value ever - left to
	 * the base to decide, it would open on every click and the picker would be unreachable.
	 *
	 * The absent event is named as such (see PickerOpening) instead of being cast into one through
	 * `unknown`: a cast through `unknown` accepts whatever the base signature becomes.
	 */
	openPicker(): void
	{
		(this as PickerOpening).openMenu(null, true);
	}

	/**
	 * Seats the selector on the anchor instead of replacing it: the anchor is both the node the
	 * target properties are read off and the node the picker is positioned by.
	 *
	 * bindTargetEvents() is left out on purpose - it listens for the insert key of a text input,
	 * which a button has no use for.
	 */
	renderTo(anchor: HTMLElement): void
	{
		this.targetInput = anchor;
		this.menuButton = anchor;

		this.parseTargetProperties();
	}

	/**
	 * Replaces the write of the base selector rather than extending it: every branch there ends in
	 * the value of the target node, which on a button reaches nobody.
	 */
	onFieldSelect(field: SelectedField | null): void
	{
		if (!field)
		{
			return;
		}

		this.#onSelect(field.Expression);
	}
}
