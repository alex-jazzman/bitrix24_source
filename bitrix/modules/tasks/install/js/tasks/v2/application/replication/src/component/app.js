import { Dom, Event, Loc, Reflection, Runtime, Tag, Type } from 'main.core';
import { EventEmitter, type BaseEvent } from 'main.core.events';

import { BitrixVue, reactive, type VueCreateAppResult } from 'ui.vue3';
import { locMixin } from 'ui.vue3.mixins.loc-mixin';
import { NavigationPanel } from 'ui.navigationpanel';
import { Popup } from 'main.popup';
import { Lazyloadtotalcount } from 'main.pagination.lazyloadtotalcount';
import { FocusNavigator } from 'ui.a11y';
import { UI } from 'ui.notification';
import { Illustration, IllustrationName } from 'ui.system.illustration';

import { apiClient } from 'tasks.v2.lib.api-client';
import { Endpoint, TaskField } from 'tasks.v2.const';

import {
	ReplicationAgenda,
	AgendaScope,
	AgendaVariant,
	AgendaGrouping,
	AgendaGranularity,
	AgendaEffStatus,
	bucketKeyToRange,
} from 'tasks.v2.component.replication-agenda';

import { RuleFields } from './fields/rule-fields/rule-fields';
import { ScheduleFields } from './fields/schedule-fields/schedule-fields';
import { GridLoader, RequestError } from './grid-loader/grid-loader';
import { GraphSwitch } from './toolbar/graph-switch/graph-switch';
import { PeriodNavigation } from './toolbar/period-navigation/period-navigation';
import { RoleSelect } from './role-select/role-select';

import { isBucketEmpty } from '../lib/bucket';
import { buildGridDataRequest } from '../lib/grid-request';
import { ReplicationGridActions } from '../lib/grid-actions';
import { ScheduleStore } from '../lib/schedule-store';
import { Onboarding } from '../lib/onboarding';
import { Period, PeriodOrder, PeriodLocMessage } from '../lib/period';
import { RoleId } from '../lib/role';
import { ScheduleColumnsSetting } from '../lib/schedule-columns-setting';
import { createDefaultSectionSettings, sectionSettingsApi } from '../lib/section-settings-api.ts';
import { SectionSettingsMenu } from '../lib/section-settings-menu.ts';
import { ViewportFit } from '../lib/viewport-fit.ts';

import '../style.css';

const ReplicateStatus = Object.freeze({
	Active: 'active',
	Paused: 'paused',
	All: 'all',
});

// Activity values of the section filter - the client half of TasksReplicationComponent::getFilter().
// "All" is the empty value of the field: the section opens on active rules through the default
// preset, not through a preselected field value.
const FilterActivity = Object.freeze({
	Active: 'ACTIVE',
	Paused: 'PAUSED',
});

const SectionFilterFields = Object.freeze([
	'PRIORITY',
	'RESPONSIBLE_ID',
	'CREATED_BY',
	'GROUP_ID',
	'REPLICATE_TYPE',
	'ID',
	'AUDITOR',
	'ACCOMPLICE',
]);

const SectionFilterAdditionalKeys = Object.freeze([
	'ID_numsel',
	'ID_from',
	'ID_to',
]);

const IdSectionFilterFields = Object.freeze([
	'RESPONSIBLE_ID',
	'CREATED_BY',
	'GROUP_ID',
	'ID',
	'AUDITOR',
	'ACCOMPLICE',
]);

// Priority::AVERAGE and Priority::HIGH - the only priorities the section filter applies
const FilterPriorities = Object.freeze([1, 2]);

// cases of RegularityType
const FilterRegularityTypes = Object.freeze([0, 1, 2]);

// Bitrix\Main\UI\Filter\NumberType
const NumberFilterMode = Object.freeze({
	Single: 'exact',
	Range: 'range',
	More: 'more',
	Less: 'less',
});

// PHP (int) of a scalar wire value; null for a value the server skips as not scalar
function toFilterInteger(value): ?number
{
	if (Type.isNumber(value))
	{
		return Math.trunc(value);
	}

	return Type.isString(value) ? (Number.parseInt(value, 10) || 0) : null;
}

function toFilterValues(value): Array
{
	if (Type.isArray(value))
	{
		return value;
	}

	return Type.isPlainObject(value) ? Object.values(value) : [value];
}

function hasPositiveFilterId(value): boolean
{
	return toFilterValues(value).some((item) => toFilterInteger(item) > 0);
}

function hasIdNumberFilter(filter: Object): boolean
{
	const hasFrom = toFilterInteger(filter.ID_from) > 0;
	const hasTo = toFilterInteger(filter.ID_to) > 0;

	switch (filter.ID_numsel)
	{
		case NumberFilterMode.Single:
		case NumberFilterMode.Range:
			return hasFrom || hasTo;
		case NumberFilterMode.More:
			return hasFrom;
		case NumberFilterMode.Less:
			return hasTo;
		default:
			return false;
	}
}

// The client half of SectionListQuery::hasNarrowingFilter(): a value the row service skips narrows nothing
function hasNarrowingSectionFilter(filter: ?Object): boolean
{
	if (!Type.isPlainObject(filter))
	{
		return false;
	}

	return IdSectionFilterFields.some((field) => hasPositiveFilterId(filter[field]))
		|| toFilterValues(filter.PRIORITY).some((priority) => FilterPriorities.includes(toFilterInteger(priority)))
		|| toFilterValues(filter.REPLICATE_TYPE).some((type) => (
			type !== '' && FilterRegularityTypes.includes(toFilterInteger(type))
		))
		|| hasIdNumberFilter(filter)
	;
}

// dwell before a hovered cell opens its details: a cursor swept along the row
// leaves every cell earlier and opens nothing
const HoverShowDelay = 200;

// Own hook on every scale item of the DS panel: the section turns the items off itself,
// and an internal class of ui.navigationpanel is not a contract to select them by.
const PeriodItemRole = 'tasks-replication-period-item';

// Grid column of every sortable section sorting - the client half of ColumnSortMap.
// The native grid paints the header arrow with a CSS class and never sets aria-sort,
// so the announced sorting is written from the confirmed settings.
const SortColumnId = Object.freeze({
	name: 'NAME',
	assignee: 'ASSIGNEE',
	regularity: 'CONDITION',
	deadline: 'DEADLINE',
});

type HoverTarget = {
	templateId: number,
	range: { from: number, to: number },
	granularity: string,
};

