import { Dom, Extension, Loc, Tag, Text, Type } from 'main.core';
import { EventEmitter, type BaseEvent } from 'main.core.events';
import 'ui.design-tokens';
import 'ui.icon-set.outline';

import {
	BaseField,
	FieldRegistry,
	RenderMode,
	isExpressionValue,
	splitTopLevelValues,
	type RenderedControl,
} from 'bizproc.fields';

import {
	decorateNode,
	type LegacySelector,
	type LegacyTag,
	type LegacySelectorConfig,
	type LegacySelectorItem,
} from './legacy-selector';

import './style.css';

const EXTENSION_ID: string = 'bizproc.fields.user';

/**
 * The entity an inserted expression is added under: the shape legacy gives an expression tag
 * (user_selector.js:396-401), which is also the one entity the widget dialog paints
 * (user_selector.js:123-131).
 */
const EXPRESSION_ENTITY_ID: string = 'bpuserroles';

/** Emitted synchronously, unlike the onAfter* pair - see #handleTagChange. */
const TAG_EVENTS: string[] = ['onTagAdd', 'onTagRemove'];

/**
 * The design of ui.system.chip a tag is drawn in where its entity is not the plain one (see the
 * chips in fields/src/style.css): the colour that set apart an outsider, a collab guest, a dismissed
 * user or a role in the old tags, carried over to the Outline designs of the chip. Keyed by the
 * entity type of a user tag; a role or an expression is told by its entity alone.
 */
const USER_TAG_DESIGNS: Readonly<Record<string, string>> = Object.freeze({
	extranet: 'outline-warning',
	email: 'outline-warning',
	collaber: 'outline-success',
	inactive: 'outline-no-accent',
});

const EXPRESSION_TAG_DESIGN: string = 'outline-accent-2';

/**
 * The keys of the widget configuration this type owns rather than the property. Six of them the
 * legacy backend owned as well and no setting could reach any of the six: it writes them before
 * `$config += $settings`, which leaves an already set key alone (basetype/user.php:224-236).
 * `groups` is the one this type parts with legacy over: legacy writes it after the merge, but only
 * where `GetAllowableUserGroups()` answers with something (basetype/user.php:238-259), so on a
 * document type it answers nothing for, a `groups` setting did reach the widget. Stripping it is a
 * deliberate departure: `groups` and `items` are the two keys this type never sets, and the settings
 * are the only way in left for them.
 *
 * The last two keys are of another kind still: they choose what the widget is rather than what it
 * shows. `isOnlyDialogMode` sends the widget constructor to prepareDialogOnly(), which builds
 * neither a tag selector nor a value node (user_selector.js:26,33-40,137-163) - the type would
 * then subscribe to nothing and throw writing the value, out of renderControl() and so out of the
 * render of every other field of the collection. `callbacks` is read in that mode alone and
 * belongs to a caller opening a dialog of its own, not to a field of a form.
 */
const SERVICE_CONFIG_KEYS: Set<string> = new Set([
	'valueInputName',
	'value',
	'items',
	'multiple',
	'required',
	'canUseHumanResources',
	'groups',
	'isOnlyDialogMode',
	'callbacks',
]);

/**
 * The longest value the widget is asked to parse. Its parsing regular expression is quadratic in
 * the length of one comma-separated pair (user_selector.js:326): one pair of 20 KB blocks the main
 * thread for 0.63 s, one of 120 KB for 22.7 s - the thread of whoever opens the form, not of
 * whoever wrote the value. A full name with an identifier is some 70 characters, so the ceiling
 * holds over a hundred employees in one field, while the worst shape it still admits - the whole
 * value as a single pair - costs about a fifth of a second.
 */
const MAX_PARSED_VALUE_LENGTH: number = 10000;

/**
 * User field type. The control itself is the legacy user selector widget: the type only
 * builds the nodes around it, hands one of them over and adapts what the widget produces
 * to the BaseField contract. The whole selection - single or multiple - lives in one
 * widget, hence rendersOwnMultiple().
 */
class UserField extends BaseField
{
	#widgetContainer: HTMLElement | null = null;
	/** The widget of the current render, whole: the tags are written through it and so is the value. */
	#selector: LegacySelector | null = null;
	/** Raised while the type writes the value itself - see #handleTagChange. */
	#suppressChange: boolean = false;

