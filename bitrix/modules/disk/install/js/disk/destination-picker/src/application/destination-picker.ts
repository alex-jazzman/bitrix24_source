import { Loc, Runtime, Tag, Type } from 'main.core';
import { Popup } from 'main.popup';

import {
	type DestinationOperation,
	type DestinationPickerError,
	type DestinationPickerErrorCode,
	type DestinationPickerFolderCreated,
	type DestinationPickerGroupResult,
	type DestinationPickerParams,
	type DestinationPickerResult,
	type DestinationPickerTargetGone,
} from '../types';

type PickerState = 'idle' | 'bootstrapping' | 'open' | 'closing';
type Outcome = 'apply' | 'cancel';

type Callbacks = {
	onOpen: Function | null,
	onApply: Function | null,
	onCancel: Function | null,
	onTargetGone: Function | null,
	onFolderCreated: Function | null,
	onClose: Function | null,
	onError: Function | null,
};

// The contract the internal bundle must satisfy. Declared here instead of imported
// from `disk.destination-picker.internal` so the public entry never references the
// internal module graph, not even for types.
type SessionStartOptions = {
	objectIds: number[],
	operation: DestinationOperation,
	objectName: string,
	callbacks: {
		emitApply: (result: DestinationPickerResult | DestinationPickerGroupResult) => void,
		emitTargetGone: (payload: DestinationPickerTargetGone) => void,
		emitFolderCreated: (payload: DestinationPickerFolderCreated) => void,
		requestCancel: () => void,
	},
};

type AppHandle = {
	start: (options: SessionStartOptions) => void,
	notifyClosing: () => void,
	unmount: () => void,
};

type InternalApi = {
	mountDestinationPickerApp: (container: HTMLElement, props?: { [key: string]: any }) => AppHandle,
};

// The largest selection one popup takes. The server refuses a longer one as well, so
// the host checks it before opening and tells the person instead of opening a refusal.
export const DESTINATION_PICKER_MAX_SELECTION = 100;

const INTERNAL_EXTENSION = 'disk.destination-picker.internal';
const OPERATIONS: readonly string[] = Object.freeze(['move', 'copy']);

// A load that neither resolves nor rejects would leave the page-level machine in
// `bootstrapping` for good: every later open() would answer already_open, and nothing
// outside could take the session back, because the host builds a new facade per call.
// Long enough that a slow but honest start is not cut short.
const BOOTSTRAP_TIMEOUT = 30000;

// The accessible name of the modal: it has to sit on the popup container, which
// belongs to the facade, and it tells the two operations apart.
const DIALOG_LABELS: { [key: string]: string } = Object.freeze({
	move: 'DISK_DESTINATION_PICKER_DIALOG_MOVE',
	copy: 'DISK_DESTINATION_PICKER_DIALOG_COPY',
});

const ERROR_MESSAGES: { [key: string]: string } = Object.freeze({
	invalid_params: 'DestinationPicker: open() needs either a positive objectId or 2 to 100 unique positive objectIds,'
		+ ' and an operation of "move" or "copy"',
	already_open: 'DestinationPicker: a destination picker session is already open on this page',
	bootstrap_failed: 'DestinationPicker: the internal destination picker bundle failed to load',
});

// The state machine is shared across every DestinationPicker instance on the page:
// only one session may exist at a time.
let sharedState: PickerState = 'idle';
let activeInstance: DestinationPicker | null = null;

// The internal application is loaded once per page and reused; a failed load is not
// cached, so the next open() retries and reports bootstrap_failed cleanly.
let internalPromise: Promise<InternalApi> | null = null;
let internalApi: InternalApi | null = null;

let bootstrapTimeout: number = BOOTSTRAP_TIMEOUT;

// Test-only: drops the page-level singletons so each unit test starts from a clean
// machine. Not re-exported from the package entry, so it stays off the public
// surface. Never call it from production code.
export function resetDestinationPickerStateForTests(): void
{
	sharedState = 'idle';
	activeInstance = null;
	internalPromise = null;
	internalApi = null;
	bootstrapTimeout = BOOTSTRAP_TIMEOUT;
}

// Test-only as well: a test cannot wait out the production timeout. Reset by
// resetDestinationPickerStateForTests().
export function setDestinationPickerBootstrapTimeoutForTests(milliseconds: number): void
{
	bootstrapTimeout = milliseconds;
}

