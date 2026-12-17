import { Dom, Event, Loc, Page, Reflection, Type } from 'main.core';
import { EventEmitter } from 'main.core.events';
import { sendData } from 'ui.analytics';
import { MessageBox, MessageBoxButtons } from 'ui.dialogs.messagebox';
import { Center as NotificationCenter } from 'ui.notification';
import { FeaturePromotersRegistry } from 'ui.info-helper';
import { Illustration as UiIllustration, IllustrationName } from 'ui.system.illustration.vue';
import { Alert } from 'ui.system.alert.vue';
import { AlertDesign } from 'ui.system.alert';
import { HeadlineMd, HeadlineXs, TextMd, TextSm } from 'ui.system.typography.vue';
import {
	AirButtonStyle as DialogButtonStyle,
	ButtonManager,
	type SystemMenuOptions,
} from 'ui.buttons';
import 'ui.sidepanel';
import { BitrixVue, defineComponent, type PropType } from 'ui.vue3';
import { Button as UiButton, AirButtonStyle, ButtonSize } from 'ui.vue3.components.button';
import { locMixin } from 'ui.vue3.mixins.loc-mixin';

import { AuditEventCardView } from '../component/event-card/event-card';
import { RetentionSettingsDialogView } from '../component/settings-panel/settings-panel';
import { LoadAuditSettings } from '../feature/load-settings/load-settings';
import { LoadAuditEventCard } from '../feature/open-card/open-card';
import {
	UpdateAuditSettings,
	type AuditSettingsUpdateState,
} from '../feature/update-settings/update-settings';
import { AuditService, type AuditServiceEndpointMap } from '../infrastructure/service/audit-service';
import { type AuditSettingsDto } from '../infrastructure/service/mappers';
import { ensureAuditLogStylesheet } from '../lib/stylesheet';
import { ensureUserProfileTooltip } from '../lib/user-profile-tooltip';

import './audit-log.css';

type RuntimeParamMap = { [key: string]: unknown };
type EndpointMap = AuditServiceEndpointMap & { [key: string]: string | undefined };
type AuditPageState =
	| 'ok'
	| 'empty'
	| 'disabled'
	| 'license_unavailable'
	| 'access_denied'
	| 'temporary_error'
;

export type AuditListViewState =
	| 'grid'
	| 'filtered_empty'
	| 'empty_history'
	| 'disabled'
	| 'license_unavailable'
	| 'access_denied'
	| 'temporary_error'
;

type AuditListStateContext = {
	state: AuditPageState,
	itemCount: number,
	filterApplied: boolean,
	historyAvailable?: boolean,
};

type AuditListStateMessage = {
	title: string,
	description: string,
};

type VueApplication = ReturnType<typeof BitrixVue.createApp>;

type InitialPage = {
	state: AuditPageState,
	page: number,
	pageSize: number,
	historyAvailable: boolean,
};

type SettingsMenuBootstrap = {
	enabled: boolean,
	labels: {
		enable: string,
		disable: string,
	},
};

type AuditLogParams = {
	mountId: string,
	noticeMountId: string | null,
	gridId: string,
	filterId: string,
	pageUrl: string,
	pageInstanceId: string,
	endpoints: EndpointMap,
	initialPage: InitialPage,
	settingsMenu: SettingsMenuBootstrap,
};

const MAX_PAGE_INSTANCE_ID_LENGTH = 1024;
const MAX_ENDPOINT_NAME_LENGTH = 160;
const MAX_ENDPOINT_KEY_LENGTH = 64;
const ENDPOINT_KEY_PATTERN = /^[a-z][\dA-Za-z]*$/;
const ENDPOINT_PATTERN = /^[a-z][\w.]*$/i;
const GRID_BEFORE_REQUEST_EVENT = 'Grid::beforeRequest';
const GRID_UPDATED_EVENT = 'Grid::updated';
const SLIDER_CLOSED_EVENT = 'SidePanel.Slider:onCloseComplete';
const SLIDER_OPENED_EVENT = 'SidePanel.Slider:onOpenComplete';
const FILTER_REQUEST_FIELDS = [
	'PERIOD_from',
	'PERIOD_to',
	'INITIATOR_USER',
	'INITIATOR_TYPE',
	'INITIATOR_ID',
	'EVENT_CODE',
	'TARGET_TYPE',
	'STORAGE_ID',
	'CHANNEL',
	'FIND',
];
const SETTINGS_MENU_BUTTON_SELECTOR = '[data-testid="disk-audit-log-settings-menu-open"]';
const TOGGLE_AUDIT_EVENT = 'Disk.AuditLog:toggle';
const CHANGE_RETENTION_EVENT = 'Disk.AuditLog:changeRetention';
const AUDIT_LOG_FEATURE_ID = 'disk_audit_log';
const instances = new WeakMap<HTMLElement, AuditLogApplication>();
const pageStates = new Set<AuditPageState>([
	'ok',
	'empty',
	'disabled',
	'license_unavailable',
	'access_denied',
	'temporary_error',
]);
const successfulInitialStates = new Set<AuditPageState>(['ok', 'empty', 'disabled']);

function normalizeEndpoints(value: unknown): EndpointMap | null
{
	if (!Type.isPlainObject(value))
	{
		return null;
	}

	const endpoints: EndpointMap = {};
	for (const [name, endpoint] of Object.entries(value as RuntimeParamMap))
	{
		if (
			!Type.isStringFilled(name)
			|| name.length > MAX_ENDPOINT_KEY_LENGTH
			|| !ENDPOINT_KEY_PATTERN.test(name)
			|| !Type.isStringFilled(endpoint)
			|| endpoint.length > MAX_ENDPOINT_NAME_LENGTH
			|| !ENDPOINT_PATTERN.test(endpoint)
		)
		{
			return null;
		}

		Object.defineProperty(endpoints, name, {
			value: endpoint,
			enumerable: true,
		});
	}

	return Object.freeze(endpoints);
}

function normalizePageInstanceId(value: unknown): string | null
{
	return Type.isStringFilled(value) && value.length <= MAX_PAGE_INSTANCE_ID_LENGTH ? value : null;
}

function normalizeInitialPage(value: unknown): InitialPage | null
{
	if (!Type.isPlainObject(value))
	{
		return null;
	}

	const page = value as RuntimeParamMap;
	if (
		!Type.isStringFilled(page.state)
		|| !pageStates.has(page.state as AuditPageState)
		|| !Type.isInteger(page.page)
		|| page.page < 1
		|| !Type.isInteger(page.pageSize)
		|| page.pageSize < 1
	)
	{
		return null;
	}

	return Object.freeze({
		state: page.state as AuditPageState,
		page: page.page,
		pageSize: page.pageSize,
		historyAvailable: page.historyAvailable === true,
	});
}

