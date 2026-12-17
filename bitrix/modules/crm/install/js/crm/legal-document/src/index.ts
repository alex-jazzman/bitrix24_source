import { type BaseEvent, EventEmitter } from 'main.core.events';
import { Dom, Event, Loc, Type } from 'main.core';
import { BitrixVue, nextTick, reactive } from 'ui.vue3';
import { SidePanel } from 'main.sidepanel';

import { DocumentCard, type CardView } from './component/document-card';
import { Catalog, type CatalogFilters, type CatalogRow, type CatalogView } from './component/catalog';
import { UsageHistory, type UsageHistoryItem } from './component/usage-history';
import { FactCard } from './component/fact-card';
import { ExportDialog } from './component/export-dialog';
import { ExportDocuments } from './feature/export-documents';
import { confirmRevoke as requestRevocation } from './feature/revoke-fact';
import { RegistryService, type RegistryActions } from './infrastructure/service/registry-service';
import { VersionSelector, type VerifyVersion, type VersionChoice } from './component/version-selector';
import { CatalogState, type CatalogSnapshot } from './model/catalog-state';
import {
	CatalogService,
	type AjaxClient,
	type CatalogActions,
	type CardSaveRequest,
} from './service/catalog-service';
import { VersionSelectionService } from './service/version-selection-service';
import {
	type CardSaveResult,
	type ContractResponse,
	type DocumentSavedEvent,
	type Selection,
	type RegistryDetail,
} from './types/contracts';

export const DOCUMENT_SAVED_EVENT = 'crm:legalDocument:documentSaved';

function getEventEmitter(): typeof EventEmitter
{
	try
	{
		const topWindow = window.top as (Window & {
			BX?: { Event?: { EventEmitter?: typeof EventEmitter } };
		}) | null;

		return topWindow?.BX?.Event?.EventEmitter ?? EventEmitter;
	}
	catch
	{
		return EventEmitter;
	}
}

export type CardOpenOptions = {
	documentId?: number;
	versionId?: number;
	formId?: number;
};

export type SelectionOptions = {
	formId: number;
	expectedSourceRevision: number | null;
};

type VersionCandidate = {
	documentId?: unknown;
	versionId?: unknown;
	status?: unknown;
	agreementId?: unknown;
};

export type LegalDocumentOptions = {
	catalogUrl: string;
	cardUrl: string;
	openSlider: (url: string) => void;
	chooseVersion?: (options: SelectionOptions) => Promise<VersionCandidate | null>;
};

export type CardMountOptions = {
	actions?: CatalogActions;
	client?: AjaxClient;
	closeSlider?: () => void;
	onSaved?: (event: DocumentSavedEvent) => void;
	onPublish?: () => void;
	onArchiveVersion?: () => void;
	onNewDraft?: () => void;
	onOpenVersion?: (versionId: number) => void;
};

export type CatalogMountOptions = {
	actions?: CatalogActions;
	client?: AjaxClient;
	load?: (filters: CatalogFilters, cursor: number | null) => Promise<ContractResponse<CatalogRow[]>>;
	openCard: (options?: CardOpenOptions) => void;
	onSelect?: (selection: Selection) => void;
	export?: { trigger: HTMLElement; fields: Record<string, string> };
};

export type VersionSelectorMountOptions = {
	choices: VersionChoice[];
	expectedSourceRevision: number | null;
	verify?: VerifyVersion;
	verifyAction?: string;
	client?: AjaxClient;
	onSelected: (selection: Selection) => void;
	onReload?: () => void;
	openCard?: (options: CardOpenOptions) => void;
	cardUrl?: string | null;
	searchQuery?: string;
	nextCursor?: number | null;
	onSearch?: (query: string) => void;
	onNextPage?: () => void;
	history?: UsageHistoryItem[];
};

function refreshRegistryGrid(): void
{
	for (const host of new Set([window, window.top]))
	{
		try
		{
			const runtime = host as (Window & {
				BX?: { Main?: { gridManager?: {
					getInstanceById(id: string): { reloadTable(): void } | null;
				} } };
			}) | null;
			runtime?.BX?.Main?.gridManager?.getInstanceById('CRM_LEGAL_DOCUMENT_REGISTRY')?.reloadTable();
		}
		catch
		{
			continue;
		}
	}
}

