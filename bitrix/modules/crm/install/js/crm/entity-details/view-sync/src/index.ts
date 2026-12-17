import { addCustomEvent, Reflection, removeCustomEvent, Type } from 'main.core';
import { BaseEvent, EventEmitter } from 'main.core.events';

import { UpdateNotification } from './component/update-notification/update-notification';
import { applyLayout, type CardPorts } from './feature/apply-layout/apply-layout';
import {
	type SyncEditor,
	type ViewEventParams,
	ViewSync as ViewSyncCoordinator,
	type ViewSyncParams,
} from './feature/view-sync/view-sync';
import { ViewEventHandler } from './infrastructure/pull/view-event-handler/view-event-handler';
import { type EditorLayout } from './infrastructure/service/layout-service/layout-service';

type CardEditor = SyncEditor & {
	getId(): string,
	applyLayout(layout: EditorLayout): void,
	getContainer(): HTMLElement | null,
};

type TabManager = ReturnType<CardPorts['getTabManager']> & { _items?: Array<{ getId(): string }> };

// the legacy objects of the card are found by their global names: the extension doesn't depend on them
type Globals = {
	'BX.Crm.EntityEditor': { get(id: string): CardEditor | null },
	'BX.Crm.EntityDetailTabManager': { items?: Record<string, TabManager> },
	'BX.Crm.EntityDetailProgressControl': { items?: Record<string, { release(): void }> },
	'BX.Crm.ItemDetailsComponent.PageTitle.CategoryChanger': {
		rerenderToTarget?: (target: string, params: Object) => void,
	},
	'BX.Crm.Timeline.MenuBar': {
		getById?: (id: string) => { hasOpenForm?: () => boolean, destroy?: () => void } | null,
	},
};

const EDITOR_INIT_EVENT = 'BX.Crm.EntityEditor:onInit';
// the menu of the timeline is recreated by the apply: its event is heard by the id of the menu
const MENU_BAR_OPEN_FORM_CHANGE_EVENT = 'BX.Crm.Timeline.MenuBar:onOpenFormChange';

function getGlobal<Name extends keyof Globals>(name: Name): Globals[Name] | null
{
	return Reflection.getClass(name) as unknown as Globals[Name] | null;
}

function findEditor(editorGuid: string): CardEditor | null
{
	return getGlobal('BX.Crm.EntityEditor')?.get(editorGuid) ?? null;
}

function findTabManager(tabManagerId: string): TabManager | null
{
	return getGlobal('BX.Crm.EntityDetailTabManager')?.items?.[tabManagerId] ?? null;
}

function findMenuBar(menuBarId: string): { destroy(): void } | null
{
	const menuBar = getGlobal('BX.Crm.Timeline.MenuBar')?.getById?.(menuBarId) ?? null;

	return Type.isFunction(menuBar?.destroy) ? menuBar as { destroy(): void } : null;
}

function createCardPorts(params: ViewSyncParams): CardPorts
{
	return {
		entityTypeId: params.entityTypeId,
		entityId: params.entityId,
		editorGuid: params.editorGuid,
		categoryChangerTarget: params.categoryChangerTarget,
		getEditor: () => findEditor(params.editorGuid),
		getTabManager: () => findTabManager(params.tabManagerId),
		getProgressControl: () => {
			return getGlobal('BX.Crm.EntityDetailProgressControl')?.items?.[params.progressBarId ?? ''] ?? null;
		},
		getProgressBarRoot: () => document.querySelector('[data-role="crm-entity-progressbar"]'),
		getMenuBar: () => findMenuBar(params.menuBarId),
		// crm.timeline.menubar names the container of the forms of its items by its id
		getMenuBarRoot: () => document.getElementById(`${params.menuBarId}_editors_container`)?.parentElement ?? null,
		rerenderCategoryChanger: (target: string, changerParams: Object): void => {
			getGlobal('BX.Crm.ItemDetailsComponent.PageTitle.CategoryChanger')?.rerenderToTarget?.(target, changerParams);
		},
	};
}

// the default order: the menu is in the order of the view already, and a view without one keeps the given order
function getTabIds(tabManagerId: string, defaultTabIds: string[]): string[]
{
	// the tab manager of the template has no public list of its tabs
	// eslint-disable-next-line no-underscore-dangle
	const items = findTabManager(tabManagerId)?._items;
	if (!Type.isArray(items))
	{
		return [];
	}

	const tabIds = items.map((item: { getId(): string }) => item.getId());

	return [
		...defaultTabIds.filter((id: string) => tabIds.includes(id)),
		...tabIds.filter((id: string) => !defaultTabIds.includes(id)),
	];
}

function hasOpenMenuForm(menuBarId: string): boolean
{
	return Boolean(getGlobal('BX.Crm.Timeline.MenuBar')?.getById?.(menuBarId)?.hasOpenForm?.());
}

function subscribeMenuFormClose(menuBarId: string, onClose: () => void): () => void
{
	const handler = (event: BaseEvent<{ id?: string, hasOpenForm?: boolean }>): void => {
		const { id, hasOpenForm } = event.getData() ?? {};
		if (id === menuBarId && hasOpenForm === false)
		{
			onClose();
		}
	};
	EventEmitter.subscribe(MENU_BAR_OPEN_FORM_CHANGE_EVENT, handler);

	return (): void => {
		EventEmitter.unsubscribe(MENU_BAR_OPEN_FORM_CHANGE_EVENT, handler);
	};
}

// the coordinator wired to the objects of the card page
export class ViewSync extends ViewSyncCoordinator
{
	#onEditorInit: ((sender: CardEditor) => void) | null = null;

	static create(params: ViewSyncParams): ViewSync
	{
		let sync: ViewSync | null = null;
		const viewEvents = new ViewEventHandler({
			viewTag: params.viewPullTag,
			onViewEvent: (eventParams: ViewEventParams): void => sync?.onViewEvent(eventParams),
		});
		const card = createCardPorts(params);
		const editor = findEditor(params.editorGuid);

		sync = new ViewSync({
			params,
			editor,
			notification: new UpdateNotification(),
			viewEvents,
			applyLayout: (layout) => applyLayout(layout, card),
			// without the lock of the editor: the order of the tabs alone does not touch its input
			applyTabOrder: (order: string[]): void => card.getTabManager()?.applyOrder?.(order),
			getTabIds: () => getTabIds(params.tabManagerId, params.tabIds ?? []),
			hasOpenMenuForm: () => hasOpenMenuForm(params.menuBarId),
			subscribeMenuFormClose: (onClose: () => void) => subscribeMenuFormClose(params.menuBarId, onClose),
		});

		if (!editor)
		{
			sync.#waitForEditor(params.editorGuid);
		}

		viewEvents.subscribe();

		return sync;
	}

	destroy(): void
	{
		this.#stopWaitingForEditor();
		super.destroy();
	}

	#waitForEditor(editorGuid: string): void
	{
		this.#onEditorInit = (sender: CardEditor): void => {
			if (sender?.getId?.() === editorGuid)
			{
				this.#stopWaitingForEditor();
				this.attachEditor(sender);
			}
		};
		// the editor sends its events with BX.onCustomEvent
		addCustomEvent(window, EDITOR_INIT_EVENT, this.#onEditorInit);
	}

	#stopWaitingForEditor(): void
	{
		if (this.#onEditorInit)
		{
			removeCustomEvent(window, EDITOR_INIT_EVENT, this.#onEditorInit);
			this.#onEditorInit = null;
		}
	}
}

export type { ViewSyncParams, ViewEventParams };
