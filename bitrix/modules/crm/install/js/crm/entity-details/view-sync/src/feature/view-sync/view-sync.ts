import { addCustomEvent, Event, removeCustomEvent, Text, Type } from 'main.core';
import { EventEmitter } from 'main.core.events';

import {
	type Layout,
	LayoutErrorCode,
	LayoutLoadError,
	type LayoutPart,
	type LayoutRequest,
	LayoutService,
	type ViewKey,
} from '../../infrastructure/service/layout-service/layout-service';
import { ApplyLayoutError } from '../apply-layout/apply-layout';

export type ViewEventKind = 'layout' | 'assignment' | 'tabOrder';

export type ViewEventParams = {
	eventName: string,
	view: ViewKey,
	kind: ViewEventKind,
	targetUserId: number | null,
	eventId: string | null,
};

export type ViewSyncParams = {
	entityTypeId: number,
	entityId: number,
	userId: number,
	editorGuid: string,
	tabManagerId: string,
	// the ids of the tabs of the card in their default order, before the order of the view
	tabIds?: string[],
	view: ViewKey,
	viewPullTag: string,
	menuBarId: string,
	stagesKind: 'stageflow' | 'progressbar',
	progressBarId?: string,
	categoryChangerTarget: string,
};

export type EntityData = Record<string, unknown>;

type SaveSettledArgs = { status?: string, entityData?: EntityData };

// the surface of BX.UI.EntityEditor the coordinator uses
export type SyncEditor = {
	eventsNamespace: string,
	setItemUpdateInterceptor(interceptor: (() => void) | null): void,
	reload(): void,
	isRequestRunning(): boolean,
	hasUnsavedChanges(): boolean,
	isOwnEventId(eventId: string): boolean,
	// the fields of main.field.file with a running upload: their files are not edits of the editor yet
	uploadersInProgress?: Set<string>,
};

export type SyncNotification = {
	showChanged(actions: { onUpdate: () => void, onCancel: () => void }): void,
	showLoadError(actions: { onRetry: () => void }): void,
	showApplyError(): void,
	showAccessDenied(): void,
	hide(): void,
};

export type ViewSyncOptions = {
	params: ViewSyncParams,
	editor: SyncEditor | null,
	notification: SyncNotification,
	viewEvents: { switchViewTag(viewTag: string): void, destroy(): void },
	applyLayout: (layout: Layout) => Promise<void>,
	applyTabOrder?: (order: string[]) => void,
	loadLayout?: (request: LayoutRequest) => Promise<Layout>,
	getTabIds?: () => string[],
	hasOpenMenuForm?: () => boolean,
	// calls back when the last open form of the menu is closed, returns the unsubscribe
	subscribeMenuFormClose?: (onClose: () => void) => () => void,
	// how long an event of a shared view waits before the load
	getBroadcastDelay?: () => number,
};

const Scope = Object.freeze({
	Personal: 'P',
	Custom: 'CUSTOM',
});

const CATEGORY_PARTS: LayoutPart[] = ['editor', 'stages', 'tabs', 'menubar'];
const ASSIGNMENT_PARTS: LayoutPart[] = ['editor', 'tabs', 'menubar'];
// the menu of the timeline depends on the category and the scope of the view only, not on its layout
const LAYOUT_PARTS: LayoutPart[] = ['editor', 'tabs'];
const MENU_BAR_PARTS: LayoutPart[] = ['menubar'];
const TAB_ORDER_PARTS: LayoutPart[] = ['tabs'];
const RELOAD_DELAY = 200;
// a shared view event reaches all its open cards at once: a series is loaded once, spread in time
const BROADCAST_DELAY = 1000;
const BROADCAST_SPREAD = 2000;
// main.field.file sends it at the end of its upload, also after the file is removed during the upload
const UPLOAD_COMPLETE_EVENT = 'BX.UI.EntityEditor:onUserFieldFileUploadComplete';

type State = 'idle' | 'loading' | 'applying' | 'denied' | 'failed';