function createCatalogLoader(options: CatalogMountOptions): NonNullable<CatalogMountOptions['load']>
{
	if (options.load)
	{
		return options.load;
	}

	const service = options.actions ? new CatalogService(options.actions, options.client) : null;

	return service
		? async (filters, cursor) => service.list(filters, cursor) as unknown as ContractResponse<CatalogRow[]>
		: async () => {
			throw new Error(Loc.getMessage('CRM_LEGAL_DOCUMENT_CATALOG_UNAVAILABLE') || 'Catalog unavailable');
		};
}

function createCatalogView(): CatalogView
{
	return reactive<CatalogView>({
		rows: [],
		nextCursor: null,
		filters: { name: '', id: '', responsible: '', tags: '' },
		loading: false,
		error: null,
	});
}

function catalogPage(
	currentRows: CatalogRow[],
	response: ContractResponse<CatalogRow[]>,
	cursor: number | null,
): Pick<CatalogView, 'rows' | 'nextCursor'>
{
	if (response.errors.length > 0 || !Array.isArray(response.data))
	{
		throw new Error(response.errors[0]?.message || 'Invalid catalog response');
	}

	return {
		rows: cursor === null ? response.data : [...currentRows, ...response.data],
		nextCursor: response.nextCursor ?? null,
	};
}

function mountCatalogExport(
	container: HTMLElement,
	view: CatalogView,
	checked: { ids: number[] },
	options: NonNullable<CatalogMountOptions['export']>,
): { refresh(): void; destroy(): void }
{
	let dialog: ExportDialog | null = null;
	let destroyed = false;
	let initialized = false;
	const selectedIds = (): number[] => [...new Set(checked.ids)].filter((id) => Number.isSafeInteger(id)
		&& id > 0 && id <= 2_147_483_647 && view.rows.some((row) => row.documentId === id));
	const visibleFields = (): string[] => [...container.querySelectorAll<HTMLElement>('thead [data-export-field]')]
		.filter((node) => !node.hidden && node.getClientRects().length > 0
			&& getComputedStyle(node).visibility !== 'hidden')
		.map((node) => node.dataset.exportField ?? '')
		.filter((field) => Object.hasOwn(options.fields, field));
	const scenario = new ExportDocuments({
		list: 'catalog',
		scope: 'filter',
		filters: { ...view.filters },
		selectedIds: [],
		fieldMode: 'visible',
		fields: visibleFields(),
		format: 'csv',
		order: { id: 'ASC' },
	}, () => {
		if (destroyed)
		{
			return;
		}

		if (scenario.view.error && !dialog)
		{
			show();
		}
		dialog?.update(scenario.view);
		if (scenario.view.progress)
		{
			dialog = null;
		}
	});
	const currentSettings = (): typeof scenario.settings => ({
		...scenario.settings,
		filters: { ...view.filters },
		selectedIds: selectedIds(),
		fields: scenario.settings.fieldMode === 'all' ? []
			: (scenario.settings.fieldMode === 'visible' ? visibleFields() : scenario.manualFields),
	});
	const refresh = (): void => {
		if (!destroyed && dialog && !scenario.view.progress && !(scenario.view.busy && scenario.view.count !== null))
		{
			void scenario.preview(currentSettings());
		}
	};

	const show = (): void => {
		dialog?.destroy();
		dialog = new ExportDialog({
			trigger: options.trigger,
			fields: options.fields,
			selected: selectedIds().length > 0,
			scenario,
			change: (choices) => {
				if (choices.fieldMode === 'manual')
				{
					scenario.manualFields = choices.fields;
				}
				scenario.settings = { ...scenario.settings, ...choices };
				void scenario.preview(currentSettings());
			},
		});
		dialog.show();
	};

	const open = (): void => {
		if (scenario.view.progress)
		{
			scenario.showProgress();

			return;
		}
		scenario.settings = currentSettings();
		if (!initialized)
		{
			scenario.manualFields = [...scenario.settings.fields];
			initialized = true;
		}
		show();
		void scenario.preview();
	};
	Event.bind(options.trigger, 'click', open);

	return {
		refresh,
		destroy: () => {
			destroyed = true;
			Event.unbind(options.trigger, 'click', open);
			dialog?.destroy();
			scenario.destroy();
		},
	};
}

