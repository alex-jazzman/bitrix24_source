import { Event, Extension, Loc, Reflection, Runtime, Type } from 'main.core';
import { captureDrop, captureFileList, type DropCapture } from 'disk.docked-uploader.internal.lib.directory-walk';
// Type-only: the internal graph (Vue, Pinia, the widget, the transport) is loaded lazily
// on the first gesture, so the public entry must carry no build edge to it. An import of
// types alone is erased at build time; see #load below.
import {
	type DockedUploaderContext as InternalContext,
	type DockedUploaderSurface as InternalSurface,
} from 'disk.docked-uploader.internal.application.docked-uploader';

import { type DockedUploaderContext, type DockedUploaderSurface } from '../types';
import { QueueWakeHandler } from './queue-wake-handler';

const INTERNAL_EXTENSION = 'disk.docked-uploader.internal.application.docked-uploader';

// Deliberately none of the domain codes the queue chain returns: a bundle that never
// arrived is not a refused upload but a widget that is gone for the rest of the visit -
// main.core keeps the rejected promise of the extension and answers every later gesture
// from it. The caller tells the two apart and asks for a page reload for this one
// (folder.list script.js, notifyDockedUploaderError).
const LOAD_FAILED_CODE = 'DISK_DOCKED_BUNDLE_UNAVAILABLE';

// A load that answers nothing at all is a state of main.core, not a hypothesis: when the
// request for the asset LIST of an extension fails, its rejection is awaited inside a promise
// nobody holds, so it is dropped and the promise of the extension stays pending for the rest
// of the visit (main.core runtime/loadextension: process-extensions.ts with load-extension.ts).
// Past this threshold such a wait is turned into the same failure a rejection gives. The value
// sits far above an honest refusal - an unreachable bundle rejects in ~9.5 s, the three
// internal "Retry load" rounds included - so that a stand which is merely slow still gets its
// graph instead of being called dead.
const LOAD_TIMEOUT_MS = 30000;

// BX.PULL as the showcase uses it. Taken through Reflection rather than through a `rel` on
// `pull.client`, the way the graph's handler already does it: a portal without a configured
// pull client simply has nothing to subscribe to. `subscribe` answers with the function that
// takes the handler off again (pull/install/js/pull/client/src/emitter.js, attachCommandHandler).
type PullClient = { subscribe: (handler: unknown) => unknown };
type PullUnsubscribe = () => void;

// The part of the internal application this facade calls once the graph is loaded.
type InternalApi = {
	// A null context leaves the routed folder alone: the portal surface has none to give.
	mount: (context: InternalContext | null, surface: InternalSurface) => void,
	routeContext: (context: InternalContext) => void,
	pickFromFiles: (files: File[], context?: InternalContext) => Promise<string | null>,
	pickFromCapture: (capture: DropCapture, context?: InternalContext) => Promise<string | null>,
};

// The threshold answers the CALLER; it cancels nothing. main.core offers no way to take a
// load back, and a graph that arrives late is still worth having, so the chain that writes
// `#internal` is left running untouched: a late arrival changes no state of the showcase and
// is simply found ready by the next gesture, which then asks for nothing.
function withLoadTimeout(load: Promise<InternalApi>): Promise<InternalApi>
{
	let timer: ReturnType<typeof setTimeout> | null = null;

	const expiry = new Promise<InternalApi>((resolve, reject) => {
		timer = setTimeout(
			() => reject(new Error('DockedUploader: the internal extension did not arrive in time')),
			LOAD_TIMEOUT_MS,
		);
	});

	return Promise.race([load, expiry]).finally(() => {
		if (timer !== null)
		{
			clearTimeout(timer);
		}
	});
}

// Written by the page that already knows it has queues waiting to come back. Absent on a
// page that never computed it - which is also a page with nothing to restore.
function hasRestorableQueues(): boolean
{
	return Extension.getSettings('disk.docked-uploader').get('hasRestorableQueues', false) === true;
}

