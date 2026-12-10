import { Dom, Tag, Text, Type } from 'main.core';
import { BaseEvent, EventEmitter } from 'main.core.events';

import { type BaseField } from '../../model/base-field/base-field';
import { type CreateFieldParams, FieldFactory, resolveSelectionProvider } from '../field-factory/field-factory';
import { FieldRegistry } from '../field-registry/field-registry';
import { EventName, RenderMode } from '../../const/const';
import {
	type FieldValueState,
	type ManagerOptions,
	type Property,
	type RenderedField,
	type RenderFieldParams,
	type RenderModeValue,
} from '../../const/type';
import { BoolView, readBoolView } from '../../lib/bool-view/bool-view';
import { getExpressionFieldName, isExpressionValue, splitTopLevelValues } from '../../lib/expression/expression';
import { isMultiple, isSelectionAllowed } from '../../lib/property/property';
import { canApplySelectionDecorator, type SelectionProvider } from '../../model/selection/selection';
import { FieldLayout, initFieldHints } from '../../model/field-layout/field-layout';
import { BackendRenderer } from '../../infrastructure/service/backend-renderer/backend-renderer';
import {
	getExtensionState,
	getTypeExtension,
	loadTypeExtension,
} from '../../infrastructure/service/type-loader/type-loader';

/**
 * Manager options plus the caller's say on value insertion - one field per point of insertion:
 * `selectionProvider` stands behind the `...` button and the old value selector,
 * `builderProvider` behind the `sigma-A` button and the value constructor. A provider is used as
 * given, `null` turns its point off, an omitted field means the same. A field drawn by the server
 * has room for one decoration: `builderProvider` when it is passed, `selectionProvider` otherwise.
 * The fields are declared here and not in ManagerOptions because the const layer, where that type
 * lives, may not depend on the domain.
 *
 * `pendingValueInputs` has the wrapper of a field waiting for its type carry the value of the field
 * in hidden inputs, laid out the way the drawn control of its type submits it (see
 * layOutPendingValue): a form that reads its fields from the DOM sees that field too. Off unless asked.
 */
export type FieldManagerOptions = ManagerOptions & {
	selectionProvider?: SelectionProvider | null,
	builderProvider?: SelectionProvider | null,
	pendingValueInputs?: boolean,
};

export type RenderCollectionItem = {
	property: RenderFieldParams['property'],
	fieldName: string,
	value?: string | string[] | null,
};

/**
 * One rendered field in the manager's accounting. `field` is null for a type the
 * registry does not know: such a field is rendered by the backend, so there is no
 * instance to read a value from or to re-render.
 *
 * A field whose type is still being loaded has no instance either: `waiting` holds the params it
 * is to be drawn with, taking the values and the properties written meanwhile. Such a field is
 * handed out as a wrapper (`wrapped`), and the wrapper stays its node whatever is drawn inside.
 * `serverPlaceholder` is the placeholder a field went to the backend with: until it settles for a wrapped
 * field, for good for one that is laid out with its name around the placeholder (see #renderOnServer).
 */
type FieldEntry = {
	fieldName: string,
	field: BaseField | null,
	node: HTMLElement,
	waiting: RenderFieldParams | null,
	wrapped: boolean,
	serverPlaceholder: HTMLElement | null,
};

/** The release hook of a field type, as seen from here - see releaseField(). */
type ReleasableField = {
	release: () => void,
};

type PendingValueInput = {
	name: string,
	value: string,
};

const PENDING_VALUE_ROLE = 'bizproc-fields-pending-value';

/**
 * A value comes from the server as JSON, so an `int` or a numeric key of a list arrives as a number:
 * it is read as the text its control submits, or a filled value would be taken for an empty one.
 */
function toValueText(item: unknown): unknown
{
	return Type.isNumber(item) ? String(item) : item;
}

