import { BitrixVue } from 'ui.vue3';
import { createPinia } from 'ui.vue3.pinia';
import { locMixin } from 'ui.vue3.mixins.loc-mixin';

import { MountSingleton } from 'disk.docked-uploader.internal.feature.mount-singleton';
import { PickFiles, type AskConflictPolicy } from 'disk.docked-uploader.internal.feature.pick-files';
import { CommitRestoredTemp, Restore } from 'disk.docked-uploader.internal.feature.restore';
import { Ownership } from 'disk.docked-uploader.internal.feature.ownership';
import { BizProcGate } from 'disk.docked-uploader.internal.feature.bizproc-gate';
import { A11yAnnouncer } from 'disk.docked-uploader.internal.feature.a11y-announcer';
import { UnloadGuard } from 'disk.docked-uploader.internal.feature.unload-guard';
import { showFolderConflictDialog } from 'disk.docked-uploader.internal.component.folder-conflict';
import { openBizProcDrawer } from 'disk.docked-uploader.internal.component.bizproc-drawer';
import { registerAboveSliders } from 'disk.docked-uploader.internal.lib.z-index';
import { makeDraggable } from 'disk.docked-uploader.internal.lib.drag';
import { captureDrop, captureFileList, type DropCapture } from 'disk.docked-uploader.internal.lib.directory-walk';
import { setWidgetPinia, useQueueStore, type WidgetContext, type WidgetSurface } from 'disk.docked-uploader.internal.model';

import { App } from './app';

// The header row of both widget states: the handle, its free space and the title all grab.
const DRAG_ZONE_SELECTOR = '.disk-docked-uploader-header-row';

// Keeps pick-files free of the component layer: the use-case only knows the callback.
const askConflictPolicy: AskConflictPolicy = (folderNames) => showFolderConflictDialog(folderNames);

export type DockedUploaderContext = {
	storageId?: number | null;
	folderId?: number | null;
	componentId?: string | null;
};

export type DockedUploaderSurface = WidgetSurface;

/**
 * Public facade of the docked uploader widget (TPL-F1).
 *
 * `mount()` is idempotent: the first call creates the body container, mounts the
 * Vue app once, registers it above the sliders and restores the queues; later
 * calls (from other folder.list instances, including sliders) only route the
 * default target for new elements. A single module-level instance is the guard.
 * A portal page mounts with a null context: it shows the existing queues and never
 * touches the folder the Disk page routed.
 */
class DockedUploaderApp
{
	#pinia: ReturnType<typeof createPinia> | null = null;