function reportFailure(error: unknown): void
{
	console.error('DockedUploader: the widget bundle is unavailable', error);
}

// The notification of the portal (AC-036), one path for the Disk page and for any other page:
// the portal page has no `disk` core js to show a status modal with. Loaded here and only
// here, when there is a failure to tell about - it is no `rel` of the showcase, so a cold page
// never pays for it.
const NOTIFICATION_EXTENSION = 'ui.notification';

type NotificationCenter = { notify: (options: { content: string }) => unknown };

function notifyBundleUnavailable(): void
{
	Runtime.loadExtension(NOTIFICATION_EXTENSION)
		.then((exports: unknown) => {
			const center = (exports as { Center?: NotificationCenter } | null)?.Center;
			if (!center || !Type.isFunction(center.notify))
			{
				throw new Error('DockedUploader: ui.notification exports no notification center');
			}

			center.notify({ content: Loc.getMessage('DISK_DOCKED_UPLOADER_LOAD_FAILED') ?? '' });
		})
		// The console report of the failed graph is already there; a notification that could not
		// be shown on top of it is reported beside it and breaks nothing (ERR-001).
		.catch((error: unknown) => {
			console.error('DockedUploader: the failure notification could not be shown', error);
		});
}

/**
 * Public facade of the docked uploader (TPL-F1, P17.T2).
 *
 * The widget itself - Vue, Pinia, the components, the transport - sits behind
 * `Runtime.loadExtension`, so a folder page where nobody uploads anything pays nothing
 * for the feature. Every method is safe on such a cold page: `mount` and `routeContext`
 * only remember where new elements should go, and the graph is pulled in by the first
 * real gesture - or by `mount` itself on a page with queues to restore, or by a queue
 * event of another tab, which a cold page keeps a bare subscription for (AC-065).
 */
export class DockedUploaderFacade
{
	#context: DockedUploaderContext = {};
	// Which page mounted the widget (ALG-02). `disk` wins over `portal` and is never given up.
	#surface: DockedUploaderSurface | null = null;
	#internal: InternalApi | null = null;
	#loading: Promise<InternalApi> | null = null;
	// The graph has been asked to mount - by a gesture, by a page with queues to restore or
	// by the wake below. Guard of the wake: past this point the graph's own pull handler is
	// the one that answers the events.
	#mountStarted: boolean = false;
	#pullBound: boolean = false;
	#unsubscribeFromQueueEvents: PullUnsubscribe | null = null;
	#pullRetryArmed: boolean = false;
	// One notification a visit. The failure lasts the whole visit either way it comes: a rejected
	// load is answered from the settled promise main.core keeps, and a load that never settles is
	// given up on the threshold above as many times as it is waited for. Meanwhile the events
	// that run into it arrive as often as the other tabs move a queue, and the second of them has
	// nothing left to tell the user.
	#failureNotified: boolean = false;

