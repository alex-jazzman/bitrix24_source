import { Dom, Event, Runtime, Type } from 'main.core';
import { type BaseEvent } from 'main.core.events';
import { markRaw } from 'ui.vue3';
import { FeatureCode } from 'bizprocdesigner.feature';

import { useFeature } from '../composables/feature';
import { ensureFieldsFramework, getLoadedFieldsFramework } from './fields-framework-loader.ts';
import { locateValueTarget } from './legacy-form-fields';

/**
 * The shared slice of rendering the settings controls of a node.
 *
 * Four forms - the ordinary panel, the base settings of a composite node, the form of a nested action
 * and the form of a test run - hand their fields over to the field engine of `bizproc` and then wait
 * for one global finish event. The order of that handover is what this module owns, and the
 * differences of the forms are parameters of the call rather than decisions made here.
 *
 * Which engine draws the fields is decided here and nowhere else: with the feature on and the
 * framework of `bizproc.fields` at hand the fields go to it, and the legacy collection of the core
 * draws them otherwise. Both branches answer with the same map, so no form knows the difference.
 *
 * Whether the fields of the framework accept an inserted value is decided here too, and for the same
 * reason: the adapters of the two points of insertion are handed to the manager once, at its
 * construction. What they offer is not decided here - the `...` button opens the old value selector
 * of the editor and the `sigma` one the value constructor, both built in the layer of the forms over
 * the context of their node, and the ready providers come down as parameters of the call.
 *
 * The one invariant worth naming: the subscription on the finish event stands before anything foreign
 * runs - before the constructor of an activity renderer (modules `bizproc`, `crm`) and before any
 * callback of the form. The event of the engine arrives in a microtask at the earliest, so a single
 * yield of control between the call of the collection and the subscription would lose it forever, and
 * the form would stay under its loading indicator. That is what keeps the wait for the lazy load of
 * the framework at the entry of the asynchronous call and out of the handover itself.
 */

const RENDER_FINISHED_EVENT = 'BX.Bizproc.FieldType.onCollectionRenderControlFinished';

/**
 * The content of a node the engine hands back before it fills it in
 * (`Dom.create('div', { text: '...' })`, `bizproc/install/js/bizproc/fieldtype.js`). The guard
 * against an event of a foreign sender is written against this literal of a foreign module: change
 * it there and the guard silently degrades into "accept the first event".
 */
const ENGINE_PLACEHOLDER_TEXT = '...';

/**
 * The marker of a field the framework handed to the server instead of drawing it
 * (`BackendRenderer.renderPlaceholder()`, module `bizproc`). The answer is read off the result of
 * the collection and never off `FieldRegistry`: a registered type whose factory answered `null`
 * goes to the server too, and asking the registry would say "nothing is pending" for it.
 */
const BACKEND_PLACEHOLDER_CLASS = 'bizproc-fields-backend-placeholder';

/**
 * The wrapper the framework hands out for a field whose type has not arrived yet
 * (`FieldManager.#renderDeferred()`, module `bizproc`): it holds `aria-busy` until the field is drawn
 * into it or the server answers for it.
 */
const LAZY_PLACEHOLDER_CLASS = 'bizproc-fields-lazy-placeholder';

/** A field with a renderer of its own: the engine is not asked to draw it. */
const CUSTOM_CONTROL_TYPE = 'custom';

/**
 * How long a form waits for each load before it opens with what it has: the framework and the adapter
 * count from the entry, the types of the fields from the arrival of the framework. The same span bounds
 * the wait of an activity renderer for the fields still waiting for their types.
 */
export const PRELOAD_TIMEOUT_MS = 3000;

/**
 * The adapter of value insertion for the fields of the framework. Named by a string and
 * never imported, for the same reason the framework itself is not: an import would put the extension
 * into the `rel` of the built config of the editor, and it would arrive on every page load while the
 * feature is off.
 */
const SELECTION_EXTENSION = 'bizprocdesigner.fields-selection';

const noop = () => {};

type FieldsFramework = {
	FieldManager: Function,
	RenderMode: { [key: string]: string },
	EventName: { [key: string]: string },
	preloadFieldTypes?: (types: Array<string>) => Promise<void>,
};

/**
 * A write over a field the server took over after the opening, kept until the server answers for it, and
 * the watch over the wrapper of the field that hears the answer.
 */
type LateWrite = {
	fieldName: string,
	value: string | string[],
	observer: MutationObserver,
};

/**
 * A render of the framework branch as the slice keeps it: the map the forms read, the manager whose
 * life belongs to the slice, and the nodes of the fields that went to the server - the only fields
 * the finish event of the framework is about, and the only ones still wearing the legacy hint button.
 */
type FrameworkRender = {
	manager: Object,
	controls: Object,
	backendNodes: Array<HTMLElement>,
	pendingNodes: Array<HTMLElement>,
	nodesByFieldId: { [fieldId: string]: HTMLElement },
	writeFieldValue: (fieldName: string, value: string | string[]) => boolean,
	readFieldValue: (fieldName: string) => mixed,
	canWriteFieldValue: (fieldName: string) => boolean,
	lateWrites: Map<HTMLElement, LateWrite>,
	renderContext: AfterFormRenderContext,
	deactivateContext: () => void,
};

