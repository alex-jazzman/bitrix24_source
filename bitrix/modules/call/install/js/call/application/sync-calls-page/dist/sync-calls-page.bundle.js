/* eslint-disable */
this.BX = this.BX || {};
this.BX.Call = this.BX.Call || {};
(function (exports, main_core, ui_vue3, ui_vue3_pinia, call_plugin_loc, call_component_view_syncCallsPage, main_date, ui_a11y) {
	'use strict';

	const SHORT_TIME = main_date.DateTimeFormat.getFormat('SHORT_TIME_FORMAT');
	const DAY_SHORT_MONTH = main_date.DateTimeFormat.getFormat('DAY_SHORT_MONTH_FORMAT');
	const MEDIUM_DATE = main_date.DateTimeFormat.getFormat('MEDIUM_DATE_FORMAT');
	const DAY_OF_WEEK = 'D';
	const DAYS_IN_WEEK = 7;
	function startOfDay(date) {
		const start = new Date(date.getTime());
		start.setHours(0, 0, 0, 0);
		return start;
	}
	function startOfWeek(date) {
		const start = startOfDay(date);
		const daysFromMonday = (start.getDay() + DAYS_IN_WEEK - 1) % DAYS_IN_WEEK;
		start.setDate(start.getDate() - daysFromMonday);
		return start;
	}
	function startOfYear(date) {
		const start = startOfDay(date);
		start.setMonth(0, 1);
		return start;
	}
	function formatCallTime(date, now = new Date()) {
		if (date === null) {
			return '';
		}
		if (date >= startOfDay(now)) {
			return main_date.DateTimeFormat.format(SHORT_TIME, date);
		}
		if (date >= startOfWeek(now)) {
			return main_date.DateTimeFormat.format(DAY_OF_WEEK, date);
		}
		if (date >= startOfYear(now)) {
			return main_date.DateTimeFormat.format(DAY_SHORT_MONTH, date);
		}
		return main_date.DateTimeFormat.format(MEDIUM_DATE, date);
	}

	const SERVICE_CHAT_TITLE = 'Untitled Chat';
	const SERVICE_DISPLAY_NAME = 'Unknown';
	const OUTGOING = 'outgoing';
	const BLANK_AVATAR_FILES = new Set(['blank.gif', 'blank.svg']);
	const AVATAR_CONTROL_CHARS = /[\t\n\r]/g;
	const AVATAR_PATH_PATTERN = /^\/(?![/\\])/;
	const AVATAR_HTTPS_PATTERN = /^https:\/\//;
	const AVATAR_PATH_BASE = 'https://portal.invalid';
	const COLOR_PATTERN = /^#[\da-f]{6}$/i;
	function rawDuration(item) {
		return 'duration' in item.callData ? item.callData.duration : 0;
	}
	function mapTalkedOutcome(isOutgoing) {
		return isOutgoing ? call_component_view_syncCallsPage.CallOutcome.Completed : call_component_view_syncCallsPage.CallOutcome.Answered;
	}
	function mapOutcome(item) {
		const isOutgoing = item.type === OUTGOING;
		switch (item.status) {
			case 'initiated':
				if (!isOutgoing) {
					return call_component_view_syncCallsPage.CallOutcome.Answered;
				}
				return rawDuration(item) > 0 ? call_component_view_syncCallsPage.CallOutcome.Completed : call_component_view_syncCallsPage.CallOutcome.NoAnswer;
			case 'missed':
				return call_component_view_syncCallsPage.CallOutcome.Missed;
			case 'declined':
				return call_component_view_syncCallsPage.CallOutcome.Declined;
			default:
				return mapTalkedOutcome(isOutgoing);
		}
	}
	function mapDuration(outcome, duration) {
		const hasTakenPlace = outcome === call_component_view_syncCallsPage.CallOutcome.Answered || outcome === call_component_view_syncCallsPage.CallOutcome.Completed;
		return hasTakenPlace && duration > 0 ? duration : null;
	}
	function mapTitle(item, untitledPhrase) {
		if (item.sourceType === 'voximplant') {
			const data = item.callData;
			if (!('phoneNumber' in data)) {
				return untitledPhrase;
			}
			if (data.displayName && data.displayName !== SERVICE_DISPLAY_NAME) {
				return data.displayName;
			}
			return data.phoneNumber || untitledPhrase;
		}
		const data = item.callData;
		if (!('chatId' in data) || !data.title || data.title === SERVICE_CHAT_TITLE) {
			return untitledPhrase;
		}
		return data.title;
	}
	function parseAvatarAddress(address) {
		const isHttpsAddress = AVATAR_HTTPS_PATTERN.test(address) && !address.includes('\\');
		if (!isHttpsAddress && !AVATAR_PATH_PATTERN.test(address)) {
			return null;
		}
		try {
			const url = new URL(address, AVATAR_PATH_BASE);
			const hasCredentials = url.username !== '' || url.password !== '';
			return hasCredentials ? null : url;
		} catch {
			return null;
		}
	}
	function canBeRecoded(address) {
		try {
			encodeURI(decodeURI(address));
			return true;
		} catch {
			return false;
		}
	}
	function mapAvatar(avatar) {
		if (!main_core.Type.isString(avatar)) {
			return null;
		}
		const address = avatar.replaceAll(AVATAR_CONTROL_CHARS, '');
		const url = parseAvatarAddress(address);
		if (!url || !canBeRecoded(address)) {
			return null;
		}
		const fileName = url.pathname.toLowerCase().split('/').pop();
		if (!fileName || BLANK_AVATAR_FILES.has(fileName)) {
			return null;
		}
		return address;
	}
	function mapColor(color) {
		if (!main_core.Type.isString(color)) {
			return null;
		}
		return COLOR_PATTERN.test(color) ? color : null;
	}
	function mapStatusTime(statusTime) {
		const parsed = new Date(statusTime);
		return Number.isNaN(parsed.getTime()) ? null : parsed;
	}
	function mapCallLogRow(item, untitledPhrase) {
		const outcome = mapOutcome(item);
		const chatData = item.sourceType === 'call' && 'chatId' in item.callData ? item.callData : null;
		return {
			id: item.id,
			outcome,
			title: mapTitle(item, untitledPhrase),
			statusTime: mapStatusTime(item.statusTime),
			duration: mapDuration(outcome, rawDuration(item)),
			avatar: chatData ? mapAvatar(chatData.avatar) : null,
			color: chatData ? mapColor(chatData.color) : null,
			hasFollowUp: chatData?.hasFollowUp ?? false
		};
	}

	const LIST_ACTION = 'call.CallLog.list';
	const SOURCE_MAX_LIMIT = 100;
	const FIRST_PAGE_LAST_ID = 0;
	const WIRE_TYPE_INCOMING = 'incoming';
	const WIRE_TYPE_OUTGOING = 'outgoing';
	const WIRE_STATUS_MISSED = 'missed';
	function sideOf(type) {
		return {
			TYPE: type,
			EXCLUDE_STATUS: WIRE_STATUS_MISSED
		};
	}
	function filterOfItem(item) {
		switch (item) {
			case call_component_view_syncCallsPage.CallListFilter.Incoming:
				return sideOf(WIRE_TYPE_INCOMING);
			case call_component_view_syncCallsPage.CallListFilter.Outgoing:
				return sideOf(WIRE_TYPE_OUTGOING);
			case call_component_view_syncCallsPage.CallListFilter.Missed:
				return {
					STATUS: WIRE_STATUS_MISSED
				};
			default:
				return {};
		}
	}
	function filterOf(query) {
		const filter = filterOfItem(query.filter);
		if (query.search !== '') {
			filter.SEARCH = query.search;
		}
		return filter;
	}
	function dataOf(query, count) {
		const filter = filterOf(query);
		if (query.cursor === null) {
			return {
				filter,
				lastId: FIRST_PAGE_LAST_ID,
				count
			};
		}
		return {
			filter,
			lastId: query.cursor.lastId,
			lastStatusTime: query.cursor.lastStatusTime,
			count
		};
	}
	function pathOf(query) {
		return query.cursor === null ? 'reload' : 'nextPage';
	}
	function isEnvelope(value) {
		return main_core.Type.isObjectLike(value) && main_core.Type.isString(value.status) && main_core.Type.isArray(value.errors);
	}
	function reasonOf(envelope) {
		const [firstError] = envelope.errors;
		return firstError ? String(firstError.code) : envelope.status;
	}
	function refusalOf(reason) {
		if (reason instanceof Error) {
			return reason;
		}
		const said = isEnvelope(reason) ? reasonOf(reason) : String(reason);
		return new Error(`${LIST_ACTION}: the journal refused the request (${said})`);
	}
	function cursorOf(items) {
		const last = items[items.length - 1];
		return {
			lastId: last.id,
			lastStatusTime: last.statusTime
		};
	}
	function unanswered() {
		return new Promise(() => {});
	}
	function createRestCallHistoryGateway(options) {
		const runAction = options.runAction ?? ((action, config) => {
			return main_core.ajax.runAction(action, config);
		});
		const pending = {
			reload: null,
			nextPage: null
		};
		function closePending(path) {
			const request = pending[path];
			if (request === null) {
				return;
			}
			request.isClosed = true;
			request.xhr?.abort();
			pending[path] = null;
		}
		function forget(path, request) {
			if (pending[path] === request) {
				pending[path] = null;
			}
		}
		return {
			fetchPage: async query => {
				const path = pathOf(query);
				closePending(path);
				const request = {
					xhr: null,
					isClosed: false
				};
				pending[path] = request;
				const count = Math.min(query.limit, SOURCE_MAX_LIMIT);
				let response = null;
				try {
					response = await runAction(LIST_ACTION, {
						data: dataOf(query, count),
						onrequeststart: xhr => {
							request.xhr = xhr;
						}
					});
				} catch (reason) {
					if (request.isClosed) {
						return unanswered();
					}
					throw refusalOf(reason);
				} finally {
					forget(path, request);
				}
				if (request.isClosed) {
					return unanswered();
				}
				if (response.status !== 'success' || response.errors.length > 0) {
					throw refusalOf(response);
				}
				const items = response.data.calls;
				const rows = items.map(item => mapCallLogRow(item, options.untitledPhrase));
				const hasMore = items.length > 0 && items.length === count;
				return {
					rows,
					cursor: hasMore ? cursorOf(items) : null,
					hasMore
				};
			}
		};
	}

	const POLITENESS = 'polite';
	function createLiveScreenReaderAnnouncer() {
		return {
			announce: message => {
				ui_a11y.LiveAnnouncer.announce(message, POLITENESS);
			}
		};
	}

	const UNTITLED_PHRASE_CODE = 'CALL_SYNC_CALLS_ROW_UNTITLED';
	const mountedApplications = new WeakMap();
	let applicationCount = 0;
	function unmountAt(container) {
		const application = mountedApplications.get(container);
		if (!application) {
			return;
		}
		application.unmount();
		mountedApplications.delete(container);
	}
	class SyncCallsPage {
		static createApp(dependencies) {
			const application = ui_vue3.BitrixVue.createApp(call_component_view_syncCallsPage.SyncCallsPage, {
				pageTitle: dependencies.pageTitle
			});
			applicationCount += 1;
			application.config.idPrefix = `call-sync-calls-${applicationCount}`;
			application.use(call_plugin_loc.LocPlugin, {
				getMessage: (messageId, replacements) => {
					return main_core.Loc.getMessage(messageId, replacements) || messageId;
				},
				languageId: main_core.Loc.getMessage('LANGUAGE_ID') || 'en'
			});
			const pinia = ui_vue3_pinia.createPinia();
			application.use(pinia);
			application.provide(call_component_view_syncCallsPage.CallTimeFormatKey, dependencies.timeFormat);
			if (dependencies.screenReaderAnnouncer) {
				application.provide(call_component_view_syncCallsPage.ScreenReaderAnnouncerKey, dependencies.screenReaderAnnouncer);
			}
			if (dependencies.copilotName) {
				application.provide(call_component_view_syncCallsPage.CopilotNameKey, dependencies.copilotName);
			}
			call_component_view_syncCallsPage.useCallHistoryStore(pinia).setGateway(dependencies.gateway);
			return application;
		}
		static mount(container, props) {
			if (!container) {
				return {
					unmount: () => {}
				};
			}
			unmountAt(container);
			const untitledPhrase = main_core.Loc.getMessage(UNTITLED_PHRASE_CODE) || UNTITLED_PHRASE_CODE;
			const application = SyncCallsPage.createApp({
				pageTitle: props.pageTitle,
				gateway: createRestCallHistoryGateway({
					untitledPhrase
				}),
				timeFormat: formatCallTime,
				screenReaderAnnouncer: createLiveScreenReaderAnnouncer(),
				copilotName: props.copilotName
			});
			application.mount(container);
			mountedApplications.set(container, application);
			return {
				unmount: () => {
					if (mountedApplications.get(container) === application) {
						unmountAt(container);
					}
				}
			};
		}
	}

	exports.SyncCallsPage = SyncCallsPage;

})(this.BX.Call.Application = this.BX.Call.Application || {}, BX, BX.Vue3, BX.Vue3.Pinia, BX.Call.Plugin, BX.Call.Component.View, BX.Main, BX.UI.Accessibility);
//# sourceMappingURL=sync-calls-page.bundle.js.map