	/**
	 * The whole selection is one control, and one control is not a group: the core neither
	 * builds rows around it nor announces the field as a group of controls.
	 */
	rendersOwnMultiple(): boolean
	{
		return true;
	}

	/**
	 * Whether the field draws the pair of insert buttons. Everything insertion stands on is the
	 * core's to answer, and the live document is this type's own rule on top: legacy printed no
	 * button there under any AllowSelection - the branch that draws one is cut off by `!$isPublic`
	 * (basetype/user.php:211) and the public branch returns markup without it.
	 */
	protected showsInsertButtons(): boolean
	{
		return this.getRenderMode() !== RenderMode.Public && super.showsInsertButtons();
	}

	/**
	 * The named node is the `group` around the widget, and ARIA 1.2 allows `aria-required` on the
	 * input family of roles alone - on a group the attribute is dropped and the field would be
	 * announced as optional. The requirement is spelled into the accessible name instead
	 * (see accessibleName).
	 */
	protected namedNodeCarriesRequired(): boolean
	{
		return false;
	}

	renderControl(value: string | string[] | null): RenderedControl
	{
		const valueString = this.#toValueString(this.#printableValueOf(value));

		// `bizproc-field-control-{name}` marks the control a person operates, and every other type
		// has that be its value node (base-field.ts:92, text-control.ts:100,113, bool/src:55). Here
		// the value node is the hidden input of the widget: never on screen, never clicked, not
		// something a test can even see. So the marker names what the person does operate - this
		// node, the widget and the insert button inside it. The container handed to the widget
		// stays unmarked on purpose: it is addressed by role and accessible name, and a marker
		// there would let a test pass around the accessibility contract it is there to check.
		const root: HTMLElement = Tag.render`
			<div
				class="bizproc-fields-user"
				data-testid="${Text.encode(`bizproc-field-control-${this.getFieldName()}`)}"
			></div>
		`;

		// A node of its own for the widget: it wipes the classList of what it decorates and
		// sets its own class (user_selector.js:84-85), so the markup of the type has to live
		// on the root above it.
		const widgetContainer: HTMLElement = Tag.render`<div></div>`;
		Dom.append(widgetContainer, root);

		const selector = decorateNode(widgetContainer, this.#buildConfig(valueString));

		if (Type.isNull(selector))
		{
			const fallbackNode = this.#renderFallbackValueNode(widgetContainer, valueString);
			// Behind the widget container and nowhere else: the buttons of the core stand after the
			// control of the field, and here the widget owns everything before them.
			this.renderInsertButtons(fallbackNode).forEach((button) => Dom.append(button, root));
			this.#applyAccessibility(widgetContainer);

			return { root, valueNode: fallbackNode, namedNode: widgetContainer };
		}

		this.#attachWidget(widgetContainer, selector);
		selector.tagSelector.setAddButtonCaptionMore(Loc.getMessage(
			this.isMultiple() ? 'BIZPROC_JS_USER_SELECTOR_CHOOSE' : 'BIZPROC_JS_USER_SELECTOR_EDIT',
		) ?? undefined);

		if (this.isReadOnly())
		{
			// setReadonly, not setLocked: locking sets `inert` on the node and takes the field out
			// of the accessibility tree, while a read-only field still has to be readable. The
			// legacy render knows no read-only at all, hence it is applied here, right after the
			// widget was initialised.
			selector.tagSelector.setReadonly(true);
			// setReadonly only paints the container and drops its focus zone (tag-selector.ts:419-429),
			// and the `--air` styles outrank the rule that would hide the add button, so the button
			// stays on screen and opens the selection dialog - a read-only field would be editable.
			selector.tagSelector.hideAddButton();
		}

		// Last, on purpose: the widget creates the value node empty and reassembles its value
		// from the tags it parsed (user_selector.js:89-90), which normalizes the string and
		// drops the id of a structure node (`Name [HRR7]` -> `Name`). The field answers with
		// the string it was given.
		selector.valueNode.value = valueString;

		this.renderInsertButtons(selector.valueNode).forEach((button) => Dom.append(button, root));

		// After the widget: setReadonly repaints the container it was handed, so the ARIA of the
		// field is written once the widget is done with that node.
		this.#applyAccessibility(widgetContainer);

		return { root, valueNode: selector.valueNode, namedNode: widgetContainer };
	}

	/**
	 * The value the window opens on: one expression already in the field, and nothing otherwise.
	 * Read off what the field answers with - narrowed to the multiplicity of the field on the way
	 * in already (#toOwnMultiplicity) - rather than off the node the core would read, which here is
	 * the hidden input of the widget. A multiple field holds a list the window has no way to open
	 * on, so it opens blank.
	 */
	protected insertionInitialValue(_target: HTMLElement): string
	{
		if (this.isMultiple())
		{
			return '';
		}

		const value = this.getValue();

		return isExpressionValue(value) ? value : '';
	}

	/**
	 * The expression the person applied, put into the widget as one tag. The type writes nothing
	 * into the value node itself - which is why it answers this instead of letting the core write:
	 * the value gets there through the widget, and that is what keeps the competition rules its own
	 * - a single selection is replaced (tag-selector.ts:297-300), a multiple one appended to.
	 */
	protected applyInsertedValue(_target: HTMLElement, expression: string): void
	{
		const selector = this.#selector;

		if (Type.isNull(selector))
		{
			return;
		}

		const options = this.#tagOptionsForExpression(expression);

		this.#suppressChange = true;

		let added: unknown = null;

		try
		{
			// In single mode addTag() takes the tags off before adding one, and the widget - which
			// subscribed before the field did - empties the value node in between: without the flag
			// one insertion would announce two changes, the first of them with an empty value.
			added = selector.tagSelector.addTag(options);
		}
		finally
		{
			// A throw from the widget must not leave the flag raised - see applyValue.
			this.#suppressChange = false;
		}

		// A tag already there, or an addition a listener vetoed: the widget answers both with null
		// before anything is fired (tag-selector.ts:275-295), and both mean it changed nothing.
		if (Type.isNull(added))
		{
			return;
		}

		this.emitChange();
	}

	/**
	 * The options an inserted expression becomes a tag with (see #tagOptions for the rest). The id
	 * is the whole expression and never a piece of the parse: the widget cuts a value on every
	 * comma of its own (user_selector.js:321), so an expression written with one would reach the
	 * form cut short. The caption is the parse's to give, the way it is for a restored tag.
	 *
	 * The parse is capped like every other one here (see #parsableValue): the legacy widget reads a
	 * value with a quadratic expression, and this way in is fed by the selection window rather than
	 * by the server.
	 */
	#tagOptionsForExpression(expression: string): LegacySelectorItem
	{
		const parsable = this.#parsableValue(expression);
		// Nothing is asked of an empty string, here as in #syncTags: parseValue('') answers with one
		// nameless tag, and a caption taken off it would be blank where the whole expression is meant.
		const parsed = Type.isStringFilled(parsable) ? this.#selector?.parseValue(parsable) : null;
		const [first] = parsed ?? [];

		return this.#tagOptions({
			id: expression,
			entityId: EXPRESSION_ENTITY_ID,
			title: first?.title ?? expression,
		});
	}

	/**
	 * Makes the node the core names an object of the accessibility tree. Left a bare `<div>` it
	 * has the role `generic`, which is announced as nothing: the `<label for>` of the core cannot
	 * name a div, and the `aria-describedby` the core points at the caption goes nowhere.
	 *
	 * The role is `group` and not one of the input family: the node holds the tags, the search
	 * field and the add button of the widget - a composite container, not a control. `combobox`
	 * or `listbox` would promise a keyboard contract this type does not implement.
	 */
	#applyAccessibility(container: HTMLElement): void
	{
		Dom.attr(container, 'role', 'group');
		// Dom.attr wraps setAttribute (a DOM API, not an HTML sink): no Text.encode, or the screen
		// reader would read literal entities.
		Dom.attr(container, 'aria-label', this.accessibleName());

		if (this.isReadOnly())
		{
			// A native `disabled` has no effect on a <div> and `aria-readonly` is not allowed on a
			// group; aria-disabled is global and holds whatever the role is.
			Dom.attr(container, 'aria-disabled', 'true');
		}
	}

	/**
	 * What a screen reader calls this field. The requirement is part of the name (WCAG H90)
	 * because no ARIA state can carry it here - see namedNodeCarriesRequired - and the asterisk
	 * the core draws beside the name is aria-hidden.
	 *
	 * Only that addition belongs to the type: the name itself - trimmed, falling through to the
	 * field name where the property names the field with nothing - is the core's own rule, and
	 * naming this field by another rule than the rest is not what the requirement asks for.
	 */
	protected accessibleName(): string
	{
		const name = super.accessibleName();

		if (!this.isRequired())
		{
			return name;
		}

		// A phrase that was never loaded comes back as an empty string, not as null (core.js:4167-4172),
		// so `??` would leave the only carrier of the requirement empty.
		const requiredName = Loc.getMessage('BIZPROC_FIELDS_USER_REQUIRED_LABEL', { '#NAME#': name });

		return Type.isStringFilled(requiredName) ? requiredName : name;
	}

	/**
	 * The whole selection is one string in one node, never the list a multiple field reads: the
	 * one place this type narrows `BaseField.getValue()`, which answers a multiple field with a
	 * `string[]` of its rows. The widget holds every entity of the selection in a single value node,
	 * so there is no list to answer with. The narrowed return type says as much to whoever holds
	 * this type; a consumer branching on isMultiple() over a `BaseField` reference sees the union
	 * alone, hence the note here and on the base method.
	 */
	getValue(): string
	{
		const node = this.getValueNodes()[0];

		if (Type.isUndefined(node))
		{
			return '';
		}

		return (node as HTMLInputElement).value ?? '';
	}

	/**
	 * Written the same way round as the first render: the widget first, the value string last.
	 * The base would spread a multiple value over one node per entity, while the whole selection
	 * of this type lives in a single node of a single widget.
	 */
	protected applyValue(value: string | string[]): void
	{
		const text = this.#toValueString(value);

		// The whole selection is one string in one node, and the tags of the widget are assembled
		// from that very string: an equal string means the widget already shows this selection, so
		// rebuilding the tags would only remove and re-add every one of them. Safe to leave early -
		// the value the next render is built from is kept by setValue(), not here, and the widget
		// value node already holds the string this would write.
		if (text === this.getValue())
		{
			return;
		}

		this.#suppressChange = true;

		try
		{
			this.#syncTags(text);

			const node = this.getValueNodes()[0];

			if (!Type.isUndefined(node))
			{
				// Last: syncing the tags has the widget rewrite the value node from them, which
				// normalizes the string; the field answers with the one it was given.
				(node as HTMLInputElement).value = text;
			}
		}
		finally
		{
			// A throw from the widget must not leave the flag raised: the field would then stay
			// silent about every change the user makes afterwards.
			this.#suppressChange = false;
		}
	}

	protected release(): void
	{
		const selector = this.#selector;

		if (!Type.isNull(selector))
		{
			const tagSelector = selector.tagSelector;

			TAG_EVENTS.forEach((event) => {
				EventEmitter.unsubscribe(tagSelector, event, this.#handleTagChange);
			});
			EventEmitter.unsubscribe(tagSelector, 'onTagAdd', this.#handleTagAdd);

			// The dialog the widget built writes itself into a plain module Map of
			// ui.entity-selector and leaves it in destroy() alone (dialog.ts:266,292): a strong
			// reference, so dropping the node keeps every dialog of every render alive together
			// with the detached widget subtree behind it. Neither the legacy widget nor the tag
			// selector destroys it, so the type destroys what its own render created.
			tagSelector.getDialog()?.destroy();

			this.#selector = null;
		}

		// The container is let go with the subscription: the core calls release() first thing in
		// render(), while a consumer writes the value both before and after a re-render
		// (FieldManager.applyProperty) - a stale container would have applyValue() sync the tags
		// of a widget the field no longer owns.
		this.#widgetContainer = null;
	}

	/** Takes the freshly initialised widget over: what the field writes into and listens to. */
	#attachWidget(container: HTMLElement, selector: LegacySelector): void
	{
		this.#widgetContainer = container;
		this.#selector = selector;

		TAG_EVENTS.forEach((event) => {
			EventEmitter.subscribe(selector.tagSelector, event, this.#handleTagChange);
		});

		// The widget parsed its tags before the field took it over (user_selector.js:89-90).
		if (Type.isFunction(selector.tagSelector.getTags))
		{
			selector.tagSelector.getTags().forEach((tag) => this.#markTagDesign(tag));
		}
		EventEmitter.subscribe(selector.tagSelector, 'onTagAdd', this.#handleTagAdd);
	}

	#handleTagAdd = (event: BaseEvent): void => {
		const { tag } = event.getData() as { tag: LegacyTag };
		this.#markTagDesign(tag);
	};

	/**
	 * Puts the design of its chip on a tag as a modifier of its node. Done on `onTagAdd`, ahead of
	 * the render: the node is made once and kept (tag-item.ts:466), and the render only adds to its
	 * classes, so the chip never shows in the plain design first.
	 */
	#markTagDesign(tag: LegacyTag): void
	{
		// The look is all this is about: a tag the facade cannot read keeps the plain design.
		if (![tag?.getEntityId, tag?.getEntityType, tag?.getContainer].every((method) => Type.isFunction(method)))
		{
			return;
		}

		const design = tag.getEntityId() === EXPRESSION_ENTITY_ID
			? EXPRESSION_TAG_DESIGN
			: (tag.getEntityId() === 'user' ? USER_TAG_DESIGNS[tag.getEntityType()] : undefined);

		if (Type.isStringFilled(design))
		{
			Dom.addClass(tag.getContainer(), `--${design}`);
		}
	}

	/**
	 * The widget writes the selection straight into the value node without firing anything, so a
	 * change is announced from the tag events instead. Only onTagAdd/onTagRemove are listened to:
	 * the onAfter* pair is emitted from a promise (tag-selector.ts:313,367), by which time the
	 * synchronous flag below is down and a programmatic write would announce itself.
	 */
	#handleTagChange = (): void => {
		if (this.#suppressChange)
		{
			return;
		}

		this.emitChange();
	};

	/** Brings the tags shown by the widget onto the value the field was handed. */
	#syncTags(text: string): void
	{
		const container = this.#widgetContainer;
		const selector = this.#selector;

		// Both are taken over and let go together (see #attachWidget and release), so a widget
		// this field no longer owns is never written into.
		if (Type.isNull(container) || Type.isNull(selector))
		{
			return;
		}

		// Every tag taken off has the widget hand the browser focus to the next focusable node of
		// its own container, without ever asking where the focus is now (tag-selector.ts:355-365 ->
		// focus-navigator.ts:359-371). A write from code belongs to the caller and not to the person
		// at the keyboard, so the focus is left the way it was found - see #restoreFocus.
		const focusBefore = this.#focusedElement();

		selector.tagSelector.removeTags();

		const parsable = this.#parsableValue(text);

		// Nothing is parsed out of an empty string - the widget reads an empty value the same way
		// (user_selector.js:69), while parseValue('') would answer with one nameless tag.
		if (Type.isStringFilled(parsable))
		{
			selector.parseValue(parsable).forEach((item) => {
				// A value written from code is not an entity the user just picked, and the appearance
				// animation is not only cosmetic here: with it addTag reads and writes the geometry of
				// the container once the animation is over (tag-selector.ts:308-312).
				selector.tagSelector.addTag({ ...this.#tagOptions(item), animate: false });
			});
		}

		this.#restoreFocus(container, focusBefore);
	}

	/**
	 * The options a tag is added with. Both ways into the widget go through here - the insertion of
	 * an expression and the restore above - or the same expression would look one way when the user
	 * has just inserted it and another after the form was reopened.
	 *
	 * The colours are not the type's to name: they are read off the entity of the dialog the widget
	 * built (user_selector.js:123-131), so a repainted legacy palette moves the inserted tag along
	 * with the one picked in that dialog. Read by the entity of the item itself rather than for
	 * expressions alone: an entity the dialog gave no tag options answers `null`
	 * (entity.ts:208-227), and `null` is what leaves the colour to the widget.
	 */
	#tagOptions(item: LegacySelectorItem): LegacySelectorItem
	{
		// The widget hands over its dialog options in the constructor, but the facade admits a
		// tag selector without a dialog: there the tag is added the way it was until now.
		const entity = this.#selector?.tagSelector.getDialog()?.getEntity(item.entityId) ?? null;

		if (Type.isNull(entity))
		{
			return item;
		}

		return {
			...item,
			textColor: entity.getTagOption('textColor'),
			bgColor: entity.getTagOption('bgColor'),
		};
	}

	/**
	 * Leaves the browser focus the way #syncTags found it. What the widget took from elsewhere goes
	 * back there; where the focus was on nothing at all, the widget does not get to keep what the
	 * write took from no one - a write not started by a click (on load, on a timer, on an ajax
	 * answer) would otherwise scroll the form to the widget and move the point Tab continues from.
	 * Focus that already was inside the widget is left alone: moving it there is its own business.
	 * A remembered node no longer in the document is treated as the third case rather than the
	 * first: nothing can be focused there, so what the widget took is dropped instead of kept.
	 */
	#restoreFocus(container: HTMLElement, focusBefore: HTMLElement | null): void
	{
		if (!Type.isNull(focusBefore))
		{
			if (container.contains(focusBefore))
			{
				return;
			}

			if (document.activeElement !== focusBefore)
			{
				focusBefore.focus();
			}

			// A node taken out of the document between the snapshot and here - a neighbour field
			// re-rendered by the very event this write came with - cannot be focused at all, so the
			// focus is still where the widget put it and there is nowhere to hand it back to.
			if (document.activeElement === focusBefore)
			{
				return;
			}
		}

		this.#dropFocusTakenBy(container);
	}

	/** Undoes the focus the widget helped itself to where there is nobody to return it to. */
	#dropFocusTakenBy(container: HTMLElement): void
	{
		const focusTaken = this.#focusedElement();

		if (!Type.isNull(focusTaken) && container.contains(focusTaken))
		{
			focusTaken.blur();
		}
	}

	/**
	 * The element the browser focus is on, or null where it is on nothing. `document.activeElement`
	 * answers with `body` when nothing is focused (and with null while the document is being taken
	 * apart), and `body.focus()` is not an operation on a node without `tabindex` - taken for a
	 * place to return the focus to, either would silently leave it wherever the widget put it.
	 */
	#focusedElement(): HTMLElement | null
	{
		const focused = document.activeElement;

		if (!Type.isElementNode(focused) || focused === document.body || focused === document.documentElement)
		{
			return null;
		}

		return focused;
	}

	/**
	 * The value the widget gets. Explicit keys win over Property.Settings, which only fills
	 * the gaps - the order the legacy backend assembles the same config in (`$config +=
	 * $settings`, basetype/user.php:233-236). Spreading the settings last would let a
	 * property override the name of the value input and the value itself, and spreading them
	 * whole would hand the widget the service keys this type does not set at all - see
	 * SERVICE_CONFIG_KEYS.
	 */
	#buildConfig(value: string): LegacySelectorConfig
	{
		const settings = this.getProperty().Settings ?? {};
		// Keyed by whatever the server named a setting: a bag with no prototype cannot be reached
		// through one of its own.
		const gapFillers: Record<string, unknown> = Object.create(null);

		Object.keys(settings).forEach((key) => {
			if (!SERVICE_CONFIG_KEYS.has(key))
			{
				gapFillers[key] = settings[key];
			}
		});

		return {
			...gapFillers,
			// Not getControlName(): it appends `[]` for a multiple field, and the legacy value
			// parsing expects the flat name.
			valueInputName: this.getFieldName(),
			// The config value is what the widget parses its tags out of, so it is capped; the
			// value node gets the whole string afterwards either way (see renderControl).
			value: this.#parsableValue(value),
			multiple: this.isMultiple(),
			required: this.isRequired(),
			canUseHumanResources: Extension.getSettings(EXTENSION_ID).get('canUseHumanResources') === true,
		};
	}

	/**
	 * The part of the value the widget is given to parse. Over the ceiling nothing is: the field
	 * keeps the value and answers with it, only the tags of it are not drawn - losing a value the
	 * field was handed would be a worse answer to a slow parse than showing it untagged.
	 */
	#parsableValue(value: string): string
	{
		if (value.length <= MAX_PARSED_VALUE_LENGTH)
		{
			return value;
		}

		console.error(
			`[bizproc.fields.user] value of "${this.getFieldName()}" is ${value.length} characters long, over the `
			+ `${MAX_PARSED_VALUE_LENGTH} the legacy widget is asked to parse; the value is kept, its tags are not shown`,
		);

		return '';
	}

	/** Keeps the field collectable by the form where the legacy widget is not on the page. */
	#renderFallbackValueNode(container: HTMLElement, value: string): HTMLInputElement
	{
		const node: HTMLInputElement = Tag.render`
			<input type="hidden" name="${Text.encode(this.getFieldName())}"/>
		`;
		node.value = value;
		Dom.append(node, container);

		return node;
	}

	/**
	 * The value the widget is given: the string the server printed for it where the property carries one
	 * (`Printable: { source, text }`, ActivityControlsBuilder), so the field shows names rather than the
	 * stored `user_N`. The text belongs to `source` alone - a value taken from the snapshot of a form is
	 * already printable and differs from it, so it goes as it is. On save the server turns the printable
	 * string back into the stored form (User::extractValue), the way it does for the legacy control.
	 */
	#printableValueOf(value: string | string[] | null): string | string[] | null
	{
		const property: Record<string, unknown> = this.getProperty();
		const printable: unknown = property.Printable;

		if (!Type.isPlainObject(printable))
		{
			return value;
		}

		const { source, text } = printable;
		const isPrintedForValue = Type.isArray(source) && Type.isArray(value)
			? source.length === value.length && source.every((item, index) => item === value[index])
			: source === value;

		if (!isPrintedForValue)
		{
			return value;
		}

		if (Type.isString(text))
		{
			return text;
		}

		console.error(
			`[bizproc.fields.user] no printable value for "${this.getFieldName()}", the stored value is shown as is`,
		);

		return value;
	}

	/** The whole selection travels as one comma-separated string, never as the core's list. */
	#toValueString(value: string | string[] | null): string
	{
		// Empty elements are dropped the way the base drops them (base-field.ts:298-300): the
		// widget takes an empty pair between two commas down to its last parse branch, where it
		// makes a tag out of it unconditionally (user_selector.js:396-401) - a nameless tag on
		// screen for a slot the user never filled.
		const text = Type.isArray<string>(value)
			? value.filter((item) => item !== '').join(',')
			: (value ?? '');

		return this.#toOwnMultiplicity(text);
	}

	/**
	 * The value string cut down to the multiplicity of the field. A single field holds one entity
	 * and the widget only holds itself to that on screen: in single mode addTag() removes the tags
	 * it has before adding one (tag-selector.ts:297-299), so a longer string would leave the field
	 * showing one employee while answering the form with every one of them.
	 *
	 * Where a property stops being Multiple the value is carried over by the core, which collapses
	 * a list to its first filled item (FieldManager.#adaptValue) - the string this type answers
	 * with even when Multiple is the one shape that never reaches that branch, hence the same
	 * collapsing here, by the same rule. What counts as one entity is #splitEntities: the comma the
	 * widget reads the value by (user_selector.js:321), taken at the top level alone.
	 */
	#toOwnMultiplicity(text: string): string
	{
		if (this.isMultiple())
		{
			return text;
		}

		return this.#splitEntities(text).find((item) => Type.isStringFilled(item)) ?? '';
	}

	/**
	 * The entities of a value string, cut on the commas between them and on no other: an entity may
	 * be an expression rather than an employee, and an expression carries commas of its own (see
	 * splitTopLevelValues, where the rule lives for every type that reads a list off a scalar).
	 *
	 * The counter behind it knows nothing of quotes, so the brace of `{{=concat("{", A)}}` opens a
	 * depth that never closes and the rest stays one entity. Escaping the separator is what would
	 * settle that, and it is not this type's to introduce - the value format is the legacy widget's
	 * (user_selector.js:321).
	 */
	#splitEntities(text: string): string[]
	{
		return splitTopLevelValues(text);
	}
}

FieldRegistry.register('user', UserField);

export { UserField };
