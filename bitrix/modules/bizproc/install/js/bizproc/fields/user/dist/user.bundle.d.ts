/* eslint-disable */
declare namespace BX.Bizproc.Fields.User {
	/**
	 * User field type. The control itself is the legacy user selector widget: the type only
	 * builds the nodes around it, hands one of them over and adapts what the widget produces
	 * to the BaseField contract. The whole selection - single or multiple - lives in one
	 * widget, hence rendersOwnMultiple().
	 */
	class UserField extends BX.Bizproc.Fields.BaseField {
		/**
		 * The whole selection is one control, and one control is not a group: the core neither
		 * builds rows around it nor announces the field as a group of controls.
		 */
		rendersOwnMultiple(): boolean;
		/**
		 * Whether the field draws the pair of insert buttons. Everything insertion stands on is the
		 * core's to answer, and the live document is this type's own rule on top: legacy printed no
		 * button there under any AllowSelection - the branch that draws one is cut off by `!$isPublic`
		 * (basetype/user.php:211) and the public branch returns markup without it.
		 */
		protected showsInsertButtons(): boolean;
		/**
		 * The named node is the `group` around the widget, and ARIA 1.2 allows `aria-required` on the
		 * input family of roles alone - on a group the attribute is dropped and the field would be
		 * announced as optional. The requirement is spelled into the accessible name instead
		 * (see accessibleName).
		 */
		protected namedNodeCarriesRequired(): boolean;
		renderControl(value: string | string[] | null): BX.Bizproc.Fields.RenderedControl;
		/**
		 * The value the window opens on: one expression already in the field, and nothing otherwise.
		 * Read off what the field answers with - narrowed to the multiplicity of the field on the way
		 * in already (#toOwnMultiplicity) - rather than off the node the core would read, which here is
		 * the hidden input of the widget. A multiple field holds a list the window has no way to open
		 * on, so it opens blank.
		 */
		protected insertionInitialValue(_target: HTMLElement): string;
		/**
		 * The expression the person applied, put into the widget as one tag. The type writes nothing
		 * into the value node itself - which is why it answers this instead of letting the core write:
		 * the value gets there through the widget, and that is what keeps the competition rules its own
		 * - a single selection is replaced (tag-selector.ts:297-300), a multiple one appended to.
		 */
		protected applyInsertedValue(_target: HTMLElement, expression: string): void;
		/**
		 * What a screen reader calls this field. The requirement is part of the name (WCAG H90)
		 * because no ARIA state can carry it here - see namedNodeCarriesRequired - and the asterisk
		 * the core draws beside the name is aria-hidden.
		 *
		 * Only that addition belongs to the type: the name itself - trimmed, falling through to the
		 * field name where the property names the field with nothing - is the core's own rule, and
		 * naming this field by another rule than the rest is not what the requirement asks for.
		 */
		protected accessibleName(): string;
		/**
		 * The whole selection is one string in one node, never the list a multiple field reads: the
		 * one place this type narrows `BaseField.getValue()`, which answers a multiple field with a
		 * `string[]` of its rows. The widget holds every entity of the selection in a single value node,
		 * so there is no list to answer with. The narrowed return type says as much to whoever holds
		 * this type; a consumer branching on isMultiple() over a `BaseField` reference sees the union
		 * alone, hence the note here and on the base method.
		 */
		getValue(): string;
		/**
		 * Written the same way round as the first render: the widget first, the value string last.
		 * The base would spread a multiple value over one node per entity, while the whole selection
		 * of this type lives in a single node of a single widget.
		 */
		protected applyValue(value: string | string[]): void;
		protected release(): void;
	}
}