	/**
	 * Wiring entry of a folder.list instance: synchronous, returns nothing and throws
	 * nothing. The widget appears with the first upload. The exception is a page with
	 * queues left from an earlier visit - those have to come back on their own, so there
	 * the graph is pulled in right away. A page with nothing to restore is left listening
	 * for the queue events of the other tabs instead.
	 */
	mount(context: DockedUploaderContext = {}): void
	{
		this.#surface = 'disk';
		this.#context = context;

		if (this.#internal !== null)
		{
			this.#internal.mount(context, 'disk');

			return;
		}

		if (hasRestorableQueues())
		{
			void this.#mountInternal(context, 'disk').catch(this.#reportUnattendedFailure);

			return;
		}

		this.#listenForQueueEvents();
	}

	/**
	 * Entry of any other portal page (TPL-01): the widget shows the queues that already
	 * exist and offers no way to start a new upload. Same contract as `mount` - synchronous,
	 * returns nothing, throws nothing, safe to repeat - but it never routes a folder, and on
	 * the Disk page, which may call both, `mount` wins in either order.
	 */
	mountOnPortal(): void
	{
		if (this.#surface === 'disk')
		{
			return;
		}

		this.#surface = 'portal';

		if (this.#internal !== null)
		{
			this.#internal.mount(null, 'portal');

			return;
		}

		if (hasRestorableQueues())
		{
			void this.#mountInternal(null, 'portal').catch(this.#reportUnattendedFailure);

			return;
		}

		this.#listenForQueueEvents();
	}

	/**
	 * Retarget of new elements after a navigation. Never loads the graph: on a cold page
	 * changing folders is not a reason to pay for the widget, so the context is only
	 * remembered until something is actually uploaded.
	 */
	routeContext(context: DockedUploaderContext = {}): void
	{
		this.#context = context;
		this.#internal?.routeContext(context);
		// Navigating inside Disk needs no page load, so on a cold page this is the one moment
		// of its own that comes after mount(). While the subscription of AC-065 has not been
		// made, it is tried again here - and costs a lookup once it has.
		this.#listenForQueueEvents();
	}

	/**
	 * `<input>` selection (AC-057). The FileList is a live view of the input, and the
	 * caller clears the input right after this call, so the selection is snapshotted here
	 * and now - before the lazy load - and only the snapshot is handed over.
	 */
	pickFromInput(fileList: FileList, context?: DockedUploaderContext): Promise<string | null>
	{
		const files = captureFileList(fileList);

		return this.#pick(context, (internal, target) => internal.pickFromFiles(files, target));
	}

	/**
	 * Drop (AC-057/AC-058). The browser empties the DataTransfer the moment the drop
	 * handler returns, so the entries are taken synchronously, before anything is awaited;
	 * otherwise every dropped folder would be lost to the bundle load.
	 */
	pickFromDrop(dataTransfer: DataTransfer, context?: DockedUploaderContext): Promise<string | null>
	{
		const capture = captureDrop(dataTransfer);

		return this.#pick(context, (internal, target) => internal.pickFromCapture(capture, target));
	}

	/**
	 * Optional prefetch: brings the graph in without mounting anything, so a gesture that
	 * follows finds it ready. Failure is not the caller's business - the gesture itself
	 * reports it - so the returned promise always resolves.
	 */
	warmUp(): Promise<void>
	{
		return this.#load().then(() => {}, reportFailure);
	}

	async #pick(
		context: DockedUploaderContext | undefined,
		enqueue: (internal: InternalApi, target: DockedUploaderContext) => Promise<string | null>,
	): Promise<string | null>
	{
		if (context !== undefined)
		{
			this.#context = context;
		}

		// The target of the gesture is taken here, beside the file snapshot, and carried
		// through the load. Reading it afterwards would hand the files to whatever folder
		// `routeContext` walked into while the bundle was on its way (AC-068).
		const target = this.#context;

		// A gesture is a Disk page thing, and a page that never called mount() is treated as one.
		const internal = await this.#mountInternal(target, this.#surface ?? 'disk').catch((error) => {
			reportFailure(error);

			return null;
		});

		return internal === null ? LOAD_FAILED_CODE : enqueue(internal, target);
	}

	// Mounting comes before anything else the internal API offers: mount() installs the
	// Pinia that the pick chain reads without an argument, so a pick that ran first would
	// find no active store at all.
	async #mountInternal(context: DockedUploaderContext | null, surface: DockedUploaderSurface): Promise<InternalApi>
	{
		this.#mountStarted = true;
		// Past this point the graph's own pull handler is the one that answers the events, so
		// the bare wake comes off the client instead of staying there to be called on every
		// event and return at once.
		this.#stopListeningForQueueEvents();

		const internal = await this.#load();
		// The portal surface never routes a folder, whatever the caller remembered.
		internal.mount(surface === 'portal' ? null : context, surface);

		return internal;
	}