function ensureInternal(): Promise<InternalApi>
{
	if (internalApi)
	{
		return Promise.resolve(internalApi);
	}

	if (!internalPromise)
	{
		internalPromise = Runtime.loadExtension(INTERNAL_EXTENSION)
			.then((exports: any) => {
				if (!exports || !Type.isFunction(exports.mountDestinationPickerApp))
				{
					throw new Error('DestinationPicker: internal extension is missing its API');
				}

				internalApi = exports as InternalApi;

				return internalApi;
			})
			.catch((error) => {
				internalPromise = null;

				throw error;
			});
	}

	return internalPromise;
}

function guard(name: string, callback: Function | null, argument?: any): void
{
	if (!Type.isFunction(callback))
	{
		return;
	}

	try
	{
		callback(argument);
	}
	catch (error)
	{
		// Never serialize the container or the operation outcome into the log.
		console.error(`DestinationPicker: "${name}" callback threw`, error);
	}
}

function callbackFrom(value: any): Function | null
{
	return Type.isFunction(value) ? value : null;
}

function toError(code: DestinationPickerErrorCode): DestinationPickerError
{
	return { code, message: ERROR_MESSAGES[code] };
}

function isPositiveInteger(value: any): boolean
{
	return Type.isNumber(value) && Number.isInteger(value) && value > 0;
}

function isValidSelection(objectIds: any): boolean
{
	return Type.isArray(objectIds)
		&& objectIds.length >= 2
		&& objectIds.length <= DESTINATION_PICKER_MAX_SELECTION
		&& objectIds.every((id: any) => isPositiveInteger(id))
		&& new Set(objectIds).size === objectIds.length;
}

// Exactly one form: a single object or a selection, never both and never neither.
function isValidParams(params: { [key: string]: any }): boolean
{
	const hasSingle = params.objectId !== undefined;
	const hasGroup = params.objectIds !== undefined;
	if (hasSingle === hasGroup)
	{
		return false;
	}

	return (hasSingle ? isPositiveInteger(params.objectId) : isValidSelection(params.objectIds))
		&& Type.isStringFilled(params.operation)
		&& OPERATIONS.includes(params.operation);
}

// The ids the session is started with: the single form is a selection of one.
function selectionOf(params: { [key: string]: any }): number[]
{
	return params.objectIds === undefined ? [params.objectId] : [...params.objectIds];
}

function copyApplied(result: any): DestinationPickerResult | DestinationPickerGroupResult
{
	const destination = { id: result.destination.id, name: result.destination.name };
	if (Type.isArray(result.objects))
	{
		return {
			objects: result.objects.map((object: any) => ({
				id: object.id,
				name: object.name,
				isFolder: object.isFolder,
			})),
			destination,
			total: result.total,
			failures: result.failures.map((failure: any) => ({
				objectId: failure.objectId,
				name: failure.name,
				code: failure.code,
				message: failure.message,
			})),
		};
	}

	return {
		object: {
			id: result.object.id,
			name: result.object.name,
			isFolder: result.object.isFolder,
		},
		destination,
	};
}

function captureCallbacks(params: DestinationPickerParams): Callbacks
{
	return {
		onOpen: callbackFrom(params.onOpen),
		onApply: callbackFrom(params.onApply),
		onCancel: callbackFrom(params.onCancel),
		onTargetGone: callbackFrom(params.onTargetGone),
		onFolderCreated: callbackFrom(params.onFolderCreated),
		onClose: callbackFrom(params.onClose),
		onError: callbackFrom(params.onError),
	};
}

// The control the focus goes back to. The host names it, because a popup opened from
// a menu has no usable one of its own: the item is not focused by the click and the
// menu is destroyed before the popup is shown. document.activeElement is the fallback
// for a host that names nothing.
function getFocusableInitiator(provided: any): HTMLElement | null
{
	if (Type.isDomNode(provided))
	{
		return provided as HTMLElement;
	}

	const active = document.activeElement;
	if (Type.isDomNode(active) && active !== document.body)
	{
		return active as HTMLElement;
	}

	return null;
}

export class DestinationPicker
{
	#objectIds: number[] = [];
	#objectName: string = '';
	#operation: DestinationOperation = 'move';
	#callbacks: Callbacks | null = null;
	#bootstrapTimer: number | null = null;
	#popup: Popup | null = null;
	#appHandle: AppHandle | null = null;
	#initiator: HTMLElement | null = null;
	#pendingResult: DestinationPickerResult | DestinationPickerGroupResult | null = null;
	#tearingDown: boolean = false;
	#sessionId: number = 0;

