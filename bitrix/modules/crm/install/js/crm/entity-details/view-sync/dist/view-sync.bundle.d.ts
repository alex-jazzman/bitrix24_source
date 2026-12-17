/* eslint-disable */
type ViewSyncOptions = {
	params: ViewSyncParams;
	editor: SyncEditor | null;
	notification: SyncNotification;
	viewEvents: {
		switchViewTag(viewTag: string): void;
		destroy(): void;
	};
	applyLayout: (layout: Layout) => Promise<void>;
	applyTabOrder?: (order: string[]) => void;
	loadLayout?: (request: LayoutRequest) => Promise<Layout>;
	getTabIds?: () => string[];
	hasOpenMenuForm?: () => boolean;
	subscribeMenuFormClose?: (onClose: () => void) => () => void;
	getBroadcastDelay?: () => number;
};

type ViewSyncParams = {
	entityTypeId: number;
	entityId: number;
	userId: number;
	editorGuid: string;
	tabManagerId: string;
	tabIds?: string[];
	view: ViewKey;
	viewPullTag: string;
	menuBarId: string;
	stagesKind: 'stageflow' | 'progressbar';
	progressBarId?: string;
	categoryChangerTarget: string;
};

type ViewKey = {
	configId: string;
	entityTypeId: number;
	categoryId: number;
	scope: string;
	userScopeId: number;
};

type SyncEditor = {
	eventsNamespace: string;
	setItemUpdateInterceptor(interceptor: (() => void) | null): void;
	reload(): void;
	isRequestRunning(): boolean;
	hasUnsavedChanges(): boolean;
	isOwnEventId(eventId: string): boolean;
	uploadersInProgress?: Set<string>;
};

type SyncNotification = {
	showChanged(actions: {
		onUpdate: () => void;
		onCancel: () => void;
	}): void;
	showLoadError(actions: {
		onRetry: () => void;
	}): void;
	showApplyError(): void;
	showAccessDenied(): void;
	hide(): void;
};

type Layout = {
	view: ViewKey;
	pullTag: string;
	editor?: EditorLayout;
	stages?: StageflowStages | ProgressbarStages;
	tabs?: TabsLayout;
	menubar?: Fragment;
};

type EditorLayout = {
	configId: string;
	entityData?: Record<string, unknown>;
	[key: string]: unknown;
};

type StageflowStages = {
	kind: 'stageflow';
	categoryId: number;
	categories: Object[];
	stages: Object[];
	currentStageId: string;
	isStageFlowActive: boolean;
};

type ProgressbarStages = {
	kind: 'progressbar';
	fragment: Fragment;
	categoryChanger: {
		categoryId: number;
		categories: Object[];
		labelTemplate: string | null;
	};
};

type Fragment = {
	id: string;
	html: string;
	assets?: FragmentAssets;
};

type FragmentAssets = {
	js?: string[];
	css?: string[];
	string?: string[];
};

type TabsLayout = {
	order: string[];
	context: {
		[tabId: string]: {
			url?: string;
		};
	};
};

type LayoutRequest = {
	entityTypeId: number;
	entityId: number;
	parts: LayoutPart[];
	tabIds?: string[];
	menuBarId?: string | null;
};

type LayoutPart = 'editor' | 'stages' | 'tabs' | 'menubar';

type ViewEventParams = {
	eventName: string;
	view: ViewKey;
	kind: ViewEventKind;
	targetUserId: number | null;
	eventId: string | null;
};

type ViewEventKind = 'layout' | 'assignment' | 'tabOrder';

type EntityData = Record<string, unknown>;

declare namespace BX.Crm.EntityDetails {
	class ViewSync extends ViewSyncCoordinator {
		static create(params: ViewSyncParams): ViewSync;
		destroy(): void;
	}

	class ViewSync {
		constructor(options: ViewSyncOptions);
		attachEditor(editor: SyncEditor): void;
		destroy(): void;
		onViewEvent(params: ViewEventParams): void;
		onItemUpdated(): void;
		onEditorEntityData(entityData: EntityData | null | undefined): void;
	}
}