function normalizeSettingsMenu(value: unknown): SettingsMenuBootstrap | null
{
	if (!Type.isPlainObject(value))
	{
		return null;
	}

	const settingsMenu = value as RuntimeParamMap;
	if (!Type.isBoolean(settingsMenu.enabled) || !Type.isPlainObject(settingsMenu.labels))
	{
		return null;
	}

	const labels = settingsMenu.labels as RuntimeParamMap;
	if (
		!Type.isStringFilled(labels.enable)
		|| !Type.isStringFilled(labels.disable)
	)
	{
		return null;
	}

	return Object.freeze({
		enabled: settingsMenu.enabled,
		labels: Object.freeze({
			enable: labels.enable,
			disable: labels.disable,
		}),
	});
}

function normalizeParams(value: unknown): AuditLogParams | null
{
	if (!Type.isPlainObject(value))
	{
		return null;
	}

	const params = value as RuntimeParamMap;
	const endpoints = normalizeEndpoints(params.endpoints);
	const pageInstanceId = normalizePageInstanceId(params.pageInstanceId);
	const initialPage = normalizeInitialPage(params.initialPage);
	const settingsMenu = normalizeSettingsMenu(params.settingsMenu);
	if (
		!Type.isStringFilled(params.mountId)
		|| !Type.isStringFilled(params.gridId)
		|| !Type.isStringFilled(params.filterId)
		|| !Type.isStringFilled(params.pageUrl)
		|| endpoints === null
		|| pageInstanceId === null
		|| initialPage === null
		|| settingsMenu === null
	)
	{
		return null;
	}

	return Object.freeze({
		mountId: params.mountId,
		noticeMountId: Type.isStringFilled(params.noticeMountId) ? params.noticeMountId : null,
		gridId: params.gridId,
		filterId: params.filterId,
		pageUrl: params.pageUrl,
		pageInstanceId,
		endpoints,
		initialPage,
		settingsMenu,
	});
}

type CustomEventBus = {
	addCustomEvent: (target: unknown, name: string, handler: Function) => void,
	removeCustomEvent: (target: unknown, name: string, handler: Function) => void,
};

type GridRequest = {
	gridId?: string,
	url?: string,
	data?: { [key: string]: unknown },
	cancelRequest?: boolean,
};

type AnalyticsRequestKind = 'opening' | 'filter';

type GridInstance = {
	reloadTable?: (
		method: string,
		data: { [key: string]: unknown },
		callback?: boolean,
		url?: string,
	) => void,
};

type StandardFilter = {
	getFilterFieldsValues?: () => { [key: string]: unknown },
	isSetOutside?: () => boolean,
	resetFilter?: () => void,
	getSearch?: () => { getInput?: () => HTMLInputElement | null },
};

type SidePanelSlider = {
	getUrl?: () => string,
	getContentContainer?: () => HTMLElement,
	reload?: () => void,
};

type SidePanelInstance = {
	open: (url: string, options: {
		width: number,
		cacheable: boolean,
		allowChangeHistory: boolean,
		contentCallback: (slider: SidePanelSlider) => HTMLElement,
		events: { onCloseComplete: () => void },
	}) => void,
	isOpen?: () => boolean,
	getTopSlider?: () => SidePanelSlider | null,
	getSliderByWindow?: (targetWindow: Window) => SidePanelSlider | null,
};

function getEventBus(): CustomEventBus | null
{
	const bx = Reflection.getClass('BX') as CustomEventBus | null;
	if (!bx || !Type.isFunction(bx.addCustomEvent) || !Type.isFunction(bx.removeCustomEvent))
	{
		return null;
	}

	return bx;
}

function getGridInstance(gridId: string): GridInstance | null
{
	const manager = Reflection.getClass('BX.Main.gridManager') as {
		getById?: (id: string) => { instance?: GridInstance } | null,
	} | null;
	if (!manager || !Type.isFunction(manager.getById))
	{
		return null;
	}

	return manager.getById(gridId)?.instance ?? null;
}

function getFilterById(filterId: string): StandardFilter | null
{
	const manager = Reflection.getClass('BX.Main.filterManager') as {
		getById?: (id: string) => StandardFilter | null,
	} | null;
	if (!manager || !Type.isFunction(manager.getById))
	{
		return null;
	}

	return manager.getById(filterId) ?? null;
}

function isFilterValueFilled(value: unknown): boolean
{
	if (Type.isArray(value))
	{
		return value.length > 0;
	}

	if (Type.isPlainObject(value))
	{
		return Object.keys(value as RuntimeParamMap).length > 0;
	}

	return !Type.isNil(value) && value !== '';
}

function isAppliedFilterEntry([name, value]: [string, unknown]): boolean
{
	return !(name === 'PERIOD_datesel' && value === 'NONE') && isFilterValueFilled(value);
}

export function resolveAuditFilterContext(
	values: { [key: string]: unknown },
): { applied: boolean }
{
	return {
		applied: Object.entries(values).some((entry) => isAppliedFilterEntry(entry)),
	};
}

function getFilterContext(filterId: string): { applied: boolean }
{
	const filter = getFilterById(filterId);
	if (filter === null || !Type.isFunction(filter.getFilterFieldsValues))
	{
		return { applied: false };
	}

	return resolveAuditFilterContext(filter.getFilterFieldsValues());
}

function getFilterRequestData(filterId: string): { [key: string]: unknown } | null
{
	const filter = getFilterById(filterId);
	if (filter === null || !Type.isFunction(filter.getFilterFieldsValues))
	{
		return null;
	}

	const values = filter.getFilterFieldsValues();
	const requestData: { [key: string]: unknown } = {};
	for (const field of FILTER_REQUEST_FIELDS)
	{
		if (
			Object.prototype.hasOwnProperty.call(values, field)
			&& isFilterValueFilled(values[field])
		)
		{
			requestData[field] = values[field];
		}
	}

	return requestData;
}

function resolveEmptyListViewState(context: AuditListStateContext): AuditListViewState
{
	return context.filterApplied ? 'filtered_empty' : 'empty_history';
}

export function resolveAuditListViewState(context: AuditListStateContext): AuditListViewState
{
	const { state, itemCount, historyAvailable, filterApplied } = context;
	if (state === 'ok')
	{
		return itemCount > 0 ? 'grid' : 'filtered_empty';
	}

	if (state === 'empty')
	{
		return resolveEmptyListViewState(context);
	}

	// Switched off after it once collected events, the journal keeps listing them; with nothing
	// left to list it asks to switch recording on, as before the first switch on.
	if (state === 'disabled')
	{
		if (historyAvailable !== true)
		{
			return 'disabled';
		}

		if (itemCount > 0)
		{
			return 'grid';
		}

		return filterApplied ? 'filtered_empty' : 'disabled';
	}

	if (state === 'license_unavailable' || state === 'access_denied')
	{
		return state;
	}

	return 'temporary_error';
}