function subscribeCatalogLifecycle(refresh: () => Promise<void>, unmount: () => void): () => void
{
	const emitter = getEventEmitter();
	const slider = SidePanel.Instance.getSliderByWindow(window);
	const savedListener = (): void => {
		void refresh();
	};

	const handlePageHide = (event: PageTransitionEvent): void => {
		if (!event.persisted)
		{
			unmount();
		}
	};
	emitter.subscribe(DOCUMENT_SAVED_EVENT, savedListener);
	Event.bind(window, 'pagehide', handlePageHide);
	if (slider)
	{
		EventEmitter.subscribe(slider, 'SidePanel.Slider:onDestroy', unmount);
	}

	return () => {
		emitter.unsubscribe(DOCUMENT_SAVED_EVENT, savedListener);
		Event.unbind(window, 'pagehide', handlePageHide);
		if (slider)
		{
			EventEmitter.unsubscribe(slider, 'SidePanel.Slider:onDestroy', unmount);
		}
	};
}

function createCardState(view: CardView): CatalogState
{
	const state = new CatalogState();
	if (view.snapshot.documentId && view.snapshot.revision !== null)
	{
		state.applyLoad(state.beginLoad(), {
			data: {
				documentId: view.snapshot.documentId,
				versionId: view.snapshot.versionId,
				revision: view.snapshot.revision,
				draft: view.snapshot.draft,
			},
			errors: [],
		});
	}
	else
	{
		for (const [field, value] of Object.entries(view.snapshot.draft))
		{
			state.setDraftField(field, value);
		}
	}

	return state;
}

async function refreshSystemFields(
	service: CatalogService,
	state: CatalogState,
	documentId: number,
	versionId: number,
): Promise<CatalogSnapshot | null>
{
	const response = await service.get(documentId, versionId);
	if (!response.data || response.data.versionId !== versionId || state.snapshot.versionId !== versionId)
	{
		return null;
	}

	for (const key of ['versionNumber', 'currentVersionId'])
	{
		if (key in response.data.draft)
		{
			state.setDraftField(key, response.data.draft[key]);
		}
	}

	return state.snapshot;
}

type CardSaveCompletion = {
	service: CatalogService;
	state: CatalogState;
	cardView: CardView;
	options: CardMountOptions;
	saved: CardSaveResult;
	isNew: boolean;
	isFirstDraft: boolean;
	isMounted: () => boolean;
};

async function finishCardSave(input: CardSaveCompletion): Promise<void>
{
	const { service, state, cardView, options, saved, isNew, isFirstDraft, isMounted } = input;
	LegalDocument.emitDocumentSaved(saved);
	if (!isMounted() || state.snapshot.documentId !== saved.documentId
		|| state.snapshot.versionId !== saved.versionId || state.snapshot.revision !== saved.revision)
	{
		return;
	}
	state.setDraftField('documentId', saved.documentId);
	state.setDraftField('versionId', saved.versionId);
	if (isFirstDraft)
	{
		cardView.status = 'draft';
		cardView.capabilities.canPublish = cardView.capabilities.canEdit;
	}
	cardView.message = Loc.getMessage(isNew ? 'CRM_LEGAL_DOCUMENT_CREATED' : 'CRM_LEGAL_DOCUMENT_SAVED') ?? null;
	options.onSaved?.(saved);
	cardView.snapshot = state.snapshot;
	if (!isMounted())
	{
		return;
	}
	const refreshed = await refreshSystemFields(service, state, saved.documentId, saved.versionId).catch(() => null);
	if (refreshed && isMounted() && state.snapshot.documentId === saved.documentId
		&& state.snapshot.versionId === saved.versionId)
	{
		cardView.snapshot = refreshed;
	}
}

type RegistryExportOptions = {
	gridId: string;
	filters: Record<string, unknown>;
	fields: Record<string, string>;
	columns: Record<string, string>;
};

type RegistryGrid = {
	getRows(): { getSelectedIds(): Array<string | number> };
	getContainer(): HTMLElement;
	getScrollContainer(): HTMLElement | null;
};

function registryExportGrid(gridId: string): RegistryGrid | null
{
	const runtime = window as Window & { BX?: { Main?: { gridManager?: {
				getInstanceById(id: string): RegistryGrid | null;
	} } } };

	return runtime.BX?.Main?.gridManager?.getInstanceById(gridId) ?? null;
}

function registryExportSelected(gridId: string): number[]
{
	return (registryExportGrid(gridId)?.getRows().getSelectedIds() ?? [])
		.map(Number).filter((id) => Number.isSafeInteger(id) && id > 0 && id <= 2_147_483_647);
}

function registryExportVisible(options: RegistryExportOptions): string[]
{
	const headers = registryExportGrid(options.gridId)?.getContainer()
		.querySelectorAll<HTMLElement>('.main-grid-cell-head[data-name]');
	const names = [...(headers ?? [])].filter((node) => !node.hidden && node.getClientRects().length > 0)
		.map((node) => options.columns[node.dataset.name ?? '']).filter(Boolean);

	return names.length > 0 ? names : Object.values(options.columns);
}