/**
 * What an activity renderer gets as the third argument of `afterFormRender()` on the framework branch:
 * the write of a value and the replacement of a property of a field, both by the name of the field.
 * The context outlives nothing: after `release` of the render it answers `false` to both operations and
 * touches no manager, and `isActive()` tells the renderer to stop. `false` from an active context means
 * the field is not kept by the framework (a field drawn by the server, an unknown name) - such a field
 * is written by the renderer through the DOM, as it always was.
 */
export type AfterFormRenderContext = {
	isFieldsFramework: true,
	isActive: () => boolean,
	writeFieldValue: (fieldName: string, value: string | string[]) => boolean,
	applyFieldProperty: (fieldName: string, patch: Object) => boolean,
};

type WithinResult = {
	settled: boolean,
	value?: mixed,
};

type FinishSubscription = {
	whenEventDone: Promise<void>,
	unsubscribe: () => void,
};

type FormControls = {
	instance: ?Object,
	controls: Object,
};

type PreparedField = {
	property: Object,
	value: mixed,
	fieldName: ?string,
	controlId: ?string,
};

type PrepareOptions = {
	shouldSeedDefaults?: () => boolean,
};

type RenderParams = {
	documentType: Array<string>,
	fields: Array<PreparedField>,
	/**
	 * What the value constructor over a field of this form offers, handed down by the form itself.
	 * The collection of sources belongs to the layer of the forms, and this module is below it, so the
	 * ready provider comes in as a parameter instead of being reached up for. A form that names none
	 * gets no insertion at all.
	 */
	sourcesProvider?: () => mixed,
	/**
	 * What the `...` button of a field of this form opens - the old value selector, built by the layer
	 * of the forms over the context of its node. Comes in ready, and for the same reason the sources
	 * do; a form that names none leaves that button of the framework without a handler, which is the
	 * field a form had before this point of insertion existed.
	 */
	selectionProvider?: ?Object,
	skipHiddenControls?: boolean,
	isRenderCancelled: () => boolean,
	/**
	 * The form gave the render up: the wait for the loads ends at once and nothing is drawn, the way a
	 * cancelled render ends. Past the opening the form releases the render instead.
	 */
	signal?: ?AbortSignal,
	resolveRendererType: () => ?string,
	renderCustomControl?: ?(field: PreparedField, customRenderers: Object) => ?HTMLElement,
	onRendererCreated?: ?(instance: Object) => void,
	guardForeignEvent?: boolean,
	awaitRendererControls?: boolean,
	awaitNextTick?: ?() => Promise<void>,
	onRenderFinished: () => void | Promise<void>,
	/** The fields of one wave of the framework drawn after the opening - the wrappers of the map. */
	onFieldsDrawn?: ?(nodes: Array<HTMLElement>) => void,
	/**
	 * No field of the form waits for its type any more: right after `onRenderFinished` where nothing
	 * waits or the renderer of the activity has no `afterFormRender`, after the last wave otherwise.
	 */
	onFieldsReady?: ?() => void | Promise<void>,
	resolveOnRelease?: boolean,
};

type RenderHandle = {
	controls: ?Object,
	whenFinished: Promise<void>,
	release: () => void,
	/**
	 * Writes a value into a field of the framework through the field itself, so the control on screen,
	 * the mode of the field and its widget settle together. `null` on the legacy branch and on a
	 * cancelled render - a caller holding one writes into the DOM as it always has.
	 */
	writeFieldValue: ?(fieldName: string, value: string | string[]) => boolean,
	readFieldValue?: ?(fieldName: string) => mixed,
	canWriteFieldValue?: ?(fieldName: string) => boolean,
	/**
	 * The context handed to `afterFormRender()` of an activity renderer. `null` on the legacy branch and
	 * on a cancelled render; inactive after `release`.
	 */
	renderContext: ?AfterFormRenderContext,
	/** Settles after `onFieldsReady`, on `release` and at once for a cancelled render. */
	whenFieldsReady: Promise<void>,
};

const cancelledRender = (): RenderHandle => ({
	controls: null,
	whenFinished: Promise.resolve(),
	release: noop,
	writeFieldValue: null,
	renderContext: null,
	whenFieldsReady: Promise.resolve(),
});

/**
 * The outcome of a load, or `settled: false` once `ms` have passed or the signal was aborted - whichever
 * comes first, with the own timer taken off in every case. The load itself is neither cancelled nor
 * marked as refused: whoever asks for it later gets it, and a rejection before the time is passed on.
 */
function awaitWithin(promise: Promise<mixed>, ms: number, signal: ?AbortSignal): Promise<WithinResult>
{
	return new Promise((resolve, reject) => {
		if (signal?.aborted)
		{
			resolve({ settled: false });

			return;
		}

		let timer = null;
		let onAbort = noop;
		const finish = (settle: Function, result: mixed) => {
			clearTimeout(timer);
			Event.unbind(signal, 'abort', onAbort);
			settle(result);
		};
		onAbort = () => finish(resolve, { settled: false });

		timer = setTimeout(() => finish(resolve, { settled: false }), ms);
		Event.bind(signal, 'abort', onAbort);
		promise
			.then((value) => finish(resolve, { settled: true, value }))
			.catch((error) => finish(reject, error))
		;
	});
}

/**
 * Whether the framework hands the fields still waiting for their types to the server on request
 * (`FieldManager.renderPendingOnServer()`, module `bizproc`). A framework that cannot leaves them waiting
 * until their types come, so neither the load of those types nor the renderer over them is timed.
 */
const canHandPendingToServer = (framework: ?FieldsFramework): boolean => {
	return Type.isFunction(framework?.FieldManager?.prototype?.renderPendingOnServer);
};