const listStateMessages = Object.freeze<Record<Exclude<AuditListViewState, 'grid'>, AuditListStateMessage>>({
	filtered_empty: {
		title: 'DISK_AUDIT_LOG_LIST_STATE_FILTERED_EMPTY_TITLE',
		description: 'DISK_AUDIT_LOG_LIST_STATE_FILTERED_EMPTY_DESCRIPTION',
	},
	empty_history: {
		title: 'DISK_AUDIT_LOG_LIST_STATE_EMPTY_TITLE',
		description: 'DISK_AUDIT_LOG_LIST_STATE_EMPTY_DESCRIPTION',
	},
	disabled: {
		title: 'DISK_AUDIT_LOG_LIST_STATE_DISABLED_TITLE',
		description: 'DISK_AUDIT_LOG_LIST_STATE_DISABLED_DESCRIPTION',
	},
	license_unavailable: {
		title: 'DISK_AUDIT_LOG_LIST_STATE_LICENSE_TITLE',
		description: 'DISK_AUDIT_LOG_LIST_STATE_LICENSE_DESCRIPTION',
	},
	access_denied: {
		title: 'DISK_AUDIT_LOG_LIST_STATE_ACCESS_TITLE',
		description: 'DISK_AUDIT_LOG_LIST_STATE_ACCESS_DESCRIPTION',
	},
	temporary_error: {
		title: 'DISK_AUDIT_LOG_LIST_STATE_ERROR_TITLE',
		description: 'DISK_AUDIT_LOG_LIST_STATE_ERROR_DESCRIPTION',
	},
});

// States drawn with a mascot picture of the extension instead of a library illustration.
const PICTURE_STATES: ReadonlySet<string> = new Set(['disabled', 'license_unavailable']);
const GRID_STUB_ILLUSTRATIONS: Readonly<Record<string, string>> = Object.freeze({
	filtered_empty: IllustrationName.EMPTY_SEARCH,
});
// A journal that is on but has nothing yet shows the check it was turned on with: a picture of the
// extension, the library has no plain green check.
const GRID_STUB_PICTURES: ReadonlySet<string> = new Set(['empty_history']);
const STATE_ILLUSTRATIONS: Readonly<Record<string, string>> = Object.freeze({
	access_denied: IllustrationName.LOCK__WARNING,
	temporary_error: IllustrationName.REFRESH_ISSUE,
});

export const AuditListStateView = defineComponent({
	name: 'DiskAuditListStateView',
	components: {
		HeadlineMd,
		HeadlineXs,
		TextMd,
		TextSm,
		UiButton,
		UiIllustration,
	},
	props: {
		state: {
			type: String as PropType<Exclude<AuditListViewState, 'grid'>>,
			required: true,
		},
		canEnable: {
			type: Boolean,
			default: false,
		},
	},
	emits: ['enable', 'retry', 'reset'],
	setup(): Object
	{
		return {
			AirButtonStyle,
			ButtonSize,
			IllustrationName,
		};
	},
	computed: {
		message(): AuditListStateMessage
		{
			return listStateMessages[this.state];
		},
		hasPicture(): boolean
		{
			return PICTURE_STATES.has(this.state);
		},
		// The states over the grid stub: the filtered one with a library illustration, the enabled
		// journal without actions with a picture of its own.
		gridStubIllustration(): string | null
		{
			return GRID_STUB_ILLUSTRATIONS[this.state] ?? null;
		},
		hasGridStubPicture(): boolean
		{
			return GRID_STUB_PICTURES.has(this.state);
		},
		// States without a mascot of their own take the matching 3D illustration.
		illustration(): string | null
		{
			return STATE_ILLUSTRATIONS[this.state] ?? null;
		},
		// A state with a picture takes the type sizes of the filtered state: both are full empty states.
		headlineComponent(): string
		{
			return this.hasPicture || this.illustration !== null ? 'HeadlineMd' : 'HeadlineXs';
		},
		textComponent(): string
		{
			return this.hasPicture || this.illustration !== null ? 'TextMd' : 'TextSm';
		},
		role(): string
		{
			return this.state === 'temporary_error' ? 'alert' : 'status';
		},
	},
	methods: {
		showLicense(): void
		{
			FeaturePromotersRegistry.getPromoter({ featureId: AUDIT_LOG_FEATURE_ID }).show();
		},
	},
	template: `
		<div
			class="disk-audit-log-list-state"
			:data-state="state"
			:data-testid="'disk-audit-log-state'"
			:role="role"
			aria-live="polite"
		>
			<div v-if="gridStubIllustration !== null || hasGridStubPicture" class="disk-audit-log-list-state__content">
				<div
					v-if="hasGridStubPicture"
					class="disk-audit-log-list-state__picture"
					:class="'--' + state.replaceAll('_', '-')"
					aria-hidden="true"
				></div>
				<UiIllustration
					v-else
					class="disk-audit-log-list-state__illustration"
					:name="gridStubIllustration"
					:size="112"
				/>
				<HeadlineMd align="center">{{ loc(message.title) }}</HeadlineMd>
				<TextMd class="disk-audit-log-list-state__description" align="center">
					{{ loc(message.description) }}
				</TextMd>
				<div v-if="state === 'filtered_empty'" class="disk-audit-log-list-state__action">
					<UiButton
						:dataset="{ testid: 'disk-audit-log-reset-filter' }"
						:text="loc('DISK_AUDIT_LOG_LIST_STATE_FILTERED_RESET')"
						:size="ButtonSize.LARGE"
						:style="AirButtonStyle.OUTLINE_NO_ACCENT"
						@click="$emit('reset')"
					/>
				</div>
			</div>
			<div v-else class="disk-audit-log-list-state__content">
				<div
					v-if="hasPicture"
					class="disk-audit-log-list-state__picture"
					:class="'--' + state.replaceAll('_', '-')"
					aria-hidden="true"
				></div>
				<UiIllustration
					v-else-if="illustration !== null"
					class="disk-audit-log-list-state__illustration"
					:name="illustration"
					:size="112"
				/>
				<component :is="headlineComponent" align="center">{{ loc(message.title) }}</component>
				<component :is="textComponent" class="disk-audit-log-list-state__description" align="center">
					{{ loc(message.description) }}
				</component>
				<UiButton
					v-if="state === 'disabled'"
					:dataset="{ testid: 'disk-audit-log-enable' }"
					:disabled="!canEnable"
					:text="loc('DISK_AUDIT_LOG_LIST_ENABLE')"
					:size="ButtonSize.LARGE"
					:style="AirButtonStyle.FILLED"
					@click="$emit('enable')"
				/>
				<UiButton
					v-if="state === 'temporary_error'"
					:dataset="{ testid: 'disk-audit-log-retry' }"
					:text="loc('DISK_AUDIT_LOG_LIST_STATE_ERROR_RETRY')"
					:size="ButtonSize.LARGE"
					:style="AirButtonStyle.FILLED"
					@click="$emit('retry')"
				/>
				<UiButton
					v-if="state === 'license_unavailable'"
					:dataset="{ testid: 'disk-audit-log-license' }"
					:text="loc('DISK_AUDIT_LOG_LIST_STATE_LICENSE_BUTTON')"
					:size="ButtonSize.LARGE"
					:style="AirButtonStyle.FILLED"
					@click="showLicense"
				/>
				<TextSm
					v-if="state === 'license_unavailable'"
					class="disk-audit-log-list-state__hint"
					align="center"
				>
					{{ loc('DISK_AUDIT_LOG_LIST_STATE_LICENSE_HINT') }}
				</TextSm>
			</div>
		</div>
	`,
});