	open(params: DestinationPickerParams): void
	{
		const options = (Type.isPlainObject(params) ? params : {}) as DestinationPickerParams;

		if (sharedState !== 'idle')
		{
			guard('onError', callbackFrom(options.onError), toError('already_open'));

			return;
		}

		if (!isValidParams(options))
		{
			guard('onError', callbackFrom(options.onError), toError('invalid_params'));

			return;
		}

		this.#objectIds = selectionOf(options);
		// Optional by contract: a host that names nothing leaves the popup nameless
		// instead of being refused. A selection is named by the server.
		const objectName = (options as { objectName?: unknown }).objectName;
		this.#objectName = this.#objectIds.length === 1 && Type.isStringFilled(objectName) ? objectName as string : '';
		this.#operation = options.operation;
		this.#callbacks = captureCallbacks(options);
		this.#initiator = getFocusableInitiator(options.initiator);
		this.#pendingResult = null;
		this.#tearingDown = false;

		sharedState = 'bootstrapping';
		// eslint-disable-next-line unicorn/no-this-assignment -- the shared state machine tracks the active session
		activeInstance = this;
		const sessionId = ++this.#sessionId;

		this.#startBootstrapTimer(sessionId);
		ensureInternal()
			.then((internal) => this.#handleInternalReady(sessionId, internal))
			.catch(() => this.#handleBootstrapFailed(sessionId));
	}

	close(): void
	{
		if (activeInstance !== this || !['bootstrapping', 'open'].includes(sharedState))
		{
			return;
		}

		this.#runClose('cancel');
	}

	#startBootstrapTimer(sessionId: number): void
	{
		this.#bootstrapTimer = setTimeout(() => {
			this.#bootstrapTimer = null;
			// A load that never settled must not be handed to the next open() either.
			internalPromise = null;
			this.#handleBootstrapFailed(sessionId);
		}, bootstrapTimeout);
	}