const isPending = (node: HTMLElement): boolean => {
	return Dom.hasClass(node, LAZY_PLACEHOLDER_CLASS) && node.hasAttribute('aria-busy');
};

const isHandedToServer = (node: HTMLElement): boolean => {
	return (
		Dom.hasClass(node, BACKEND_PLACEHOLDER_CLASS)
		|| Boolean(node.querySelector(`.${BACKEND_PLACEHOLDER_CLASS}`))
	);
};

const isValueEmpty = (value: mixed): boolean => {
	return (
		value === undefined
		|| value === null
		|| value === ''
		|| (Type.isArray(value) && value.length === 0)
	);
};

/**
 * Whether the engine has drawn everything it was handed. The way to tell the own finish event from
 * the event of a foreign sender when the engine does not name the finished collection in it: an
 * activity renderer the panel itself creates calls the same collection.
 */
function isCollectionRendered(rendered: Object): boolean
{
	return Object.values(rendered).every(
		(node: HTMLElement) => node.childElementCount > 0 || node.textContent !== ENGINE_PLACEHOLDER_TEXT,
	);
}

/**
 * Field descriptions of the server turned into the set a form works on: an empty value of a new form
 * is seeded from `property.Default`, and `fieldName`/`controlId` are set to `property.FieldName`
 * literally.
 *
 * The prepared set stays the property of the form: it walks it while building the rows, collects the
 * field map for `afterFormRender()` out of it and keeps its own derived state on it.
 */
export function prepareSettingsControls(
	rawControls: Array<Object>,
	options: PrepareOptions = {},
): Array<PreparedField>
{
	// Read once for the whole set, before the walk.
	const shouldSeedDefaults = Type.isFunction(options.shouldSeedDefaults)
		? options.shouldSeedDefaults()
		: false
	;

	return (rawControls ?? [])
		.map((control: Object) => {
			const property = control.property || {};
			let value = control.value;

			if (shouldSeedDefaults && property.Default !== undefined && isValueEmpty(value))
			{
				value = property.Default;
			}

			return {
				...control,
				value,
				fieldName: property.FieldName || null,
				controlId: property.FieldName || null,
			};
		})
	;
}

/**
 * The one adaptation of a field description the framework branch makes, and it is made on a copy: the
 * original belongs to the diagram store, and `edit-base-settings` reads `Description` out of it for a
 * line of its own.
 */
function withDescriptionAsPlaceholder(property: Object): Object
{
	if (Type.isStringFilled(property.Placeholder) || !Type.isStringFilled(property.Description))
	{
		return property;
	}

	return { ...property, Placeholder: property.Description };
}

/**
 * The framework branch of the handover. Its map answers in the shape the engine answers in: the walk
 * over the fields below reads it by `controlId` and stays blind to which branch drew a field. The
 * manager and the nodes that went to the server travel beside the map - see `FrameworkRender`.
 */