function getSidePanelInstanceFromWindow(targetWindow: Window): SidePanelInstance | null
{
	try
	{
		const bx = (targetWindow as Window & {
			BX?: { SidePanel?: { Instance?: SidePanelInstance } },
		}).BX;
		const instance = bx?.SidePanel?.Instance ?? null;

		return instance && Type.isFunction(instance.open) ? instance : null;
	}
	catch
	{
		return null;
	}
}

export function resolveSidePanelInstance(currentWindow: Window = window): SidePanelInstance | null
{
	const windows: Window[] = [];
	let parentWindow: Window | null = null;
	let topWindow: Window | null = null;

	try
	{
		parentWindow = currentWindow.parent;
	}
	catch
	{
		parentWindow = null;
	}

	try
	{
		topWindow = currentWindow.top;
	}
	catch
	{
		topWindow = null;
	}

	if (parentWindow !== null && parentWindow !== currentWindow)
	{
		windows.push(parentWindow);
	}

	if (topWindow !== null && topWindow !== currentWindow && !windows.includes(topWindow))
	{
		windows.push(topWindow);
	}

	windows.push(currentWindow);

	for (const candidate of windows)
	{
		const instance = getSidePanelInstanceFromWindow(candidate);
		if (instance !== null)
		{
			return instance;
		}
	}

	return null;
}

function getSidePanelInstance(): SidePanelInstance | null
{
	const instance = Reflection.getClass('BX.SidePanel.Instance') as SidePanelInstance | null;
	if (instance && Type.isFunction(instance.open))
	{
		return instance;
	}

	return resolveSidePanelInstance();
}

export function reloadCurrentAuditView(pageUrl: string, currentWindow: Window = window): void
{
	const sidePanel = currentWindow === window ? getSidePanelInstance() : resolveSidePanelInstance(currentWindow);
	const currentSlider = sidePanel?.getSliderByWindow?.(currentWindow);
	if (currentSlider !== null && Type.isFunction(currentSlider?.reload))
	{
		currentSlider.reload();

		return;
	}

	Page.redirect(pageUrl);
}

function getGridId(grid: unknown): string | null
{
	if (!Type.isObjectLike(grid))
	{
		return null;
	}

	const candidate = grid as { getId?: () => unknown, getContainerId?: () => unknown };
	const id = Type.isFunction(candidate.getId)
		? candidate.getId()
		: (Type.isFunction(candidate.getContainerId) ? candidate.getContainerId() : null);

	return Type.isStringFilled(id) ? id : null;
}

export const AuditHistoryNoticeView = defineComponent({
	name: 'DiskAuditHistoryNotice',
	components: {
		Alert,
		HeadlineXs,
		TextSm,
		UiButton,
	},
	props: {
		canEnable: {
			type: Boolean,
			default: false,
		},
	},
	emits: ['enable'],
	setup(): Object
	{
		return {
			AirButtonStyle,
			AlertDesign,
			ButtonSize,
		};
	},
	template: `
		<Alert :design="AlertDesign.tintedWarning">
			<div
				class="disk-audit-log__notice-content"
				data-testid="disk-audit-log-history-notice"
				role="status"
			>
				<div class="disk-audit-log__notice-picture" aria-hidden="true"></div>
				<div class="disk-audit-log__notice-text">
					<HeadlineXs>{{ loc('DISK_AUDIT_LOG_LIST_HISTORY_NOTICE_TITLE') }}</HeadlineXs>
					<TextSm>{{ loc('DISK_AUDIT_LOG_LIST_HISTORY_NOTICE_DESCRIPTION') }}</TextSm>
				</div>
				<UiButton
					v-if="canEnable"
					:dataset="{ testid: 'disk-audit-log-enable' }"
					:text="loc('DISK_AUDIT_LOG_LIST_HISTORY_NOTICE_ENABLE')"
					:size="ButtonSize.MEDIUM"
					:style="AirButtonStyle.FILLED"
					@click="$emit('enable')"
				/>
			</div>
		</Alert>
	`,
});

export class AuditLogApplication
{
	#mount: HTMLElement;
	#params: AuditLogParams;
	#service: AuditService;
	#loadEventCard: LoadAuditEventCard;
	#eventCardView: AuditEventCardView | null = null;
	#eventBus: CustomEventBus | null = null;
	#currentPageState: AuditPageState;
	#latestRequestId: number = 0;
	#latestRequestUrl: string;
	#analyticsRequest: { id: number, kind: AnalyticsRequestKind } | null = null;
	#disposed: boolean = false;
	#eventCardRequestId: number = 0;
	#beforeRequestHandler: ((grid: unknown, request: GridRequest) => void) | null = null;
	#updatedHandler: ((grid: unknown) => void) | null = null;
	#ownSlider: SidePanelSlider | null = null;
	#sliderClosedHandler: (() => void) | null = null;
	#sliderOpenedHandler: (() => void) | null = null;
	#sliderWasClosed: boolean = false;
	#pageHideHandler: (() => void) | null = null;
	#rowClickHandler: ((event: MouseEvent) => void) | null = null;
	#rowKeydownHandler: ((event: KeyboardEvent) => void) | null = null;
	#eventCardTrigger: HTMLElement | null = null;
	#toggleAuditHandler: (() => void) | null = null;
	#changeRetentionHandler: (() => void) | null = null;
	#retentionDialogView: RetentionSettingsDialogView | null = null;
	#disableConfirmationDialog: MessageBox | null = null;
	#disableConfirmationResolve: ((answer: boolean) => void) | null = null;
	#settingsActionPending: boolean = false;
	#stateMount: HTMLElement | null = null;
	#stateApplication: VueApplication | null = null;
	#historyAvailable: boolean = false;
	#noticeMount: HTMLElement | null = null;
	#noticeApplication: VueApplication | null = null;

	constructor(mount: HTMLElement, params: AuditLogParams)
	{
		this.#mount = mount;
		this.#params = params;
		this.#service = new AuditService(params.endpoints);
		this.#loadEventCard = new LoadAuditEventCard(this.#service);
		this.#latestRequestUrl = params.pageUrl;
		this.#currentPageState = params.initialPage.state;
		this.#historyAvailable = params.initialPage.historyAvailable;
	}