function registryExportFilters(value: unknown): Record<string, unknown> | null
{
	if (!Type.isPlainObject(value))
	{
		return null;
	}
	const keys = new Set(['subjectId', 'documentId', 'versionId', 'formId', 'status', 'context', 'dateFrom', 'dateTo']);
	if (Object.entries(value).some(([key, entry]) => !keys.has(key)
		|| (!Type.isString(entry) && !Number.isSafeInteger(entry))))
	{
		return null;
	}

	return { ...value };
}

function registryExportAppliedFilters(gridId: string): Record<string, unknown> | null
{
	const marker = registryExportGrid(gridId)?.getContainer()
		.querySelector<HTMLElement>('[data-crm-legal-registry-export-filters]');
	try
	{
		return registryExportFilters(JSON.parse(marker?.dataset.crmLegalRegistryExportFilters ?? 'null'));
	}
	catch
	{
		return null;
	}
}

type RegistryExportScope = {
	ready(): Promise<Record<string, unknown> | null>;
	refresh(): void;
	destroy(): void;
};

function observeRegistryExportScope(options: RegistryExportOptions, onApply: () => void): RegistryExportScope
{
	let filters = registryExportAppliedFilters(options.gridId) ?? registryExportFilters(options.filters);
	let pending: Promise<boolean> | null = null;
	let disposed = false;
	const refresh = (): void => {
		filters = registryExportAppliedFilters(options.gridId);
	};

	const updated = (grid: RegistryGrid): void => {
		if (grid === registryExportGrid(options.gridId))
		{
			refresh();
			onApply();
		}
	};

	const beforeApply = (id: string, params: unknown, filter: unknown, promise: PromiseLike<unknown>): void => {
		if (id === options.gridId)
		{
			pending = Promise.resolve(promise).then(() => {
				if (!disposed)
				{
					refresh();
				}

				return true;
			}, () => false);
			onApply();
		}
	};

	const ready = (): Promise<Record<string, unknown> | null> => {
		const current = pending;

		return (current ?? Promise.resolve(true)).then((success) => {
			return current === pending ? (success && !disposed ? filters : null) : ready();
		});
	};
	EventEmitter.subscribe('BX.Main.Filter:beforeApply', beforeApply, { compatMode: true });
	EventEmitter.subscribe('Grid::updated', updated, { compatMode: true });

	return {
		ready,
		refresh,
		destroy: () => {
			disposed = true;
			EventEmitter.unsubscribe('BX.Main.Filter:beforeApply', beforeApply, { compatMode: true });
			EventEmitter.unsubscribe('Grid::updated', updated, { compatMode: true });
		},
	};
}

type RegistryExportContext = {
	trigger: HTMLElement;
	options: RegistryExportOptions;
	dialog: ExportDialog | null;
	scenario: ExportDocuments;
	scope: RegistryExportScope;
	generation: number;
	disposed: boolean;
};

async function previewRegistryExport(
	context: RegistryExportContext,
	settings = context.scenario.settings,
	opening = false,
): Promise<void>
{
	const generation = ++context.generation;
	const filters = await context.scope.ready();
	if (context.disposed || generation !== context.generation)
	{
		return;
	}

	if (filters === null)
	{
		context.scenario.close();
		context.dialog?.destroy();
		context.dialog = null;

		return;
	}
	context.scenario.settings = { ...settings, filters: { ...filters } };
	if (opening)
	{
		showRegistryExport(context);
	}
	await context.scenario.preview();
}

function showRegistryExport(context: RegistryExportContext): void
{
	const { scenario, options, trigger, dialog } = context;
	dialog?.destroy();
	const nextDialog = new ExportDialog({
		trigger,
		fields: options.fields,
		selected: registryExportSelected(options.gridId).length > 0,
		scenario,
		change: (choices) => {
			const { options: currentOptions } = context;
			if (choices.fieldMode === 'manual')
			{
				scenario.manualFields = choices.fields;
			}
			void previewRegistryExport(context, {
				...scenario.settings,
				...choices,
				selectedIds: registryExportSelected(currentOptions.gridId),
				fields: choices.fieldMode === 'all' ? []
					: (choices.fieldMode === 'visible' ? registryExportVisible(currentOptions) : choices.fields),
			});
		},
	});
	context.dialog = nextDialog;
	nextDialog.show();
}