function renderCollectionWithFramework(
	framework: FieldsFramework,
	selectionProvider: ?Object,
	builderProvider: ?Object,
	documentType: Array<string>,
	fields: Array<PreparedField>,
): FrameworkRender
{
	// A field still waiting for its type carries its value in hidden inputs: the forms read their fields
	// out of the DOM, the field included.
	const options: Object = {
		documentType,
		renderMode: framework.RenderMode.NewDesigner,
		showLabels: false,
		pendingValueInputs: true,
	};
	// One option per point of insertion, each named only when there is an adapter to name: `null`
	// turns its point off, and an absent one leaves the framework its own choice - which is what a
	// form without a provider gets. The `...` button opens the old value selector, the `sigma` one
	// the value constructor, and a field the server drew is decorated by the constructor.
	if (selectionProvider)
	{
		options.selectionProvider = selectionProvider;
	}

	if (builderProvider)
	{
		options.builderProvider = builderProvider;
	}

	const manager = new framework.FieldManager(options);

	const handed = fields.map((field: PreparedField) => ({
		property: withDescriptionAsPlaceholder(field.property),
		fieldName: field.fieldName,
		value: field.value,
	}));
	const rendered = manager.renderCollection(handed);

	// Paired by input order: an entry of the manager carries an id of its own making, and
	// `renderCollection()` answers one entry per item in the order it was handed them.
	const controls = {};
	const fieldIds = {};
	const nodesByFieldId = {};
	// The property each field of the framework currently stands on: a patch of the renderer goes over it,
	// and the next patch goes over the result of the previous one.
	const properties = {};
	rendered.forEach((entry: Object, index: number) => {
		controls[fields[index].controlId] = entry.node;
		nodesByFieldId[entry.fieldId] = entry.node;
		// A field that went to the server keeps no instance in the framework to write into, and its
		// markup is the legacy control: such a field is left out of the ids, so a write over it falls
		// back to the DOM instead of being reported as done and lost.
		if (!Dom.hasClass(entry.node, BACKEND_PLACEHOLDER_CLASS))
		{
			fieldIds[fields[index].fieldName] = entry.fieldId;
			properties[fields[index].fieldName] = handed[index].property;
		}
	});

	// Read right here, before the first asynchronous fill: a placeholder is still the very node the
	// manager handed back, and nothing has been replaced yet.
	const backendNodes = rendered
		.map((entry: Object) => entry.node)
		.filter((node: HTMLElement) => Dom.hasClass(node, BACKEND_PLACEHOLDER_CLASS))
	;
	const pendingNodes = rendered.map((entry: Object) => entry.node).filter((node: HTMLElement) => isPending(node));

	// The id the manager issued is the only address a field of the framework answers to, and it lives
	// as long as this render does - so what leaves the slice is the write itself and not the manager.
	// Answers whether the framework took the write: a field it does not keep is written by the caller
	// the way it always has been.
	// A waiting field the server took over after the opening is the legacy control by now, just as a
	// field of the server at the opening is.
	const lateWrites: Map<HTMLElement, LateWrite> = new Map();
	const writeFieldValue = (fieldName: string, value: string | string[]): boolean => {
		const fieldId = fieldIds[fieldName];
		if (Type.isUndefined(fieldId) || isHandedToServer(nodesByFieldId[fieldId]))
		{
			keepLateWrite(lateWrites, nodesByFieldId[fieldId], fieldName, value);

			return false;
		}

		manager.setFieldValue(fieldId, value);

		return true;
	};

	// A field the server took over after the opening is read as it is written: by the caller, off the DOM.
	const canWriteFieldValue = (fieldName: string): boolean => {
		const fieldId = fieldIds[fieldName];

		return !Type.isUndefined(fieldId) && !isHandedToServer(nodesByFieldId[fieldId])
			&& Type.isFunction(manager.getFieldValue);
	};

	const readFieldValue = (fieldName: string): mixed => {
		return canWriteFieldValue(fieldName) ? manager.getFieldValue(fieldIds[fieldName]) : null;
	};

	// The value is carried over as it is: picking it for new options is the business of the renderer.
	// A field the server took over after the opening has no instance to take a property, as with a write.
	const applyFieldProperty = (fieldName: string, patch: Object): boolean => {
		const fieldId = fieldIds[fieldName];
		if (Type.isUndefined(fieldId) || isHandedToServer(nodesByFieldId[fieldId]))
		{
			return false;
		}

		const property = { ...properties[fieldName], ...patch };
		if (Type.isNull(manager.applyProperty(fieldId, property)))
		{
			return false;
		}

		properties[fieldName] = property;

		return true;
	};

	let isContextActive = true;
	const renderContext: AfterFormRenderContext = {
		isFieldsFramework: true,
		isActive: (): boolean => isContextActive,
		writeFieldValue: (fieldName: string, value: string | string[]): boolean => {
			return isContextActive && writeFieldValue(fieldName, value);
		},
		applyFieldProperty: (fieldName: string, patch: Object): boolean => {
			return isContextActive && applyFieldProperty(fieldName, patch);
		},
	};
	const deactivateContext = () => {
		isContextActive = false;
		lateWrites.forEach((lateWrite: LateWrite) => lateWrite.observer.disconnect());
		lateWrites.clear();
	};

	return {
		manager,
		controls,
		backendNodes,
		pendingNodes,
		nodesByFieldId,
		writeFieldValue,
		readFieldValue,
		canWriteFieldValue,
		lateWrites,
		renderContext,
		deactivateContext,
	};
}

/**
 * Keeps a write over a field the server took over after the opening and has not answered for yet: up to
 * the answer the caller writes into its hidden inputs, which the answer takes off, drawing the field with
 * the value it was handed over with. The last write goes into the answer of this very field
 * (`applyLateWrite`): the framework drops `aria-busy` of the wrapper once the control of the server is in
 * it, while the wave may still wait for other fields. A write after the answer goes straight into the
 * control of the server, so whatever was kept before it is dropped and does not overwrite it.
 */
function keepLateWrite(
	lateWrites: Map<HTMLElement, LateWrite>,
	node: ?HTMLElement,
	fieldName: string,
	value: string | string[],
): void
{
	const kept = lateWrites.get(node);
	if (!node?.hasAttribute('aria-busy'))
	{
		kept?.observer.disconnect();
		lateWrites.delete(node);

		return;
	}

	let observer = kept?.observer;
	if (!observer)
	{
		// The framework only ever takes `aria-busy` off a wrapper, so any change of it is the answer.
		observer = new MutationObserver(() => applyLateWrite(lateWrites, node));
		observer.observe(node, { attributes: true, attributeFilter: ['aria-busy'] });
	}

	lateWrites.set(node, { fieldName, value, observer });
}

/**
 * Writes what was kept for a field the server answered for (see `writeFieldValue` of
 * `renderCollectionWithFramework`) into the control the server drew inside the wrapper, the way a write
 * over a field of the server goes (`setFieldValue` of the autofill helpers), and stops watching the field.
 */
function applyLateWrite(lateWrites: Map<HTMLElement, LateWrite>, node: HTMLElement): void
{
	const lateWrite = lateWrites.get(node);
	if (Type.isUndefined(lateWrite))
	{
		return;
	}

	lateWrite.observer.disconnect();
	lateWrites.delete(node);
	const target = locateValueTarget(node, lateWrite.fieldName);
	if (target)
	{
		target.value = lateWrite.value;
		target.dispatchEvent(new window.Event('change'));
	}
}