const SYNC_EDITOR_METHODS: Array<keyof SyncEditor> = [
	'setItemUpdateInterceptor',
	'reload',
	'isRequestRunning',
	'hasUnsavedChanges',
	'isOwnEventId',
];

function isSyncEditor(editor: SyncEditor): boolean
{
	return SYNC_EDITOR_METHODS.every((method: keyof SyncEditor) => Type.isFunction(editor?.[method]));
}

// the tab order alone bypasses the gate of the edits and the save: only the menu of the tabs changes
export class ViewSync
{
	#params: ViewSyncParams;
	#editor: SyncEditor | null = null;
	#notification: SyncNotification;
	#viewEvents: ViewSyncOptions['viewEvents'];
	#applyLayout: (layout: Layout) => Promise<void>;
	#applyTabOrder: (order: string[]) => void;
	#loadLayout: (request: LayoutRequest) => Promise<Layout>;
	#getTabIds: () => string[];
	#hasOpenMenuForm: () => boolean;
	#getBroadcastDelay: () => number;

	#view: ViewKey;
	#state: State = 'idle';
	#pendingParts: Set<LayoutPart> = new Set();
	#isTabOrderPending: boolean = false;
	#awaitedCategoryId: number | null = null;
	#isDismissed: boolean = false;
	#isForced: boolean = false;
	#needsActualize: boolean = false;
	#isSaveSettledDuringLoad: boolean = false;
	#reloadTimer: ReturnType<typeof setTimeout> | undefined = undefined;
	#processTimer: ReturnType<typeof setTimeout> | undefined = undefined;
	#broadcastKinds: Set<ViewEventKind> = new Set();
	#broadcastTimer: ReturnType<typeof setTimeout> | undefined = undefined;
	#editorEventHandlers: Array<[string, Function]> = [];
	#unsubscribeMenuFormClose: () => void;