type RegistryExportRecord = {
	update(trigger: HTMLElement, options: RegistryExportOptions): void;
};

const registryExports = new Map<string, RegistryExportRecord>();
const accessibleRegistryGrids = new Set<string>();

export class LegalDocument
{
	#options: LegalDocumentOptions;

	constructor(options: LegalDocumentOptions)
	{
		this.#options = options;
	}

	static initRegistryAccessibility(gridId: string): void
	{
		const focusScrollContainer = (): void => {
			const filter = document.getElementById(`${gridId}_search_container`);
			if (filter)
			{
				Dom.addClass(filter, 'crm-legal-document-registry-filter');
			}

			const container = registryExportGrid(gridId)?.getScrollContainer();
			if (container && !container.hasAttribute('tabindex'))
			{
				container.setAttribute('tabindex', '0');
			}
		};
		focusScrollContainer();
		if (accessibleRegistryGrids.has(gridId))
		{
			return;
		}

		const updated = (grid: RegistryGrid): void => {
			if (grid === registryExportGrid(gridId))
			{
				focusScrollContainer();
			}
		};

		const cleanup = (): void => {
			EventEmitter.unsubscribe('Grid::updated', updated, { compatMode: true });
			Event.unbind(window, 'pagehide', cleanup);
			accessibleRegistryGrids.delete(gridId);
		};
		EventEmitter.subscribe('Grid::updated', updated, { compatMode: true });
		Event.bind(window, 'pagehide', cleanup);
		accessibleRegistryGrids.add(gridId);
	}

	static mountRegistryExport(trigger: HTMLElement, options: RegistryExportOptions): void
	{
		const mounted = registryExports.get(options.gridId);
		if (mounted)
		{
			mounted.update(trigger, options);

			return;
		}
		const scenario = new ExportDocuments({
			list: 'registry',
			scope: 'filter',
			filters: options.filters,
			selectedIds: [],
			fieldMode: 'visible',
			fields: registryExportVisible(options),
			format: 'csv',
			order: { id: 'ASC' },
		}, () => {
			if (scenario.view.error && !context.dialog)
			{
				showRegistryExport(context);
			}
			context.dialog?.update(scenario.view);
			if (scenario.view.progress)
			{
				context.dialog = null;
			}
		});
		const scope = observeRegistryExportScope(options, () => {
			if (context.dialog && !scenario.view.progress)
			{
				scenario.close();
				scenario.view = { ...scenario.view, count: null, busy: true, error: false };
				context.dialog.update(scenario.view);
				void previewRegistryExport(context);
			}
		});
		const context: RegistryExportContext = {
			trigger, options, dialog: null, scenario, scope, generation: 0, disposed: false,
		};
		const open = (): void => {
			if (scenario.view.progress)
			{
				scenario.showProgress();

				return;
			}
			const ids = registryExportSelected(context.options.gridId);
			scenario.settings = {
				...scenario.settings,
				selectedIds: ids,
				scope: scenario.settings.scope === 'selected' && ids.length === 0 ? 'filter' : scenario.settings.scope,
				fields: scenario.settings.fieldMode === 'visible'
					? registryExportVisible(context.options) : scenario.settings.fields,
			};
			void previewRegistryExport(context, scenario.settings, true);
		};
		Event.bind(context.trigger, 'click', open);
		const cleanup = (): void => {
			context.disposed = true;
			context.generation++;
			scope.destroy();
			Event.unbind(context.trigger, 'click', open);
			Event.unbind(window, 'pagehide', cleanup);
			context.dialog?.destroy();
			scenario.destroy();
			registryExports.delete(options.gridId);
		};
		Event.bind(window, 'pagehide', cleanup);
		registryExports.set(options.gridId, {
			update: (nextTrigger, nextOptions) => {
				Event.unbind(context.trigger, 'click', open);
				context.trigger = nextTrigger;
				context.options = nextOptions;
				scope.refresh();
				context.dialog?.setTrigger(context.trigger);
				Event.bind(context.trigger, 'click', open);
			},
		});
	}

	static saveCard(actions: CatalogActions, request: CardSaveRequest, client?: AjaxClient)
		: Promise<ContractResponse<CardSaveResult>>
	{
		return new CatalogService(actions, client).save(request);
	}

	static publishCard(
		actions: CatalogActions,
		documentId: number,
		versionId: number,
		expectedRevision: number,
		client?: AjaxClient,
	): Promise<ContractResponse<CardSaveResult>>
	{
		return new CatalogService(actions, client).publish(documentId, versionId, expectedRevision);
	}

