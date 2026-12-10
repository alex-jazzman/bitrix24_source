/* eslint-disable */
/**
 * A single resolved option: `key` is the value stored/returned, `label` is the
 * human-readable caption shown to the user. `group` is the owning group's name,
 * present only when the option comes from a `Settings.Groups` group with a
 * non-empty name (it drives the visual subtitle; untitled groups leave it unset).
 */
type SelectOption = {
	key: string;
	label: string;
	group?: string;
};

declare namespace BX.Bizproc.Fields.Select {
	/**
	 * Concrete "list" (select) field type, drawn in one of the two views the property asks for
	 * (see readSelectView).
	 *
	 * The list view renders the options as native controls built on ui.forms design-system markup
	 * (`ui-ctl ui-ctl-radio|ui-ctl-checkbox`, `ui-ctl-element`, `ui-ctl-label-text`): `single` ->
	 * `<input type="radio">`, `multiple` -> `<input type="checkbox">` - ONE control in both modes
	 * (not the framework's N-row multiple machinery). The value is the option key(s).
	 *
	 * That view is a group of controls whatever the `Multiple` property says, so the type declares
	 * rendersGroup(): the core then names the group with a `<fieldset>`/`<legend>`, puts its control
	 * id on no single option, and leaves its N-row machinery off - here multiplicity is one list of
	 * checkboxes. Its declared value node is the box around the card, holding no value of its own;
	 * getValue()/applyValue() work over the `:checked` state of the whole group instead, because that
	 * is where the value lives - the inputs are resolved from the DOM on every read (see #getInputs).
	 *
	 * The dropdown view is one trigger instead - a select-only combobox showing the caption of the
	 * option that was picked and opening the option dialog of `ui.entity-selector` over itself; the key
	 * it stands for travels in a hidden input beside it (see #renderDropdownControl). A multiple
	 * property asking for that view gets the chips of the same package instead - one `TagSelector`
	 * holding the whole selection, with a hidden input per chip under the name of the field (see
	 * #renderChipsControl).
	 * One control is no group, so the type declares none in either case and the core names, describes
	 * and marks that control itself.
	 *
	 * Neither control can show an expression, so the field is filled two ways - by the control or by
	 * the expression row the core draws below it - and the type declares that pair in both views
	 * (see supportsExpressionMode). The companion input of that row is the expression node.
	 *
	 * The value invariant matches backend `Select` in every view: the outward value is the option
	 * key(s) - single -> key or `''` ("not set"), multiple -> array of keys in option
	 * order. A key naming no option (one the property stopped offering) is no expression and stays in
	 * the value: the list view draws an option of its own for it, the dropdown view keeps it under the
	 * field name (see #splitIncomingValue).
	 *
	 * Option keys and labels are arbitrary user strings (legacy), therefore treated
	 * as untrusted: Text.encode/Tag.render everywhere (name/value/label/aria/testid),
	 * values only via `.value`/`.textContent`/`.checked`, never innerHTML. The captions handed to the
	 * option dialog are data and not markup: the component renders every title of an item itself.
	 */
	class SelectField extends BX.Bizproc.Fields.BaseField {
		/**
		 * A radio/checkbox list is a group of controls even when the field is not multiple:
		 * naming one option would not name the list. The dropdown view is one control, and a
		 * `<fieldset>` around a single input would announce a group that is not there.
		 */
		rendersGroup(): boolean;
		/**
		 * Both views hold the whole selection in controls of their own, so the core lays out no rows
		 * for a multiple field. Declared apart from rendersGroup() because the dropdown view answers
		 * no there and would otherwise be spread over N rows the type reads no value from.
		 */
		rendersOwnMultiple(): boolean;
		/**
		 * Neither view can show an expression inside its own control: a group of radios and checkboxes
		 * holds option keys, and the dropdown shows the caption of the option that was picked. So the
		 * field is filled either by the control or by the companion beside it, and the core puts its
		 * checkbox in front of the companion.
		 *
		 * Answered for every render mode: the permission is not this method's to invent. The core
		 * pairs this declaration with the effective permission to insert anything, and in the live
		 * document an AllowSelection left unsaid reads as "no" there - so a field that may insert
		 * nothing gets neither the checkbox nor the row, exactly as the backend draws it
		 * (Base::renderControlSingle draws the companion strictly under $allowSelection).
		 *
		 * Multiplicity says nothing here either: this type draws its multiple case itself
		 * (rendersOwnMultiple), so the core lays out no rows and the one companion of the field comes
		 * the ordinary way - through renderExpressionControl, never as the shared row it builds beside
		 * rows of its own (see BaseField.hasSharedExpressionRow).
		 */
		supportsExpressionMode(): boolean;
		/**
		 * A picked mode reaches the type here: the carriers of both grouped views are nodes of the type's
		 * own markup, so taking the one going quiet out of a submit is the type's to do
		 * (see #applySubmitState).
		 */
		protected onValueModeChanged(): void;
		/**
		 * The other way the mode is settled - a restored state (setValueState), a render that found a
		 * lone expression (BaseField#adoptRenderedValueMode). Together with onValueModeChanged this
		 * covers every point the core changes the mode at.
		 */
		protected setValueMode(mode: BX.Bizproc.Fields.ValueModeValue): void;
		/**
		 * Lets go of the option dialog of the previous render: it writes itself into a module-level map
		 * of `ui.entity-selector` and leaves it in destroy() alone (dialog.ts:294), so a redraw without
		 * this would keep one dialog per render alive together with the node it was bound to. The chips
		 * widget builds one of its own, and neither it nor the dialog destroys the other.
		 *
		 * The widget is silenced before its dialog goes: the dialog listens to it, and a chip taken off
		 * announces its end only after its animation (tag-selector.ts:367-369) - a call that would land
		 * on the destroyed dialog once the field is gone.
		 */
		protected release(): void;
		/**
		 * The named node of the chips is a `group`, and ARIA 1.2 allows `aria-required` on the input
		 * family of roles alone - on that one it is dropped by the accessibility tree, so the flag is
		 * left off rather than written where it says nothing (the same answer `user` gives for the
		 * `group` it names). That view owes the user the requirement by other means, and the accessible
		 * name is that means (see #namedNodeAccessibleName).
		 * The trigger of a single dropdown is a `combobox`, which is of that family, so there the flag
		 * of the core carries the requirement as it does on any ordinary control.
		 * The list view is a group of controls and is never asked: there the requirement goes on the
		 * option inputs themselves (see getGroupRequiredNodes).
		 */
		protected namedNodeCarriesRequired(): boolean;
		/**
		 * The requirement of the list is carried by every option input: a radio and a checkbox are
		 * valid holders of `aria-required`, the group element around them is not. Read off the
		 * rendered markup rather than collected while rendering, for the same reason as #getInputs.
		 */
		protected getGroupRequiredNodes(root: HTMLElement): HTMLElement[];
		/**
		 * Overridable option source, always returning a flat ordered array.
		 *
		 * Static synchronous fast-path over the property, mirroring the backend `Select`
		 * render rule: when `Settings.Groups` is a non-empty array, options come ONLY
		 * from the groups - in group order, then item order inside each group - and
		 * plain `Options` is ignored; otherwise `property.Options` is used. Group
		 * entries that are not objects are skipped. An option carries its group name
		 * in `group` only when the group name is non-empty (an untitled group renders
		 * its items without a subtitle).
		 *
		 * Both sources accept the canonical order-preserving array `[{value, name}]`
		 * (the shape the backend emits for mobile via Select::convertPropertyToView,
		 * RENDER_MODE_JN_MOBILE - it keeps the author's option order across the JSON
		 * boundary) and the legacy flat `key => label` map as a fallback (order-safe
		 * for non-numeric keys only, see #normalizeOptions).
		 * This is the single extension point for future backend-loaded options
		 * (`OptionsLoader`, `internalselect`): the method is designed to later return
		 * options resolved asynchronously, but here it is synchronous so the list renders
		 * without a placeholder.
		 */
		resolveOptions(): SelectOption[];
		/**
		 * Whether the empty "[Not set]" option is shown, following the legacy backend
		 * `Select` rule: shown when `Settings.ShowEmptyValue` is truthy, or when it is
		 * not set at all and the field is not multiple. For multiple without an explicit
		 * truthy value, deselecting everything already means "empty", so no empty option.
		 */
		showEmptyOption(): boolean;
		/**
		 * Extended: the trigger of a single dropdown is named once the field stands assembled. The name
		 * block of the core is drawn around the control and does not exist while renderControl() runs,
		 * so the reference to it cannot be written where the trigger is built.
		 */
		render(): HTMLElement;
		/**
		 * The control of the view the property asks for. The views are alternatives, not layers: a field
		 * is either a list of options or a dropdown, and nothing in the branches below is shared markup.
		 * Multiplicity splits the dropdown in two the way it splits the list into radios and checkboxes:
		 * one value is picked in a trigger, several are held as chips.
		 */
		renderControl(value: string | string[] | null): BX.Bizproc.Fields.RenderedControl;
		/**
		 * Overridden: the value is the state of the control and not any node's `.value` - the
		 * `:checked` options of the card, or the hidden input the dropdown keeps its key in. A key
		 * standing outside the resolved options is a checked option like any other, so nothing has to
		 * be folded back in here for a save to keep it.
		 *
		 * Nothing at all while the companion carries the field: exactly one of the two is filled at a
		 * time (TPL-13), and this control still shows where it stands without holding a value while it
		 * does - the very rule the core states for a carrier its mode sent quiet. Without it the
		 * options left checked behind the expression would travel to the server beside it, and for a
		 * multiple field Base::extractValueMultiple appends the companion to them whenever it looks
		 * like an expression.
		 *
		 * The empty "[Not set]" option is a checked control standing for no value, and `''` is exactly
		 * what it answers with - the not-set value a fresh single field pre-selects.
		 */
		getValue(): string | string[];
		/**
		 * Overridden: a write is laid out by the rule a render lays a value out by (ALG-01) and not by
		 * the list rule of the core, so the two entry points of the field never disagree about one
		 * list. The core keeps the values of a mixed list and drops the expression standing beside
		 * them, and it hands applyValue() what is left over: a write of `['a', '{=Document:FIELD}']`
		 * would reach the carriers already short of the expression a render of the same list keeps as
		 * an option of its own.
		 *
		 * Handed over as a state, which is where that translation already lives (see setValueState):
		 * the value travels whole, so the type splits the list once - here as everywhere else - and
		 * the mode is settled by that same split. The mode named here is the one a write of a value
		 * settles on; a value that IS an expression takes the field to the other one on the way
		 * through.
		 */
		setValue(value: string | string[]): void;
		/**
		 * Overridden: the value is the state of the control, so super.applyValue() - which writes into
		 * the value node's `.value` - is deliberately not called.
		 *
		 * The write is laid out by the same rule a render lays a value out by (ALG-01), so the two
		 * entry points never disagree about one string. The expression part is the core's to place: it
		 * owns the companion and moves the value between the carriers itself. A render that drew no
		 * companion leaves no expression part to place (see #withoutCompanion).
		 */
		protected applyValue(value: string | string[]): void;
		/**
		 * Extended: the expression travels in the carrier the field about to be drawn has for it, and
		 * the two carriers are told apart here because only the type knows how it holds its own value.
		 *
		 * A lone expression held by the value carrier travels as the expression of the state. The core
		 * restores the companion from `state.expression` alone, so the render would lay such an
		 * expression into the companion (ALG-01) and the restore after it would empty it there.
		 *
		 * The other way round for a field that stopped offering the pair (see offersExpressionMode): the
		 * companion goes away with the next render, and the core drops the expression of the state
		 * rather than put it where nothing holds it. So the expression the field stands filled by is
		 * folded into the value carrier here, as an option of its own - the very place a render of such
		 * a field folds one into (see #withoutCompanion). The value it joins is empty by construction in
		 * that mode (see getValue), so the expression is the whole of what the field carries over. Text
		 * that is no expression stays behind with the companion: it stands in for no value (ERR-01), and
		 * folded in it would be saved as a key of its own. The mode is left to the core, which takes
		 * none for a field offering no pair.
		 */
		setValueState(state: BX.Bizproc.Fields.FieldValueState): void;
	}
}
