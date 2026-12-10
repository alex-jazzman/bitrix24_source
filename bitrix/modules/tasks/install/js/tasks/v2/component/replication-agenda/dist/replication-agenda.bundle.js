/* eslint-disable */
this.BX = this.BX || {};
this.BX.Tasks = this.BX.Tasks || {};
this.BX.Tasks.V2 = this.BX.Tasks.V2 || {};
(function (exports, main_core, main_date, ui_iconSet_api_vue, ui_iconSet_outline, ui_system_typography_vue, ui_system_illustration_vue, ui_system_skeleton_vue, ui_system_alert_vue, ui_system_alert, ui_vue3_components_button, ui_vue3, tasks_v2_lib_apiClient, tasks_v2_const, tasks_v2_lib_calendar, ui_iconSet_solid, ui_system_label_vue, ui_system_label, tasks_v2_component_elements_userAvatar, ui_datePicker, ui_system_input_vue, ui_system_menu_vue) {
	'use strict';

	/**
	 * Public constants of the shared agenda component. Const layer: no dependencies on other layers,
	 * the values repeat the backend contract instead of inventing frontend strings.
	 */

	const AgendaScope = Object.freeze({
		Section: 'section',
		Template: 'template'
	});
	const AgendaVariant = Object.freeze({
		Panel: 'panel',
		Popover: 'popover',
		Drawer: 'drawer'
	});

	/** Client-side grouping. */
	const AgendaGrouping = Object.freeze({
		Day: 'day',
		Week: 'week'
	});

	/**
	 * Popup window scale of the schedule, matching the bucket column of the view (week -> day,
	 * month -> week, quarter/year -> month). Defines both the request bounds and the popup header.
	 */
	const AgendaGranularity = Object.freeze({
		Day: 'day',
		Week: 'week',
		Month: 'month'
	});

	/** Raw item status as it comes in the response. */
	const AgendaStatus = Object.freeze({
		Created: 'created',
		Plan: 'plan',
		Error: 'error'
	});

	/** Effective status used for color coding and the status filter. */
	const AgendaEffStatus = Object.freeze({
		All: 'all',
		Completed: 'completed',
		Created: 'created',
		Planned: 'planned',
		Error: 'error'
	});

	/** Response groups. */
	const AgendaGroup$1 = Object.freeze({
		Today: 'today',
		Past: 'past',
		Future: 'future'
	});

	/** Groups loaded lazily by cursor on scroll. */
	const AgendaLazyGroups = Object.freeze([AgendaGroup$1.Today, AgendaGroup$1.Past, AgendaGroup$1.Future]);
	const AgendaFilterOrder = Object.freeze([AgendaEffStatus.All, AgendaEffStatus.Completed, AgendaEffStatus.Created, AgendaEffStatus.Planned, AgendaEffStatus.Error]);
	const AgendaStatusColor = Object.freeze({
		[AgendaEffStatus.Completed]: 'var(--ui-color-accent-main-success-alt-2)',
		[AgendaEffStatus.Created]: 'var(--ui-color-accent-soft-element-blue)',
		[AgendaEffStatus.Planned]: 'var(--ui-color-base-3)',
		[AgendaEffStatus.Error]: 'var(--ui-color-accent-soft-element-red)'
	});
	const AgendaStatusLocMessage = Object.freeze({
		[AgendaEffStatus.Completed]: 'TASKS_V2_REPLICATION_AGENDA_STATUS_COMPLETED',
		[AgendaEffStatus.Created]: 'TASKS_V2_REPLICATION_AGENDA_STATUS_CREATED',
		[AgendaEffStatus.Planned]: 'TASKS_V2_REPLICATION_AGENDA_STATUS_PLANNED',
		[AgendaEffStatus.Error]: 'TASKS_V2_REPLICATION_AGENDA_STATUS_ERROR'
	});
	const AgendaFilterLocMessage = Object.freeze({
		[AgendaEffStatus.All]: 'TASKS_V2_REPLICATION_AGENDA_FILTER_ALL',
		[AgendaEffStatus.Completed]: 'TASKS_V2_REPLICATION_AGENDA_FILTER_COMPLETED',
		[AgendaEffStatus.Created]: 'TASKS_V2_REPLICATION_AGENDA_FILTER_CREATED',
		[AgendaEffStatus.Planned]: 'TASKS_V2_REPLICATION_AGENDA_FILTER_PLANNED',
		[AgendaEffStatus.Error]: 'TASKS_V2_REPLICATION_AGENDA_FILTER_ERROR'
	});
	const AgendaEmptyLocMessage = Object.freeze({
		[AgendaEffStatus.All]: 'TASKS_V2_REPLICATION_AGENDA_EMPTY_ALL',
		[AgendaEffStatus.Completed]: 'TASKS_V2_REPLICATION_AGENDA_EMPTY_COMPLETED',
		[AgendaEffStatus.Created]: 'TASKS_V2_REPLICATION_AGENDA_EMPTY_CREATED',
		[AgendaEffStatus.Planned]: 'TASKS_V2_REPLICATION_AGENDA_EMPTY_PLANNED',
		[AgendaEffStatus.Error]: 'TASKS_V2_REPLICATION_AGENDA_EMPTY_ERROR'
	});

	/**
	 * created+completed -> completed, created+!completed -> created, plan -> planned, rest -> error.
	 *
	 * @param {{ status: string, completed?: boolean }} item
	 * @returns {string} an AgendaEffStatus value except All
	 */
	function effStatus(item) {
		if (item?.status === AgendaStatus.Created) {
			return item?.completed ? AgendaEffStatus.Completed : AgendaEffStatus.Created;
		}
		if (item?.status === AgendaStatus.Plan) {
			return AgendaEffStatus.Planned;
		}
		return AgendaEffStatus.Error;
	}

	/**
	 * A realized item can be opened as a task: it has a taskId and is not a plan.
	 *
	 * @param {{ status: string, taskId: ?number }} item
	 * @returns {boolean}
	 */
	function isRealizedItem(item) {
		return item?.status !== AgendaStatus.Plan && Boolean(item?.taskId);
	}

	/**
	 * Pure agenda helpers: normalization of the period window to unix in the viewer timezone, flat
	 * merge of the groups and grouping by day/week. Lib layer: no domain or UI dependencies.
	 */

	const SECONDS_IN_DAY$1 = 86400;
	const SECONDS_IN_WEEK = SECONDS_IN_DAY$1 * 7;
	const MONTHS_GEN_SHORT = ['TASKS_V2_REPLICATION_AGENDA_MON_JAN', 'TASKS_V2_REPLICATION_AGENDA_MON_FEB', 'TASKS_V2_REPLICATION_AGENDA_MON_MAR', 'TASKS_V2_REPLICATION_AGENDA_MON_APR', 'TASKS_V2_REPLICATION_AGENDA_MON_MAY', 'TASKS_V2_REPLICATION_AGENDA_MON_JUN', 'TASKS_V2_REPLICATION_AGENDA_MON_JUL', 'TASKS_V2_REPLICATION_AGENDA_MON_AUG', 'TASKS_V2_REPLICATION_AGENDA_MON_SEP', 'TASKS_V2_REPLICATION_AGENDA_MON_OCT', 'TASKS_V2_REPLICATION_AGENDA_MON_NOV', 'TASKS_V2_REPLICATION_AGENDA_MON_DEC'];
	const WEEKDAYS_CAP = ['TASKS_V2_REPLICATION_AGENDA_WD_SUN', 'TASKS_V2_REPLICATION_AGENDA_WD_MON', 'TASKS_V2_REPLICATION_AGENDA_WD_TUE', 'TASKS_V2_REPLICATION_AGENDA_WD_WED', 'TASKS_V2_REPLICATION_AGENDA_WD_THU', 'TASKS_V2_REPLICATION_AGENDA_WD_FRI', 'TASKS_V2_REPLICATION_AGENDA_WD_SAT'];

	/**
	 * Civil parts of a unix time in the viewer timezone. Everything is counted on the UTC parts of the
	 * time shifted by tzOffset (sec), so day and week bounds match what the user sees regardless of the
	 * machine timezone.
	 */
	function shifted(when, tzOffset) {
		return new Date((when + tzOffset) * 1000);
	}
	function startOfDayTs(when, tzOffset) {
		const d = shifted(when, tzOffset);
		const dayStartUtc = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate());
		return Math.floor(dayStartUtc / 1000) - tzOffset;
	}
	function mondayTs(when, tzOffset) {
		const dayStart = startOfDayTs(when, tzOffset);
		const dow = (shifted(dayStart, tzOffset).getUTCDay() + 6) % 7; // 0 = Monday

		return dayStart - dow * SECONDS_IN_DAY$1;
	}
	function monthGenShort(monthIndex) {
		return main_core.Loc.getMessage(MONTHS_GEN_SHORT[monthIndex] ?? '');
	}
	function weekdayCap(dayIndex) {
		return main_core.Loc.getMessage(WEEKDAYS_CAP[dayIndex] ?? '');
	}

	/**
	 * Item time in the viewer profile timezone, in the culture format, through the same path as the card
	 * (TimeStringConverter -> SHORT_TIME_FORMAT), so the schedule time matches the repeat rule.
	 * `when` is UTC unix (sec).
	 */
	function timeLabel(when) {
		return tasks_v2_lib_calendar.TimeStringConverter.format(when * 1000);
	}

	/** Item date as a string in the viewer timezone, e.g. "Mon, 15 July". */
	function dateLabel(when, tzOffset) {
		const d = shifted(when, tzOffset);
		return `${weekdayCap(d.getUTCDay())}, ${d.getUTCDate()} ${monthGenShort(d.getUTCMonth())}`;
	}

	/**
	 * Posting date in the culture format, e.g. "Mon, 13 July". The weekday and the month keep the case
	 * of their culture phrases (in en/de both are capitalized), so the label is not post-processed.
	 * The format is applied to the UTC parts of the shifted time - the date stays in the viewer's
	 * timezone.
	 */
	function fullDateLabel(when, tzOffset) {
		return main_date.DateTimeFormat.format('D, j F', shifted(when, tzOffset), null, true);
	}

	/**
	 * Day title for grouping='day': today, tomorrow or the date label. `nowTs` is the current moment in
	 * the same timezone.
	 */
	function dayTitle(when, nowTs, tzOffset) {
		const day = startOfDayTs(when, tzOffset);
		const today = startOfDayTs(nowTs, tzOffset);
		if (day === today) {
			return main_core.Loc.getMessage('TASKS_V2_REPLICATION_AGENDA_DAY_TODAY');
		}
		if (day === today + SECONDS_IN_DAY$1) {
			return main_core.Loc.getMessage('TASKS_V2_REPLICATION_AGENDA_DAY_TOMORROW');
		}
		return dateLabel(when, tzOffset);
	}

	/** Human-readable week range label, e.g. "15-21 Jul" or "29 Jun - 5 Jul". */
	function rangeLabel(fromTs, toTs, tzOffset) {
		const from = shifted(fromTs, tzOffset);
		const to = shifted(toTs, tzOffset);
		if (from.getUTCMonth() === to.getUTCMonth() && from.getUTCFullYear() === to.getUTCFullYear()) {
			return `${from.getUTCDate()}–${to.getUTCDate()} ${monthGenShort(to.getUTCMonth())}`;
		}
		return `${from.getUTCDate()} ${monthGenShort(from.getUTCMonth())} – ${to.getUTCDate()} ${monthGenShort(to.getUTCMonth())}`;
	}

	/**
	 * Single day label, e.g. "20 Jul": the day-scale counterpart of {@see rangeLabel}, used as the popup
	 * header.
	 */
	function dayShortLabel(when, tzOffset) {
		const d = shifted(when, tzOffset);
		return `${d.getUTCDate()} ${monthGenShort(d.getUTCMonth())}`;
	}

	/**
	 * Schedule bucket window for the popup range. The bucket key is `Y-m-d` of the bucket start in the
	 * viewer timezone (PeriodBucketer), the granularity sets the window size:
	 *   day   - the day itself;
	 *   week  - ISO week, Mon 00:00 to Sun 23:59:59;
	 *   month - calendar month.
	 * Returns unix bounds in the viewer timezone.
	 *
	 * @param {string} bucketKey bucket key in the 'YYYY-MM-DD' form
	 * @param {string} granularity window scale, an {@see AgendaGranularity} value
	 * @param {number} tzOffset timezone offset, sec
	 * @returns {?{from: number, to: number}} null for a malformed key
	 */
	function bucketKeyToRange(bucketKey, granularity, tzOffset) {
		const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(bucketKey ?? '');
		if (!match) {
			return null;
		}
		const [, y, m, d] = match.map(Number);
		if (granularity === AgendaGranularity.Day) {
			const dayStartUtc = Math.floor(Date.UTC(y, m - 1, d) / 1000);
			return {
				from: dayStartUtc - tzOffset,
				to: dayStartUtc + SECONDS_IN_DAY$1 - 1 - tzOffset
			};
		}
		if (granularity === AgendaGranularity.Month) {
			const monthStartUtc = Math.floor(Date.UTC(y, m - 1, 1) / 1000);
			const nextMonthStartUtc = Math.floor(Date.UTC(y, m, 1) / 1000); // Date.UTC rolls December over into January

			return {
				from: monthStartUtc - tzOffset,
				to: nextMonthStartUtc - 1 - tzOffset
			};
		}
		const dayStartUtc = Math.floor(Date.UTC(y, m - 1, d) / 1000);
		const isoDow = (new Date(dayStartUtc * 1000).getUTCDay() + 6) % 7; // 0 = Monday
		const mondayLocal = dayStartUtc - isoDow * SECONDS_IN_DAY$1;
		return {
			from: mondayLocal - tzOffset,
			to: mondayLocal + SECONDS_IN_WEEK - 1 - tzOffset
		};
	}

	/** Compatibility wrapper for the ISO week window; delegates to {@see bucketKeyToRange}. */
	function bucketKeyToWeekRange(bucketKey, tzOffset) {
		return bucketKeyToRange(bucketKey, AgendaGranularity.Week, tzOffset);
	}

	/**
	 * Agenda request payload built from props. Pure: no transport, testable in isolation.
	 *
	 * Section scope adds filter, roleId, legacy replicateActive, and non-empty replicateStatus.
	 *
	 * @param {Object} props normalized component props
	 * @param {Object} [extra] extra fields of a lazy load (group/cursor)
	 * @returns {Object}
	 */
	function buildAgendaPayload(props, extra = {}) {
		const payload = {
			statusFilter: props.statusFilter,
			from: props.range?.from ?? null,
			to: props.range?.to ?? null,
			limit: props.limit,
			tzOffset: props.tzOffset,
			...extra
		};
		if (props.scope === AgendaScope.Template) {
			payload.templateId = props.templateId;
		} else {
			payload.filter = props.filter ?? {};
			payload.roleId = props.roleId;
			payload.replicateActive = props.replicateActive;
			const replicateStatus = props.replicateStatus?.trim() ?? '';
			if (replicateStatus !== '') {
				payload.replicateStatus = replicateStatus;
			}
			const search = typeof props.search === 'string' ? props.search.trim() : '';
			if (search !== '') {
				payload.search = search;
			}
		}
		return payload;
	}

	/**
	 * Flat merge of the response groups (today+past+future) sorted by when.
	 *
	 * @param {{ today: Object[], past: Object[], future: Object[] }} groups
	 * @returns {Object[]}
	 */
	function flattenGroups(groups) {
		const all = [...(groups?.past ?? []), ...(groups?.today ?? []), ...(groups?.future ?? [])];
		return all.slice().sort((a, b) => a.when - b.when || a.templateId - b.templateId);
	}

	/**
	 * Grouping by day (grouping='day').
	 *
	 * @returns {{ key: string, title: string, items: Object[] }[]}
	 */
	function groupByDay(items, nowTs, tzOffset) {
		const groups = [];
		const index = {};
		const today = startOfDayTs(nowTs, tzOffset);
		items.forEach(item => {
			const day = startOfDayTs(item.when, tzOffset);
			if (index[day] === undefined) {
				index[day] = groups.length;
				groups.push({
					key: `d${day}`,
					title: dayTitle(item.when, nowTs, tzOffset),
					isToday: day === today,
					isFuture: day > today,
					items: []
				});
			}
			groups[index[day]].items.push(item);
		});
		return groups;
	}

	/**
	 * Grouping by week (grouping='week'). The key is unique (prefix + index) because the same week can
	 * appear both in the history and in the upcoming section.
	 *
	 * @returns {{ key: string, title: string, items: Object[] }[]}
	 */
	function groupByWeek(items, tzOffset, prefix = 'w') {
		const groups = [];
		items.forEach(item => {
			const monday = mondayTs(item.when, tzOffset);
			const last = groups[groups.length - 1];
			if (last && last.monday === monday) {
				last.items.push(item);
			} else {
				groups.push({
					monday,
					key: `${prefix}-${groups.length}-${monday}`,
					title: rangeLabel(monday, monday + SECONDS_IN_WEEK - SECONDS_IN_DAY$1, tzOffset),
					items: [item]
				});
			}
		});
		return groups;
	}

	/**
	 * Splits a flat list into history (realized items) and upcoming (planned ones), both sorted by when
	 * so that top to bottom they read as one continuous timeline.
	 */
	function splitHistoryUpcoming(items) {
		const past = items.filter(item => isRealizedItem(item) || effStatus(item) === 'error').slice().sort((a, b) => a.when - b.when);
		const upcoming = items.filter(item => item.status === 'plan').slice().sort((a, b) => a.when - b.when);
		return {
			past,
			upcoming
		};
	}

	/**
	 * Self-contained data layer of the agenda: fetches over `Endpoint.ReplicationAgendaTail` on its own,
	 * with no tie to the schedule store of the replication app. Header and chip counts come from the
	 * response, the frontend does not recalculate them.
	 *
	 * The payload is built from the component props:
	 *   scope='template' -> templateId + range;
	 *   scope='section'  -> roleId + replicateActive + range.
	 */
	const EMPTY_COUNTS = Object.freeze({
		completed: 0,
		created: 0,
		planned: 0,
		error: 0,
		total: 0
	});
	class AgendaStore {
		// epoch of the initial load, bumped on every load(): a response from a stale epoch is ignored,
		// otherwise a late response of a previous request would overwrite the current data
		loadSeq = 0;
		lastLoadedRequestKey = null;
		constructor() {
			this.state = ui_vue3.reactive({
				groups: {
					today: [],
					past: [],
					future: []
				},
				cursor: {
					today: null,
					past: null,
					future: null
				},
				counts: {
					...EMPTY_COUNTS
				},
				isLoading: false,
				hasError: false
			});
		}

		/** Initial load: three groups, cursors and counts. */
		async load(props) {
			this.loadSeq += 1;
			const seq = this.loadSeq;
			const payload = buildAgendaPayload(props);
			const requestKey = JSON.stringify(payload);
			this.state.isLoading = true;
			this.state.hasError = false;
			if (requestKey !== this.lastLoadedRequestKey) {
				this.state.groups = {
					today: [],
					past: [],
					future: []
				};
				this.state.cursor = {
					today: null,
					past: null,
					future: null
				};
				this.state.counts = {
					...EMPTY_COUNTS
				};
			}
			try {
				const dto = await tasks_v2_lib_apiClient.apiClient.post(tasks_v2_const.Endpoint.ReplicationAgendaTail, payload);

				// a later load has started, so this response is stale
				if (seq !== this.loadSeq) {
					return false;
				}
				this.state.groups = {
					today: dto?.groups?.today ?? [],
					past: dto?.groups?.past ?? [],
					future: dto?.groups?.future ?? []
				};
				this.state.cursor = {
					today: dto?.cursor?.today ?? null,
					past: dto?.cursor?.past ?? null,
					future: dto?.cursor?.future ?? null
				};
				this.state.counts = {
					...EMPTY_COUNTS,
					...dto?.counts
				};
				this.lastLoadedRequestKey = requestKey;
				return true;
			} catch (error) {
				if (seq === this.loadSeq) {
					this.state.hasError = true;
					console.error(tasks_v2_const.Endpoint.ReplicationAgendaTail, error);
				}
				return false;
			} finally {
				// clear the flag for the current request only: a late response of a previous load would hide
				// the loader while the current one is still in flight
				if (seq === this.loadSeq) {
					this.state.isLoading = false;
				}
			}
		}

		/**
		 * Cursor-based load of the next page of one group (past/future). Returns false when the group is
		 * exhausted (cursor is null) and there is nothing to request.
		 */
		async loadMore(group, props) {
			const requestKey = JSON.stringify(buildAgendaPayload(props));
			if (requestKey !== this.lastLoadedRequestKey) {
				return false;
			}
			const cursor = this.state.cursor[group] ?? null;
			if (cursor === null) {
				return false;
			}
			const seq = this.loadSeq;
			let dto = null;
			try {
				dto = await tasks_v2_lib_apiClient.apiClient.post(tasks_v2_const.Endpoint.ReplicationAgendaTail, buildAgendaPayload(props, {
					group,
					cursor
				}));
			} catch (error) {
				if (seq === this.loadSeq) {
					this.state.hasError = true;
					console.error(tasks_v2_const.Endpoint.ReplicationAgendaTail, error);
				}
				return false;
			}

			// a new initial load started while the page was loading, so the page is stale
			if (seq !== this.loadSeq) {
				return false;
			}
			const page = dto?.groups?.[group] ?? [];
			this.state.groups[group] = [...this.state.groups[group], ...page];
			this.state.cursor[group] = dto?.cursor?.[group] ?? null;
			if (dto?.counts) {
				this.state.counts = {
					...EMPTY_COUNTS,
					...dto.counts
				};
			}
			this.state.hasError = false;
			return true;
		}
	}

	const SECONDS_IN_DAY = 86400;
	const NODE_ICON = Object.freeze({
		[AgendaEffStatus.Completed]: ui_iconSet_api_vue.Solid.CHECK,
		[AgendaEffStatus.Created]: ui_iconSet_api_vue.Solid.REPEAT,
		[AgendaEffStatus.Planned]: ui_iconSet_api_vue.Outline.CLOCK,
		[AgendaEffStatus.Error]: ui_iconSet_api_vue.Solid.CROSS
	});
	const STATUS_LABEL_STYLE = Object.freeze({
		[AgendaEffStatus.Completed]: ui_system_label.LabelStyle.TINTED_SUCCESS,
		[AgendaEffStatus.Created]: ui_system_label.LabelStyle.TINTED,
		[AgendaEffStatus.Planned]: ui_system_label.LabelStyle.TINTED_NO_ACCENT,
		[AgendaEffStatus.Error]: ui_system_label.LabelStyle.TINTED_ALERT
	});

	/**
	 * One agenda entry (DTO-AG1). The interactive root is shared by all variants;
	 * panel/drawer and popover only differ in presentation.
	 */
	// @vue/component
	const AgendaItem = {
		name: 'ReplicationAgendaItem',
		components: {
			BIcon: ui_iconSet_api_vue.BIcon,
			Label: ui_system_label_vue.Label,
			TextMd: ui_system_typography_vue.TextMd,
			Text2Xs: ui_system_typography_vue.Text2Xs,
			Text3Xs: ui_system_typography_vue.Text3Xs,
			UserAvatar: tasks_v2_component_elements_userAvatar.UserAvatar
		},
		props: {
			item: {
				/** @type {{ when, templateId, name, status, taskId, completed, assignee }} */
				type: Object,
				required: true
			},
			scope: {
				type: String,
				required: true
			},
			variant: {
				type: String,
				default: AgendaVariant.Panel
			},
			canOpenRule: {
				type: Boolean,
				default: false
			},
			tzOffset: {
				type: Number,
				default: 0
			}
		},
		emits: ['open'],
		setup() {
			return {
				AgendaScope,
				UserAvatarSize: tasks_v2_component_elements_userAvatar.UserAvatarSize,
				LabelSize: ui_system_label.LabelSize,
				Outline: ui_iconSet_api_vue.Outline
			};
		},
		computed: {
			eff() {
				return effStatus(this.item);
			},
			clickable() {
				return isRealizedItem(this.item) || this.opensTemplate;
			},
			// A planned entry opens its rule only when the container allows that navigation.
			// The popover is a hover preview and never navigates to the rule, whatever the container asks for.
			opensTemplate() {
				return this.canOpenRule && !this.isPopover && this.eff === AgendaEffStatus.Planned && Boolean(this.item.templateId);
			},
			nodeIcon() {
				return NODE_ICON[this.eff];
			},
			nodeIconSize() {
				return this.isDrawer ? 18 : 16;
			},
			labelStyle() {
				return STATUS_LABEL_STYLE[this.eff];
			},
			statusColor() {
				return AgendaStatusColor[this.eff] ?? '';
			},
			statusText() {
				return this.loc(AgendaStatusLocMessage[this.eff] ?? '');
			},
			dateText() {
				return dateLabel(this.item.when, this.tzOffset);
			},
			popoverDateText() {
				return fullDateLabel(Number(this.item.when), this.tzOffset);
			},
			timeText() {
				return timeLabel(this.item.when);
			},
			isPopover() {
				return this.variant === AgendaVariant.Popover;
			},
			isDrawer() {
				return this.variant === AgendaVariant.Drawer;
			},
			showName() {
				return this.scope === AgendaScope.Section;
			},
			mainText() {
				if (this.showName) {
					return this.item.name;
				}

				// the drawer row carries the time inline with the date, the panel row keeps it in the meta line
				return this.isDrawer ? `${this.dateText} · ${this.timeText}` : this.dateText;
			},
			mainTextComponent() {
				return this.isDrawer ? 'TextMd' : 'Text2Xs';
			},
			isToday() {
				return this.viewerDay === this.today;
			},
			isFuture() {
				return this.viewerDay > this.today;
			},
			viewerDay() {
				return Math.floor((Number(this.item.when) + this.tzOffset) / SECONDS_IN_DAY);
			},
			today() {
				return Math.floor((Date.now() / 1000 + this.tzOffset) / SECONDS_IN_DAY);
			},
			assignee() {
				return this.item.assignee ?? null;
			},
			itemTestId() {
				if (!this.clickable) {
					return null;
				}
				const taskId = this.normalizePositiveInteger(this.item.taskId);
				if (taskId !== null) {
					return `tasks-replication-agenda-item-task-${taskId}`;
				}
				const templateId = this.normalizePositiveInteger(this.item.templateId);
				const when = this.normalizePositiveInteger(this.item.when);
				if (templateId === null || when === null) {
					return null;
				}
				return `tasks-replication-agenda-item-template-${templateId}-${when}`;
			}
		},
		methods: {
			normalizePositiveInteger(value) {
				const normalized = Number(value);
				return Number.isSafeInteger(normalized) && normalized > 0 ? normalized : null;
			},
			handleClick() {
				if (this.clickable) {
					this.$emit('open', this.item);
				}
			}
		},
		template: `
		<Component
			:is="clickable ? 'button' : 'div'"
			class="tasks-replication-agenda-item"
			:class="{ '--clickable': clickable, '--section': showName, ['--' + eff]: true }"
			:type="clickable ? 'button' : undefined"
			:data-testid="itemTestId"
			:data-agenda-item-today="isToday ? 'true' : undefined"
			:data-agenda-item-future="isFuture ? 'true' : undefined"
			@click="handleClick"
		>
			<template v-if="isPopover">
				<span
					class="tasks-replication-agenda-item__dot"
					:style="{ background: statusColor }"
					aria-hidden="true"
				></span>
				<span class="tasks-replication-agenda-item__link">
					<Text2Xs class="tasks-replication-agenda-item__date">{{ popoverDateText }}</Text2Xs>
					<Text2Xs class="tasks-replication-agenda-item__time">{{ timeText }}</Text2Xs>
				</span>
				<Text2Xs class="tasks-replication-agenda-item__status">{{ statusText }}</Text2Xs>
				<span class="tasks-replication-agenda-item__chevron">
					<BIcon v-if="clickable" :name="Outline.CHEVRON_RIGHT_S" :size="16" aria-hidden="true"/>
				</span>
			</template>
			<template v-else>
				<span class="tasks-replication-agenda-item__node" :class="'--' + eff">
					<BIcon :name="nodeIcon" :size="nodeIconSize" :color="statusColor" aria-hidden="true"/>
				</span>
				<span class="tasks-replication-agenda-item__body">
					<Component
						:is="mainTextComponent"
						:class="showName
							? 'tasks-replication-agenda-item__name'
							: 'tasks-replication-agenda-item__date'
						"
						wrap="truncate"
					>{{ mainText }}</Component>
					<span class="tasks-replication-agenda-item__meta">
						<Text3Xs v-if="!isDrawer" class="tasks-replication-agenda-item__time">{{ timeText }}</Text3Xs>
						<Label
							class="tasks-replication-agenda-item__status"
							:style="labelStyle"
							:size="LabelSize.XS"
							:value="statusText"
						/>
					</span>
				</span>
				<UserAvatar
					v-if="assignee"
					class="tasks-replication-agenda-item__avatar"
					:src="assignee.avatar || ''"
					:size="UserAvatarSize.S"
					aria-hidden="true"
				/>
				<span v-if="clickable" class="tasks-replication-agenda-item__chevron">
					<BIcon :name="Outline.CHEVRON_RIGHT_S" :size="16" aria-hidden="true"/>
				</span>
			</template>
		</Component>
	`
	};

	// @vue/component
	const AgendaGroup = {
		name: 'ReplicationAgendaGroup',
		components: {
			TextXs: ui_system_typography_vue.TextXs,
			Text2Xs: ui_system_typography_vue.Text2Xs,
			AgendaItem
		},
		props: {
			title: {
				type: String,
				required: true
			},
			items: {
				type: Array,
				default: () => []
			},
			scope: {
				type: String,
				required: true
			},
			variant: {
				type: String,
				default: AgendaVariant.Panel
			},
			canOpenRule: {
				type: Boolean,
				default: false
			},
			card: {
				type: Boolean,
				default: false
			},
			showHeader: {
				type: Boolean,
				default: true
			},
			isToday: {
				type: Boolean,
				default: false
			},
			isFuture: {
				type: Boolean,
				default: false
			},
			tzOffset: {
				type: Number,
				default: 0
			}
		},
		emits: ['open'],
		computed: {
			// the bare number next to the title says nothing to a screen reader (WCAG 1.3.1),
			// so the count is spelled out in the accessible name of the group heading
			headerLabel() {
				const count = this.loc('TASKS_V2_REPLICATION_AGENDA_GROUP_COUNT', {
					'#COUNT#': this.items.length
				});
				return `${this.title}, ${count}`;
			}
		},
		methods: {
			itemKey(item, index) {
				return item.taskId ? `t${item.taskId}` : `${item.templateId}-${item.when}-${index}`;
			}
		},
		template: `
		<div
			class="tasks-replication-agenda-group"
			data-testid="tasks-replication-agenda-group"
			:class="{ '--card': card }"
			:data-agenda-group-today="isToday ? 'true' : undefined"
			:data-agenda-group-future="isFuture ? 'true' : undefined"
		>
			<div v-if="showHeader" class="tasks-replication-agenda-group__header">
				<TextXs tag="h3" accent :aria-label="headerLabel">{{ title }}</TextXs>
				<Text2Xs class="tasks-replication-agenda-group__count" aria-hidden="true">{{ items.length }}</Text2Xs>
			</div>
			<div class="tasks-replication-agenda-group__list">
				<AgendaItem
					v-for="(item, index) in items"
					:key="itemKey(item, index)"
					:item="item"
					:scope="scope"
					:variant="variant"
					:canOpenRule="canOpenRule"
					:tzOffset="tzOffset"
					@open="$emit('open', $event)"
				/>
			</div>
		</div>
	`
	};

	const DAY = 86400;

	// @vue/component
	const AgendaControls = {
		name: 'ReplicationAgendaControls',
		components: {
			BIcon: ui_iconSet_api_vue.BIcon,
			BInput: ui_system_input_vue.BInput,
			TextSm: ui_system_typography_vue.TextSm,
			BMenu: ui_system_menu_vue.BMenu,
			UiButton: ui_vue3_components_button.Button
		},
		props: {
			range: {
				type: Object,
				default: () => ({
					from: null,
					to: null
				})
			},
			statusFilter: {
				type: String,
				default: AgendaEffStatus.All
			},
			counts: {
				type: Object,
				default: () => ({})
			},
			tzOffset: {
				type: Number,
				default: 0
			}
		},
		emits: ['update:range', 'update:statusFilter'],
		setup() {
			return {
				Outline: ui_iconSet_api_vue.Outline,
				InputSize: ui_system_input_vue.InputSize,
				InputDesign: ui_system_input_vue.InputDesign,
				ButtonSize: ui_vue3_components_button.ButtonSize
			};
		},
		data() {
			return {
				isPickerShown: false,
				isMenuShown: false,
				filterButtonNode: null
			};
		},
		computed: {
			fromLabel() {
				return this.toDisplay(this.range?.from);
			},
			toLabel() {
				return this.toDisplay(this.range?.to);
			},
			hasRange() {
				return this.range?.from !== null || this.range?.to !== null;
			},
			isFilterActive() {
				return this.statusFilter !== AgendaEffStatus.All || this.hasRange;
			},
			filterButtonStyle() {
				return this.isFilterActive ? ui_vue3_components_button.AirButtonStyle.FILLED : ui_vue3_components_button.AirButtonStyle.PLAIN_NO_ACCENT;
			},
			chips() {
				return AgendaFilterOrder.filter(key => key !== AgendaEffStatus.Error || (this.counts?.error ?? 0) > 0).map(key => ({
					key,
					label: this.loc(AgendaFilterLocMessage[key] ?? ''),
					count: this.countFor(key)
				}));
			},
			menuOptions() {
				return {
					bindElement: this.filterButtonNode,
					items: this.chips.map(chip => ({
						title: `${chip.label} (${chip.count})`,
						isSelected: chip.key === this.statusFilter,
						onClick: () => this.handleSelectFilter(chip.key)
					}))
				};
			}
		},
		mounted() {
			const button = this.$refs.filterButton?.button;
			this.filterButtonNode = button?.getContainer() ?? null;
			button?.setProps({
				'aria-label': this.loc('TASKS_V2_REPLICATION_AGENDA_FILTER'),
				'aria-haspopup': 'menu',
				'aria-expanded': 'false'
			});
		},
		beforeUnmount() {
			this.datePicker?.destroy?.();
		},
		methods: {
			countFor(key) {
				if (key === AgendaEffStatus.All) {
					return this.counts?.total ?? 0;
				}
				return this.counts?.[key] ?? 0;
			},
			// unix (viewer timezone) -> Date whose UTC getters return the local parts
			toParts(ts) {
				if (ts === null || ts === undefined) {
					return null;
				}
				const date = new Date((ts + this.tzOffset) * 1000);
				return {
					y: date.getUTCFullYear(),
					m: date.getUTCMonth() + 1,
					d: date.getUTCDate()
				};
			},
			// unix (viewer timezone) -> DD.MM.YYYY
			toDisplay(ts) {
				const parts = this.toParts(ts);
				if (!parts) {
					return '';
				}
				const dd = String(parts.d).padStart(2, '0');
				const mm = String(parts.m).padStart(2, '0');
				return `${dd}.${mm}.${parts.y}`;
			},
			// y/m/d (viewer timezone) -> unix start of the day, or its end for the range end
			toUnix(y, m, d, endOfDay) {
				const base = Math.floor(Date.UTC(y, m - 1, d) / 1000) - this.tzOffset;
				return endOfDay ? base + DAY - 1 : base;
			},
			getDatePicker() {
				this.handlePickerChangedDebounced ??= main_core.Runtime.debounce(this.handlePickerChanged, 10, this);
				this.datePicker ??= new ui_datePicker.DatePicker({
					enableTime: false,
					selectionMode: 'range',
					events: {
						[ui_datePicker.DatePickerEvent.SELECT]: this.handlePickerChangedDebounced,
						[ui_datePicker.DatePickerEvent.DESELECT]: this.handlePickerChangedDebounced,
						onShow: () => {
							this.isPickerShown = true;
						},
						onHide: () => {
							this.isPickerShown = false;
						}
					},
					popupOptions: {
						animation: 'fading',
						targetContainer: document.body
					}
				});
				return this.datePicker;
			},
			handleDateClick({
				currentTarget
			}) {
				const datePicker = this.getDatePicker();
				datePicker.setTargetNode(currentTarget);
				this.syncPickerSelection();
				datePicker.show();
			},
			// reflect the current range in the picker (local midnight, as DatePicker expects)
			syncPickerSelection() {
				const datePicker = this.getDatePicker();
				const fromParts = this.toParts(this.range?.from);
				const toParts = this.toParts(this.range?.to);
				const options = {
					emitEvents: false
				};
				if (!fromParts && !toParts) {
					datePicker.deselectAll(options);
					return;
				}
				const start = fromParts ? new Date(fromParts.y, fromParts.m - 1, fromParts.d) : null;
				const end = toParts ? new Date(toParts.y, toParts.m - 1, toParts.d) : null;
				datePicker.selectRange((start ?? end).getTime(), start ? end?.getTime() ?? null : null, options);
			},
			handlePickerChanged() {
				const start = this.datePicker.getRangeStart();
				const end = this.datePicker.getRangeEnd();
				this.$emit('update:range', {
					from: start ? this.toUnix(start.getFullYear(), start.getMonth() + 1, start.getDate(), false) : null,
					to: end ? this.toUnix(end.getFullYear(), end.getMonth() + 1, end.getDate(), true) : null
				});
			},
			handleClearRange() {
				this.getDatePicker().deselectAll({
					emitEvents: false
				});
				this.$emit('update:range', {
					from: null,
					to: null
				});
			},
			handleSelectFilter(key) {
				this.isMenuShown = false;
				this.$emit('update:statusFilter', key);
			}
		},
		template: `
		<div class="tasks-replication-agenda-controls">
			<TextSm class="tasks-replication-agenda-controls__period-label">{{ loc('TASKS_V2_REPLICATION_AGENDA_PERIOD') }}</TextSm>
			<BInput
				class="tasks-replication-agenda-controls__date"
				:modelValue="fromLabel"
				:size="InputSize.Sm"
				:design="InputDesign.Grey"
				:ariaLabel="loc('TASKS_V2_REPLICATION_AGENDA_PERIOD_FROM')"
				:placeholder="loc('TASKS_V2_REPLICATION_AGENDA_PERIOD_FROM')"
				:icon="Outline.CALENDAR_WITH_SLOTS"
				:active="isPickerShown"
				clickable
				@click="handleDateClick"
			/>
			<span class="tasks-replication-agenda-controls__dash">—</span>
			<BInput
				class="tasks-replication-agenda-controls__date"
				:modelValue="toLabel"
				:size="InputSize.Sm"
				:design="InputDesign.Grey"
				:ariaLabel="loc('TASKS_V2_REPLICATION_AGENDA_PERIOD_TO')"
				:placeholder="loc('TASKS_V2_REPLICATION_AGENDA_PERIOD_TO')"
				:icon="Outline.CALENDAR_WITH_SLOTS"
				:active="isPickerShown"
				clickable
				@click="handleDateClick"
			/>
			<button
				v-if="hasRange"
				class="tasks-replication-agenda-controls__reset"
				type="button"
				:aria-label="loc('TASKS_V2_REPLICATION_AGENDA_PERIOD_RESET')"
				:title="loc('TASKS_V2_REPLICATION_AGENDA_PERIOD_RESET')"
				@click="handleClearRange"
			>
				<BIcon
					:name="Outline.CROSS_M"
					:size="16"
					color="var(--ui-color-base-4)"
					hoverableAlt
					aria-hidden="true"
				/>
			</button>
			<div class="tasks-replication-agenda-controls__funnel">
				<UiButton
					ref="filterButton"
					:size="ButtonSize.SMALL"
					:style="filterButtonStyle"
					:leftIcon="Outline.FILTER_FUNNEL"
					@click="isMenuShown = !isMenuShown"
				/>
				<span
					v-if="isFilterActive"
					class="tasks-replication-agenda-controls__funnel-dot"
					aria-hidden="true"
				></span>
				<BMenu
					v-if="isMenuShown"
					:options="menuOptions"
					@close="isMenuShown = false"
				/>
			</div>
		</div>
	`
	};

	// distance to the bottom of the scroll (px) that triggers loading of the next page
	const SCROLL_THRESHOLD = 120;

	/**
	 * Shared agenda component. Self-contained: it fetches its own data (agenda-store over
	 * Endpoint.ReplicationAgendaTail) and renders it in three presentations (panel/popover/drawer);
	 * a change of any prop the request depends on triggers an internal reload.
	 */
	// @vue/component
	const ReplicationAgenda = {
		name: 'ReplicationAgenda',
		components: {
			BIcon: ui_iconSet_api_vue.BIcon,
			UiIllustration: ui_system_illustration_vue.Illustration,
			HeadlineMd: ui_system_typography_vue.HeadlineMd,
			HeadlineSm: ui_system_typography_vue.HeadlineSm,
			HeadlineXs: ui_system_typography_vue.HeadlineXs,
			TextMd: ui_system_typography_vue.TextMd,
			TextSm: ui_system_typography_vue.TextSm,
			TextXs: ui_system_typography_vue.TextXs,
			BLine: ui_system_skeleton_vue.BLine,
			Alert: ui_system_alert_vue.Alert,
			UiButton: ui_vue3_components_button.Button,
			AgendaGroup,
			AgendaControls
		},
		props: {
			scope: {
				type: String,
				default: AgendaScope.Section
			},
			templateId: {
				type: Number,
				default: null
			},
			// allows navigating to the rule template from a scheduled item (open-rule): containers declare it
			// where the template card is not open yet
			canOpenRule: {
				type: Boolean,
				default: false
			},
			roleId: {
				type: String,
				default: null
			},
			replicateActive: {
				type: Boolean,
				default: true
			},
			replicateStatus: {
				type: String,
				default: null
			},
			search: {
				type: String,
				default: ''
			},
			filter: {
				type: Object,
				default: () => ({})
			},
			// the host grid slice is narrowed by its own filter (search, role, paused rules)
			sliceFiltered: {
				type: Boolean,
				default: false
			},
			range: {
				type: Object,
				default: () => ({
					from: null,
					to: null
				})
			},
			statusFilter: {
				type: String,
				default: AgendaEffStatus.All
			},
			grouping: {
				type: String,
				default: AgendaGrouping.Day
			},
			// popup window scale (day/week/month): drives the header label
			granularity: {
				type: String,
				default: AgendaGranularity.Week
			},
			variant: {
				type: String,
				default: AgendaVariant.Panel
			},
			tzOffset: {
				type: Number,
				default: 0
			},
			readonly: {
				type: Boolean,
				default: false
			},
			limit: {
				type: Number,
				default: 20
			},
			title: {
				type: String,
				default: ''
			},
			showClose: {
				type: Boolean,
				default: false
			}
		},
		emits: ['open-task', 'open-rule', 'close', 'update:range', 'update:statusFilter'],
		setup() {
			return {
				Outline: ui_iconSet_api_vue.Outline,
				IllustrationName: ui_system_illustration_vue.IllustrationName,
				AgendaScope,
				AgendaVariant,
				AgendaGrouping,
				AlertDesign: ui_system_alert.AlertDesign,
				AirButtonStyle: ui_vue3_components_button.AirButtonStyle,
				ButtonSize: ui_vue3_components_button.ButtonSize
			};
		},
		data() {
			return {
				isLoadingMore: false
			};
		},
		computed: {
			state() {
				return this.store.state;
			},
			counts() {
				return this.state.counts;
			},
			isLoading() {
				return this.state.isLoading;
			},
			hasError() {
				return this.state.hasError;
			},
			flatItems() {
				return flattenGroups(this.state.groups);
			},
			isEmpty() {
				return !this.isLoading && !this.hasError && this.flatItems.length === 0;
			},
			hasFutureContinuation() {
				return this.state.cursor[AgendaGroup$1.Future] !== null;
			},
			// any narrowing or a future beyond the window keeps the generic empty state with its actions
			showPanelEmptyState() {
				return this.isEmpty && this.variant === AgendaVariant.Panel && !this.sliceFiltered && this.statusFilter === AgendaEffStatus.All && (this.range?.from ?? null) === null && (this.range?.to ?? null) === null && !this.hasFutureContinuation;
			},
			// grouping='day': flat list of day groups (panel)
			dayGroups() {
				return groupByDay(this.flatItems, this.nowTs, this.tzOffset);
			},
			// grouping='week', drawer: history (past) and upcoming sections
			weekSections() {
				const {
					past,
					upcoming
				} = splitHistoryUpcoming(this.flatItems);
				return {
					past: groupByWeek(past, this.tzOffset, 'p'),
					upcoming: groupByWeek(upcoming, this.tzOffset, 'u'),
					upcomingCount: upcoming.length
				};
			},
			// grouping='week', popover: single read-only flow of weeks
			weekGroups() {
				return groupByWeek(this.flatItems, this.tzOffset, 'w');
			},
			useWeek() {
				return this.grouping === AgendaGrouping.Week;
			},
			useCards() {
				return this.variant === AgendaVariant.Drawer;
			},
			showControls() {
				return !this.readonly && this.variant !== AgendaVariant.Popover;
			},
			// the popover row carries its own date, so the group heading above it only repeats it
			showGroupHeaders() {
				return this.variant !== AgendaVariant.Popover;
			},
			todayCount() {
				return this.state.groups.today.length;
			},
			popoverSummary() {
				const completed = this.counts.completed ?? 0;
				const created = this.counts.created ?? 0;
				return this.loc('TASKS_V2_REPLICATION_AGENDA_POPOVER_SUMMARY').replace('#COMPLETED#', String(completed)).replace('#CREATED#', String(created));
			},
			popoverRangeLabel() {
				if (this.range?.from === null || this.range?.to === null) {
					return '';
				}
				if (this.granularity === AgendaGranularity.Day) {
					return dayShortLabel(this.range.from, this.tzOffset);
				}
				if (this.granularity === AgendaGranularity.Month) {
					return this.monthLabel(this.range.from);
				}
				return rangeLabel(this.range.from, this.range.to, this.tzOffset);
			},
			emptyText() {
				return this.loc(AgendaEmptyLocMessage[this.statusFilter] ?? AgendaEmptyLocMessage[AgendaEffStatus.All]);
			},
			requestKey() {
				return JSON.stringify({
					scope: this.scope,
					templateId: this.templateId,
					roleId: this.roleId,
					replicateActive: this.replicateActive,
					replicateStatus: this.scope === AgendaScope.Section ? this.replicateStatus : null,
					search: this.scope === AgendaScope.Section ? this.search.trim() : null,
					filter: this.scope === AgendaScope.Section ? this.filter : null,
					from: this.range?.from ?? null,
					to: this.range?.to ?? null,
					statusFilter: this.statusFilter,
					tzOffset: this.tzOffset,
					limit: this.limit
				});
			}
		},
		watch: {
			requestKey() {
				void this.reload();
			}
		},
		created() {
			// store is a non-reactive container with its own reactive state (no private #fields)
			this.store = new AgendaStore();
			this.nowTs = Math.floor(Date.now() / 1000);
			this.hasInitialScroll = false;
		},
		mounted() {
			void this.reload();
		},
		methods: {
			buildProps() {
				return {
					scope: this.scope,
					templateId: this.templateId,
					roleId: this.roleId,
					replicateActive: this.replicateActive,
					replicateStatus: this.replicateStatus,
					search: this.search,
					filter: this.filter,
					range: this.range,
					statusFilter: this.statusFilter,
					tzOffset: this.tzOffset,
					limit: this.limit
				};
			},
			async reload() {
				const requestKey = this.requestKey;
				this.nowTs = Math.floor(Date.now() / 1000);
				const loaded = await this.store.load(this.buildProps());
				if (!loaded || this.variant === AgendaVariant.Popover || this.hasInitialScroll) {
					return;
				}
				await this.$nextTick();
				if (requestKey !== this.requestKey || this.variant === AgendaVariant.Popover) {
					return;
				}
				this.hasInitialScroll = this.positionInitialScroll();
			},
			positionInitialScroll() {
				const scrollContainer = this.$refs.scroll;
				if (!scrollContainer) {
					return false;
				}
				const todayItem = scrollContainer.querySelector('[data-agenda-item-today]');
				const futureItem = scrollContainer.querySelector('[data-agenda-item-future]');
				const target = scrollContainer.querySelector('[data-agenda-group-today]') ?? todayItem?.closest('.tasks-replication-agenda-group') ?? todayItem ?? scrollContainer.querySelector('[data-agenda-group-future]') ?? futureItem?.closest('.tasks-replication-agenda-group') ?? futureItem;
				if (!target) {
					scrollContainer.scrollTop = scrollContainer.scrollHeight;
					return true;
				}
				const scrollRect = scrollContainer.getBoundingClientRect();
				const targetRect = target.getBoundingClientRect();
				scrollContainer.scrollTop += targetRect.top - scrollRect.top;
				return true;
			},
			async handleScroll(event) {
				if (this.isLoadingMore || this.hasError) {
					return;
				}
				const el = event.target;
				const reachedBottom = el.scrollTop + el.clientHeight >= el.scrollHeight - SCROLL_THRESHOLD;
				if (!reachedBottom) {
					return;
				}
				this.isLoadingMore = true;
				try {
					const props = this.buildProps();
					for (const group of AgendaLazyGroups) {
						// eslint-disable-next-line no-await-in-loop
						await this.store.loadMore(group, props);
						if (this.hasError) {
							break;
						}
					}
				} finally {
					this.isLoadingMore = false;
				}
			},
			async handleLoadLater() {
				if (this.isLoadingMore || this.hasError || !this.hasFutureContinuation) {
					return;
				}
				this.isLoadingMore = true;
				try {
					await this.store.loadMore(AgendaGroup$1.Future, this.buildProps());
				} finally {
					this.isLoadingMore = false;
				}
			},
			handleOpen(item) {
				if (isRealizedItem(item)) {
					this.$emit('open-task', item.taskId);
				} else {
					this.$emit('open-rule', item.templateId);
				}
			},
			handleUpdateRange(range) {
				this.$emit('update:range', range);
			},
			handleUpdateStatusFilter(value) {
				this.$emit('update:statusFilter', value);
			},
			// header of the month-scale popup; viewer-tz month parts -> local date for DateTimeFormat,
			// following the PeriodsRow pattern
			monthLabel(fromTs) {
				const viewerTz = new Date((fromTs + this.tzOffset) * 1000);
				const local = new Date(viewerTz.getUTCFullYear(), viewerTz.getUTCMonth(), 1);
				return main_core.Text.capitalize(main_date.DateTimeFormat.format('F Y', local));
			}
		},
		template: `
		<div
			class="tasks-replication-agenda"
			data-testid="tasks-replication-agenda"
			:class="'--' + variant"
			:aria-busy="isLoading || isLoadingMore ? 'true' : undefined"
		>
			<div v-if="variant === AgendaVariant.Panel" class="tasks-replication-agenda__head">
				<HeadlineXs tag="h2">{{ loc('TASKS_V2_REPLICATION_AGENDA_TITLE') }}</HeadlineXs>
				<span v-if="todayCount > 0" class="tasks-replication-agenda__badge">
					{{ loc('TASKS_V2_REPLICATION_AGENDA_TODAY_BADGE').replace('#COUNT#', todayCount) }}
				</span>
				<button
					class="tasks-replication-agenda__close"
					data-testid="tasks-replication-agenda-close"
					type="button"
					:aria-label="loc('TASKS_V2_REPLICATION_AGENDA_CLOSE')"
					@click="$emit('close')"
				>
					<BIcon
						:name="Outline.CROSS_L"
						:size="20"
						hoverableAlt
						aria-hidden="true"
					/>
				</button>
			</div>

			<div v-else-if="variant === AgendaVariant.Drawer" class="tasks-replication-agenda__head --drawer">
				<div class="tasks-replication-agenda__head-titles">
					<HeadlineMd tag="h2">{{ loc('TASKS_V2_REPLICATION_AGENDA_DRAWER_TITLE') }}</HeadlineMd>
					<TextSm v-if="title" class="tasks-replication-agenda__subtitle">{{ title }}</TextSm>
				</div>
				<button
					v-if="showClose"
					class="tasks-replication-agenda__close"
					data-testid="tasks-replication-agenda-close"
					type="button"
					:aria-label="loc('TASKS_V2_REPLICATION_AGENDA_CLOSE')"
					@click="$emit('close')"
				>
					<BIcon
						:name="Outline.CROSS_L"
						:size="20"
						hoverableAlt
						aria-hidden="true"
					/>
				</button>
			</div>

			<div v-else class="tasks-replication-agenda__head --popover">
				<TextSm tag="h2" accent>{{ popoverRangeLabel }}</TextSm>
				<TextXs class="tasks-replication-agenda__summary">{{ popoverSummary }}</TextXs>
			</div>

			<AgendaControls
				v-if="showControls"
				:range="range"
				:statusFilter="statusFilter"
				:counts="counts"
				:tzOffset="tzOffset"
				@update:range="handleUpdateRange"
				@update:statusFilter="handleUpdateStatusFilter"
			/>

			<div
				ref="scroll"
				class="tasks-replication-agenda__scroll"
				data-testid="tasks-replication-agenda-list"
				:class="{ '--panel-empty': showPanelEmptyState }"
				@scroll="handleScroll"
			>
				<div
					v-if="hasError"
					class="tasks-replication-agenda__error"
					data-testid="tasks-replication-agenda-load-error"
					role="alert"
				>
					<Alert :design="AlertDesign.tintedAlert">
						<div class="tasks-replication-agenda__error-content">
							<span>{{ loc('TASKS_V2_REPLICATION_AGENDA_LOAD_ERROR') }}</span>
							<UiButton
								:text="loc('TASKS_V2_REPLICATION_AGENDA_RETRY')"
								:size="ButtonSize.SMALL"
								:style="AirButtonStyle.TINTED"
								:dataset="{ testid: 'tasks-replication-agenda-load-error-retry' }"
								@click="reload"
							/>
						</div>
					</Alert>
				</div>
				<div
					v-if="isLoading"
					class="tasks-replication-agenda__loader"
					role="status"
					aria-live="polite"
				>
					<span class="tasks-replication-agenda__loader-status">
						{{ loc('TASKS_V2_REPLICATION_AGENDA_LOADING') }}
					</span>
					<BLine v-for="n in 4" :key="n" :height="44" :radius="8"/>
				</div>

				<div
					v-else-if="showPanelEmptyState"
					class="tasks-replication-agenda__panel-empty"
					data-testid="recurring-empty-no-schedule-body"
				>
					<UiIllustration
						data-testid="recurring-empty-no-schedule-image"
						:name="IllustrationName.USER_SCHEDULE"
						:size="112"
						aria-label=""
					/>
					<HeadlineMd
						class="tasks-replication-agenda__panel-empty-title"
						data-testid="recurring-empty-no-schedule-title"
						tag="h3"
						align="center"
					>
						{{ loc('TASKS_V2_REPLICATION_AGENDA_PANEL_EMPTY_TITLE') }}
					</HeadlineMd>
					<TextMd
						class="tasks-replication-agenda__panel-empty-description"
						data-testid="recurring-empty-no-schedule-desc"
						align="center"
					>
						{{ loc('TASKS_V2_REPLICATION_AGENDA_PANEL_EMPTY_DESCRIPTION') }}
					</TextMd>
				</div>

				<div v-else-if="isEmpty" class="tasks-replication-agenda__empty">
					<BIcon
						:name="Outline.CALENDAR"
						:size="40"
						color="var(--ui-color-base-40)"
						aria-hidden="true"
					/>
					<TextSm align="center">{{ emptyText }}</TextSm>
					<UiButton
						v-if="hasFutureContinuation"
						:text="loc('TASKS_V2_REPLICATION_AGENDA_LOAD_LATER')"
						:size="ButtonSize.SMALL"
						:style="AirButtonStyle.TINTED"
						:loading="isLoadingMore"
						:disabled="isLoadingMore"
						:dataset="{ testid: 'tasks-replication-agenda-load-later' }"
						@click="handleLoadLater"
					/>
				</div>

				<template v-else-if="flatItems.length > 0 && useWeek && variant === AgendaVariant.Drawer">
					<AgendaGroup
						v-for="group in weekSections.past"
						:key="group.key"
						:title="group.title"
						:items="group.items"
						:scope="scope"
						:variant="variant"
						:canOpenRule="canOpenRule"
						:showHeader="showGroupHeaders"
						:tzOffset="tzOffset"
						card
						@open="handleOpen"
					/>
					<div v-if="weekSections.upcomingCount > 0" class="tasks-replication-agenda__section-title">
						<TextXs tag="h3" accent>{{ loc('TASKS_V2_REPLICATION_AGENDA_UPCOMING') }}</TextXs>
						<TextXs class="tasks-replication-agenda__section-count">{{ weekSections.upcomingCount }}</TextXs>
					</div>
					<AgendaGroup
						v-for="group in weekSections.upcoming"
						:key="group.key"
						:title="group.title"
						:items="group.items"
						:scope="scope"
						:variant="variant"
						:canOpenRule="canOpenRule"
						:showHeader="showGroupHeaders"
						:tzOffset="tzOffset"
						card
						@open="handleOpen"
					/>
				</template>

				<template v-else-if="flatItems.length > 0 && useWeek">
					<AgendaGroup
						v-for="group in weekGroups"
						:key="group.key"
						:title="group.title"
						:items="group.items"
						:scope="scope"
						:variant="variant"
						:canOpenRule="canOpenRule"
						:showHeader="showGroupHeaders"
						:tzOffset="tzOffset"
						@open="handleOpen"
					/>
				</template>

				<template v-else-if="flatItems.length > 0">
					<AgendaGroup
						v-for="group in dayGroups"
						:key="group.key"
						:title="group.title"
						:items="group.items"
						:scope="scope"
						:variant="variant"
						:canOpenRule="canOpenRule"
						:showHeader="showGroupHeaders"
						:isToday="group.isToday"
						:isFuture="group.isFuture"
						:tzOffset="tzOffset"
						@open="handleOpen"
					/>
				</template>
			</div>
		</div>
	`
	};

	exports.AgendaEffStatus = AgendaEffStatus;
	exports.AgendaGranularity = AgendaGranularity;
	exports.AgendaGrouping = AgendaGrouping;
	exports.AgendaScope = AgendaScope;
	exports.AgendaStatus = AgendaStatus;
	exports.AgendaVariant = AgendaVariant;
	exports.ReplicationAgenda = ReplicationAgenda;
	exports.bucketKeyToRange = bucketKeyToRange;
	exports.bucketKeyToWeekRange = bucketKeyToWeekRange;

})(this.BX.Tasks.V2.Component = this.BX.Tasks.V2.Component || {}, BX, BX.Main, BX.UI.IconSet, window, BX.UI.System.Typography.Vue, BX.UI.System.Illustration.Vue, BX.UI.System.Skeleton.Vue, BX.UI.System.Alert.Vue, BX.UI.System.Alert, BX.Vue3.Components, BX.Vue3, BX.Tasks.V2.Lib, BX.Tasks.V2.Const, BX.Tasks.V2.Lib, window, BX.UI.System.Label.Vue, BX.UI.System.Label, BX.Tasks.V2.Component.Elements, BX.UI.DatePicker, BX.UI.System.Input.Vue, BX.UI.System.Menu);
//# sourceMappingURL=replication-agenda.bundle.js.map