	static archiveVersion(
		actions: CatalogActions,
		documentId: number,
		versionId: number,
		expectedRevision: number,
		client?: AjaxClient,
	): Promise<ContractResponse<CardSaveResult>>
	{
		return new CatalogService(actions, client).archiveVersion(documentId, versionId, expectedRevision);
	}

	static createDraft(
		actions: CatalogActions,
		documentId: number,
		sourceVersionId: number,
		client?: AjaxClient,
	): Promise<ContractResponse<CardSaveResult>>
	{
		return new CatalogService(actions, client).createDraft(documentId, sourceVersionId);
	}

	static mountCatalog(
		container: HTMLElement,
		options: CatalogMountOptions,
	): { unmount(): void; refresh(): Promise<void>; ready: Promise<void> }
	{
		const load = createCatalogLoader(options);
		const view = createCatalogView();
		const checked = reactive<{ ids: number[] }>({ ids: [] });
		const catalogExport = options.export ? mountCatalogExport(container, view, checked, options.export) : null;
		let generation = 0;
		let unmounted = false;
		const loadPage = async (cursor: number | null): Promise<void> => {
			if (unmounted)
			{
				return;
			}

			const current = ++generation;
			view.loading = true;
			view.error = null;
			try
			{
				const response = await load({ ...view.filters }, cursor);
				if (unmounted || current !== generation)
				{
					return;
				}

				Object.assign(view, catalogPage(view.rows, response, cursor));
				const retained = checked.ids.filter((id) => view.rows.some((row) => row.documentId === id));
				checked.ids.splice(0, checked.ids.length, ...retained);
				await nextTick();
				if (!unmounted && current === generation)
				{
					catalogExport?.refresh();
				}
			}
			catch (error)
			{
				if (!unmounted && current === generation)
				{
					view.error = error instanceof Error ? error.message : String(error);
				}
			}
			finally
			{
				if (!unmounted && current === generation)
				{
					view.loading = false;
				}
			}
		};
		const refresh = (): Promise<void> => loadPage(null);

		const unmount = (): void => {
			if (!unmounted)
			{
				unmounted = true;
				generation++;
				catalogExport?.destroy();
				cleanupLifecycle();

				app.unmount();
			}
		};
		const app = BitrixVue.createApp(Catalog, {
			view,
			exportEnabled: Boolean(options.export),
			checkedDocumentIds: checked.ids,
			onCheckedDocumentIds: (ids: number[]) => {
				checked.ids.splice(0, checked.ids.length, ...ids);
				catalogExport?.refresh();
			},
			onSearch: (filters: CatalogFilters) => {
				view.filters = filters;
				catalogExport?.refresh();
				void refresh();
			},
			onNextPage: () => {
				if (view.nextCursor !== null && !view.loading)
				{
					void loadPage(view.nextCursor);
				}
			},
			onCreate: () => options.openCard(),
			onEdit: (documentId: number) => options.openCard({ documentId }),
			onRetry: () => {
				void refresh();
			},
		});
		app.mount(container);
		const cleanupLifecycle = subscribeCatalogLifecycle(refresh, unmount);

		return {
			ready: refresh(),
			refresh,
			unmount,
		};
	}

	static mountVersionSelector(
		container: HTMLElement,
		options: VersionSelectorMountOptions,
	): { unmount(): void }
	{
		const service = options.verifyAction
			? new VersionSelectionService(options.verifyAction, options.client)
			: null;
		const verify: VerifyVersion = options.verify ?? (
			service
				? (choice, revision) => service.verify(choice, revision)
				: async () => null
		);
		const app = BitrixVue.createApp({
			components: { VersionSelector, UsageHistory },
			setup(): Object
			{
				return { options, verify };
			},
			template: `
				<VersionSelector :choices="options.choices"
					:search-enabled="Boolean(options.onSearch)" :search-query="options.searchQuery ?? ''"
					:next-cursor="options.nextCursor ?? null" @search="options.onSearch?.($event)"
					@next-page="options.onNextPage?.()"
					:expected-source-revision="options.expectedSourceRevision" :verify="verify"
					@selected="options.onSelected" @reload="options.onReload?.()"
					@open-document="options.openCard?.($event)" />
				<UsageHistory v-if="options.history" :items="options.history"
					:card-url="options.cardUrl" :open-card="options.openCard" />
			`,
		});
		app.mount(container);

		return { unmount: () => app.unmount() };
	}