/**
 * Hands the fields over to the engine and returns the render in flight.
 *
 * Synchronous by contract: the control map and the subscription on the finish event both exist by
 * the time the call returns, so a form may put the map into its template in the same render pass.
 * The framework is taken as it is found on the page (`getLoadedFieldsFramework()`) and never waited
 * for, so with the feature on the fields go to it only once some asynchronous caller has brought it
 * in, and to the legacy collection until then. The types of the fields are not preloaded here either, so
 * the lazy fields of the framework are not waited for through this entry. No form of the editor enters
 * here today - every one of them can wait for the load and uses the asynchronous entry below.
 *
 * @returns `controls` - the map `controlId -> HTMLElement`, `null` when the render was cancelled and
 *          `{}` when the collection was empty (the two are told apart on purpose: a form standing
 *          behind a guard on the map must not open it for a cancelled render, while an empty
 *          collection is a form with nothing to fill in); `whenFinished` - the attempt is over,
 *          success not guaranteed;
 *          `release` - takes the subscription off, releases the manager of the framework branch and,
 *          with `resolveOnRelease`, settles the promise;
 *          `writeFieldValue` - the write through the field of the framework, `null` where there is no
 *          framework to write through.
 *          `renderContext` - the context for `afterFormRender()` of an activity renderer, `null` where
 *          there is no framework; it goes inactive with `release`.
 */
export function startSettingsControlsRender(params: RenderParams): RenderHandle
{
	return renderSettingsControls(params, getLoadedFieldsFramework(), null);
}

/**
 * The same handover behind the lazy load of the framework. The wait stands before the call of the
 * collection and not between it and the subscription, so the one invariant of the module survives:
 * whichever branch draws the fields, nothing foreign runs before the subscription is in place.
 *
 * The extensions of the types the framework is about to draw are waited for at the same entry, so the
 * framework draws those fields at once rather than through its lazy wrappers. A framework without
 * `preloadFieldTypes` brings its types with itself, and nothing is waited for.
 *
 * With the feature on no load is waited for longer than `PRELOAD_TIMEOUT_MS` (see the races below), and
 * a load that comes late is kept by its loader for the forms that open after this one. The types of a
 * framework that cannot hand its waiting fields to the server are the exception: they are waited for in full.
 */
export async function startSettingsControlsRenderAsync(params: RenderParams): Promise<RenderHandle>
{
	const frameworkLoad = ensureFieldsFramework();
	// With the feature off nothing is loaded and nothing is timed: a form hands its fields over in the
	// same microtask it did before the framework existed, and the forms whose collection turns out empty
	// answer their callers in that same tick.
	if (!useFeature().isFeatureAvailable(FeatureCode.fieldsFramework))
	{
		const framework = await frameworkLoad;
		const typesLoad = preloadFieldTypes(framework, params);
		if (typesLoad)
		{
			await typesLoad;
		}

		return renderSettingsControls(params, framework, null);
	}

	// Each load is raced against a timer of its own, and the one that loses changes nothing but this form:
	// no framework - the legacy collection, no adapter - fields without the value constructor, no types -
	// the lazy wrappers of the framework. The adapter is asked for only by a form that names sources, and
	// the types the moment the framework is here and not behind the adapter: the form waits for the longer
	// of the two rather than for their sum.
	const signal = params.signal;
	const frameworkWait = awaitWithin(frameworkLoad, PRELOAD_TIMEOUT_MS, signal);
	const [frameworkResult, adapterResult] = await Promise.all([
		frameworkWait,
		Type.isFunction(params.sourcesProvider)
			? awaitWithin(ensureBuilderProvider(), PRELOAD_TIMEOUT_MS, signal)
			: { settled: true, value: null },
		frameworkWait.then((result: WithinResult) => {
			const typesLoad = result.settled ? preloadFieldTypes(result.value, params) : null;
			if (!typesLoad || !canHandPendingToServer(result.value))
			{
				return typesLoad;
			}

			return awaitWithin(typesLoad, PRELOAD_TIMEOUT_MS, signal);
		}),
	]);

	if (signal?.aborted)
	{
		return cancelledRender();
	}

	const framework = frameworkResult.settled ? frameworkResult.value : null;
	const BuilderProvider = adapterResult.settled ? adapterResult.value : null;

	// The adapter is built per render and not per page: it answers with the sources around the node of
	// this very form, and one adapter shared between forms would answer for whichever of them built it
	// last. The manager releases it with itself (`FieldManager.destroy()`), so its life is this render.
	// The provider travels through untouched - when it is asked and what it reads is the form's business.
	const builderProvider = framework && BuilderProvider
		? new BuilderProvider({ sourcesProvider: params.sourcesProvider })
		: null
	;

	return renderSettingsControls(params, framework, builderProvider);
}

/**
 * The load of the types the framework is about to draw, or `null` when there is nothing to wait for.
 * `null` rather than a settled promise: a form on the legacy path hands its fields over without
 * yielding control. A render cancelled while the framework was on its way draws nothing, so the types
 * of its fields are not asked for here, and `renderSettingsControls()` hands such a render nothing to
 * load them either.
 */
function preloadFieldTypes(framework: ?FieldsFramework, params: RenderParams): ?Promise<void>
{
	if (!Type.isFunction(framework?.preloadFieldTypes) || params.isRenderCancelled())
	{
		return null;
	}

	return framework.preloadFieldTypes(typesToRender(params));
}

let pendingSelectionLoad = null;

/**
 * The class of the adapter, or `null` when the load broke. Asked for on the way to the framework
 * branch, beside the framework itself, and remembered by the promise: `Runtime.loadExtension` keeps
 * what it has answered for the whole page, so the request goes out once however many forms open.
 *
 * A refusal leaves the fields drawn and insertion off rather than the form under its loader: the
 * button of the value constructor is not what a form of settings exists for.
 */