	// A queue of this user moved in another tab, and this one has no graph to show it with
	// (AC-065). The event itself is not applied here - it carries a transition, while a tab
	// that holds nothing needs the whole queue - so it only wakes the graph, and restore
	// brings the queues in as it does on a page that came up with them.
	#listenForQueueEvents(): void
	{
		if (this.#pullBound || this.#mountStarted)
		{
			return;
		}

		const pull = Reflection.getClass('BX.PULL') as unknown as PullClient | null;
		if (!pull || !Type.isFunction(pull.subscribe))
		{
			this.#retryWhenThePageIsLoaded();

			return;
		}

		const unsubscribe = pull.subscribe(new QueueWakeHandler(() => {
			if (this.#mountStarted)
			{
				return;
			}

			void this.#mountInternal(this.#context, this.#surface ?? 'disk').catch(this.#reportUnattendedFailure);
		}));

		this.#pullBound = true;
		this.#unsubscribeFromQueueEvents = Type.isFunction(unsubscribe) ? unsubscribe as PullUnsubscribe : null;
	}

	// The folder.list wiring runs in BX.ready, and on every portal that has pull configured
	// the client is a page asset that is there by then - measured on the stand, it appears
	// several hundred milliseconds before the mount. Nothing in the page promises it, though,
	// so a first attempt that found nothing is not the only one of the visit: the entries
	// above try again, and a tab where the user touches nothing gets this last milestone of
	// the page itself. A page that has already finished loading has no such milestone left,
	// and a client that is not there by then is a portal the tab converges with by restore on
	// the next page load - the same fallback as a portal without pull at all.
	#retryWhenThePageIsLoaded(): void
	{
		if (this.#pullRetryArmed || document.readyState === 'complete')
		{
			return;
		}

		this.#pullRetryArmed = true;
		Event.bindOnce(window, 'load', () => {
			this.#listenForQueueEvents();
		});
	}

	#stopListeningForQueueEvents(): void
	{
		const unsubscribe = this.#unsubscribeFromQueueEvents;
		this.#unsubscribeFromQueueEvents = null;

		if (unsubscribe !== null)
		{
			unsubscribe();
		}
	}

	// A load nobody is waiting on by hand: the queues of an earlier visit coming back, or a
	// queue event of another tab. There is no gesture here to answer with a code, and the
	// caller that would turn one into a notification does not exist either - so the showcase
	// tells the user itself. The console report stays where it was: it is what a failed load
	// is recognised by from the outside.
	#reportUnattendedFailure = (error: unknown): void => {
		reportFailure(error);

		if (this.#failureNotified)
		{
			return;
		}

		this.#failureNotified = true;
		notifyBundleUnavailable();
	};

	#load(): Promise<InternalApi>
	{
		if (this.#internal !== null)
		{
			return Promise.resolve(this.#internal);
		}

		// Two gestures in a row share one load. Dropping a failed one is our half of the
		// retry only: main.core caches the rejected promise in extensionsStorage and never
		// evicts it, so the next gesture is answered from that memory - the widget stays
		// down until the page is reloaded.
		if (this.#loading === null)
		{
			this.#loading = Runtime.loadExtension(INTERNAL_EXTENSION)
				.then((exports: unknown) => {
					const internal = (exports as { DockedUploader?: InternalApi }).DockedUploader;
					if (
						!internal
						|| !Type.isFunction(internal.mount)
						|| !Type.isFunction(internal.routeContext)
						|| !Type.isFunction(internal.pickFromFiles)
						|| !Type.isFunction(internal.pickFromCapture)
					)
					{
						throw new Error('DockedUploader: the internal extension is missing its API');
					}

					this.#internal = internal;

					return internal;
				})
				.catch((error) => {
					this.#loading = null;

					throw error;
				});
		}

		// The threshold is put on the ANSWER and not on the stored chain: a load that hangs
		// leaves `#loading` pending, so a later gesture joins the same load and gets a threshold
		// of its own - and the graph, if it ever arrives, is taken by the check above instead.
		return withLoadTimeout(this.#loading);
	}
}

export const DockedUploader = new DockedUploaderFacade();