// @vue/component
export const App = {
	name: 'ReplicationSection',
	components: {
		RuleFields,
		ScheduleFields,
		ReplicationAgenda,
		GridLoader,
		RequestError,
		GraphSwitch,
		PeriodNavigation,
	},
	props: {
		gridId: {
			type: String,
			required: true,
		},
		userId: {
			type: Number,
			default: 0,
		},
		rights: {
			type: Object,
			default: () => ({ canCreate: false }),
		},
		templateAddUrl: {
			type: String,
			default: '',
		},
		promos: {
			type: Array,
			default: () => [],
		},
		roleId: {
			type: String,
			default: RoleId.All,
		},
		replicateActive: {
			type: Boolean,
			default: true,
		},
		period: {
			type: String,
			default: Period.Week,
		},
		// personal state of the "Schedule graph" toggle, restored by the server
		scheduleEnabled: {
			type: Boolean,
			default: false,
		},
		tzOffset: {
			type: Number,
			default: 0,
		},
		periodPanelId: {
			type: String,
			default: '',
		},
		graphSwitchId: {
			type: String,
			default: '',
		},
		navPanelId: {
			type: String,
			default: '',
		},
		sectionSettings: {
			type: Object,
			default: () => createDefaultSectionSettings(),
		},
		settingsButtonId: {
			type: String,
			default: '',
		},
	},
	setup(): Object
	{
		return {
			AgendaScope,
			AgendaVariant,
			AgendaGrouping,
		};
	},
	data(): Object
	{
		return {
			filter: {},
			currentRoleId: this.roleId,
			currentPeriod: this.period,
			graphEnabled: this.scheduleEnabled,
			currentAnchorTs: Math.floor(Date.now() / 1000),
			currentPage: 1,
			// window metadata from the getGrid response (DTO-W1); null until the first response
			currentWindow: null,
			isLoading: true,
			hasGrid: false,
			gridLoadError: false,
			// "Schedule" panel - a toggle to the right of the table (in sync with the toolbar button)
			scheduleOpen: false,
			// agenda slice - refreshed from the regular filter on reload
			agendaRoleId: this.roleId,
			agendaReplicateStatus: this.replicateActive
				? ReplicateStatus.Active
				: ReplicateStatus.All,
			agendaReplicateActive: this.replicateActive,
			agendaSearch: '',
			// agenda panel status filter (funnel) - reset on every open
			agendaStatusFilter: AgendaEffStatus.All,
			// agenda panel period (from/to in the viewer's timezone) - a user-owned
			// "Schedule" filter; grid navigation does not touch it (independent tail, Q-2)
			agendaRange: { from: null, to: null },
			confirmedSectionSettings: this.sectionSettings,
		};
	},
	computed: {
		// Teleport target for the navigation panel - the below_pagetitle host (outside the Vue root), already in DOM by mount
		navTeleportTarget(): ?string
		{
			return this.navPanelId ? `#${this.navPanelId}` : null;
		},
		graphSwitchTeleportTarget(): ?string
		{
			return this.graphSwitchId ? `#${this.graphSwitchId}` : null;
		},
		schedulePanelId(): string
		{
			return `${this.gridId}-schedule-panel`;
		},
		// the narrowing StubService::resolve() treats as filtered: active and all rules restrict nothing
		agendaSliceFiltered(): boolean
		{
			return this.agendaSearch.trim() !== ''
				|| this.normalizeRoleId(this.agendaRoleId) !== RoleId.All
				|| this.agendaReplicateStatus === ReplicateStatus.Paused
				|| hasNarrowingSectionFilter(this.filter)
			;
		},
	},
	created(): void
	{
		this.dataRequestSeq = 0;
		this.sectionSettingsSaveQueue = Promise.resolve();
		this.sectionSettingsSaveRevision = 0;

		// class instance must stay non-reactive (private #fields break under Vue proxy)
		this.store = new ScheduleStore({
			period: this.currentPeriod,
			anchorTs: this.currentAnchorTs,
			tzOffset: this.tzOffset,
		});

		// hover popup (P3): one reusable instance per grid (Q-1). hoverProps is a shared
		// reactive object: changing templateId/range makes the popup re-request its data
		this.hoverPopup = null;
		this.hoverAgendaApp = null;
		this.hoverProps = reactive({
			templateId: null,
			range: { from: null, to: null },
			granularity: AgendaGranularity.Week,
			grouping: AgendaGrouping.Week,
		});
		this.hoverCell = null;
		this.hoverReturnFocus = null;
		// watches the popup content until the first agenda row can take the focus
		this.hoverContentObserver = null;
		// keeps the shown popup against its cell while the agenda content changes height
		this.hoverResizeObserver = null;
		this.hoverCloseTimer = null;
		// cell awaiting its deferred show - the popup is not bound to it yet
		this.hoverPendingCell = null;
		this.hoverOpenTimer = null;
		this.gridHoverHandlers = null;

		this.sectionSettingsMenu = new SectionSettingsMenu({
			buttonId: this.settingsButtonId,
			getSettings: () => this.confirmedSectionSettings,
			saveSettings: (settings: Object, changes: Object) => this.persistSectionSettings(changes),
			onSave: (draft: Object) => this.handleSectionSettingsSave(draft),
		});
		// "Total: Show count" in the grid panel - the anchor comes with the grid HTML
		// (TOTAL_ROWS_COUNT_HTML), the widget turns it into a link and asks the server for the count.
		this.totalCountWidget = new Lazyloadtotalcount();
		this.replicationSettingsApi = null;
		this.viewportFit = new ViewportFit(() => this.$el);
	},
	mounted(): void
	{
		Event.bind(this.getGrid(), 'click', this.handleGridStubClick);

		EventEmitter.subscribe('Grid::beforeRequest', this.handleBeforeGridRequest);
		EventEmitter.subscribe('Grid::updated', this.handleGridUpdated);
		EventEmitter.subscribe('Grid::columnResize', this.handleGridColumnResize);
		EventEmitter.subscribe('BX.Main.Filter:apply', this.handleFilterApply);

		// applier for the standard grid panel's group actions ("Apply" / dropdown items)
		this.registerGridActions();

		// "Create" toolbar button (lives outside the Vue root) opens the card through this API
		this.registerCreateAction();

		// "Schedule" panel toggle - available to the toolbar button (lives outside the Vue root)
		this.registerScheduleToggle();
		this.syncScheduleButton();
		this.registerSectionSettings();

		// "Roles" slice button - a server-rendered DS button outside the Vue root
		this.syncInitialRoleFilter();
		this.initRoleSelect();

		// hover popup on a period cell, the period scale panel and the time navigation -
		// everything the schedule graph owns
		this.syncGraphControls();

		void this.getData();

		// onboarding - three touches via banner-dispatcher (descriptors come from the server)
		if (this.promos.length > 0)
		{
			new Onboarding(this.promos).run();
		}
	},
	beforeUnmount(): void
	{
		Event.unbind(this.getGrid(), 'click', this.handleGridStubClick);

		EventEmitter.unsubscribe('Grid::beforeRequest', this.handleBeforeGridRequest);
		EventEmitter.unsubscribe('Grid::updated', this.handleGridUpdated);
		EventEmitter.unsubscribe('Grid::columnResize', this.handleGridColumnResize);
		cancelAnimationFrame(this.fixedHeaderResizeFrame);
		EventEmitter.unsubscribe('BX.Main.Filter:apply', this.handleFilterApply);

		EventEmitter.unsubscribe('SidePanel.Slider:onCloseComplete', this.handleCreateClosed);

		this.unregisterGridActions();
		this.unregisterCreateAction();
		this.unregisterScheduleToggle();
		this.unregisterSectionSettings();
		this.sectionSettingsMenu.destroy();
		this.roleSelect?.destroy?.();
		this.unbindGridHover();
		this.destroyHoverPopup();
		this.destroyPeriodPanel();
		this.viewportFit.destroy();

		this.destroyGridInstance();
		this.destroyGridSettingsPopup();
	},
	methods: {
		async getData(page: number = 1): Promise<void>
		{
			const currentPage = Math.max(1, Number(page) || 1);
			this.currentPage = currentPage;
			this.dataRequestSeq += 1;
			const requestSeq = this.dataRequestSeq;
			this.isLoading = true;
			this.gridLoadError = false;

			// on reload - the grid's own loader (BX.Loader over the table body, like other grids);
			// the custom overlay is only for the first load, when no grid instance exists yet
			const grid = this.getGridInstance();
			if (this.hasGrid)
			{
				grid?.tableFade();
			}

			// The grid HTML is replaced wholesale below, so the horizontal scroll of the new
			// container starts at 0 - remember the offset and put it back after the overlays
			// are mounted (paging, filtering, period navigation keep the visible segments).
			const scrollLeft = this.getGridScrollLeft();

			try
			{
				const { html, additionalParams } = await apiClient.post(
					Endpoint.ReplicationGridGetGrid,
					{
						...this.getRequestPayload(),
						navigation: { page: currentPage },
					},
				);

				if (requestSeq !== this.dataRequestSeq)
				{
					return;
				}

				// the injected markup re-inits BX.Main.grid, and every instance binds its own
				// window 'Grid::updated' listeners; tear the previous one down before replacing
				// its DOM so those listeners don't pile up across reloads (EventEmitter leak warning)
				if (this.hasGrid)
				{
					this.destroyGridInstance();
					this.destroyGridSettingsPopup();
				}

				await Runtime.html(this.$refs.grid, html);
				if (requestSeq !== this.dataRequestSeq)
				{
					return;
				}
				this.initializeGridStub();

				this.hasGrid = true;
				this.gridLoadError = false;

				// DTO-W1: window metadata for the label/navigation; paging, sorting, and filtering keep the window
				this.currentWindow = additionalParams?.window ?? null;

				await this.update();

				this.restoreGridScrollLeft(scrollLeft);
			}
			catch (error)
			{
				if (requestSeq === this.dataRequestSeq)
				{
					this.gridLoadError = true;
					console.error(Endpoint.ReplicationGridGetGrid, error);
				}
			}
			finally
			{
				if (requestSeq === this.dataRequestSeq)
				{
					this.isLoading = false;
					grid?.tableUnfade();
				}
			}
		},
		getRequestPayload(): Object
		{
			const {
				filter,
				roleId,
				replicateStatus,
				replicateActive,
				search,
			} = this.getFilterValues();

			return {
				filter,
				roleId,
				replicateStatus,
				replicateActive,
				search,
				period: this.currentPeriod,
				anchorTs: this.currentAnchorTs,
				tzOffset: this.tzOffset,
				scheduleEnabled: this.graphEnabled,
				groupBy: this.confirmedSectionSettings.groupBy,
				sortBy: this.confirmedSectionSettings.sortBy,
				sortDirection: this.confirmedSectionSettings.sortDirection,
			};
		},
		handleBeforeGridRequest(event: BaseEvent): void
		{
			const [, eventArgs] = event.getData();
			// every grid of the page requests through this window event, and the handler both
			// rewrites the request and persists the section settings
			if (eventArgs?.gridId !== this.gridId)
			{
				return;
			}

			// TPL-F1: forward navigation, the sorting of a clicked header and the confirmed
			// filter/settings payload.
			const request = buildGridDataRequest(eventArgs.url, {
				payload: this.getRequestPayload(),
			});

			eventArgs.url = request.url;
			eventArgs.method = request.method;
			eventArgs.data = request.data;
			this.currentPage = request.page;
			this.applyHeaderSort(request.sort);
		},
		// A column header and the gear menu change one and the same setting. The click has
		// already asked the server for the sorted page, so the settings are only persisted here -
		// without a second reload. The confirmed state is updated right away, so the sorting
		// survives paging, a period, filter or role change: they send it back in the payload of
		// their own requests.
		applyHeaderSort(sort: ?Object): void
		{
			const settings = this.confirmedSectionSettings;
			// the key comes from a url parameter, so only an own capability counts
			const sortCapabilities = settings.capabilities?.sortBy ?? {};
			if (
				!sort
				|| !Object.hasOwn(sortCapabilities, sort.sortBy)
				|| sortCapabilities[sort.sortBy] !== true
				|| (settings.sortBy === sort.sortBy && settings.sortDirection === sort.sortDirection)
			)
			{
				return;
			}

			const previousSort = {
				sortBy: settings.sortBy,
				sortDirection: settings.sortDirection,
			};

			this.confirmedSectionSettings = {
				...settings,
				sortBy: sort.sortBy,
				sortDirection: sort.sortDirection,
			};

			void Promise.resolve(this.persistSectionSettings({
				sortBy: sort.sortBy,
				sortDirection: sort.sortDirection,
			})).catch(() => {
				// the same rollback the settings menu does: an unsaved sorting must not travel in
				// the payload of every later request and come back changed after a page reload
				this.confirmedSectionSettings = {
					...this.confirmedSectionSettings,
					...previousSort,
				};

				UI.Notification.Center.notify({
					content: Loc.getMessage('TASKS_REPLICATION_SETTINGS_SAVE_ERROR'),
				});

				// the page on screen is still the one the click asked for, so the rolled back
				// sorting is announced and the rows are fetched again for it
				this.syncHeaderSortAria();
				void this.reloadGrid();
			});
		},
		persistSectionSettings(changes: Object = {}): Promise<Object>
		{
			const revision = (this.sectionSettingsSaveRevision ?? 0) + 1;
			this.sectionSettingsSaveRevision = revision;

			const save = async (): Promise<Object> => {
				this.confirmedSectionSettings = {
					...this.confirmedSectionSettings,
					...changes,
				};
				const { groupBy, sortBy, sortDirection, calendarSync } = this.confirmedSectionSettings;
				const normalizedSettings = await sectionSettingsApi.saveSettings({
					groupBy,
					sortBy,
					sortDirection,
					calendarSync,
				});

				if (revision === this.sectionSettingsSaveRevision && normalizedSettings)
				{
					this.confirmedSectionSettings = normalizedSettings;
				}

				return revision === this.sectionSettingsSaveRevision && normalizedSettings
					? normalizedSettings
					: this.confirmedSectionSettings
				;
			};

			const request = (this.sectionSettingsSaveQueue ?? Promise.resolve())
				.catch(() => undefined)
				.then(save)
			;
			this.sectionSettingsSaveQueue = request;

			return request;
		},
		// the event carries the grid that was updated (main.ui.grid grid.js)
		handleGridUpdated(event: BaseEvent): void
		{
			const [grid] = event.getData();
			if (grid?.getId?.() !== this.gridId)
			{
				return;
			}

			void this.update();
		},
		async update(): Promise<void>
		{
			this.initializeGridStub();
			this.$refs.ruleFields?.update();

			// The column settings arrive with the grid HTML and are rebuilt with it.
			// The period columns belong to the control bar toggle, not to that menu.
			ScheduleColumnsSetting.apply(this.getGrid());

			// A reload brings a new grid instance with its own user options object.
			this.shortCircuitGridSortWrite();

			// The header arrives with the grid, so its sorting state is announced here -
			// together with the arrow the grid draws for the same sorting.
			this.syncHeaderSortAria();

			// A reload brings a new counter anchor; the widget skips the ones it already knows.
			this.registerTotalCountWidget();

			// Refresh the agenda slice from the standard filter. The panel reloads
			// according to CMP-AG1 when one of the influencing props changes.
			const {
				roleId,
				replicateStatus,
				replicateActive,
				search,
			} = this.getFilterValues();
			this.agendaRoleId = roleId;
			this.agendaReplicateStatus = replicateStatus;
			this.agendaReplicateActive = replicateActive;
			this.agendaSearch = search;

			await this.$refs.scheduleFields?.update();

			// Overlays mount into cells after the grid has pinned its sticked columns,
			// growing rows past the height frozen at pin time. Re-measure so the pinned
			// NAME cell matches the final row height and its bottom divider sits on the
			// real row edge instead of floating above it.
			this.getGridInstance()?.adjustFixedColumnsPosition?.();
			this.mountFixedHeaderLayer();

			// A reload brings its own row count, so the area is re-fitted against the
			// window only once the rows are in place and measurable.
			this.viewportFit.apply();
		},
		getGrid(): ?HTMLElement
		{
			return this.$refs.grid;
		},
		handleGridColumnResize(): void
		{
			if (this.fixedHeaderResizeFrame)
			{
				return;
			}

			this.fixedHeaderResizeFrame = requestAnimationFrame(() => {
				this.fixedHeaderResizeFrame = null;
				this.mountFixedHeaderLayer();
			});
		},
		mountFixedHeaderLayer(): void
		{
			const grid = this.getGrid();
			const header = grid?.querySelector('.main-grid-row-head');
			const fade = grid?.querySelector('.main-grid-fade');
			fade?.querySelector('.tasks-replication-grid-fixed-header')?.remove();
			if (!header || !fade)
			{
				return;
			}

			const fixedCells = [...header.querySelectorAll(':scope > .main-grid-fixed-column')];
			if (fixedCells.length === 0)
			{
				return;
			}

			const layer = document.createElement('div');
			layer.className = 'tasks-replication-grid-fixed-header';

			fixedCells.forEach((cell) => {
				layer.append(cell.cloneNode(true));
			});
			layer.setAttribute('aria-hidden', 'true');
			layer.setAttribute('inert', '');
			layer.querySelectorAll('[id]').forEach((element) => element.removeAttribute('id'));
			layer.querySelectorAll('a, button, input, select, textarea, [tabindex], [contenteditable]')
				.forEach((element) => element.setAttribute('tabindex', '-1'))
			;
			fade.append(layer);
		},
		initializeGridStub(): void
		{
			const stub = this.getGrid()?.querySelector('[data-role="tasks-replication-grid-stub"]');
			if (!stub || stub.dataset.gridId !== this.gridId)
			{
				return;
			}

			const placeholder = stub.querySelector(
				'[data-illustration="ui.system.illustration"][data-illustration-name="empty-search"]',
			);
			if (!placeholder || placeholder.childElementCount > 0)
			{
				return;
			}

			new Illustration({
				name: IllustrationName.EMPTY_SEARCH,
				size: 112,
				ariaLabel: '',
			}).renderTo(placeholder);
		},
		handleGridStubClick(event: MouseEvent): void
		{
			const target = Type.isElementNode(event.target) ? event.target : null;
			const button = target?.closest('button[data-action]');
			const stub = button?.closest('[data-role="tasks-replication-grid-stub"]');
			if (
				!button
				|| !stub
				|| stub.dataset.gridId !== this.gridId
				|| !this.getGrid()?.contains(stub)
			)
			{
				return;
			}

			switch (button.dataset.action)
			{
				case 'reset-search':
				{
					const filter = BX.Main.filterManager.getById(this.gridId);
					if (!filter)
					{
						break;
					}

					const search = filter.getSearch();
					search.clearInput();
					search.apply();
					// The button is destroyed together with the stub by the reload it triggers,
					// so the focus is moved to the control the action belongs to (WCAG 2.4.3).
					search.getInput()?.focus();
					break;
				}

				case 'reset-filter':
				{
					const filter = BX.Main.filterManager.getById(this.gridId);
					if (!filter)
					{
						break;
					}

					const search = filter.getSearch();
					search.clearInput();

					// applyPinnedPreset() resets the filter to nothing instead of applying the
					// preset when the pinned one is already the current preset - and the section
					// opens exactly on it ("Active recurrence"). Dropping the active mark first
					// keeps the call on its apply branch, so the reset always lands on the preset.
					const preset = filter.getPreset();
					preset.deactivateAllPresets();
					preset.applyPinnedPreset();
					search.getInput()?.focus();
					break;
				}

				default:
					break;
			}
		},
		/**
		 * Marks the sorted column header for a screen reader (WCAG 1.3.1): the native grid
		 * shows the sorting as an arrow only. Both halves of the sticky NAME clone are
		 * addressed, and a stale mark is dropped when the sorting moves to another column.
		 */
		syncHeaderSortAria(): void
		{
			const grid = this.getGrid();
			if (!grid)
			{
				return;
			}

			const { sortBy, sortDirection } = this.confirmedSectionSettings;
			const sortedColumnId = SortColumnId[sortBy] ?? null;
			const order = sortDirection === 'desc' ? 'descending' : 'ascending';

			Object.values(SortColumnId).forEach((columnId: string) => {
				grid.querySelectorAll(`th[data-name="${columnId}"]`).forEach((header: HTMLElement) => {
					Dom.attr(header, 'aria-sort', columnId === sortedColumnId ? order : null);
				});
			});
		},
		registerTotalCountWidget(): void
		{
			const grid = this.getGrid();
			if (grid)
			{
				this.totalCountWidget?.register(grid);
			}
		},
		getGridInstance(): ?Object
		{
			return BX.Main?.gridManager?.getInstanceById?.(this.gridId) ?? null;
		},
		/**
		 * Tears the grid instance down when `main.ui.grid` can survive it.
		 *
		 * `Grid#destroy()` delegates to `BX.Grid.PinHeader#destroy()`, and the shipped
		 * `main.ui.grid` declares no such method on `PinHeader` - the call raises a TypeError that
		 * escapes `gridManager.destroy()`. On reload that abort lands in the `getData()` catch and
		 * the section shows a load error over a perfectly good response; on unmount it swallows the
		 * rest of the teardown. The method exists only where the `main` fix is present, so probe it
		 * instead of assuming it: without it we skip the teardown and keep the reload working, at
		 * the price of the listener pile-up the teardown was meant to prevent.
		 */
		destroyGridInstance(): void
		{
			if (typeof BX.Grid?.PinHeader?.prototype?.destroy !== 'function')
			{
				return;
			}

			BX.Main?.gridManager?.destroy(this.gridId);
		},
		/**
		 * Drops the grid's own write of the clicked sorting into `CUserOptions`.
		 *
		 * `Grid#sortByColumn()` persists the sorting first and requests the sorted page only from
		 * the callback of that write, so a header click pays a round trip before the page is even
		 * asked for. The sorting of the section is owned by its settings, and the server mirrors
		 * them into the very same options node while answering that page request
		 * ({@see ReplicationGrid::normalizePersistedView()}) - so the write here is a second writer
		 * of one value. Replacing it with an immediate callback keeps the whole native path (fade,
		 * request, row/pagination update, `Grid::updated`) and leaves the server the only writer.
		 * The header arrow does not depend on it either: it is drawn from the `SORT` component
		 * param, which the section endpoint fills from the `by`/`order` of the same request.
		 */
		shortCircuitGridSortWrite(): void
		{
			const userOptions = this.getGridInstance()?.getUserOptions?.();
			if (!userOptions)
			{
				return;
			}

			userOptions.setSort = (by: string, order: string, callback: ?Function): Object => {
				// the native method ignores an incomplete pair, and so does its caller
				if (by && order)
				{
					callback?.();
				}

				return userOptions;
			};
		},
		// horizontal scroll of the schedule lives on the grid's own scroll container
		getGridScrollContainer(): ?HTMLElement
		{
			return this.getGrid()?.querySelector('.main-grid-container') ?? null;
		},
		getGridScrollLeft(): number
		{
			return this.getGridScrollContainer()?.scrollLeft ?? 0;
		},
		// The restored offset is clamped: a narrower period (fewer segments) scrolls less far.
		// Sticky columns follow the assignment through the container's own scroll handler.
		restoreGridScrollLeft(scrollLeft: number): void
		{
			const container = this.getGridScrollContainer();
			if (scrollLeft <= 0 || !container)
			{
				return;
			}

			container.scrollLeft = Math.min(scrollLeft, container.scrollWidth - container.clientWidth);
		},
		reloadGrid(): Promise<void>
		{
			return this.getData(this.currentPage);
		},
		async updateGridRows(templateIds: number[]): Promise<void>
		{
			const normalizedTemplateIds = [
				...new Set(
					(templateIds ?? [])
						.map((templateId: number | string) => Number(templateId))
						.filter((templateId: number) => Number.isInteger(templateId) && templateId > 0),
				),
			];
			if (normalizedTemplateIds.length === 0)
			{
				return;
			}

			const grid = this.getGridInstance();
			const currentPageTemplateIds = this.getCurrentPageTemplateIds(grid);
			if (
				this.isLoading
				|| !this.hasGrid
				|| !grid
				|| !normalizedTemplateIds.every((templateId: number) => currentPageTemplateIds.includes(templateId))
			)
			{
				await this.reloadGrid();

				return;
			}

			const requestSeq = this.dataRequestSeq;

			try
			{
				const { requiresReload, rows = [] } = await apiClient.post(
					Endpoint.ReplicationGridGetGridRows,
					{
						...this.getRequestPayload(),
						templateIds: normalizedTemplateIds,
						currentPageTemplateIds,
						page: this.currentPage,
					},
				);

				if (requestSeq !== this.dataRequestSeq || grid !== this.getGridInstance())
				{
					return;
				}

				const rowsById = new Map(
					rows.map((rowData: Object) => [Number(rowData.id), rowData]),
				);
				const canUpdateRows = (
					requiresReload !== true
					&& normalizedTemplateIds.every((templateId: number) => (
						rowsById.has(templateId)
						&& grid.getRows()?.getById?.(templateId)
					))
				);
				if (!canUpdateRows)
				{
					await this.reloadGrid();

					return;
				}

				this.$refs.ruleFields?.unmountRows(normalizedTemplateIds);
				this.$refs.scheduleFields?.unmountRows(normalizedTemplateIds);

				normalizedTemplateIds.forEach((templateId: number) => {
					const row = grid.getRows().getById(templateId);
					const rowData = rowsById.get(templateId);

					row.setCellsContent(rowData.columns ?? {});
					row.setActions(JSON.stringify(rowData.actions ?? []));
				});

				// Grid.Row#setCellsContent uses Runtime.html for every cell. Its DOM
				// replacement is synchronous, while this microtask lets queued handlers settle
				// before Vue overlays mount into the new anchors.
				await Promise.resolve();

				this.$refs.ruleFields?.mountRows(normalizedTemplateIds);
				this.$refs.scheduleFields?.updateRows(normalizedTemplateIds);
				grid.adjustFixedColumnsPosition?.();
			}
			catch (error)
			{
				if (requestSeq === this.dataRequestSeq && grid === this.getGridInstance())
				{
					console.error(Endpoint.ReplicationGridGetGridRows, error);
					await this.reloadGrid();
				}
			}
		},
		getCurrentPageTemplateIds(grid: ?Object = this.getGridInstance()): number[]
		{
			return (grid?.getRows?.()?.getBodyChild?.() ?? [])
				.map((row: Object) => Number(row.getId?.()))
				.filter((templateId: number) => Number.isInteger(templateId) && templateId > 0)
			;
		},
		// BX.Main.grid lazily creates the column-settings popup (id `<gridId>-grid-settings-window`)
		// right inside grid.destroy(), but closes it via close() without destroying the instance:
		// it stays in PopupManager. On grid rebuild (period/navigation change) a new popup with the
		// same id triggers a "Duplicate id ... for the BX.Main.Popup instance" warning. We destroy
		// the orphaned instance ourselves - by an id that is stable across grid rebuilds.
		destroyGridSettingsPopup(): void
		{
			BX.Main?.PopupManager?.getPopupById?.(`${this.gridId}-grid-settings-window`)?.destroy?.();
		},
		// --- "Schedule" panel ---
		registerScheduleToggle(): void
		{
			// the toolbar button lives outside the Vue root - expose the toggle on the app namespace
			Reflection.namespace('BX.Tasks.V2').ReplicationSchedule = {
				toggle: () => this.toggleSchedule(),
				isOpen: () => this.scheduleOpen,
			};
		},
		unregisterScheduleToggle(): void
		{
			const namespace = Reflection.namespace('BX.Tasks.V2');
			if (namespace.ReplicationSchedule?.toggle)
			{
				delete namespace.ReplicationSchedule;
			}
		},
		registerCreateAction(): void
		{
			this.replicationCreateApi = {
				open: () => this.handleCreate(),
			};

			Reflection.namespace('BX.Tasks.V2').ReplicationCreate = this.replicationCreateApi;
		},
		unregisterCreateAction(): void
		{
			const namespace = Reflection.namespace('BX.Tasks.V2');
			if (namespace.ReplicationCreate === this.replicationCreateApi)
			{
				delete namespace.ReplicationCreate;
			}

			this.replicationCreateApi = null;
		},
		// "Create" in this section always means a new repeat rule, so the card opens with the repeat
		// field unfolded ("Set up repeat") instead of collapsed in the chips. The field is only
		// marked as filled - no schedule is preset, the user still configures it in the sheet.
		handleCreate(): void
		{
			EventEmitter.subscribeOnce('SidePanel.Slider:onCloseComplete', this.handleCreateClosed);

			BX.Tasks?.V2?.Application?.TaskCard?.showFullCard({
				taskId: 'template0',
				url: this.templateAddUrl,
				filledFields: [TaskField.Replication],
			});
		},
		handleCreateClosed(): void
		{
			this.reloadGrid();
		},
		registerSectionSettings(): void
		{
			this.replicationSettingsApi = {
				open: () => this.sectionSettingsMenu.open(),
			};

			Reflection.namespace('BX.Tasks.V2').ReplicationSettings = this.replicationSettingsApi;
		},
		unregisterSectionSettings(): void
		{
			const namespace = Reflection.namespace('BX.Tasks.V2');
			if (namespace.ReplicationSettings === this.replicationSettingsApi)
			{
				delete namespace.ReplicationSettings;
			}

			this.replicationSettingsApi = null;
		},
		async handleSectionSettingsSave(settings: Object): Promise<void>
		{
			this.confirmedSectionSettings = settings;
			this.getGridInstance()?.getRows()?.unselectAll();

			await this.getData();
		},
		toggleSchedule(): void
		{
			if (this.scheduleOpen)
			{
				this.closeSchedule();

				return;
			}

			this.scheduleOpen = true;
			this.syncScheduleButton();
			void this.$nextTick(() => {
				const panel = this.$refs.schedulePanel;
				const target = panel && FocusNavigator.getFirst(panel);
				if (target)
				{
					FocusNavigator.focusTarget(target, { preventScroll: true });
				}
				else if (panel)
				{
					FocusNavigator.focusContainer(panel, { preventScroll: true });
				}
			});
		},
		closeSchedule(): void
		{
			this.scheduleOpen = false;
			this.agendaStatusFilter = AgendaEffStatus.All;
			this.agendaRange = { from: null, to: null };
			this.syncScheduleButton();
			void this.$nextTick(() => {
				if (this.scheduleButton?.isConnected)
				{
					FocusNavigator.restoreFocus(this.scheduleButton, { preventScroll: true });
				}
			});
		},
		syncScheduleButton(): void
		{
			// highlight the toolbar button while the panel is open (layout ControlsBar.tsx: tinted/outline)
			const button = document.querySelector('[data-role="tasks-replication-schedule-toggle"]');
			this.scheduleButton = button;
			button?.classList?.toggle('ui-btn-active', this.scheduleOpen);
			if (button)
			{
				button.dataset.testid = 'tasks-replication-schedule-toggle';
			}
			button?.setAttribute?.('aria-expanded', String(this.scheduleOpen));
			button?.setAttribute?.('aria-controls', this.schedulePanelId);
			button?.setAttribute?.('aria-haspopup', 'dialog');
		},
		// --- Role slice ("Roles" button in the first toolbar row) ---
		syncInitialRoleFilter(): void
		{
			const filter = this.getFilter();
			if (!filter)
			{
				return;
			}

			const values = filter.getFilterFieldsValues?.() ?? {};
			const filterRoleId = this.getRoleFilterValue(values.ROLE);
			if (filterRoleId !== null)
			{
				this.currentRoleId = this.normalizeRoleId(filterRoleId);

				return;
			}

			this.currentRoleId = this.normalizeRoleId(this.currentRoleId);

			// "All roles" has nothing to write into the filter, and setFields() is not a no-op even
			// then: it swaps the applied preset for tmp_filter, so the search bar loses the preset
			// name and shows the plain field values instead
			if (this.currentRoleId === RoleId.All)
			{
				return;
			}

			const api = filter.getApi?.();
			api?.setFields?.({
				...values,
				ROLE: this.getRoleFieldValue(this.currentRoleId),
			});
		},
		initRoleSelect(): void
		{
			// the server-rendered button lives outside the Vue root - wrap it with the DS role menu
			const button = document.querySelector('[data-role="tasks-replication-role-button"]');
			if (!button)
			{
				return;
			}

			// non-reactive: RoleSelect private #fields break under the Vue proxy
			this.roleSelect = new RoleSelect({
				button,
				roleId: this.currentRoleId,
				onSelect: (roleId: string) => this.handleRoleSelect(roleId),
			});
		},
		handleRoleSelect(roleId: string): void
		{
			this.currentRoleId = this.normalizeRoleId(roleId);
			this.saveRole(this.currentRoleId);

			const filter = this.getFilter();
			const api = filter?.getApi?.();
			if (!filter || !api?.extendFilter)
			{
				this.reloadGrid();

				return;
			}

			const roleValue = this.getRoleFieldValue(this.currentRoleId);
			const filterRoleValue = this.getRoleFieldValue(
				this.normalizeRoleId(filter.getFilterFieldsValues?.()?.ROLE),
			);
			if (roleValue === filterRoleValue)
			{
				return;
			}

			// extendFilter() puts the role next to the applied preset and keeps the preset itself;
			// setFields() would move the whole filter into tmp_filter and lose it
			api.extendFilter({ ROLE: roleValue });
		},
		handleFilterApply(event: BaseEvent): void
		{
			const [filterId] = event.getCompatData();
			if (filterId !== this.gridId)
			{
				return;
			}

			const { roleId } = this.getFilterValues();
			this.currentRoleId = roleId;
			this.roleSelect?.setRole(roleId);
			this.saveRole(roleId);
		},
		saveRole(roleId: string): void
		{
			// persist the role choice in user options (next to period) - the section restores
			// the role on the next open (backend reads CUserOptions)
			Reflection.namespace('BX.userOptions')?.save?.('tasks.replication', 'section', 'role', roleId);
		},
		// --- "Schedule graph" toggle ---
		async handleGraphToggle(enabled: boolean): Promise<void>
		{
			if (enabled === this.graphEnabled)
			{
				return;
			}

			// The segment column set is server-side and personal, so the toggle is answered by
			// exactly one reload: it brings the grid with (or without) the segment columns and
			// persists the choice in the saved grid view.
			const previousEnabled = this.graphEnabled;
			this.graphEnabled = enabled;
			this.syncGraphControls();

			await this.getData();

			// The saved view is the only place that state lives in, so a failed reload leaves the
			// choice unsaved: put the switch and its controls back to what the server still holds.
			if (this.gridLoadError)
			{
				this.graphEnabled = previousEnabled;
				this.syncGraphControls();
			}
		},
		// Cell hover detail, the period scale panel and the time navigation read the segment
		// columns: without the graph they have nothing to act on. The two panels are turned off
		// rather than taken away, so the control bar keeps its shape across a toggle; only the
		// hover detail, which has no resting state of its own, is unbound entirely.
		syncGraphControls(): void
		{
			this.initPeriodPanel();
			this.setPeriodPanelDisabled(!this.graphEnabled);

			if (this.graphEnabled)
			{
				this.bindGridHover();

				return;
			}

			this.unbindGridHover();
			this.destroyHoverPopup();
		},
		// --- Agenda hover popup on a period cell (P3) ---
		bindGridHover(): void
		{
			if (this.gridHoverHandlers)
			{
				return;
			}

			// delegation on the app's persistent root - survives grid re-render
			this.gridHoverHandlers = {
				mouseover: this.handleCellOver,
				mouseout: this.handleCellOut,
				click: this.handleCellClick,
				keydown: this.handleCellKeydown,
			};

			Object.entries(this.gridHoverHandlers).forEach(([event, handler]) => {
				this.$el.addEventListener(event, handler);
			});
		},
		unbindGridHover(): void
		{
			Object.entries(this.gridHoverHandlers ?? {}).forEach(([event, handler]) => {
				this.$el?.removeEventListener?.(event, handler);
			});

			this.gridHoverHandlers = null;
			this.clearHoverOpenTimer();
			this.clearHoverCloseTimer();
		},
		// The hover popup is a preview; a click means the user wants the full list. It opens the
		// template card with the agenda drawer already narrowed to the period the cell stands for.
		handleCellClick(event: MouseEvent): void
		{
			this.openCellAgenda(event.target);
		},
		handleCellKeydown(event: KeyboardEvent): void
		{
			if (event.key !== 'Enter' && event.key !== ' ')
			{
				return;
			}

			const cell = event.target?.closest?.('[data-replication-cell][data-bucket-key]');
			if (!cell)
			{
				return;
			}

			event.preventDefault();
			// no dwell on the keyboard path: focus moves into a popup that is already shown
			this.requestHoverPopup(event, 0);
			if (!this.hoverPopup?.isShown?.())
			{
				return;
			}

			this.hoverReturnFocus = cell;
			this.focusHoverPopup();
		},
		openCellAgenda(node: ?EventTarget): void
		{
			const cell = node?.closest?.('[data-replication-cell][data-bucket-key]');
			const target = cell ? this.resolveCellTarget(cell) : null;
			if (target === null)
			{
				return;
			}

			// the preview has served its purpose - it must not hang over the opening card
			this.clearHoverOpenTimer();
			this.hoverPopup?.close();

			BX.Tasks?.V2?.Application?.TaskCard?.showFullCard({
				taskId: `template${target.templateId}`,
				openReplicationAgenda: true,
				replicationAgendaRange: target.range,
			});
		},
		/**
		 * The agenda requests its own data, so the popup holds nothing focusable yet at the moment
		 * it is shown. Focus starts on the dialog itself and moves on to the first agenda row as
		 * soon as the list is rendered - unless it has left the dialog by then.
		 */
		focusHoverPopup(): void
		{
			const container = this.hoverPopup.getPopupContainer();
			FocusNavigator.focusContainer(container);

			this.stopAwaitingHoverContent();
			this.hoverContentObserver = new MutationObserver(() => this.focusFirstHoverItem(container));
			this.hoverContentObserver.observe(container, { childList: true, subtree: true });

			// reopened on the same cell: the list is already there and nothing is going to change
			void this.$nextTick(() => this.focusFirstHoverItem(container));
		},
		focusFirstHoverItem(container: HTMLElement): void
		{
			if (FocusNavigator.getActiveElement(container) !== container)
			{
				// the focus has moved on already - leave it where it is
				this.stopAwaitingHoverContent();

				return;
			}

			const target = FocusNavigator.getFirst(container);
			if (!target)
			{
				return;
			}

			this.stopAwaitingHoverContent();
			FocusNavigator.focusTarget(target);
		},
		stopAwaitingHoverContent(): void
		{
			this.hoverContentObserver?.disconnect();
			this.hoverContentObserver = null;
		},
		handleCellOver(event: MouseEvent): void
		{
			this.requestHoverPopup(event, HoverShowDelay);
		},
		// Resolves the cell under the event and opens its details either at once (delay 0)
		// or once the cursor has dwelled on it. Any move to another cell drops a pending
		// show, so the popup never receives props of a cell the cursor already left.
		requestHoverPopup(event: Event, delay: number): void
		{
			const cell = event.target?.closest?.('[data-replication-cell][data-bucket-key]');
			if (!cell)
			{
				return;
			}

			if (delay > 0 && cell === this.hoverPendingCell)
			{
				// moving within the cell that already awaits its show - let the timer run out
				return;
			}

			this.clearHoverOpenTimer();

			if (cell === this.hoverCell)
			{
				// back on the active cell (e.g. from the popup) - cancel the deferred close
				this.clearHoverCloseTimer();

				return;
			}

			const target = this.resolveCellTarget(cell);
			if (target === null)
			{
				// empty bucket - do not open the popup; move away from the previous cell
				this.scheduleHoverClose();

				return;
			}

			this.clearHoverCloseTimer();
			if (delay <= 0)
			{
				this.openHoverCell(cell, target);

				return;
			}

			this.hoverPendingCell = cell;
			this.hoverOpenTimer = setTimeout(() => this.openHoverCell(cell, target), delay);
		},
		openHoverCell(cell: HTMLElement, target: HoverTarget): void
		{
			this.clearHoverOpenTimer();

			if (!cell.isConnected)
			{
				// the grid was rebuilt while the cursor dwelled - there is nothing to bind to
				return;
			}

			this.clearHoverCloseTimer();
			this.hoverCell = cell;
			this.hoverProps.templateId = target.templateId;
			this.hoverProps.range = target.range;
			this.hoverProps.granularity = target.granularity;
			this.hoverProps.grouping = this.hoverGrouping(target.granularity);

			this.showHoverPopup(cell);
		},
		handleCellOut(event: MouseEvent): void
		{
			const toCell = event.relatedTarget?.closest?.('[data-replication-cell][data-bucket-key]');
			const popup = this.hoverPopup?.getPopupContainer?.();
			const intoPopup = popup && event.relatedTarget && popup.contains(event.relatedTarget);
			// The cell awaiting its show counts as "still there" too - moving between its own
			// children must not cancel the dwell. toCell has to be checked for a node first:
			// leaving for anything but a cell gives null, which would otherwise match a null
			// hoverCell (no popup yet while a show is pending) and keep that show alive.
			if (intoPopup || (toCell && (toCell === this.hoverCell || toCell === this.hoverPendingCell)))
			{
				return;
			}

			this.scheduleHoverClose();
		},
		// What a period cell stands for: its template and the time window of its bucket.
		// null for an empty/event-driven bucket - there is nothing to show for it.
		resolveCellTarget(cell: HTMLElement): ?HoverTarget
		{
			const templateId = this.getHoverTemplateId(cell);
			const bucketKey = cell.dataset.bucketKey;
			if (templateId === null || this.isEmptyBucket(templateId, bucketKey))
			{
				return null;
			}

			const granularity = this.hoverGranularity();
			const range = bucketKeyToRange(bucketKey, granularity, this.tzOffset);

			return range === null ? null : { templateId, range, granularity };
		},
		getHoverTemplateId(cell: HTMLElement): ?number
		{
			const id = Number(cell.closest('[data-id]')?.dataset.id);

			return Number.isNaN(id) ? null : id;
		},
		isEmptyBucket(templateId: number, bucketKey: ?string): boolean
		{
			const bucket = (this.store.getCell(templateId)?.buckets ?? [])
				.find((item: Object) => item.key === bucketKey) ?? null;

			return !bucket || bucket.na === true || isBucketEmpty(bucket);
		},
		// popup window scale matched to the view's bucket column: week->day, month->week, quarter/year->month
		hoverGranularity(): string
		{
			switch (this.currentPeriod)
			{
				case Period.Week:
					return AgendaGranularity.Day;
				case Period.Month:
					return AgendaGranularity.Week;
				default:
					return AgendaGranularity.Month;
			}
		},
		// group a day by days (single group), a week/month by weeks
		hoverGrouping(granularity: string): string
		{
			return granularity === AgendaGranularity.Day ? AgendaGrouping.Day : AgendaGrouping.Week;
		},
		ensureHoverPopup(): void
		{
			if (this.hoverPopup)
			{
				return;
			}

			const content = Tag.render`
				<div
					class="tasks-replication-agenda-popup"
					data-testid="tasks-replication-agenda-popup"
				></div>
			`;

			this.hoverPopup = new Popup({
				id: `tasks-replication-agenda-popup-${this.gridId}`,
				content,
				width: 360,
				offsetTop: 6,
				angle: false,
				// the agenda loads its own data, so the popup changes height after it is shown and
				// has to be placed against the cell again; a plain adjustPosition() bails out while
				// the bind element stays where it is, so the recalculation has to be forced
				bindOptions: { forceBindPosition: true },
				autoHide: false,
				closeByEsc: true,
				focusTrap: false,
				ariaLabel: Loc.getMessage('TASKS_V2_REPLICATION_AGENDA_POPUP'),
				darkMode: false,
				// one reusable instance per grid (Q-1): close() hides the popup rather than
				// destroying it - otherwise a repeat hover repositions an already-destroyed popup
				// (popupContainer === null -> offsetWidth throws) and takes down the mounted agenda app
				cacheable: true,
				events: {
					onPopupClose: () => this.handlePopupClosed(),
				},
			});

			// one reusable ReplicationAgenda instance; changing the hovered cell
			// changes props (templateId/range) without recreation (Q-1)
			this.hoverAgendaApp = BitrixVue.createApp({
				name: 'ReplicationAgendaHoverHost',
				components: { ReplicationAgenda },
				setup: () => ({ AgendaScope, AgendaVariant, AgendaGrouping }),
				data: () => ({ hover: this.hoverProps }),
				methods: {
					handleOpenTask: (taskId: number) => this.handleHoverOpenTask(taskId),
				},
				template: `
					<ReplicationAgenda
						:scope="AgendaScope.Template"
						:templateId="hover.templateId"
						:range="hover.range"
						:variant="AgendaVariant.Popover"
						:grouping="hover.grouping"
						:granularity="hover.granularity"
						:tzOffset="${this.tzOffset}"
						readonly
						@open-task="handleOpenTask"
					/>
				`,
			});
			this.hoverAgendaApp.mixin(locMixin);
			this.hoverAgendaApp.mount(content);

			// hovering the popup itself keeps it open (the popup renders in body, outside
			// the cell handlers delegated on $el): entering cancels the close, leaving
			// schedules it, same as leaving a cell
			// the cursor is inside the popup: keep it as it is - a cell still waiting its
			// turn must not swap the content under the cursor
			this.handleHoverPopupEnter = () => {
				this.clearHoverOpenTimer();
				this.clearHoverCloseTimer();
			};
			this.handleHoverPopupLeave = () => this.scheduleHoverClose();
			this.handleHoverPopupFocusIn = () => this.clearHoverCloseTimer();
			this.handleHoverPopupFocusOut = (event: FocusEvent) => {
				const container = this.hoverPopup?.getPopupContainer?.();
				if (container?.contains(event.relatedTarget))
				{
					return;
				}

				if (event.relatedTarget?.closest?.('[data-replication-cell][data-bucket-key]') === this.hoverCell)
				{
					return;
				}

				this.scheduleHoverClose();
			};
			const container = this.hoverPopup.getPopupContainer();
			container.addEventListener('mouseenter', this.handleHoverPopupEnter);
			container.addEventListener('mouseleave', this.handleHoverPopupLeave);
			container.addEventListener('focusin', this.handleHoverPopupFocusIn);
			container.addEventListener('focusout', this.handleHoverPopupFocusOut);

			// The popup opens on the loader and settles on the list a request later, and the same
			// instance takes the content of every next cell. Its height is known only afterwards,
			// so the placement follows the content instead of the size it was shown with.
			this.hoverResizeObserver = new ResizeObserver(() => this.adjustHoverPopupPosition());
			this.hoverResizeObserver.observe(content);
		},
		adjustHoverPopupPosition(): void
		{
			if (this.hoverPopup?.isShown())
			{
				this.hoverPopup.adjustPosition();
			}
		},
		showHoverPopup(cell: HTMLElement): void
		{
			this.ensureHoverPopup();
			this.hoverPopup.setBindElement(cell);
			this.hoverPopup.show();
			this.hoverPopup.adjustPosition();
		},
		handleHoverOpenTask(taskId: number): void
		{
			this.hoverReturnFocus = null;
			this.hoverPopup?.close();
			this.handleOpenTask(taskId);
		},
		scheduleHoverClose(): void
		{
			// nothing is meant to appear once the popup is on its way out
			this.clearHoverOpenTimer();
			this.clearHoverCloseTimer();
			this.hoverCloseTimer = setTimeout(() => {
				this.hoverPopup?.close();
			}, 200);
		},
		clearHoverCloseTimer(): void
		{
			if (this.hoverCloseTimer)
			{
				clearTimeout(this.hoverCloseTimer);
				this.hoverCloseTimer = null;
			}
		},
		clearHoverOpenTimer(): void
		{
			if (this.hoverOpenTimer)
			{
				clearTimeout(this.hoverOpenTimer);
				this.hoverOpenTimer = null;
			}

			this.hoverPendingCell = null;
		},
		handlePopupClosed(): void
		{
			this.clearHoverOpenTimer();
			this.clearHoverCloseTimer();
			this.stopAwaitingHoverContent();
			const returnFocus = this.hoverReturnFocus;
			this.hoverReturnFocus = null;
			this.hoverCell = null;
			if (returnFocus?.isConnected)
			{
				FocusNavigator.restoreFocus(returnFocus);
			}
		},
		destroyHoverPopup(): void
		{
			this.clearHoverOpenTimer();
			this.clearHoverCloseTimer();
			this.stopAwaitingHoverContent();
			const container = this.hoverPopup?.getPopupContainer?.();
			if (container)
			{
				container.removeEventListener('mouseenter', this.handleHoverPopupEnter);
				container.removeEventListener('mouseleave', this.handleHoverPopupLeave);
				container.removeEventListener('focusin', this.handleHoverPopupFocusIn);
				container.removeEventListener('focusout', this.handleHoverPopupFocusOut);
			}
			this.hoverResizeObserver?.disconnect();
			this.hoverResizeObserver = null;
			this.hoverAgendaApp?.unmount();
			this.hoverAgendaApp = null;
			this.hoverPopup?.destroy();
			this.hoverPopup = null;
			this.hoverCell = null;
			this.hoverReturnFocus = null;
		},
		// --- Filter (standard main.ui.filter) ---
		getFilter(): ?Object
		{
			return BX.Main?.filterManager?.getById?.(this.gridId) ?? null;
		},
		getFilterValues(): Object
		{
			const filter = this.getFilter();
			const values = filter?.getFilterFieldsValues?.() ?? {};
			this.filter = this.getSectionFilter(values);

			const active = values.ACTIVE;
			let replicateActive;
			let replicateStatus;
			if (active === FilterActivity.Paused)
			{
				replicateActive = false;
				replicateStatus = ReplicateStatus.Paused;
			}
			else if (active === FilterActivity.Active)
			{
				replicateActive = true;
				replicateStatus = ReplicateStatus.Active;
			}
			else if (active === undefined || active === null)
			{
				// the filter has not answered yet (it registers itself on the same BX.ready as
				// the section): fall back to what its default preset selects
				replicateActive = this.replicateActive;
				replicateStatus = replicateActive
					? ReplicateStatus.Active
					: ReplicateStatus.All;
			}
			else
			{
				// an empty value is the "All" item of the field; a value left over from an
				// older saved filter means the same - the activity is simply not restricted
				replicateActive = false;
				replicateStatus = ReplicateStatus.All;
			}

			return {
				filter: this.filter,
				roleId: this.normalizeRoleId(values.ROLE),
				replicateStatus,
				replicateActive,
				search: values.FIND ?? '',
			};
		},
		getSectionFilter(values: Object): Object
		{
			const filter = {};

			for (const key of [...SectionFilterFields, ...SectionFilterAdditionalKeys])
			{
				if (Object.prototype.hasOwnProperty.call(values, key))
				{
					filter[key] = values[key];
				}
			}

			return filter;
		},
		getRoleFilterValue(value): ?string
		{
			const roleId = Type.isArray(value) ? value[0] : value;

			return Type.isStringFilled(roleId) ? roleId : null;
		},
		normalizeRoleId(value): string
		{
			const roleId = this.getRoleFilterValue(value);

			return Object.values(RoleId).includes(roleId) ? roleId : RoleId.All;
		},
		getRoleFieldValue(roleId: string): string
		{
			return roleId === RoleId.All ? '' : roleId;
		},
		// --- Period (standard NavigationPanel below the section title) ---
		initPeriodPanel(): void
		{
			const target = this.getPeriodPanelHost();
			// The panel owns a focus zone with its own observer and listeners and offers no public
			// teardown, so the graph toggle turns one instance off instead of rebuilding it.
			if (!target || this.periodPanel)
			{
				return;
			}

			// a repeat mount (app re-init) must not spawn duplicate panels
			Dom.clean(target);

			// `link` is the panel's channel for extra item attributes (ui.navigationpanel item.js);
			// unlike a post-init assignment it survives the panel rebuild on collapse/expand
			const items = PeriodOrder.map((period: string) => ({
				id: `period-${period}`,
				title: Loc.getMessage(PeriodLocMessage[period]),
				active: period === this.currentPeriod,
				link: {
					'data-role': PeriodItemRole,
					'data-testid': `tasks-replication-period-${period}`,
				},
				events: {
					click: () => this.handlePeriodClick(period),
				},
			}));

			this.periodPanel = new NavigationPanel({ target, items });
			this.periodPanel.init();
		},
		// The host lives in the toolbar (addUnderTitleHtml) - outside the Vue root, look it up by id.
		getPeriodPanelHost(): ?HTMLElement
		{
			return this.periodPanelId ? document.getElementById(this.periodPanelId) : null;
		},
		/**
		 * Turns the scale panel off without taking it off the screen.
		 *
		 * The DS panel has no disabled state of its own, so the items are switched by the native
		 * `disabled` attribute: it stops the click, drops them out of the panel's roving tab order
		 * (its focus zone watches that very attribute) and leaves them announced as disabled -
		 * unlike `inert` or a removal, which take the control out of the accessibility tree.
		 */
		setPeriodPanelDisabled(isDisabled: boolean): void
		{
			const host = this.getPeriodPanelHost();
			if (!host)
			{
				return;
			}

			Dom.toggleClass(host, '--disabled', isDisabled);
			host.querySelectorAll(`[data-role="${PeriodItemRole}"]`).forEach((item: HTMLElement) => {
				Dom.attr(item, 'disabled', isDisabled ? true : null);
			});
		},
		destroyPeriodPanel(): void
		{
			this.periodPanel = null;

			const target = this.getPeriodPanelHost();
			if (target)
			{
				Dom.clean(target);
				Dom.removeClass(target, '--disabled');
			}
		},
		handlePeriodClick(period: string): void
		{
			if (period === this.currentPeriod)
			{
				return;
			}

			this.periodPanel?.getItemById?.(`period-${period}`)?.activate?.();
			void this.handlePeriodChange(period);
		},
		async handlePeriodChange(period: string): Promise<void>
		{
			// a new period = a new (server-side) column set -> a full grid reload.
			// getData() -> update() re-mounts overlays and cells on the new anchors,
			// the projection is requested there with the already-updated period/anchorTs.
			this.currentPeriod = period;
			this.currentAnchorTs = Math.floor(Date.now() / 1000);
			this.store.setPeriod(period);
			this.store.setAnchor(this.currentAnchorTs);

			this.savePeriod(period);

			await this.getData();
		},
		// --- Time navigation (ALG-F2) ---
		// Guard: while reloading, the handlers are inert - the shift is always computed from the current window
		handleNavPrev(): void
		{
			if (this.isLoading || this.currentWindow === null)
			{
				return;
			}

			this.applyAnchor(this.currentWindow.from - 1);
		},
		handleNavNext(): void
		{
			// to is the exclusive end of the window = start of the next window
			if (this.isLoading || this.currentWindow === null)
			{
				return;
			}

			this.applyAnchor(this.currentWindow.to);
		},
		handleNavToday(): void
		{
			if (this.isLoading)
			{
				return;
			}

			this.applyAnchor(Math.floor(Date.now() / 1000));
		},
		applyAnchor(anchorTs: number): void
		{
			this.currentAnchorTs = anchorTs;
			this.store.setAnchor(anchorTs);
			void this.getData();
		},
		savePeriod(period: string): void
		{
			// persist the scale choice in user options (like F_STATE in the task list) -
			// the section restores the period on the next open (backend reads CUserOptions)
			Reflection.namespace('BX.userOptions')?.save?.('tasks.replication', 'section', 'period', period);
		},
		// --- Opening cards / row selection ---
		handleOpenTask(taskId: number): void
		{
			BX.Tasks?.V2?.Application?.TaskCard?.showFullCard({ taskId });
		},
		registerGridActions(): void
		{
			// non-reactive: the applier keeps its own state outside the Vue proxy
			this.gridActions = new ReplicationGridActions({
				gridId: this.gridId,
				getFilter: () => this.getFilterValues(),
				onApplied: () => this.handleBatchApplied(),
				onOpenTemplate: (templateId: number, openField: ?string) => this.handleOpenTemplate(templateId, openField),
				onOpenRepeat: (templateId: number) => this.handleOpenRepeat(templateId),
			});

			Reflection.namespace('BX.Tasks.V2').Replication = this.gridActions;
		},
		unregisterGridActions(): void
		{
			const namespace = Reflection.namespace('BX.Tasks.V2');
			if (namespace.Replication === this.gridActions)
			{
				delete namespace.Replication;
			}

			this.gridActions = null;
		},
		handleBatchApplied(): void
		{
			// after a batch - sync grid/schedule/agenda (selection resets on grid re-render)
			this.reloadGrid();
		},
		handleOpenTemplate(templateId: number, openField: ?string = null): void
		{
			// openField (Q-1, variant A): the card opens the replication sheet itself after rights hydration
			BX.Tasks?.V2?.Application?.TaskCard?.showFullCard({
				taskId: `template${templateId}`,
				...(openField ? { openField } : {}),
			});
		},
		handleOpenRepeat(templateId: number, section: ?string = null): void
		{
			BX.Tasks?.V2?.Application?.TaskCard?.showFullCard({
				taskId: `template${templateId}`,
				openReplicationSheet: true,
				// the column the user clicked names the setting - the sheet scrolls to it and highlights it
				...(section ? { replicationSheetSection: section } : {}),
			});
		},
	},
	template: `
		<div
			class="tasks-replication-section"
			data-testid="tasks-replication"
			:aria-busy="isLoading ? 'true' : undefined"
		>
			<Teleport v-if="graphSwitchTeleportTarget" :to="graphSwitchTeleportTarget">
				<GraphSwitch
					:isChecked="graphEnabled"
					:isDisabled="isLoading"
					@update:isChecked="handleGraphToggle"
				/>
			</Teleport>
			<Teleport v-if="navTeleportTarget" :to="navTeleportTarget">
				<PeriodNavigation
					:window="currentWindow"
					:period="currentPeriod"
					:tzOffset="tzOffset"
					:isLoading="isLoading"
					:isDisabled="!graphEnabled"
					data-testid="tasks-replication-period-nav"
					@prev="handleNavPrev"
					@next="handleNavNext"
					@today="handleNavToday"
				/>
			</Teleport>
			<div class="tasks-replication-section__layout">
				<div class="tasks-replication-section__main">
					<GridLoader
						v-if="isLoading && !hasGrid"
						:label="loc('TASKS_V2_REPLICATION_LOADING')"
						data-testid="tasks-replication-grid-loader"
					/>
					<RequestError
						v-if="gridLoadError"
						:message="loc('TASKS_V2_REPLICATION_GRID_LOAD_ERROR')"
						:retryLabel="loc('TASKS_V2_REPLICATION_RETRY')"
						testId="tasks-replication-grid-load-error"
						@retry="reloadGrid"
					/>
					<div
						ref="grid"
						class="tasks-replication-section__grid"
						data-testid="tasks-replication-grid"
					></div>
				</div>
				<template v-if="scheduleOpen">
					<div
						class="tasks-replication-section__scrim"
						data-testid="tasks-replication-schedule-scrim"
						aria-hidden="true"
						@click="closeSchedule"
					></div>
					<div
						:id="schedulePanelId"
						ref="schedulePanel"
						class="tasks-replication-section__side"
						data-testid="tasks-replication-schedule-dialog"
						role="dialog"
						:aria-label="loc('TASKS_V2_REPLICATION_SCHEDULE_DIALOG')"
						@keydown.esc.stop.prevent="closeSchedule"
					>
						<div class="tasks-replication-section__side-inner">
							<ReplicationAgenda
								:scope="AgendaScope.Section"
								:filter="filter"
								:roleId="agendaRoleId"
								:replicateStatus="agendaReplicateStatus"
								:replicateActive="agendaReplicateActive"
								:search="agendaSearch"
								:sliceFiltered="agendaSliceFiltered"
								v-model:range="agendaRange"
								v-model:statusFilter="agendaStatusFilter"
								:grouping="AgendaGrouping.Day"
								:variant="AgendaVariant.Panel"
								:tzOffset="tzOffset"
								canOpenRule
								@open-task="handleOpenTask"
								@open-rule="handleOpenTemplate"
								@close="closeSchedule"
							/>
						</div>
					</div>
				</template>
			</div>
			<RuleFields
				ref="ruleFields"
				:getGrid="() => this.$refs.grid"
				:userId="userId"
				@open-template="handleOpenTemplate"
				@open-repeat="handleOpenRepeat"
			/>
			<ScheduleFields
				ref="scheduleFields"
				:getGrid="() => this.$refs.grid"
				:store="store"
			/>
		</div>
	`,
};