function ensureBuilderProvider(): Promise<?Function>
{
	pendingSelectionLoad ??= Runtime.loadExtension(SELECTION_EXTENSION)
		.then((exports) => exports.DesignerSelectionProvider)
		.catch((error) => {
			console.error(`fieldsFramework: failed to load the ${SELECTION_EXTENSION} extension`, error);

			return null;
		})
	;

	return pendingSelectionLoad;
}

/**
 * Takes the page back to the state where the adapter has not been asked for yet.
 *
 * The unit set of the editor is one page and one bundle, so a file that renders framework fields hands the
 * remembered adapter class to every file after it. A file that brings the adapter in takes the page back
 * after its cases.
 */
export function resetBuilderProvider()
{
	pendingSelectionLoad = null;
}

/**
 * The subscription on the finish event of the engine that drew the fields, and the wait it opens.
 *
 * Synchronous from the first line to the last: the caller hands the fields over and comes here with
 * nothing in between, which is what keeps the one invariant of the module.
 *
 * Each branch waits for the finish signal of its own engine and never for the other one: the event
 * of the framework does not reach the legacy collection, the event of the engine does not reach the
 * framework, and waiting for one that never comes would hang the form.
 */
function subscribeToRenderFinish(
	params: RenderParams,
	framework: ?FieldsFramework,
	frameworkRender: ?FrameworkRender,
	rendered: Object,
	options: Object = {},
): FinishSubscription
{
	const backendNodes = frameworkRender?.backendNodes ?? [];
	const renderedRef = options.renderedRef ?? { value: rendered };
	const shouldWaitForLegacyRender = options.shouldWaitForLegacyRender === true;

	let unsubscribe = noop;
	let whenEventDone = Promise.resolve();
	if (backendNodes.length > 0)
	{
		whenEventDone = new Promise((resolve) => {
			const eventName = framework.EventName.BackendRenderFinished;
			const handler = () => {
				// The event is global and carries no payload, so a foreign collection fires the same one:
				// the finish is judged by our own nodes. A placeholder holds `aria-busy` until it is
				// filled and drops it on success and on a chunk error alike, so the wait ends in both
				// cases, and a foreign event over nodes still busy leaves the subscription standing.
				if (backendNodes.some((node: HTMLElement) => node.hasAttribute('aria-busy')))
				{
					return;
				}

				unsubscribe();
				resolve();
			};

			unsubscribe = () => Event.EventEmitter.unsubscribe(eventName, handler);
			Event.EventEmitter.subscribe(eventName, handler);
		});
	}
	else if (!frameworkRender && (shouldWaitForLegacyRender || Object.keys(rendered).length > 0))
	{
		whenEventDone = new Promise((resolve) => {
			const handler = (event: BaseEvent) => {
				// An engine that names the collection it finished is taken at its word, a filled one and a
				// failed one alike (the nodes of a failed chunk keep the placeholder). An engine that names
				// none leaves only the guard over the own nodes.
				const finishedControls = event.getData()?.controls;
				const isForeign = Type.isNil(finishedControls)
					? params.guardForeignEvent && !isCollectionRendered(renderedRef.value)
					: finishedControls !== renderedRef.value;
				if (isForeign)
				{
					return;
				}

				unsubscribe();
				resolve();
			};

			unsubscribe = () => Event.EventEmitter.unsubscribe(RENDER_FINISHED_EVENT, handler);
			Event.EventEmitter.subscribe(RENDER_FINISHED_EVENT, handler);
		});
	}
	// An empty collection gets no subscription at all: the engine keeps its whole render behind
	// `isArrayFilled(controlsData)` and emits nothing, so waiting for the event would hang the form
	// forever. A render of the framework that left no field to the server is over the moment it
	// returns, and it emits nothing either (`BackendRenderer.#flush()` returns on an empty queue).
	// The fast path is unconditional and means "do not wait for the event", not "skip the tail".

	return { whenEventDone, unsubscribe };
}

/**
 * The foreign code of the render: the constructor of an activity renderer, its own callbacks and the
 * walk over the fields. It is called below the subscription and never above it, and it is synchronous
 * throughout - the map it answers with goes into the template of a form in the same render pass.
 */
function buildFormControls(params: RenderParams, rendered: Object): FormControls
{
	const rendererType = params.resolveRendererType();
	// The name is asked for only when there is a type to build it from: `${null}Renderer` addresses
	// nothing and reads as if it did.
	const RendererClass = Type.isStringFilled(rendererType) && Type.isFunction(window[`${rendererType}Renderer`])
		? window[`${rendererType}Renderer`]
		: null
	;
	// markRaw over the result of the constructor and not over the class: a renderer may hand back an
	// instance of a foreign class, and a reactive proxy over it breaks the private fields its own
	// methods read.
	const instance = RendererClass ? markRaw(new RendererClass()) : null;
	if (instance)
	{
		params.onRendererCreated?.(instance);
	}

	const customRenderers = Type.isFunction(instance?.getControlRenderers)
		? instance.getControlRenderers()
		: null
	;

	const controls = {};
	params.fields.forEach((field: PreparedField) => {
		let node = rendered[field.controlId];

		if (field.property.Type === CUSTOM_CONTROL_TYPE && instance && customRenderers)
		{
			node = params.renderCustomControl?.(field, customRenderers) ?? node;
		}

		if (node)
		{
			controls[field.controlId] = node;
		}
	});

	return { instance, controls };
}

/**
 * The fields the engine is handed: one filter for the render and for the preload of their types, so the
 * preload asks for exactly the types that are drawn.
 */
