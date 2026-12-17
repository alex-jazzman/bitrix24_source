/* eslint-disable */
this.BX = this.BX || {};
this.BX.Crm = this.BX.Crm || {};
(function (exports, main_core, main_core_events, ui_vue3, im_v2_lib_desktopApi, im_v2_lib_phone, ui_a11y, ui_analytics, ui_iconSet_api_vue, ui_iconSet_outline, ui_notification, ui_system_typography_vue, ui_vue3_components_button, ui_vue3_mixins_locMixin, crm_ai_summarySubSection, ui_loader) {
	'use strict';

	const LOADER_SIZE = 'M';
	const SummaryLoader = ui_vue3.defineComponent({
		name: 'CrmAiCallCardSummaryLoader',
		mounted() {
			new ui_loader.Loader({
				target: this.$refs.target,
				type: 'BULLET',
				size: LOADER_SIZE
			}).render();
		},
		template: '<div class="crm-ai-call-card-summary__loader" ref="target" aria-hidden="true"></div>'
	});

	const SummaryStatus = Object.freeze({
		None: 'none',
		Running: 'running',
		Ready: 'ready',
		Failed: 'failed',
		LimitExceeded: 'limit_exceeded'
	});
	const GET_STATE_ACTION = 'crm.v2.AiSummary.CallCard.getState';
	const LAUNCH_ACTION = 'crm.v2.AiSummary.CallCard.launch';
	const UNKNOWN_ERROR = 'unknown';
	const INVALID_RESPONSE_ERROR = 'invalid_response';
	class SummaryApiError extends Error {
		code;
		constructor(code) {
			super(`Crm: AI: CallCardSummary: the action refused with ${code}`);
			this.code = code;
		}
	}
	function getState(callId) {
		return callAction(GET_STATE_ACTION, callId);
	}
	function launch(callId) {
		return callAction(LAUNCH_ACTION, callId);
	}
	function callAction(action, callId) {
		return Promise.resolve(main_core.ajax.runAction(action, {
			data: {
				callId
			}
		})).then(response => parseState(response?.data), error => {
			throw new SummaryApiError(resolveErrorCode(error));
		});
	}
	function parseState(data) {
		const state = data;
		const status = state?.status;
		if (!main_core.Type.isStringFilled(status) || !isKnownStatus(status)) {
			throw new SummaryApiError(INVALID_RESPONSE_ERROR);
		}
		const summary = parseSummary(state?.summary);
		return {
			status: status === SummaryStatus.Ready && summary === null ? SummaryStatus.Failed : status,
			clientTypeId: Number(state?.clientTypeId) || 0,
			clientId: Number(state?.clientId) || 0,
			summary
		};
	}
	function isKnownStatus(status) {
		return Object.values(SummaryStatus).includes(status);
	}
	function parseSummary(summary) {
		if (!main_core.Type.isArrayFilled(summary?.blocks)) {
			return null;
		}
		const note = summary.coverageNote;
		return {
			blocks: summary.blocks.map(block => ({
				title: String(block?.title ?? ''),
				content: String(block?.content ?? '')
			})),
			coverageNote: main_core.Type.isStringFilled(note) ? note : null
		};
	}
	function resolveErrorCode(error) {
		const code = error?.errors?.[0]?.code ?? error?.code ?? '';
		return main_core.Type.isStringFilled(code) ? code : UNKNOWN_ERROR;
	}

	const ANALYTICS_TOOL = 'ai';
	const ANALYTICS_CATEGORY = 'trigger_operations';
	const ANALYTICS_EVENT = 'button_click';
	const ANALYTICS_SECTION = 'crm';
	const ANALYTICS_P1 = 'crm.client-summary';
	const BLOCK_HEADING_TAG = 'h3';
	const LAUNCH_BUTTON_DATASET = {
		testid: 'crm-ai-call-card-summary-launch-btn'
	};
	const RETRY_BUTTON_DATASET = {
		testid: 'crm-ai-call-card-summary-retry-btn'
	};
	const ANNOUNCEMENTS = {
		[SummaryStatus.Running]: {
			phrase: 'CRM_AI_CALL_CARD_SUMMARY_RUNNING',
			politeness: 'polite'
		},
		[SummaryStatus.Ready]: {
			phrase: 'CRM_AI_CALL_CARD_SUMMARY_READY',
			politeness: 'polite'
		},
		[SummaryStatus.Failed]: {
			phrase: 'CRM_AI_CALL_CARD_SUMMARY_FAILED',
			politeness: 'assertive'
		},
		[SummaryStatus.LimitExceeded]: {
			phrase: 'CRM_AI_CALL_CARD_SUMMARY_LIMIT_EXCEEDED',
			politeness: 'assertive'
		}
	};
	const SummaryTab = ui_vue3.defineComponent({
		name: 'CrmAiCallCardSummaryTab',
		components: {
			BIcon: ui_iconSet_api_vue.BIcon,
			HeadlineXs: ui_system_typography_vue.HeadlineXs,
			SummaryLoader,
			TextSm: ui_system_typography_vue.TextSm,
			TextXs: ui_system_typography_vue.TextXs,
			UiButton: ui_vue3_components_button.Button
		},
		mixins: [ui_vue3_mixins_locMixin.locMixin],
		props: {
			callId: {
				type: String,
				required: true
			}
		},
		emits: ['stateChange'],
		setup() {
			return {
				AirButtonStyle: ui_vue3_components_button.AirButtonStyle,
				BLOCK_HEADING_TAG,
				ButtonSize: ui_vue3_components_button.ButtonSize,
				LAUNCH_BUTTON_DATASET,
				Outline: ui_iconSet_api_vue.Outline,
				RETRY_BUTTON_DATASET,
				SummaryStatus
			};
		},
		data() {
			return {
				status: SummaryStatus.None,
				summary: null,
				clientTypeId: 0,
				clientId: 0,
				launching: false,
				announceChanges: false,
				stateRevision: 0
			};
		},
		computed: {
			blocks() {
				return this.summary?.blocks ?? [];
			},
			coverageNote() {
				return this.summary?.coverageNote ?? null;
			},
			regionLabel() {
				const title = this.loc('CRM_AI_CALL_CARD_SUMMARY_TAB_TITLE');
				return main_core.Type.isStringFilled(title) ? title : null;
			}
		},
		methods: {
			applyState(state) {
				const changed = state.status !== this.status;
				if (changed) {
					this.keepFocusInTab();
				}
				this.status = state.status;
				this.summary = state.summary;
				this.clientTypeId = state.clientTypeId;
				this.clientId = state.clientId;
				if (this.announceChanges && changed) {
					this.announceStatus(state.status);
				}
				this.announceChanges = true;
				this.stateRevision += 1;
				this.$emit('stateChange', state);
			},
			announceStatus(status) {
				const announcement = ANNOUNCEMENTS[status];
				if (!announcement) {
					return;
				}
				const message = this.loc(announcement.phrase);
				if (main_core.Type.isStringFilled(message)) {
					ui_a11y.LiveAnnouncer.announce(message, announcement.politeness);
				}
			},
			keepFocusInTab() {
				const root = this.$refs.root;
				if (root && root.contains(document.activeElement)) {
					root.focus();
				}
			},
			ownState(status, summary) {
				return {
					status,
					clientTypeId: this.clientTypeId,
					clientId: this.clientId,
					summary
				};
			},
			async handleLaunch() {
				if (this.launching) {
					return;
				}
				this.keepFocusInTab();
				this.launching = true;
				const revision = this.stateRevision;
				try {
					const state = await launch(this.callId);
					this.announceChanges = true;
					this.sendClickAnalytics('success');
					this.applyOutdatable(state, revision);
				} catch (error) {
					const code = error instanceof SummaryApiError ? error.code : UNKNOWN_ERROR;
					this.sendClickAnalytics(`error_${code}`);
					this.tellOfTheRefusedLaunch();
				} finally {
					this.launching = false;
				}
			},
			tellOfTheRefusedLaunch() {
				const text = this.loc('CRM_AI_CALL_CARD_SUMMARY_FAILED');
				if (!main_core.Type.isStringFilled(text)) {
					return;
				}
				ui_notification.Center.notify({
					content: text,
					position: ui_notification.Position.TOP_RIGHT
				});
				ui_a11y.LiveAnnouncer.announce(text, 'assertive');
			},
			applyOutdatable(state, revision) {
				if (this.stateRevision === revision) {
					this.applyState(state);
				}
			},
			sendClickAnalytics(status) {
				try {
					ui_analytics.sendData({
						tool: ANALYTICS_TOOL,
						category: ANALYTICS_CATEGORY,
						event: ANALYTICS_EVENT,
						c_section: ANALYTICS_SECTION,
						c_sub_section: crm_ai_summarySubSection.SubSection.CallCard,
						p1: ANALYTICS_P1,
						status
					});
				} catch (error) {
					console.error('Crm: AI: CallCardSummary: analytics send error:', error);
				}
			}
		},
		template: `
		<div
			class="crm-ai-call-card-summary --ui-context-content-light"
			ref="root"
			tabindex="0"
			:role="regionLabel ? 'region' : null"
			:aria-label="regionLabel"
			data-testid="crm-ai-call-card-summary-tab"
		>
			<div v-if="status === SummaryStatus.None" class="crm-ai-call-card-summary__offer">
				<TextSm>{{ loc('CRM_AI_CALL_CARD_SUMMARY_OFFER') }}</TextSm>
				<UiButton
					:text="loc('CRM_AI_CALL_CARD_SUMMARY_OFFER_BUTTON')"
					:style="AirButtonStyle.FILLED_BITRIX_GPT"
					:size="ButtonSize.MEDIUM"
					:leftIcon="Outline.AI_STARS"
					:loading="launching"
					:dataset="LAUNCH_BUTTON_DATASET"
					@click="handleLaunch"
				/>
			</div>
			<div
				v-else-if="status === SummaryStatus.Running"
				class="crm-ai-call-card-summary__waiting"
				data-testid="crm-ai-call-card-summary-waiting"
			>
				<SummaryLoader/>
				<TextSm>{{ loc('CRM_AI_CALL_CARD_SUMMARY_RUNNING') }}</TextSm>
			</div>
			<div
				v-else-if="status === SummaryStatus.Ready"
				class="crm-ai-call-card-summary__result"
				data-testid="crm-ai-call-card-summary-result"
			>
				<div
					v-for="(block, index) in blocks"
					:key="index"
					class="crm-ai-call-card-summary__block"
					data-testid="crm-ai-call-card-summary-block"
				>
					<HeadlineXs :tag="BLOCK_HEADING_TAG">{{ block.title }}</HeadlineXs>
					<TextSm tag="p" className="crm-ai-call-card-summary__text">{{ block.content }}</TextSm>
				</div>
				<TextXs
					v-if="coverageNote"
					tag="p"
					className="crm-ai-call-card-summary__note"
					data-testid="crm-ai-call-card-summary-note"
				>{{ coverageNote }}</TextXs>
			</div>
			<div
				v-else-if="status === SummaryStatus.LimitExceeded"
				class="crm-ai-call-card-summary__message"
				data-testid="crm-ai-call-card-summary-limit"
			>
				<BIcon :name="Outline.ALERT" :size="24" color="var(--ui-color-accent-main-warning)"/>
				<TextSm align="center">{{ loc('CRM_AI_CALL_CARD_SUMMARY_LIMIT_EXCEEDED') }}</TextSm>
			</div>
			<div v-else class="crm-ai-call-card-summary__message" data-testid="crm-ai-call-card-summary-error">
				<BIcon :name="Outline.ALERT" :size="24" color="var(--ui-color-accent-main-alert)"/>
				<TextSm align="center">{{ loc('CRM_AI_CALL_CARD_SUMMARY_FAILED') }}</TextSm>
				<UiButton
					:text="loc('CRM_AI_CALL_CARD_SUMMARY_RETRY_BUTTON')"
					:style="AirButtonStyle.OUTLINE_BITRIX_GPT"
					:size="ButtonSize.MEDIUM"
					:loading="launching"
					:dataset="RETRY_BUTTON_DATASET"
					@click="handleLaunch"
				/>
			</div>
		</div>
	`
	});

	const SIGNAL_MODULE_ID = 'crm';
	const SIGNAL_COMMAND = 'aiSummary.clientSummaryStateChanged';
	const SHOWN_AS_IS = new Set([SummaryStatus.Failed, SummaryStatus.LimitExceeded]);
	function pullClient() {
		return globalThis.BX?.PULL ?? null;
	}
	function subscribeToStateChanges(holder) {
		const client = pullClient();
		if (client === null) {
			return () => {};
		}
		const handleSignal = createSignalHandler(holder);
		const unsubscribe = client.subscribe({
			moduleId: SIGNAL_MODULE_ID,
			command: SIGNAL_COMMAND,
			callback: params => {
				handleSignal(params).catch(() => null);
			}
		});
		return () => unsubscribe();
	}
	function createSignalHandler(holder) {
		return async params => {
			if (holder.isAlive?.() === false) {
				return;
			}
			const known = holder.known();
			if (!isAboutOwnClient(params, known)) {
				return;
			}
			const status = params.status;
			if (SHOWN_AS_IS.has(status)) {
				holder.apply({
					...known,
					status,
					summary: null
				});
				return;
			}
			if (status !== SummaryStatus.Ready) {
				return;
			}
			const isCurrent = () => holder.isAlive?.() !== false && isAboutOwnClient(known, holder.known());
			try {
				const state = await getState(holder.callId);
				if (isCurrent()) {
					holder.apply(state);
				}
			} catch (error) {
				if (isCurrent() && error instanceof SummaryApiError) {
					holder.refuse?.(error);
				}
			}
		};
	}
	function isAboutOwnClient(params, known) {
		return Number(params.clientTypeId) === known.clientTypeId && Number(params.clientId) === known.clientId;
	}

	const TAB_ID = 'crm_client_summary';
	const OWN_TAB = `custom${TAB_ID}`;
	const MEMO_KEY = 'crmAiClientSummaryMemo';
	const CALL_WINDOW_CLOSED = 'CallCard::AfterClose';
	const GLOBAL_EVENT = {
		useGlobalNaming: true
	};
	const PANEL_ROOT = '.im-phone-sidebar-wrap';
	const PERMANENT_REFUSALS = new Set(['invalid_request', 'summary_unavailable', 'no_client', 'access_denied']);
	async function integrate() {
		const callView = findCallView();
		if (!callView || !main_core.Type.isStringFilled(callView.callId)) {
			return;
		}
		const memo = resolveMemo(callView);
		dropDetachedTab(callView);
		rememberActiveTab(callView);
		if (!callView.customTabs?.[TAB_ID] && !memo.integrating && !memo.permanentlyRefused) {
			memo.integrating = true;
			try {
				memo.permanentlyRefused = await openTab(callView);
			} finally {
				memo.integrating = false;
			}
		}
		watchTabChoice(callView);
		placeOwnTabLast(callView);
		restoreActiveTab(callView);
	}
	function findCallView() {
		const view = im_v2_lib_desktopApi.DesktopApi.isDesktop() ? window.PCW : im_v2_lib_phone.PhoneManager.getInstance().getPhoneCallView();
		return view ?? null;
	}
	function resolveMemo(callView) {
		const holder = callView;
		const memo = holder[MEMO_KEY] ?? {
			previousTabId: null,
			openedByUser: false,
			integrating: false,
			permanentlyRefused: false,
			watchedDocument: null,
			stopWatchingChoice: null,
			mounted: null
		};
		holder[MEMO_KEY] = memo;
		return memo;
	}
	function dropMountedTab(callView) {
		const memo = resolveMemo(callView);
		const tab = memo.mounted;
		memo.mounted = null;
		memo.stopWatchingChoice?.();
		tab?.unmount();
	}
	function removeRefusedTab(callView) {
		const memo = resolveMemo(callView);
		const tab = memo.mounted;
		memo.permanentlyRefused = true;
		memo.openedByUser = false;
		restoreActiveTab(callView);
		callView.moreTabsMenu?.close();
		dropMountedTab(callView);
		tab?.remove();
		callView.checkMoreButton?.();
	}
	function dropDetachedTab(callView) {
		const memo = resolveMemo(callView);
		if (memo.mounted !== null && !memo.mounted.container.isConnected) {
			dropMountedTab(callView);
		}
	}
	async function openTab(callView) {
		const {
			state,
			permanentlyRefused
		} = await readState(callView.callId);
		if (state === null) {
			return permanentlyRefused;
		}
		rememberActiveTab(callView);
		const title = main_core.Loc.getMessage('CRM_AI_CALL_CARD_SUMMARY_TAB_TITLE') ?? '';
		const tab = await callView.addTab(title, TAB_ID);
		const container = tab.getContentContainerId();
		dropMountedTab(callView);
		let known = state;
		const application = ui_vue3.BitrixVue.createApp(SummaryTab, {
			callId: callView.callId,
			onStateChange: next => {
				known = next;
			}
		});
		const tabComponent = application.mount(container);
		tabComponent.applyState(state);
		application.onUnmount(subscribeToStateChanges({
			callId: callView.callId,
			known: () => known,
			apply: next => tabComponent.applyState(next),
			refuse: error => {
				if (PERMANENT_REFUSALS.has(error.code)) {
					removeRefusedTab(callView);
				}
			},
			isAlive: () => {
				if (container.isConnected) {
					return true;
				}
				dropDetachedTab(callView);
				return false;
			}
		}));
		const stopKeepingTheTabLast = keepOwnTabLast(callView);
		const stopWatchingTheWindow = watchWindowClose(callView);
		resolveMemo(callView).mounted = {
			container,
			remove: () => tab.remove(),
			unmount: () => {
				stopKeepingTheTabLast();
				stopWatchingTheWindow();
				application.unmount();
			}
		};
		return false;
	}
	function keepOwnTabLast(callView) {
		placeOwnTabLast(callView);
		const panel = findPanel(callView);
		if (!panel) {
			return () => {};
		}
		const watch = new MutationObserver(() => {
			placeOwnTabLast(callView);
			restoreActiveTab(callView);
		});
		watch.observe(panel, {
			childList: true
		});
		return () => watch.disconnect();
	}
	function findPanel(callView) {
		return callView.elements?.tabs?.[OWN_TAB]?.closest(PANEL_ROOT) ?? null;
	}
	function placeOwnTabLast(callView) {
		putLast(callView.elements?.tabs?.[OWN_TAB]);
		putLast(callView.elements?.tabsBody?.[OWN_TAB]);
	}
	function putLast(node) {
		const row = node?.parentElement;
		if (row && row.lastElementChild !== node) {
			row.append(node);
		}
	}
	function watchWindowClose(callView) {
		const handleClose = () => dropDetachedTab(callView);
		main_core_events.EventEmitter.subscribe(main_core_events.EventEmitter.GLOBAL_TARGET, CALL_WINDOW_CLOSED, handleClose, GLOBAL_EVENT);
		return () => {
			main_core_events.EventEmitter.unsubscribe(main_core_events.EventEmitter.GLOBAL_TARGET, CALL_WINDOW_CLOSED, handleClose, GLOBAL_EVENT);
		};
	}
	async function readState(callId) {
		try {
			return {
				state: await getState(callId),
				permanentlyRefused: false
			};
		} catch (error) {
			return {
				state: null,
				permanentlyRefused: error instanceof SummaryApiError && PERMANENT_REFUSALS.has(error.code)
			};
		}
	}
	function rememberActiveTab(callView) {
		if (callView.currentTabName === OWN_TAB) {
			return;
		}
		resolveMemo(callView).previousTabId = callView.currentTabName;
	}
	function watchTabChoice(callView) {
		const owner = findPanel(callView)?.ownerDocument;
		if (!owner) {
			return;
		}
		const memo = resolveMemo(callView);
		if (memo.watchedDocument === owner) {
			return;
		}
		memo.watchedDocument = owner;
		const handleClick = () => {
			memo.openedByUser = callView.currentTabName === OWN_TAB;
			rememberActiveTab(callView);
		};
		main_core.Event.bind(owner, 'click', handleClick);
		memo.stopWatchingChoice = () => {
			main_core.Event.unbind(owner, 'click', handleClick);
			memo.watchedDocument = null;
			memo.stopWatchingChoice = null;
		};
	}
	function restoreActiveTab(callView) {
		const memo = resolveMemo(callView);
		if (callView.currentTabName !== OWN_TAB || memo.openedByUser) {
			return;
		}
		const header = candidateTabs(callView, memo).map(tabId => callView.elements?.tabs?.[tabId]).find(node => node?.isConnected === true);
		if (!header) {
			return;
		}
		callView.setActiveTab({
			tabId: header.dataset.tabId,
			tabBodyId: header.dataset.tabBodyId,
			restAppId: header.dataset.restAppId || '',
			hidden: false
		});
	}
	function candidateTabs(callView, memo) {
		const candidates = [];
		const foreign = Object.keys(callView.customTabs ?? {}).find(tabId => tabId !== TAB_ID);
		if (foreign !== undefined) {
			candidates.push(`custom${foreign}`);
		}
		if (main_core.Type.isStringFilled(memo.previousTabId) && memo.previousTabId !== OWN_TAB) {
			candidates.push(memo.previousTabId);
		}
		return candidates;
	}

	class CallCardSummary {
		static integrate() {
			integrate().catch(() => null);
		}
	}

	exports.CallCardSummary = CallCardSummary;

})(this.BX.Crm.AI = this.BX.Crm.AI || {}, BX, BX.Event, BX.Vue3, BX.Messenger.v2.Lib, BX.Messenger.v2.Lib, BX.UI.Accessibility, BX.UI.Analytics, BX.UI.IconSet, window, BX.UI.Notification, BX.UI.System.Typography.Vue, BX.Vue3.Components, BX.Vue3.Mixins, BX.Crm.AI, BX.UI);
//# sourceMappingURL=call-card-summary.bundle.js.map