	mount(context: DockedUploaderContext | null = {}, surface: DockedUploaderSurface = 'disk'): void
	{
		MountSingleton.ensure((container) => {
			this.#pinia = createPinia();
			// The non-component code of the widget (pull, transport, ownership, announcer,
			// the enqueue chain) reads the store without naming an instance. Bind ours, or
			// Pinia hands it whatever instance is active - and any foreign Vue 3 app of the
			// page re-points that when it installs its own Pinia after us.
			setWidgetPinia(this.#pinia);

			const app = BitrixVue.createApp(App);
			app.mixin(locMixin);
			app.use(this.#pinia);
			app.mount(container);

			registerAboveSliders(container);
			// Dragging is bound to the container, not to the header: the header comes
			// and goes with the expanded / collapsed re-renders (UX: drag-widget).
			makeDraggable(container, DRAG_ZONE_SELECTOR);
			// The unload guard reads the store at the moment of the event, so it has no restored
			// state to snapshot and is registered right away - it must not be lost if the restore
			// below fails.
			UnloadGuard.start();
			// Start cross-tab ownership and the a11y announcer only after restore has
			// populated the store, so the announcer snapshots the restored state instead
			// of replaying every element as a transition (P4.T2 / P4.T4).
			void Restore.run(this.#pinia)
				.then(() => {
					Ownership.start();
					A11yAnnouncer.start();

					// The BizProc sets of the session are adopted only once the queues are back:
					// what tells a reload INSIDE a live session from the leftovers of a finished
					// one is whether the restored queues are the record's own (P8.T3, AC-095).
					// Nothing adopted is applied before the server re-validates it.
					return BizProcGate.hydrate();
				})
				.then(() => {
					// And only then are the elements the reload stranded on the doorstep of their
					// commit finished off the bytes already in temp: the commit carries the set
					// adopted just above, and one sent ahead of it would fail those very rows for
					// a missing parameter set.
					CommitRestoredTemp.run(this.#pinia);
				})
			;
		});

		if (this.#pinia !== null)
		{
			useQueueStore(this.#pinia).setSurface(surface);
		}

		if (context !== null)
		{
			this.routeContext(context);
		}
	}

	routeContext(context: DockedUploaderContext = {}): void
	{
		if (!MountSingleton.isMounted() || this.#pinia === null)
		{
			return;
		}

		const store = useQueueStore(this.#pinia);
		store.setContext(this.#normalizeContext(context));
	}

	/**
	 * Entry of the P2 chain for an `<input>` selection already snapshotted by the caller
	 * (P17.T1, AC-057). The File objects of the snapshot are independent of the input, so
	 * the caller may await anything - loading this very bundle - between the change event
	 * and this call; `input.value = ''` no longer takes the selection with it. Returns null
	 * on success or a domain error code the caller can surface.
	 */
	pickFromFiles(files: File[], context?: DockedUploaderContext): Promise<string | null>
	{
		const target = this.#resolveEnqueueContext(context);
		this.#expandForPick();

		return PickFiles.handleFiles(files, target, askConflictPolicy, openBizProcDrawer);
	}

	/**
	 * Entry of the P2 chain for a drop already snapshotted by the caller (P17.T1,
	 * AC-057/AC-058): the DataTransfer is dead by the time an awaited caller gets here,
	 * the capture is not. Folders keep their relative paths inside the traversal (ALG-F1).
	 */
	pickFromCapture(capture: DropCapture, context?: DockedUploaderContext): Promise<string | null>
	{
		const target = this.#resolveEnqueueContext(context);
		this.#expandForPick();

		return PickFiles.handleCapture(capture, target, askConflictPolicy, openBizProcDrawer);
	}

	/** Same chain from a live FileList, snapshotted here (AC-057). */
	pickFromInput(fileList: FileList, context?: DockedUploaderContext): Promise<string | null>
	{
		return this.pickFromFiles(captureFileList(fileList), context);
	}

	/** Same chain from a live DataTransfer, snapshotted here (AC-057/AC-058). */
	pickFromDrop(dataTransfer: DataTransfer, context?: DockedUploaderContext): Promise<string | null>
	{
		return this.pickFromCapture(captureDrop(dataTransfer), context);
	}

	// Resolves the enqueue target and guarantees the store exists. Enqueue.execute reads
	// the store without naming an instance and mount() is what binds it, so an unmounted
	// widget is mounted first (idempotent). An explicit context (from the triggering
	// folder.list instance) also routes the singleton so its target folder matches;
	// without one the last routed store context is used.
	#resolveEnqueueContext(context?: DockedUploaderContext): { storageId: number | null; folderId: number | null }
	{
		if (!MountSingleton.isMounted() || this.#pinia === null)
		{
			this.mount(context);
		}
		else if (context !== undefined)
		{
			this.routeContext(context);
		}

		const target = context ?? this.#storeContext();

		return {
			storageId: target.storageId ?? null,
			folderId: target.folderId ?? null,
		};
	}

	// A new pick opens the widget the user collapsed on an earlier page of the tab, as a fresh page
	// of v1 did. The saved choice stays: only the buttons of the user write it (AC-005).
	#expandForPick(): void
	{
		useQueueStore(this.#pinia).expandForPick();
	}

	#storeContext(): WidgetContext
	{
		return useQueueStore(this.#pinia).context;
	}

	#normalizeContext(context: DockedUploaderContext): WidgetContext
	{
		return {
			storageId: context.storageId ?? null,
			folderId: context.folderId ?? null,
			componentId: context.componentId ?? null,
		};
	}
}

export const DockedUploader = new DockedUploaderApp();