function fieldsToRender(params: RenderParams): Array<PreparedField>
{
	// A feature flag on field types belongs here and nowhere else: the forms must not know about it.
	let toRender = params.fields.filter((field: PreparedField) => {
		return field.property.Type !== CUSTOM_CONTROL_TYPE;
	});
	if (params.skipHiddenControls)
	{
		toRender = toRender.filter((field: PreparedField) => !field.property.Hidden);
	}

	return toRender;
}

function typesToRender(params: RenderParams): Array<string>
{
	return [...new Set(fieldsToRender(params).map((field: PreparedField) => field.property.Type))];
}

type FieldsReadiness = {
	whenFieldsReady: Promise<void>,
	open: (instance: ?Object) => ?Promise<void>,
	release: () => void,
};

/**
 * The fields of one render drawn after its opening, and the moment none of them waits any more.
 *
 * The renderer of an activity reads the fields of its form, so `onFieldsReady` - where a form starts it -
 * is not called over fields still waiting for their types. Without such a renderer, or with nothing to
 * wait for, or with a framework that cannot hand its waiting fields to the server, it follows the tail of
 * the opening at once. Otherwise it follows the wave after which nothing waits, and a deadline of
 * `PRELOAD_TIMEOUT_MS` from the opening hands what still waits to the server: the renderer then follows
 * the wave of that answer.
 *
 * The waves of the framework are global and told apart by their manager - every form of the page owns
 * one. The subscription is taken here, synchronously, so the caller keeps it beside its own subscription
 * on the finish of the render, ahead of any foreign code.
 */
function trackFieldsReady(
	params: RenderParams,
	framework: ?FieldsFramework,
	frameworkRender: ?FrameworkRender,
): FieldsReadiness
{
	const pendingNodes = frameworkRender?.pendingNodes ?? [];
	let fieldsReadyResolve = noop;
	const whenFieldsReady = new Promise((resolve) => {
		fieldsReadyResolve = resolve;
	});

	let instance = null;
	let isOpened = false;
	let isReadyCalled = false;
	let isReleased = false;
	let deadlineTimer = null;
	let unsubscribeWaves = noop;
	const hasPendingFields = () => pendingNodes.some((node: HTMLElement) => isPending(node));
	const awaitsFields = () => {
		return canHandPendingToServer(framework) && Type.isFunction(instance?.afterFormRender) && hasPendingFields();
	};

	// Synchronous where the form answers synchronously: the opening of a form that waits for nothing
	// settles in as many microtasks as it would without this step.
	const callFieldsReady = (): ?Promise<void> => {
		isReadyCalled = true;
		clearTimeout(deadlineTimer);
		let result = null;
		try
		{
			result = params.isRenderCancelled() ? null : params.onFieldsReady?.();
		}
		catch (error)
		{
			fieldsReadyResolve();
			throw error;
		}

		if (!Type.isFunction(result?.then))
		{
			fieldsReadyResolve();

			return null;
		}

		return Promise.resolve(result).finally(() => fieldsReadyResolve());
	};

	const onWave = (nodes: Array<HTMLElement>) => {
		// The same hint on `=` the fields of the server get at the opening, and for the same reason; a
		// field settles once, so it is decorated once.
		if (!Type.isNil(BX.Bizproc?.Selector))
		{
			nodes.filter((node: HTMLElement) => isHandedToServer(node)).forEach((node: HTMLElement) => {
				BX.Bizproc.Selector.initSelectors(node);
			});
		}

		if (!hasPendingFields())
		{
			unsubscribeWaves();
		}

		if (params.isRenderCancelled())
		{
			return;
		}

		// The framework announces the wave in the same call that drops `aria-busy` of its last field, ahead of
		// the watch over that field: the write goes in here, so `onFieldsDrawn` reads it.
		nodes.forEach((node: HTMLElement) => applyLateWrite(frameworkRender.lateWrites, node));
		params.onFieldsDrawn?.(nodes);
		if (isOpened && !isReadyCalled && !awaitsFields())
		{
			new Promise((resolve) => {
				resolve(callFieldsReady());
			}).catch((error) => {
				console.error('fieldsFramework: the form failed on its fields being ready', error);
			});
		}
	};

	if (pendingNodes.length > 0)
	{
		const eventName = framework.EventName.DeferredRenderFinished;
		const handler = (event: Event.BaseEvent) => {
			const { manager, fieldIds } = event.getData();
			if (manager === frameworkRender.manager)
			{
				onWave(fieldIds.map((fieldId: string) => frameworkRender.nodesByFieldId[fieldId]).filter(Boolean));
			}
		};

		unsubscribeWaves = () => Event.EventEmitter.unsubscribe(eventName, handler);
		Event.EventEmitter.subscribe(eventName, handler);
	}

	return {
		whenFieldsReady,
		open: (rendererInstance: ?Object) => {
			instance = rendererInstance;
			isOpened = true;
			if (!isReleased && !params.isRenderCancelled() && awaitsFields())
			{
				deadlineTimer = setTimeout(() => frameworkRender.manager.renderPendingOnServer(), PRELOAD_TIMEOUT_MS);

				return null;
			}

			return isReadyCalled || isReleased ? null : callFieldsReady();
		},
		release: () => {
			isReleased = true;
			unsubscribeWaves();
			clearTimeout(deadlineTimer);
			fieldsReadyResolve();
		},
	};
}

