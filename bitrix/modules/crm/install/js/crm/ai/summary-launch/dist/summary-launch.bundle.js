/* eslint-disable */
this.BX = this.BX || {};
this.BX.Crm = this.BX.Crm || {};
(function (exports, ui_iconSet_outline, crm_ai_summarySubSection, main_core, ui_a11y, ui_analytics, ui_notification) {
	'use strict';

	const LAUNCH_ACTION = 'crm.v2.AiSummary.Launch.run';
	const ACCESS_DENIED_ERROR = 'access_denied';
	const SUMMARY_UNAVAILABLE_ERROR = 'summary_unavailable';
	const LAUNCH_TIMEOUT_SECONDS = 30;
	const ANALYTICS_TOOL = 'ai';
	const ANALYTICS_CATEGORY = 'trigger_operations';
	const ANALYTICS_EVENT = 'button_click';
	const ANALYTICS_SECTION = 'crm';
	const ANALYTICS_P1 = 'crm.client-summary';
	const SHOWN_SUMMARY_KEY = 'bxCrmAiSummaryShownKey';
	const SHOWN_SUMMARY_CHAT_KEY = 'bxCrmAiSummaryShownChatId';
	const COLLAPSE_WATCHED_KEY = 'bxCrmAiSummaryCollapseWatched';
	const inFlight = new Map();
	function launchSummary(options) {
		const key = `${options.entityTypeId}:${options.entityId}`;
		const running = inFlight.get(key);
		if (running) {
			return running;
		}
		if (collapseShownSummary(key)) {
			return Promise.resolve();
		}
		const forget = () => {
			inFlight.delete(key);
		};
		const tracked = run(options, key).then(forget, forget);
		inFlight.set(key, tracked);
		return tracked;
	}
	function callLaunchAction(entityTypeId, entityId) {
		return Promise.resolve(main_core.ajax.runAction(LAUNCH_ACTION, {
			data: {
				entityTypeId,
				entityId
			},
			timeout: LAUNCH_TIMEOUT_SECONDS
		}));
	}
	function run({
		entityTypeId,
		entityId,
		subSection
	}, key) {
		announce(main_core.Loc.getMessage('CRM_AI_SUMMARY_LAUNCH_STARTED'));
		return callLaunchAction(entityTypeId, entityId).then(response => {
			sendClickAnalytics('success', subSection);
			return openChat(Number(response?.data?.chatId), key);
		},
		error => {
			const code = resolveErrorCode(error);
			sendClickAnalytics(`error_${code}`, subSection);
			notify(refusalText(code));
		}).catch(error => {
			console.error('Crm: AI: SummaryLaunch: open chat error:', error);
		});
	}
	function refusalText(code) {
		if (code === ACCESS_DENIED_ERROR) {
			return main_core.Loc.getMessage('CRM_AI_SUMMARY_LAUNCH_ACCESS_DENIED');
		}
		if (code === SUMMARY_UNAVAILABLE_ERROR) {
			return main_core.Loc.getMessage('CRM_AI_SUMMARY_LAUNCH_UNAVAILABLE');
		}
		return main_core.Loc.getMessage('CRM_AI_SUMMARY_LAUNCH_FAILED');
	}
	function sendClickAnalytics(status, subSection) {
		const event = {
			tool: ANALYTICS_TOOL,
			category: ANALYTICS_CATEGORY,
			event: ANALYTICS_EVENT,
			c_section: ANALYTICS_SECTION,
			c_sub_section: subSection,
			p1: ANALYTICS_P1,
			status
		};
		try {
			ui_analytics.sendData(event);
		} catch (error) {
			console.error('Crm: AI: SummaryLaunch: analytics send error:', error);
		}
	}
	function resolveErrorCode(error) {
		const code = error?.errors?.[0]?.code ?? error?.code ?? '';
		return main_core.Type.isStringFilled(code) ? code : 'unknown';
	}
	function getGlobal(path) {
		return main_core.Reflection.getClass(path);
	}
	function getPortalGlobal(path) {
		const above = portalWindow();
		return (above === window ? null : resolveIn(above, path)) ?? getGlobal(path);
	}
	function portalWindow() {
		try {
			return window.top ?? window;
		} catch {
			return window;
		}
	}
	function resolveIn(root, path) {
		const holder = path.split('.').reduce((current, name) => current?.[name], root);
		return holder ?? null;
	}
	function rightPanel() {
		const template = getPortalGlobal('BX.Intranet.Bitrix24.Template');
		if (!main_core.Type.isFunction(template?.getRightPanelAiChat)) {
			return null;
		}
		return template.getRightPanelAiChat() ?? null;
	}
	function portalMemory() {
		return portalWindow();
	}
	function collapseShownSummary(key) {
		const panel = rightPanel();
		if (!main_core.Type.isFunction(panel?.isExpanded) || !main_core.Type.isFunction(panel.collapse)) {
			return false;
		}
		const memory = portalMemory();
		const shownChatId = memory[SHOWN_SUMMARY_CHAT_KEY];
		if (!panel.isExpanded() || memory[SHOWN_SUMMARY_KEY] !== key || !main_core.Type.isNumber(shownChatId) || panelShowsChat(shownChatId) === false) {
			return false;
		}
		panel.collapse();
		forgetShownSummary();
		return true;
	}
	function forgetShownSummary() {
		const memory = portalMemory();
		memory[SHOWN_SUMMARY_KEY] = null;
		memory[SHOWN_SUMMARY_CHAT_KEY] = null;
	}
	function panelShowsChat(chatId) {
		const core = getPortalGlobal('BX.Messenger.v2.Application.Core');
		if (!main_core.Type.isFunction(core?.getStore)) {
			return null;
		}
		try {
			const shownInWidget = core.getStore()?.getters?.['copilot/isChatOpenedInWidget'];
			return main_core.Type.isFunction(shownInWidget) ? shownInWidget(`chat${chatId}`) === true : null;
		} catch (error) {
			console.error('Crm: AI: SummaryLaunch: shown chat error:', error);
			return null;
		}
	}
	function rememberShownSummary(key, chatId) {
		const panel = rightPanel();
		if (!panel) {
			return;
		}
		const memory = portalMemory();
		watchCollapse(panel);
		memory[SHOWN_SUMMARY_KEY] = key;
		memory[SHOWN_SUMMARY_CHAT_KEY] = chatId;
	}
	function watchCollapse(panel) {
		const memory = portalMemory();
		if (memory[COLLAPSE_WATCHED_KEY] === true || !main_core.Type.isFunction(panel.subscribe) || !main_core.Type.isFunction(panel.unsubscribe)) {
			return;
		}
		memory[COLLAPSE_WATCHED_KEY] = true;
		panel.subscribe('onCollapse', forgetShownSummary);
		main_core.Event.bindOnce(window, 'pagehide', () => {
			panel.unsubscribe('onCollapse', forgetShownSummary);
			memory[COLLAPSE_WATCHED_KEY] = false;
		});
	}
	function openChat(chatId, key) {
		if (!Number.isInteger(chatId) || chatId <= 0) {
			return openPlainChat();
		}
		const trigger = getPortalGlobal('BX.AiAssistant.Trigger');
		if (main_core.Type.isFunction(trigger?.openChatInRightPanel)) {
			trigger.openChatInRightPanel(chatId);
			rememberShownSummary(key, chatId);
			return Promise.resolve();
		}
		const messenger = getPortalGlobal('BX.Messenger.Public');
		if (main_core.Type.isFunction(messenger?.openChat)) {
			return Promise.resolve().then(() => messenger.openChat(`chat${chatId}`)).catch(error => {
				console.error('Crm: AI: SummaryLaunch: summary chat error:', error);
				return openPlainChat();
			});
		}
		return openPlainChat();
	}
	function openPlainChat() {
		const messenger = getPortalGlobal('BX.Messenger.Public');
		if (!main_core.Type.isFunction(messenger?.openCopilot)) {
			notify(main_core.Loc.getMessage('CRM_AI_SUMMARY_LAUNCH_FAILED'));
			return Promise.resolve();
		}
		return Promise.resolve().then(() => messenger.openCopilot()).then(() => {
			notify(main_core.Loc.getMessage('CRM_AI_SUMMARY_LAUNCH_PLAIN_CHAT'));
		}).catch(error => {
			console.error('Crm: AI: SummaryLaunch: plain chat error:', error);
			notify(main_core.Loc.getMessage('CRM_AI_SUMMARY_LAUNCH_FAILED'));
		});
	}
	function notify(text) {
		if (!main_core.Type.isStringFilled(text)) {
			return;
		}
		ui_notification.Center.notify({
			content: text
		});
		announce(text, 'assertive');
	}
	function announce(message, politeness = 'polite') {
		if (main_core.Type.isStringFilled(message)) {
			ui_a11y.LiveAnnouncer.announce(message, politeness);
		}
	}

	class SummaryLaunch {
		static launch(options) {
			return launchSummary(options);
		}
	}

	exports.SubSection = crm_ai_summarySubSection.SubSection;
	exports.SummaryLaunch = SummaryLaunch;

})(this.BX.Crm.AI = this.BX.Crm.AI || {}, window, BX.Crm.AI, BX, BX.UI.Accessibility, BX.UI.Analytics, BX.UI.Notification);
//# sourceMappingURL=summary-launch.bundle.js.map