/**
 * The inputs a field waiting for its type submits: its value laid out the way the drawn control of
 * that type would send it, so that the backend reads it back the same way (Base::extractValue).
 * The types are not loaded yet, so what they do is spelled out here by type name:
 * - a type with the expression mode (see BaseField.supportsExpressionMode) offered to this field
 *   keeps an expression in `{name}_text` - for a list only where there is no ordinary value, which is
 *   what the backend reads it back past; the backend type of `bool` takes no expression from `name`;
 * - `user` sends the whole selection as one `name` string, expressions in it (User::extractValue);
 * - `bool` without the mode sends the state of its control: 'Y' or 'N';
 * - any other type keeps an expression in `name` as an ordinary value.
 * An empty list keeps one empty `name[]`: the backend drops it, and a form looking for the field
 * by name still finds it.
 */
function layOutPendingValue(
	fieldName: string,
	property: Property,
	renderMode: RenderModeValue,
	value: string | string[] | null | undefined,
): PendingValueInput[]
{
	const multiple = isMultiple(property);
	const items = (Type.isArray<string>(value) ? value : [value ?? ''])
		.map((item) => toValueText(item))
		.filter((item): item is string => Type.isStringFilled(item));
	const valueName = multiple ? `${fieldName}[]` : fieldName;
	const listOf = (values: string[]): PendingValueInput[] => {
		const filled = multiple ? values : values.slice(0, 1);

		return (filled.length > 0 ? filled : ['']).map((item) => ({ name: valueName, value: item }));
	};

	if (property.Type === 'user')
	{
		const text = items.join(',');
		const userValue = multiple
			? text
			: (splitTopLevelValues(text).find((item) => Type.isStringFilled(item)) ?? '');

		return [{ name: fieldName, value: userValue }];
	}

	const isBool = property.Type === 'bool';
	const hasExpressionMode = (
		property.Type === 'select'
		|| property.Type === 'file'
		|| (isBool && readBoolView(property) !== BoolView.Checkbox && renderMode !== RenderMode.Public)
	);

	if (hasExpressionMode && isSelectionAllowed(property, renderMode))
	{
		const ordinary = items.filter((item) => !isExpressionValue(item));
		const expression = items.find((item) => isExpressionValue(item));
		const inputs = listOf(ordinary);

		if (Type.isUndefined(expression) || ordinary.length > 0)
		{
			return inputs;
		}

		return [...inputs, { name: getExpressionFieldName(fieldName), value: expression }];
	}

	if (isBool)
	{
		return listOf(items.map((item) => (item === 'Y' ? 'Y' : 'N')));
	}

	return listOf(items);
}

export class FieldManager
{
	#options: FieldManagerOptions;
	#entries: Map<string, FieldEntry> = new Map();
	#fieldIdCounter: number = 0;
	#backendRenderer: BackendRenderer;
	/** Fields of the current wave that wait for their type or for the server render behind it. */
	#waitingIds: Set<string> = new Set();
	/** Fields of the current wave that reached the drawing or the server outcome, in that order. */
	#settledIds: string[] = [];
	#destroyed: boolean = false;
	readonly #selectionProvider: SelectionProvider;
	readonly #builderProvider: SelectionProvider;