	static mountUsage(
		container: HTMLElement,
		options: {
			items: UsageHistoryItem[];
			cardUrl?: string | null;
			nextCursor?: number | null;
			onNextPage?: () => void;
		},
	): { unmount(): void }
	{
		const app = BitrixVue.createApp(UsageHistory, {
			items: options.items,
			cardUrl: options.cardUrl,
			nextCursor: options.nextCursor ?? null,
			onNextPage: options.onNextPage,
		});
		app.mount(container);

		return { unmount: () => app.unmount() };
	}

	static mountFact(
		container: HTMLElement,
		options: { record: RegistryDetail; onRevoke?: () => Promise<void> },
	): { unmount(): void; update(record: RegistryDetail | null, message: string): void }
	{
		const view = reactive<{ record: RegistryDetail | null; busy: boolean; message: string }>({
			record: options.record,
			busy: false,
			message: '',
		});
		let unmounted = false;
		const app = BitrixVue.createApp({
			components: { FactCard },
			setup(): Object
			{
				return {
					view,
					resultLabel: Loc.getMessage('CRM_LEGAL_DOCUMENT_FACT_ARIA_REVOKE_RESULT') ?? '',
					onRevoke: async () => {
						if (view.busy || !view.record?.canRevoke || !options.onRevoke)
						{
							return;
						}
						const initiator = document.activeElement as HTMLElement | null;
						view.busy = true;
						view.message = '';
						try
						{
							await options.onRevoke();
						}
						finally
						{
							view.busy = false;
							await nextTick();
							if (!unmounted && initiator?.isConnected)
							{
								initiator.focus();
							}
							else if (!unmounted)
							{
								container.setAttribute('tabindex', '-1');
								container.focus();
							}
						}
					},
				};
			},
			template: `
				<div role="status" aria-live="polite" :aria-label="resultLabel">{{ view.message }}</div>
				<FactCard v-if="view.record" :record="view.record" :busy="view.busy" @revoke="onRevoke" />
			`,
		});
		app.mount(container);

		return {
			unmount: () => {
				unmounted = true;
				app.unmount();
			},
			update: (record, message) => {
				if (!unmounted)
				{
					view.record = record;
					view.message = message;
				}
			},
		};
	}

	static async loadFact(
		container: HTMLElement,
		options: { factId: number; actions: RegistryActions; client?: AjaxClient; onChanged?: () => void },
	): Promise<{ unmount(): void }>
	{
		if (!Number.isSafeInteger(options.factId) || options.factId <= 0 || options.factId > 2_147_483_647)
		{
			throw new TypeError('Invalid factId');
		}

		const service = new RegistryService(options.actions, options.client);
		const response = await service.get(options.factId);
		if (response.errors.length > 0 || !response.data || response.data.id !== options.factId)
		{
			throw new Error('Legal registry fact unavailable');
		}

		const mounted = LegalDocument.mountFact(container, {
			record: response.data,
			onRevoke: () => requestRevocation(options.factId, service, (record, message) => {
				mounted.update(record, message);
				try
				{
					(options.onChanged ?? refreshRegistryGrid)();
				}
				catch
				{
					// A host refresh failure must not replace the command result.
				}
			}),
		});

		return mounted;
	}