	start(): void
	{
		this.#renderInitialListState();
		this.#bindSettingsAction();
		this.#subscribe();
		const viewState = this.#refreshListState();
		if (this.#params.settingsMenu.enabled)
		{
			this.#reportListOpening(viewState);
		}
		void this.#recordPageOpened();
	}

	dispose(): void
	{
		this.#destroy();
	}

	#destroy(): void
	{
		if (this.#disposed)
		{
			return;
		}

		this.#disposed = true;
		if (this.#eventBus)
		{
			if (this.#beforeRequestHandler)
			{
				this.#eventBus.removeCustomEvent(window, GRID_BEFORE_REQUEST_EVENT, this.#beforeRequestHandler);
			}

			if (this.#updatedHandler)
			{
				this.#eventBus.removeCustomEvent(window, GRID_UPDATED_EVENT, this.#updatedHandler);
			}

			if (this.#ownSlider && this.#sliderClosedHandler && this.#sliderOpenedHandler)
			{
				this.#eventBus.removeCustomEvent(this.#ownSlider, SLIDER_CLOSED_EVENT, this.#sliderClosedHandler);
				this.#eventBus.removeCustomEvent(this.#ownSlider, SLIDER_OPENED_EVENT, this.#sliderOpenedHandler);
			}
		}

		if (this.#pageHideHandler)
		{
			Event.unbind(window, 'pagehide', this.#pageHideHandler);
		}

		if (this.#rowClickHandler)
		{
			Event.unbind(this.#mount, 'click', this.#rowClickHandler);
		}

		if (this.#rowKeydownHandler)
		{
			Event.unbind(this.#mount, 'keydown', this.#rowKeydownHandler);
		}

		if (this.#toggleAuditHandler)
		{
			EventEmitter.unsubscribe(TOGGLE_AUDIT_EVENT, this.#toggleAuditHandler);
		}

		if (this.#changeRetentionHandler)
		{
			EventEmitter.unsubscribe(CHANGE_RETENTION_EVENT, this.#changeRetentionHandler);
		}

		this.#eventCardRequestId++;
		this.#eventCardView?.dispose();
		this.#eventCardView = null;
		this.#closeDisableConfirmation();
		this.#retentionDialogView?.dispose();
		this.#retentionDialogView = null;
		this.#disposeStateView();
		this.#disposeHistoryNotice();
		this.#eventBus = null;
		this.#beforeRequestHandler = null;
		this.#updatedHandler = null;
		this.#ownSlider = null;
		this.#sliderClosedHandler = null;
		this.#sliderOpenedHandler = null;
		this.#pageHideHandler = null;
		this.#rowClickHandler = null;
		this.#eventCardTrigger = null;
		this.#toggleAuditHandler = null;
		this.#changeRetentionHandler = null;
		instances.delete(this.#mount);
	}

	#renderInitialListState(): void
	{
		if (
			(this.#params.initialPage.state === 'disabled' && !this.#historyAvailable)
			|| this.#params.initialPage.state === 'temporary_error'
			|| this.#params.initialPage.state === 'license_unavailable'
			|| this.#params.initialPage.state === 'access_denied'
		)
		{
			this.#renderListState(this.#params.initialPage.state);
		}
	}

	#renderListState(state: AuditListViewState): void
	{
		this.#mount.dataset.auditUiState = state;
		const isGridState = state === 'grid'
			|| state === 'filtered_empty'
			|| state === 'empty_history'
		;
		const grid = this.#mount.querySelector('[data-role="disk-audit-log-grid"]');
		if (Type.isElementNode(grid))
		{
			(grid as HTMLElement).hidden = !isGridState;
		}

		this.#stateApplication?.unmount();
		this.#stateApplication = null;
		this.#mount.querySelectorAll<HTMLElement>('.disk-audit-log__state').forEach((node) => Dom.remove(node));
		const isGridStubState = state === 'filtered_empty' || state === 'empty_history';
		const nativeEmptyState = Type.isElementNode(grid)
			? grid.querySelector('.disk-audit-log__empty')
			: null
		;
		if (Type.isElementNode(nativeEmptyState))
		{
			(nativeEmptyState as HTMLElement).hidden = false;
			nativeEmptyState
				.querySelectorAll<HTMLElement>(
					'.disk-audit-log__empty_title, .disk-audit-log__empty_description',
				)
				.forEach((node) => {
					node.toggleAttribute('hidden', isGridStubState);
				})
			;
		}

		if (state === 'grid')
		{
			if (this.#stateMount !== null)
			{
				Dom.remove(this.#stateMount);
				this.#stateMount = null;
			}

			return;
		}

		if (this.#stateMount === null)
		{
			this.#stateMount = document.createElement('div');
			this.#stateMount.className = 'disk-audit-log__vue-state';
		}

		if (isGridStubState && Type.isElementNode(nativeEmptyState))
		{
			Dom.append(this.#stateMount, nativeEmptyState);
		}
		else if (isGridStubState && Type.isElementNode(grid))
		{
			Dom.append(this.#stateMount, grid);
		}
		else
		{
			Dom.prepend(this.#stateMount, this.#mount);
		}

		this.#stateApplication = BitrixVue.createApp(AuditListStateView, {
			state,
			canEnable: Type.isStringFilled(this.#params.endpoints.updateSettings),
			onEnable: (): void => this.#requestEnableAudit(),
			onRetry: (): void => this.#retryList(),
			onReset: (): void => this.#resetFilter(),
		});
		this.#stateApplication.mixin(locMixin);
		this.#stateApplication.mount(this.#stateMount);
	}

	// The reset goes through the filter itself, so its presets, search field and saved state
	// stay in step; the focus lands on the search the action belongs to (WCAG 2.4.3).
	#resetFilter(): void
	{
		const filter = getFilterById(this.#params.filterId);
		if (filter === null || !Type.isFunction(filter.resetFilter))
		{
			return;
		}

		filter.resetFilter();
		filter.getSearch?.()?.getInput?.()?.focus();
	}

	#disposeStateView(): void
	{
		this.#stateApplication?.unmount();
		this.#stateApplication = null;
		if (this.#stateMount !== null)
		{
			Dom.remove(this.#stateMount);
			this.#stateMount = null;
		}
	}

	#retryList(): void
	{
		if (getGridInstance(this.#params.gridId) === null)
		{
			Page.redirect(this.#params.pageUrl);

			return;
		}

		this.#reloadLatestPage();
	}

	// The button of the switched-off state only turns the journal on: if someone has turned it on
	// meanwhile, the view is brought up to date instead of offering to turn it off.
	#requestEnableAudit(): void
	{
		void this.#toggleAudit({ onlyEnable: true });
	}

	#bindSettingsAction(): void
	{
		const button = this.#mount.ownerDocument.querySelector(SETTINGS_MENU_BUTTON_SELECTOR);
		const title = Loc.getMessage('DISK_AUDIT_LOG_SETTINGS_OPEN');
		if (Type.isElementNode(button) && Type.isStringFilled(title))
		{
			button.setAttribute('title', title);
			button.setAttribute('aria-label', title);
		}

		this.#toggleAuditHandler = (): void => {
			if (this.#leaveIfDetached())
			{
				return;
			}

			void this.#toggleAudit();
		};
		EventEmitter.subscribe(TOGGLE_AUDIT_EVENT, this.#toggleAuditHandler);
		this.#changeRetentionHandler = (): void => this.#openRetentionDialog();
		EventEmitter.subscribe(CHANGE_RETENTION_EVENT, this.#changeRetentionHandler);
		this.#updateSettingsMenu(this.#params.settingsMenu.enabled);
	}

	async #toggleAudit({ onlyEnable = false }: { onlyEnable?: boolean } = {}): Promise<void>
	{
		if (this.#disposed || this.#settingsActionPending)
		{
			return;
		}

		this.#settingsActionPending = true;
		try
		{
			const settings = await this.#loadEditableSettings();
			if (settings === null || this.#disposed)
			{
				return;
			}

			if (settings.enabled && onlyEnable)
			{
				this.#updateSettingsMenu(settings.enabled);
				this.#refreshAuditView();

				return;
			}

			if (settings.enabled && !await this.#confirmAuditDisable())
			{
				return;
			}

			if (this.#disposed)
			{
				return;
			}

			const updateResult = await new UpdateAuditSettings(this.#service).execute({
				enabled: !settings.enabled,
			});
			if (this.#disposed)
			{
				return;
			}

			if (updateResult.state === 'saved' && updateResult.settings !== null)
			{
				this.#handleSettingsSaved(updateResult.settings);

				return;
			}

			this.#notifySettingsError(updateResult.state);
		}
		finally
		{
			this.#settingsActionPending = false;
		}
	}

	// The settings the current user may change, or null once the reason they cannot has been shown.
	async #loadEditableSettings(): Promise<AuditSettingsDto | null>
	{
		const loadResult = await new LoadAuditSettings(this.#service).execute();
		if (this.#disposed)
		{
			return null;
		}

		if (loadResult.state !== 'ready' || loadResult.settings === null)
		{
			this.#notifySettingsError(loadResult.state === 'ready' ? 'temporary_error' : loadResult.state);

			return null;
		}

		const settings = loadResult.settings;
		if (settings.licenseAvailable === false)
		{
			this.#notifySettingsError('license_unavailable');

			return null;
		}

		if (settings.canEditSettings !== true)
		{
			this.#notifySettingsError('access_denied');

			return null;
		}

		return settings;
	}

	#confirmAuditDisable(): Promise<boolean>
	{
		if (this.#disposed || this.#disableConfirmationDialog !== null)
		{
			return Promise.resolve(false);
		}

		return new Promise((resolve) => {
			const finish = (answer: boolean): void => {
				if (this.#disableConfirmationResolve === resolve)
				{
					this.#disableConfirmationResolve = null;
					this.#disableConfirmationDialog = null;
					resolve(answer);
				}
			};

			this.#disableConfirmationResolve = resolve;
			const dialog = new MessageBox({
				title: Loc.getMessage('DISK_AUDIT_LOG_DISABLE_CONFIRM_TITLE'),
				message: Loc.getMessage('DISK_AUDIT_LOG_DISABLE_CONFIRM_DESCRIPTION'),
				modal: true,
				buttons: MessageBoxButtons.OK_CANCEL,
				okCaption: Loc.getMessage('DISK_AUDIT_LOG_DISABLE_CONFIRM_OK'),
				cancelCaption: Loc.getMessage('DISK_AUDIT_LOG_DISABLE_CONFIRM_CANCEL'),
				useAirDesign: true,
				onOk: (): boolean => {
					finish(true);

					return true;
				},
				onCancel: (): boolean => {
					finish(false);

					return true;
				},
				popupOptions: {
					events: {
						onPopupClose: (): void => finish(false),
						onPopupAfterClose: (): void => this.#restoreSettingsMenuFocus(),
					},
				},
			});
			dialog.getOkButton().setStyle(DialogButtonStyle.FILLED_ALERT);
			this.#disableConfirmationDialog = dialog;
			dialog.show();
			const popupContainer = dialog.getPopupWindow().getPopupContainer();
			if (Type.isElementNode(popupContainer))
			{
				Dom.addClass(popupContainer, 'disk-audit-log-disable-confirmation');
				Dom.attr(popupContainer, {
					'aria-modal': 'true',
					'data-testid': 'disk-audit-log-disable-confirmation',
				});
			}
		});
	}

	#closeDisableConfirmation(): void
	{
		const resolve = this.#disableConfirmationResolve;
		const dialog = this.#disableConfirmationDialog;
		this.#disableConfirmationResolve = null;
		this.#disableConfirmationDialog = null;
		resolve?.(false);
		dialog?.close();
	}

	#restoreSettingsMenuFocus(): void
	{
		if (this.#disposed)
		{
			return;
		}

		setTimeout(() => {
			const button = this.#mount.ownerDocument.querySelector<HTMLElement>(SETTINGS_MENU_BUTTON_SELECTOR);
			button?.focus();
		}, 0);
	}

	#updateSettingsMenu(enabled: boolean): void
	{
		const buttonNode = this.#mount.ownerDocument.querySelector(SETTINGS_MENU_BUTTON_SELECTOR);
		const buttonUniqid = Type.isElementNode(buttonNode) ? buttonNode.dataset.btnUniqid : null;
		const button = Type.isStringFilled(buttonUniqid) ? ButtonManager.getByUniqid(buttonUniqid) : null;
		if (button === null)
		{
			return;
		}

		const labels = this.#params.settingsMenu.labels;
		const options: SystemMenuOptions = {
			id: 'disk-audit-log-settings-menu',
			items: [
				{
					title: Loc.getMessage('DISK_AUDIT_LOG_SETTINGS_RETENTION') ?? '',
					onClick: (): void => {
						EventEmitter.emit(CHANGE_RETENTION_EVENT);
					},
					dataset: { testid: 'disk-audit-log-change-retention' },
				},
				{
					title: enabled ? labels.disable : labels.enable,
					onClick: (): void => {
						EventEmitter.emit(TOGGLE_AUDIT_EVENT);
					},
					dataset: {
						testid: 'disk-audit-log-toggle',
					},
					...(enabled ? { design: 'alert' } : {}),
				},
			],
		};
		button.setSystemMenu(options);
	}

	#notifySettingsError(state: AuditSettingsUpdateState): void
	{
		const supportedState = [
			'access_denied',
			'license_unavailable',
			'blocked',
			'temporary_error',
		].includes(state)
			? state
			: 'temporary_error'
		;
		NotificationCenter.notify({
			content: Loc.getMessage(`DISK_AUDIT_LOG_SETTINGS_ERROR_${supportedState.toUpperCase()}`) ?? '',
		});
	}

	#openRetentionDialog(): void
	{
		if (
			this.#disposed
			|| this.#settingsActionPending
			|| this.#retentionDialogView !== null
			|| !Type.isStringFilled(this.#params.endpoints.getSettings)
			|| !Type.isStringFilled(this.#params.endpoints.updateSettings)
		)
		{
			return;
		}

		this.#retentionDialogView = new RetentionSettingsDialogView(
			new LoadAuditSettings(this.#service),
			new UpdateAuditSettings(this.#service),
			{
				onSaved: (settings): void => {
					this.#updateSettingsMenu(settings.enabled);
					NotificationCenter.notify({
						content: Loc.getMessage('DISK_AUDIT_LOG_SETTINGS_SAVED_SUCCESS') ?? '',
					});
					this.#refreshAuditView();
				},
				onClose: (): void => {
					this.#retentionDialogView = null;
					this.#restoreSettingsMenuFocus();
				},
			},
		);
	}

	#handleSettingsSaved(settings: AuditSettingsDto): void
	{
		this.#updateSettingsMenu(settings.enabled);
		this.#historyAvailable = !settings.enabled && settings.wasEverEnabled;
		NotificationCenter.notify({
			content: Loc.getMessage(
				settings.enabled
					? 'DISK_AUDIT_LOG_SETTINGS_ENABLED_SUCCESS'
					: 'DISK_AUDIT_LOG_SETTINGS_DISABLED_SUCCESS',
			) ?? '',
		});

		this.#refreshAuditView();
	}

	#refreshAuditView(): void
	{
		if (getGridInstance(this.#params.gridId) === null)
		{
			reloadCurrentAuditView(this.#params.pageUrl);

			return;
		}

		this.#reloadLatestPage();
	}

	#subscribe(): void
	{
		this.#pageHideHandler = (): void => this.#destroy();
		this.#rowClickHandler = (event: MouseEvent): void => this.#handleRowClick(event);
		this.#rowKeydownHandler = (event: KeyboardEvent): void => this.#handleRowKeydown(event);
		Event.bind(window, 'pagehide', this.#pageHideHandler);
		Event.bind(this.#mount, 'click', this.#rowClickHandler);
		Event.bind(this.#mount, 'keydown', this.#rowKeydownHandler);

		const eventBus = getEventBus();
		if (eventBus === null)
		{
			return;
		}

		this.#eventBus = eventBus;
		// The grid events are page-wide: a journal whose mount has left the page, because the journal
		// was started again over it, steps aside, or the instances would reload the grid in turn.
		this.#beforeRequestHandler = (grid: unknown, request: GridRequest): void => {
			if (this.#leaveIfDetached())
			{
				return;
			}

			this.#handleBeforeRequest(grid, request);
		};

		this.#updatedHandler = (grid: unknown): void => {
			if (this.#leaveIfDetached())
			{
				return;
			}

			this.#handleGridUpdated(grid);
		};
		eventBus.addCustomEvent(window, GRID_BEFORE_REQUEST_EVENT, this.#beforeRequestHandler);
		eventBus.addCustomEvent(window, GRID_UPDATED_EVENT, this.#updatedHandler);

		const slider = resolveSidePanelInstance()?.getSliderByWindow?.(window);
		if (slider)
		{
			this.#ownSlider = slider;
			this.#sliderClosedHandler = (): void => {
				this.#sliderWasClosed = true;
				this.#analyticsRequest = null;
			};

			this.#sliderOpenedHandler = (): void => {
				if (!this.#sliderWasClosed || this.#leaveIfDetached())
				{
					return;
				}

				this.#sliderWasClosed = false;
				this.#reloadLatestPage('opening');
			};
			eventBus.addCustomEvent(slider, SLIDER_CLOSED_EVENT, this.#sliderClosedHandler);
			eventBus.addCustomEvent(slider, SLIDER_OPENED_EVENT, this.#sliderOpenedHandler);
		}
	}

	#leaveIfDetached(): boolean
	{
		if (this.#mount.isConnected)
		{
			return false;
		}

		this.#destroy();

		return true;
	}

	#handleRowClick(event: MouseEvent): void
	{
		if (this.#disposed || !Type.isElementNode(event.target))
		{
			return;
		}

		if (event.target.closest('a, button, input, select, textarea') !== null)
		{
			return;
		}

		const row = event.target.closest('[data-audit-event-row-id]');
		if (!Type.isElementNode(row))
		{
			return;
		}

		this.#openEventCardFromRow(row as HTMLElement);
	}

	#handleRowKeydown(event: KeyboardEvent): void
	{
		if (this.#disposed || (event.key !== 'Enter' && event.key !== ' '))
		{
			return;
		}

		if (!Type.isElementNode(event.target))
		{
			return;
		}

		// The grid draws its row action menu as a link inside the same row: without this
		// the key would both open that menu and the event card.
		if (event.target.closest('a, button, input, select, textarea') !== null)
		{
			return;
		}

		const row = event.target.closest('[data-audit-event-row-id]');
		if (!Type.isElementNode(row))
		{
			return;
		}

		event.preventDefault();
		this.#openEventCardFromRow(row as HTMLElement);
	}

	#openEventCardFromRow(row: HTMLElement): void
	{
		const eventId = Number.parseInt(row.dataset.auditEventRowId ?? '', 10);
		if (!Type.isInteger(eventId) || eventId < 1)
		{
			return;
		}

		this.#eventCardTrigger = row;
		this.#openEventCard(eventId);
	}

	#openEventCard(eventId: number): void
	{
		const endpoint = this.#params.endpoints.get;
		const sidePanel = getSidePanelInstance();
		if (!Type.isStringFilled(endpoint) || sidePanel === null)
		{
			return;
		}

		const sliderUrl = `disk-audit-event-${eventId}`;
		const topSlider = sidePanel.getTopSlider?.();
		if (sidePanel.isOpen?.() && topSlider?.getUrl?.() === sliderUrl)
		{
			return;
		}

		sidePanel.open(sliderUrl, {
			width: 520,
			cacheable: false,
			allowChangeHistory: false,
			contentCallback: (slider: SidePanelSlider): HTMLElement => {
				this.#eventCardRequestId++;
				this.#eventCardView?.dispose();
				const targetDocument = slider.getContentContainer?.().ownerDocument ?? document;
				ensureAuditLogStylesheet(targetDocument);
				ensureUserProfileTooltip(targetDocument);
				const view = new AuditEventCardView();
				this.#eventCardView = view;
				void this.#loadEventCardContent(view, eventId, this.#eventCardRequestId);
				setTimeout(() => {
					if (view === this.#eventCardView)
					{
						view.focus();
					}
				}, 0);

				return view.getContainer();
			},
			events: {
				onCloseComplete: (): void => {
					this.#eventCardRequestId++;
					this.#eventCardView?.dispose();
					this.#eventCardView = null;
					if (this.#eventCardTrigger?.isConnected)
					{
						this.#eventCardTrigger.focus();
					}
					this.#eventCardTrigger = null;
				},
			},
		});
	}

	async #loadEventCardContent(
		view: AuditEventCardView,
		eventId: number,
		requestId: number,
	): Promise<void>
	{
		view.showLoading();
		const result = await this.#loadEventCard.execute(eventId);
		if (this.#disposed || requestId !== this.#eventCardRequestId || view !== this.#eventCardView)
		{
			return;
		}

		view.showResult(result, (): void => {
			this.#eventCardRequestId++;
			void this.#loadEventCardContent(view, eventId, this.#eventCardRequestId);
		});
		if (result.state === 'ok' && !this.#sliderWasClosed && this.#mount.isConnected)
		{
			this.#reportListInspection('event_card');
		}
	}

	#handleBeforeRequest(grid: unknown, request: GridRequest): void
	{
		const requestGridId = Type.isStringFilled(request.gridId) ? request.gridId : getGridId(grid);
		if (this.#disposed || requestGridId !== this.#params.gridId)
		{
			return;
		}

		const data = Type.isPlainObject(request.data) ? { ...request.data } : {};
		this.#latestRequestId++;
		this.#latestRequestUrl = Type.isStringFilled(request.url) ? request.url : this.#params.pageUrl;
		this.#analyticsRequest = (
			!this.#sliderWasClosed
			&& data.apply_filter === 'Y'
			&& getFilterById(this.#params.filterId)?.isSetOutside?.() !== true
		) ? { id: this.#latestRequestId, kind: 'filter' } : null;
		data.auditRequestId = this.#latestRequestId;
		const filterRequestData = getFilterRequestData(this.#params.filterId);
		if (filterRequestData !== null)
		{
			data.auditFilter = filterRequestData;
		}

		request.data = data;
	}

	#handleGridUpdated(grid: unknown): void
	{
		if (this.#disposed || getGridId(grid) !== this.#params.gridId)
		{
			return;
		}

		const metadataElement = this.#mount.querySelector(
			'[data-audit-event-row-id][data-audit-request-id], .disk-audit-log__empty[data-audit-request-id]',
		);
		if (!Type.isElementNode(metadataElement))
		{
			this.#refreshListState();

			return;
		}
		const metadata = metadataElement as HTMLElement;

		const requestId = Number.parseInt(metadata.dataset.auditRequestId ?? '', 10);
		if (requestId !== this.#latestRequestId)
		{
			this.#reloadLatestPage(this.#analyticsRequest?.kind);

			return;
		}

		const state = metadata.dataset.auditState;
		const hasCurrentState = Type.isStringFilled(state) && pageStates.has(state as AuditPageState);
		if (hasCurrentState)
		{
			this.#currentPageState = state as AuditPageState;
		}

		// The server lists rows of a disabled journal only when it once collected them, so a
		// journal disabled elsewhere still shows its history.
		if (
			this.#currentPageState === 'disabled'
			&& this.#mount.querySelector('[data-audit-event-row-id]') !== null
		)
		{
			this.#historyAvailable = true;
		}
		const viewState = this.#refreshListState();
		this.#reportListUpdate(requestId, hasCurrentState ? viewState : null);
	}

	#reportListUpdate(requestId: number, viewState: AuditListViewState | null): void
	{
		const request = this.#analyticsRequest;
		if (request?.id !== requestId)
		{
			return;
		}

		this.#analyticsRequest = null;
		if (viewState === null)
		{
			return;
		}

		if (request.kind === 'opening')
		{
			this.#reportListOpening(viewState);

			return;
		}

		if (viewState === 'grid' || viewState === 'filtered_empty' || viewState === 'empty_history')
		{
			this.#reportListInspection('filter');
		}
	}

	#reloadLatestPage(analyticsKind?: AnalyticsRequestKind): void
	{
		// The grid announces the new request synchronously inside reloadTable.
		const previousRequestId = this.#latestRequestId;
		const grid = getGridInstance(this.#params.gridId);
		grid?.reloadTable?.('POST', {}, false, this.#latestRequestUrl);
		if (analyticsKind !== undefined && this.#latestRequestId !== previousRequestId)
		{
			this.#analyticsRequest = { id: this.#latestRequestId, kind: analyticsKind };
		}
	}

	async #recordPageOpened(): Promise<void>
	{
		if (!successfulInitialStates.has(this.#params.initialPage.state))
		{
			return;
		}

		try
		{
			await this.#service.recordPageOpened(this.#params.pageInstanceId);
		}
		catch
		{
			console.error('The audit page opening could not be recorded.');
		}
	}

	#reportListOpening(viewState: AuditListViewState): void
	{
		if (this.#currentPageState !== 'ok' && this.#currentPageState !== 'empty')
		{
			return;
		}

		if (viewState === 'grid' || viewState === 'empty_history')
		{
			sendData({
				tool: 'files',
				category: 'audit_log',
				event: 'open_audit_log',
				status: 'success',
				p1: viewState === 'grid' ? 'state_rows' : 'state_empty',
			});
		}
	}

	#reportListInspection(element: 'event_card' | 'filter'): void
	{
		sendData({
			tool: 'files',
			category: 'audit_log',
			event: 'inspect_audit_log',
			status: 'success',
			c_element: element,
		});
	}

	#refreshListState(): AuditListViewState
	{
		const filter = getFilterContext(this.#params.filterId);
		const itemCount = this.#mount.querySelectorAll('[data-audit-event-row-id]').length;
		const viewState = resolveAuditListViewState({
			state: this.#currentPageState,
			itemCount,
			filterApplied: filter.applied,
			historyAvailable: this.#historyAvailable,
		});
		this.#renderListState(viewState);
		this.#renderHistoryNotice(
			this.#currentPageState === 'disabled'
			&& this.#historyAvailable
			&& viewState !== 'disabled',
		);

		return viewState;
	}

	// The saved events stay on screen under a notice that new ones are no longer recorded.
	#renderHistoryNotice(visible: boolean): void
	{
		if (!visible)
		{
			this.#disposeHistoryNotice();

			return;
		}

		if (this.#noticeApplication !== null)
		{
			return;
		}

		this.#noticeMount = document.createElement('div');
		// Above the work area the page draws the dark edge context; the notice keeps its light colours.
		this.#noticeMount.className = 'disk-audit-log__notice --ui-context-content-light';
		const slot = this.#params.noticeMountId === null
			? null
			: this.#mount.ownerDocument.getElementById(this.#params.noticeMountId);
		if (Type.isElementNode(slot))
		{
			Dom.append(this.#noticeMount, slot);
		}
		else
		{
			Dom.prepend(this.#noticeMount, this.#mount);
		}
		this.#noticeApplication = BitrixVue.createApp(AuditHistoryNoticeView, {
			canEnable: Type.isStringFilled(this.#params.endpoints.updateSettings),
			onEnable: (): void => this.#requestEnableAudit(),
		});
		this.#noticeApplication.mixin(locMixin);
		this.#noticeApplication.mount(this.#noticeMount);
	}

	#disposeHistoryNotice(): void
	{
		this.#noticeApplication?.unmount();
		this.#noticeApplication = null;
		if (this.#noticeMount !== null)
		{
			Dom.remove(this.#noticeMount);
			this.#noticeMount = null;
		}
	}
}

export function copyEventId(eventId: number): void
{
	if (!Type.isInteger(eventId) || eventId < 1)
	{
		return;
	}

	const text = String(eventId);
	const notify = (copied: boolean): void => {
		const message = Loc.getMessage(
			copied ? 'DISK_AUDIT_LOG_EVENT_ID_COPIED' : 'DISK_AUDIT_LOG_EVENT_ID_COPY_FAILED',
		);

		NotificationCenter.notify({ content: Type.isStringFilled(message) ? message : text, autoHideDelay: 3000 });
	};

	// The core helper works over http too, where navigator.clipboard is missing, but it
	// needs a real user gesture; the system clipboard covers the remaining cases.
	const clipboard = Reflection.getClass('BX.clipboard') as { copy?: (value: string) => boolean } | null;
	if (clipboard?.copy?.(text) === true)
	{
		notify(true);

		return;
	}

	const systemClipboard = navigator.clipboard;
	if (!systemClipboard)
	{
		notify(false);

		return;
	}

	systemClipboard.writeText(text).then(() => notify(true)).catch(() => notify(false));
}

export function init(params: unknown): void
{
	const normalizedParams = normalizeParams(params);
	if (normalizedParams === null)
	{
		return;
	}

	const mount = document.getElementById(normalizedParams.mountId);
	if (!Type.isElementNode(mount) || instances.has(mount))
	{
		return;
	}

	const application = new AuditLogApplication(mount, normalizedParams);
	instances.set(mount, application);
	application.start();
}
