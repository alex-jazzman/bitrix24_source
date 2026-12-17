/* eslint-disable */
this.BX = this.BX || {};
(function (exports, main_core, ui_vue3, ui_system_typography_vue, ui_iconSet_api_vue, ui_iconSet_api_core, ui_iconSet_outline, vibecodeconnector_coworkAdmin, ui_vue3_pinia, ui_progressround, main_loader, main_date, main_sidepanel, vibecodeconnector_aiQuotaAnalytics, vibecodeconnector_embed, ui_notification, ui_system_menu_vue, ui_vue3_components_button, ui_system_skeleton_vue, ui_iconSet_solid, ui_infoHelper, ui_a11y, intranet_vibeBalanceFormat, ui_system_tooltip, vibecodeconnector_openPlatform, ui_system_dialog, ui_buttons, ui_system_typography, main_popup, main_core_events) {
	'use strict';

	const locales = {
		br: 'pt-BR',
		kz: 'kk',
		la: 'es',
		sc: 'zh-CN',
		tc: 'zh-TW',
		ua: 'uk',
		vn: 'vi'
	};
	function interfaceLocale() {
		const language = main_core.Loc.getMessage('LANGUAGE_ID');
		return language ? locales[language] ?? language : undefined;
	}
	function formatPersonalWindowName(window) {
		return main_core.Loc.getMessage(`VIBECODECONNECTOR_AI_LIMITS_PERSONAL_WINDOW_${window.id.toUpperCase()}`) || window.name || window.id;
	}
	function formatUsedPercent(value) {
		return value === null ? '' : new Intl.NumberFormat(interfaceLocale(), {
			style: 'percent',
			maximumSignificantDigits: 15
		}).format(value / 100);
	}
	function formatUsedPercentParts(value) {
		return new Intl.NumberFormat(interfaceLocale(), {
			style: 'percent',
			maximumSignificantDigits: 15
		}).formatToParts(value / 100);
	}
	function formatRemainingPercent(usedPercent) {
		return new Intl.NumberFormat(interfaceLocale(), {
			style: 'percent',
			maximumFractionDigits: 2
		}).format(Math.max(0, 100 - usedPercent) / 100);
	}
	function formatMultiplier(value) {
		return '×' + new Intl.NumberFormat(interfaceLocale(), {
			maximumSignificantDigits: 21
		}).format(value);
	}
	function formatVibeAmount(amount) {
		const [integer, fraction] = amount.split('.');
		const locale = interfaceLocale();
		const formatter = new Intl.NumberFormat(locale, {
			minimumFractionDigits: fraction ? 1 : 0
		});
		const digits = new Intl.NumberFormat(locale);
		const parts = formatter.formatToParts(BigInt(integer));
		const value = parts.map(part => part.type === 'fraction' ? fraction.replace(/\d/g, digit => digits.format(Number(digit))) : part.value).join('');
		return value + '\u00A0Ꝟ';
	}

	function attentionWindow(view) {
		if (view === null || view.availability !== 'fresh' || view.state === 'blocked') {
			return null;
		}
		const blocking = view.windows.filter(window => window.isBlocking);
		const windows = blocking.length > 0 ? blocking : view.windows;
		return windows.reduce((selected, window) => {
			const used = window.usedPercent;
			if (typeof used !== 'number' || !Number.isFinite(used)) {
				return selected;
			}
			return selected === null || used > (selected.usedPercent ?? 0) ? window : selected;
		}, null);
	}

	const CompanyRow = ui_vue3.defineComponent({
		name: 'VibecodeconnectorAiLimitsCompanyRow',
		components: {
			TextSm: ui_system_typography_vue.TextSm,
			TextXs: ui_system_typography_vue.TextXs,
			BIcon: ui_iconSet_api_vue.BIcon
		},
		props: {
			view: {
				type: Object,
				required: true
			},
			openCompany: {
				type: Function,
				required: true
			}
		},
		setup() {
			return {
				productIcon: ui_iconSet_api_core.Outline.GRAPHS_DIAGRAM,
				chevronIcon: ui_iconSet_api_core.Outline.CHEVRON_RIGHT_S
			};
		},
		computed: {
			visible() {
				return this.view.scope === 'company' && this.view.ui.eligible;
			},
			attentionWindow() {
				return attentionWindow(this.view);
			},
			attentionLevel() {
				return this.attentionWindow?.status ?? 'normal';
			},
			attentionText() {
				const window = this.attentionWindow;
				if (window === null) {
					return '';
				}
				return this.message('COMPANY_ROW_REMAINING', {
					'#PERCENT#': formatRemainingPercent(window.usedPercent ?? 0)
				});
			},
			title() {
				return this.message('COMPANY_QUOTAS');
			}
		},
		methods: {
			message(key, replacements = {}) {
				return main_core.Loc.getMessage(`VIBECODECONNECTOR_AI_LIMITS_${key}`, replacements) ?? '';
			},
			handleClick() {
				this.openCompany();
			}
		},
		template: `
		<div v-if="visible" class="vibecodeconnector-ai-limits-personal-row --company --ui-context-content-light"
			:data-limit-state="attentionLevel" :data-limit-active="attentionWindow !== null">
			<button type="button" data-testid="ai-limits-details" aria-haspopup="dialog"
				@click="handleClick" class="vibecodeconnector-ai-limits-personal-row__heading">
				<span class="vibecodeconnector-ai-limits-personal-row__icon" aria-hidden="true">
					<BIcon :name="productIcon" :size="16"/>
				</span>
				<span class="vibecodeconnector-ai-limits-personal-row__title">
					<TextSm tag="span" class="vibecodeconnector-ai-limits-personal-row__label">{{ title }}</TextSm>
					<TextXs v-if="attentionText" tag="span" class="vibecodeconnector-ai-limits-personal-row__status">
						{{ attentionText }}
					</TextXs>
				</span>
				<BIcon :name="chevronIcon" :size="20" aria-hidden="true"
					class="vibecodeconnector-ai-limits-personal-row__chevron"/>
			</button>
		</div>
	`
	});

	class ApiClient {
		async read(action, refresh = false) {
			const response = await main_core.ajax.runAction(`vibecodeconnector.AiLimits.${action}`, {
				method: 'POST',
				data: refresh ? {
					refresh: 'Y'
				} : {}
			});
			if (response.status !== 'success' || response.data === null || response.data === undefined) {
				throw new Error('Invalid AI limits response');
			}
			return response.data;
		}
		async markOnboardingSeen() {
			const value = await this.request('markOnboardingSeen', {});
			if (!value || value.seen !== true) {
				throw new Error('Invalid AI onboarding response');
			}
			return {
				seen: true
			};
		}
		async notifyAdmin(requestId) {
			const value = await this.request('notifyAdmin', {
				requestId
			});
			if (value?.sent !== true) {
				throw new Error('Invalid notification response');
			}
		}
		reset(scope, body) {
			return this.request(scope === 'personal' ? 'resetPersonal' : 'resetCompany', body);
		}
		operation(scope, selector) {
			return this.request('operation', selector);
		}
		async request(action, body) {
			const native = {
				xhr: null
			};
			try {
				const response = await main_core.ajax.runAction(`vibecodeconnector.AiLimits.${action}`, {
					method: 'POST',
					data: structuredClone(body),
					onrequeststart: request => {
						native.xhr = request;
					}
				});
				if (response.status !== 'success' || response.data === null || response.data === undefined) {
					throw response;
				}
				return response.data;
			} catch (error) {
				let hint = null;
				try {
					hint = native.xhr?.getResponseHeader('Retry-After') ?? null;
				} catch {
				}
				const delay = hint === null ? 0 : /^\d+$/.test(hint.trim()) ? Number(hint) * 1000 : Math.max(0, Date.parse(hint) - Date.now());
				if (Number.isFinite(delay) && delay > 0 && error && main_core.Type.isObject(error)) {
					throw Object.assign(new Error('AI limits request failed'), error, {
						retryAfterMs: delay
					});
				}
				throw error;
			}
		}
	}

	class Onboarding {
		client;
		#seen = false;
		#pending = null;
		constructor(client = new ApiClient()) {
			this.client = client;
		}
		shouldShow(view) {
			return !this.#seen && !this.#pending && view.scope === 'company' && view.ui.eligible && view.ui.isAdmin && view.ui.onboarding.eligible && view.ui.onboarding.seen === false;
		}
		markOnboardingSeen() {
			this.#pending ??= this.client.markOnboardingSeen().then(result => {
				this.#seen = true;
				return result;
			}).finally(() => {
				this.#pending = null;
			});
			return this.#pending;
		}
	}

	function getAgentName() {
		return main_core.Loc.getMessage('VIBECODECONNECTOR_AI_LIMITS_PERSONAL_SUBSCRIPTION_NAME') ?? '';
	}

	function formatTierName(tier) {
		if (typeof tier !== 'string' || tier.trim() === '') {
			return null;
		}
		const name = tier.trim();
		return /^[A-Z]+$/.test(name) ? name.charAt(0) + name.slice(1).toLowerCase() : name;
	}

	const PersonalRow = ui_vue3.defineComponent({
		name: 'VibecodeconnectorAiLimitsPersonalRow',
		components: {
			TextSm: ui_system_typography_vue.TextSm,
			TextXs: ui_system_typography_vue.TextXs,
			BIcon: ui_iconSet_api_vue.BIcon
		},
		props: {
			view: {
				type: Object,
				required: true
			},
			openPersonal: {
				type: Function,
				required: true
			}
		},
		setup() {
			const statusSpace = ui_vue3.ref(null);
			const fullStatus = ui_vue3.ref(null);
			const compactStatus = ui_vue3.ref(false);
			ui_vue3.watchEffect(onCleanup => {
				const space = statusSpace.value;
				const full = fullStatus.value;
				if (!space || !full) {
					return;
				}
				const observer = new ResizeObserver(() => {
					compactStatus.value = full.getBoundingClientRect().width > space.getBoundingClientRect().width;
				});
				observer.observe(space);
				observer.observe(full);
				onCleanup(() => observer.disconnect());
			}, {
				flush: 'post'
			});
			return {
				statusSpace,
				fullStatus,
				compactStatus,
				productIcon: vibecodeconnector_coworkAdmin.COWORK_ADMIN_ICON_CLASS,
				chevronIcon: ui_iconSet_api_core.Outline.CHEVRON_RIGHT_S
			};
		},
		computed: {
			visible() {
				return this.view.scope === 'personal' && this.view.ui.eligible;
			},
			attentionWindow() {
				return attentionWindow(this.view);
			},
			attentionLevel() {
				return this.attentionWindow?.status ?? 'normal';
			},
			remainingPercent() {
				const window = this.attentionWindow;
				return window === null ? '' : formatRemainingPercent(window.usedPercent ?? 0);
			},
			attentionText() {
				return this.remainingPercent && this.message('COMPANY_ROW_REMAINING', {
					'#PERCENT#': this.remainingPercent
				});
			},
			title() {
				const name = formatTierName(this.view.personalContext?.effectiveTier);
				const agentName = getAgentName();
				return name ? this.message('PERSONAL_ROW_TITLE', {
					'#COPILOT_NAME#': agentName,
					'#TIER#': name
				}) : agentName;
			}
		},
		methods: {
			message(key, replacements = {}) {
				return main_core.Loc.getMessage(`VIBECODECONNECTOR_AI_LIMITS_${key}`, replacements) ?? '';
			},
			handleClick() {
				this.openPersonal();
			}
		},
		template: `
		<div v-if="visible" class="vibecodeconnector-ai-limits-personal-row --personal --ui-context-content-light"
			:data-limit-state="attentionLevel" :data-limit-active="attentionWindow !== null">
			<button type="button" data-testid="ai-limits-details" aria-haspopup="dialog"
				:aria-label="compactStatus && attentionText ? title + ' ' + attentionText : undefined"
				@click="handleClick" class="vibecodeconnector-ai-limits-personal-row__heading">
				<span class="vibecodeconnector-ai-limits-personal-row__icon" aria-hidden="true">
					<span :class="productIcon" class="vibecodeconnector-ai-limits-personal-row__product-icon"></span>
				</span>
				<span class="vibecodeconnector-ai-limits-personal-row__title">
					<TextSm tag="span" class="vibecodeconnector-ai-limits-personal-row__label" :title="title">
						{{ title }}
					</TextSm>
					<TextXs v-if="attentionText" tag="span" class="vibecodeconnector-ai-limits-personal-row__status"
						:title="attentionText">
						<span ref="statusSpace" class="vibecodeconnector-ai-limits-personal-row__status-space">
							<span ref="fullStatus" class="vibecodeconnector-ai-limits-personal-row__status-full"
								:class="{ '--hidden': compactStatus }">{{ attentionText }}</span>
							<span :class="{ '--hidden': !compactStatus }">{{ remainingPercent }}</span>
						</span>
					</TextXs>
				</span>
				<BIcon :name="chevronIcon" :size="20" aria-hidden="true"
					class="vibecodeconnector-ai-limits-personal-row__chevron"/>
			</button>
		</div>
	`
	});

	const useLimitsStore = ui_vue3_pinia.defineStore('vibecodeconnectorAiLimits', {
		state: () => ({
			scope: 'personal',
			view: null,
			loading: false,
			resetPending: false,
			error: false
		}),
		actions: {
			updateCompanyBalance(result) {
				if (this.view?.companyBilling) {
					Object.assign(this.view.companyBilling.vibeBalance, result);
				}
			}
		}
	});

	class LimitsService {
		client;
		constructor(client = new ApiClient()) {
			this.client = client;
		}
		load(scope, refresh = false) {
			if (scope !== 'personal' && scope !== 'company') {
				return Promise.reject(new Error('Invalid AI limits scope'));
			}
			return this.client.read(scope, refresh);
		}
		refresh(scope) {
			return this.load(scope);
		}
	}

	const HISTORY_MAX_AGE_MS = 24 * 60 * 60 * 1000;
	function record$1(value) {
		return main_core.Type.isPlainObject(value) ? value : {};
	}
	function text(value) {
		return main_core.Type.isString(value) && value.length > 0 ? value : null;
	}
	function instant(value) {
		return main_core.Type.isString(value) && /^\d{4}-\d{2}-\d{2}T.*Z$/.test(value) ? Date.parse(value) : NaN;
	}
	function current(value, now) {
		const time = instant(value);
		return time <= now && now < time + 300_000;
	}
	function mapDisplayTier(value, now) {
		const tier = record$1(value);
		const code = text(tier.code)?.trim();
		const actualAt = text(tier.actualAt);
		const age = now - instant(actualAt);
		return code && actualAt && age >= 0 && age < HISTORY_MAX_AGE_MS ? {
			code,
			actualAt
		} : null;
	}
	function money(value) {
		const item = record$1(value);
		return item.unit === 'VIBE' && main_core.Type.isString(item.amount) && /^\d+(?:\.\d+)?$/.test(item.amount) ? {
			amount: item.amount,
			unit: 'VIBE'
		} : null;
	}
	function link(value) {
		if (!main_core.Type.isString(value) || /[\s\\]/.test(value)) {
			return null;
		}
		return /^(?:https:\/\/[^/]+|\/(?!\/))/.test(value) ? value : null;
	}
	function mapDtoToModel(dto, now = Date.now()) {
		const source = record$1(dto);
		if (source.scope !== 'personal' && source.scope !== 'company') {
			throw new Error('Invalid AI limits scope');
		}
		const presentation = record$1(source.presentation);
		const ui = record$1(source.ui);
		const actions = record$1(source.actions);
		const links = record$1(source.links);
		const actualAt = text(source.actualAt);
		const receivedAt = text(source.receivedAt) ?? actualAt;
		const version = nonnegativeInteger(source.version);
		const availability = mapAvailability(source, actualAt, receivedAt, version, now);
		const blocked = source.state === 'blocked';
		const fresh = availability === 'fresh';
		const allowed = fresh && actionableState(source.state) && ui.eligible === true;
		const independentAllowed = independentState(source.state, ui);
		const billing = independentAllowed && current(presentation.billingActualAt, now);
		const balance = independentAllowed && current(presentation.balanceActualAt, now);
		const reset = allowed && current(receivedAt, now) ? mapReset(source.reset, now) : null;
		const windows = availability !== 'unavailable' && !blocked ? mapWindows(source.windows) : [];
		return {
			adminNotification: source.scope === 'company' && allowed && ui.isAdmin === false && ['warning', 'exhausted'].includes(String(source.state)) && main_core.Type.isPlainObject(source.adminNotification) ? {
				sent: record$1(source.adminNotification).sent === true,
				requestId: text(record$1(source.adminNotification).requestId),
				availableAt: text(record$1(source.adminNotification).availableAt)
			} : null,
			companyBilling: source.scope === 'company' && ui.eligible === true ? mapCompanyBilling(source.companyBilling) : null,
			scope: source.scope,
			availability,
			actualAt,
			receivedAt,
			version,
			tier: fresh ? text(source.tier) : null,
			displayTier: source.scope === 'personal' && independentAllowed && (source.availability === 'stale' || source.availability === 'unavailable') ? mapDisplayTier(source.displayTier, now) : null,
			personalContext: fresh ? nullableRecord(source.personalContext) : null,
			subscription: fresh ? nullableRecord(source.subscription) : null,
			windows,
			state: fresh && ['blocked', 'normal', 'warning', 'exhausted'].includes(String(source.state)) ? String(source.state) : 'unavailable',
			recoveryAt: allowed ? text(source.recoveryAt) : null,
			recoveryWindowId: allowed ? text(source.recoveryWindowId) : null,
			reset,
			actions: mapActions(actions, allowed, billing, reset),
			links: mapLinks(links, source.scope, ui, billing, balance),
			presentation: mapPresentation(presentation, source.scope, ui, billing, balance, fresh && independentAllowed),
			ui: mapUi(ui, allowed, billing, balance)
		};
	}
	function mapReset(value, now) {
		const resetSource = record$1(value);
		const offer = record$1(resetSource.offer);
		const resetValid = resetSource.validUntil === null || instant(resetSource.validUntil) > now;
		const offerValid = offer.expiresAt === null || instant(offer.expiresAt) > now;
		const hasOffer = Array.isArray(offer.resetWindows) && offer.resetWindows.length > 0 && offer.resetWindows.every(id => ['5h', 'day', 'week', 'month'].includes(id)) && main_core.Type.isString(offer.revision) && offer.revision.trim().length > 0;
		let reset = null;
		if (resetValid && main_core.Type.isBoolean(resetSource.available) && (resetSource.unlimited === true && resetSource.left === null || resetSource.unlimited === false && Number.isInteger(resetSource.left) && Number(resetSource.left) >= 0) && (resetSource.available ? hasOffer && offerValid && resetSource.reason === null : resetSource.offer === null && main_core.Type.isString(resetSource.reason))) {
			reset = {
				available: resetSource.available,
				reason: text(resetSource.reason),
				unlimited: resetSource.unlimited === true,
				left: resetSource.left,
				offer: resetSource.available ? {
					resetWindows: [...offer.resetWindows],
					revision: offer.revision,
					expiresAt: text(offer.expiresAt)
				} : null,
				activeOperationId: text(resetSource.activeOperationId),
				validUntil: text(resetSource.validUntil)
			};
		}
		return reset;
	}
	function mapWindows(value) {
		return Array.isArray(value) ? value.map(item => {
			const window = record$1(item);
			return {
				id: text(window.id) ?? '',
				status: actionableState(window.status) ? window.status : 'unavailable',
				name: text(window.name) ?? '',
				usedPercent: main_core.Type.isNumber(window.usedPercent) && Number.isFinite(window.usedPercent) && window.usedPercent >= 0 ? window.usedPercent : null,
				resetAt: text(window.resetAt),
				isBlocking: window.isBlocking === true
			};
		}).filter(window => window.id !== '') : [];
	}
	function mapPresentation(presentation, scope, ui, billing, balance, freshQuota) {
		return {
			proMonthlyPrice: billing ? money(presentation.proMonthlyPrice) : null,
			proLimitMultiplier: billing && main_core.Type.isNumber(presentation.proLimitMultiplier) && Number.isFinite(presentation.proLimitMultiplier) && presentation.proLimitMultiplier > 0 ? presentation.proLimitMultiplier : null,
			nextChargeAt: scope === 'personal' && (freshQuota || billing) ? text(presentation.nextChargeAt) : null,
			nextChargeAmount: billing && scope === 'personal' ? money(presentation.nextChargeAmount) : null,
			previousTier: billing ? text(presentation.previousTier) : null,
			balance: balance && scope === 'company' && ui.canViewBalance === true ? money(presentation.balance) : null,
			seatsCost30Days: billing && scope === 'company' && ui.canViewBalance === true ? money(presentation.seatsCost30Days) : null,
			billingActualAt: billing ? text(presentation.billingActualAt) : null,
			balanceActualAt: balance ? text(presentation.balanceActualAt) : null
		};
	}
	function mapActions(actions, allowed, billing, reset) {
		return {
			reset: allowed && actions.reset === true && reset?.available === true,
			purchase: billing && actions.purchase === true,
			request: allowed && actions.request === true,
			manage: billing && actions.manage === true
		};
	}
	function mapLinks(links, scope, ui, billing, balance) {
		return {
			purchase: billing ? link(links.purchase) : null,
			upgrade: billing ? link(links.upgrade) : null,
			manage: billing && ui.canManage === true ? link(links.manage) : null,
			topup: balance && ui.isAdmin === true ? link(links.topup) : null,
			settings: billing && scope === 'company' && ui.canConfigure === true ? link(links.settings) : null
		};
	}
	function mapUi(ui, allowed, billing, balance) {
		const onboarding = record$1(ui.onboarding);
		return {
			eligible: ui.eligible === true,
			isAdmin: ui.isAdmin === true,
			canPay: allowed && ui.canPay === true,
			canViewBalance: balance && ui.canViewBalance === true,
			canManage: billing && ui.canManage === true,
			canConfigure: billing && ui.canConfigure === true,
			onboarding: {
				eligible: allowed && onboarding.eligible === true,
				seen: allowed && main_core.Type.isBoolean(onboarding.seen) ? onboarding.seen : null
			}
		};
	}
	function mapAvailability(source, actualAt, receivedAt, version, now) {
		let availability = 'unavailable';
		const sourceTime = instant(actualAt);
		const age = now - sourceTime;
		if (source.availability === 'stale' && age >= 0 && age < HISTORY_MAX_AGE_MS && version !== null) {
			availability = 'stale';
		}
		const validSnapshot = source.scope === 'personal' ? Number.isFinite(sourceTime) && Number.isFinite(instant(receivedAt)) : age >= 0 && current(receivedAt, now);
		if (source.availability === 'fresh' && version !== null && validSnapshot) {
			availability = 'fresh';
		}
		return availability;
	}
	function nullableRecord(value) {
		return main_core.Type.isPlainObject(value) ? {
			...value
		} : null;
	}
	function nonnegativeInteger(value) {
		return Number.isInteger(value) && Number(value) >= 0 ? Number(value) : null;
	}
	function actionableState(value) {
		return value === 'normal' || value === 'warning' || value === 'exhausted';
	}
	function independentState(state, ui) {
		return ['normal', 'warning', 'exhausted', 'unavailable'].includes(String(state)) && ui.eligible === true;
	}
	function mapCompanyBilling(value) {
		const source = record$1(value);
		if (source.delivery !== 'cloud' && source.delivery !== 'box') {
			return null;
		}
		return {
			delivery: source.delivery,
			market: record$1(source.market),
			vibePlus: record$1(source.vibePlus),
			vibeBalance: record$1(source.vibeBalance)
		};
	}

	class LoadLimits {
		store;
		service;
		options;
		#generation = 0;
		#timer = null;
		#disposed = false;
		#paused = false;
		#refreshAt = null;
		constructor(store, service = new LimitsService(), options = {}) {
			this.store = store;
			this.service = service;
			this.options = options;
		}
		load(scope, refresh = false, onResult) {
			return this.#load(scope, refresh, undefined, onResult);
		}
		async #load(scope, refresh, previous, onResult) {
			if (this.#disposed || this.#paused) {
				return;
			}
			if (scope !== 'personal' && scope !== 'company') {
				throw new Error('Invalid AI limits scope');
			}
			const generation = ++this.#generation;
			this.#clearTimer();
			if (this.store.scope !== scope) {
				this.store.view = null;
			}
			this.store.scope = scope;
			if (!previous) {
				this.store.loading = true;
				this.store.error = false;
			}
			let status = null;
			try {
				const dto = await this.service.load(scope, refresh);
				if (!this.#current(generation)) {
					return;
				}
				const view = mapDtoToModel(dto);
				if (view.scope !== scope) {
					throw new Error('AI limits response scope mismatch');
				}
				if (previous && !acceptBackgroundView(view, dto)) {
					this.#schedule(previous);
					return;
				}
				this.store.view = view;
				this.#schedule(view);
				this.options.onLoaded?.(view);
				const refreshStatus = record$1(dto).refreshStatus;
				if (refreshStatus === 'success' || refreshStatus === 'error') {
					status = refreshStatus;
				}
			} catch (error) {
				status = 'error';
				if (this.#current(generation)) {
					if (previous && !accessDenied$1(error)) {
						this.#schedule(previous);
						return;
					}
					this.store.error = true;
					this.store.view = this.#failedView(scope, error);
					this.#schedule(this.store.view);
				}
			} finally {
				if (this.#current(generation)) {
					this.store.loading = false;
					if (refresh && status !== null) {
						onResult?.(status);
					}
				}
			}
		}
		hydrate(dto) {
			if (this.#disposed) {
				return;
			}
			const view = mapDtoToModel(dto);
			this.#generation++;
			this.#clearTimer();
			this.store.scope = view.scope;
			this.store.view = view;
			this.store.loading = false;
			this.store.error = false;
			this.#schedule(view);
		}
		refresh(scope = this.store.scope) {
			return this.load(scope);
		}
		pause() {
			this.#paused = true;
			this.#generation++;
			this.#clearTimer();
			if (this.store.loading) {
				this.#refreshAt = Date.now();
				this.store.loading = false;
			}
		}
		resume() {
			if (this.#disposed || !this.#paused) {
				return;
			}
			this.#paused = false;
			if (this.#refreshAt !== null && this.#refreshAt <= Date.now() && this.options.autoRefresh !== false) {
				void this.refresh();
			} else if (this.store.view) {
				if (this.#refreshAt !== null && this.#refreshAt <= Date.now()) {
					this.#expire();
				}
				this.#schedule(this.store.view);
			}
		}
		dispose() {
			this.#disposed = true;
			this.#generation++;
			this.#clearTimer();
			this.store.loading = false;
		}
		#current(generation) {
			return !this.#disposed && !this.#paused && generation === this.#generation;
		}
		#clearTimer() {
			if (this.#timer !== null) {
				clearTimeout(this.#timer);
				this.#timer = null;
			}
		}
		#failedView(scope, error) {
			const eligible = scope === 'company' && this.options.autoRefresh === false && this.store.view?.ui.eligible === true && !accessDenied$1(error);
			return mapDtoToModel({
				scope,
				availability: 'unavailable',
				ui: {
					eligible
				}
			});
		}
		#expire() {
			const current = this.store.view;
			if (current) {
				const manualCompany = current.scope === 'company' && this.options.autoRefresh === false;
				const expired = Date.now() >= instant(current.receivedAt) + 300_000 || current.windows.some(window => instant(window.resetAt) <= Date.now());
				const source = manualCompany && current.availability === 'fresh' && expired ? {
					...current,
					availability: 'stale'
				} : current;
				const mapped = mapDtoToModel(source);
				this.store.view = {
					...mapped,
					windows: manualCompany || current.availability === 'stale' ? mapped.windows : current.windows,
					actions: {
						...mapped.actions,
						reset: false,
						request: false
					},
					reset: null
				};
			}
		}
		#automaticBoundaries(view, pending, now) {
			if (this.options.autoRefresh === false) {
				return [];
			}
			if (view.scope === 'personal' && view.availability === 'fresh' && !pending) {
				return [now + 300_000];
			}
			if (view.availability === 'stale') {
				return [now + (this.options.retryDelayMs ?? 300_000)];
			}
			if (!pending && view.availability === 'unavailable' && (this.options.retryDelayMs || view.scope === 'personal' && view.ui.eligible)) {
				return [now + (this.options.retryDelayMs ?? 60_000)];
			}
			return [];
		}
		#schedule(view, pending = false) {
			this.#clearTimer();
			const generation = this.#generation;
			const now = Date.now();
			const snapshotExpiresAt = instant(view.receivedAt) + 300_000;
			const boundaries = [instant(view.reset?.validUntil), instant(view.reset?.offer?.expiresAt), instant(view.presentation.billingActualAt) + 300_000, instant(view.presentation.balanceActualAt) + 300_000, instant(view.displayTier?.actualAt) + HISTORY_MAX_AGE_MS, ...view.windows.map(window => instant(window.resetAt))].filter(time => time > now);
			if (snapshotExpiresAt > now && (view.scope === 'company' || view.reset?.available)) {
				boundaries.push(snapshotExpiresAt);
			}
			boundaries.push(...this.#automaticBoundaries(view, pending, now));
			if (view.availability === 'stale') {
				boundaries.push(instant(view.actualAt) + HISTORY_MAX_AGE_MS);
			}
			this.#refreshAt = boundaries.length > 0 ? Math.min(...boundaries) : null;
			if (this.#paused || this.#refreshAt === null) {
				return;
			}
			const timer = setTimeout(() => {
				if (!this.#current(generation) || this.#timer !== timer || this.store.scope !== view.scope) {
					return;
				}
				this.#timer = null;
				if (this.options.autoRefresh !== false && this.options.silentRefresh && view.availability === 'fresh') {
					void this.#load(view.scope, false, view);
					return;
				}
				this.#expire();
				if (this.options.autoRefresh !== false && !this.store.loading) {
					void this.refresh(view.scope);
				}
				if (this.store.view) {
					this.#schedule(this.store.view, true);
				}
			}, this.#refreshAt - now);
			this.#timer = timer;
		}
	}
	function acceptBackgroundView(view, dto) {
		const source = record$1(dto);
		return record$1(source.ui).eligible === false || source.state === 'blocked' || Boolean(view.displayTier) || view.availability === 'fresh' && view.state !== 'unavailable' && view.ui.eligible;
	}
	function accessDenied$1(error) {
		const errors = record$1(error).errors;
		return Array.isArray(errors) && errors.some(item => ['ACCESS_DENIED', 'AUTHENTICATION_REQUIRED'].includes(record$1(item).code));
	}

	const LimitsLoader = ui_vue3.defineComponent({
		name: 'VibecodeconnectorAiLimitsLoader',
		props: {
			size: {
				type: Number,
				default: 48
			}
		},
		setup(props) {
			const target = ui_vue3.shallowRef(null);
			let loader = null;
			ui_vue3.onMounted(() => {
				loader = new main_loader.Loader({
					target: target.value,
					size: props.size,
					mode: 'inline'
				});
				void loader.show();
			});
			ui_vue3.onBeforeUnmount(() => loader?.destroy());
			return {
				target,
				label: main_core.Loc.getMessage('VIBECODECONNECTOR_AI_LIMITS_LOADING_ARIA')
			};
		},
		template: '<div ref="target" role="status" :aria-label="label"></div>'
	});

	function resetTimestamp(resetAt) {
		if (!main_core.Type.isStringFilled(resetAt)) {
			return null;
		}
		const timestamp = Date.parse(resetAt);
		return Number.isFinite(timestamp) ? timestamp : null;
	}
	function formatResetDate(timestamp) {
		return main_date.DateTimeFormat.format(main_date.DateTimeFormat.getFormat('FORMAT_DATETIME'), main_date.Timezone.UserTime.getDate(timestamp / 1000));
	}
	function formatResetDuration(timestamp, now) {
		return new main_date.DurationFormat(Math.ceil((timestamp - now) / 60000) * 60000).format({
			format: 'd H i',
			style: 'short'
		});
	}
	function formatTileResetDuration(timestamp, now) {
		const milliseconds = Math.max(0, Math.ceil((timestamp - now) / 60000) * 60000);
		return new main_date.DurationFormat(milliseconds).format({
			format: milliseconds >= 86400000 ? 'd H' : 'H i',
			style: 'short'
		});
	}

	const Window = ui_vue3.defineComponent({
		name: 'VibecodeconnectorAiLimitsWindow',
		components: {
			LimitsLoader,
			TextSm: ui_system_typography_vue.TextSm,
			TextXs: ui_system_typography_vue.TextXs,
			Text2Xs: ui_system_typography_vue.Text2Xs,
			HeadlineSm: ui_system_typography_vue.HeadlineSm
		},
		props: {
			scope: {
				type: String,
				default: 'personal'
			},
			window: {
				type: Object,
				required: true
			},
			loading: {
				type: Boolean,
				default: false
			},
			compact: {
				type: Boolean,
				default: false
			},
			historical: {
				type: Boolean,
				default: false
			},
			tile: {
				type: Boolean,
				default: false
			},
			tileSize: {
				type: Number,
				default: 60
			}
		},
		setup() {
			return {
				lifecycle: ui_vue3.markRaw({
					ring: null,
					timer: undefined
				})
			};
		},
		data() {
			return {
				now: Date.now()
			};
		},
		computed: {
			linear() {
				return this.scope === 'company' && !this.compact;
			},
			displayName() {
				if (this.scope === 'personal') {
					return formatPersonalWindowName(this.window);
				}
				return this.message(`RESET_WINDOW_${this.window.id.toUpperCase()}`) || this.window.name || this.window.id;
			},
			percent() {
				return main_core.Type.isNumber(this.window.usedPercent) && Number.isFinite(this.window.usedPercent) ? this.window.usedPercent : null;
			},
			visualPercent() {
				return main_core.Type.isNull(this.percent) ? null : Math.max(0, Math.min(100, this.percent));
			},
			level() {
				if (main_core.Type.isNull(this.percent)) {
					return 'unavailable';
				}
				if (this.historical) {
					return 'normal';
				}
				return this.window.status;
			},
			ringColor() {
				return {
					normal: ui_progressround.ProgressRoundColor.PRIMARY,
					unavailable: ui_progressround.ProgressRoundColor.PRIMARY,
					warning: ui_progressround.ProgressRoundColor.WARNING,
					exhausted: ui_progressround.ProgressRoundColor.DANGER
				}[this.level] ?? ui_progressround.ProgressRoundColor.PRIMARY;
			},
			status() {
				if (this.historical) {
					return '';
				}
				const key = {
					normal: 'NORMAL',
					warning: 'WARNING',
					unavailable: 'UNAVAILABLE',
					exhausted: this.window.isBlocking ? 'EXHAUSTED' : 'EXHAUSTED_CONTINUES'
				}[this.level];
				return this.message(key);
			},
			accessibleName() {
				return this.message(this.scope === 'company' ? 'COMPANY_WINDOW_ARIA' : 'WINDOW_ARIA', {
					'#WINDOW_NAME#': this.displayName
				});
			},
			accessibleValue() {
				if (this.historical) {
					return this.percentText;
				}
				const key = {
					normal: 'STATUS_ARIA',
					unavailable: 'UNAVAILABLE',
					warning: 'STATUS_WARNING_ARIA',
					exhausted: this.window.isBlocking ? 'STATUS_EXHAUSTED_ARIA' : 'STATUS_CONTINUES_ARIA'
				}[this.level];
				return this.message(key ?? 'STATUS_ARIA', {
					'#WINDOW_NAME#': this.displayName,
					'#PERCENT#': this.formattedPercent
				});
			},
			formattedPercent() {
				return formatUsedPercent(this.percent);
			},
			percentText() {
				return this.message(this.compact || this.tile ? 'WINDOW_PERCENT' : 'PERCENT', {
					'#PERCENT#': this.formattedPercent
				});
			},
			resetTime() {
				return this.historical ? null : resetTimestamp(this.window.resetAt);
			},
			absoluteReset() {
				return main_core.Type.isNull(this.resetTime) ? null : this.message('RESET_AT', {
					'#DATE#': formatResetDate(this.resetTime)
				});
			},
			tileReset() {
				return main_core.Type.isNull(this.resetTime) ? null : this.message('WINDOW_RESET_IN', {
					'#DURATION#': formatTileResetDuration(this.resetTime, this.now)
				});
			},
			relativeReset() {
				if (main_core.Type.isNull(this.resetTime) || this.resetTime <= this.now) {
					return null;
				}
				const key = !this.linear && this.level === 'exhausted' && this.window.isBlocking ? 'AVAILABLE_IN' : 'RESET_IN';
				const formatDuration = this.scope === 'company' ? formatTileResetDuration : formatResetDuration;
				return this.message(key, {
					'#DURATION#': formatDuration(this.resetTime, this.now)
				});
			}
		},
		watch: {
			linear() {
				void this.$nextTick(() => this.renderRing());
			},
			visualPercent() {
				this.renderRing();
			},
			ringColor() {
				this.renderRing();
			},
			resetTime() {
				this.scheduleClock();
			},
			compact() {
				this.renderRing();
				this.scheduleClock();
			},
			tile() {
				this.renderRing();
			},
			tileSize() {
				this.renderRing();
			}
		},
		mounted() {
			this.renderRing();
			this.scheduleClock();
		},
		beforeUnmount() {
			this.lifecycle.ring?.destroy();
			this.lifecycle.ring = null;
			clearTimeout(this.lifecycle.timer);
		},
		methods: {
			message(key, replacements = {}) {
				return main_core.Loc.getMessage(`VIBECODECONNECTOR_AI_LIMITS_${key}`, replacements) ?? '';
			},
			renderRing() {
				this.lifecycle.ring?.destroy();
				this.lifecycle.ring = null;
				if (this.linear || main_core.Type.isNull(this.visualPercent)) {
					return;
				}
				this.lifecycle.ring = new ui_progressround.ProgressRound({
					value: this.visualPercent,
					maxValue: 100,
					width: this.compact ? 52 : this.tile ? this.tileSize : 84,
					lineSize: this.compact ? 4 : this.tile ? 5 : 8,
					color: this.ringColor,
					statusType: ui_progressround.ProgressRoundStatus.NONE,
					useAirDesign: true,
					textBefore: '',
					textAfter: '',
					colorTrack: '',
					colorBar: '',
					fill: false,
					finished: false,
					rotation: false
				});
				this.lifecycle.ring.renderTo(this.$refs.ring);
			},
			scheduleClock() {
				clearTimeout(this.lifecycle.timer);
				this.lifecycle.timer = undefined;
				this.now = Date.now();
				if (!this.compact && !main_core.Type.isNull(this.resetTime) && this.resetTime > this.now) {
					this.lifecycle.timer = setTimeout(() => this.scheduleClock(), Math.min(60000, this.resetTime - this.now));
				}
			}
		},
		template: `
		<div class="vibecodeconnector-ai-limits-window"
			:class="['--' + level, { '--compact': compact, '--linear': linear, '--tile': tile }]" :aria-busy="loading">
			<template v-if="linear">
				<div class="vibecodeconnector-ai-limits-window__heading">
					<TextSm tag="div" accent>{{ displayName }}</TextSm>
					<TextSm v-if="visualPercent !== null" tag="div">{{ percentText }}</TextSm>
				</div>
				<div class="vibecodeconnector-ai-limits-window__track"
					:role="visualPercent === null ? null : 'progressbar'" :aria-label="accessibleName"
					:aria-valuemin="visualPercent === null ? null : 0" :aria-valuemax="visualPercent === null ? null : 100"
					:aria-valuenow="visualPercent" :aria-valuetext="visualPercent === null ? null : accessibleValue">
					<div v-if="visualPercent !== null" class="vibecodeconnector-ai-limits-window__bar"
						:style="{ width: visualPercent + '%' }"/>
				</div>
			</template>
			<TextSm v-if="!compact && !linear && !tile" tag="div">{{ displayName }}</TextSm>
			<div v-if="!linear" class="vibecodeconnector-ai-limits-window__indicator"
				:style="tile ? { '--vibecodeconnector-ai-limits-tile-size': tileSize + 'px' } : null">
				<div ref="ring" aria-hidden="true"/>
				<div v-if="visualPercent !== null" role="progressbar" :aria-label="accessibleName"
					aria-valuemin="0" aria-valuemax="100" :aria-valuenow="visualPercent"
					:aria-valuetext="accessibleValue">
					<TextXs v-if="compact">{{ percentText }}</TextXs>
					<TextSm v-else-if="tile" accent>{{ percentText }}</TextSm>
					<HeadlineSm v-else>{{ percentText }}</HeadlineSm>
				</div>
			</div>
			<TextXs v-if="compact" tag="span">{{ displayName }}</TextXs>
			<TextSm v-if="tile" tag="div">{{ displayName }}</TextSm>
			<TextXs v-if="compact && visualPercent === null" tag="span">{{ status }}</TextXs>
			<LimitsLoader v-if="!compact && loading && visualPercent === null" :size="24"/>
			<div v-if="linear && (relativeReset || visualPercent === null || (level === 'exhausted' && !window.isBlocking))"
				class="vibecodeconnector-ai-limits-window__footer">
				<TextXs v-if="!loading && (visualPercent === null || (level === 'exhausted' && !window.isBlocking))"
					tag="div" class="vibecodeconnector-ai-limits-window__status">{{ status }}</TextXs>
				<Text2Xs v-if="relativeReset" tag="time" :datetime="window.resetAt" :title="absoluteReset"
					class="vibecodeconnector-ai-limits-window__countdown">{{ relativeReset }}</Text2Xs>
			</div>
			<TextSm v-if="!compact && !linear && (!tile || visualPercent === null || level === 'exhausted')
				&& (!loading || visualPercent !== null)" tag="div"
				class="vibecodeconnector-ai-limits-window__status">{{ status }}</TextSm>
			<TextXs v-if="!compact && !linear && !tile && relativeReset" tag="div"
				class="vibecodeconnector-ai-limits-window__countdown">{{ relativeReset }}</TextXs>
			<Text2Xs v-if="!compact && !linear && tile && tileReset" tag="time"
				class="vibecodeconnector-ai-limits-window__tile-reset"
				:datetime="window.resetAt" :title="absoluteReset">{{ tileReset }}</Text2Xs>
			<TextXs v-if="!compact && !linear && !tile && absoluteReset" tag="time"
				:datetime="window.resetAt" :title="absoluteReset">{{ absoluteReset }}</TextXs>
		</div>
	`
	});

	const PersonalWindows = ui_vue3.defineComponent({
		name: 'VibecodeconnectorAiLimitsPersonalWindows',
		components: {
			Window
		},
		props: {
			scope: {
				type: String,
				default: 'personal'
			},
			windows: {
				type: Array,
				required: true
			},
			loading: {
				type: Boolean,
				default: false
			},
			historical: {
				type: Boolean,
				default: false
			},
			tileSize: {
				type: Number,
				default: 60
			}
		},
		template: `
		<div class="vibecodeconnector-ai-limits-windows"
			:class="{ '--linear': scope === 'company', '--tiles': scope === 'personal' }">
			<Window v-for="window in windows" :key="window.id" :window="window" :loading="loading"
				:scope="scope" :historical="historical" :tile="scope === 'personal'" :tileSize="tileSize"/>
		</div>
	`
	});

	const COMPANY_SLIDER_WIDTH = 830;
	const COMPANY_USAGE_SLIDER_WIDTH = 740;

	class BillingReturn {
		#disposed = false;
		#active = false;
		open(url, read) {
			if (this.#disposed || this.#active) {
				return false;
			}
			this.#active = true;
			let returned = false;
			try {
				const opened = main_sidepanel.SidePanel.Instance.open(url, {
					cacheable: false,
					events: {
						onCloseComplete: () => {
							if (returned || this.#disposed) {
								return;
							}
							returned = true;
							void read().catch(() => {}).finally(() => {
								this.#active = false;
							});
						}
					}
				});
				if (!opened) {
					this.#active = false;
				}
				return Boolean(opened);
			} catch {
				this.#active = false;
				return false;
			}
		}
		dispose() {
			this.#disposed = true;
		}
	}

	function billingLink(link, view) {
		if (!view || !['personal', 'company'].includes(view.scope) || !['purchase', 'upgrade', 'manage', 'topup', 'settings'].includes(link)) {
			return null;
		}
		const current = mapDtoToModel(view);
		if (!current.ui.eligible || current.state === 'blocked' || current.scope === 'personal' && current.availability !== 'fresh') {
			return null;
		}
		if (current.scope === 'company' && !current.ui.isAdmin) {
			return null;
		}
		return projectedBillingLink(link, current);
	}
	function projectedBillingLink(link, current) {
		if (link === 'settings') {
			return current.scope === 'company' && current.ui.canConfigure ? current.links.settings : null;
		}
		if (link === 'topup') {
			return current.scope === 'company' && current.ui.isAdmin ? current.links.topup : null;
		}
		if (link === 'manage') {
			return current.actions.manage && current.ui.canManage ? current.links.manage : null;
		}
		return current.actions.purchase && current.ui.canPay ? current.links[link] : null;
	}
	class OpenBilling {
		read;
		#return = new BillingReturn();
		constructor(read) {
			this.read = read;
		}
		async open(link, view) {
			const url = billingLink(link, view);
			return url !== null && this.#return.open(url, () => this.read(view.scope));
		}
		dispose() {
			this.#return.dispose();
		}
	}

	const PersonalSkeleton = ui_vue3.defineComponent({
		name: 'VibecodeconnectorAiLimitsPersonalSkeleton',
		components: {
			BLine: ui_system_skeleton_vue.BLine,
			BCircle: ui_system_skeleton_vue.BCircle
		},
		template: `
		<div class="vibecodeconnector-ai-limits-personal-skeleton" aria-hidden="true"
			data-testid="ai-limits-personal-skeleton">
			<div class="vibecodeconnector-ai-limits-personal__card --subscription">
				<BLine :width="72" :height="29"/>
				<div class="vibecodeconnector-ai-limits-personal__subscription-details">
					<div class="vibecodeconnector-ai-limits-personal-skeleton__charge">
						<BLine :height="19"/>
					</div>
				</div>
				<BLine :width="120" :height="32" :radius="10"/>
			</div>
			<div class="vibecodeconnector-ai-limits-personal__card --quotas">
				<div class="vibecodeconnector-ai-limits-personal__quota-heading">
					<BLine :width="64" :height="20"/>
				</div>
				<div class="vibecodeconnector-ai-limits-windows --tiles">
					<div v-for="index in 3" :key="index"
						class="vibecodeconnector-ai-limits-window --tile"
						data-testid="ai-limits-personal-skeleton-quota">
						<BCircle :size="68"/>
						<BLine :width="64" :height="19"/>
						<BLine :width="72" :height="16"/>
					</div>
				</div>
			</div>
			<div class="vibecodeconnector-ai-limits-personal__card --explanation">
				<div class="vibecodeconnector-ai-limits-personal-skeleton__explanation-title">
					<BLine :width="164" :height="20"/>
				</div>
				<BLine v-for="index in 5" :key="index" :height="17"/>
				<BLine :width="172" :height="17"/>
			</div>
		</div>
	`
	});

	const Personal = ui_vue3.defineComponent({
		name: 'VibecodeconnectorAiLimitsPersonal',
		components: {
			HeadlineLg: ui_system_typography_vue.HeadlineLg,
			HeadlineSm: ui_system_typography_vue.HeadlineSm,
			HeadlineXs: ui_system_typography_vue.HeadlineXs,
			TextSm: ui_system_typography_vue.TextSm,
			TextXs: ui_system_typography_vue.TextXs,
			PersonalWindows,
			PersonalSkeleton,
			UiButton: ui_vue3_components_button.Button,
			BIcon: ui_iconSet_api_vue.BIcon,
			BMenu: ui_system_menu_vue.BMenu
		},
		props: {
			refreshSubscription: {
				type: Function,
				default: null
			},
			openPersonalAccess: {
				type: Function,
				default: null
			},
			confirmReset: {
				type: Function,
				default: null
			},
			view: {
				type: Object,
				default: null
			},
			loading: {
				type: Boolean,
				default: false
			},
			loadFailed: {
				type: Boolean,
				default: false
			},
			resetPending: {
				type: Boolean,
				default: false
			}
		},
		emits: ['block-mounted', 'quota-action'],
		setup() {
			return {
				productIcon: ui_iconSet_api_core.Solid.CROWN,
				refreshIcon: ui_iconSet_api_core.Outline.REFRESH,
				moreIcon: ui_iconSet_api_core.Outline.MORE_M,
				AirButtonStyle: ui_vue3_components_button.AirButtonStyle,
				ButtonSize: ui_vue3_components_button.ButtonSize,
				formatVibeAmount,
				formatMultiplier,
				formatTierName,
				agentName: getAgentName()
			};
		},
		data() {
			return {
				now: Date.now(),
				clock: undefined,
				openingAccess: false,
				subscriptionMenuOpen: false,
				subscriptionHeader: null
			};
		},
		mounted() {
			this.clock = window.setInterval(() => {
				this.now = Date.now();
			}, 60000);
		},
		beforeUnmount() {
			window.clearInterval(this.clock);
		},
		watch: {
			view: {
				immediate: true,
				handler() {
					if (!this.loading || !this.subscriptionHeader) {
						this.rememberSubscriptionHeader();
					}
				}
			},
			loading(loading) {
				if (!loading) {
					this.rememberSubscriptionHeader();
				}
			}
		},
		computed: {
			initialLoading() {
				return this.loading && !this.view;
			},
			backgroundRefreshing() {
				return this.loading && this.subscriptionHeader !== null && this.view?.scope === 'personal' && this.view.ui.eligible && this.view.state !== 'blocked';
			},
			visible() {
				return this.view?.scope === 'personal' && this.view.ui.eligible;
			},
			tierCode() {
				return this.view?.personalContext?.effectiveTier ?? (this.backgroundRefreshing ? this.subscriptionHeader?.effectiveTier : null);
			},
			tierName() {
				return formatTierName(this.tierCode);
			},
			status() {
				if (this.view?.state === 'blocked') {
					return this.message('PERSONAL_BLOCKED');
				}
				return this.message('UNAVAILABLE');
			},
			chargeIn() {
				return this.remaining(this.view?.presentation.nextChargeAt ?? (this.backgroundRefreshing ? this.subscriptionHeader?.nextChargeAt : null) ?? null);
			},
			changeTierDisabled() {
				return !this.openPersonalAccess || this.openingAccess || this.loading || this.view?.state === 'blocked';
			},
			actualDate() {
				return this.date(this.view?.actualAt ?? null);
			},
			previousTier() {
				const tier = this.view?.presentation.previousTier;
				return tier === 'FREE' ? null : formatTierName(tier);
			},
			windowsText() {
				return this.message('PERSONAL_WINDOWS', {
					'#WINDOWS#': this.view?.windows.map(formatPersonalWindowName).join(', ') ?? ''
				});
			},
			stops() {
				return this.view?.windows.some(window => window.isBlocking) ?? false;
			},
			attentionWindow() {
				if (this.view?.availability !== 'fresh' || this.view.state === 'blocked') {
					return null;
				}
				return this.view.windows.reduce((maximum, window) => {
					return main_core.Type.isNumber(window.usedPercent) && Number.isFinite(window.usedPercent) && (window.status === 'warning' || window.status === 'exhausted') && window.usedPercent > (maximum?.usedPercent ?? -Infinity) ? window : maximum;
				}, null);
			},
			attentionText() {
				const window = this.attentionWindow;
				if (!window) {
					return '';
				}
				const key = window.status === 'exhausted' ? window.isBlocking ? 'STATUS_EXHAUSTED_ARIA' : 'STATUS_CONTINUES_ARIA' : 'STATUS_WARNING_ARIA';
				return this.message(key, {
					'#WINDOW_NAME#': formatPersonalWindowName(window),
					'#PERCENT#': formatUsedPercent(window.usedPercent)
				});
			},
			resetIn() {
				return this.remaining(this.attentionWindow?.resetAt ?? null);
			}
		},
		methods: {
			rememberSubscriptionHeader() {
				const view = this.view;
				this.subscriptionHeader = view?.scope === 'personal' && view.availability === 'fresh' && view.ui.eligible && view.state !== 'blocked' ? {
					effectiveTier: view.personalContext?.effectiveTier,
					nextChargeAt: view.presentation.nextChargeAt
				} : null;
			},
			toggleSubscriptionMenu() {
				if (this.changeTierDisabled) {
					return;
				}
				this.subscriptionMenuOpen = !this.subscriptionMenuOpen;
				if (this.subscriptionMenuOpen) {
					this.$emit('quota-action', 'subscription', 'open_menu');
				}
			},
			async changeTier(action) {
				if (this.changeTierDisabled) {
					return;
				}
				this.$emit('quota-action', 'subscription', action);
				this.openingAccess = true;
				try {
					await this.openPersonalAccess();
				} finally {
					this.openingAccess = false;
				}
			},
			reset() {
				const reset = this.view?.reset;
				if (!this.resetPending && !this.loading && this.confirmReset && reset?.offer) {
					void this.confirmReset({
						...reset.offer,
						validUntil: reset.validUntil
					});
				}
			},
			message(key, replacements = {}) {
				return main_core.Loc.getMessage(`VIBECODECONNECTOR_AI_LIMITS_${key}`, replacements) ?? '';
			},
			remaining(value) {
				const timestamp = resetTimestamp(value);
				return timestamp !== null && timestamp > this.now ? formatTileResetDuration(timestamp, this.now) : null;
			},
			date(value) {
				const timestamp = resetTimestamp(value);
				return timestamp === null ? null : formatResetDate(timestamp);
			}
		},
		template: `
		<main class="vibecodeconnector-ai-limits-personal --ui-context-content-light" :aria-busy="loading">
			<HeadlineSm tag="h1">{{ agentName }}</HeadlineSm>
			<div v-if="initialLoading" role="status" :aria-label="message('LOADING_ARIA')">
				<PersonalSkeleton/>
			</div>
			<TextSm v-else-if="!backgroundRefreshing
				&& (!visible || view.availability === 'unavailable' || view.state === 'blocked')"
				tag="p" role="status">{{ status }}</TextSm>
			<UiButton v-if="loadFailed && refreshSubscription" :text="message('PERSONAL_REFRESH')"
				:size="ButtonSize.SMALL" :style="AirButtonStyle.OUTLINE" :disabled="loading || resetPending"
				@click="refreshSubscription('retry')"/>
			<template v-if="visible">
				<section v-if="view.displayTier" class="vibecodeconnector-ai-limits-personal__card">
					<HeadlineSm tag="h2" accent>{{ formatTierName(view.displayTier.code) }}</HeadlineSm>
				</section>
				<section v-else-if="tierName || chargeIn || view.presentation.nextChargeAmount"
					class="vibecodeconnector-ai-limits-personal__card --subscription" :data-tier="tierName"
					@vue:mounted="$emit('block-mounted', 'subscription', $event.el)">
					<button v-if="refreshSubscription" type="button" class="vibecodeconnector-ai-limits-personal__refresh"
						:aria-label="message('PERSONAL_REFRESH')" :title="message('PERSONAL_REFRESH')"
						:disabled="loading || resetPending" @click="refreshSubscription('refresh')">
						<BIcon :name="refreshIcon" :size="20" aria-hidden="true"/>
					</button>
					<HeadlineLg v-if="tierName" tag="h2" accent>{{ tierName }}</HeadlineLg>
					<div class="vibecodeconnector-ai-limits-personal__subscription-details">
						<TextSm v-if="previousTier && tierCode === 'FREE'" tag="p">
							{{ message('PERSONAL_PREVIOUS', { '#TIER#': previousTier }) }}
						</TextSm>
						<TextSm tag="p">
							{{ chargeIn ? message('PERSONAL_CHARGE_IN', { '#DURATION#': chargeIn })
								: message('PERSONAL_CHARGE_DATE', { '#DATE#': '—' }) }}
						</TextSm>
						<TextSm v-if="view.presentation.nextChargeAmount" tag="p">
							{{ message('PERSONAL_CHARGE_AMOUNT', {
								'#AMOUNT#': formatVibeAmount(view.presentation.nextChargeAmount.amount) }) }}
						</TextSm>
						<TextSm v-if="tierCode === 'FREE' && view.presentation.proMonthlyPrice
							&& view.presentation.proLimitMultiplier" tag="p">
							{{ message('PERSONAL_PRO', { '#MULTIPLIER#': formatMultiplier(view.presentation.proLimitMultiplier),
								'#AMOUNT#': formatVibeAmount(view.presentation.proMonthlyPrice.amount) }) }}
						</TextSm>
					</div>
					<div class="vibecodeconnector-ai-limits-personal__actions">
						<UiButton :text="message('PERSONAL_CHANGE_TIER')" :style="AirButtonStyle.FILLED_WHITE"
							:disabled="changeTierDisabled" :loading="openingAccess" @click="changeTier('change_plan')"/>
						<template v-if="view.personalContext?.hasPaidSubscription">
							<button type="button" ref="subscriptionMenuButton"
								class="vibecodeconnector-ai-limits-personal__more"
								:aria-label="message('BILLING_MANAGE')" :title="message('BILLING_MANAGE')"
								aria-haspopup="menu" :aria-expanded="subscriptionMenuOpen" :disabled="changeTierDisabled"
								@click="toggleSubscriptionMenu">
								<BIcon :name="moreIcon" :size="24" aria-hidden="true"/>
							</button>
							<BMenu v-if="subscriptionMenuOpen && !changeTierDisabled"
								:options="{ bindElement: $refs.subscriptionMenuButton,
									className: 'vibecodeconnector-ai-limits-subscription-menu',
									items: [{ title: message('PERSONAL_CANCEL_SUBSCRIPTION'),
										onClick: () => changeTier('cancel_subscription') }] }"
								@close="subscriptionMenuOpen = false"/>
						</template>
					</div>
				</section>
				<div v-if="attentionWindow" class="vibecodeconnector-ai-limits-personal__notice"
					:class="{ '--exhausted': attentionWindow.status === 'exhausted' }" role="status">
					<div class="vibecodeconnector-ai-limits-personal__notice-icon">
						<BIcon :name="productIcon" :size="22" aria-hidden="true"/>
					</div>
					<div class="vibecodeconnector-ai-limits-personal__notice-text">
						<TextXs tag="p" accent>{{ attentionText }}</TextXs>
						<TextXs v-if="resetIn" tag="p">
							{{ message('RESET_IN', { '#DURATION#': resetIn }) }}
						</TextXs>
					</div>
				</div>
				<section v-if="view.windows.length" class="vibecodeconnector-ai-limits-personal__card --quotas"
					@vue:mounted="$emit('block-mounted', 'quota', $event.el)">
					<div class="vibecodeconnector-ai-limits-personal__quota-heading">
						<HeadlineXs tag="h2" accent>{{ message('PERSONAL_QUOTAS') }}</HeadlineXs>
						<div v-if="confirmReset && (resetPending || (view.availability === 'fresh' && view.actions.reset
							&& view.reset?.available && view.reset.offer))" class="vibecodeconnector-ai-limits-personal__reset">
							<UiButton :text="message('RESET_CONFIRM')" :size="ButtonSize.SMALL"
								:style="AirButtonStyle.OUTLINE" :disabled="resetPending || loading"
								:loading="resetPending" @click="reset"/>
						</div>
					</div>
					<PersonalWindows :windows="view.windows" :loading="loading" :tileSize="68"
						:historical="view.availability === 'stale'"/>
					<TextXs v-if="view.availability === 'stale' && actualDate" tag="p"
						class="vibecodeconnector-ai-limits-personal__actual" data-testid="ai-limits-actual-caption">
						{{ message('PERSONAL_ACTUAL', { '#DATE#': actualDate }) }}
					</TextXs>
					<TextSm v-if="tierCode === 'FREE' && view.state === 'exhausted' && stops" tag="p">
						{{ message('PERSONAL_FREE_EXHAUSTED') }}
					</TextSm>
				</section>
				<section class="vibecodeconnector-ai-limits-personal__card --explanation">
					<HeadlineXs tag="h2" accent>{{ message('PERSONAL_EXPLANATION') }}</HeadlineXs>
					<TextXs tag="p">
						{{ message('PERSONAL_SUBSCRIPTION_DESCRIPTION', { '#COPILOT_NAME#': agentName }) }}
					</TextXs>
					<TextXs v-if="view.windows.length" tag="p">{{ windowsText }}</TextXs>
					<TextXs v-if="stops" tag="p">{{ message('PERSONAL_STOP') }}</TextXs>
					<TextXs tag="p">{{ message('PERSONAL_INDEPENDENT') }}</TextXs>
				</section>
			</template>
		</main>
	`
	});

	class CompanyBillingActions {
		showHelp(code) {
			ui_infoHelper.FeaturePromotersRegistry.getPromoter({
				code
			}).show();
		}
		async subscription(action) {
			switch (action.kind) {
				case 'slider':
					main_sidepanel.SidePanel.Instance.open(action.target, {
						...action.params,
						allowChangeHistory: false
					});
					break;
				case 'promoter':
					this.showHelp(action.target);
					break;
				case 'demo':
					await main_core.Runtime.loadExtension('marketplace');
					main_core.Reflection.getClass('BX.rest.Marketplace.openDemoSubscription')?.call(main_core.Reflection.getClass('BX.rest.Marketplace'), () => {
						main_core.Page.getRootWindow().location.href = '/settings/license.php?subscription_trial=Y';
					});
					break;
				case 'vibeTrial':
					await main_core.ajax.runAction('bitrix24.license.demolicense.activateVibePlus');
					main_core.Page.getRootWindow().location.reload();
					break;
			}
		}
		async refreshBalance() {
			const response = await main_core.ajax.runAction('vibecodeconnector.VibeBalance.refresh');
			return response.data;
		}
		async requestTopUp() {
			await main_core.ajax.runAction('vibecodeconnector.VibeBalance.requestTopUp', {
				data: {}
			});
		}
	}

	function getSubscriptionIntent(cta) {
		switch (cta) {
			case 'buy':
				return 'purchase';
			case 'trial':
			case 'purchase':
			case 'renew':
			case 'manage':
			case 'upgrade':
				return cta;
			default:
				return undefined;
		}
	}
	function isUsableBalance(result) {
		const {
			balance,
			lastFetchedAt
		} = result ?? {};
		return main_core.Type.isString(balance) && /^[+-]?(?:0|[1-9]\d*)(?:\.\d+)?$/.test(balance) && lastFetchedAt !== undefined && Number.isFinite(lastFetchedAt) && lastFetchedAt > 0;
	}
	function getBoxSubscriptionAction(subscription) {
		if (!subscription.button?.link) {
			return null;
		}
		return {
			kind: 'url',
			target: subscription.button.link,
			text: subscription.button.text
		};
	}
	const CompanyBilling = ui_vue3.defineComponent({
		name: 'VibecodeconnectorAiLimitsCompanyBilling',
		components: {
			UiButton: ui_vue3_components_button.Button,
			BIcon: ui_iconSet_api_vue.BIcon
		},
		props: {
			options: {
				type: Object,
				required: true
			}
		},
		emits: ['block-mounted', 'quota-action', 'quota-result'],
		setup() {
			return {
				AirButtonStyle: ui_vue3_components_button.AirButtonStyle,
				Outline: ui_iconSet_api_core.Outline,
				actions: new CompanyBillingActions(),
				store: useLimitsStore()
			};
		},
		data() {
			return {
				refreshing: false,
				waiting: false,
				subscriptionWaiting: false,
				requested: false
			};
		},
		watch: {
			options() {
				this.requested = false;
			}
		},
		computed: {
			subscription() {
				return this.options.vibePlus?.isAvailable ? this.options.vibePlus : this.options.market;
			},
			isVibePlus() {
				return this.options.vibePlus?.isAvailable === true;
			},
			title() {
				if (this.isVibePlus) {
					return this.message(this.subscription.isTrialActive ? 'VIBE_TRIAL' : 'VIBE_TITLE');
				}
				const isMarketRenamed = main_core.Extension.getSettings('vibecodeconnector.ai-limits').get('isMarketRenamed');
				if (this.options.delivery === 'box') {
					return this.subscription.title || this.message(isMarketRenamed ? 'MARKET' : 'MARKET_WEST');
				}
				return this.message(isMarketRenamed ? 'MARKET_TITLE' : 'MARKET_TITLE_WEST');
			},
			subscriptionWarning() {
				return this.subscription.isAlmostExpired === true && !this.subscription.isAutoPay;
			},
			subscriptionButtonStyle() {
				return !this.isVibePlus && (this.subscription.isPaid || this.subscription.isDemo) && !this.subscription.isExpired && !this.subscription.isAlmostExpired ? ui_vue3_components_button.AirButtonStyle.OUTLINE : ui_vue3_components_button.AirButtonStyle.FILLED;
			},
			description() {
				return this.options.delivery === 'box' ? this.subscription.messages?.remainder ?? '' : this.subscription.tillMessage || this.subscription.daysLeftMessage || '';
			},
			helpCode() {
				const market = this.subscription;
				if (market.description?.landingCode) {
					return market.description.landingCode;
				}
				if (market.region === 'ru' && market.isLicenseNeverPayed && !market.canBuy) {
					return 'limit_benefit_market';
				}
				if (market.isDemo) {
					return 'limit_benefit_market_trial_active';
				}
				return market.isSubscriptionBought ? 'limit_benefit_market_active' : 'limit_benefit_market';
			},
			subscriptionAction() {
				const subscription = this.subscription;
				if (this.isVibePlus) {
					return this.getVibePlusSubscriptionAction(subscription);
				}
				if (this.options.delivery === 'box') {
					return getBoxSubscriptionAction(subscription);
				}
				if (subscription.subscriptionAction?.type === 'url' && subscription.subscriptionAction.openMode === 'sideSlider') {
					return {
						kind: 'slider',
						target: subscription.subscriptionAction.url,
						params: subscription.subscriptionAction.params,
						text: this.message('PURCHASE'),
						intent: 'purchase'
					};
				}
				if (!subscription.isPaid && !subscription.isDemo && !subscription.isDemoUsed) {
					return {
						kind: subscription.landingBuyCode ? 'promoter' : 'demo',
						target: subscription.isLicenseNeverPayed && !subscription.canBuy ? 'limit_benefit_market' : subscription.landingBuyCode ?? '',
						text: this.message('TRY'),
						intent: 'trial'
					};
				}
				if (!subscription.isAdmin || subscription.isAutoPay) {
					return null;
				}
				return {
					kind: subscription.canBuy ? 'url' : 'promoter',
					target: subscription.canBuy ? subscription.buyPath ?? '' : 'limit_subscription_market_bundle',
					text: this.message(subscription.isPaid ? 'RENEW' : 'PURCHASE'),
					intent: subscription.isPaid ? 'renew' : 'purchase'
				};
			},
			isExternalBoxLink() {
				return this.options.delivery === 'box' && this.subscriptionAction?.kind === 'url' && new URL(this.subscriptionAction.target, window.location.href).origin !== window.location.origin;
			},
			balance() {
				return this.options.vibeBalance;
			},
			hasBalance() {
				return this.balance.balanceState === 'available' && this.balance.balance !== null && this.balance.balance !== undefined;
			},
			balanceValue() {
				return this.hasBalance ? intranet_vibeBalanceFormat.formatVibeBalance(this.balance.balance ?? '') : '';
			},
			balanceUpdated() {
				const timestamp = this.balance.lastFetchedAt ?? 0;
				return timestamp > 0 ? this.message('UPDATED', {
					'#DATE#': main_date.DateTimeFormat.format(main_date.DateTimeFormat.getFormat('FORMAT_DATETIME'), main_date.Timezone.UserTime.getDate(timestamp))
				}) : '';
			},
			balanceAction() {
				if (!this.hasBalance) {
					return vibecodeconnector_openPlatform.getPlatformUrl() ? 'go' : 'none';
				}
				return this.requested ? 'requested' : this.balance.action ?? 'none';
			},
			dashboardLink() {
				return {
					href: vibecodeconnector_openPlatform.getPlatformUrl() || undefined,
					target: '_blank',
					rel: 'noopener noreferrer',
					'data-slider-ignore-autobinding': true,
					'aria-disabled': !vibecodeconnector_openPlatform.getPlatformUrl(),
					onClick: this.handleDashboardClick
				};
			},
			balanceActionText() {
				return this.message({
					purchase: 'TOPUP',
					request: 'REQUEST',
					requested: 'REQUESTED',
					go: 'GO'
				}[this.balanceAction] ?? 'GO');
			}
		},
		methods: {
			getVibePlusSubscriptionAction(subscription) {
				if (subscription.cta === 'trial') {
					return {
						kind: 'vibeTrial',
						target: '',
						text: this.message('TRY'),
						intent: 'trial'
					};
				}
				if (!subscription.ctaTarget) {
					return null;
				}
				const purchase = subscription.cta === 'buy';
				return {
					kind: 'url',
					target: purchase ? new main_core.Uri(subscription.ctaTarget).setQueryParam('request_product', 'vibe').toString() : subscription.ctaTarget,
					text: this.message(purchase ? 'PURCHASE' : 'MANAGE'),
					intent: getSubscriptionIntent(subscription.cta) ?? 'manage'
				};
			},
			refreshLabel() {
				return main_core.Loc.getMessage('VIBECODECONNECTOR_AI_LIMITS_REFRESH_ARIA') ?? '';
			},
			message(code, replacements = {}) {
				return main_core.Loc.getMessage(`VIBECODECONNECTOR_AI_LIMITS_COMPANY_BILLING_${code}`, replacements) ?? '';
			},
			showHelp() {
				this.$emit('quota-action', 'subscription', 'help');
				if (this.isVibePlus) {
					ui_infoHelper.InfoHelper.show('redirect=detail&code=26027119', {});
				} else {
					this.actions.showHelp(this.helpCode);
				}
			},
			showBalanceHelp() {
				this.$emit('quota-action', 'balance', 'help');
				Reflect.get(main_core.Page.getRootWindow(), 'BX').Helper.show('redirect=detail&code=28506820');
			},
			handleDashboardClick(event) {
				if (vibecodeconnector_openPlatform.openPlatform(event)) {
					this.$emit('quota-action', 'balance', 'open_platform');
				}
			},
			trackSubscriptionLink() {
				if (this.subscriptionAction?.intent) {
					this.$emit('quota-action', 'subscription', this.subscriptionAction.intent);
				}
			},
			async runSubscription() {
				if (this.subscriptionWaiting || !this.subscriptionAction) {
					return;
				}
				this.subscriptionWaiting = true;
				this.trackSubscriptionLink();
				try {
					await this.actions.subscription(this.subscriptionAction);
				} catch {
					this.showError(this.message('ERROR'));
				} finally {
					this.subscriptionWaiting = false;
				}
			},
			async refreshBalance() {
				if (this.refreshing) {
					return;
				}
				this.refreshing = true;
				this.$emit('quota-action', 'balance', 'refresh');
				let status = 'error';
				try {
					const result = await this.actions.refreshBalance();
					this.store.updateCompanyBalance(result);
					status = isUsableBalance(result) ? 'success' : 'error';
				} catch {
					this.showError(main_core.Loc.getMessage('VIBECODECONNECTOR_AI_LIMITS_REFRESH_ERROR') ?? '');
				} finally {
					this.refreshing = false;
					this.$emit('quota-result', 'balance', 'refresh', status);
				}
			},
			async runBalance() {
				if (this.waiting || this.balanceAction !== 'request') {
					return;
				}
				this.waiting = true;
				this.$emit('quota-action', 'balance', 'request_top_up');
				let status = 'error';
				try {
					await this.actions.requestTopUp();
					status = 'success';
					this.requested = true;
					ui_a11y.LiveAnnouncer.announce(this.message('REQUESTED'), 'polite');
				} catch {
					this.showError(this.message('ERROR'));
				} finally {
					this.waiting = false;
					this.$emit('quota-result', 'balance', 'request_top_up', status);
				}
			},
			showError(message) {
				ui_notification.Center.notify({
					content: main_core.Text.encode(message),
					position: ui_notification.Position.TOP_RIGHT,
					useAirDesign: true,
					announcePoliteness: 'assertive'
				});
			}
		},
		template: `
		<section v-if="subscription.isAvailable || balance.isAvailable" class="vibecodeconnector-ai-limits-company__billing"
			data-testid="ai-limits-company-billing">
			<div v-if="subscription.isAvailable" class="vcc-company-billing__row" data-testid="company-subscription"
				:class="{ '--alert': subscription.isExpired, '--warning': subscriptionWarning }"
				@vue:mounted="$emit('block-mounted', 'subscription', $event.el)">
				<span class="vcc-company-billing__market-icon">
					<BIcon :name="Outline.MARKET" :size="26"/>
				</span>
				<div class="vcc-company-billing__content">
					<div class="vcc-company-billing__title">
						<h2>{{ title }}</h2>
						<button type="button" class="vcc-company-billing__help" :aria-label="message('HELP')" @click="showHelp">
							<BIcon :name="Outline.QUESTION" :size="20"/>
						</button>
					</div>
					<div v-if="description" class="vcc-company-billing__description">{{ description }}</div>
				</div>
				<a v-if="isExternalBoxLink" :href="subscriptionAction.target" target="_blank" rel="noopener noreferrer"
					class="ui-btn --air ui-btn-no-caps" :class="subscriptionButtonStyle">
					<span class="ui-btn-text"><span class="ui-btn-text-inner">{{ subscriptionAction.text }}</span></span>
				</a>
				<UiButton v-else-if="subscriptionAction?.kind === 'url'"
					:key="subscriptionAction.target" :text="subscriptionAction.text" :link="subscriptionAction.target"
					:style="subscriptionButtonStyle" @click="trackSubscriptionLink"/>
				<UiButton v-else-if="subscriptionAction" :text="subscriptionAction.text" :loading="subscriptionWaiting"
					:style="subscriptionButtonStyle" @click="runSubscription"/>
				<span v-else-if="subscription.isAutoPay">{{ subscription.autoPayTitle }}</span>
			</div>
			<div v-if="balance.isAvailable" class="vcc-company-billing__row" :data-balance-alert="balance.balanceAlert"
				@vue:mounted="$emit('block-mounted', 'balance', $event.el)">
				<a class="vcc-company-billing__dashboard" v-bind="dashboardLink" :aria-label="message('GO')">
					<BIcon :name="Outline.VIBECODE" :size="30" class="vcc-company-billing__icon"/>
				</a>
				<div class="vcc-company-billing__content">
					<div class="vcc-company-billing__title">
						<h2><a class="vcc-company-billing__dashboard" v-bind="dashboardLink">{{ message('BALANCE') }}</a></h2>
						<button type="button" class="vcc-company-billing__help" :aria-label="message('HELP')" @click="showBalanceHelp">
							<BIcon :name="Outline.QUESTION" :size="20"/>
						</button>
					</div>
					<div v-if="hasBalance" class="vcc-company-billing__balance">
						<a class="vcc-company-billing__dashboard vcc-company-billing__value"
							v-bind="dashboardLink"
							:data-ui-tooltip="balanceUpdated || null" data-ui-tooltip-position="bottom">
							<span data-testid="company-vibe-balance-value">{{ balanceValue }}</span>&nbsp;Ꝟ
						</a>
						<button type="button" class="vcc-company-billing__help vcc-company-billing__refresh"
							:disabled="refreshing" :aria-busy="refreshing"
							:aria-label="refreshLabel()" @click="refreshBalance"
							data-testid="company-vibe-balance-refresh">
							<BIcon :name="Outline.REFRESH" :size="12" :class="{ '--refreshing': refreshing }"/>
						</button>
					</div>
				</div>
				<span v-if="balanceAction === 'requested'" class="vcc-company-billing__requested" role="status" data-testid="company-vibe-balance-action">
					{{ balanceActionText }}
				</span>
				<a v-else-if="balanceAction === 'go'" v-bind="dashboardLink" data-testid="company-vibe-balance-action"
					class="ui-btn --air ui-btn-no-caps" :class="AirButtonStyle.OUTLINE">
					<span class="ui-btn-text"><span class="ui-btn-text-inner">{{ balanceActionText }}</span></span>
				</a>
				<UiButton v-else-if="balanceAction === 'purchase' && balance.purchaseUrl"
					:key="balance.purchaseUrl" :text="balanceActionText" :link="balance.purchaseUrl"
					:style="AirButtonStyle.OUTLINE" :dataset="{ testid: 'company-vibe-balance-action' }"
					@click="$emit('quota-action', 'balance', 'purchase')"/>
				<UiButton v-else-if="balanceAction === 'request'" :text="balanceActionText" :loading="waiting"
					:style="AirButtonStyle.OUTLINE" :dataset="{ testid: 'company-vibe-balance-action' }" @click="runBalance"/>
			</div>
		</section>
	`
	});

	const CompanyQuotaHeader = ui_vue3.defineComponent({
		name: 'VibecodeconnectorAiLimitsCompanyQuotaHeader',
		components: {
			HeadlineMd: ui_system_typography_vue.HeadlineMd,
			Text2Xs: ui_system_typography_vue.Text2Xs
		},
		props: {
			title: {
				type: String,
				required: true
			},
			subtitle: {
				type: String,
				default: null
			},
			headingTag: {
				type: String,
				default: 'h2'
			},
			headingId: {
				type: String,
				default: null
			}
		},
		setup() {
			return {
				grainId: `vibecodeconnector-company-grain-${main_core.Text.getRandom(8)}`
			};
		},
		template: `
		<header class="vibecodeconnector-ai-limits-company__sheet --ui-context-edge-dark">
			<svg class="vibecodeconnector-ai-limits-company__grain" aria-hidden="true" xmlns="http://www.w3.org/2000/svg">
				<filter :id="grainId">
					<feTurbulence type="fractalNoise" baseFrequency="0.8" numOctaves="3" stitchTiles="stitch"/>
				</filter>
				<rect width="100%" height="100%" :filter="'url(#' + grainId + ')'"/>
			</svg>
			<div class="vibecodeconnector-ai-limits-company__aurora" aria-hidden="true">
				<span class="--blob-1"/><span class="--blob-2"/><span class="--blob-3"/><span class="--blob-4"/>
			</div>
			<div class="vibecodeconnector-ai-limits-company__heading">
				<img src="/bitrix/js/vibecodeconnector/ai-limits/images/company-ai-star.png" alt="" aria-hidden="true"
					class="vibecodeconnector-ai-limits-company__plate" data-testid="company-usage-art"/>
				<div class="vibecodeconnector-ai-limits-company__heading-text">
					<HeadlineMd :id="headingId" :tag="headingTag" class="vibecodeconnector-ai-limits-company__title">
						{{ title }}
					</HeadlineMd>
					<Text2Xs v-if="subtitle" tag="p" class="vibecodeconnector-ai-limits-company__subtitle"
						data-testid="company-usage-subtitle">{{ subtitle }}</Text2Xs>
				</div>
				<slot/>
			</div>
		</header>
	`
	});

	const Company = ui_vue3.defineComponent({
		name: 'VibecodeconnectorAiLimitsCompany',
		components: {
			BIcon: ui_iconSet_api_vue.BIcon,
			LimitsLoader,
			HeadlineSm: ui_system_typography_vue.HeadlineSm,
			HeadlineXl: ui_system_typography_vue.HeadlineXl,
			TextLg: ui_system_typography_vue.TextLg,
			TextSm: ui_system_typography_vue.TextSm,
			TextXs: ui_system_typography_vue.TextXs,
			Window,
			UiButton: ui_vue3_components_button.Button,
			CompanyBilling,
			CompanyQuotaHeader
		},
		props: {
			refreshCompany: {
				type: Function,
				default: null
			},
			view: {
				type: Object,
				default: null
			},
			loading: {
				type: Boolean,
				default: false
			},
			resetPending: {
				type: Boolean,
				default: false
			},
			openUsage: {
				type: Function,
				default: null
			},
			notifyAdmin: {
				type: Function,
				default: null
			},
			confirmReset: {
				type: Function,
				default: null
			},
			openBilling: {
				type: Function,
				default: null
			}
		},
		emits: ['block-mounted', 'quota-action', 'quota-result'],
		data() {
			return {
				notificationWaiting: false,
				notificationSent: false
			};
		},
		watch: {
			view() {
				this.notificationSent = false;
			}
		},
		setup() {
			return {
				refreshIcon: ui_iconSet_api_core.Outline.REFRESH,
				AirButtonStyle: ui_vue3_components_button.AirButtonStyle,
				ButtonSize: ui_vue3_components_button.ButtonSize,
				Type: main_core.Type,
				formatVibeAmount,
				formatUsedPercentParts
			};
		},
		computed: {
			showNotification() {
				return this.view?.availability === 'fresh' && !this.view.ui.isAdmin && ['warning', 'exhausted'].includes(this.view.state) && Boolean(this.view.adminNotification);
			},
			hasNativeSubscription() {
				return this.view?.companyBilling?.market.isAvailable === true || this.view?.companyBilling?.vibePlus.isAvailable === true;
			},
			visible() {
				return this.view?.scope === 'company' && this.view.ui.eligible;
			},
			status() {
				if (this.view?.state === 'blocked') {
					return this.message('COMPANY_BLOCKED');
				}
				return this.message('UNAVAILABLE');
			},
			activeSubscription() {
				return this.view?.subscription?.active === true && resetTimestamp(this.view.subscription.checkedAt) !== null;
			},
			subscriptionEnd() {
				return this.activeSubscription ? this.date(this.view?.subscription?.endsAt) : null;
			},
			canReset() {
				return this.view?.availability === 'fresh' && this.view.ui.isAdmin && this.view.actions.reset && this.view.reset?.available === true && this.view.reset.offer !== null;
			},
			canViewBalance() {
				return this.view?.ui.isAdmin === true && this.view.ui.canViewBalance;
			},
			actions() {
				return this.view ? ['purchase', 'manage', 'settings', 'topup'].filter(link => billingLink(link, this.view) !== null) : [];
			}
		},
		methods: {
			windowName(window) {
				return this.message(`RESET_WINDOW_${window.id.toUpperCase()}`) || window.name || window.id;
			},
			usageUrl(windowId) {
				return ['day', 'week', 'month'].includes(windowId) ? `/ai-limits/company/usage/${windowId}/` : null;
			},
			handleUsageClick(event, windowId) {
				if (!this.usageUrl(windowId) || event.defaultPrevented || event.button !== 0) {
					return;
				}
				this.$emit('quota-action', 'quota', 'open_usage', windowId);
				if (!this.openUsage || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) {
					return;
				}
				if (this.openUsage(windowId, event.currentTarget) !== false) {
					event.preventDefault();
				}
			},
			async handleNotify() {
				if (!this.showNotification || !this.view?.actions.request || !this.notifyAdmin || this.notificationWaiting || this.notificationSent) {
					return;
				}
				this.$emit('quota-action', 'quota', 'notify_admin');
				this.notificationWaiting = true;
				try {
					await this.notifyAdmin(this.view.adminNotification?.requestId ?? null);
					this.notificationSent = true;
				} catch {
					ui_notification.Center.notify({
						content: main_core.Text.encode(this.message('NOTIFY_ERROR')),
						position: ui_notification.Position.TOP_RIGHT,
						useAirDesign: true,
						announcePoliteness: 'assertive'
					});
				} finally {
					this.notificationWaiting = false;
				}
			},
			message(key, replacements = {}) {
				return main_core.Loc.getMessage(`VIBECODECONNECTOR_AI_LIMITS_${key}`, replacements) ?? '';
			},
			date(value) {
				const timestamp = resetTimestamp(value);
				return timestamp === null ? null : formatResetDate(timestamp);
			},
			handleRefresh() {
				if (!this.loading && !this.resetPending && this.refreshCompany) {
					this.refreshCompany();
				}
			},
			handleReset() {
				const reset = this.view?.reset;
				if (!this.resetPending && !this.loading && this.canReset && this.confirmReset && reset?.offer) {
					void this.confirmReset({
						...reset.offer,
						validUntil: reset.validUntil
					});
				}
			},
			handleBilling(link) {
				if (this.openBilling && this.view) {
					if (link === 'settings') {
						this.$emit('quota-action', 'quota', link);
					} else if (link === 'topup') {
						this.$emit('quota-action', 'balance', 'top_up');
					} else {
						this.$emit('quota-action', 'subscription', link);
					}
					void this.openBilling(link, this.view);
				}
			}
		},
		template: `
		<main class="vibecodeconnector-ai-limits-company --ui-context-content-light" :aria-busy="loading">
			<LimitsLoader v-if="loading && !view" class="vibecodeconnector-ai-limits-company__loader"/>
			<TextSm v-else-if="!visible || view.state === 'blocked'"
				tag="p" role="status">{{ status }}</TextSm>
			<template v-if="visible">
				<section v-if="!hasNativeSubscription" class="vibecodeconnector-ai-limits-company__card"
					@vue:mounted="$emit('block-mounted', 'subscription', $event.el)">
					<HeadlineSm tag="h2">{{ message('COMPANY_SUBSCRIPTION') }}</HeadlineSm>
					<TextSm tag="p">
						{{ message(activeSubscription ? 'COMPANY_ACTIVE' : 'COMPANY_UNCONFIRMED') }}
					</TextSm>
					<TextSm v-if="subscriptionEnd" tag="p">
						{{ message('COMPANY_ENDS', { '#DATE#': subscriptionEnd }) }}
					</TextSm>
				</section>
				<CompanyBilling v-if="view.companyBilling" :options="view.companyBilling"
					@block-mounted="(block, element) => $emit('block-mounted', block, element)"
					@quota-action="(block, action) => $emit('quota-action', block, action)"
					@quota-result="(block, action, status) => $emit('quota-result', block, action, status)"/>
				<section v-if="!view.companyBilling && canViewBalance && (view.presentation.balance || view.presentation.seatsCost30Days)"
					class="vibecodeconnector-ai-limits-company__card"
					@vue:mounted="$emit('block-mounted', 'balance', $event.el)">
					<HeadlineSm tag="h2">{{ message('COMPANY_BALANCE_TITLE') }}</HeadlineSm>
					<TextSm v-if="view.presentation.balance" tag="p">
						{{ message('COMPANY_BALANCE', { '#AMOUNT#': formatVibeAmount(view.presentation.balance.amount) }) }}
					</TextSm>
					<TextSm v-if="view.presentation.seatsCost30Days" tag="p">
						{{ message('COMPANY_COST', { '#AMOUNT#': formatVibeAmount(view.presentation.seatsCost30Days.amount) }) }}
					</TextSm>
				</section>
				<div v-if="!view.companyBilling && openBilling" class="vibecodeconnector-ai-limits-company__actions">
					<UiButton v-for="link in actions" :key="link" :style="AirButtonStyle.OUTLINE"
						:text="message('BILLING_' + link.toUpperCase())" @click="handleBilling(link)"/>
				</div>
				<section v-if="view.windows.length || view.availability === 'unavailable' || refreshCompany"
					class="vibecodeconnector-ai-limits-company__quotas" data-testid="company-quotas"
					@vue:mounted="$emit('block-mounted', 'quota', $event.el)">
					<CompanyQuotaHeader :title="message('COMPANY_QUOTAS')" :subtitle="message('COMPANY_INDEPENDENT')">
						<div v-if="refreshCompany || (confirmReset && view.ui.isAdmin && (canReset || resetPending))"
							class="vibecodeconnector-ai-limits-company__reset">
							<button v-if="refreshCompany" type="button" class="vibecodeconnector-ai-limits-company__refresh"
								:aria-label="message('COMPANY_REFRESH_ARIA')" :title="message('COMPANY_REFRESH_ARIA')"
								:disabled="loading || resetPending" data-testid="company-refresh" @click="handleRefresh">
								<BIcon :name="refreshIcon" :size="20" aria-hidden="true"/>
							</button>
							<UiButton v-if="confirmReset && view.ui.isAdmin && (canReset || resetPending)"
								:text="message('RESET_CONFIRM')" :size="ButtonSize.SMALL"
								:style="AirButtonStyle.FILLED_WHITE" class="--ui-context-content-light"
								:dataset="{ testid: 'company-reset' }"
								:disabled="resetPending || loading" :loading="resetPending" @click="handleReset"/>
						</div>
					</CompanyQuotaHeader>
					<div class="vibecodeconnector-ai-limits-company__quota-body">
					<div v-if="showNotification" class="vibecodeconnector-ai-limits-company__notification">
						<TextSm tag="p">
							{{ message(view.state === 'exhausted' ? 'NOTIFY_QUOTA_EXHAUSTED' : 'NOTIFY_QUOTA_WARNING') }}
						</TextSm>
						<TextSm v-if="notificationSent || view.adminNotification.sent" tag="p" role="status"
							class="vibecodeconnector-ai-limits-company__actual" data-testid="ai-limits-notification-sent">
							{{ message('NOTIFY_SENT') }}
						</TextSm>
						<UiButton v-else-if="notifyAdmin && view.actions.request" :text="message('NOTIFY_ADMIN')"
							:loading="notificationWaiting" :style="AirButtonStyle.OUTLINE" @click="handleNotify"/>
					</div>
					<TextSm v-if="view.availability === 'unavailable'" tag="p" role="status">{{ status }}</TextSm>
					<div v-else class="vibecodeconnector-ai-limits-company__windows">
						<div v-for="window in view.windows" :key="window.id"
							class="vibecodeconnector-ai-limits-company__window"
							:data-window-state="window.usedPercent === null ? 'unavailable'
								: view.availability === 'stale' && window.status === 'unavailable' ? 'normal' : window.status"
							data-testid="company-limit-window">
							<div class="vibecodeconnector-ai-limits-company__window-top">
								<TextLg tag="h3" class="vibecodeconnector-ai-limits-company__window-title">{{ windowName(window) }}</TextLg>
								<TextSm v-if="usageUrl(window.id)" tag="a" :href="usageUrl(window.id)"
									class="vibecodeconnector-ai-limits-company__details" data-testid="company-usage-details"
									:aria-label="message('USAGE_DETAILS_' + window.id.toUpperCase() + '_ARIA')"
									@click="handleUsageClick($event, window.id)">{{ message('USAGE_DETAILS') }}</TextSm>
							</div>
							<div class="vibecodeconnector-ai-limits-company__progress">
								<Window scope="company" :window="window" :loading="loading" :historical="view.availability === 'stale'"/>
								<HeadlineXl v-if="Type.isNumber(window.usedPercent)" tag="div"
									class="vibecodeconnector-ai-limits-company__value" data-testid="company-limit-percent">
									<template v-for="(part, index) in formatUsedPercentParts(window.usedPercent)" :key="index">
										<TextXs v-if="part.type === 'percentSign' || part.type === 'literal'"
											class="vibecodeconnector-ai-limits-company__percent-sign">{{ part.value }}</TextXs>
										<template v-else>{{ part.value }}</template>
									</template>
								</HeadlineXl>
							</div>
						</div>
					</div>
					</div>
				</section>
			</template>
		</main>
	`
	});

	const COMPANY_USAGE_SOURCE_KEY = 'vibecodeconnector.ai-limits.usage-source';
	class OpenCompanyUsage {
		open(windowId, opener) {
			if (!['day', 'week', 'month'].includes(windowId)) {
				return false;
			}
			const manager = main_sidepanel.SidePanel.Instance;
			const parentWindow = opener.ownerDocument.defaultView ?? window;
			const parent = manager.getSliderByWindow(parentWindow);
			return manager.open(`/ai-limits/company/usage/${windowId}/`, {
				width: COMPANY_USAGE_SLIDER_WIDTH,
				cacheable: false,
				allowChangeHistory: false,
				autoFocus: true,
				data: {
					[COMPANY_USAGE_SOURCE_KEY]: 'company'
				},
				ariaLabel: main_core.Loc.getMessage(`VIBECODECONNECTOR_AI_LIMITS_USAGE_TITLE_${windowId.toUpperCase()}`) ?? '',
				focusTrap: {
					looped: true,
					restoreFocus: () => {
						return opener.isConnected && (!parent || parent.isOpen()) && manager.getTopSlider() === parent ? opener : null;
					}
				}
			});
		}
	}

	const App = ui_vue3.defineComponent({
		name: 'VibecodeconnectorAiLimitsApp',
		components: {
			Personal,
			Company
		},
		props: {
			scope: {
				type: String,
				default: 'personal'
			},
			openBilling: {
				type: Function,
				required: true
			},
			refreshCompany: {
				type: Function,
				default: null
			},
			refreshSubscription: {
				type: Function,
				default: null
			},
			openPersonalAccess: {
				type: Function,
				default: null
			},
			notifyAdmin: {
				type: Function,
				default: null
			},
			confirmReset: {
				type: Function,
				required: true
			},
			trackBlock: {
				type: Function,
				required: true
			},
			trackAction: {
				type: Function,
				required: true
			},
			trackResult: {
				type: Function,
				required: true
			},
			store: {
				type: Object,
				required: true
			}
		},
		setup() {
			const usage = new OpenCompanyUsage();
			return {
				openUsage: (windowId, opener) => usage.open(windowId, opener)
			};
		},
		template: `
		<Company v-if="scope === 'company'" :view="store.view" :loading="store.loading"
			:resetPending="store.resetPending" :refreshCompany="refreshCompany"
			:confirmReset="confirmReset" :openBilling="openBilling" :notifyAdmin="notifyAdmin" :openUsage="openUsage"
			@block-mounted="trackBlock" @quota-action="trackAction" @quota-result="trackResult"/>
		<Personal v-else :view="store.view" :loading="store.loading" :loadFailed="store.error"
			:resetPending="store.resetPending"
			:confirmReset="confirmReset" :openPersonalAccess="openPersonalAccess"
			:refreshSubscription="refreshSubscription" @block-mounted="trackBlock" @quota-action="trackAction"/>
	`
	});

	function createRequestId() {
		if (typeof crypto.randomUUID === 'function') {
			return crypto.randomUUID();
		}
		const bytes = crypto.getRandomValues(new Uint8Array(16));
		bytes[6] = bytes[6] & 0x0F | 0x40;
		bytes[8] = bytes[8] & 0x3F | 0x80;
		const hex = Array.from(bytes, byte => byte.toString(16).padStart(2, '0')).join('');
		return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
	}

	class ResetService {
		transport;
		constructor(transport) {
			this.transport = transport;
		}
		async reset(scope, body) {
			if (!validBody(body)) {
				throw new Error('Invalid AI reset command');
			}
			return this.result(await this.transport.reset(scope, structuredClone(body)), scope);
		}
		async operation(scope, selector) {
			const byOperation = uuid(selector.operationId) && selector.requestId === undefined && selector.requestPortalKey === undefined;
			const byRequest = uuid(selector.requestId) && selector.operationId === undefined && (selector.requestPortalKey === undefined || main_core.Type.isString(selector.requestPortalKey));
			if (!byOperation && !byRequest) {
				throw new Error('Invalid AI reset selector');
			}
			return this.result(await this.transport.operation(scope, selector), scope);
		}
		result(value, scope) {
			const data = value;
			if (!validResult(data, scope)) {
				throw new Error('Invalid AI reset result');
			}
			return data;
		}
	}
	function uuid(value) {
		return main_core.Type.isString(value) && /^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/.test(value);
	}
	function validBody(body) {
		const order = ['5h', 'day', 'week', 'month'];
		return body && uuid(body.requestId) && Array.isArray(body.expectedWindows) && body.expectedWindows.length > 0 && body.expectedWindows.every((item, index, all) => {
			return order.includes(item) && (index === 0 || order.indexOf(all[index - 1]) < order.indexOf(item));
		}) && main_core.Type.isString(body.expectedRevision) && body.expectedRevision.trim().length > 0 && body.expectedRevision.length <= 512 && (body.requestPortalKey === undefined || main_core.Type.isString(body.requestPortalKey) && body.requestPortalKey.trim().length > 0);
	}
	function validResult(data, scope) {
		const op = data?.operation;
		const reset = data?.reset;
		if (!op || !uuid(op.operationId) || op.requestId !== null && !uuid(op.requestId) || op.kind !== (scope === 'personal' ? 'PERSONAL' : 'COMPANY') || !validWindows(op.expectedWindows) || !nullableUuid(op.activeOperationId) || !['NOT_REQUIRED', 'QUEUED', 'PUBLISHED', 'UNKNOWN'].includes(op.delivery?.state) || !reset || !main_core.Type.isBoolean(reset.available) || !main_core.Type.isBoolean(reset.unlimited) || !(reset.unlimited ? reset.left === null : reset.left !== null && Number.isInteger(reset.left) && reset.left >= 0) || !nullableUuid(reset.activeOperationId) || !nullableDate(reset.validUntil)) {
			return false;
		}
		const validState = op.state === 'PROCESSING' && op.acceptedAt === null && op.completedAt === null && op.decisionReason === null && op.pollAfterMs !== null && Number.isInteger(op.pollAfterMs) && op.pollAfterMs >= 0 || op.state === 'APPLIED' && date(op.acceptedAt) && date(op.completedAt) && op.decisionReason === null && op.pollAfterMs === null || op.state === 'REJECTED' && op.acceptedAt === null && date(op.completedAt) && reason(op.decisionReason) && op.pollAfterMs === null;
		const offer = reset.offer;
		return validState && (reset.available ? reset.reason === null && offer !== null && validWindows(offer.resetWindows) && offer.resetWindows.length > 0 && main_core.Type.isString(offer.revision) && offer.revision.trim().length > 0 && nullableDate(offer.expiresAt) : reason(reset.reason) && offer === null);
	}
	function matchesCommand(result, body, operationId) {
		const op = result.operation;
		return op.requestId === body.requestId && (operationId === null || op.operationId === operationId) && op.expectedWindows.length === body.expectedWindows.length && body.expectedWindows.every(window => op.expectedWindows.includes(window));
	}
	function validWindows(value) {
		return Array.isArray(value) && new Set(value).size === value.length && value.every(window => ['5h', 'day', 'week', 'month'].includes(window));
	}
	function nullableUuid(value) {
		return value === null || uuid(value);
	}
	function date(value) {
		return main_core.Type.isString(value) && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?Z$/.test(value) && Number.isFinite(Date.parse(value));
	}
	function nullableDate(value) {
		return value === null || date(value);
	}
	function reason(value) {
		return ['NO_RIGHT', 'NO_RESETS_LEFT', 'THRESHOLD_NOT_REACHED', 'LIMIT_NOT_EXHAUSTED', 'NOTHING_TO_RESET', 'LEVEL_MISMATCH', 'DEMO_ACTIVE', 'NO_SUBSCRIPTION', 'SUBSCRIPTION_UNCONFIRMED', 'BLOCKING_WINDOW_EXHAUSTED', 'MANUAL_BLOCK', 'OFFER_CHANGED', 'NOT_LINKED', 'NO_SEAT'].includes(value);
	}

	class Reset {
		options;
		#disposed = false;
		#active = new Map();
		#pending = new Map();
		#rejectedRevision = new Map();
		#now;
		constructor(options) {
			this.options = options;
			this.#now = options.now ?? Date.now;
		}
		hasPending(scope) {
			return this.#active.has(scope);
		}
		confirm(scope, offer) {
			return this.run(scope, async () => {
				const current = this.#active.get(scope);
				if (current) {
					return this.read(scope, current);
				}
				if (!validOffer(offer, this.#now()) || this.#rejectedRevision.get(scope) === offer.revision) {
					return {
						kind: 'unavailable'
					};
				}
				const body = {
					requestId: this.options.uuid().toLowerCase(),
					expectedWindows: ['5h', 'day', 'week', 'month'].filter(window => offer.resetWindows.includes(window)),
					expectedRevision: offer.revision
				};
				if (!validBody(body)) {
					return {
						kind: 'unavailable'
					};
				}
				const active = {
					body,
					operationId: null,
					retryAt: 0
				};
				this.#active.set(scope, active);
				return this.request(scope, active, this.options.service.reset(scope, body));
			});
		}
		recover(scope) {
			return this.run(scope, async () => {
				const active = this.#active.get(scope);
				return active ? this.read(scope, active) : {
					kind: 'unavailable'
				};
			});
		}
		retryDelay(scope) {
			const active = this.#active.get(scope);
			return active ? Math.max(0, active.retryAt - this.#now()) : null;
		}
		dispose() {
			this.#disposed = true;
			this.#active.clear();
			this.#pending.clear();
			this.#rejectedRevision.clear();
		}
		run(scope, action) {
			if (this.#disposed || !['personal', 'company'].includes(scope)) {
				return Promise.resolve({
					kind: 'unavailable'
				});
			}
			const pending = this.#pending.get(scope);
			if (pending) {
				return pending;
			}
			const task = action().catch(() => ({
				kind: 'unavailable'
			})).finally(() => {
				this.#pending.delete(scope);
			});
			this.#pending.set(scope, task);
			return task;
		}
		async read(scope, active) {
			if (active.retryAt > this.#now()) {
				return {
					kind: 'unresolved'
				};
			}
			const selector = active.operationId ? {
				operationId: active.operationId
			} : {
				requestId: active.body.requestId
			};
			return this.request(scope, active, this.options.service.operation(scope, selector));
		}
		async request(scope, active, response) {
			try {
				const result = await response;
				if (this.#disposed) {
					return {
						kind: 'unavailable'
					};
				}
				if (!matchesCommand(result, active.body, active.operationId)) {
					return {
						kind: 'unresolved'
					};
				}
				active.operationId = result.operation.operationId;
				active.retryAt = 0;
				if (result.operation.state !== 'PROCESSING') {
					this.#active.delete(scope);
					if (result.operation.decisionReason === 'OFFER_CHANGED') {
						this.#rejectedRevision.set(scope, active.body.expectedRevision);
					}
				}
				return {
					kind: 'operation',
					...result
				};
			} catch (error) {
				if (this.#disposed) {
					return {
						kind: 'unavailable'
					};
				}
				const codes = errorCodes(error);
				if (codes.includes('AI_LIMITS_RESULT_UNAVAILABLE')) {
					this.#active.delete(scope);
					return {
						kind: 'unavailable',
						reason: 'result-unavailable'
					};
				}
				if (codes.some(code => ['ACCESS_DENIED', 'NOT_ADMIN', 'AUTHENTICATION_REQUIRED', 'AI_LIMITS_UNAVAILABLE', 'OPERATION_NOT_FOUND'].includes(code))) {
					this.#active.delete(scope);
					return {
						kind: 'unavailable'
					};
				}
				const details = error;
				const delay = Math.max(0, details?.retryAfterMs ?? 0, 1000 * (details?.retryAfterSeconds ?? 0), ...(details?.errors ?? []).map(item => 1000 * (item.customData?.retryAfterSeconds ?? 0)));
				if (Number.isFinite(delay) && delay > 0) {
					active.retryAt = this.#now() + delay;
				}
				return {
					kind: 'unresolved'
				};
			}
		}
	}
	function validOffer(offer, now) {
		return offer && Array.isArray(offer.resetWindows) && offer.resetWindows.length > 0 && offer.resetWindows.every(window => ['5h', 'day', 'week', 'month'].includes(window)) && new Set(offer.resetWindows).size === offer.resetWindows.length && main_core.Type.isString(offer.revision) && offer.revision.trim().length > 0 && offer.revision.length <= 512 && [offer.expiresAt, offer.validUntil].every(value => value === null || main_core.Type.isString(value) && /^\d{4}-\d{2}-\d{2}T.*Z$/.test(value) && Date.parse(value) > now);
	}
	function errorCodes(error) {
		const source = error;
		return [source?.code, ...(source?.errors?.map(item => item.code) ?? [])].filter(Boolean);
	}

	class ResetDialog {
		#dialog = null;
		#pending = null;
		#resolve = null;
		#onChoice;
		#trigger = null;
		#disposed = false;
		open(scope, detachedOffer, onChoice) {
			if (this.#disposed) {
				return Promise.resolve(false);
			}
			if (this.#pending) {
				return this.#pending;
			}
			const offer = structuredClone(detachedOffer);
			this.#onChoice = onChoice;
			this.#trigger = document.activeElement instanceof HTMLElement ? document.activeElement : null;
			this.#pending = new Promise(resolve => {
				this.#resolve = resolve;
			});
			const content = main_core.Dom.create('div', {
				attrs: {
					class: 'vibecodeconnector-ai-limits-reset-dialog',
					role: 'group',
					'aria-label': resetMessage('RESET_DIALOG_ARIA')
				}
			});
			main_core.Dom.append(ui_system_typography.Text.render(resetMessage(scope === 'personal' ? 'RESET_PERSONAL_TEXT' : 'RESET_COMPANY_TEXT'), {
				tag: 'p',
				size: 'sm'
			}), content);
			if (offer.expiresAt !== null) {
				main_core.Dom.append(ui_system_typography.Text.render(resetMessage('RESET_EXPIRES', {
					'#DATE#': formatResetDate(Date.parse(offer.expiresAt))
				}), {
					tag: 'p',
					size: 'xs',
					className: 'vibecodeconnector-ai-limits-reset-dialog__expires'
				}), content);
			}
			const confirm = new ui_buttons.Button({
				text: resetMessage('RESET_CONFIRM'),
				useAirDesign: true,
				noCaps: true,
				style: ui_buttons.AirButtonStyle.FILLED,
				size: ui_buttons.ButtonSize.LARGE,
				onclick: () => this.finish(true)
			});
			const cancel = new ui_buttons.Button({
				text: resetMessage('RESET_CANCEL'),
				useAirDesign: true,
				noCaps: true,
				style: ui_buttons.AirButtonStyle.PLAIN,
				size: ui_buttons.ButtonSize.LARGE,
				onclick: () => this.finish(false)
			});
			const dialogOptions = {
				width: Math.min(460, document.documentElement.clientWidth - 32),
				title: resetMessage(scope === 'personal' ? 'RESET_PERSONAL_TITLE' : 'RESET_COMPANY_TITLE'),
				content,
				leftButtons: [confirm, cancel],
				hasOverlay: true,
				closeByClickOutside: false
			};
			this.#dialog = new ui_system_dialog.Dialog(dialogOptions);
			this.#dialog.subscribe('onHide', () => this.finish(false));
			main_core.Event.bind(document, 'keydown', this.onKeydown);
			this.#dialog.show();
			confirm.getContainer().focus();
			return this.#pending;
		}
		dispose() {
			this.#disposed = true;
			this.finish(false, 'dispose');
		}
		onKeydown = event => {
			if (event.key === 'Escape') {
				this.finish(false);
			}
		};
		finish(value, reason = 'choice') {
			if (!this.#resolve) {
				return;
			}
			const resolve = this.#resolve;
			const onChoice = this.#onChoice;
			this.#resolve = null;
			this.#onChoice = undefined;
			main_core.Event.unbind(document, 'keydown', this.onKeydown);
			this.#dialog?.hide();
			this.#dialog = null;
			this.#pending = null;
			if (this.#trigger?.isConnected) {
				this.#trigger.focus();
			}
			this.#trigger = null;
			resolve(value);
			if (reason === 'choice') {
				onChoice?.(value);
			}
		}
	}
	function resetMessage(key, replacements = {}) {
		return main_core.Loc.getMessage(`VIBECODECONNECTOR_AI_LIMITS_${key}`, replacements) ?? '';
	}

	class ResetStatus {
		#disposed = false;
		#notificationId = `ai-limits-reset-status-${main_core.Text.getRandom()}`;
		#notificationCenter = ui_notification.Center;
		#notificationGeneration = 0;
		#lastStatus = new Map();
		show(scope, status, onManualRead) {
			if (this.#disposed) {
				return;
			}
			const result = status.outcome;
			let key = 'RESET_UNRESOLVED';
			if (result.kind === 'unavailable') {
				key = result.reason === 'result-unavailable' ? 'RESET_RESULT_UNAVAILABLE' : 'RESET_UNAVAILABLE';
			} else if (result.kind === 'operation') {
				key = `RESET_${result.operation.state}`;
				if (result.operation.state === 'REJECTED' && result.operation.decisionReason === 'OFFER_CHANGED') {
					key = 'RESET_OFFER_CHANGED';
				}
			}
			const operationId = result.kind === 'operation' ? result.operation.operationId : '';
			const signature = `${operationId}:${key}:${status.paused}`;
			const polling = result.kind === 'unresolved' || result.kind === 'operation' && result.operation.state === 'PROCESSING';
			if (polling && signature === this.#lastStatus.get(scope)) {
				return;
			}
			if (polling) {
				this.#lastStatus.set(scope, signature);
			} else {
				this.#lastStatus.delete(scope);
			}
			const canRead = status.paused && polling;
			const message = canRead ? [resetMessage(key), resetMessage('RESET_PAUSED')].join(' ') : resetMessage(key);
			const error = result.kind === 'unavailable' || result.kind === 'operation' && result.operation.state === 'REJECTED';
			void this.notifyResult(++this.#notificationGeneration, message, `ai-limits-${key.toLowerCase().replaceAll('_', '-')}`, canRead, error, onManualRead);
		}
		dispose() {
			this.#disposed = true;
			this.#notificationGeneration++;
			this.#notificationCenter.getBalloonById(this.#notificationId)?.close();
		}
		async notifyResult(generation, message, testId, canRead, error, onManualRead) {
			let center = ui_notification.Center;
			const rootWindow = main_core.Page.getRootWindow();
			if (rootWindow !== window) {
				try {
					const notification = await Reflect.get(rootWindow, 'BX').Runtime.loadExtension('ui.notification');
					center = notification.Center;
				} catch {
				}
			}
			if (this.#disposed || generation !== this.#notificationGeneration) {
				return;
			}
			this.#notificationCenter = center;
			center.notify({
				id: this.#notificationId,
				content: main_core.Text.encode(message),
				announce: message,
				announcePoliteness: error ? 'assertive' : 'polite',
				position: ui_notification.Position.TOP_RIGHT,
				useAirDesign: true,
				autofocus: false,
				blinkOnUpdate: false,
				autoHide: !canRead,
				actions: canRead ? [{
					id: 'check-reset-status',
					title: resetMessage('RESET_CHECK'),
					events: {
						click: () => {
							if (!this.#disposed && generation === this.#notificationGeneration) {
								onManualRead();
							}
						}
					}
				}] : [],
				testId
			});
		}
	}

	const BACKOFF = [2000, 4000, 8000, 15000];
	const DURATION = 300_000;
	class PollOperation {
		options;
		#sessions = new Map();
		#reportedOperations = new Set();
		#disposed = false;
		#now;
		#schedule;
		#cancel;
		constructor(options) {
			this.options = options;
			this.#now = options.now ?? Date.now;
			this.#schedule = options.schedule ?? ((callback, delay) => window.setTimeout(callback, delay));
			this.#cancel = options.cancel ?? (id => window.clearTimeout(id));
		}
		watch(scope, outcome) {
			if (this.#disposed) {
				return;
			}
			let session = this.#sessions.get(scope);
			if (!session || terminal(session.outcome) && !sameOperation(session.outcome, outcome)) {
				this.stop(session);
				session = {
					started: this.#now(),
					step: 0,
					timer: null,
					outcome,
					paused: false,
					refreshed: false
				};
				this.#sessions.set(scope, session);
			}
			this.stop(session);
			session = {
				...session,
				timer: null,
				pending: undefined,
				outcome: structuredClone(outcome)
			};
			this.#sessions.set(scope, session);
			void this.accept(scope, session);
		}
		recover(scope, onRead) {
			return this.read(scope, onRead);
		}
		dispose() {
			this.#disposed = true;
			this.#sessions.forEach(session => this.stop(session));
			this.#sessions.clear();
			this.#reportedOperations.clear();
		}
		current(scope, session) {
			return !this.#disposed && this.#sessions.get(scope) === session;
		}
		stop(input) {
			const session = input;
			if (session?.timer !== null && session?.timer !== undefined) {
				this.#cancel(session.timer);
				session.timer = null;
			}
		}
		emit(scope, session) {
			if (this.current(scope, session)) {
				this.options.onChange(scope, structuredClone({
					outcome: session.outcome,
					paused: session.paused
				}));
			}
		}
		emitTerminal(scope, outcome) {
			if (!this.options.onTerminal || outcome.kind !== 'operation') {
				return;
			}
			const {
				operationId,
				state
			} = outcome.operation;
			const key = `${scope}:${operationId}`;
			if ((state === 'APPLIED' || state === 'REJECTED') && !this.#reportedOperations.has(key)) {
				this.#reportedOperations.add(key);
				this.options.onTerminal(scope, state === 'APPLIED' ? 'success' : 'error');
			}
		}
		async accept(scope, input) {
			const session = input;
			if (!this.current(scope, session)) {
				return;
			}
			if (terminal(session.outcome) || session.outcome.kind === 'unavailable') {
				this.stop(session);
				this.emitTerminal(scope, session.outcome);
				this.emit(scope, session);
				if (session.outcome.kind === 'operation' && session.outcome.operation.state === 'APPLIED' && !session.refreshed && this.current(scope, session)) {
					session.refreshed = true;
					try {
						await this.options.refresh(scope);
					} catch {
					}
				}
				return;
			}
			session.paused ||= this.#now() - session.started >= DURATION;
			this.emit(scope, session);
			if (session.paused || !this.current(scope, session)) {
				return;
			}
			const hint = this.options.port.retryDelay(scope);
			if (hint === null || !Number.isFinite(hint) || hint < 0) {
				session.outcome = {
					kind: 'unavailable'
				};
				this.emit(scope, session);
				return;
			}
			const server = session.outcome.kind === 'operation' ? session.outcome.operation.pollAfterMs ?? 0 : 0;
			const delay = Math.max(BACKOFF[Math.min(session.step, BACKOFF.length - 1)], server, hint);
			this.stop(session);
			session.timer = this.#schedule(() => {
				session.timer = null;
				if (!this.current(scope, session)) {
					return;
				}
				if (this.#now() - session.started >= DURATION) {
					session.paused = true;
					this.emit(scope, session);
					return;
				}
				session.step++;
				void this.read(scope);
			}, Math.min(delay, Math.max(0, DURATION - (this.#now() - session.started))));
		}
		read(scope, onRead) {
			if (this.#disposed) {
				return Promise.resolve({
					kind: 'unavailable'
				});
			}
			let session = this.#sessions.get(scope);
			if (!session) {
				session = {
					started: this.#now(),
					step: 0,
					timer: null,
					outcome: {
						kind: 'unresolved'
					},
					paused: false,
					refreshed: false
				};
				this.#sessions.set(scope, session);
			}
			if (!this.current(scope, session)) {
				return Promise.resolve({
					kind: 'unavailable'
				});
			}
			if (session.pending) {
				return session.pending;
			}
			this.stop(session);
			onRead?.();
			const target = session;
			const task = (async () => {
				let result = {
					kind: 'unresolved'
				};
				try {
					result = await this.options.port.recover(scope);
				} catch {
					result = {
						kind: 'unresolved'
					};
				}
				if (!this.current(scope, target)) {
					return {
						kind: 'unavailable'
					};
				}
				target.outcome = structuredClone(result);
				await this.accept(scope, target);
				return structuredClone(result);
			})();
			target.pending = task;
			void task.finally(() => {
				if (target.pending === task) {
					target.pending = undefined;
				}
			});
			return task;
		}
	}
	function terminal(outcome) {
		return outcome.kind === 'operation' && outcome.operation.state !== 'PROCESSING';
	}
	function sameOperation(first, second) {
		return first.kind === 'operation' && second.kind === 'operation' && first.operation.operationId === second.operation.operationId;
	}

	class PersonalPopup {
		disposeContent;
		#popup;
		#observer;
		#disposed = false;
		#showTracked = false;
		#escapeStarted = false;
		#parentSlider = main_sidepanel.SidePanel.Instance.getTopSlider();
		constructor(mount, disposeContent, source, bindElement, navigation, onShown) {
			this.disposeContent = disposeContent;
			main_popup.PopupManager.getPopupById('vibecodeconnector-ai-limits-personal-popup')?.destroy();
			const anchor = bindElement?.isConnected ? bindElement : null;
			const opener = anchor ?? document.activeElement;
			const content = main_core.Dom.create('div', {
				props: {
					className: 'vibecodeconnector-ai-limits-personal-popup__content'
				}
			});
			this.#popup = new main_popup.Popup({
				id: 'vibecodeconnector-ai-limits-personal-popup',
				className: 'vibecodeconnector-ai-limits-personal-popup --ui-context-content-light' + (navigation ? ' --widget-subsection' : ''),
				content,
				bindElement: navigation?.position ?? anchor,
				bindOptions: {
					forceBindPosition: true
				},
				bindOnResize: true,
				fixed: true,
				width: 420,
				padding: 0,
				contentPadding: 0,
				borderRadius: 'var(--ui-border-radius-2xl)',
				offsetTop: navigation ? 0 : anchor ? 8 : 0,
				overlay: !navigation && !anchor,
				closeIcon: !navigation,
				closeByEsc: false,
				autoHide: true,
				autoHideHandler: ({
					target
				}) => !this.#popup.getPopupContainer().contains(target) && this.isTopmost(),
				cacheable: false,
				ariaLabel: getAgentName(),
				focusTrap: {
					initialFocus: 'container',
					restoreFocus: () => opener instanceof HTMLElement && opener.isConnected ? opener : null
				},
				events: {
					onAfterShow: () => {
						if (!this.#disposed && !this.#showTracked) {
							this.#showTracked = true;
							vibecodeconnector_aiQuotaAnalytics.sendAiQuotaEvent({
								event: 'show',
								c_section: 'personal_popup',
								c_sub_section: 'screen',
								source
							});
							onShown?.();
						}
					},
					onClose: () => this.dispose(),
					onDestroy: () => this.dispose()
				}
			});
			this.#observer = new ResizeObserver(() => {
				if (!this.#disposed) {
					this.#popup.adjustPosition();
				}
			});
			mount(content);
			let backButton = null;
			if (navigation) {
				backButton = new ui_buttons.Button({
					icon: 'chevron-left-l',
					size: ui_buttons.Button.Size.EXTRA_EXTRA_SMALL,
					style: ui_buttons.AirButtonStyle.OUTLINE,
					useAirDesign: true,
					onclick: () => {
						if (!this.#disposed) {
							vibecodeconnector_aiQuotaAnalytics.sendAiQuotaEvent({
								event: 'click',
								c_section: 'personal_popup',
								c_sub_section: 'screen',
								c_element: 'back',
								source
							});
							this.destroy();
							navigation.onBack();
						}
					}
				});
				backButton.setCollapsed(true);
				const button = backButton.render();
				button.classList.add('vibecodeconnector-ai-limits-personal-popup__back');
				button.setAttribute('aria-label', main_core.Loc.getMessage('VIBECODECONNECTOR_AI_LIMITS_PERSONAL_BACK') ?? '');
				button.setAttribute('data-testid', 'ai-limits-personal-back');
				main_core.Dom.append(button, content);
			}
			this.#observer.observe(content);
			main_core.Event.bind(document, 'keydown', this.onKeydown, true);
			main_core.Event.bind(document, 'keyup', this.onKeyup, true);
			main_core.Event.bind(window, 'pagehide', this.destroy);
			this.#popup.show();
			backButton?.render().focus();
		}
		destroy = () => {
			this.#popup.destroy();
		};
		isTopmost() {
			return main_sidepanel.SidePanel.Instance.getTopSlider() === this.#parentSlider && !main_popup.PopupManager.getPopups().some(popup => popup !== this.#popup && popup.isShown() && popup.getZindex() > this.#popup.getZindex());
		}
		onKeydown = event => {
			if (event.key === 'Escape' && !event.repeat) {
				this.#escapeStarted = this.isTopmost();
			}
		};
		onKeyup = event => {
			if (event.key === 'Escape') {
				if (this.#escapeStarted && this.isTopmost()) {
					this.#popup.close();
				}
				this.#escapeStarted = false;
			}
		};
		dispose() {
			if (this.#disposed) {
				return;
			}
			this.#disposed = true;
			this.#observer.disconnect();
			main_core.Event.unbind(document, 'keydown', this.onKeydown, true);
			main_core.Event.unbind(document, 'keyup', this.onKeyup, true);
			main_core.Event.unbind(window, 'pagehide', this.destroy);
			this.disposeContent();
		}
	}

	const COMPANY_ANALYTICS_SOURCE_KEY = 'vibecodeconnector.ai-limits.analytics-source';
	class AiLimits {
		#options;
		#app = null;
		#loader = null;
		#store = null;
		#view = null;
		#mountedScope = null;
		#api = new ApiClient();
		#reset = new Reset({
			service: new ResetService(this.#api),
			uuid: createRequestId
		});
		#notificationRequestId = null;
		#confirmation = null;
		#dialog = new ResetDialog();
		#status = new ResetStatus();
		#poll;
		#disposed = false;
		#billing = null;
		#personalPopup = null;
		#personalAccessPending = false;
		#onPersonalAccessOpened = null;
		#analyticsActive = false;
		#shownAnalyticsBlocks = {};
		#pendingAnalyticsBlocks = new Map();
		constructor(options) {
			if (!main_core.Type.isString(options.personalUrl) || options.personalUrl !== '' && options.personalUrl !== '/?AI_LIMITS_POPUP=Y' && !/^\/(?!\/)[^\s#?\\]+\/$/.test(options.personalUrl)) {
				throw new Error('Invalid AI personal limits URL');
			}
			if (options.companyUrl !== undefined && (!main_core.Type.isString(options.companyUrl) || !/^\/(?!\/)[^\s#?\\]+\/$/.test(options.companyUrl))) {
				throw new Error('Invalid AI company limits URL');
			}
			this.#options = {
				...options,
				source: options.source ?? 'unknown'
			};
			this.#poll = new PollOperation({
				port: this.#reset,
				onTerminal: (scope, status) => this.trackResult(scope, 'quota', 'reset', status),
				refresh: async scope => {
					try {
						await this.refreshScope(scope);
					} finally {
						this.setResetPending(scope, false);
					}
				},
				onChange: (scope, status) => {
					const result = status.outcome;
					if (result.kind !== 'operation' || result.operation.state !== 'APPLIED') {
						this.setResetPending(scope, result.kind === 'unresolved' || result.kind === 'operation' && result.operation.state === 'PROCESSING');
					}
					this.#status.show(scope, status, () => {
						void this.#poll.recover(scope, () => {
							if (this.#reset.hasPending(scope)) {
								this.trackAction(scope, 'quota', 'check_reset_status');
							}
						});
					});
				}
			});
		}
		openPersonal(onClose) {
			return this.openPersonalPopup(undefined, undefined, undefined, onClose);
		}
		openPersonalPopup(bindElement, view, navigation, onClose) {
			if (this.#disposed || !this.#options.personalUrl) {
				return false;
			}
			this.#personalPopup?.destroy();
			const content = new AiLimits(this.#options);
			if (view) {
				content.renderPersonal(view);
			}
			const popup = new PersonalPopup(container => content.mount('personal', container), () => {
				content.destroy();
				if (this.#personalPopup === popup) {
					this.#personalPopup = null;
				}
				onClose?.();
			}, content.#options.source, bindElement, navigation, () => content.activateAnalytics());
			this.#personalPopup = popup;
			content.#onPersonalAccessOpened = () => popup.destroy();
			return true;
		}
		openCompany() {
			if (!this.#options.companyUrl) {
				throw new Error('Missing AI company limits URL');
			}
			this.open(this.#options.companyUrl);
		}
		open(url) {
			const opener = document.activeElement;
			main_sidepanel.SidePanel.Instance.open(url, {
				width: COMPANY_SLIDER_WIDTH,
				cacheable: false,
				allowChangeHistory: false,
				autoFocus: true,
				data: {
					[COMPANY_ANALYTICS_SOURCE_KEY]: this.#options.source
				},
				focusTrap: {
					restoreFocus: () => {
						return !main_sidepanel.SidePanel.Instance.getTopSlider() && opener instanceof HTMLElement && opener.isConnected ? opener : null;
					}
				},
				ariaLabel: main_core.Loc.getMessage('VIBECODECONNECTOR_AI_LIMITS_COMPANY_TITLE_ARIA') ?? ''
			});
		}
		mount(scope, container) {
			if (!['personal', 'company'].includes(scope) || !main_core.Type.isDomNode(container)) {
				throw new Error('Invalid AI limits mount');
			}
			if (scope === 'personal' && !this.#options.personalUrl) {
				return;
			}
			const initialView = this.#view?.scope === scope ? this.#view : null;
			this.unmount();
			this.#mountedScope = scope;
			const pinia = ui_vue3_pinia.createPinia();
			const store = useLimitsStore(pinia);
			this.#store = store;
			store.resetPending = this.#reset.hasPending(scope);
			this.#loader = new LoadLimits(store, undefined, {
				silentRefresh: scope === 'personal',
				autoRefresh: scope !== 'company',
				onLoaded: this.#options.onViewLoaded
			});
			this.#billing = new OpenBilling(billingScope => this.refreshScope(billingScope));
			this.#app = ui_vue3.BitrixVue.createApp(App, {
				scope,
				store,
				trackBlock: (block, element) => this.trackBlock(block, element),
				trackAction: (block, action, windowId) => {
					this.trackAction(scope, block, action, windowId);
				},
				trackResult: (block, action, status) => {
					this.trackResult(scope, block, action, status);
				},
				notifyAdmin: async requestId => {
					this.#notificationRequestId ??= requestId ?? createRequestId();
					await this.#api.notifyAdmin(this.#notificationRequestId);
				},
				confirmReset: offer => {
					if (this.#confirmation) {
						return this.#confirmation;
					}
					if (scope === 'personal' && store.view && !mapDtoToModel(store.view).actions.reset) {
						return this.unavailable(scope);
					}
					this.trackAction(scope, 'quota', 'reset');
					return this.confirm(scope, offer);
				},
				refreshCompany: () => this.refreshManual('company', 'refresh'),
				refreshSubscription: action => this.refreshManual('personal', action),
				openPersonalAccess: () => this.openPersonalAccess(),
				openBilling: (link, view) => this.openBilling(link, view)
			});
			this.#app.use(pinia);
			this.#app.mount(container);
			if (initialView) {
				this.#loader.hydrate(initialView);
			} else {
				void this.#loader.load(scope);
			}
		}
		activateAnalytics(shownBlocks = this.#shownAnalyticsBlocks) {
			this.#shownAnalyticsBlocks = shownBlocks;
			this.#analyticsActive = true;
			for (const [block, element] of this.#pendingAnalyticsBlocks) {
				this.trackBlock(block, element);
			}
			this.#pendingAnalyticsBlocks.clear();
		}
		trackBlock(block, element) {
			if (!this.#analyticsActive) {
				this.#pendingAnalyticsBlocks.set(block, element);
				return;
			}
			if (this.#mountedScope && element.isConnected && !this.#shownAnalyticsBlocks[block]) {
				this.#shownAnalyticsBlocks[block] = true;
				vibecodeconnector_aiQuotaAnalytics.sendAiQuotaEvent({
					event: 'show',
					c_section: analyticsSection(this.#mountedScope),
					c_sub_section: block,
					source: this.#options.source
				});
			}
		}
		trackAction(scope, block, action, windowId) {
			vibecodeconnector_aiQuotaAnalytics.sendAiQuotaEvent({
				event: 'click',
				c_section: analyticsSection(scope),
				c_sub_section: block,
				c_element: action,
				source: this.#options.source,
				window: windowId
			});
		}
		refreshManual(scope, action) {
			const loader = this.#loader;
			const store = this.#store;
			if (scope !== this.#mountedScope || !loader || !store || store.loading || store.resetPending) {
				return;
			}
			const block = scope === 'company' ? 'quota' : 'subscription';
			this.trackAction(scope, block, action);
			void loader.load(scope, true, status => this.trackResult(scope, block, action, status));
		}
		trackResult(scope, block, action, status) {
			vibecodeconnector_aiQuotaAnalytics.sendAiQuotaEvent({
				event: 'result',
				c_section: analyticsSection(scope),
				c_sub_section: block,
				c_element: action,
				source: this.#options.source,
				status
			});
		}
		async openPersonalAccess() {
			const loader = this.#loader;
			if (this.#disposed || this.#personalAccessPending || !loader || this.#mountedScope !== 'personal') {
				return false;
			}
			this.#personalAccessPending = true;
			let opened = false;
			try {
				opened = vibecodeconnector_embed.openEmbedSlider({
					view: 'cowork-personal',
					sliderId: `vibecodeconnector-embed-cowork-personal-${createRequestId()}`,
					title: getAgentName(),
					loadErrorMessage: main_core.Loc.getMessage('VIBECODECONNECTOR_AI_LIMITS_UNAVAILABLE') ?? '',
					onOpened: () => {
						vibecodeconnector_aiQuotaAnalytics.sendAiQuotaEvent({
							event: 'show',
							c_section: 'cowork_embed',
							c_sub_section: 'personal',
							source: 'personal'
						});
					},
					onClose: () => {
						if (this.#loader === loader) {
							this.#personalAccessPending = false;
							void loader.load('personal');
						}
					}
				});
				if (opened) {
					this.#onPersonalAccessOpened?.();
				} else {
					await this.notifyAccessUnavailable(loader);
				}
				return opened;
			} catch {
				await this.notifyAccessUnavailable(loader);
				return false;
			} finally {
				if (!opened) {
					this.#personalAccessPending = false;
				}
			}
		}
		async notifyAccessUnavailable(loader) {
			let center = ui_notification.Center;
			const rootWindow = main_core.Page.getRootWindow();
			if (rootWindow !== window) {
				try {
					const notification = await Reflect.get(rootWindow, 'BX').Runtime.loadExtension('ui.notification');
					center = notification.Center;
				} catch {
				}
			}
			if (!this.#disposed && this.#loader === loader && this.#mountedScope === 'personal') {
				center.notify({
					content: main_core.Text.encode(main_core.Loc.getMessage('VIBECODECONNECTOR_AI_LIMITS_UNAVAILABLE') ?? ''),
					position: ui_notification.Position.TOP_RIGHT,
					useAirDesign: true,
					autofocus: false,
					testId: 'ai-limits-access-unavailable'
				});
			}
		}
		openBilling(link, view) {
			return this.#billing?.open(link, view) ?? Promise.resolve(false);
		}
		renderPersonal(view) {
			if (!this.#options.personalUrl) {
				return;
			}
			if (view.scope !== 'personal') {
				throw new Error('Invalid AI personal limits view');
			}
			this.render(view);
		}
		renderCompany(view) {
			if (view.scope !== 'company') {
				throw new Error('Invalid AI company limits view');
			}
			this.render(view);
		}
		render(view) {
			if (this.#loader && this.#mountedScope === view.scope) {
				this.#loader.hydrate(view);
			} else if (!this.#loader) {
				this.#view = view;
			}
		}
		async refreshScope(scope) {
			if (this.#loader && this.#mountedScope === scope) {
				await this.#loader.load(scope);
			} else {
				await this.#api.read(scope);
			}
		}
		confirm(scope, offer) {
			if (this.#confirmation) {
				return this.#confirmation;
			}
			this.setResetPending(scope, true);
			const task = this.confirmCurrent(scope, offer);
			this.#confirmation = task;
			void task.then(result => {
				if (result.kind === 'cancelled' || result.kind === 'unavailable') {
					this.setResetPending(scope, false);
				}
				if (this.#confirmation === task) {
					this.#confirmation = null;
				}
			});
			return task;
		}
		setResetPending(scope, pending) {
			if (this.#store && this.#mountedScope === scope) {
				this.#store.resetPending = pending;
			}
		}
		async recover(scope) {
			return this.#poll.recover(scope);
		}
		async confirmCurrent(scope, input) {
			try {
				if (!['personal', 'company'].includes(scope)) {
					return {
						kind: 'unavailable'
					};
				}
				if (!Array.isArray(input.resetWindows)) {
					return this.unavailable(scope);
				}
				const offer = {
					resetWindows: [...input.resetWindows],
					revision: input.revision,
					expiresAt: input.expiresAt,
					validUntil: input.validUntil
				};
				if (this.#disposed) {
					return this.unavailable(scope);
				}
				const confirmed = await this.#dialog.open(scope, offer, value => {
					this.trackAction(scope, 'quota', value ? 'confirm_reset' : 'cancel_reset');
				});
				if (this.#disposed) {
					return {
						kind: 'unavailable'
					};
				}
				if (!confirmed) {
					return {
						kind: 'cancelled'
					};
				}
				const result = await this.#reset.confirm(scope, offer);
				if (this.#disposed) {
					return {
						kind: 'unavailable'
					};
				}
				this.#poll.watch(scope, result);
				return result;
			} catch {
				return this.unavailable(scope);
			}
		}
		unavailable(scope) {
			const outcome = {
				kind: 'unavailable'
			};
			this.#status.show(scope, {
				outcome,
				paused: false
			}, () => {
				void this.recover(scope);
			});
			return outcome;
		}
		destroy() {
			this.#disposed = true;
			this.#onPersonalAccessOpened = null;
			this.#personalPopup?.destroy();
			this.#dialog.dispose();
			this.#status.dispose();
			this.#poll.dispose();
			this.#reset.dispose();
			this.unmount();
		}
		unmount() {
			this.#personalAccessPending = false;
			this.#pendingAnalyticsBlocks.clear();
			this.#billing?.dispose();
			this.#billing = null;
			this.#loader?.dispose();
			this.#loader = null;
			this.#store = null;
			this.#mountedScope = null;
			this.#app?.unmount();
			this.#app = null;
			this.#view = null;
		}
	}
	function analyticsSection(scope) {
		return scope === 'company' ? 'company_screen' : 'personal_popup';
	}

	class WidgetRow {
		scope;
		container;
		facade;
		initialView;
		onHintVisibility;
		openPersonal;
		onOpen;
		#app = null;
		#loader = null;
		#store = null;
		#onboarding = new Onboarding();
		#hintShown = false;
		#hintTimer = null;
		#tooltip = null;
		#disposed = false;
		#visit = null;
		constructor(scope, container, facade, initialView, onHintVisibility = () => {}, openPersonal, onOpen) {
			this.scope = scope;
			this.container = container;
			this.facade = facade;
			this.initialView = initialView;
			this.onHintVisibility = onHintVisibility;
			this.openPersonal = openPersonal;
			this.onOpen = onOpen;
		}
		mount() {
			if (this.#disposed || this.#app) {
				return;
			}
			const pinia = ui_vue3_pinia.createPinia();
			const store = useLimitsStore(pinia);
			this.#store = store;
			const loader = new LoadLimits(store, undefined, {
				retryDelayMs: 60000
			});
			this.#loader = loader;
			loader.pause();
			loader.hydrate(this.initialView);
			this.#app = ui_vue3.BitrixVue.createApp({
				name: 'VibecodeconnectorAiLimitsWidgetRow',
				components: {
					PersonalRow,
					CompanyRow
				},
				setup: () => ({
					store,
					scope: this.scope,
					open: () => this.open()
				}),
				template: `
				<template v-if="store.view">
					<PersonalRow v-if="scope === 'personal'" :view="store.view" :openPersonal="open"/>
					<CompanyRow v-else :view="store.view" :openCompany="open"/>
				</template>
			`
			});
			this.#app.use(pinia);
			this.#app.mount(this.container);
		}
		update(view) {
			if (view.scope === this.scope) {
				this.#loader?.hydrate(view);
			}
		}
		async show() {
			if (this.#disposed || this.#visit) {
				return;
			}
			this.mount();
			this.#loader?.resume();
			const view = this.#store?.view;
			const visit = {
				dismissed: false,
				suspended: false,
				acknowledged: false
			};
			this.#visit = visit;
			main_core_events.EventEmitter.subscribe('SidePanel.Slider:onOpenStart', this.onSliderOpen);
			await ui_vue3.nextTick();
			if (this.#visit === visit && !visit.dismissed && !visit.suspended && view && this.#onboarding.shouldShow(view)) {
				this.setHint(true);
				this.acknowledge();
			}
		}
		open() {
			this.dismiss(true);
			this.onOpen?.(this.scope);
			if (this.scope === 'personal') {
				const view = this.#store?.view ?? this.initialView;
				if (this.openPersonal) {
					this.openPersonal(view);
				} else {
					this.facade.openPersonalPopup(undefined, view);
				}
			} else {
				this.facade.openCompany();
			}
		}
		dismiss(opened = false) {
			const visit = this.#visit;
			if (visit && !visit.dismissed && (opened || this.#hintShown)) {
				visit.dismissed = true;
				this.setHint(false);
				this.acknowledge();
			}
		}
		acknowledge() {
			const view = this.#store?.view;
			if (this.#visit && !this.#visit.acknowledged && view && this.#onboarding.shouldShow(view)) {
				this.#visit.acknowledged = true;
				void this.#onboarding.markOnboardingSeen().catch(() => {});
			}
		}
		setHint(shown, sliderOpening = false) {
			if (this.#hintShown !== shown) {
				this.#hintShown = shown;
				if (shown) {
					this.#tooltip = new ui_system_tooltip.Tooltip({
						target: this.container.querySelector('.vibecodeconnector-ai-limits-personal-row__label') ?? this.container,
						content: main_core.Loc.getMessage('VIBECODECONNECTOR_AI_LIMITS_ONBOARDING') ?? '',
						position: ui_system_tooltip.TooltipPosition.Bottom,
						trigger: ui_system_tooltip.TooltipTrigger.Manual,
						maxWidth: 260,
						events: {
							onHide: () => this.dismiss()
						}
					});
					this.#tooltip.show();
					this.#tooltip.getBubble()?.setAttribute('data-testid', 'ai-limits-onboarding');
					this.#hintTimer = setTimeout(() => this.dismiss(), 9000);
				} else {
					if (this.#hintTimer !== null) {
						clearTimeout(this.#hintTimer);
						this.#hintTimer = null;
					}
					const tooltip = this.#tooltip;
					this.#tooltip = null;
					tooltip?.destroy();
				}
				this.onHintVisibility(shown, sliderOpening);
			}
		}
		onSliderOpen = () => {
			if (this.#visit) {
				this.#visit.suspended = true;
			}
			this.setHint(false, true);
		};
		close() {
			this.#loader?.pause();
			main_core_events.EventEmitter.unsubscribe('SidePanel.Slider:onOpenStart', this.onSliderOpen);
			this.#visit = null;
			this.setHint(false);
		}
		dispose() {
			this.#disposed = true;
			this.close();
			this.#loader?.dispose();
			this.#loader = null;
			this.#app?.unmount();
			this.#app = null;
			this.#store = null;
			main_core.Dom.clean(this.container);
		}
	}

	class AiLimitsWidget {
		container;
		#facade = new AiLimits({
			personalUrl: '/?AI_LIMITS_POPUP=Y',
			companyUrl: '/ai-limits/company/',
			source: 'widget',
			onViewLoaded: view => this.#row.update(view)
		});
		#row;
		constructor(container, dto, options = {}) {
			this.container = container;
			const view = mapDtoToModel(dto);
			this.#row = new WidgetRow(view.scope, container, this.#facade, view, options.onHintVisibility, options.onPersonalOpen, options.onOpen);
			this.#row.mount();
		}
		show() {
			return this.#row.show();
		}
		close() {
			this.#row.close();
		}
		destroy() {
			this.#row.dispose();
			this.#facade.destroy();
		}
		openPersonalPopup(anchor, view, navigation) {
			this.#facade.openPersonalPopup(anchor, view, navigation);
		}
		openPersonalFromWidget(popup, anchor, view, showWidget) {
			const {
				left,
				top
			} = popup.getPopupContainer().getBoundingClientRect();
			const details = this.container.querySelector('button[aria-haspopup="dialog"]');
			const trigger = anchor.querySelector('button') ?? anchor;
			this.withoutWidgetAnimation(popup, () => popup.close());
			this.openPersonalPopup(trigger, view, {
				position: {
					left,
					top
				},
				onBack: () => {
					if (popup.isDestroyed()) {
						return;
					}
					this.withoutWidgetAnimation(popup, showWidget);
					details?.focus({
						preventScroll: true
					});
				}
			});
		}
		withoutWidgetAnimation(popup, action) {
			popup.setAnimation(false);
			try {
				action();
			} finally {
				popup.setAnimation('fading-slide');
			}
		}
	}

	const CompanyUsage = ui_vue3.defineComponent({
		name: 'VibecodeconnectorAiLimitsCompanyUsage',
		components: {
			BIcon: ui_iconSet_api_vue.BIcon,
			UiButton: ui_vue3_components_button.Button,
			HeadlineXl: ui_system_typography_vue.HeadlineXl,
			TextMd: ui_system_typography_vue.TextMd,
			TextSm: ui_system_typography_vue.TextSm,
			Text2Xs: ui_system_typography_vue.Text2Xs,
			TextXs: ui_system_typography_vue.TextXs,
			LimitsLoader,
			CompanyQuotaHeader
		},
		props: {
			state: {
				type: Object,
				required: true
			},
			windowId: {
				type: String,
				required: true
			},
			retry: {
				type: Function,
				required: true
			}
		},
		setup() {
			return {
				refreshIcon: ui_iconSet_api_core.Outline.REFRESH,
				AirButtonStyle: ui_vue3_components_button.AirButtonStyle,
				ButtonSize: ui_vue3_components_button.ButtonSize,
				formatUsedPercent,
				formatUsedPercentParts
			};
		},
		computed: {
			title() {
				return this.message(`TITLE_${this.windowId.toUpperCase()}`);
			},
			loading() {
				return this.state.status === 'idle' || this.state.status === 'loading' || this.state.refreshing === true;
			},
			initialLoading() {
				return this.loading && this.state.usage === null && this.state.status !== 'error';
			},
			available() {
				return this.state.usage?.windowId === this.windowId && this.state.usage.availability !== 'unavailable';
			},
			empty() {
				const usage = this.state.usage;
				return this.available && usage !== null && usage.totalUsedPercent === 0 && usage.groups.length === 0;
			}
		},
		methods: {
			message(key) {
				return main_core.Loc.getMessage(`VIBECODECONNECTOR_AI_LIMITS_USAGE_${key}`) ?? '';
			},
			visualPercent(percent) {
				return Math.max(0, Math.min(100, percent));
			},
			handleRetry(action) {
				if (!this.loading) {
					this.retry(action);
				}
			}
		},
		template: `
		<main class="vibecodeconnector-ai-limits-usage --ui-context-content-light"
			aria-labelledby="company-usage-title" :aria-busy="loading" data-testid="company-usage">
			<section class="vibecodeconnector-ai-limits-usage__sheet">
				<CompanyQuotaHeader :title="title" headingTag="h1" headingId="company-usage-title">
					<div class="vibecodeconnector-ai-limits-usage__summary">
						<dl class="vibecodeconnector-ai-limits-usage__total">
							<Text2Xs v-show="available" tag="dt">{{ message('TOTAL') }}</Text2Xs>
							<dd class="vibecodeconnector-ai-limits-usage__total-row">
								<button type="button" class="vibecodeconnector-ai-limits-usage__refresh"
									:aria-label="message('REFRESH_ARIA')" :title="message('REFRESH_ARIA')"
									:disabled="loading" data-testid="company-usage-refresh" @click="handleRetry('refresh')">
									<BIcon :name="refreshIcon" :size="16" aria-hidden="true"/>
								</button>
								<HeadlineXl v-if="available" tag="span" class="vibecodeconnector-ai-limits-usage__total-value"
									data-testid="company-usage-total">
									{{ formatUsedPercent(state.usage.totalUsedPercent) }}
								</HeadlineXl>
							</dd>
						</dl>
					</div>
				</CompanyQuotaHeader>
				<div class="vibecodeconnector-ai-limits-usage__body">
					<div class="vibecodeconnector-ai-limits-usage__content">
						<div v-if="available && state.status === 'error'"
							class="vibecodeconnector-ai-limits-usage__actual">
							<TextMd tag="p" role="alert">{{ message('ERROR') }}</TextMd>
						</div>
						<div v-if="initialLoading" class="vibecodeconnector-ai-limits-usage__placeholder">
							<LimitsLoader/>
						</div>
						<template v-else-if="!available">
							<div class="vibecodeconnector-ai-limits-usage__placeholder">
								<TextMd tag="p" role="status">{{ message('UNAVAILABLE') }}</TextMd>
								<UiButton :text="message('RETRY')" :style="AirButtonStyle.FILLED" :size="ButtonSize.LARGE"
									:disabled="loading" :dataset="{ testid: 'company-usage-retry' }" @click="handleRetry('retry')"/>
							</div>
						</template>
						<template v-else>
							<TextMd v-if="empty" tag="p" class="vibecodeconnector-ai-limits-usage__empty" role="status">
								{{ message('EMPTY') }}
							</TextMd>
							<TextSm v-else-if="state.usage.groups.length === 0" tag="p" role="status"
								class="vibecodeconnector-ai-limits-usage__empty">{{ message('NO_BREAKDOWN') }}</TextSm>
							<ul v-else class="vibecodeconnector-ai-limits-usage__groups">
								<li v-for="(group, index) in state.usage.groups" :key="group.id + '-' + index"
									class="vibecodeconnector-ai-limits-usage__group" data-testid="company-usage-group">
									<div class="vibecodeconnector-ai-limits-usage__row-heading">
										<TextMd :id="'company-usage-group-' + index" tag="span">{{ group.title }}</TextMd>
										<HeadlineXl tag="span" class="vibecodeconnector-ai-limits-usage__value">
											<template v-for="(part, index) in formatUsedPercentParts(group.usedPercent)" :key="index">
												<TextXs v-if="part.type === 'percentSign' || part.type === 'literal'"
													class="vibecodeconnector-ai-limits-usage__percent-sign">{{ part.value }}</TextXs>
												<template v-else>{{ part.value }}</template>
											</template>
										</HeadlineXl>
									</div>
									<div class="vibecodeconnector-ai-limits-usage__track" role="progressbar"
										:aria-labelledby="'company-usage-group-' + index" :aria-valuenow="visualPercent(group.usedPercent)"
										aria-valuemin="0" aria-valuemax="100" :aria-valuetext="formatUsedPercent(group.usedPercent)">
										<div class="vibecodeconnector-ai-limits-usage__bar" data-testid="company-usage-bar"
											:style="{ width: visualPercent(group.usedPercent) + '%' }"/>
									</div>
								</li>
							</ul>
						</template>
					</div>
				</div>
			</section>
		</main>
	`
	});

	class CompanyUsageService {
		async load(windowId, refresh = false) {
			if (!['day', 'week', 'month'].includes(windowId)) {
				throw new Error('Invalid company usage window');
			}
			const native = {
				xhr: null
			};
			try {
				const response = await main_core.ajax.runAction('vibecodeconnector.AiLimits.companyUsage', {
					method: 'POST',
					data: {
						windowId,
						...(refresh ? {
							refresh: 'Y'
						} : {})
					},
					onrequeststart: request => {
						native.xhr = request;
					}
				});
				if (response.status !== 'success') {
					throw response;
				}
				return normalizeUsage(response.data, windowId);
			} catch (error) {
				throw Object.assign(new Error('Company usage request failed'), {
					accessDenied: [401, 403].includes(native.xhr?.status ?? 0) || accessDenied(error)
				});
			}
		}
	}
	function normalizeUsage(value, windowId) {
		const dto = record(value);
		if (dto.windowId !== windowId || !['fresh', 'stale', 'unavailable'].includes(dto.availability)) {
			throw new Error('Invalid company usage response');
		}
		if (dto.availability === 'unavailable') {
			return {
				windowId,
				availability: 'unavailable',
				actualAt: null,
				totalUsedPercent: null,
				groups: [],
				...(dto.refreshStatus === 'error' ? {
					refreshStatus: dto.refreshStatus
				} : {})
			};
		}
		if (!main_core.Type.isString(dto.actualAt) || !Number.isFinite(Date.parse(dto.actualAt)) || !isPercent(dto.totalUsedPercent) || !Array.isArray(dto.groups)) {
			throw new Error('Invalid company usage data');
		}
		const groups = dto.groups.map(item => {
			const group = record(item);
			if (!main_core.Type.isString(group.id) || group.id.trim() === '' || !isPercent(group.usedPercent) || !main_core.Type.isString(group.title) || group.title.trim() === '') {
				throw new Error('Invalid company usage group');
			}
			return {
				id: group.id,
				usedPercent: group.usedPercent,
				title: group.title.trim()
			};
		});
		return {
			windowId,
			availability: dto.availability,
			actualAt: dto.actualAt,
			totalUsedPercent: dto.totalUsedPercent,
			groups,
			...(dto.refreshStatus === 'success' || dto.refreshStatus === 'error' ? {
				refreshStatus: dto.refreshStatus
			} : {})
		};
	}
	function isPercent(value) {
		return main_core.Type.isNumber(value) && Number.isFinite(value) && value >= 0;
	}
	function record(value) {
		return main_core.Type.isObject(value) && !Array.isArray(value) ? value : {};
	}
	function accessDenied(error) {
		const errors = record(error).errors;
		const deniedCodes = new Set(['ACCESS_DENIED', 'AUTHENTICATION_REQUIRED', 'INVALID_AUTHENTICATION']);
		return Array.isArray(errors) && errors.some(item => deniedCodes.has(String(record(item).code).toUpperCase()));
	}

	class LoadCompanyUsage {
		state;
		service;
		#generation = 0;
		#disposed = false;
		constructor(state = {
			status: 'idle',
			refreshing: false,
			selectedWindow: null,
			usage: null
		}, service = new CompanyUsageService()) {
			this.state = state;
			this.service = service;
		}
		hydrate(windowId, value) {
			if (this.#disposed) {
				return;
			}
			if (!['day', 'week', 'month'].includes(windowId)) {
				throw new Error('Invalid company usage window');
			}
			let usage = {
				windowId,
				availability: 'unavailable',
				actualAt: null,
				totalUsedPercent: null,
				groups: []
			};
			try {
				usage = normalizeUsage(value, windowId);
			} catch {
			}
			this.#generation++;
			this.state.selectedWindow = windowId;
			this.state.refreshing = false;
			this.state.usage = usage;
			this.state.status = 'ready';
		}
		async open(windowId, refresh = false, onResult) {
			if (this.#disposed) {
				return;
			}
			if (!['day', 'week', 'month'].includes(windowId)) {
				throw new Error('Invalid company usage window');
			}
			if ((this.state.status === 'loading' || this.state.refreshing) && this.state.selectedWindow === windowId) {
				return;
			}
			const generation = ++this.#generation;
			const previous = this.state.selectedWindow === windowId ? this.state.usage : null;
			this.#begin(windowId);
			let status = null;
			try {
				const usage = await this.service.load(windowId, refresh);
				if (this.#current(generation)) {
					this.#accept(usage, previous);
					status = usage.refreshStatus ?? null;
				}
			} catch (error) {
				if (this.#current(generation)) {
					this.#reject(error);
					status = 'error';
				}
			} finally {
				if (this.#current(generation)) {
					this.state.refreshing = false;
					if (refresh && status !== null) {
						onResult?.(status);
					}
				}
			}
		}
		retry(onResult) {
			const windowId = this.state.selectedWindow;
			return windowId !== null && this.canRetry() ? this.open(windowId, true, onResult) : Promise.resolve();
		}
		canRetry() {
			return !this.#disposed && this.state.selectedWindow !== null && this.state.status !== 'loading' && !this.state.refreshing;
		}
		dispose() {
			this.#disposed = true;
			this.#generation++;
		}
		#begin(windowId) {
			const sameWindow = this.state.selectedWindow === windowId;
			const background = sameWindow && this.state.status !== 'idle';
			this.state.selectedWindow = windowId;
			this.state.refreshing = false;
			if (!sameWindow) {
				this.state.usage = null;
			}
			this.state.refreshing = background;
			if (!background) {
				this.state.status = 'loading';
			}
		}
		#accept(usage, previous) {
			if (usage.availability === 'unavailable' && previous !== null && previous.availability !== 'unavailable') {
				this.state.status = 'error';
			} else {
				this.state.usage = usage;
				this.state.status = 'ready';
			}
		}
		#reject(error) {
			if (main_core.Type.isObject(error) && 'accessDenied' in error && error.accessDenied === true) {
				this.state.usage = null;
			}
			this.state.status = 'error';
		}
		#current(generation) {
			return !this.#disposed && generation === this.#generation;
		}
	}

	function getPageSlider(container) {
		return main_sidepanel.SidePanel.Instance.getSliderByWindow(container.ownerDocument.defaultView ?? window);
	}
	function observeVisiblePage(container, slider, onVisible, onDispose) {
		const pageDocument = container.ownerDocument;
		const pageWindow = pageDocument.defaultView ?? window;
		let mounted = false;
		let disposed = false;
		const show = () => {
			if (disposed || !mounted || !container.isConnected || pageDocument.visibilityState !== 'visible') {
				return;
			}
			if (slider) {
				const overlayClasses = slider.getOverlay().classList;
				if (!slider.isOpen() || !overlayClasses.contains('--open') || overlayClasses.contains('--opening')) {
					return;
				}
			}
			onVisible();
		};
		const dispose = () => {
			if (disposed) {
				return;
			}
			disposed = true;
			main_core.Event.unbind(pageWindow, 'pagehide', dispose);
			main_core.Event.unbind(pageDocument, 'visibilitychange', show);
			if (slider) {
				main_core_events.EventEmitter.unsubscribe(slider, 'SidePanel.Slider:onOpenComplete', show);
				main_core_events.EventEmitter.unsubscribe(slider, 'SidePanel.Slider:onCloseComplete', dispose);
				main_core_events.EventEmitter.unsubscribe(slider, 'SidePanel.Slider:onDestroy', dispose);
			}
			onDispose();
		};
		main_core.Event.bind(pageWindow, 'pagehide', dispose);
		main_core.Event.bind(pageDocument, 'visibilitychange', show);
		if (slider) {
			main_core_events.EventEmitter.subscribe(slider, 'SidePanel.Slider:onOpenComplete', show);
			main_core_events.EventEmitter.subscribe(slider, 'SidePanel.Slider:onCloseComplete', dispose);
			main_core_events.EventEmitter.subscribe(slider, 'SidePanel.Slider:onDestroy', dispose);
		}
		return {
			mount: render => {
				main_core.ready(() => {
					if (!disposed) {
						render();
						mounted = true;
						show();
					}
				});
			},
			dispose
		};
	}

	const pages$1 = new WeakMap();
	const shownDocuments = new WeakSet();
	const screenShownKey = 'vibecodeconnector.ai-limits.usage-screen-shown';
	function mountCompanyUsagePage(container, windowId, initialUsage) {
		if (!main_core.Type.isDomNode(container) || !['day', 'week', 'month'].includes(windowId)) {
			throw new Error('Invalid company usage page');
		}
		pages$1.get(container)?.();
		const state = ui_vue3.reactive({
			status: 'idle',
			refreshing: false,
			selectedWindow: null,
			usage: null
		});
		const loader = new LoadCompanyUsage(state);
		const hasInitialUsage = initialUsage !== undefined && !main_core.Type.isString(initialUsage) && !missingGroupTitles(initialUsage);
		if (hasInitialUsage) {
			loader.hydrate(windowId, initialUsage);
		}
		const pageDocument = container.ownerDocument;
		const slider = getPageSlider(container);
		const sliderData = slider?.getData();
		const source = sliderData?.get(COMPANY_USAGE_SOURCE_KEY) === 'company' ? 'company' : 'unknown';
		const context = {
			c_section: 'company_usage',
			source,
			window: windowId
		};
		let app = null;
		const show = () => {
			if (sliderData) {
				if (sliderData.get(screenShownKey) === true) {
					return;
				}
				sliderData.set(screenShownKey, true);
			} else {
				if (shownDocuments.has(pageDocument)) {
					return;
				}
				shownDocuments.add(pageDocument);
			}
			vibecodeconnector_aiQuotaAnalytics.sendAiQuotaEvent({
				...context,
				event: 'show',
				c_sub_section: 'screen'
			});
		};
		const page = observeVisiblePage(container, slider, show, () => {
			loader.dispose();
			app?.unmount();
			pages$1.delete(container);
		});
		pages$1.set(container, page.dispose);
		page.mount(() => {
			app = ui_vue3.BitrixVue.createApp(CompanyUsage, {
				state,
				windowId,
				retry: action => {
					if (loader.canRetry()) {
						vibecodeconnector_aiQuotaAnalytics.sendAiQuotaEvent({
							...context,
							event: 'click',
							c_sub_section: 'usage',
							c_element: action
						});
						void loader.retry(status => {
							vibecodeconnector_aiQuotaAnalytics.sendAiQuotaEvent({
								...context,
								event: 'result',
								c_sub_section: 'usage',
								c_element: action,
								status
							});
						});
					}
				}
			});
			app.mount(container);
			if (!hasInitialUsage) {
				void loader.open(windowId);
			}
		});
		return page.dispose;
	}
	function missingGroupTitles(usage) {
		if (!usage || main_core.Type.isString(usage) || usage.availability === 'unavailable' || !Array.isArray(usage.groups)) {
			return false;
		}
		return usage.groups.some(group => !main_core.Type.isString(group?.title) || group.title.trim() === '' || group.title.trim() === group.id);
	}

	const pages = new WeakMap();
	const directCompanyAnalytics = new WeakMap();
	const companyAnalyticsKey = 'vibecodeconnector.ai-limits.company-analytics';
	const sources = ['widget', 'profile', 'link', 'company', 'personal', 'portal', 'unknown'];
	function mountCompanyPage(container, view, personalUrl, companyUrl) {
		if (view.scope !== 'company') {
			throw new Error('Invalid AI company limits view');
		}
		pages.get(container)?.();
		const pageDocument = container.ownerDocument;
		const slider = getPageSlider(container);
		const sourceValue = slider?.getData().get(COMPANY_ANALYTICS_SOURCE_KEY);
		const source = sources.find(value => value === sourceValue) ?? 'unknown';
		const facade = new AiLimits({
			personalUrl,
			companyUrl,
			source
		});
		const analytics = getCompanyAnalytics(pageDocument, slider);
		const show = () => {
			if (!analytics.screenShown) {
				analytics.screenShown = true;
				vibecodeconnector_aiQuotaAnalytics.sendAiQuotaEvent({
					event: 'show',
					c_section: 'company_screen',
					c_sub_section: 'screen',
					source
				});
			}
			facade.activateAnalytics(analytics.blocks);
		};
		const page = observeVisiblePage(container, slider, show, () => {
			facade.destroy();
			pages.delete(container);
		});
		pages.set(container, page.dispose);
		page.mount(() => {
			facade.renderCompany(view);
			facade.mount('company', container);
		});
		return page.dispose;
	}
	function getCompanyAnalytics(pageDocument, slider) {
		if (slider) {
			const data = slider.getData();
			const state = data.get(companyAnalyticsKey);
			if (state) {
				return state;
			}
			const analytics = {
				blocks: {}
			};
			data.set(companyAnalyticsKey, analytics);
			return analytics;
		}
		const analytics = directCompanyAnalytics.get(pageDocument) ?? {
			blocks: {}
		};
		directCompanyAnalytics.set(pageDocument, analytics);
		return analytics;
	}

	exports.AiLimits = AiLimits;
	exports.AiLimitsWidget = AiLimitsWidget;
	exports.CompanyRow = CompanyRow;
	exports.LimitsService = LimitsService;
	exports.LoadLimits = LoadLimits;
	exports.Onboarding = Onboarding;
	exports.PersonalRow = PersonalRow;
	exports.PersonalWindows = PersonalWindows;
	exports.Window = Window;
	exports.mountCompanyPage = mountCompanyPage;
	exports.mountCompanyUsagePage = mountCompanyUsagePage;
	exports.useLimitsStore = useLimitsStore;

})(this.BX.Vibecodeconnector = this.BX.Vibecodeconnector || {}, BX, BX.Vue3, BX.UI.System.Typography.Vue, BX.UI.IconSet, BX.UI.IconSet, window, BX.Vibecodeconnector, BX.Vue3.Pinia, BX.UI, BX, BX.Main, BX.SidePanel, BX.Vibecodeconnector, BX.Vibecodeconnector.Embed, BX.UI.Notification, BX.UI.System.Menu, BX.Vue3.Components, BX.UI.System.Skeleton.Vue, window, BX.UI, BX.UI.Accessibility, BX.Intranet, BX.UI.System.Tooltip, BX.Vibecodeconnector, BX.UI.System, BX.UI, BX.UI.System.Typography, BX.Main, BX.Event);
//# sourceMappingURL=ai-limits.bundle.js.map