function renderLegacyCollection(params: RenderParams, toRender: Array<PreparedField>)
{
	let rendered = {};
	let subscription = null;
	const renderedRef = { value: rendered };
	if (toRender.length > 0)
	{
		subscription = subscribeToRenderFinish(
			params,
			null,
			null,
			rendered,
			{
				shouldWaitForLegacyRender: true,
				renderedRef,
			},
		);
	}

	try
	{
		rendered = BX.Bizproc.FieldType.renderControlCollection(params.documentType, toRender, 'designer');
	}
	catch (error)
	{
		subscription?.unsubscribe();

		throw error;
	}

	renderedRef.value = rendered;

	return { rendered, subscription };
}

function renderSettingsControls(
	params: RenderParams,
	framework: ?FieldsFramework,
	builderProvider: ?Object,
): RenderHandle
{
	const toRender = fieldsToRender(params);

	// On the framework branch the form is asked before the handover as well: a field handed to the
	// framework starts loading the extension of its type at once, and `destroy()` does not take that load
	// back. The legacy collection is asked after the handover only: it is the path without the framework
	// (the feature off, or the framework refused or not here within its time), which this guard leaves
	// untouched, so a cancelled form there still sends its request to the server.
	let frameworkRender = null;
	let rendered = {};
	let earlyLegacySubscription = null;
	if (!framework)
	{
		({ rendered, subscription: earlyLegacySubscription } = renderLegacyCollection(params, toRender));
	}
	else if (!params.isRenderCancelled())
	{
		frameworkRender = renderCollectionWithFramework(
			framework,
			params.selectionProvider ?? null,
			builderProvider,
			params.documentType,
			toRender,
		);
		rendered = frameworkRender.controls;
	}

	// The predicate of the form is the only call allowed between the collection above and the
	// subscription below, and the form is required to keep it synchronous.
	if ((framework && !frameworkRender) || params.isRenderCancelled())
	{
		earlyLegacySubscription?.unsubscribe();

		// A cancelled render hands no `release` to the form, so the manager goes here: its queue of
		// backend fields is flushed on a microtask and would otherwise reach dead nodes.
		frameworkRender?.deactivateContext();
		frameworkRender?.manager.destroy();

		return cancelledRender();
	}

	const backendNodes = frameworkRender?.backendNodes ?? [];
	const hasBackendFields = backendNodes.length > 0;

	let finishedResolve = noop;
	let finishedReject = noop;
	const whenFinished = new Promise((resolve, reject) => {
		finishedResolve = resolve;
		finishedReject = reject;
	});

	const { whenEventDone, unsubscribe } = earlyLegacySubscription
		?? subscribeToRenderFinish(params, framework, frameworkRender, rendered);

	// Beside the subscription above and for the same reason: a wave of the framework may follow the
	// handover in a microtask.
	const fieldsReady = trackFieldsReady(params, framework, frameworkRender);

	// From here on nothing can lose the event, so the foreign code goes below the subscription: the
	// constructor of the renderer, its own callbacks and the walk over the fields.
	let instance = null;
	let controls = {};
	try
	{
		({ instance, controls } = buildFormControls(params, rendered));
	}
	catch (error)
	{
		// A call that throws hands no `release` to the form, so the subscription and the manager are
		// both given up here.
		unsubscribe();
		fieldsReady.release();
		frameworkRender?.deactivateContext();
		frameworkRender?.manager.destroy();
		throw error;
	}

	void (async () => {
		try
		{
			await whenEventDone;
			// The hint on `=` over the fields that came back from the server: the framework knows
			// nothing of the legacy hinter (`BackendRenderer.#initSelectors()` decorates by `data-role`
			// and never mentions it), and those fields still wear its button. Once per render and only
			// over those nodes - the initializer binds `keydown` anew on every call.
			if (hasBackendFields && !Type.isNil(BX.Bizproc?.Selector))
			{
				backendNodes.forEach((node: HTMLElement) => BX.Bizproc.Selector.initSelectors(node));
			}

			if (params.awaitRendererControls)
			{
				// A custom renderer may hand its own fields to the engine, which fills them asynchronously.
				await instance?.whenControlsRendered?.();
			}

			if (params.awaitNextTick)
			{
				await params.awaitNextTick();
			}

			if (!params.isRenderCancelled())
			{
				await params.onRenderFinished();
			}

			const fieldsReadyCall = fieldsReady.open(instance);
			if (fieldsReadyCall)
			{
				await fieldsReadyCall;
			}

			finishedResolve();
		}
		catch (error)
		{
			// Every link of the wait after the subscription is covered, not the tail alone: the form
			// gets a rejection instead of staying under the loading indicator forever.
			fieldsReady.release();
			finishedReject(error);
		}
	})();

	const release = () => {
		unsubscribe();
		fieldsReady.release();
		// Before the manager goes: a renderer still awaiting something must find the context dead.
		frameworkRender?.deactivateContext();
		frameworkRender?.manager.destroy();
		// A point that asked for `resolveOnRelease` awaits the render, and the release of a displaced
		// render is what settles its promise - without this the awaiting form waits forever.
		if (params.resolveOnRelease)
		{
			finishedResolve();
		}
	};

	const {
		writeFieldValue = null,
		readFieldValue = null,
		canWriteFieldValue = null,
		renderContext = null,
	} = frameworkRender ?? {};

	return {
		controls,
		whenFinished,
		release,
		writeFieldValue,
		readFieldValue,
		canWriteFieldValue,
		renderContext,
		whenFieldsReady: fieldsReady.whenFieldsReady,
	};
}
