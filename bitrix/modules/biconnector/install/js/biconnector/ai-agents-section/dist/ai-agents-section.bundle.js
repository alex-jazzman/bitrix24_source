/* eslint-disable */
this.BX = this.BX || {};
(function (exports, main_core, ui_buttons, ui_designTokens_air, ui_infoHelper, ui_system_typography, biconnector_apacheSupersetAnalytics, ui_system_chip, biconnector_aiAgentConnectionStatus) {
	'use strict';

	const EXTENSION_NAME = 'biconnector.ai-agent-connection';
	const STATUS_CLASS$1 = 'biconnector-ai-agents-external-agent__status';
	const BUTTON_TEST_ID = 'ai-agents-connect-agent';
	const STATUS_ROLE = 'external-agent-status';
	const defaultLoader = () => main_core.Runtime.loadExtension(EXTENSION_NAME);
	const defaultStatusSource = {
		read: biconnector_aiAgentConnectionStatus.readConnectionStatus,
		format: biconnector_aiAgentConnectionStatus.formatValidity
	};
	class ExternalAgent {
		#slot;
		#loader;
		#button;
		#statusNode;
		#statusSource;
		#connection = null;
		#hasPopupStatus = false;
		#connectionPromise = null;
		#isDestroyed = false;
		static mount(slot, loader = defaultLoader, statusSource = defaultStatusSource) {
			if (!main_core.Type.isElementNode(slot)) {
				return null;
			}
			const agent = new ExternalAgent(slot, loader, statusSource);
			void agent.#readStatus();
			return agent;
		}
		constructor(slot, loader, statusSource = defaultStatusSource) {
			this.#slot = slot;
			this.#loader = loader;
			this.#statusSource = statusSource;
			this.#statusNode = main_core.Tag.render`<span class="${STATUS_CLASS$1}" data-role="${STATUS_ROLE}"></span>`;
			this.#button = this.#createButton();
			main_core.Dom.clean(this.#slot);
			main_core.Dom.append(this.#button.render(), this.#slot);
		}
		destroy() {
			this.#isDestroyed = true;
			this.#connection?.destroy();
			this.#connection = null;
			main_core.Dom.clean(this.#slot);
		}
		#createButton() {
			const options = {
				text: main_core.Loc.getMessage('BICONNECTOR_AI_AGENTS_SECTION_CONNECT_AGENT'),
				useAirDesign: true,
				style: ui_buttons.AirButtonStyle.FILLED_WHITE,
				size: ui_buttons.ButtonSize.MEDIUM,
				dataset: {
					testid: BUTTON_TEST_ID
				},
				onclick: () => {
					void this.#open();
					return {};
				}
			};
			return new ui_buttons.Button(options);
		}
		#ensureConnection() {
			this.#connectionPromise ??= this.#loadConnection();
			return this.#connectionPromise;
		}
		async #loadConnection() {
			try {
				const module = await this.#loader();
				if (this.#isDestroyed || !main_core.Type.isFunction(module?.AiAgentConnection)) {
					return null;
				}
				this.#connection = new module.AiAgentConnection({
					anchor: this.#button.getContainer(),
					onStatusChange: status => {
						this.#hasPopupStatus = true;
						this.#showStatus(status);
					}
				});
				return this.#connection;
			} catch {
				this.#connectionPromise = null;
				return null;
			}
		}
		async #readStatus() {
			let status;
			try {
				status = await this.#statusSource.read();
			} catch {
				return;
			}
			if (!this.#hasPopupStatus) {
				this.#showStatus(status);
			}
		}
		async #open() {
			(await this.#ensureConnection())?.show();
		}
		#showStatus(status) {
			if (this.#isDestroyed) {
				return;
			}
			const phraseId = status.connected ? 'BICONNECTOR_AI_AGENTS_SECTION_MANAGE_AGENT' : 'BICONNECTOR_AI_AGENTS_SECTION_CONNECT_AGENT';
			this.#button.setText(main_core.Loc.getMessage(phraseId));
			this.#renderValidity(status.connected ? this.#formatValidity(status.expiresAt) : null);
		}
		#formatValidity(expiresAt) {
			try {
				return this.#statusSource.format(expiresAt);
			} catch {
				return null;
			}
		}
		#renderValidity(date) {
			main_core.Dom.clean(this.#statusNode);
			if (!main_core.Type.isStringFilled(date)) {
				main_core.Dom.remove(this.#statusNode);
				return;
			}
			const chip = new ui_system_chip.Chip({
				text: main_core.Loc.getMessage('BICONNECTOR_AI_AGENTS_SECTION_AGENT_CONNECTED_UNTIL', {
					'#DATE#': date
				}),
				design: ui_system_chip.ChipDesign.FilledSuccess,
				size: ui_system_chip.ChipSize.Sm,
				rounded: true
			}).render();
			main_core.Dom.attr(chip, 'tabindex', null);
			main_core.Dom.append(chip, this.#statusNode);
			main_core.Dom.prepend(this.#statusNode, this.#slot);
		}
	}

	const LaunchState = Object.freeze({
		CardPending: 'ai-agents-card-pending',
		RefusalTariff: 'ai-agents-refusal-tariff',
		RefusalUnavailable: 'ai-agents-refusal-unavailable',
		RefusalPreparing: 'ai-agents-refusal-preparing',
		LaunchStarting: 'ai-agents-launch-starting',
		LaunchStarted: 'ai-agents-launch-started',
		LaunchNoSurface: 'ai-agents-launch-no-surface',
		LaunchFailed: 'ai-agents-launch-failed',
		LaunchTimeout: 'ai-agents-launch-timeout',
		LaunchPanelFailed: 'ai-agents-launch-panel-failed'
	});
	const Availability = Object.freeze({
		Ready: 'ready',
		Tariff: 'tariff',
		Unavailable: 'unavailable',
		Preparing: 'preparing'
	});
	const Severity = Object.freeze({
		Notice: 'notice',
		Error: 'error'
	});
	const StatusAction = Object.freeze({
		None: 'none',
		Retry: 'ai-agents-launch-retry',
		ChatLink: 'ai-agents-launch-chat-link'
	});
	const REFUSAL_STATE = Object.freeze({
		[Availability.Tariff]: LaunchState.RefusalTariff,
		[Availability.Unavailable]: LaunchState.RefusalUnavailable,
		[Availability.Preparing]: LaunchState.RefusalPreparing
	});
	const PRESENTATION = Object.freeze({
		[LaunchState.RefusalTariff]: {
			phraseId: 'BICONNECTOR_AI_AGENTS_SECTION_REFUSAL_TARIFF',
			action: StatusAction.None,
			severity: Severity.Error
		},
		[LaunchState.RefusalUnavailable]: {
			phraseId: 'BICONNECTOR_AI_AGENTS_SECTION_REFUSAL_UNAVAILABLE',
			action: StatusAction.None,
			severity: Severity.Error
		},
		[LaunchState.RefusalPreparing]: {
			phraseId: 'BICONNECTOR_AI_AGENTS_SECTION_REFUSAL_PREPARING',
			action: StatusAction.None,
			severity: Severity.Error
		},
		[LaunchState.LaunchStarting]: {
			phraseId: 'BICONNECTOR_AI_AGENTS_SECTION_LAUNCH_STARTING',
			action: StatusAction.None,
			severity: Severity.Notice
		},
		[LaunchState.LaunchStarted]: {
			phraseId: 'BICONNECTOR_AI_AGENTS_SECTION_LAUNCH_STARTED',
			action: StatusAction.None,
			severity: Severity.Notice
		},
		[LaunchState.LaunchNoSurface]: {
			phraseId: 'BICONNECTOR_AI_AGENTS_SECTION_LAUNCH_NO_SURFACE',
			action: StatusAction.None,
			severity: Severity.Error
		},
		[LaunchState.LaunchFailed]: {
			phraseId: 'BICONNECTOR_AI_AGENTS_SECTION_LAUNCH_FAILED',
			action: StatusAction.Retry,
			severity: Severity.Error
		},
		[LaunchState.LaunchTimeout]: {
			phraseId: 'BICONNECTOR_AI_AGENTS_SECTION_LAUNCH_TIMEOUT',
			action: StatusAction.Retry,
			severity: Severity.Error
		},
		[LaunchState.LaunchPanelFailed]: {
			phraseId: 'BICONNECTOR_AI_AGENTS_SECTION_LAUNCH_PANEL_FAILED',
			action: StatusAction.ChatLink,
			severity: Severity.Error
		}
	});
	const resolveRefusalState = code => {
		return REFUSAL_STATE[code] ?? null;
	};
	const resolveErrorState = code => {
		return resolveRefusalState(code) ?? LaunchState.LaunchFailed;
	};
	const getStatusPresentation = state => {
		return PRESENTATION[state] ?? null;
	};

	const PANEL_GETTER = 'getRightPanelAiChat';
	const EXPAND_EVENT = 'onExpand';
	const COLLAPSE_EVENT = 'onCollapse';
	const EXPAND_TIMEOUT = 3000;
	const PanelOutcome = Object.freeze({
		NoSurface: 'no_surface',
		Shown: 'shown',
		PanelFailed: 'panel_failed'
	});
	const isSurface = candidate => {
		if (!main_core.Type.isObject(candidate)) {
			return false;
		}
		const surface = candidate;
		return main_core.Type.isFunction(surface.isExpanded) && main_core.Type.isFunction(surface.preload) && main_core.Type.isFunction(surface.expand) && main_core.Type.isFunction(surface.subscribeOnce) && main_core.Type.isFunction(surface.unsubscribe);
	};
	const readSurface = host => {
		try {
			const template = host.BX?.Intranet?.Bitrix24?.Template;
			if (!main_core.Type.isObject(template) || !main_core.Type.isFunction(template[PANEL_GETTER])) {
				return null;
			}
			const surface = template[PANEL_GETTER].call(template);
			return isSurface(surface) ? surface : null;
		} catch {
			return null;
		}
	};
	const readTop = host => {
		try {
			return host.top;
		} catch {
			return null;
		}
	};
	const resolveSurface = (host = window) => {
		const top = readTop(host);
		const fromTop = top === null ? null : readSurface(top);
		return fromTop ?? readSurface(host);
	};
	class RightPanel {
		#surface;
		#preloadPromise = null;
		constructor(surface = resolveSurface()) {
			this.#surface = surface;
		}
		hasSurface() {
			return this.#surface !== null;
		}
		onCollapse(listener) {
			const surface = this.#surface;
			if (surface === null) {
				return () => {};
			}
			try {
				surface.subscribeOnce(COLLAPSE_EVENT, listener);
			} catch {
				return () => {};
			}
			return () => {
				try {
					surface.unsubscribe(COLLAPSE_EVENT, listener);
				} catch {
				}
			};
		}
		preload() {
			if (this.#surface === null) {
				return;
			}
			try {
				this.#preloadPromise = Promise.resolve(this.#surface.preload());
			} catch (error) {
				this.#preloadPromise = Promise.reject(error);
			}
			this.#preloadPromise.catch(() => {});
		}
		async show(chatId) {
			const surface = this.#surface;
			if (surface === null) {
				return PanelOutcome.NoSurface;
			}
			try {
				if (surface.isExpanded()) {
					await this.#preloadPromise;
					if (surface.isExpanded()) {
						surface.expand({
							chatId
						});
						return PanelOutcome.Shown;
					}
				}
				return await this.#waitForExpand(surface, chatId);
			} catch {
				return PanelOutcome.PanelFailed;
			}
		}
		#waitForExpand(surface, chatId) {
			return new Promise(resolve => {
				let listener = null;
				let timeoutId = null;
				const finish = outcome => {
					if (timeoutId !== null) {
						clearTimeout(timeoutId);
						timeoutId = null;
					}
					if (listener !== null) {
						try {
							surface.unsubscribe(EXPAND_EVENT, listener);
						} catch {
						}
						listener = null;
					}
					resolve(outcome);
				};
				listener = () => {
					finish(PanelOutcome.Shown);
				};
				try {
					surface.subscribeOnce(EXPAND_EVENT, listener);
					timeoutId = setTimeout(() => {
						finish(PanelOutcome.PanelFailed);
					}, EXPAND_TIMEOUT);
					surface.expand({
						chatId
					});
				} catch {
					finish(PanelOutcome.PanelFailed);
				}
			});
		}
	}

	const mapResponseToAnswer = response => ({
		chatId: Number(response?.data?.chatId ?? 0),
		errorCode: '',
		limitCode: ''
	});
	const mapErrorToAnswer = error => {
		const serverError = error?.errors?.[0] ?? {};
		return {
			chatId: 0,
			errorCode: main_core.Type.isStringFilled(serverError.code) ? serverError.code : '',
			limitCode: serverError.customData?.limitCode ?? ''
		};
	};

	const LAUNCH_ACTION = 'biconnector.aiagentsscenario.launch';
	const LAUNCH_TIMEOUT = 10000;
	const TIMED_OUT = Symbol('timed-out');
	class ScenarioLaunch {
		launch(cardId) {
			const request = main_core.ajax.runAction(LAUNCH_ACTION, {
				data: {
					cardId
				}
			}).then(mapResponseToAnswer, mapErrorToAnswer);
			let timeoutId = 0;
			const timeout = new Promise(resolve => {
				timeoutId = setTimeout(() => {
					resolve(TIMED_OUT);
				}, LAUNCH_TIMEOUT);
			});
			return Promise.race([request, timeout]).finally(() => {
				clearTimeout(timeoutId);
			}).then(answer => answer === TIMED_OUT ? null : answer);
		}
	}

	const STATUS_CLASS = 'biconnector-ai-agents-status';
	const CARD_STATE_CLASS = 'biconnector-ai-agents-card-state';
	const CARD_ACTIVE_CLASS = '--active';
	const CHAT_URL = '/online/?IM_DIALOG=chat';
	const Selector$1 = Object.freeze({
		Card: '[data-role="card"]',
		CardState: '[data-role="card-state"]',
		SectionStatus: '[data-role="section-status"]',
		SectionAlert: '[data-role="section-alert"]',
		SectionAction: '[data-role="section-action"]',
		ExternalAgent: '[data-role="external-agent"]'
	});
	const ANALYTICS_CATEGORY = 'ai_agents';
	const ANALYTICS_SECTION = 'ai_agents_section';
	const ANALYTICS_EVENT = 'card_click';
	const AnalyticsType = Object.freeze({
		Available: 'available',
		LowTariff: 'low_tariff'
	});
	const getMessage = phraseId => {
		return main_core.Loc.getMessage(phraseId);
	};
	class AiAgentsSection {
		#container;
		#availability;
		#rightPanel;
		#externalAgent = null;
		#launchService = new ScenarioLaunch();
		#cards = [];
		#statusNode = null;
		#alertNode = null;
		#actionNode = null;
		#pendingSlot = null;
		#isLaunching = false;
		#lastCard = null;
		#releaseActiveCard = null;
		constructor(container, params, rightPanel) {
			this.#container = container;
			this.#availability = params.availability;
			this.#rightPanel = rightPanel;
			this.#statusNode = container.querySelector(Selector$1.SectionStatus);
			this.#alertNode = container.querySelector(Selector$1.SectionAlert);
			this.#actionNode = container.querySelector(Selector$1.SectionAction);
			this.#cards = [...container.querySelectorAll(Selector$1.Card)];
			main_core.Event.bind(this.#container, 'click', this.#handleClick);
			main_core.Event.bind(window, 'pagehide', this.#releaseCollapse);
			this.#externalAgent = ExternalAgent.mount(container.querySelector(Selector$1.ExternalAgent));
		}
		static init(params, rightPanel = new RightPanel()) {
			const container = document.getElementById(params?.containerId ?? '');
			if (!main_core.Type.isElementNode(container) || !main_core.Type.isArrayFilled(params.cardIds)) {
				return null;
			}
			return new AiAgentsSection(container, params, rightPanel);
		}
		destroy() {
			main_core.Event.unbind(this.#container, 'click', this.#handleClick);
			main_core.Event.unbind(window, 'pagehide', this.#releaseCollapse);
			this.#releaseCollapse();
			this.#externalAgent?.destroy();
			this.#externalAgent = null;
		}
		#handleClick = event => {
			const target = event.target;
			const card = target?.closest(Selector$1.Card) ?? null;
			if (!main_core.Type.isElementNode(card) || this.#isLaunching) {
				return;
			}
			const cardId = card.dataset.cardId ?? '';
			if (!main_core.Type.isStringFilled(cardId)) {
				return;
			}
			this.#sendCardClick(cardId);
			void this.#launch(cardId, card);
		};
		async #launch(cardId, card) {
			const refusal = resolveRefusalState(this.#availability.state);
			if (refusal !== null) {
				this.#showStatus(refusal, this.#availability.limitCode ?? '');
				return;
			}
			if (!this.#rightPanel.hasSurface()) {
				this.#showStatus(LaunchState.LaunchNoSurface);
				return;
			}
			this.#startPending(card);
			try {
				this.#rightPanel.preload();
				const answer = await this.#launchService.launch(cardId);
				if (answer === null) {
					this.#showStatus(LaunchState.LaunchTimeout);
					return;
				}
				if (main_core.Type.isStringFilled(answer.errorCode) || answer.chatId <= 0) {
					this.#showStatus(resolveErrorState(answer.errorCode), answer.limitCode);
					return;
				}
				const outcome = await this.#rightPanel.show(answer.chatId);
				if (outcome !== PanelOutcome.Shown) {
					this.#showStatus(LaunchState.LaunchPanelFailed, '', answer.chatId);
					return;
				}
				this.#markActive(card);
				this.#showStatus(LaunchState.LaunchStarted);
			} catch {
				this.#showStatus(LaunchState.LaunchFailed);
			} finally {
				this.#stopPending();
			}
		}
		#releaseCollapse = () => {
			this.#releaseActiveCard?.();
			this.#releaseActiveCard = null;
		};
		#markActive(card) {
			this.#releaseActiveCard?.();
			this.#cards.forEach(item => {
				main_core.Dom.removeClass(item, CARD_ACTIVE_CLASS);
			});
			main_core.Dom.addClass(card, CARD_ACTIVE_CLASS);
			const release = this.#rightPanel.onCollapse(() => {
				main_core.Dom.removeClass(card, CARD_ACTIVE_CLASS);
				this.#releaseActiveCard = null;
			});
			this.#releaseActiveCard = () => {
				release();
				main_core.Dom.removeClass(card, CARD_ACTIVE_CLASS);
			};
		}
		#startPending(card) {
			this.#isLaunching = true;
			this.#lastCard = card;
			this.#tellLaunching(card);
			this.#showStatus(LaunchState.LaunchStarting);
			const slot = card.querySelector(Selector$1.CardState);
			if (!main_core.Type.isElementNode(slot)) {
				return;
			}
			main_core.Dom.append(main_core.Tag.render`
				<span class="${CARD_STATE_CLASS}" data-testid="${LaunchState.CardPending}">
					${ui_system_typography.Text.render(getMessage('BICONNECTOR_AI_AGENTS_SECTION_CARD_PENDING'), {
			size: 'sm'
		})}
				</span>
			`, slot);
			this.#pendingSlot = slot;
		}
		#stopPending() {
			this.#isLaunching = false;
			this.#tellLaunching(null);
			this.#dropStartingNotice();
			if (this.#pendingSlot === null) {
				return;
			}
			main_core.Dom.clean(this.#pendingSlot);
			this.#pendingSlot = null;
		}
		#dropStartingNotice() {
			const notice = this.#statusNode?.querySelector(`[data-testid="${LaunchState.LaunchStarting}"]`) ?? null;
			if (notice !== null) {
				main_core.Dom.remove(notice);
			}
		}
		#tellLaunching(card) {
			this.#cards.forEach(item => {
				main_core.Dom.attr(item, 'aria-disabled', card === null ? null : 'true');
				main_core.Dom.attr(item, 'aria-busy', item === card ? 'true' : null);
			});
		}
		#showStatus(state, limitCode = '', chatId = 0) {
			const presentation = getStatusPresentation(state);
			if (presentation === null) {
				return;
			}
			const region = presentation.severity === Severity.Error ? this.#alertNode ?? this.#statusNode : this.#statusNode;
			if (region === null) {
				return;
			}
			this.#clearStatus();
			const status = main_core.Tag.render`
			<div class="${STATUS_CLASS}" data-testid="${state}">
				${ui_system_typography.Text.render(getMessage(presentation.phraseId), {
			size: 'md',
			className: `${STATUS_CLASS}__text`
		})}
			</div>
		`;
			main_core.Dom.append(status, region);
			this.#showAction(presentation.action, chatId, region);
			if (state === LaunchState.RefusalTariff && main_core.Type.isStringFilled(limitCode)) {
				new ui_infoHelper.FeaturePromoter({
					code: limitCode
				}).show();
			}
		}
		#showAction(action, chatId, region) {
			const node = this.#renderAction(action, chatId);
			if (node === null) {
				return;
			}
			main_core.Dom.append(node, this.#actionNode ?? region);
		}
		#renderAction(action, chatId) {
			if (action === StatusAction.Retry) {
				return this.#renderRetry();
			}
			if (action === StatusAction.ChatLink && chatId > 0) {
				return main_core.Tag.render`
				<a
					class="${STATUS_CLASS}__link"
					data-testid="${StatusAction.ChatLink}"
					href="${CHAT_URL}${chatId}"
				>${getMessage('BICONNECTOR_AI_AGENTS_SECTION_LAUNCH_CHAT_LINK')}</a>
			`;
			}
			return null;
		}
		#renderRetry() {
			const options = {
				text: getMessage('BICONNECTOR_AI_AGENTS_SECTION_LAUNCH_RETRY'),
				style: ui_buttons.AirButtonStyle.OUTLINE_ACCENT_1,
				size: ui_buttons.ButtonSize.SMALL,
				useAirDesign: true,
				onclick: () => {
					this.#retry();
					return {};
				}
			};
			const button = new ui_buttons.Button(options);
			const node = button.render();
			main_core.Dom.attr(node, 'data-testid', StatusAction.Retry);
			return node;
		}
		#retry() {
			const card = this.#lastCard;
			if (card === null || this.#isLaunching) {
				return;
			}
			const cardId = card.dataset.cardId ?? '';
			if (!main_core.Type.isStringFilled(cardId)) {
				return;
			}
			this.#sendCardClick(cardId);
			void this.#launch(cardId, card);
		}
		#clearStatus() {
			[this.#statusNode, this.#alertNode, this.#actionNode].forEach(region => {
				if (region === null) {
					return;
				}
				this.#keepFocusOut(region);
				main_core.Dom.clean(region);
			});
		}
		#keepFocusOut(region) {
			if (!region.contains(document.activeElement)) {
				return;
			}
			(this.#lastCard ?? region).focus();
		}
		#sendCardClick(cardId) {
			const data = {
				c_section: ANALYTICS_SECTION,
				c_element: cardId,
				type: this.#availability.state === Availability.Tariff ? AnalyticsType.LowTariff : AnalyticsType.Available
			};
			biconnector_apacheSupersetAnalytics.ApacheSupersetAnalytics.sendAnalytics(ANALYTICS_CATEGORY, ANALYTICS_EVENT, data);
		}
	}

	const Selector = Object.freeze({
		Art: '[data-role="hero-art"]',
		Hero: '[data-role="hero"]',
		Drift: '[data-role="hero-drift"]'
	});
	const PointerVar = Object.freeze({
		X: '--biconnector-ai-agents-nx',
		Y: '--biconnector-ai-agents-ny'
	});
	const REACH_X = 1.4;
	const REACH_Y = 2.2;
	const clamp = value => Math.max(-1, Math.min(1, value));
	class AiAgentsHero {
		#art;
		#hero;
		#layers;
		#reducedMotion;
		#frame = 0;
		#isActive = false;
		static init(params) {
			const container = document.getElementById(params?.containerId ?? '');
			if (!main_core.Type.isElementNode(container)) {
				return null;
			}
			const art = container.querySelector(Selector.Art);
			const hero = container.querySelector(Selector.Hero);
			if (art === null || hero === null) {
				return null;
			}
			return new AiAgentsHero(art, hero);
		}
		constructor(art, hero) {
			this.#art = art;
			this.#hero = hero;
			this.#layers = [...art.querySelectorAll(Selector.Drift)];
			this.#reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
			this.#layers.forEach(layer => {
				main_core.Event.bind(layer, 'animationiteration', this.#finishCycle);
			});
			main_core.Event.bind(window, 'mousemove', this.#handleMove, {
				passive: true
			});
			main_core.Event.bind(window, 'blur', this.#reset);
			main_core.Event.bind(document, 'pointerleave', this.#reset);
			this.#reducedMotion.addEventListener('change', this.#reset);
		}
		destroy() {
			this.#reset();
			this.#layers.forEach(layer => {
				main_core.Event.unbind(layer, 'animationiteration', this.#finishCycle);
			});
			main_core.Event.unbind(window, 'mousemove', this.#handleMove);
			main_core.Event.unbind(window, 'blur', this.#reset);
			main_core.Event.unbind(document, 'pointerleave', this.#reset);
			this.#reducedMotion.removeEventListener('change', this.#reset);
		}
		#finishCycle = event => {
			if (!this.#isActive) {
				event.currentTarget.style.animationPlayState = 'paused';
			}
		};
		#handleMove = event => {
			if (this.#reducedMotion.matches || this.#frame !== 0) {
				return;
			}
			this.#frame = requestAnimationFrame(() => {
				this.#frame = 0;
				this.#follow(event.clientX, event.clientY);
			});
		};
		#follow(x, y) {
			const art = this.#art.getBoundingClientRect();
			if (art.width === 0 || art.height === 0) {
				return;
			}
			const hero = this.#hero.getBoundingClientRect();
			const isOverHero = x >= hero.left && x <= hero.right && y >= hero.top && y <= hero.bottom;
			if (!isOverHero) {
				this.#reset();
				return;
			}
			if (!this.#isActive) {
				this.#isActive = true;
				this.#setPlayState('running');
			}
			const shiftX = clamp((x - (art.left + art.width / 2)) / (art.width * REACH_X));
			const shiftY = clamp((y - (art.top + art.height / 2)) / (art.height * REACH_Y));
			this.#art.style.setProperty(PointerVar.X, String(shiftX));
			this.#art.style.setProperty(PointerVar.Y, String(shiftY));
		}
		#reset = () => {
			if (this.#frame !== 0) {
				cancelAnimationFrame(this.#frame);
				this.#frame = 0;
			}
			this.#art.style.setProperty(PointerVar.X, '0');
			this.#art.style.setProperty(PointerVar.Y, '0');
			this.#isActive = false;
			if (this.#reducedMotion.matches) {
				this.#setPlayState('paused');
			}
		};
		#setPlayState(state) {
			this.#layers.forEach(layer => {
				layer.style.animationPlayState = state;
			});
		}
	}

	const LABELS_TOP = 30;
	const findSlider = frameWindow => {
		try {
			const manager = frameWindow.top?.BX?.SidePanel?.Instance;
			if (!main_core.Type.isFunction(manager?.getSliderByWindow)) {
				return null;
			}
			return manager.getSliderByWindow(frameWindow) ?? null;
		} catch {
			return null;
		}
	};
	class AiAgentsSliderFrame {
		static adapt(params, frameWindow = window) {
			const slider = findSlider(frameWindow);
			if (slider === null) {
				return false;
			}
			if (main_core.Type.isNumber(params?.width) && params.width > 0) {
				slider.setWidth(params.width);
				slider.adjustLayout();
			}
			main_core.Dom.style(slider.getContainer(), {
				background: 'transparent',
				boxShadow: 'none'
			});
			main_core.Dom.style(slider.getLabelsContainer(), 'top', `${LABELS_TOP}px`);
			return true;
		}
	}

	const CardIcon = Object.freeze({
		prepare_report: 'report',
		configure_dashboard: 'dashboard',
		work_with_datasets: 'datasets',
		describe_metrics: 'metrics',
		find_anomalies: 'anomalies',
		explain_trends: 'dynamics',
		prepare_insights: 'conclusions',
		test_hypotheses: 'hypotheses'
	});

	exports.AiAgentsHero = AiAgentsHero;
	exports.AiAgentsSection = AiAgentsSection;
	exports.AiAgentsSliderFrame = AiAgentsSliderFrame;
	exports.Availability = Availability;
	exports.CardIcon = CardIcon;
	exports.LaunchState = LaunchState;
	exports.PanelOutcome = PanelOutcome;
	exports.RightPanel = RightPanel;
	exports.StatusAction = StatusAction;
	exports.resolveSurface = resolveSurface;

})(this.BX.BIConnector = this.BX.BIConnector || {}, BX, BX.UI, window, BX.UI, BX.UI.System.Typography, BX.BIConnector, BX.UI.System.Chip, BX.BIConnector);
//# sourceMappingURL=ai-agents-section.bundle.js.map