	static mountCard(container: HTMLElement, view: CardView, options: CardMountOptions = {}): { unmount(): void }
	{
		const previousFocus = document.activeElement as HTMLElement | null;
		const state = createCardState(view);

		const cardView = reactive({ ...view, snapshot: state.snapshot });
		const service = options.actions ? new CatalogService(options.actions, options.client) : null;
		let unmounted = false;
		const unmount = (): void => {
			if (!unmounted)
			{
				app.unmount();
				unmounted = true;
			}
		};
		const app = BitrixVue.createApp(DocumentCard, {
			view: cardView,
			onChange: ({ field, value }: { field: string; value: unknown }) => {
				state.setDraftField(field, value);
				cardView.snapshot = state.snapshot;
			},
			onSave: async () => {
				if (!service)
				{
					return;
				}

				const isNew = state.snapshot.documentId === null;
				const isFirstDraft = state.snapshot.versionId === null;
				const { generation, request } = state.beginSave();
				cardView.snapshot = state.snapshot;
				try
				{
					const editableDraft = Object.fromEntries(Object.entries(request.draft).filter(
						([field]) => Boolean(cardView.schema[field]) && !cardView.schema[field].readonly,
					));
					const response = await service.save({ ...request, draft: editableDraft });
					if (!unmounted)
					{
						state.applySave(generation, response);
					}

					if (response.data && response.errors.length === 0)
					{
						await finishCardSave({
							service,
							state,
							cardView,
							options,
							saved: response.data,
							isNew,
							isFirstDraft,
							isMounted: () => !unmounted,
						});
					}
				}
				catch (error)
				{
					state.fail(generation, error);
				}

				if (!unmounted)
				{
					cardView.snapshot = state.snapshot;
				}
			},
			onReload: async () => {
				const documentId = state.snapshot.documentId;
				const versionId = state.snapshot.versionId;
				if (!service || documentId === null)
				{
					return;
				}

				const generation = state.beginLoad();
				cardView.snapshot = state.snapshot;
				try
				{
					const response = await service.get(documentId, versionId);
					const draft = state.snapshot.draft;
					state.applyLoad(generation, response);
					for (const [field, value] of Object.entries(draft))
					{
						state.setDraftField(field, value);
					}
				}
				catch (error)
				{
					state.fail(generation, error);
				}

				cardView.snapshot = state.snapshot;
			},
			onPublish: options.onPublish,
			onArchiveVersion: options.onArchiveVersion,
			onNewDraft: options.onNewDraft,
			onOpenVersion: options.onOpenVersion,
			onClose: () => {
				unmount();
				options.closeSlider?.();
				previousFocus?.focus();
			},
		});
		app.mount(container);

		return { unmount };
	}

	static emitDocumentSaved(event: DocumentSavedEvent): void
	{
		const { documentId, versionId, revision } = event;
		if (![documentId, versionId, revision].every((id) => Number.isSafeInteger(id)))
		{
			throw new TypeError('Invalid document saved event');
		}

		getEventEmitter().emit(DOCUMENT_SAVED_EVENT, { documentId, versionId, revision });
	}

	openCatalog(): void
	{
		this.#options.openSlider(this.#options.catalogUrl);
	}

	openCard(options: CardOpenOptions = {}): void
	{
		const url = new URL(this.#options.cardUrl, window.location.origin);
		for (const key of ['documentId', 'versionId', 'formId'] as const)
		{
			const value = options[key];
			if (value !== undefined)
			{
				if (!Number.isSafeInteger(value) || value <= 0)
				{
					throw new TypeError(`Invalid ${key}`);
				}

				url.searchParams.set(key, String(value));
			}
		}

		this.#options.openSlider(url.toString());
	}

	async selectVersion(options: SelectionOptions): Promise<Selection | null>
	{
		if (!Number.isSafeInteger(options.formId) || options.formId <= 0)
		{
			throw new TypeError('Invalid formId');
		}

		if (
			options.expectedSourceRevision !== null
			&& (!Number.isSafeInteger(options.expectedSourceRevision) || options.expectedSourceRevision < 0)
		)
		{
			throw new TypeError('Invalid expectedSourceRevision');
		}

		const candidate = await this.#options.chooseVersion?.(options) ?? null;
		if (
			candidate === null
			|| candidate.agreementId !== undefined
			|| !Number.isSafeInteger(candidate.documentId)
			|| Number(candidate.documentId) <= 0
			|| !Number.isSafeInteger(candidate.versionId)
			|| Number(candidate.versionId) <= 0
			|| candidate.status !== 'published'
		)
		{
			return null;
		}

		return {
			documentId: Number(candidate.documentId),
			versionId: Number(candidate.versionId),
			expectedSourceRevision: options.expectedSourceRevision,
		};
	}

	onDocumentSaved(handler: (event: DocumentSavedEvent) => void): () => void
	{
		const emitter = getEventEmitter();
		const listener = (event: BaseEvent<DocumentSavedEvent>) => {
			const data = event.getData();
			if (data !== null)
			{
				handler(data);
			}
		};
		emitter.subscribe(DOCUMENT_SAVED_EVENT, listener);

		return () => emitter.unsubscribe(DOCUMENT_SAVED_EVENT, listener);
	}

	notifyDocumentSaved(event: DocumentSavedEvent): void
	{
		LegalDocument.emitDocumentSaved(event);
	}
}

export type { DocumentSavedEvent, Selection } from './types/contracts';
export { RegistryService, type RegistryActions } from './infrastructure/service/registry-service';
export type {
	RegistryStatus,
	RegistryFilters,
	RegistryRow,
	RegistryDetail,
	RegistryListResponse,
} from './types/contracts';
