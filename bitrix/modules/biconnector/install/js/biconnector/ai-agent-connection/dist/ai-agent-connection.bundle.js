/* eslint-disable */
this.BX = this.BX || {};
(function (exports, main_core, ui_a11y, biconnector_aiAgentConnectionStatus, ui_buttons, ui_iconSet_api_core, ui_iconSet_outline, ui_iconSet_solid, ui_system_alert, ui_system_chip, ui_system_input, ui_system_skeleton, ui_system_typography, ui_system_popover, ui_infoHelper, ui_system_dialog, biconnector_dialogA11y, biconnector_errorMessage) {
	'use strict';

	const ConnectionAction = Object.freeze({
		GetState: 'biconnector.mcpconnection.getState',
		Issue: 'biconnector.mcpconnection.issue',
		Reissue: 'biconnector.mcpconnection.reissue'
	});
	const ConnectionOutcome = Object.freeze({
		Issued: 'issued',
		Exists: 'exists'
	});
	const RefusalBranch = Object.freeze({
		AuthRequired: 'BI_MCP_AUTH_REQUIRED',
		PortalDisabled: 'BI_MCP_PORTAL_DISABLED',
		AdminDisabled: 'BI_MCP_ADMIN_DISABLED',
		SubscriptionRequired: 'BI_MCP_SUBSCRIPTION_REQUIRED',
		NotEmployee: 'BI_MCP_NOT_EMPLOYEE',
		ScopesDisabled: 'BI_MCP_SCOPES_DISABLED',
		NotCreator: 'BI_MCP_NOT_CREATOR',
		ConstructorDisabled: 'BI_MCP_CONSTRUCTOR_DISABLED',
		ModuleUnavailable: 'BI_MCP_MODULE_UNAVAILABLE',
		UnsupportedDatabase: 'BI_MCP_UNSUPPORTED_DATABASE',
		IssueFailed: 'BI_MCP_ISSUE_FAILED',
		Unavailable: 'BI_MCP_UNAVAILABLE',
		ServerUrlMissing: 'BI_MCP_SERVER_URL_MISSING'
	});
	const NETWORK_ERROR_CODE = 'NETWORK_ERROR';
	const AUTH_REQUIRED_ERROR_CODE = 'invalid_authentication';
	const RefusalForm = Object.freeze({
		Gateway: 'GATEWAY',
		Adapter: 'ADAPTER',
		Core: 'CORE'
	});
	const PopupState = Object.freeze({
		AwaitState: 'AWAIT_STATE',
		OperationsBeforeIssue: 'OPERATIONS_BEFORE_ISSUE',
		AwaitIssue: 'AWAIT_ISSUE',
		AwaitReissue: 'AWAIT_REISSUE',
		CommandIssued: 'COMMAND_ISSUED',
		ConnectionExists: 'CONNECTION_EXISTS',
		ActiveConnection: 'ACTIVE_CONNECTION',
		GatewayRefusal: 'GATEWAY_REFUSAL',
		AdapterRefusal: 'ADAPTER_REFUSAL',
		TechnicalRefusal: 'TECHNICAL_REFUSAL',
		PreviousConnectionInDoubt: 'PREVIOUS_CONNECTION_IN_DOUBT',
		UnknownResult: 'UNKNOWN_RESULT'
	});
	const RefusalTextSource = Object.freeze({
		Server: 'SERVER',
		Own: 'OWN'
	});

	const BLOCK_CLASS = 'biconnector-agent-connection';
	const TITLE_KEY = 'BICONNECTOR_AGENT_CONNECTION_TITLE';
	const CLOSE_KEY = 'BICONNECTOR_AGENT_CONNECTION_CLOSE';
	const TestId = Object.freeze({
		Popup: 'biconnector-agent-connection-popup',
		Promo: 'biconnector-agent-connection-promo',
		Benefits: 'biconnector-agent-connection-benefits',
		Step: 'biconnector-agent-connection-step',
		ReissuedWarning: 'biconnector-agent-connection-reissued-warning',
		Body: 'biconnector-agent-connection-body',
		CommandSecretWarning: 'biconnector-agent-connection-command-secret-warning',
		TerminalHint: 'biconnector-agent-connection-terminal-hint',
		CommandField: 'biconnector-agent-connection-command-field',
		Command: 'biconnector-agent-connection-command',
		Status: 'biconnector-agent-connection-status',
		ExpiresAt: 'biconnector-agent-connection-expires-at',
		IssueButton: 'biconnector-agent-connection-issue-btn',
		ReissueButton: 'biconnector-agent-connection-reissue-btn',
		RetryButton: 'biconnector-agent-connection-retry-btn',
		Close: 'biconnector-agent-connection-close'
	});
	const READING_BARS = [[240, 12], [300, 12], [180, 12]];
	const READING_BAR_RADIUS = 4;
	const GPT_ICON_GRADIENT = ['linear-gradient(263.02deg,', 'var(--ui-color-design-filled-bitrix-gpt-bg-gradient-5) 2.92%,', 'var(--ui-color-design-filled-bitrix-gpt-bg-gradient-4) 25.99%,', 'var(--ui-color-design-filled-bitrix-gpt-bg-gradient-3) 49.07%,', 'var(--ui-color-design-filled-bitrix-gpt-bg-gradient-2) 76.77%,', 'var(--ui-color-design-filled-bitrix-gpt-bg-gradient-1) 86%)'].join(' ');
	const WATERMARK_GRADIENT = ['linear-gradient(135deg,', 'var(--ui-color-accent-soft-blue-2) 0%,', 'var(--ui-color-accent-soft-violet-2) 50%,', 'var(--ui-color-accent-soft-red-2) 100%)'].join(' ');
	const BENEFIT_KEYS = ['BICONNECTOR_AGENT_CONNECTION_BENEFIT_BUILD', 'BICONNECTOR_AGENT_CONNECTION_BENEFIT_EXPLAIN', 'BICONNECTOR_AGENT_CONNECTION_BENEFIT_ANOMALIES'];
	const COMMAND_CHARS_PER_ROW = 48;
	const COMMAND_MAX_ROWS = 20;
	const SECRET_MARKUP = /^(.*?)\[secret\](.*?)\[\/secret\](.*)$/su;
	const getMessage$1 = (key, replacements = null) => {
		return main_core.Loc.getMessage(key, replacements) ?? '';
	};
	const compact = nodes => {
		return nodes.filter(node => node !== null);
	};
	const markTestId = (node, testId) => {
		if (testId !== null) {
			main_core.Dom.attr(node, 'data-testid', testId);
		}
		return node;
	};
	const renderIcon = (icon, size, color) => {
		const node = new ui_iconSet_api_core.Icon({
			icon,
			size,
			color
		}).render();
		main_core.Dom.attr(node, 'aria-hidden', 'true');
		return node;
	};
	const renderNotice = (key, design, testId = null) => {
		return markTestId(new ui_system_alert.Alert({
			design,
			content: getMessage$1(key)
		}).render(), testId);
	};
	const renderNote = (key, testId = null, replacements = null) => {
		return markTestId(ui_system_typography.Text.render(getMessage$1(key, replacements), {
			size: 'xs',
			tag: 'div',
			className: `${BLOCK_CLASS}__note`
		}), testId);
	};
	const getConnectedStatus = expiresAt => {
		const date = biconnector_aiAgentConnectionStatus.formatValidity(expiresAt);
		if (!main_core.Type.isStringFilled(date)) {
			return {
				text: getMessage$1('BICONNECTOR_AGENT_CONNECTION_STATUS_CONNECTED_SHORT'),
				connected: true,
				testId: null
			};
		}
		return {
			text: getMessage$1('BICONNECTOR_AGENT_CONNECTION_STATUS_ACCESS_UNTIL', {
				'#DATE#': date
			}),
			connected: true,
			testId: TestId.ExpiresAt
		};
	};
	const getPromoStatus = view => {
		switch (view.state) {
			case PopupState.OperationsBeforeIssue:
			case PopupState.AwaitIssue:
				return {
					text: getMessage$1('BICONNECTOR_AGENT_CONNECTION_STATUS_NOT_CONNECTED'),
					connected: false,
					testId: null
				};
			case PopupState.CommandIssued:
				return getConnectedStatus(view.expiresAt);
			case PopupState.ConnectionExists:
			case PopupState.ActiveConnection:
				return getConnectedStatus(view.connection.expiresAt);
			case PopupState.AwaitReissue:
				return view.connection === null ? null : getConnectedStatus(view.connection.expiresAt);
			default:
				return null;
		}
	};
	const renderStatus = status => {
		const chip = new ui_system_chip.Chip({
			design: status.connected ? ui_system_chip.ChipDesign.FilledSuccess : ui_system_chip.ChipDesign.Outline,
			size: ui_system_chip.ChipSize.Sm,
			text: status.text,
			rounded: true
		}).render();
		main_core.Dom.attr(chip, 'tabindex', null);
		return main_core.Tag.render`
		<div class="${BLOCK_CLASS}__status" data-testid="${TestId.Status}">
			${markTestId(chip, status.testId)}
		</div>
	`;
	};
	const renderPromo = status => {
		const content = main_core.Tag.render`
		<div class="${BLOCK_CLASS}__promo-content">
			<div class="${BLOCK_CLASS}__kicker">
				${renderIcon(ui_iconSet_api_core.Solid.AI_STARS, 18, GPT_ICON_GRADIENT)}
				${ui_system_typography.Text.render(getMessage$1('BICONNECTOR_AGENT_CONNECTION_PROMO_KICKER'), {
		size: '2xs',
		tag: 'div',
		className: `${BLOCK_CLASS}__kicker-text`
	})}
			</div>
			${ui_system_typography.Headline.render(getMessage$1('BICONNECTOR_AGENT_CONNECTION_PROMO_TITLE'), {
		size: 'sm',
		tag: 'div'
	})}
			${ui_system_typography.Text.render(getMessage$1('BICONNECTOR_AGENT_CONNECTION_PROMO_DESCRIPTION'), {
		size: 'sm',
		tag: 'div',
		className: `${BLOCK_CLASS}__promo-text`
	})}
		</div>
	`;
		if (status !== null) {
			main_core.Dom.append(renderStatus(status), content);
		}
		return markTestId(main_core.Tag.render`
			<div class="${BLOCK_CLASS}__promo">
				${content}
				<span class="${BLOCK_CLASS}__watermark" aria-hidden="true">
					${renderIcon(ui_iconSet_api_core.Outline.EARTH, 196, WATERMARK_GRADIENT)}
				</span>
				<span class="${BLOCK_CLASS}__spark --lower" aria-hidden="true">
					${renderIcon(ui_iconSet_api_core.Solid.AI_STARS, 28, WATERMARK_GRADIENT)}
				</span>
				<span class="${BLOCK_CLASS}__spark --upper" aria-hidden="true">
					${renderIcon(ui_iconSet_api_core.Solid.AI_STARS, 18, WATERMARK_GRADIENT)}
				</span>
			</div>
		`, TestId.Promo);
	};
	const renderBenefit = key => {
		return main_core.Tag.render`
		<li class="${BLOCK_CLASS}__benefit">
			${renderIcon(ui_iconSet_api_core.Solid.CHECK, 20, GPT_ICON_GRADIENT)}
			${ui_system_typography.Text.render(getMessage$1(key), {
		size: 'sm',
		tag: 'div'
	})}
		</li>
	`;
	};
	const renderBenefits = () => {
		return markTestId(main_core.Tag.render`
			<ul class="${BLOCK_CLASS}__benefits">
				${BENEFIT_KEYS.map(key => renderBenefit(key))}
			</ul>
		`, TestId.Benefits);
	};
	const renderAction = (key, onClick, disabled, testId, style, size = ui_buttons.ButtonSize.MEDIUM) => {
		const options = {
			text: getMessage$1(key),
			style,
			size,
			useAirDesign: true,
			disabled,
			dataset: {
				testid: testId
			},
			onclick: () => {
				onClick();
				return {};
			}
		};
		return main_core.Tag.render`
		<div class="${BLOCK_CLASS}__actions">
			${new ui_buttons.Button(options).render()}
		</div>
	`;
	};
	const renderReading = () => {
		return main_core.Tag.render`
		<div class="${BLOCK_CLASS}__reading" aria-busy="true">
			${READING_BARS.map(([width, height]) => {
		return ui_system_skeleton.Line(width, height, READING_BAR_RADIUS);
	})}
		</div>
	`;
	};
	const renderSecretNote = () => {
		const text = getMessage$1('BICONNECTOR_AGENT_CONNECTION_COMMAND_SECRET_NOTE');
		const note = ui_system_typography.Text.render('', {
			size: 'xs',
			tag: 'div',
			className: `${BLOCK_CLASS}__secret-note`
		});
		const parts = SECRET_MARKUP.exec(text);
		if (parts === null) {
			main_core.Dom.adjust(note, {
				text
			});
		} else {
			const accent = main_core.Dom.create('span', {
				props: {
					className: `${BLOCK_CLASS}__secret-accent`
				},
				text: parts[2]
			});
			note.append(parts[1], accent, parts[3]);
		}
		return markTestId(note, TestId.CommandSecretWarning);
	};
	const getCommandRows = command => {
		const rows = command.split('\n').reduce((total, line) => {
			return total + Math.max(1, Math.ceil(line.length / COMMAND_CHARS_PER_ROW));
		}, 0);
		return Math.min(rows + 1, COMMAND_MAX_ROWS);
	};
	const announceCopy = button => {
		const activeElement = document.activeElement;
		if (button?.isConnected && (activeElement === null || activeElement === document.body)) {
			button.focus({
				preventScroll: true
			});
		}
		ui_a11y.LiveAnnouncer.announce(getMessage$1('BICONNECTOR_AGENT_CONNECTION_COPIED_ARIA'), 'polite', {
			preserveDuplicates: true
		});
	};
	const renderCommandField = command => {
		const options = {
			readonly: true,
			copyable: true,
			stretched: true,
			rowsQuantity: getCommandRows(command),
			resize: 'none',
			design: ui_system_input.InputDesign.Primary,
			ariaLabel: getMessage$1('BICONNECTOR_AGENT_CONNECTION_STEP_RUN_COMMAND_TITLE'),
			onCopy: event => {
				const button = event.currentTarget instanceof HTMLElement ? event.currentTarget : null;
				announceCopy(button);
			}
		};
		const input = new ui_system_input.Input(options);
		const field = input.render();
		input.setValue(command);
		const area = field.querySelector('textarea');
		if (area !== null) {
			main_core.Dom.attr(area, 'data-testid', TestId.Command);
		}
		return markTestId(field, TestId.CommandField);
	};
	const fitCommandField = root => {
		const area = root.querySelector(`textarea[data-testid="${TestId.Command}"]`);
		if (!(area instanceof HTMLTextAreaElement) || !area.isConnected) {
			return;
		}
		while (area.scrollHeight > area.clientHeight && area.rows < COMMAND_MAX_ROWS) {
			area.rows += 1;
		}
	};
	const renderStep = (number, content) => {
		return markTestId(main_core.Tag.render`
			<div class="${BLOCK_CLASS}__step">
				<div class="${BLOCK_CLASS}__step-number" aria-hidden="true">
					${ui_system_typography.Text.render(number, {
		size: 'xs',
		tag: 'span'
	})}
				</div>
				<div class="${BLOCK_CLASS}__step-content">${content}</div>
			</div>
		`, TestId.Step);
	};
	const renderStepTitle = (key, testId = null) => {
		return markTestId(ui_system_typography.Text.render(getMessage$1(key), {
			size: 'sm',
			tag: 'div',
			className: `${BLOCK_CLASS}__step-title`
		}), testId);
	};
	const renderStepText = key => {
		return ui_system_typography.Text.render(getMessage$1(key), {
			size: 'xs',
			tag: 'div',
			className: `${BLOCK_CLASS}__step-text`
		});
	};
	const renderCommand = (command, reissued, handlers) => {
		return compact([reissued ? renderNotice('BICONNECTOR_AGENT_CONNECTION_REISSUED_WARNING', ui_system_alert.AlertDesign.tintedWarning, TestId.ReissuedWarning) : null, renderStep('1', [renderStepTitle('BICONNECTOR_AGENT_CONNECTION_STEP_RUN_COMMAND_TITLE', TestId.TerminalHint), renderSecretNote(), renderCommandField(command), renderStepText('BICONNECTOR_AGENT_CONNECTION_STEP_COPY_RESULT')]), renderStep('2', [renderStepTitle('BICONNECTOR_AGENT_CONNECTION_STEP_PROMPT_TITLE'), renderStepText('BICONNECTOR_AGENT_CONNECTION_STEP_PROMPT_TEXT')]), renderAction('BICONNECTOR_AGENT_CONNECTION_BTN_REGENERATE', handlers.onReissue, false, TestId.ReissueButton, ui_buttons.AirButtonStyle.OUTLINE_ACCENT_2, ui_buttons.ButtonSize.SMALL)]);
	};
	const renderConnected = (handlers, pending) => {
		return [renderNote('BICONNECTOR_AGENT_CONNECTION_HINT_COMMAND_SHOWN_ONCE'), renderAction('BICONNECTOR_AGENT_CONNECTION_BTN_REGENERATE', handlers.onReissue, pending, TestId.ReissueButton, ui_buttons.AirButtonStyle.OUTLINE_ACCENT_2, ui_buttons.ButtonSize.SMALL)];
	};
	const renderRefusalText = text => {
		const content = ui_system_typography.Text.render('', {
			size: 'sm',
			tag: 'div'
		});
		if (text.source === RefusalTextSource.Server) {
			main_core.Dom.adjust(content, {
				html: text.value
			});
		} else {
			main_core.Dom.adjust(content, {
				text: text.value
			});
		}
		return new ui_system_alert.Alert({
			design: ui_system_alert.AlertDesign.tintedAlert,
			content
		}).render();
	};
	const renderRefusal = (refusal, handlers) => {
		return compact([refusal.text === null ? null : renderRefusalText(refusal.text), refusal.canRetry ? renderAction('BICONNECTOR_AGENT_CONNECTION_BTN_RETRY', handlers.onRetry, false, TestId.RetryButton, ui_buttons.AirButtonStyle.FILLED) : null]);
	};
	const renderUnknownResult = (refusal, handlers, pending) => {
		const addition = refusal?.text ?? null;
		return compact([renderNotice('BICONNECTOR_AGENT_CONNECTION_UNKNOWN_RESULT_ACCESS', ui_system_alert.AlertDesign.tintedWarning), addition === null ? null : renderRefusalText(addition), renderAction('BICONNECTOR_AGENT_CONNECTION_BTN_REGENERATE', handlers.onReissue, pending, TestId.ReissueButton, ui_buttons.AirButtonStyle.OUTLINE_ACCENT_2, ui_buttons.ButtonSize.SMALL)]);
	};
	const renderBeforeIssue = (handlers, pending) => {
		return [renderBenefits(), renderAction('BICONNECTOR_AGENT_CONNECTION_BTN_CONNECT', handlers.onIssue, pending, TestId.IssueButton, ui_buttons.AirButtonStyle.FILLED_BITRIX_GPT, ui_buttons.ButtonSize.LARGE)];
	};
	const renderBody = (view, handlers) => {
		switch (view.state) {
			case PopupState.AwaitState:
				return [renderReading()];
			case PopupState.OperationsBeforeIssue:
				return renderBeforeIssue(handlers, false);
			case PopupState.AwaitIssue:
				return renderBeforeIssue(handlers, true);
			case PopupState.CommandIssued:
				return renderCommand(view.command, view.reissued, handlers);
			case PopupState.ConnectionExists:
			case PopupState.ActiveConnection:
				return renderConnected(handlers, false);
			case PopupState.AwaitReissue:
				return view.connection === null ? renderUnknownResult(null, handlers, true) : renderConnected(handlers, true);
			case PopupState.GatewayRefusal:
			case PopupState.AdapterRefusal:
			case PopupState.TechnicalRefusal:
			case PopupState.PreviousConnectionInDoubt:
				return renderRefusal(view.refusal, handlers);
			default:
				return renderUnknownResult(view.refusal, handlers, false);
		}
	};
	const renderPopup = (view, handlers) => {
		return main_core.Tag.render`
		<div class="${BLOCK_CLASS}__content">
			${renderPromo(getPromoStatus(view))}
			<div class="${BLOCK_CLASS}__body" data-testid="${TestId.Body}">${renderBody(view, handlers)}</div>
		</div>
	`;
	};
	class PopupView {
		#bubble = main_core.Tag.render`<div class="${BLOCK_CLASS}" data-testid="${TestId.Popup}"></div>`;
		#handlers;
		#state = null;
		#closeButton = null;
		constructor(handlers) {
			this.#handlers = handlers;
			main_core.Dom.attr(this.#bubble, {
				role: 'dialog',
				'aria-label': getMessage$1(TITLE_KEY)
			});
			const onClose = handlers.onClose;
			if (main_core.Type.isFunction(onClose)) {
				this.#closeButton = main_core.Tag.render`
				<button
					type="button"
					class="${BLOCK_CLASS}__close"
					aria-label="${getMessage$1(CLOSE_KEY)}"
					data-testid="${TestId.Close}"
				>${renderIcon(ui_iconSet_api_core.Outline.CROSS_L, 24, 'var(--ui-color-base-4)')}</button>
			`;
				main_core.Event.bind(this.#closeButton, 'click', () => onClose());
				main_core.Dom.addClass(this.#bubble, '--with-close');
			}
		}
		setClosable(closable) {
			if (this.#closeButton !== null) {
				this.#closeButton.hidden = !closable;
			}
		}
		getBubble() {
			return this.#bubble;
		}
		setState(view) {
			if (view === this.#state) {
				return;
			}
			this.#state = view;
			main_core.Dom.clean(this.#bubble);
			main_core.Dom.append(renderPopup(view, this.#handlers), this.#bubble);
			if (this.#closeButton !== null) {
				main_core.Dom.append(this.#closeButton, this.#bubble);
			}
			fitCommandField(this.#bubble);
		}
		clear() {
			this.#state = null;
			main_core.Dom.clean(this.#bubble);
		}
	}

	const FOCUS_SETTLE_MS = 0;
	const FRAME_TAG = 'IFRAME';
	const OVERLAY_CLASS = 'biconnector-agent-connection-overlay';
	const isOnScreen = element => {
		return element !== null && element.isConnected && element.getClientRects().length > 0;
	};
	const layerZIndex = node => {
		for (let element = node; element !== null; element = element.parentElement) {
			const component = main_core.ZIndexManager.getComponent(element);
			if (component) {
				return component.getZIndex();
			}
		}
		return null;
	};
	const getHostDocument = () => {
		if (window === top) {
			return null;
		}
		try {
			const hostDocument = top?.document ?? null;
			return hostDocument === document ? null : hostDocument;
		} catch {
			return null;
		}
	};
	class Surface {
		#popover;
		#anchor;
		#bubble;
		#focusTrap;
		#closable = true;
		#hostDocument = null;
		#shouldApplyInitialFocus = false;
		#centered;
		#overlay = null;
		constructor(options) {
			this.#anchor = options.anchor;
			this.#bubble = options.bubble;
			this.#centered = options.centered === true;
			this.#focusTrap = new ui_a11y.FocusTrap(options.bubble, {
				initialFocus: ['first-tabbable', 'container'],
				restoreFocus: () => {
					return isOnScreen(this.#anchor) ? this.#anchor : null;
				},
				preventScroll: true
			});
			this.#popover = new ui_system_popover.Popover({
				content: options.bubble,
				target: this.#centered ? null : options.anchor,
				designContext: ui_system_popover.PopoverDesignContext.ContentLight,
				positioning: this.#centered ? {
					alignment: ui_system_popover.PopoverAlignment.Center,
					constrainSize: true
				} : {
					position: ui_system_popover.PopoverPosition.Bottom,
					alignment: ui_system_popover.PopoverAlignment.End,
					offset: 8,
					constrainSize: true
				},
				events: {
					onShow: () => {
						this.#showOverlay();
						this.#watchOutside();
					},
					onStateChange: this.#handlePopoverStateChange,
					onHide: () => {
						this.#hideOverlay();
						this.#unwatchOutside();
						options.onClose();
					}
				}
			});
		}
		show() {
			this.#popover.show();
		}
		isShown() {
			return this.#popover.isShown();
		}
		setAnchor(anchor) {
			if (this.#anchor === anchor) {
				return;
			}
			this.#anchor = anchor;
			if (!this.#centered) {
				this.#popover.setTarget(anchor);
			}
		}
		focusContent() {
			const activeElement = document.activeElement;
			if (activeElement !== this.#bubble && this.#bubble.contains(activeElement)) {
				return;
			}
			if (this.#focusTrap.focusFirst() === null) {
				this.#focusTrap.focusContainer();
			}
		}
		close() {
			if (this.#closable && this.#popover.isShown()) {
				this.#popover.hide();
			}
		}
		setClosable(closable) {
			this.#closable = closable;
			this.#popover.setCloseByClickOutside(closable);
			this.#popover.setCloseByEsc(closable);
		}
		destroy() {
			this.#hideOverlay();
			this.#popover.destroy();
			this.#focusTrap.destroy();
		}
		#showOverlay() {
			if (!this.#centered || this.#overlay !== null) {
				return;
			}
			this.#overlay = main_core.Tag.render`<div class="${OVERLAY_CLASS}" aria-hidden="true"></div>`;
			main_core.Dom.append(this.#overlay, this.#bubble.ownerDocument.body);
		}
		#hideOverlay() {
			main_core.Dom.remove(this.#overlay);
			this.#overlay = null;
		}
		#watchOutside() {
			this.#shouldApplyInitialFocus = true;
			this.#focusTrap.activate({
				initialFocus: false
			});
			this.#applyInitialFocusWhenReady();
			this.#hostDocument = getHostDocument();
			if (this.#hostDocument !== null) {
				main_core.Event.bind(this.#hostDocument, 'mousedown', this.#handleHostPress, {
					capture: true
				});
			}
			main_core.Event.bind(window, 'blur', this.#handleWindowBlur);
		}
		#unwatchOutside() {
			this.#shouldApplyInitialFocus = false;
			this.#focusTrap.deactivate();
			if (this.#hostDocument !== null) {
				main_core.Event.unbind(this.#hostDocument, 'mousedown', this.#handleHostPress, {
					capture: true
				});
				this.#hostDocument = null;
			}
			main_core.Event.unbind(window, 'blur', this.#handleWindowBlur);
		}
		#handlePopoverStateChange = event => {
			const {
				state
			} = event.getData();
			this.#applyInitialFocusWhenReady(state.positioned);
		};
		#applyInitialFocusWhenReady(positioned = this.#popover.getState().positioned) {
			if (!this.#shouldApplyInitialFocus || !positioned) {
				return;
			}
			this.#shouldApplyInitialFocus = false;
			this.#focusTrap.applyInitialFocus();
		}
		#handleHostPress = event => {
			const target = event.target;
			if (!main_core.Type.isElementNode(target) || this.#bubble.contains(target) || this.#anchor.contains(target)) {
				return;
			}
			this.#closeFromOutside();
		};
		#handleWindowBlur = () => {
			setTimeout(() => {
				if (document.activeElement?.tagName === FRAME_TAG) {
					this.#closeFromOutside();
				}
			}, FOCUS_SETTLE_MS);
		};
		#closeFromOutside() {
			if (!this.#closable || !this.#popover.isShown() || this.#hasWindowAbove()) {
				return;
			}
			this.#popover.hide();
		}
		#hasWindowAbove() {
			const ownZIndex = layerZIndex(this.#bubble);
			const stack = main_core.ZIndexManager.getStack(document.body);
			if (ownZIndex === null || !stack) {
				return false;
			}
			return stack.getComponents().some(component => {
				return component.getZIndex() > ownZIndex && isOnScreen(component.getElement());
			});
		}
	}

	const REQUEST_TIMEOUT_SECONDS = 30;
	const buildNetworkErrorResponse = () => {
		return {
			status: 'error',
			data: null,
			errors: [{
				code: NETWORK_ERROR_CODE,
				message: 'Network error'
			}]
		};
	};
	const isConnectionResponse = value => {
		return main_core.Type.isPlainObject(value) && main_core.Type.isArray(value.errors);
	};
	class ConnectionService {
		getState() {
			return this.#run(ConnectionAction.GetState);
		}
		issue() {
			return this.#run(ConnectionAction.Issue);
		}
		reissue() {
			return this.#run(ConnectionAction.Reissue);
		}
		async #run(action) {
			try {
				return await main_core.ajax.runAction(action, {
					data: {},
					timeout: REQUEST_TIMEOUT_SECONDS
				});
			} catch (rejection) {
				return isConnectionResponse(rejection) ? rejection : buildNetworkErrorResponse();
			}
		}
	}
	const connectionService = new ConnectionService();

	const readLimitCode = customData => {
		if (!main_core.Type.isPlainObject(customData) || !main_core.Type.isStringFilled(customData.limitCode)) {
			return null;
		}
		return customData.limitCode;
	};
	const classifyRefusal = response => {
		const error = response.errors.at(0);
		if (!error) {
			return null;
		}
		if (error.code === NETWORK_ERROR_CODE) {
			return {
				form: RefusalForm.Core,
				noServerVerdict: true,
				humanText: null
			};
		}
		if (error.code === AUTH_REQUIRED_ERROR_CODE) {
			return {
				form: RefusalForm.Core,
				authRequired: true,
				humanText: null
			};
		}
		if ('branch' in error) {
			return {
				form: RefusalForm.Adapter,
				branch: error.code,
				retryable: error.retryable === true,
				previousConnectionMayBeLost: error.previousConnectionMayBeLost === true,
				humanText: biconnector_errorMessage.getUserFacingErrorHtml(error)
			};
		}
		if (error.userFacing === true) {
			return {
				form: RefusalForm.Gateway,
				code: error.code,
				limitCode: readLimitCode(error.customData),
				humanText: biconnector_errorMessage.getUserFacingErrorHtml(error)
			};
		}
		return {
			form: RefusalForm.Core,
			code: error.code,
			humanText: null
		};
	};

	const ChangingOperation = Object.freeze({
		Issue: 'ISSUE',
		Reissue: 'REISSUE'
	});

	const getRefusalState = refusal => {
		if (refusal.previousConnectionMayBeLost === true) {
			return PopupState.PreviousConnectionInDoubt;
		}
		if (refusal.form === RefusalForm.Gateway) {
			return PopupState.GatewayRefusal;
		}
		if (refusal.form === RefusalForm.Adapter) {
			return PopupState.AdapterRefusal;
		}
		return PopupState.TechnicalRefusal;
	};
	const getPopupState = signals => {
		const {
			response,
			pending,
			pendingOperation,
			stateReading,
			command,
			refusal,
			unknownResult
		} = signals;
		if (pending) {
			return pendingOperation === ChangingOperation.Issue ? PopupState.AwaitIssue : PopupState.AwaitReissue;
		}
		if (unknownResult) {
			return PopupState.UnknownResult;
		}
		if (refusal !== null) {
			return getRefusalState(refusal);
		}
		if (stateReading) {
			return PopupState.AwaitState;
		}
		if (command !== null) {
			return PopupState.CommandIssued;
		}
		if (response?.outcome === ConnectionOutcome.Exists) {
			return PopupState.ConnectionExists;
		}
		if (response?.hasConnection === true) {
			return PopupState.ActiveConnection;
		}
		return PopupState.OperationsBeforeIssue;
	};

	const getMessage = key => main_core.Loc.getMessage(key) ?? '';
	const CONFIRM_TEST_ID = 'biconnector-agent-connection-reissue-confirm-btn';
	const CONFIRM_CANCEL_TEST_ID = 'biconnector-agent-connection-reissue-cancel-btn';
	const CONFIRM_WIDTH = 500;
	const POPUP_SELECTOR = '[data-testid="biconnector-agent-connection-popup"]';
	const getPopupFocusTarget = popup => {
		if (popup === null || !popup.isConnected) {
			return null;
		}
		return ui_a11y.FocusNavigator.getFirst(popup) ?? popup;
	};
	const readOutcome = value => {
		return value === ConnectionOutcome.Issued || value === ConnectionOutcome.Exists ? value : undefined;
	};
	const readText = value => main_core.Type.isStringFilled(value) ? value : null;
	const openTariffWindow = limitCode => {
		ui_infoHelper.InfoHelper.show(limitCode);
	};
	const getRefusalText = refusal => {
		if (refusal.form !== RefusalForm.Core) {
			return refusal.humanText === null ? null : {
				source: RefusalTextSource.Server,
				value: refusal.humanText
			};
		}
		const key = refusal.authRequired === true ? 'BICONNECTOR_AGENT_CONNECTION_AUTH_REQUIRED' : 'BICONNECTOR_AGENT_CONNECTION_ERROR';
		return {
			source: RefusalTextSource.Own,
			value: getMessage(key)
		};
	};
	const isRetryOffered = (refusal, operation) => {
		if (operation === ChangingOperation.Issue) {
			return refusal.branch === RefusalBranch.IssueFailed;
		}
		return refusal.retryable === true;
	};
	const describeRefusal = (refusal, operation) => {
		return {
			form: refusal.form,
			previousConnectionMayBeLost: refusal.previousConnectionMayBeLost,
			text: getRefusalText(refusal),
			canRetry: operation !== null && isRetryOffered(refusal, operation)
		};
	};
	class Connection {
		#transport;
		#onChange;
		#openTariffWindow;
		#opening = 0;
		#response = null;
		#pending = false;
		#stateReading = false;
		#stateReadPromise = null;
		#pendingOperation = null;
		#refusal = null;
		#unknownResult = false;
		#previousConnectionMayBeLost = false;
		constructor(transport, onChange = null, tariffWindow = null) {
			this.#transport = transport ?? connectionService;
			this.#onChange = onChange;
			this.#openTariffWindow = tariffWindow ?? openTariffWindow;
		}
		open() {
			this.#reset();
			this.#stateReading = true;
			this.#notify();
			void this.#read(this.#opening);
		}
		close() {
			this.#reset();
			this.#notify();
		}
		issue() {
			void this.#change(ChangingOperation.Issue);
		}
		reissue() {
			this.#confirmReissue(() => {
				void this.#change(ChangingOperation.Reissue);
			});
		}
		retry() {
			if (this.#pendingOperation === ChangingOperation.Reissue) {
				this.reissue();
				return;
			}
			this.issue();
		}
		getState() {
			return getPopupState(this.#getSignals());
		}
		isChanging() {
			return this.#pending;
		}
		isConnectionAssured() {
			return !this.#unknownResult && !this.#previousConnectionMayBeLost;
		}
		getRefusal() {
			return this.#refusal;
		}
		isReissued() {
			return this.#pendingOperation === ChangingOperation.Reissue;
		}
		getCommand() {
			return readText(this.#response?.command);
		}
		getSnapshot() {
			return {
				command: this.getCommand(),
				expiresAt: readText(this.#response?.expiresAt)
			};
		}
		async #read(opening) {
			const response = await this.#readState();
			if (opening !== this.#opening || !this.#stateReading) {
				return;
			}
			this.#stateReading = false;
			const refusal = classifyRefusal(response);
			if (refusal === null) {
				this.#response = response.data;
				this.#previousConnectionMayBeLost = false;
			} else {
				this.#refusal = describeRefusal(refusal, null);
			}
			this.#notify();
		}
		#readState() {
			this.#stateReadPromise ??= this.#transport.getState().finally(() => {
				this.#stateReadPromise = null;
			});
			return this.#stateReadPromise;
		}
		async #change(operation) {
			if (this.#pending) {
				return;
			}
			const opening = this.#opening;
			this.#pending = true;
			this.#stateReading = false;
			this.#pendingOperation = operation;
			this.#refusal = null;
			this.#notify();
			const response = await this.#send(operation);
			if (opening !== this.#opening) {
				return;
			}
			this.#pending = false;
			this.#accept(response, operation);
			this.#notify();
		}
		#send(operation) {
			return operation === ChangingOperation.Issue ? this.#transport.issue() : this.#transport.reissue();
		}
		#accept(response, operation) {
			const refusal = classifyRefusal(response);
			if (refusal === null) {
				this.#response = response.data;
				this.#unknownResult = false;
				this.#previousConnectionMayBeLost = false;
				return;
			}
			if (refusal.noServerVerdict === true) {
				this.#unknownResult = true;
				return;
			}
			const limitCode = refusal.limitCode ?? null;
			if (limitCode !== null) {
				this.#openTariffWindow(limitCode);
				return;
			}
			if (refusal.previousConnectionMayBeLost === true) {
				this.#previousConnectionMayBeLost = true;
			}
			this.#refusal = describeRefusal(refusal, operation);
		}
		#confirmReissue(onConfirm) {
			const messageKey = this.#unknownResult ? 'BICONNECTOR_AGENT_CONNECTION_REGENERATE_CONFIRM_UNKNOWN' : 'BICONNECTOR_AGENT_CONNECTION_REGENERATE_CONFIRM';
			const confirmOptions = {
				text: getMessage('BICONNECTOR_AGENT_CONNECTION_BTN_REGENERATE'),
				style: ui_buttons.AirButtonStyle.FILLED,
				size: ui_buttons.ButtonSize.LARGE,
				useAirDesign: true,
				dataset: {
					testid: CONFIRM_TEST_ID
				},
				onclick: () => {
					dialog.hide();
					onConfirm();
					return {};
				}
			};
			const opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
			const popup = opener?.closest(POPUP_SELECTOR) ?? null;
			const cancelOptions = {
				style: ui_buttons.AirButtonStyle.PLAIN,
				size: ui_buttons.ButtonSize.LARGE,
				useAirDesign: true,
				dataset: {
					testid: CONFIRM_CANCEL_TEST_ID
				},
				onclick: () => {
					dialog.hide();
					return {};
				}
			};
			const content = ui_system_typography.Text.render(getMessage(messageKey), {
				size: 'md',
				tag: 'div'
			});
			const cancelButton = new ui_buttons.CancelButton(cancelOptions);
			const dialog = new ui_system_dialog.Dialog({
				title: getMessage('BICONNECTOR_AGENT_CONNECTION_TITLE'),
				width: CONFIRM_WIDTH,
				content,
				hasOverlay: true,
				centerButtons: [new ui_buttons.Button(confirmOptions), cancelButton]
			});
			biconnector_dialogA11y.DialogA11y.bind(dialog, content, {
				label: getMessage('BICONNECTOR_AGENT_CONNECTION_REISSUE_DIALOG_ARIA'),
				initialFocus: () => cancelButton.getContainer(),
				opener,
				restoreTarget: () => getPopupFocusTarget(popup)
			});
			dialog.show();
		}
		#getSignals() {
			return {
				response: this.#response === null ? null : {
					outcome: readOutcome(this.#response.outcome),
					hasConnection: this.#response.hasConnection === true
				},
				pending: this.#pending,
				pendingOperation: this.#pendingOperation,
				stateReading: this.#stateReading,
				command: this.getCommand(),
				refusal: this.#refusal,
				unknownResult: this.#unknownResult
			};
		}
		#reset() {
			this.#opening += 1;
			this.#response = null;
			this.#refusal = null;
			this.#pending = false;
			this.#stateReading = false;
		}
		#notify() {
			this.#onChange?.();
		}
	}

	const CONNECTED_STATES = new Set([PopupState.CommandIssued, PopupState.ConnectionExists, PopupState.ActiveConnection]);
	const STATUS_STATES = new Set([...CONNECTED_STATES, PopupState.OperationsBeforeIssue]);
	const NOT_CONNECTED = Object.freeze({
		connected: false,
		expiresAt: null
	});
	const STATE_ANNOUNCEMENT_KEY = Object.freeze({
		[PopupState.AwaitState]: 'BICONNECTOR_AGENT_CONNECTION_STATE_LOADING_ARIA',
		[PopupState.AwaitIssue]: 'BICONNECTOR_AGENT_CONNECTION_STATE_LOADING_ARIA',
		[PopupState.AwaitReissue]: 'BICONNECTOR_AGENT_CONNECTION_STATE_LOADING_ARIA',
		[PopupState.OperationsBeforeIssue]: 'BICONNECTOR_AGENT_CONNECTION_STATE_OPERATIONS_ARIA',
		[PopupState.CommandIssued]: 'BICONNECTOR_AGENT_CONNECTION_STATE_COMMAND_ISSUED_ARIA',
		[PopupState.ConnectionExists]: 'BICONNECTOR_AGENT_CONNECTION_STATE_CONNECTED_ARIA',
		[PopupState.ActiveConnection]: 'BICONNECTOR_AGENT_CONNECTION_STATE_CONNECTED_ARIA',
		[PopupState.UnknownResult]: 'BICONNECTOR_AGENT_CONNECTION_UNKNOWN_RESULT_ACCESS'
	});
	const REFUSAL_FALLBACK_KEY = 'BICONNECTOR_AGENT_CONNECTION_ERROR';
	const getAnnouncement = view => {
		const key = STATE_ANNOUNCEMENT_KEY[view.state];
		if (key !== undefined) {
			return main_core.Loc.getMessage(key) ?? '';
		}
		const text = 'refusal' in view ? view.refusal?.text ?? null : null;
		if (text === null) {
			return main_core.Loc.getMessage(REFUSAL_FALLBACK_KEY) ?? '';
		}
		return text.source === RefusalTextSource.Server ? main_core.Text.decode(text.value) : text.value;
	};
	class AiAgentConnection {
		#anchor;
		#transport;
		#connection;
		#view = null;
		#surface = null;
		#onStatusChange;
		#lastStatus = null;
		#announcedState = null;
		#centered;
		constructor(params) {
			this.#anchor = params.anchor;
			this.#centered = params.centered === true;
			this.#transport = params.transport ?? connectionService;
			this.#onStatusChange = params.onStatusChange ?? null;
			this.#connection = new Connection(this.#transport, this.#handleStateChange);
		}
		async readStatus() {
			try {
				return this.#rememberStatus(biconnector_aiAgentConnectionStatus.toConnectionStatus(await this.#transport.getState()));
			} catch {
				return this.#rememberStatus(NOT_CONNECTED);
			}
		}
		#rememberStatus(status) {
			this.#lastStatus = {
				...status
			};
			return {
				...status
			};
		}
		setAnchor(anchor) {
			this.#anchor = anchor;
			this.#surface?.setAnchor(anchor);
		}
		show() {
			const connection = this.#connection;
			if (connection === null) {
				return;
			}
			const surface = this.#ensureSurface(this.#ensureView());
			if (surface.isShown() || connection.isChanging()) {
				return;
			}
			surface.show();
			connection.open();
		}
		destroy() {
			this.#surface?.destroy();
			this.#surface = null;
			this.#view = null;
			this.#connection = null;
		}
		#handleStateChange = () => {
			const connection = this.#connection;
			const view = this.#view;
			if (connection === null || view === null) {
				return;
			}
			if (this.#surface?.isShown() !== true) {
				view.clear();
				this.#announcedState = null;
				return;
			}
			const state = connection.getState();
			const viewState = this.#toViewState(state, connection.getSnapshot(), connection.getRefusal(), connection.isConnectionAssured());
			if (viewState !== null) {
				this.#paint(view, this.#surface, viewState);
			}
			const closable = state !== PopupState.AwaitIssue && state !== PopupState.AwaitReissue;
			this.#surface.setClosable(closable);
			view.setClosable(closable);
			this.#reportStatus(state, connection.getSnapshot());
		};
		#reportStatus(state, snapshot) {
			if (this.#onStatusChange === null || !STATUS_STATES.has(state)) {
				return;
			}
			const connected = CONNECTED_STATES.has(state);
			const status = {
				connected,
				expiresAt: connected ? snapshot.expiresAt : null
			};
			if (this.#lastStatus?.connected === status.connected && this.#lastStatus.expiresAt === status.expiresAt) {
				return;
			}
			this.#lastStatus = status;
			this.#onStatusChange({
				...status
			});
		}
		#paint(view, surface, viewState) {
			const bubble = view.getBubble();
			const wasInside = bubble.contains(document.activeElement);
			view.setState(viewState);
			const activeElement = document.activeElement;
			if (wasInside || activeElement === null || activeElement === document.body) {
				surface.focusContent();
			}
			if (viewState.state !== this.#announcedState) {
				this.#announcedState = viewState.state;
				ui_a11y.LiveAnnouncer.announce(getAnnouncement(viewState));
			}
		}
		#toViewState(state, snapshot, refusal, connectionAssured) {
			switch (state) {
				case PopupState.AwaitState:
					return {
						state
					};
				case PopupState.OperationsBeforeIssue:
				case PopupState.AwaitIssue:
					return {
						state
					};
				case PopupState.CommandIssued:
					return snapshot.command === null ? null : {
						state,
						command: snapshot.command,
						expiresAt: snapshot.expiresAt,
						reissued: this.#connection?.isReissued() === true
					};
				case PopupState.ConnectionExists:
				case PopupState.ActiveConnection:
					return {
						state,
						connection: snapshot
					};
				case PopupState.AwaitReissue:
					return {
						state,
						connection: connectionAssured ? snapshot : null
					};
				case PopupState.GatewayRefusal:
				case PopupState.AdapterRefusal:
				case PopupState.TechnicalRefusal:
				case PopupState.PreviousConnectionInDoubt:
					return refusal === null ? null : {
						state,
						refusal
					};
				default:
					return {
						state: PopupState.UnknownResult,
						refusal
					};
			}
		}
		#ensureView() {
			this.#view ??= new PopupView({
				onIssue: () => this.#connection?.issue(),
				onReissue: () => this.#connection?.reissue(),
				onRetry: () => this.#connection?.retry(),
				onClose: this.#centered ? () => this.#surface?.close() : null
			});
			return this.#view;
		}
		#ensureSurface(view) {
			this.#surface ??= new Surface({
				anchor: this.#anchor,
				bubble: view.getBubble(),
				onClose: () => this.#connection?.close(),
				centered: this.#centered
			});
			return this.#surface;
		}
	}

	exports.formatValidity = biconnector_aiAgentConnectionStatus.formatValidity;
	exports.AiAgentConnection = AiAgentConnection;

})(this.BX.BIConnector = this.BX.BIConnector || {}, BX, BX.UI.Accessibility, BX.BIConnector, BX.UI, BX.UI.IconSet, window, window, BX.UI.System.Alert, BX.UI.System.Chip, BX.UI.System.Input, BX.UI.System, BX.UI.System.Typography, BX.UI.System.Popover, BX.UI, BX.UI.System, BX.BIConnector, BX.BIConnector);
//# sourceMappingURL=ai-agent-connection.bundle.js.map
