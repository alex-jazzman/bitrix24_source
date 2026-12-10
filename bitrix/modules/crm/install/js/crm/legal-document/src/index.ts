import { type BaseEvent, EventEmitter } from 'main.core.events';
import { Event, Loc } from 'main.core';
import { BitrixVue, reactive } from 'ui.vue3';
import { SidePanel } from 'main.sidepanel';

import { DocumentCard, type CardView } from './component/document-card';
import { Catalog, type CatalogFilters, type CatalogRow, type CatalogView } from './component/catalog';
import { UsageHistory, type UsageHistoryItem } from './component/usage-history';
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
	searchQuery?: string;
	nextCursor?: number | null;
	onSearch?: (query: string) => void;
	onNextPage?: () => void;
	history?: UsageHistoryItem[];
};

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

export class LegalDocument
{
	#options: LegalDocumentOptions;

	constructor(options: LegalDocumentOptions)
	{
		this.#options = options;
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
		const emitter = getEventEmitter();
		const slider = SidePanel.Instance.getSliderByWindow(window);
		const savedListener = (): void => {
			void refresh();
		};
		emitter.subscribe(DOCUMENT_SAVED_EVENT, savedListener);
		const handlePageHide = (event: PageTransitionEvent): void => {
			if (!event.persisted)
			{
				unmount();
			}
		};

		const unmount = (): void => {
			if (!unmounted)
			{
				unmounted = true;
				generation++;
				emitter.unsubscribe(DOCUMENT_SAVED_EVENT, savedListener);
				Event.unbind(window, 'pagehide', handlePageHide);
				if (slider)
				{
					EventEmitter.unsubscribe(slider, 'SidePanel.Slider:onDestroy', unmount);
				}

				app.unmount();
			}
		};
		Event.bind(window, 'pagehide', handlePageHide);
		if (slider)
		{
			EventEmitter.subscribe(slider, 'SidePanel.Slider:onDestroy', unmount);
		}
		const app = BitrixVue.createApp(Catalog, {
			view,
			onSearch: (filters: CatalogFilters) => {
				view.filters = filters;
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
				<UsageHistory v-if="options.history" :items="options.history" />
			`,
		});
		app.mount(container);

		return { unmount: () => app.unmount() };
	}

	static mountUsage(
		container: HTMLElement,
		options: { items: UsageHistoryItem[]; nextCursor?: number | null; onNextPage?: () => void },
	): { unmount(): void }
	{
		const app = BitrixVue.createApp(UsageHistory, {
			items: options.items,
			nextCursor: options.nextCursor ?? null,
			onNextPage: options.onNextPage,
		});
		app.mount(container);

		return { unmount: () => app.unmount() };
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