	constructor(options: FieldManagerOptions = {})
	{
		this.#options = options;
		this.#selectionProvider = resolveSelectionProvider(options.selectionProvider);
		this.#builderProvider = resolveSelectionProvider(options.builderProvider);
		const backendProvider = Type.isNil(options.builderProvider) ? this.#selectionProvider : this.#builderProvider;
		// Infrastructure gets the provider and the rule of decoration handed in: it may not import
		// the domain at runtime, so the choice stays on this side of the boundary.
		this.#backendRenderer = new BackendRenderer(options, {
			provider: backendProvider,
			canApply: (property: Property): boolean => canApplySelectionDecorator(property, backendProvider),
		});
	}

	renderField(params: RenderFieldParams): RenderedField
	{
		const type = params.property.Type;

		if (FieldRegistry.has(type))
		{
			const field = this.#createField(params);
			if (!Type.isNull(field))
			{
				return this.#track(params.fieldName, field, field.render());
			}

			return this.#trackServerField(params);
		}

		// A type that is not registered yet is drawn here only while its extension may still bring it:
		// outside the map, refused, or loaded without registering the type, it goes to the server.
		const extension = getTypeExtension(type);
		const state = Type.isNull(extension) ? null : getExtensionState(extension);

		if (Type.isNull(extension) || state === 'loaded' || state === 'failed')
		{
			return this.#trackServerField(params);
		}

		return this.#renderDeferred(params, extension);
	}

	/**
	 * Renders every item in input order. Unregistered types leave one request per
	 * document type group: BackendRenderer collects the placeholders of this loop and
	 * flushes them together, so the guarantee holds regardless of what the caller does
	 * with the returned list.
	 */
	renderCollection(items: RenderCollectionItem[]): RenderedField[]
	{
		return items.map((item) => this.renderField({
			property: item.property,
			fieldName: item.fieldName,
			value: item.value ?? null,
		}));
	}

	/**
	 * Applies a changed property and returns the markup that replaced the previous one.
	 * Returns null for an id the manager does not know - a caller that already released
	 * the field gets no node back.
	 */
	applyProperty(fieldId: string, property: Property): HTMLElement | null
	{
		const entry = this.#entries.get(fieldId);

		if (Type.isUndefined(entry))
		{
			return null;
		}

		// A field waiting for its type takes the property on for the drawing to come. Another type is
		// another field here too, and what the caller holds is the wrapper either way.
		if (!Type.isNull(entry.waiting))
		{
			if (property.Type === entry.waiting.property.Type)
			{
				// Adapted as a drawn field adapts it below; an absent value is read by the new property.
				const value = entry.waiting.value;
				entry.waiting = {
					...entry.waiting,
					property,
					value: Type.isNil(value) ? value : FieldManager.#adaptValue(value, property),
				};
				this.#writePendingValue(entry.node, entry.waiting);
			}

			return entry.node;
		}

		const field = entry.field;

		// A backend-rendered field has no instance to re-render, and another type is
		// another field: the caller releases this one and renders the new type instead.
		if (Type.isNull(field) || property.Type !== field.getProperty().Type)
		{
			return entry.node;
		}

		// The whole of what the field holds, not its value alone: a field being filled by an
		// expression keeps its value node empty, so carrying the value would carry that emptiness
		// and drop the expression at the first property change (see BaseField.getValueState).
		const state = field.getValueState();
		const carriedState: FieldValueState = {
			...state,
			// Only the value changes shape with the multiplicity: the expression travels under the
			// one `{name}_text` name whatever the field is, and the mode is no value at all.
			value: FieldManager.#adaptValue(state.value, property),
		};

		field.setProperty(property);

		// Written back before the rebuild too: render() lays out the rows of a multiple
		// field from the value the field holds, so seeding it first is what keeps every
		// item of the snapshot. Re-applied after the rebuild to reach the fresh controls.
		field.setValueState(carriedState);
		const nextNode = field.render();
		field.setValueState(carriedState);

		if (entry.wrapped)
		{
			Dom.clean(entry.node);
			Dom.append(nextNode, entry.node);

			return entry.node;
		}

		Dom.replace(entry.node, nextNode);
		entry.node = nextNode;

		return nextNode;
	}

	/**
	 * Read through getEffectiveValue(), not getValue(): a field filled by an expression keeps its
	 * control empty, and answering with that emptiness would tell the caller the field holds
	 * nothing while the expression is on the screen and on its way to the server.
	 */
	getValue(fieldName: string): string | string[] | null
	{
		const fieldId = this.#findIdByName(fieldName);

		if (Type.isNull(fieldId))
		{
			return null;
		}

		return this.getFieldValue(fieldId);
	}

	/**
	 * Value of exactly the field the id was issued for. Addressing by name reaches the first
	 * field rendered under it, which is the wrong one as soon as a form shares one manager
	 * between namesakes - a caller that kept its fieldId reads its own field through this.
	 * Null when the id is unknown or when the field came from the backend and has no instance.
	 * A field waiting for its type answers with the value it is to be drawn with.
	 */
	getFieldValue(fieldId: string): string | string[] | null
	{
		const entry = this.#entries.get(fieldId);

		if (Type.isUndefined(entry))
		{
			return null;
		}

		return FieldManager.#readEntry(entry);
	}

	/**
	 * Writes into exactly the field the id was issued for - the counterpart of getFieldValue().
	 * Addressing by name reaches the first field rendered under it, which is the wrong one as
	 * soon as a form shares one manager between namesakes. A backend-rendered field has no
	 * instance to write into and is left as it is; a field waiting for its type is drawn with
	 * the value written.
	 */
	setFieldValue(fieldId: string, value: string | string[]): void
	{
		const entry = this.#entries.get(fieldId);

		if (Type.isUndefined(entry))
		{
			return;
		}

		if (!Type.isNull(entry.waiting))
		{
			entry.waiting = { ...entry.waiting, value };
			this.#writePendingValue(entry.node, entry.waiting);

			return;
		}

		entry.field?.setValue(value);
	}

	getValues(): Record<string, string | string[]>
	{
		const result: Record<string, string | string[]> = {};
		/**
		 * The one expression a name carries, kept apart from the values while they accumulate.
		 * `{name}_text` is a name in the DOM and not a field's own: a group of namesakes submits
		 * one companion - the last rendered - so the expressions of the earlier ones reach the
		 * backend no more than the empty companion of a namesake standing on its value does.
		 */
		const expressions: Record<string, string | string[]> = {};

		this.#entries.forEach((entry) =>
		{
			const value = FieldManager.#readEntry(entry);

			if (Type.isNull(value))
			{
				return;
			}

			// A field waiting for its type has nothing but a value: it stands on it like a drawn one.
			if (!Type.isNull(entry.field) && entry.field.carriesExpression())
			{
				expressions[entry.fieldName] = value;

				return;
			}

			// Being the later companion, an empty one leaves the whole name without an expression.
			delete expressions[entry.fieldName];

			const collected = result[entry.fieldName];

			// Fields sharing a name collapse the way a form submit does: `name[]` controls
			// accumulate into one list, a plain `name` keeps the last rendered value.
			result[entry.fieldName] = Type.isArray<string>(collected) && Type.isArray<string>(value)
				? [...collected, ...value]
				: value;
		});

		// Put back the way the backend puts it back: appended behind the values it stands beside
		// (Base::extractValueMultiple), and standing for them where the value came out empty
		// (Base::extractValueSingle takes `{name}_text` only past an empty value - and past the
		// empty value node of the very field the companion belongs to, which is the last one).
		Object.entries(expressions).forEach(([fieldName, expression]) =>
		{
			const collected = result[fieldName];

			result[fieldName] = Type.isArray<string>(expression) && Type.isArray<string>(collected)
				? [...collected, ...expression]
				: expression;
		});

		return result;
	}

	setValue(fieldName: string, value: string | string[]): void
	{
		const fieldId = this.#findIdByName(fieldName);

		if (!Type.isNull(fieldId))
		{
			this.setFieldValue(fieldId, value);
		}
	}

	releaseField(fieldId: string): void
	{
		const entry = this.#entries.get(fieldId);

		if (Type.isUndefined(entry))
		{
			return;
		}

		if (Type.isNull(entry.field))
		{
			// What a backend-rendered field holds instead of an instance: its node is the
			// placeholder queued for render, and a field released before the queue is flushed
			// must not be requested. Only its own item goes - the neighbours keep rendering. A
			// wrapped field queued its own placeholder inside the wrapper; one still waiting for its
			// type has queued nothing, and the load it waits on is shared by the page and goes on.
			this.#backendRenderer.cancelPlaceholder(entry.serverPlaceholder ?? entry.node);
		}
		else
		{
			// Before the node goes: a type may hold something that outlives it - a picker whose
			// popup PopupManager keeps - and removing the node alone would leak it. The hook is
			// protected on purpose (releasing a field is the manager's call, not the consumer's),
			// and the manager is no descendant of BaseField, hence the assertion.
			(entry.field as unknown as ReleasableField).release();
		}

		this.#entries.delete(fieldId);
		Dom.remove(entry.node);
		this.#finishWaiting(fieldId, false);
	}

	/**
	 * Hands every field still waiting for its type to the server, with what it holds by now - the way
	 * a type refused after its load goes there. The type arriving later finds nothing to draw: the
	 * field is no longer waiting. The load itself goes on, and the next manager draws the type.
	 */
	renderPendingOnServer(): void
	{
		for (const [fieldId, entry] of this.#entries)
		{
			if (!Type.isNull(entry.waiting))
			{
				const params = entry.waiting;
				entry.waiting = null;
				this.#handWrappedToServer(fieldId, params);
			}
		}
	}

	destroy(): void
	{
		// Backend rendering is queued and flushed on a microtask: without this, a manager
		// destroyed before it ran still sends the request and answers into dead nodes. Only
		// the death of the manager empties the whole queue - releaseField() drops the item of
		// the one field it releases, because a manager shared between callers keeps rendering
		// for the fields that stay.
		this.#backendRenderer.cancelPending();

		// Before the fields go: their release closes the wave, and a dead manager announces nothing.
		this.#destroyed = true;
		[...this.#entries.keys()].forEach((fieldId) => this.releaseField(fieldId));

		// After the fields, and only here: one provider of a point serves every field of the
		// manager, so what it holds outside them - its own window standing in the body - outlives
		// the release of a single field and would be left over whatever comes next (see
		// SelectionProvider.release). Both points are let go, each by its own provider.
		this.#selectionProvider.release?.();
		this.#builderProvider.release?.();
	}

	#track(
		fieldName: string,
		field: BaseField | null,
		node: HTMLElement,
		waiting: RenderFieldParams | null = null,
	): RenderedField
	{
		this.#fieldIdCounter += 1;
		const fieldId = `bizproc-field-${this.#fieldIdCounter}`;

		this.#entries.set(fieldId, {
			fieldName,
			field,
			node,
			waiting,
			wrapped: !Type.isNull(waiting),
			serverPlaceholder: null,
		});

		return { fieldId, node };
	}

	/**
	 * A manager option outranks the same field in the params: a form speaks for all of its fields
	 * at once. The param is what the caller gets where the manager left the choice open - the case
	 * of a lone control that built a manager of its own. Null for a type the registry does not know.
	 */
	#createField(params: RenderFieldParams): BaseField | null
	{
		const fieldParams: CreateFieldParams = {
			...params,
			renderMode: this.#resolveRenderMode(params),
			showLabels: this.#options.showLabels ?? params.showLabels ?? true,
			showDescriptions: this.#options.showDescriptions ?? params.showDescriptions ?? true,
			documentType: this.#options.documentType ?? params.documentType,
			selectionProvider: this.#selectionProvider,
			builderProvider: this.#builderProvider,
		};

		return FieldFactory.create(params.property.Type, fieldParams);
	}

	#resolveRenderMode(params: RenderFieldParams): RenderModeValue
	{
		return this.#options.renderMode ?? params.renderMode ?? RenderMode.NewDesigner;
	}

	/**
	 * The same rule as #createField(), and for the same reason: a field the registry does not know
	 * is still a field of this form, and the mode it is rendered in must not depend on that.
	 *
	 * The server markup is the control alone, so where the manager draws the names a server field gets
	 * its name the way a registered one does: the name block of the layout over the placeholder, there
	 * while the field loads, when it fails and once it is drawn. `placeholder` is what the renderer
	 * fills and cancels, `node` is what goes into the form.
	 */
	#renderOnServer(params: RenderFieldParams, onSettled?: () => void): { placeholder: HTMLElement, node: HTMLElement }
	{
		const placeholder = this.#backendRenderer.renderPlaceholder(
			params.fieldName,
			params.property,
			params.value ?? null,
			this.#options.documentType ?? params.documentType,
			this.#options.renderMode ?? params.renderMode,
			onSettled,
		);

		const showLabels = this.#options.showLabels ?? params.showLabels ?? true;
		const nameBlockNode = showLabels
			? FieldLayout.renderNameBlock({
				property: params.property,
				isGroup: false,
				showDescription: this.#options.showDescriptions ?? params.showDescriptions ?? true,
			})
			: null;

		if (Type.isNull(nameBlockNode))
		{
			return { placeholder, node: placeholder };
		}

		const node = FieldLayout.assemble({ nameBlockNode, controlNode: placeholder, showLabels });
		initFieldHints(node);

		return { placeholder, node };
	}

	#trackServerField(params: RenderFieldParams): RenderedField
	{
		const { placeholder, node } = this.#renderOnServer(params);
		const rendered = this.#track(params.fieldName, null, node);
		const entry = this.#entries.get(rendered.fieldId);

		if (!Type.isUndefined(entry))
		{
			entry.serverPlaceholder = placeholder;
		}

		return rendered;
	}

	/**
	 * Hands out a wrapper at once and draws the field into it once the extension of its type has
	 * loaded - or a server placeholder, where the load was refused or did not register the type.
	 */
	#renderDeferred(params: RenderFieldParams, extension: string): RenderedField
	{
		const wrapper: HTMLElement = Tag.render`
			<div
				class="bizproc-fields-lazy-placeholder"
				data-field-name="${Text.encode(params.fieldName)}"
				aria-busy="true"
			></div>
		`;
		const rendered = this.#track(params.fieldName, null, wrapper, { ...params });

		this.#writePendingValue(wrapper, params);
		this.#waitingIds.add(rendered.fieldId);
		void loadTypeExtension(extension).then(() => this.#renderLoaded(rendered.fieldId));

		return rendered;
	}

	#renderLoaded(fieldId: string): void
	{
		const entry = this.#entries.get(fieldId);

		// Released, or taken down with the manager, while the extension loaded: nothing to draw.
		if (Type.isUndefined(entry) || Type.isNull(entry.waiting))
		{
			return;
		}

		const params = entry.waiting;
		entry.waiting = null;

		let drawn: { field: BaseField, node: HTMLElement } | null = null;
		try
		{
			const field = this.#createField(params);
			drawn = Type.isNull(field) ? null : { field, node: field.render() };
		}
		catch (error)
		{
			// Nobody up the stack would hear of it: this runs after the load, not inside renderField().
			// A type that fails to build or draw goes to the server like one the load did not register.
			console.error(`[bizproc.fields] FieldManager: type "${params.property.Type}" failed to render`, error);
		}

		if (!Type.isNull(drawn))
		{
			entry.field = drawn.field;
			FieldManager.#dropPendingValue(entry.node);
			Dom.append(drawn.node, entry.node);
			Dom.attr(entry.node, 'aria-busy', null);
			this.#finishWaiting(fieldId, true);

			return;
		}

		this.#handWrappedToServer(fieldId, params);
	}

	/**
	 * The hidden inputs of the value stay until the server answers: up to then they are all the form
	 * has of the field. Called for a field of the manager that has just stopped waiting.
	 */
	#handWrappedToServer(fieldId: string, params: RenderFieldParams): void
	{
		const entry = this.#entries.get(fieldId) as FieldEntry;
		const server = this.#renderOnServer(params, () => {
			// A field released after its placeholder was sent: the answer lands in a node nobody holds.
			if (this.#entries.get(fieldId) !== entry)
			{
				return;
			}

			entry.serverPlaceholder = null;
			FieldManager.#dropPendingValue(entry.node);
			Dom.attr(entry.node, 'aria-busy', null);
			this.#finishWaiting(fieldId, true);
		});
		entry.serverPlaceholder = server.placeholder;
		Dom.append(server.node, entry.node);
	}

	/**
	 * Lays the value of a waiting field out anew into its wrapper, where the manager was asked to.
	 * The wrapper holds nothing else while the field waits.
	 */
	#writePendingValue(wrapper: HTMLElement, params: RenderFieldParams): void
	{
		if (this.#options.pendingValueInputs !== true)
		{
			return;
		}

		const { fieldName, property, value } = params;

		FieldManager.#dropPendingValue(wrapper);
		layOutPendingValue(fieldName, property, this.#resolveRenderMode(params), value).forEach((input) => {
			Dom.append(
				Dom.create('input', {
					attrs: { type: 'hidden', name: input.name, value: input.value, 'data-role': PENDING_VALUE_ROLE },
				}),
				wrapper,
			);
		});
	}

	static #dropPendingValue(wrapper: HTMLElement): void
	{
		wrapper.querySelectorAll<HTMLElement>(`:scope > input[data-role="${PENDING_VALUE_ROLE}"]`).forEach((input) => {
			Dom.remove(input);
		});
	}

	/**
	 * Takes a field out of the current wave - `reached` when it got drawn or the server answered for
	 * it, not when it was released - and announces the wave once no field of it waits any more.
	 */
	#finishWaiting(fieldId: string, reached: boolean): void
	{
		if (!this.#waitingIds.delete(fieldId))
		{
			return;
		}

		if (reached)
		{
			this.#settledIds.push(fieldId);
		}

		if (this.#waitingIds.size > 0 || this.#destroyed)
		{
			return;
		}

		const fieldIds = this.#settledIds;
		this.#settledIds = [];

		EventEmitter.emit(EventName.DeferredRenderFinished, new BaseEvent({ data: { manager: this, fieldIds } }));
	}

	/**
	 * Addressing by field name keeps working while several fields share a name: it
	 * reaches the first one rendered under that name, drawn or waiting for its type.
	 */
	#findIdByName(fieldName: string): string | null
	{
		for (const [fieldId, entry] of this.#entries)
		{
			if (entry.fieldName === fieldName && (!Type.isNull(entry.field) || !Type.isNull(entry.waiting)))
			{
				return fieldId;
			}
		}

		return null;
	}

	/**
	 * What a field answers with. A field waiting for its type answers with the value it is to be
	 * drawn with, an absent one read the way the field would read it; a field the server draws
	 * has no instance and answers null.
	 */
	static #readEntry(entry: FieldEntry): string | string[] | null
	{
		if (!Type.isNull(entry.waiting))
		{
			return entry.waiting.value ?? (isMultiple(entry.waiting.property) ? [] : '');
		}

		return Type.isNull(entry.field) ? null : entry.field.getEffectiveValue();
	}

	/**
	 * Carries a value across a property change: a scalar becomes a one-item list when the
	 * field turns multiple, and a list collapses to its first filled item when it stops
	 * being multiple, so the value survives the re-render in the shape the field expects.
	 */
	static #adaptValue(value: string | string[], property: Property): string | string[]
	{
		if (isMultiple(property))
		{
			if (Type.isArray<string>(value))
			{
				return value;
			}

			const item = toValueText(value);

			return Type.isStringFilled(item) ? [item] : [];
		}

		if (Type.isArray<string>(value))
		{
			return value
				.map((item) => toValueText(item))
				.find((item): item is string => Type.isStringFilled(item)) ?? '';
		}

		return value;
	}
}