	#clearBootstrapTimer(): void
	{
		if (this.#bootstrapTimer !== null)
		{
			clearTimeout(this.#bootstrapTimer);
			this.#bootstrapTimer = null;
		}
	}

	#handleInternalReady(sessionId: number, internal: InternalApi): void
	{
		if (!this.#isCurrentSession(sessionId, 'bootstrapping'))
		{
			return;
		}

		this.#clearBootstrapTimer();

		const container = Tag.render`<div class="disk-destination-picker" tabindex="-1" data-testid="disk-move-copy-root"></div>`;
		this.#popup = this.#createPopup(container);
		this.#appHandle = internal.mountDestinationPickerApp(container, {});

		this.#popup.show();
		this.#focusContainer(container);
		this.#startSession(sessionId);

		sharedState = 'open';
		guard('onOpen', this.#callbacks?.onOpen ?? null, { container });
	}

	#startSession(sessionId: number): void
	{
		this.#appHandle?.start({
			objectIds: [...this.#objectIds],
			operation: this.#operation,
			objectName: this.#objectName,
			callbacks: {
				emitApply: (result: DestinationPickerResult | DestinationPickerGroupResult) => {
					this.#handleApply(sessionId, result);
				},
				emitTargetGone: (payload: DestinationPickerTargetGone) => this.#handleTargetGone(sessionId, payload),
				emitFolderCreated: (payload: DestinationPickerFolderCreated) => {
					this.#handleFolderCreated(sessionId, payload);
				},
				requestCancel: () => this.#runClose('cancel'),
			},
		});
	}

	#handleApply(sessionId: number, result: DestinationPickerResult | DestinationPickerGroupResult): void
	{
		if (!this.#isCurrentSession(sessionId, 'open'))
		{
			return;
		}

		// Copy the outcome into a fresh public result rather than handing the host a
		// reference the internal application still owns.
		this.#pendingResult = copyApplied(result);
		this.#runClose('apply');
	}

	// Not an outcome of the session: the popup stays open with the refusal it already
	// shows, and the host is only told that its own view is out of date.
	#handleTargetGone(sessionId: number, payload: DestinationPickerTargetGone): void
	{
		if (!this.#isCurrentSession(sessionId, 'open'))
		{
			return;
		}

		guard('onTargetGone', this.#callbacks?.onTargetGone ?? null, {
			objectId: payload.objectId,
			folderId: payload.folderId,
		});
	}

	// Not an outcome either: the popup stays open on the new folder, and the host only
	// learns that a level it may show has one folder more.
	#handleFolderCreated(sessionId: number, payload: DestinationPickerFolderCreated): void
	{
		if (!this.#isCurrentSession(sessionId, 'open'))
		{
			return;
		}

		guard('onFolderCreated', this.#callbacks?.onFolderCreated ?? null, {
			folderId: payload.folderId,
			parentFolderId: payload.parentFolderId,
		});
	}

	// Reached by a load that failed and by one that took too long. The state is part of
	// the guard: a session already on screen keeps the popup it was given.
	#handleBootstrapFailed(sessionId: number): void
	{
		if (!this.#isCurrentSession(sessionId, 'bootstrapping'))
		{
			return;
		}

		const onError = this.#callbacks?.onError ?? null;

		this.#tearingDown = true;
		sharedState = 'closing';
		// A load left hanging may still resolve: this retires the session it belonged to.
		this.#sessionId++;
		try
		{
			this.#teardownResources();
			this.#restoreFocus();
		}
		finally
		{
			this.#resetSession();
			activeInstance = null;
			sharedState = 'idle';
		}

		guard('onError', onError, toError('bootstrap_failed'));
	}

	#isCurrentSession(sessionId: number, expectedState?: PickerState): boolean
	{
		return activeInstance === this
			&& sessionId === this.#sessionId
			&& (expectedState === undefined || sharedState === expectedState);
	}

	#createPopup(container: HTMLElement): Popup
	{
		// No width or height here: the popup is sized by the internal application's
		// stylesheet so it shrinks with the viewport instead of leaving it.
		return new Popup({
			// The dialog is glass over the portal wallpaper, so it lives in the edge token
			// context: inside it every base colour and surface flips to its light-on-dark
			// value, the same way the file picker is coloured.
			className: 'disk-destination-picker-popup --ui-context-edge-dark',
			ariaLabel: Loc.getMessage(DIALOG_LABELS[this.#operation]) ?? '',
			content: container,
			padding: 0,
			contentPadding: 0,
			closeIcon: false,
			closeByEsc: true,
			autoHide: false,
			overlay: {
				// No token carries this dim yet, so the value comes from the layout as is.
				// The layer stays a flat tint: a live backdrop filter over the viewport drops
				// the whole nested popup stack for a compositor frame on fast scroll.
				backgroundColor: 'rgba(0, 32, 78, 0.46)',
				// The stylesheet keeps the overlay at opacity .5, which would halve the alpha
				// above; a full opacity hands the fill its own alpha unchanged.
				opacity: 100,
			},
			cacheable: false,
			angle: false,
			// Explicit, so the focus stays in the dialog whatever the portal setting is.
			// The return to the initiator is the facade's own: the trap would move the
			// focus to whatever held it at show first.
			focusTrap: {
				initialFocus: ['[data-autofocus]', 'container'],
				restoreFocus: false,
			},
			events: {
				onPopupClose: () => this.#handlePopupClose(),
			},
		});
	}

	#focusContainer(container: HTMLElement): void
	{
		try
		{
			container.focus();
		}
		catch
		{
			// A non-focusable container is not fatal.
		}
	}

	#handlePopupClose(): void
	{
		if (this.#tearingDown)
		{
			return;
		}

		this.#runClose('cancel');
	}

	#runClose(outcome: Outcome): void
	{
		if (this.#tearingDown || sharedState === 'closing' || sharedState === 'idle')
		{
			return;
		}

		this.#tearingDown = true;
		sharedState = 'closing';
		this.#sessionId++;

		this.#fireOutcome(outcome);

		const onClose = this.#callbacks?.onClose ?? null;
		try
		{
			this.#teardownResources();
			this.#restoreFocus();
		}
		finally
		{
			this.#resetSession();
			activeInstance = null;
			sharedState = 'idle';
		}

		guard('onClose', onClose);
	}

	#fireOutcome(outcome: Outcome): void
	{
		if (outcome === 'apply')
		{
			guard('onApply', this.#callbacks?.onApply ?? null, this.#pendingResult);

			return;
		}

		guard('onCancel', this.#callbacks?.onCancel ?? null);
	}

	#teardownResources(): void
	{
		const steps = [
			() => this.#appHandle?.notifyClosing(),
			() => this.#appHandle?.unmount(),
			() => this.#popup?.destroy(),
		];

		steps.forEach((step) => {
			try
			{
				step();
			}
			catch (error)
			{
				console.error('DestinationPicker: teardown step failed', error);
			}
		});
	}

	#restoreFocus(): void
	{
		const initiator = this.#initiator;
		if (
			Type.isDomNode(initiator)
			&& document.body.contains(initiator)
			&& Type.isFunction(initiator.focus)
		)
		{
			try
			{
				initiator.focus();
			}
			catch
			{
				// A disconnected or non-focusable initiator is ignored without fallback.
			}
		}
	}

	#resetSession(): void
	{
		this.#clearBootstrapTimer();
		this.#objectIds = [];
		this.#objectName = '';
		this.#operation = 'move';
		this.#callbacks = null;
		this.#popup = null;
		this.#appHandle = null;
		this.#initiator = null;
		this.#pendingResult = null;
		this.#tearingDown = false;
	}
}
