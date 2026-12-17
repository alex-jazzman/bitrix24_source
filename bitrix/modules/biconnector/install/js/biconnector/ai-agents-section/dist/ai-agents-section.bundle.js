/* eslint-disable */
this.BX = this.BX || {};
(function (exports, main_core, ui_infoHelper, ui_notification, biconnector_apacheSupersetAnalytics, clipboard, ui_buttons, ui_iconSet_api_core, ui_system_dialog, ui_system_tooltip, ui_system_typography) {
	'use strict';

	const LaunchState = Object.freeze({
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
			phraseId: 'BICONNECTOR_AI_AGENTS_SECTION_REFUSAL_PREPARING_AGENT',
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

	const CARD_ACTIVE_CLASS = '--active';
	const CHAT_URL = '/online/?IM_DIALOG=chat';
	const NOTIFICATION_ID = 'biconnector-ai-agents-launch';
	const NOTIFICATION_POSITION = 'top-right';
	const NOTICE_HIDE_MS = 4000;
	const ERROR_HIDE_MS = 8000;
	const Selector$1 = Object.freeze({
		Card: '[data-role="card"]'
	});
	const ANALYTICS_CATEGORY = 'ai_agents';
	const ANALYTICS_SECTION = 'ai_agents_section';
	const ANALYTICS_EVENT = 'card_click';
	const AnalyticsType = Object.freeze({
		Available: 'available',
		LowTariff: 'low_tariff'
	});
	const getMessage$1 = phraseId => {
		return main_core.Loc.getMessage(phraseId);
	};
	class AiAgentsSection {
		#container;
		#availability;
		#rightPanel;
		#launchService = new ScenarioLaunch();
		#cards = [];
		#notifiedState = null;
		#isLaunching = false;
		#lastCard = null;
		#releaseActiveCard = null;
		constructor(container, params, rightPanel) {
			this.#container = container;
			this.#availability = params.availability;
			this.#rightPanel = rightPanel;
			this.#cards = [...container.querySelectorAll(Selector$1.Card)];
			main_core.Event.bind(this.#container, 'click', this.#handleClick);
			main_core.Event.bind(window, 'pagehide', this.#releaseCollapse);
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
		}
		#stopPending() {
			this.#isLaunching = false;
			this.#tellLaunching(null);
			this.#dropStartingNotice();
		}
		#dropStartingNotice() {
			if (this.#notifiedState === LaunchState.LaunchStarting) {
				ui_notification.Center.getBalloonById(NOTIFICATION_ID)?.close();
				this.#notifiedState = null;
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
			this.#notifyStatus(state, presentation.phraseId, presentation.action, presentation.severity, chatId);
			this.#offerTariff(state, limitCode);
		}
		#offerTariff(state, limitCode) {
			if (state === LaunchState.RefusalTariff && main_core.Type.isStringFilled(limitCode)) {
				new ui_infoHelper.FeaturePromoter({
					code: limitCode
				}).show();
			}
		}
		#notifyStatus(state, phraseId, action, severity, chatId) {
			const actions = [];
			if (action === StatusAction.Retry) {
				actions.push({
					title: getMessage$1('BICONNECTOR_AI_AGENTS_SECTION_LAUNCH_RETRY'),
					testId: StatusAction.Retry,
					events: {
						click: (event, balloon) => {
							balloon.close();
							this.#retry();
						}
					}
				});
			} else if (action === StatusAction.ChatLink && chatId > 0) {
				actions.push({
					title: getMessage$1('BICONNECTOR_AI_AGENTS_SECTION_LAUNCH_CHAT_LINK'),
					href: `${CHAT_URL}${chatId}`,
					testId: StatusAction.ChatLink
				});
			}
			ui_notification.Center.notify({
				id: NOTIFICATION_ID,
				content: getMessage$1(phraseId),
				position: NOTIFICATION_POSITION,
				autoHideDelay: severity === Severity.Error ? ERROR_HIDE_MS : NOTICE_HIDE_MS,
				actions: actions.length > 0 ? actions : null,
				testId: state,
				useAirDesign: true
			});
			this.#notifiedState = state;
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
		#sendCardClick(cardId) {
			const data = {
				c_section: ANALYTICS_SECTION,
				c_element: cardId,
				type: this.#availability.state === Availability.Tariff ? AnalyticsType.LowTariff : AnalyticsType.Available
			};
			biconnector_apacheSupersetAnalytics.ApacheSupersetAnalytics.sendAnalytics(ANALYTICS_CATEGORY, ANALYTICS_EVENT, data);
		}
	}

	const CONNECTION_EXTENSION = 'biconnector.ai-agent-connection';
	const Agent = Object.freeze({
		Cowork: 'cowork',
		External: 'external'
	});
	const CoworkState = Object.freeze({
		Missing: 'missing',
		Disconnected: 'disconnected',
		Ready: 'ready'
	});
	const Selector = Object.freeze({
		Control: '[data-role="apply"], [data-role="agent"]',
		Hint: '[data-apply-hint]',
		More: '[data-role="presets-more"]',
		MorePreset: '[data-role="preset"][data-more]'
	});
	const COPIED_MS = 1800;
	const HINT_DELAY_MS = 500;
	const DIALOG_WIDTH = 500;
	const COWORK_DIALOG_WIDTH = 600;
	const getMessage = (phraseId, replacements) => {
		return main_core.Loc.getMessage(phraseId, replacements);
	};
	class AiAgentsPresets {
		#container;
		#presets;
		#cowork;
		#coworkArt;
		#dialog = null;
		#connection = null;
		#hints = [];
		constructor(container, params) {
			this.#container = container;
			this.#presets = params.presets ?? {};
			this.#cowork = params.cowork;
			this.#coworkArt = params.coworkArt;
			main_core.Event.bind(this.#container, 'click', this.#handleClick);
			this.#bindHints();
		}
		static init(params) {
			const container = document.getElementById(params?.containerId ?? '');
			if (!main_core.Type.isElementNode(container)) {
				return null;
			}
			return new AiAgentsPresets(container, params);
		}
		destroy() {
			main_core.Event.unbind(this.#container, 'click', this.#handleClick);
			this.#hints.forEach(hint => hint.destroy());
			this.#hints = [];
			this.#dialog?.hide();
			this.#dialog = null;
		}
		#bindHints() {
			this.#container.querySelectorAll(Selector.Hint).forEach(node => {
				const content = node.dataset.applyHint ?? '';
				if (main_core.Type.isStringFilled(content)) {
					this.#hints.push(new ui_system_tooltip.Tooltip({
						target: node,
						content,
						showDelay: HINT_DELAY_MS
					}));
				}
			});
		}
		#handleClick = event => {
			const more = event.target?.closest(Selector.More);
			if (main_core.Type.isElementNode(more)) {
				this.#toggleMore(more);
				return;
			}
			const control = event.target?.closest(Selector.Control);
			if (!main_core.Type.isElementNode(control)) {
				return;
			}
			const preset = this.#presets[control.dataset.presetId ?? ''] ?? null;
			if (control.dataset.agent === Agent.Cowork) {
				this.#openCowork(preset);
			} else if (control.dataset.agent === Agent.External) {
				this.#showExternalPrompt(preset, control);
			}
		};
		#toggleMore(button) {
			const isExpanded = button.getAttribute('aria-expanded') !== 'true';
			this.#container.querySelectorAll(Selector.MorePreset).forEach(preset => {
				main_core.Dom.attr(preset, 'hidden', isExpanded ? null : true);
			});
			const caption = button.querySelector('.ui-btn-text-inner') ?? button;
			const label = button.dataset.labelMore ?? caption.textContent ?? '';
			main_core.Dom.attr(button, 'data-label-more', label);
			caption.textContent = isExpanded ? button.dataset.labelLess ?? label : label;
			main_core.Dom.attr(button, 'aria-expanded', String(isExpanded));
		}
		#openCowork(preset) {
			if (this.#cowork.state !== CoworkState.Ready && this.#cowork.state !== CoworkState.Disconnected) {
				return;
			}
			if (preset !== null) {
				this.#showCoworkPrompt(preset);
				return;
			}
			if (this.#cowork.state === CoworkState.Ready) {
				this.#goToCowork();
				this.#notify(getMessage('BICONNECTOR_AI_PRESETS_COWORK_OPENING'));
				return;
			}
			const body = main_core.Tag.render`<div class="biconnector-ai-presets-dialog__body"></div>`;
			main_core.Dom.append(ui_system_typography.Headline.render(getMessage('BICONNECTOR_AI_PRESETS_COWORK_CONNECT_TITLE'), {
				size: 'md',
				tag: 'h2',
				className: 'biconnector-ai-presets-dialog__title'
			}), body);
			main_core.Dom.append(ui_system_typography.Text.render(getMessage('BICONNECTOR_AI_PRESETS_COWORK_CONNECT_TEXT'), {
				size: 'md',
				tag: 'p',
				className: 'biconnector-ai-presets-dialog__text'
			}), body);
			const content = main_core.Tag.render`
			<div class="biconnector-ai-presets-dialog --cowork" data-testid="ai-presets-cowork-connect">
				<img class="biconnector-ai-presets-dialog__plate" src="${encodeURI(this.#coworkArt)}" alt="">
				${body}
			</div>
		`;
			this.#showDialog('', content, [this.#createButton(getMessage('BICONNECTOR_AI_PRESETS_COWORK_CONNECT_ACTION'), ui_buttons.AirButtonStyle.FILLED, () => {
				this.#dialog?.hide();
				this.#goToCowork();
			}), this.#createButton(getMessage('BICONNECTOR_AI_PRESETS_CANCEL'), ui_buttons.AirButtonStyle.PLAIN, () => {
				this.#dialog?.hide();
			})], COWORK_DIALOG_WIDTH);
		}
		#goToCowork() {
			window.open(this.#cowork.url, '_blank', 'noopener');
		}
		#showCoworkPrompt(preset) {
			const isConnected = this.#cowork.state === CoworkState.Ready;
			const openButton = this.#createButton(getMessage(isConnected ? 'BICONNECTOR_AI_PRESETS_COWORK_OPEN' : 'BICONNECTOR_AI_PRESETS_COWORK_PROMPT_CONNECT'), ui_buttons.AirButtonStyle.PLAIN, () => {
				this.#dialog?.hide();
				this.#goToCowork();
			});
			this.#showPromptDialog({
				title: getMessage('BICONNECTOR_AI_PRESETS_COWORK_PROMPT_TITLE'),
				text: getMessage('BICONNECTOR_AI_PRESETS_COWORK_PROMPT_TEXT', {
					'#SCENARIO#': preset.title
				}),
				prompt: preset.prompt,
				hint: isConnected ? '' : getMessage('BICONNECTOR_AI_PRESETS_COWORK_PROMPT_CONNECT_HINT'),
				testId: 'ai-presets-cowork-prompt',
				button: openButton
			});
		}
		#showExternalPrompt(preset, anchor) {
			const connectButton = this.#createButton(getMessage('BICONNECTOR_AI_PRESETS_EXTERNAL_CONNECT'), ui_buttons.AirButtonStyle.PLAIN, () => {
				this.#dialog?.hide();
				void this.#openConnection(anchor);
			});
			connectButton.setDataSet({
				testid: 'ai-presets-external-connect'
			});
			this.#showPromptDialog({
				title: getMessage('BICONNECTOR_AI_PRESETS_EXTERNAL_TITLE'),
				text: preset === null ? getMessage('BICONNECTOR_AI_PRESETS_EXTERNAL_GENERAL_TEXT') : getMessage('BICONNECTOR_AI_PRESETS_EXTERNAL_TEXT', {
					'#SCENARIO#': preset.title
				}),
				prompt: preset === null ? getMessage('BICONNECTOR_AI_PRESETS_EXTERNAL_GENERAL_PROMPT') : preset.prompt,
				hint: getMessage('BICONNECTOR_AI_PRESETS_EXTERNAL_CONNECT_HINT'),
				testId: 'ai-presets-external',
				button: connectButton
			});
		}
		#showPromptDialog(options) {
			const {
				title,
				text,
				prompt,
				hint,
				testId,
				button
			} = options;
			const promptNode = main_core.Tag.render`
			<div
				class="biconnector-ai-presets-terminal__body ui-text --md"
				role="region"
				aria-label="${getMessage('BICONNECTOR_AI_PRESETS_EXTERNAL_TERMINAL')}"
				tabindex="0"
			></div>
		`;
			promptNode.textContent = prompt;
			const copyIcon = main_core.Tag.render`<span class="ui-icon-set --${ui_iconSet_api_core.Outline.COPY}" aria-hidden="true"></span>`;
			const copyIconButton = main_core.Tag.render`
			<button
				type="button"
				class="biconnector-ai-presets-terminal__copy"
				aria-label="${getMessage('BICONNECTOR_AI_PRESETS_EXTERNAL_COPY')}"
				data-testid="${`${testId}-copy-icon`}"
			>${copyIcon}</button>
		`;
			const content = main_core.Tag.render`
			<div class="biconnector-ai-presets-dialog" data-testid="${testId}">
				<div class="biconnector-ai-presets-terminal">
					${promptNode}
					${copyIconButton}
				</div>
			</div>
		`;
			main_core.Dom.prepend(ui_system_typography.Text.render(text, {
				size: 'md',
				tag: 'p',
				className: 'biconnector-ai-presets-dialog__text'
			}), content);
			if (main_core.Type.isStringFilled(hint)) {
				main_core.Dom.append(ui_system_typography.Text.render(hint, {
					size: 'xs',
					tag: 'p',
					className: 'biconnector-ai-presets-dialog__hint'
				}), content);
			}
			const announcer = main_core.Tag.render`<span class="biconnector-ai-presets-dialog__sr" role="status"></span>`;
			main_core.Dom.append(announcer, content);
			const copyPrompt = async () => {
				if (!(await this.#copy(prompt))) {
					this.#notify(getMessage('BICONNECTOR_AI_PRESETS_COPY_FAILED'));
					return;
				}
				copyButton.setText(getMessage('BICONNECTOR_AI_PRESETS_EXTERNAL_COPIED'));
				copyButton.setIcon(ui_iconSet_api_core.Outline.CHECK_M);
				main_core.Dom.removeClass(copyIcon, `--${ui_iconSet_api_core.Outline.COPY}`);
				main_core.Dom.addClass(copyIcon, `--${ui_iconSet_api_core.Outline.CHECK_M}`);
				announcer.textContent = getMessage('BICONNECTOR_AI_PRESETS_EXTERNAL_COPIED');
				setTimeout(() => {
					copyButton.setText(getMessage('BICONNECTOR_AI_PRESETS_EXTERNAL_COPY'));
					copyButton.setIcon(ui_iconSet_api_core.Outline.COPY);
					main_core.Dom.removeClass(copyIcon, `--${ui_iconSet_api_core.Outline.CHECK_M}`);
					main_core.Dom.addClass(copyIcon, `--${ui_iconSet_api_core.Outline.COPY}`);
					announcer.textContent = '';
				}, COPIED_MS);
			};
			main_core.Event.bind(copyIconButton, 'click', () => {
				void copyPrompt();
			});
			const copyButton = this.#createButton(getMessage('BICONNECTOR_AI_PRESETS_EXTERNAL_COPY'), ui_buttons.AirButtonStyle.FILLED, () => {
				void copyPrompt();
			});
			copyButton.setIcon(ui_iconSet_api_core.Outline.COPY);
			copyButton.setDataSet({
				testid: `${testId}-copy`
			});
			this.#showDialog(title, content, [copyButton, button]);
		}
		async #openConnection(anchor) {
			try {
				if (this.#connection === null) {
					const module = await main_core.Runtime.loadExtension(CONNECTION_EXTENSION);
					this.#connection = new module.AiAgentConnection({
						anchor,
						centered: true
					});
				}
				this.#connection.show();
			} catch {
				this.#notify(getMessage('BICONNECTOR_AI_PRESETS_EXTERNAL_CONNECT_FAILED'));
			}
		}
		#showDialog(title, content, buttons, width = DIALOG_WIDTH) {
			this.#dialog?.hide();
			this.#dialog = new ui_system_dialog.Dialog({
				title,
				content,
				width,
				hasCloseButton: true,
				hasOverlay: true,
				closeByEsc: true,
				closeByClickOutside: true,
				leftButtons: buttons
			});
			this.#dialog.show();
		}
		#createButton(text, style, onClick) {
			const options = {
				text,
				style,
				size: ui_buttons.ButtonSize.MEDIUM,
				useAirDesign: true,
				onclick: () => {
					onClick();
					return {};
				}
			};
			return new ui_buttons.Button(options);
		}
		async #copy(text) {
			if (navigator.clipboard) {
				try {
					await navigator.clipboard.writeText(text);
					return true;
				} catch {
				}
			}
			const clipboard = main_core.Reflection.getClass('BX.clipboard');
			return main_core.Type.isFunction(clipboard?.copy) && clipboard.copy(text) === true;
		}
		#notify(text, title) {
			const content = main_core.Tag.render`<div></div>`;
			if (main_core.Type.isStringFilled(title)) {
				main_core.Dom.append(ui_system_typography.Text.render(title, {
					size: 'md',
					accent: true,
					tag: 'div'
				}), content);
			}
			main_core.Dom.append(ui_system_typography.Text.render(text, {
				size: 'md',
				tag: 'div'
			}), content);
			ui_notification.Center.notify({
				content,
				position: 'top-right',
				autoHideDelay: 4000,
				useAirDesign: true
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
			if (params?.keepLabels !== true) {
				main_core.Dom.style(slider.getLabelsContainer(), 'top', `${LABELS_TOP}px`);
			}
			return true;
		}
	}

	exports.AiAgentsPresets = AiAgentsPresets;
	exports.AiAgentsSection = AiAgentsSection;
	exports.AiAgentsSliderFrame = AiAgentsSliderFrame;
	exports.Availability = Availability;
	exports.CoworkState = CoworkState;
	exports.LaunchState = LaunchState;
	exports.PanelOutcome = PanelOutcome;
	exports.RightPanel = RightPanel;
	exports.StatusAction = StatusAction;
	exports.resolveSurface = resolveSurface;

})(this.BX.BIConnector = this.BX.BIConnector || {}, BX, BX.UI, BX.UI.Notification, BX.BIConnector, BX, BX.UI, BX.UI.IconSet, BX.UI.System, BX.UI.System.Tooltip, BX.UI.System.Typography);
//# sourceMappingURL=ai-agents-section.bundle.js.map