	constructor(options: ViewSyncOptions)
	{
		this.#params = options.params;
		this.#view = { ...options.params.view };
		this.#notification = options.notification;
		this.#viewEvents = options.viewEvents;
		this.#applyLayout = options.applyLayout;
		this.#applyTabOrder = options.applyTabOrder ?? (() => {});
		this.#loadLayout = options.loadLayout ?? ((request: LayoutRequest) => LayoutService.load(request));
		this.#getTabIds = options.getTabIds ?? (() => []);
		this.#hasOpenMenuForm = options.hasOpenMenuForm ?? (() => false);
		this.#getBroadcastDelay = options.getBroadcastDelay
			?? ((): number => BROADCAST_DELAY + Math.random() * BROADCAST_SPREAD)
		;
		// like the dropped edits of the editor: the deferred view is checked again
		this.#unsubscribeMenuFormClose = options.subscribeMenuFormClose?.(() => this.#scheduleProcess()) ?? (() => {});

		Event.bind(document, 'visibilitychange', this.#onVisibilityChange);
		if (options.editor)
		{
			this.attachEditor(options.editor);
		}
	}

	// the editor may be created after the coordinator: the reasons wait until then
	attachEditor(editor: SyncEditor): void
	{
		// an editor of an older ui without the sync api stays detached, the card works as before
		if (this.#editor || !isSyncEditor(editor))
		{
			return;
		}

		this.#editor = editor;
		editor.setItemUpdateInterceptor(() => this.onItemUpdated());

		const namespace = editor.eventsNamespace;
		this.#bindEditorEvent(`${namespace}:onSaveSettled`, (sender: SyncEditor, args: SaveSettledArgs) => {
			if (sender === editor)
			{
				this.#onSaveSettled(args?.status, args?.entityData);
			}
		});
		this.#bindEditorEvent(`${namespace}:onEntityReload`, (eventParams: { sender?: unknown, entityData?: EntityData }) => {
			if (eventParams?.sender === editor)
			{
				this.onEditorEntityData(eventParams.entityData);
			}
		});
		// the edits are dropped right after these events: the deferred view is checked again
		['onCancel', 'onSwitchToViewMode', 'onNothingChanged'].forEach((eventName: string) => {
			this.#bindEditorEvent(`${namespace}:${eventName}`, (sender: SyncEditor) => {
				if (sender === editor)
				{
					this.#scheduleProcess();
				}
			});
		});

		EventEmitter.subscribe(UPLOAD_COMPLETE_EVENT, this.#onUploadComplete);

		this.#process();
	}

	destroy(): void
	{
		Event.unbind(document, 'visibilitychange', this.#onVisibilityChange);
		EventEmitter.unsubscribe(UPLOAD_COMPLETE_EVENT, this.#onUploadComplete);
		this.#editorEventHandlers.forEach(([eventName, handler]) => {
			removeCustomEvent(window, eventName, handler);
		});
		this.#editorEventHandlers = [];
		this.#unsubscribeMenuFormClose();
		this.#editor?.setItemUpdateInterceptor(null);
		this.#viewEvents.destroy();
		clearTimeout(this.#reloadTimer);
		clearTimeout(this.#processTimer);
		clearTimeout(this.#broadcastTimer);
		this.#state = 'failed';
	}

	onViewEvent(params: ViewEventParams): void
	{
		const isOwnEvent = Type.isStringFilled(params.eventId) && Boolean(this.#editor?.isOwnEventId(params.eventId));
		if (isOwnEvent || !this.#isOwnView(params))
		{
			return;
		}

		if (Type.isNil(params.targetUserId))
		{
			this.#broadcastKinds.add(params.kind);
			clearTimeout(this.#broadcastTimer);
			this.#broadcastTimer = setTimeout(() => this.#acceptBroadcastEvents(), this.#getBroadcastDelay());

			return;
		}

		this.#acceptViewEvent(params.kind);
	}

	#acceptBroadcastEvents(): void
	{
		const kinds = [...this.#broadcastKinds];
		this.#broadcastKinds.clear();
		this.#broadcastTimer = undefined;

		// the load of the view brings the order of the tabs
		const viewKinds = kinds.filter((kind: ViewEventKind) => kind !== 'tabOrder');
		(viewKinds.length > 0 ? viewKinds : kinds).forEach((kind: ViewEventKind) => this.#acceptViewEvent(kind));
	}

	#acceptViewEvent(kind: ViewEventKind): void
	{
		if (kind === 'tabOrder')
		{
			// the parts that wait bring the order of the tabs with them
			if (this.#pendingParts.size === 0)
			{
				this.#isTabOrderPending = true;
				this.#process();
			}

			return;
		}

		this.#isDismissed = false;
		this.#request(kind === 'layout' ? LAYOUT_PARTS : ASSIGNMENT_PARTS);
	}

	// ITEMUPDATED of the item, passed by the editor instead of its own reload
	onItemUpdated(): void
	{
		this.#needsActualize = true;
		this.#flushActualize();
	}

	onEditorEntityData(entityData: EntityData | null | undefined): void
	{
		const categoryId = Text.toInteger(entityData?.CATEGORY_ID);
		if (
			Type.isNil(entityData?.CATEGORY_ID)
			|| categoryId === this.#view.categoryId
			|| categoryId === this.#awaitedCategoryId
		)
		{
			return;
		}

		this.#awaitedCategoryId = categoryId;
		this.#request(CATEGORY_PARTS);
	}

	#isOwnView({ view, kind, targetUserId }: ViewEventParams): boolean
	{
		const current = this.#view;
		const userId = this.#params.userId;
		if (!view)
		{
			return false;
		}

		if (kind === 'assignment')
		{
			return targetUserId === userId || (Type.isNil(targetUserId) && view.scope !== current.scope);
		}

		return view.scope === current.scope
			&& (view.scope !== Scope.Custom || view.userScopeId === current.userScopeId)
			// the personal view saved for all users comes without the addressee
			&& (view.scope !== Scope.Personal || targetUserId === userId || Type.isNil(targetUserId))
		;
	}

	#request(parts: LayoutPart[]): void
	{
		parts.forEach((part: LayoutPart) => this.#pendingParts.add(part));
		this.#process();
	}

	// the edits are lost only with the parts that replace them
	#hasEdits(parts: LayoutPart[]): boolean
	{
		return (parts.includes('editor') && (Boolean(this.#editor?.hasUnsavedChanges()) || this.#isUploading()))
			|| (parts.includes('menubar') && this.#hasOpenMenuForm())
		;
	}

	#isUploading(): boolean
	{
		return (this.#editor?.uploadersInProgress?.size ?? 0) > 0;
	}

	#isBusy(): boolean
	{
		return this.#state !== 'idle';
	}

	#process(): void
	{
		if (this.#isBusy() || !this.#editor || document.hidden)
		{
			return;
		}

		if (this.#pendingParts.size === 0)
		{
			if (this.#isTabOrderPending)
			{
				void this.#loadTabOrder();
			}

			return;
		}

		// the pending parts bring the order of the tabs
		this.#isTabOrderPending = false;
		if (this.#isSaving())
		{
			return;
		}

		if (!this.#isForced && this.#hasEdits([...this.#pendingParts]))
		{
			if (!this.#isDismissed)
			{
				this.#notification.showChanged({
					onUpdate: () => {
						this.#isForced = true;
						this.#process();
					},
					onCancel: () => {
						this.#isDismissed = true;
					},
				});
			}

			return;
		}

		void this.#load();
	}

	async #load(): Promise<void>
	{
		const parts = [...this.#pendingParts];
		const isForced = this.#isForced;
		this.#pendingParts.clear();
		this.#isForced = false;
		this.#isSaveSettledDuringLoad = false;
		this.#state = 'loading';
		this.#notification.hide();
		if (parts.includes('editor'))
		{
			// the editor part brings the current data of the item
			this.#needsActualize = false;
		}

		let layout: Layout | null = null;
		try
		{
			layout = await this.#loadLayout({
				entityTypeId: this.#params.entityTypeId,
				entityId: this.#params.entityId,
				parts,
				tabIds: parts.includes('tabs') ? this.#getTabIds() : [],
				menuBarId: parts.includes('menubar') ? this.#params.menuBarId : null,
			});
		}
		catch (error)
		{
			this.#onLoadFailed(error, parts, isForced);

			return;
		}

		if (this.#isSaveSettledDuringLoad || this.#isSaving() || (!isForced && this.#hasEdits(parts)))
		{
			this.#state = 'idle';
			this.#request(parts);
			this.#flushActualize();

			return;
		}

		await this.#apply(layout, parts, isForced);
	}

	async #loadTabOrder(): Promise<void>
	{
		this.#isTabOrderPending = false;
		this.#state = 'loading';
		this.#notification.hide();

		let layout: Layout | null = null;
		try
		{
			layout = await this.#loadLayout({
				entityTypeId: this.#params.entityTypeId,
				entityId: this.#params.entityId,
				parts: TAB_ORDER_PARTS,
				tabIds: this.#getTabIds(),
				menuBarId: null,
			});
		}
		catch (error)
		{
			this.#onTabOrderLoadFailed(error);

			return;
		}

		// the view and the context of the tabs stay: they change with the view only
		this.#state = 'applying';
		try
		{
			if (layout.tabs)
			{
				this.#applyTabOrder(layout.tabs.order);
			}
		}
		catch
		{
			this.#state = 'failed';
			this.#notification.showApplyError();

			return;
		}

		this.#state = 'idle';
		this.#flushActualize();
		this.#process();
	}

	#onTabOrderLoadFailed(error: unknown): void
	{
		if (error instanceof LayoutLoadError && error.code === LayoutErrorCode.AccessDenied)
		{
			this.#onLoadFailed(error, [], false);

			return;
		}

		this.#state = 'idle';
		this.#notification.showLoadError({
			onRetry: () => {
				this.#isTabOrderPending = true;
				this.#process();
			},
		});
		this.#flushActualize();
		this.#process();
	}

	async #apply(layout: Layout, parts: LayoutPart[], isForced: boolean): Promise<void>
	{
		this.#state = 'applying';
		try
		{
			await this.#applyLayout(layout);
		}
		catch (error)
		{
			if (error instanceof ApplyLayoutError && !error.isDomChanged)
			{
				this.#state = 'idle';
				this.#offerRetry(parts, isForced);
			}
			else
			{
				this.#state = 'failed';
				this.#notification.showApplyError();
			}

			return;
		}

		const previousView = this.#view;
		this.#view = { ...layout.view };
		this.#awaitedCategoryId = null;
		this.#viewEvents.switchViewTag(layout.pullTag);
		if (!parts.includes('menubar') && this.#isOtherMenu(previousView, this.#view))
		{
			MENU_BAR_PARTS.forEach((part: LayoutPart) => this.#pendingParts.add(part));
		}
		this.#state = 'idle';
		this.#flushActualize();
		this.#process();
	}

	#isOtherMenu(previous: ViewKey, current: ViewKey): boolean
	{
		return previous.categoryId !== current.categoryId
			|| previous.scope !== current.scope
			|| previous.userScopeId !== current.userScopeId
		;
	}

	#onLoadFailed(error: unknown, parts: LayoutPart[], isForced: boolean): void
	{
		if (error instanceof LayoutLoadError && error.code === LayoutErrorCode.AccessDenied)
		{
			this.#state = 'denied';
			this.#pendingParts.clear();
			this.#notification.showAccessDenied();

			return;
		}

		this.#state = 'idle';
		this.#offerRetry(parts, isForced);
		this.#flushActualize();
	}

	#offerRetry(parts: LayoutPart[], isForced: boolean): void
	{
		parts.forEach((part: LayoutPart) => this.#pendingParts.add(part));
		this.#notification.showLoadError({
			onRetry: () => {
				this.#isForced = isForced;
				this.#process();
			},
		});
	}

	#onSaveSettled(status: string | undefined, entityData: EntityData | undefined): void
	{
		if (this.#state === 'loading')
		{
			this.#isSaveSettledDuringLoad = true;
		}

		if (status === 'success')
		{
			if (entityData)
			{
				this.onEditorEntityData(entityData);
			}

			this.#flushActualize();
			this.#process();

			return;
		}

		// the entered values stay, the update is offered instead of the lost reload
		if (this.#needsActualize)
		{
			this.#needsActualize = false;
			this.#isDismissed = false;
			this.#request(CATEGORY_PARTS);

			return;
		}

		this.#process();
	}

	// the deferred view is checked again: the field is changed by the uploaded file or stays as it was
	#onUploadComplete = (): void => {
		this.#scheduleProcess();
	};

	#onVisibilityChange = (): void => {
		if (!document.hidden)
		{
			this.#process();
			this.#flushActualize();
		}
	};

	#flushActualize(): void
	{
		if (!this.#needsActualize || !this.#canReload())
		{
			return;
		}

		clearTimeout(this.#reloadTimer);
		this.#reloadTimer = setTimeout(() => {
			this.#reloadTimer = undefined;
			if (this.#needsActualize && this.#canReload())
			{
				this.#needsActualize = false;
				this.#editor?.reload();
			}
		}, RELOAD_DELAY);
	}

	// the editor ignores a reload during its save, the apply brings its own data
	#canReload(): boolean
	{
		return Boolean(this.#editor)
			&& !document.hidden
			&& !this.#isSaving()
			&& this.#state !== 'loading'
			&& this.#state !== 'applying'
		;
	}

	#isSaving(): boolean
	{
		return Boolean(this.#editor?.isRequestRunning());
	}

	#scheduleProcess(): void
	{
		clearTimeout(this.#processTimer);
		this.#processTimer = setTimeout(() => this.#process(), 0);
	}

	#bindEditorEvent(eventName: string, handler: Function): void
	{
		// the editor sends its events with BX.onCustomEvent
		addCustomEvent(window, eventName, handler);
		this.#editorEventHandlers.push([eventName, handler]);
	}
}
