/* eslint-disable */
this.BX = this.BX || {};
this.BX.Note = this.BX.Note || {};
(function (exports, ui_system_checkbox, ui_iconSet_outline, main_core, note_ui_avatarStack, main_date, ui_iconSet_api_vue, note_ui_loader, note_client, note_ui_popoverPosition, note_ui_backlinks, main_core_events, ui_iconSet_solid, pull_client, ui_notification, note_ui_notify, ui_vue3, ui_cnt, ui_switcher, ui_a11y, ui_vue3_components_button, ui_vue3_components_counter, ui_vue3_components_switcher, ui_system_typography_vue, ui_system_tooltip, ui_system_label, ui_system_chip_vue, ui_system_radiobutton, ui_system_radiobutton_vue, ui_system_checkbox_vue, ui_system_label_vue, ui_hint, ui_system_illustration, ui_system_illustration_vue) {
	'use strict';

	// Which of the three calendar branches a timestamp falls into. The activity chip needs the branch
	// itself and not only its printed form: the phrase for a near day carries the day inside its own
	// text (NOTE_UI_DOCUMENT_HISTORY_ACTIVITY_CHANGED_TODAY) while the phrase for an older event takes the day as #DATE#,
	// so the caller has to know which of the two it is holding before it can substitute anything.
	const ActivityDayKind = Object.freeze({
		Today: 'today',
		Yesterday: 'yesterday',
		Date: 'date'
	});
	// [Date format fix] Shared day+time convention across the whole hub (views popover, activity
	// chip, history tiles) — same helper as tasks.v2's own "who viewed" control:
	// tasks/install/js/tasks/v2/component/tasks-user-actions-demonstrator/src/tasks-user-actions-demonstrator.js:123-144.
	//
	// The previous convention here, DateTimeFormat.format('x', ts), resolves through the 'sago'/
	// 'iago' branches for anything under an hour old and prints a "N seconds ago" label for a just-now
	// timestamp — a real bug for a hub whose whole point is showing fresh activity. This format
	// buckets by calendar day instead (localized "today, HH:MM" / "yesterday, HH:MM" / "Jul 7, HH:MM"), so a
	// fresh event never renders as "0 ...".
	function formatActivityTimestamp(ts) {
		const {
			date,
			time
		} = describeActivityTimestamp(ts);
		return `${date} ${time}`;
	}

	// The same day+time convention, but the day and the time come back separately, together with the
	// calendar branch they were taken from. That is what lets a caller fill a localized phrase with its
	// own #DATE# / #TIME# placeholders instead of gluing the two parts with a separator picked by JS:
	// which separator — and which word order — belongs between a day and a time is a property of the
	// language, not of this hub ("сегодня в 22:38", "today at 10:38 pm", "heute um 22:38"). Gluing is how
	// en ended up reading "Modified on today 10:38 pm".
	function describeActivityTimestamp(ts) {
		const date = new Date(ts * 1000);
		const kind = detectDayKind(date);
		return {
			kind,
			date: formatDay(date, kind),
			time: formatTime(ts)
		};
	}

	// Time-only, in the portal's SHORT_TIME_FORMAT (12h/24h per the portal setting). Used by the
	// history tile, whose calendar day is already shown by the sticky group date header — so the tile
	// itself only needs the time. Do NOT hardcode 'H:i' here: that forced 24h and ignored the portal
	// setting.
	function formatTime(ts) {
		return main_date.DateTimeFormat.format(main_date.DateTimeFormat.getFormat('SHORT_TIME_FORMAT'), new Date(ts * 1000));
	}

	// Calendar-day boundaries exactly as main.date computes them for its own 'today' / 'yesterday'
	// format intervals (date-time-format.js, non-UTC path): local midnight of the current day and of
	// the day before it. Reproduced rather than re-derived, so this hub's notion of "today" can never
	// drift from the one DateTimeFormat prints.
	function detectDayKind(date) {
		const now = new Date();
		const year = now.getFullYear();
		const month = now.getMonth();
		const day = now.getDate();
		const todayStart = new Date(year, month, day, 0, 0, 0, 0);
		const tomorrowStart = new Date(year, month, day + 1, 0, 0, 0, 0);
		if (date >= todayStart && date < tomorrowStart) {
			return ActivityDayKind.Today;
		}
		const yesterdayStart = new Date(year, month, day - 1, 0, 0, 0, 0);
		if (date >= yesterdayStart && date < todayStart) {
			return ActivityDayKind.Yesterday;
		}
		return ActivityDayKind.Date;
	}
	function formatDay(date, kind) {
		// 'today' / 'yesterday' are main.date's own relative-day tokens (FD_TODAY / FD_YESTERDAY), so the
		// word itself still comes from the locale. They are not culture date patterns, which is why they
		// are spelled out here while every real pattern below goes through getFormat().
		if (kind === ActivityDayKind.Today) {
			return main_date.DateTimeFormat.format('today', date);
		}
		if (kind === ActivityDayKind.Yesterday) {
			return main_date.DateTimeFormat.format('yesterday', date);
		}

		// Full month name instead of the abbreviated one: the day is now read as part of a sentence
		// ("Изменён 7 июля в 22:38"), and a clipped "7 июл" inside a phrase reads like a table cell.
		// That clipped form is exactly what the previous pair, DAY_SHORT_MONTH_FORMAT /
		// MEDIUM_DATE_FORMAT, printed.
		const isCurrentYear = date.getFullYear() === new Date().getFullYear();
		const dayFormat = isCurrentYear ? main_date.DateTimeFormat.getFormat('DAY_MONTH_FORMAT') : main_date.DateTimeFormat.getFormat('LONG_DATE_FORMAT');
		return main_date.DateTimeFormat.format(dayFormat, date);
	}

	// A snapshot is cleaned once it outlives the retention period of the module, and the note names that
	// period. Retention can be switched off, and then the reason is unknown: the note says only that the
	// content is gone.
	function buildUnavailableNote() {
		const note = main_core.Loc.getMessage('NOTE_UI_DOCUMENT_HISTORY_UNAVAILABLE_NOTE');
		const days = Number(main_core.Extension.getSettings('note.ui.document-history').get('versionTtlDays'));
		if (!Number.isInteger(days) || days <= 0) {
			return note;
		}
		return main_core.Loc.getMessagePlural('NOTE_UI_DOCUMENT_HISTORY_UNAVAILABLE_TTL_NOTE', days, {
			'#DAYS#': String(days)
		});
	}

	// Owned by this extension: activity-line / views-widget / version-timeline read their strings
	// from this single dictionary (see their `messages` prop) — callers (note.editor) only need
	// to build it once and hand it down, they no longer own these lang keys themselves.
	function createHistoryMessages() {
		return {
			loading: main_core.Loc.getMessage('NOTE_UI_DOCUMENT_HISTORY_LOADING'),
			historyCoAuthorsTitle: main_core.Loc.getMessage('NOTE_UI_DOCUMENT_HISTORY_CO_AUTHORS_TITLE'),
			activityOpenHistory: main_core.Loc.getMessage('NOTE_UI_DOCUMENT_HISTORY_ACTIVITY_OPEN_HISTORY'),
			// One whole chip signature per calendar branch — the reason is in format-date.js. These stay RAW
			// with their #DATE# / #TIME# placeholders: the dictionary is built once, while the signature is
			// recomputed on every live change — the values are substituted by the component that has them.
			activityChangedToday: main_core.Loc.getMessage('NOTE_UI_DOCUMENT_HISTORY_ACTIVITY_CHANGED_TODAY'),
			activityChangedYesterday: main_core.Loc.getMessage('NOTE_UI_DOCUMENT_HISTORY_ACTIVITY_CHANGED_YESTERDAY'),
			activityChangedAtDate: main_core.Loc.getMessage('NOTE_UI_DOCUMENT_HISTORY_ACTIVITY_CHANGED_AT_DATE'),
			activityCreatedToday: main_core.Loc.getMessage('NOTE_UI_DOCUMENT_HISTORY_ACTIVITY_CREATED_TODAY'),
			activityCreatedYesterday: main_core.Loc.getMessage('NOTE_UI_DOCUMENT_HISTORY_ACTIVITY_CREATED_YESTERDAY'),
			activityCreatedAtDate: main_core.Loc.getMessage('NOTE_UI_DOCUMENT_HISTORY_ACTIVITY_CREATED_AT_DATE'),
			activityViews: main_core.Loc.getMessage('NOTE_UI_DOCUMENT_HISTORY_ACTIVITY_VIEWS'),
			activitySubscribe: main_core.Loc.getMessage('NOTE_UI_DOCUMENT_HISTORY_ACTIVITY_SUBSCRIBE'),
			activitySubscribedSelf: main_core.Loc.getMessage('NOTE_UI_DOCUMENT_HISTORY_ACTIVITY_SUBSCRIBED_SELF'),
			activitySubscribedSubtree: main_core.Loc.getMessage('NOTE_UI_DOCUMENT_HISTORY_ACTIVITY_SUBSCRIBED_SUBTREE'),
			activitySubscribedInheritedSubtree: main_core.Loc.getMessage('NOTE_UI_DOCUMENT_HISTORY_ACTIVITY_SUBSCRIBED_INHERITED_SUBTREE'),
			activitySubscribedInheritedCollection: main_core.Loc.getMessage('NOTE_UI_DOCUMENT_HISTORY_ACTIVITY_SUBSCRIBED_INHERITED_COLLECTION'),
			activityMuted: main_core.Loc.getMessage('NOTE_UI_DOCUMENT_HISTORY_ACTIVITY_MUTED'),
			// Stable accessible name of the bell in its toggle form - the state is announced by
			// `aria-pressed`, and the same function is named the same way in the rows of the sidebar.
			activityNotifyState: main_core.Loc.getMessage('NOTE_UI_DOCUMENT_HISTORY_ACTIVITY_NOTIFY_STATE'),
			activityFavoriteOn: main_core.Loc.getMessage('NOTE_UI_DOCUMENT_HISTORY_ACTIVITY_FAVORITE_ON'),
			activityFavoriteOff: main_core.Loc.getMessage('NOTE_UI_DOCUMENT_HISTORY_ACTIVITY_FAVORITE_OFF'),
			activityFavoriteState: main_core.Loc.getMessage('NOTE_UI_DOCUMENT_HISTORY_ACTIVITY_FAVORITE_STATE'),
			favoriteAddError: main_core.Loc.getMessage('NOTE_UI_DOCUMENT_HISTORY_FAVORITE_ADD_ERROR'),
			favoriteRemoveError: main_core.Loc.getMessage('NOTE_UI_DOCUMENT_HISTORY_FAVORITE_REMOVE_ERROR'),
			subscriptionTitle: main_core.Loc.getMessage('NOTE_UI_DOCUMENT_HISTORY_SUBSCRIPTION_TITLE'),
			subscriptionScopeSelf: main_core.Loc.getMessage('NOTE_UI_DOCUMENT_HISTORY_SUBSCRIPTION_SCOPE_SELF'),
			subscriptionScopeSelfDesc: main_core.Loc.getMessage('NOTE_UI_DOCUMENT_HISTORY_SUBSCRIPTION_SCOPE_SELF_DESC'),
			subscriptionScopeSubtree: main_core.Loc.getMessage('NOTE_UI_DOCUMENT_HISTORY_SUBSCRIPTION_SCOPE_SUBTREE'),
			subscriptionScopeSubtreeDesc: main_core.Loc.getMessage('NOTE_UI_DOCUMENT_HISTORY_SUBSCRIPTION_SCOPE_SUBTREE_DESC'),
			subscriptionOff: main_core.Loc.getMessage('NOTE_UI_DOCUMENT_HISTORY_SUBSCRIPTION_OFF'),
			subscriptionInheritedSubtree: main_core.Loc.getMessage('NOTE_UI_DOCUMENT_HISTORY_SUBSCRIPTION_INHERITED_SUBTREE'),
			subscriptionInheritedCollection: main_core.Loc.getMessage('NOTE_UI_DOCUMENT_HISTORY_SUBSCRIPTION_INHERITED_COLLECTION'),
			subscriptionInheritedSubtreeGeneric: main_core.Loc.getMessage('NOTE_UI_DOCUMENT_HISTORY_SUBSCRIPTION_INHERITED_SUBTREE_GENERIC'),
			subscriptionInheritedCollectionGeneric: main_core.Loc.getMessage('NOTE_UI_DOCUMENT_HISTORY_SUBSCRIPTION_INHERITED_COLLECTION_GENERIC'),
			subscriptionMute: main_core.Loc.getMessage('NOTE_UI_DOCUMENT_HISTORY_SUBSCRIPTION_MUTE'),
			subscriptionMutedInfo: main_core.Loc.getMessage('NOTE_UI_DOCUMENT_HISTORY_SUBSCRIPTION_MUTED_INFO'),
			subscriptionResume: main_core.Loc.getMessage('NOTE_UI_DOCUMENT_HISTORY_SUBSCRIPTION_RESUME'),
			subscriptionSetError: main_core.Loc.getMessage('NOTE_UI_DOCUMENT_HISTORY_SUBSCRIPTION_SET_ERROR'),
			subscriptionRemoveError: main_core.Loc.getMessage('NOTE_UI_DOCUMENT_HISTORY_SUBSCRIPTION_REMOVE_ERROR'),
			activityViewsEmpty: main_core.Loc.getMessage('NOTE_UI_DOCUMENT_HISTORY_ACTIVITY_VIEWS_EMPTY'),
			historyTitle: main_core.Loc.getMessage('NOTE_UI_DOCUMENT_HISTORY_CHANGES_TITLE'),
			historyClose: main_core.Loc.getMessage('NOTE_UI_DOCUMENT_HISTORY_CLOSE'),
			historyEmptyTitle: main_core.Loc.getMessage('NOTE_UI_DOCUMENT_HISTORY_EMPTY_TITLE'),
			historyEmptyDescription: main_core.Loc.getMessage('NOTE_UI_DOCUMENT_HISTORY_EMPTY_DESCRIPTION'),
			historyDiffSwitchLabel: main_core.Loc.getMessage('NOTE_UI_DOCUMENT_HISTORY_HIGHLIGHT_CHANGES'),
			// #COUNT# and #RESET# stay in: the panel puts the counter and the reset button there.
			historyDiffPair: count => main_core.Loc.getMessagePlural('NOTE_UI_DOCUMENT_HISTORY_DIFF_PAIR', count),
			historyComparePairHint: main_core.Loc.getMessage('NOTE_UI_DOCUMENT_HISTORY_COMPARE_PAIR_HINT'),
			historyCompareReset: main_core.Loc.getMessage('NOTE_UI_DOCUMENT_HISTORY_COMPARE_RESET'),
			historyPickVersion: main_core.Loc.getMessage('NOTE_UI_DOCUMENT_HISTORY_PICK_VERSION'),
			historyLoadError: main_core.Loc.getMessage('NOTE_UI_DOCUMENT_HISTORY_LOAD_ERROR'),
			historyEmptyFilteredTitle: main_core.Loc.getMessage('NOTE_UI_DOCUMENT_HISTORY_EMPTY_FILTERED_TITLE'),
			historyEmptyFilteredDescription: main_core.Loc.getMessage('NOTE_UI_DOCUMENT_HISTORY_EMPTY_FILTERED_DESCRIPTION'),
			historyEmptyFilteredAction: main_core.Loc.getMessage('NOTE_UI_DOCUMENT_HISTORY_EMPTY_FILTERED_ACTION'),
			historyEmptyPendingTitle: main_core.Loc.getMessage('NOTE_UI_DOCUMENT_HISTORY_EMPTY_PENDING_TITLE'),
			historyEmptyPendingDescription: main_core.Loc.getMessage('NOTE_UI_DOCUMENT_HISTORY_EMPTY_PENDING_DESCRIPTION'),
			historyLoadMore: main_core.Loc.getMessage('NOTE_UI_DOCUMENT_HISTORY_LOAD_MORE'),
			historyTilePreviewAria: main_core.Loc.getMessage('NOTE_UI_DOCUMENT_HISTORY_TILE_PREVIEW_ARIA'),
			historyTilePreviewAriaLabeled: main_core.Loc.getMessage('NOTE_UI_DOCUMENT_HISTORY_TILE_PREVIEW_ARIA_LABELED'),
			historyTilePreviewLatestAria: main_core.Loc.getMessage('NOTE_UI_DOCUMENT_HISTORY_TILE_PREVIEW_LATEST_ARIA'),
			historyTilePreviewLatestAriaLabeled: main_core.Loc.getMessage('NOTE_UI_DOCUMENT_HISTORY_TILE_PREVIEW_LATEST_ARIA_LABELED'),
			// Read out before each marked run of the version difference - the colour says it to the eye only.
			historyDiffAdded: main_core.Loc.getMessage('NOTE_UI_DOCUMENT_HISTORY_DIFF_ADDED'),
			historyDiffRemoved: main_core.Loc.getMessage('NOTE_UI_DOCUMENT_HISTORY_DIFF_REMOVED'),
			historyPreviewLabel: main_core.Loc.getMessage('NOTE_UI_DOCUMENT_HISTORY_PREVIEW_LABEL'),
			historyPlateVersion: main_core.Loc.getMessage('NOTE_UI_DOCUMENT_HISTORY_PLATE_VERSION'),
			historyPlateCompare: main_core.Loc.getMessage('NOTE_UI_DOCUMENT_HISTORY_PLATE_COMPARE'),
			historyCompareLoadError: main_core.Loc.getMessage('NOTE_UI_DOCUMENT_HISTORY_COMPARE_LOAD_ERROR'),
			historyDiffAddedIn: main_core.Loc.getMessage('NOTE_UI_DOCUMENT_HISTORY_DIFF_ADDED_IN'),
			historyDiffRemovedIn: main_core.Loc.getMessage('NOTE_UI_DOCUMENT_HISTORY_DIFF_REMOVED_IN'),
			historyRestoreDialogTitle: main_core.Loc.getMessage('NOTE_UI_DOCUMENT_HISTORY_RESTORE_DIALOG_TITLE'),
			historyRestoreDialogText: main_core.Loc.getMessage('NOTE_UI_DOCUMENT_HISTORY_RESTORE_DIALOG_TEXT'),
			historyRestoreDialogCancel: main_core.Loc.getMessage('NOTE_UI_DOCUMENT_HISTORY_RESTORE_DIALOG_CANCEL'),
			historyRestoreDialogConfirm: main_core.Loc.getMessage('NOTE_UI_DOCUMENT_HISTORY_RESTORE_DIALOG_CONFIRM'),
			historyBackToCurrent: main_core.Loc.getMessage('NOTE_UI_DOCUMENT_HISTORY_BACK_TO_CURRENT'),
			historyLabelLatestVersion: main_core.Loc.getMessage('NOTE_UI_DOCUMENT_HISTORY_LABEL_LATEST_VERSION'),
			historyLabelCreated: main_core.Loc.getMessage('NOTE_UI_DOCUMENT_HISTORY_LABEL_CREATED'),
			historyLabelUnavailable: main_core.Loc.getMessage('NOTE_UI_DOCUMENT_HISTORY_LABEL_UNAVAILABLE'),
			historyUnavailableNote: buildUnavailableNote(),
			historyRestoredFrom: main_core.Loc.getMessage('NOTE_UI_DOCUMENT_HISTORY_RESTORED_FROM'),
			historyRunSummary: resolveRunSummary,
			// Raw, with their placeholders: the feed model fills them per row.
			historyRunTimeRange: main_core.Loc.getMessage('NOTE_UI_DOCUMENT_HISTORY_RUN_TIME_RANGE'),
			historyAuthorsOne: main_core.Loc.getMessage('NOTE_UI_DOCUMENT_HISTORY_AUTHORS_ONE'),
			historyRunExpand: main_core.Loc.getMessage('NOTE_UI_DOCUMENT_HISTORY_RUN_EXPAND'),
			historyRunCollapse: main_core.Loc.getMessage('NOTE_UI_DOCUMENT_HISTORY_RUN_COLLAPSE'),
			historyFilterButtonAll: main_core.Loc.getMessage('NOTE_UI_DOCUMENT_HISTORY_FILTER_BUTTON_ALL'),
			historyFilterButtonSelected: main_core.Loc.getMessage('NOTE_UI_DOCUMENT_HISTORY_FILTER_BUTTON_SELECTED'),
			historyFilterTitle: main_core.Loc.getMessage('NOTE_UI_DOCUMENT_HISTORY_FILTER_TITLE'),
			historyFilterAllEvents: main_core.Loc.getMessage('NOTE_UI_DOCUMENT_HISTORY_FILTER_ALL_EVENTS'),
			historyEventCreated: main_core.Loc.getMessage('NOTE_UI_DOCUMENT_HISTORY_EVENT_CREATED'),
			historyEventContentChanged: main_core.Loc.getMessage('NOTE_UI_DOCUMENT_HISTORY_EVENT_CONTENT_CHANGED'),
			historyEventContentCleared: main_core.Loc.getMessage('NOTE_UI_DOCUMENT_HISTORY_EVENT_CONTENT_CLEARED'),
			historyEventTitleChanged: main_core.Loc.getMessage('NOTE_UI_DOCUMENT_HISTORY_EVENT_TITLE_CHANGED'),
			historyEventArchived: main_core.Loc.getMessage('NOTE_UI_DOCUMENT_HISTORY_EVENT_ARCHIVED'),
			historyEventArchiveRestored: main_core.Loc.getMessage('NOTE_UI_DOCUMENT_HISTORY_EVENT_ARCHIVE_RESTORED'),
			historyEventTrashed: main_core.Loc.getMessage('NOTE_UI_DOCUMENT_HISTORY_EVENT_TRASHED'),
			historyEventTrashRestored: main_core.Loc.getMessage('NOTE_UI_DOCUMENT_HISTORY_EVENT_TRASH_RESTORED'),
			historyEventMoved: main_core.Loc.getMessage('NOTE_UI_DOCUMENT_HISTORY_EVENT_MOVED'),
			historyEventAccessChanged: main_core.Loc.getMessage('NOTE_UI_DOCUMENT_HISTORY_EVENT_ACCESS_CHANGED'),
			historyPreviewLoadError: main_core.Loc.getMessage('NOTE_UI_DOCUMENT_HISTORY_PREVIEW_LOAD_ERROR'),
			historyRestoreError: main_core.Loc.getMessage('NOTE_UI_DOCUMENT_HISTORY_RESTORE_ERROR')
		};
	}
	function resolveRunSummary(count, time) {
		return main_core.Loc.getMessagePlural('NOTE_UI_DOCUMENT_HISTORY_RUN_SUMMARY', count, {
			'#COUNT#': String(count),
			'#TIME#': String(time ?? '')
		});
	}

	function toActivityTimestampSeconds(value) {
		if (!main_core.Type.isStringFilled(value)) {
			return null;
		}
		const ms = Date.parse(value);
		return Number.isNaN(ms) ? null : Math.floor(ms / 1000);
	}
	function buildActivityChipText(ts, phrases) {
		const {
			kind,
			date,
			time
		} = describeActivityTimestamp(ts);
		const phrase = phrases[kind];
		return main_core.Type.isStringFilled(phrase) ? phrase.replace('#DATE#', date).replace('#TIME#', time) : '';
	}
	const LastChangeChip = {
		name: 'NoteLastChangeChip',
		components: {
			NoteAvatarStack: note_ui_avatarStack.NoteAvatarStack
		},
		props: {
			lastChange: {
				type: Object,
				default: null
			},
			createdAt: {
				type: String,
				default: null
			},
			messages: {
				type: Object,
				default: createHistoryMessages
			},
			interactive: {
				type: Boolean,
				default: true
			},
			showAuthors: {
				type: Boolean,
				default: true
			}
		},
		emits: ['open-history', 'avatar-click'],
		computed: {
			authors() {
				const authors = this.lastChange?.authors;
				return Array.isArray(authors) ? authors.map(author => ({
					...author,
					avatar: author.avatar || author.photoUrl || null
				})) : [];
			},
			authorsLabel() {
				return this.authors.map(author => author.name).filter(Boolean).join(', ');
			},
			hasInfo() {
				return (this.authors.length > 0 || !this.interactive) && main_core.Type.isStringFilled(this.lastChange?.time);
			},
			text() {
				const ts = toActivityTimestampSeconds(this.hasInfo ? this.lastChange.time : this.createdAt);
				if (ts === null) {
					return this.hasInfo ? '' : this.messages.activityOpenHistory;
				}
				return buildActivityChipText(ts, this.hasInfo ? {
					[ActivityDayKind.Today]: this.messages.activityChangedToday,
					[ActivityDayKind.Yesterday]: this.messages.activityChangedYesterday,
					[ActivityDayKind.Date]: this.messages.activityChangedAtDate
				} : {
					[ActivityDayKind.Today]: this.messages.activityCreatedToday,
					[ActivityDayKind.Yesterday]: this.messages.activityCreatedYesterday,
					[ActivityDayKind.Date]: this.messages.activityCreatedAtDate
				});
			}
		},
		methods: {
			openHistory() {
				if (this.interactive) {
					this.$emit('open-history');
				}
			}
		},
		template: `
		<component :is="interactive ? 'button' : 'span'" :type="interactive ? 'button' : null"
			class="note-activity-line__chip" :class="{ 'note-activity-line__chip--static': !interactive }"
			:title="interactive ? messages.activityOpenHistory : null"
			data-testid="note-activity-chip" v-on="interactive ? { click: openHistory } : {}">
			<span class="note-activity-line__chip-text" data-testid="note-activity-chip-text">{{ text }}</span>
		</component>
		<template v-if="hasInfo && showAuthors && authors.length > 0">
			<span class="note-activity-line__chip-sep" aria-hidden="true">·</span>
			<NoteAvatarStack class="note-activity-line__chip-avatars"
				:class="{ 'note-activity-line__chip-avatars--static': !interactive }" :participants="authors"
				:avatars-clickable="interactive"
				:role="!interactive && authorsLabel ? 'img' : null"
				:aria-label="!interactive && authorsLabel ? authorsLabel : null"
				:menu-aria-label="messages.historyCoAuthorsTitle"
				@avatar-click="$emit('avatar-click', $event)"/>
		</template>
	`
	};

	// Server rejects restoreVersion with 409 when the patch window is non-empty (SDD P1.T2):
	// the client is expected to compact() and retry once — see VersionTimelineComponent.
	const RESTORE_DIRTY_WINDOW_ERROR_CODE = 'NOTE_RESTORE_DIRTY_WINDOW';
	function isRestoreDirtyWindowError(error) {
		return (error?.codes ?? []).includes(RESTORE_DIRTY_WINDOW_ERROR_CODE);
	}
	class HistoryApi {
		// Lazy body fetch - only called on click (version-preview), never in a list.
		static async getVersion({
			documentId,
			versionId
		}) {
			return note_client.getNoteClient().run('note.infrastructure.DocumentController.getVersion', {
				documentId: Number(documentId),
				versionId: Number(versionId)
			});
		}

		// Both snapshots of a comparison in one read. The order asked for is the order returned:
		// `left` is the base of the comparison, `right` its target — the server does not reorder them.
		static async compareVersions({
			documentId,
			leftVersionId,
			rightVersionId
		}) {
			return note_client.getNoteClient().run('note.infrastructure.DocumentController.compareVersions', {
				documentId: Number(documentId),
				leftVersionId: Number(leftVersionId),
				rightVersionId: Number(rightVersionId)
			});
		}

		// Requires a prior compact() of the patch window - see the 409 retry flow in
		// VersionTimelineComponent.restoreCurrentVersion().
		//
		// `operationId` is the caller's name for this restore. The server does not store it - it echoes the
		// value in the documentContentOverwritten push, which is how the tab that asked for the restore tells
		// the answer to its own request from a rewrite somebody else made in the meantime. Optional, and a
		// caller that has no use for the distinction sends nothing, exactly as before.
		static async restoreVersion({
			documentId,
			versionId,
			operationId = null
		}) {
			const data = {
				documentId: Number(documentId),
				versionId: Number(versionId)
			};
			if (main_core.Type.isStringFilled(operationId)) {
				data.operationId = operationId;
			}
			return note_client.getNoteClient().run('note.infrastructure.DocumentController.restoreVersion', data);
		}

		// Keyset feed page - role visibility is applied server-side before the
		// `types` filter, the filter can only narrow it further (see FeedProvider). An empty
		// `types` list is the server's own "select all"; the caller must NOT send [] when the user
		// deselected everything (that reads as "all") — it short-circuits locally instead.
		// `afterCursor` is an opaque `{ createdAt, id }` handed back from a prior nextCursor — pass
		// it through verbatim, never reconstruct it.
		static async listFeed({
			documentId,
			types = [],
			limit = 30,
			afterCursor = null
		}) {
			const data = {
				documentId: Number(documentId),
				types: Array.isArray(types) ? types : [],
				limit: Number(limit)
			};
			if (main_core.Type.isPlainObject(afterCursor)) {
				data.afterCursor = afterCursor;
			}
			return note_client.getNoteClient().run('note.infrastructure.DocumentController.listFeed', data);
		}

		// Server snapshot of "who viewed the document" - the views widget uses
		// this as its base and overlays live awareness join/heartbeat events on top (see
		// views-widget.js). No separate track call exists here on purpose: a view is recorded
		// server-side as a side effect of the awareness `join` message, not by this read.
		static async getViews({
			documentId,
			limit = 50,
			afterCursor = null
		}) {
			const data = {
				documentId: Number(documentId),
				limit: Number(limit)
			};
			if (afterCursor !== null && main_core.Type.isPlainObject(afterCursor)) {
				data.afterCursor = {
					viewedAt: String(afterCursor.viewedAt || ''),
					userId: Number(afterCursor.userId) || 0
				};
			}
			return note_client.getNoteClient().run('note.infrastructure.DocumentController.getViews', data);
		}
	}

	// Views widget: "eye N" control in the activity line + a popover listing viewers
	// (avatar + name + viewed-at time), styled as in Tasks per the mockup (#eyeCtl / #popViews).
	//
	// Data has two layers:
	// - Base snapshot — source of truth on open and for viewers who already left (awareness only
	//   knows currently-connected peers). [#6] Normally handed down by the caller as the
	//   `initialViews` prop (bundled into the document bootstrap payload by
	//   DocumentViewsSnapshotResolver — see note.editor's create-document-feature.js), so this
	//   widget does NOT issue its own request on mount in that case. When the prop is absent
	//   (e.g. an older caller, or a future standalone use of this widget) it falls back to its own
	//   `HistoryApi.getViews` call — that endpoint is also the one used for pagination/refresh, so
	//   it stays in place regardless.
	// - Live overlay from the SAME Yjs Awareness instance note.editor's AwarenessManager already
	//   maintains (Block 5) — no new realtime channel is created here, this widget only adds an
	//   extra listener to the existing `awareness.on('update', ...)` bus (a plain multi-listener
	//   emitter) and reads the same `states` map AwarenessManager itself populates from remote
	//   join/heartbeat/presence messages. The `provider` prop is note.editor's PushPullYjsProvider,
	//   handed down explicitly by the caller — this widget never reaches for a host component.
	//
	// No track call is made from the client: a view is recorded server-side as a side effect of
	// the awareness `join` message sent on connect - this widget only reads.
	//
	// [#1/#13, date-format fix] Viewed-at time is rendered via the shared formatActivityTimestamp()
	// helper (see format-date.js) — same "today/yesterday/date HH:MM" convention used by the activity
	// chip and the history tiles. The previous convention here, DateTimeFormat.format('x', ts),
	// prints a "N seconds ago" label for a just-viewed document; formatActivityTimestamp() never does.
	//
	// [own-view bug fix] A user opening the document doesn't get their own eye/count updated until
	// reload: the bootstrap snapshot (initialViews) is built server-side before the awareness `join`
	// message for THIS session is processed (view tracking happens as a side effect of that join),
	// and the live awareness overlay above only reacts to remote-origin updates — our own join is
	// local-origin and is ignored by design (see handleAwarenessUpdate). ensureSelfViewer() below
	// closes that gap: right after the initial data settles (snapshot or own fetch), it adds the
	// current user to the list with "now" if they aren't already there, and folds them into
	// uniqueCount only when they weren't already counted.

	const AWARENESS_ATTACH_RETRY_MS = 500;
	const AWARENESS_ATTACH_MAX_ATTEMPTS = 20; // ~10 s — provider may still be connecting on mount.
	// [pagination] Page size matches the base snapshot limit (both the bootstrap prop and loadSnapshot
	// use 50) so the first paged fetch on open re-covers exactly the already-shown rows. Same scroll
	// slack as the timeline's handleBodyScroll bottom trigger.
	const VIEWS_PAGE_SIZE = 50;
	const VIEWS_SCROLL_THRESHOLD_PX = 80;
	// Module-level counter for a unique popover id per instance (mirrors NoteAvatarStack's menuId).
	let instanceCounter$5 = 0;

	// Must match note.editor's SYNTHETIC_CLIENT_ID_OFFSET (src/const.js, used by
	// awareness-manager.js to encode a remote user's awareness clientId). The two extensions
	// don't import each other, so this half of the shared encoding contract is duplicated here
	// as a literal — it isn't expected to ever change (it only has to avoid colliding with real
	// Yjs clientIDs).
	const SYNTHETIC_CLIENT_ID_OFFSET = 0x40000000;
	function normalizeViewer(viewer) {
		return {
			userId: Number(viewer.userId) || 0,
			name: String(viewer.name || ''),
			avatar: viewer.avatar || null,
			// Server identity color (matches the editor caret / avatar stack); null falls back to the
			// per-user palette in viewerRows.
			color: typeof viewer.color === 'string' && viewer.color !== '' ? viewer.color : null,
			viewedAt: new Date(viewer.viewedAt)
		};
	}
	const ViewsWidgetComponent = {
		name: 'NoteDocumentHistoryViewsWidget',
		components: {
			BIcon: ui_iconSet_api_vue.BIcon,
			Loader: note_ui_loader.Loader,
			NoteAvatarStack: note_ui_avatarStack.NoteAvatarStack
		},
		props: {
			documentId: {
				type: Number,
				default: 0
			},
			// The PushPullYjsProvider instance (see note.editor's push-pull-provider.js) — read-only
			// reuse of its public `awareness` field for the live overlay; nothing is written back to it.
			provider: {
				type: Object,
				default: null
			},
			// [#6] Base snapshot bundled into the document bootstrap payload (see
			// DocumentViewsSnapshotResolver / create-document-feature.js's applyLoadedDocument).
			// When present, mounted() adopts it directly instead of issuing its own getViews call.
			// Shape: { uniqueCount: number, viewers: Array<{userId, name, avatar, viewedAt}> }.
			initialViews: {
				type: Object,
				default: null
			},
			// [own-view bug fix] `{ id, name, avatar, ... }` (note-editor.js's normalizedCurrentUser) —
			// used only by ensureSelfViewer() to add the current user to the list on mount when the
			// server-side snapshot/own fetch hasn't recorded their view yet (see class doc above).
			currentUser: {
				type: Object,
				default: () => ({})
			},
			messages: {
				type: Object,
				required: true
			},
			// [avatar profile] Same optional function-prop the activity line hands to the chip avatars
			// (note.editor's openUserProfile → openLinkNative): opens the user profile natively on mobile
			// and in a new tab on desktop. When absent, viewer rows render as plain, non-clickable text.
			openUserProfile: {
				type: Function,
				default: null
			}
		},
		data() {
			return {
				viewers: [],
				uniqueCount: null,
				isLoading: false,
				isLoadingMore: false,
				isOpen: false
			};
		},
		computed: {
			Outline: () => ui_iconSet_api_vue.Outline,
			hasCount() {
				return Number.isInteger(this.uniqueCount);
			},
			isViewerClickable() {
				return typeof this.openUserProfile === 'function';
			},
			// Avatars are drawn by note.ui.avatar-stack (one participant per row) so a viewer looks
			// exactly like the same person in the activity chip or the history tiles. The single-element
			// arrays are built here rather than in the template: a fresh array on every re-render would
			// retrigger the stack's participants watcher for every row in the list.
			viewerRows() {
				return this.viewers.map(viewer => ({
					viewer,
					participants: [{
						id: viewer.userId,
						name: this.viewerDisplayName(viewer),
						avatar: viewer.avatar,
						color: viewer.color || note_ui_avatarStack.avatarFallbackColor(viewer.userId)
					}]
				}));
			}
		},
		created() {
			this.awarenessInstance = null;
			this.awarenessHandler = null;
			this.awarenessAttachTimer = null;
			this.awarenessAttachAttempts = 0;
			this.outsideClickHandler = null;

			// [pagination] Keyset cursor state — see loadMoreViews / ensureFirstPageLoaded. The cursor is
			// server-only ({viewedAt, userId} in the server-local 'Y-m-d H:i:s' format), so it can't be
			// rebuilt from a viewer row (those carry ISO 'c' timestamps): the bootstrap prop drops the
			// cursor, so the first open issues one getViews to establish it. loadedViewerIds dedups paged
			// rows against everything already shown (base snapshot + live overlay + self injection).
			this.viewsNextCursor = null;
			this.cursorInitialized = false;
			this.loadedViewerIds = new Set();
			instanceCounter$5 += 1;
			this.viewsPopoverId = `note-views-widget-popover-${instanceCounter$5}`;
			this.viewsTitleId = `note-views-widget-title-${instanceCounter$5}`;
		},
		mounted() {
			void this.loadInitialData();
			this.attachAwareness();
		},
		beforeUnmount() {
			this.detachAwareness();
			this.detachOutsideClick();
			this.detachPopoverAnchor();
			if (this.awarenessAttachTimer !== null) {
				clearTimeout(this.awarenessAttachTimer);
				this.awarenessAttachTimer = null;
			}
		},
		watch: {
			// [#1] Guards freshness on re-entry: if this instance is ever reused across documents
			// without a full unmount/remount (note.editor currently always remounts, but this keeps
			// the widget correct independent of that caller detail), reset local state and re-adopt
			// whatever base data is available for the new document instead of showing the previous
			// document's stale viewers.
			documentId() {
				this.resetLocalState();
				void this.loadInitialData();
			},
			// The caller may reactively replace the prop (e.g. a fresher bootstrap snapshot arriving
			// for the same document) — re-adopt it rather than keeping the one captured at mount.
			initialViews(nextValue) {
				if (main_core.Type.isPlainObject(nextValue) && Array.isArray(nextValue.viewers)) {
					this.applyViewsSnapshot(nextValue);
					this.ensureSelfViewer();
				}
			}
		},
		methods: {
			resetLocalState() {
				this.viewers = [];
				this.uniqueCount = null;
				this.isOpen = false;
				this.isLoadingMore = false;
				this.viewsNextCursor = null;
				this.cursorInitialized = false;
				this.loadedViewerIds = new Set();
			},
			applyViewsSnapshot(snapshot) {
				const viewers = Array.isArray(snapshot?.viewers) ? snapshot.viewers : [];
				this.viewers = viewers.map(normalizeViewer);
				this.uniqueCount = Number.isInteger(snapshot?.uniqueCount) ? snapshot.uniqueCount : this.viewers.length;
				this.loadedViewerIds = new Set(this.viewers.map(viewer => viewer.userId));
			},
			// [#6] Prefers the bootstrap snapshot handed down via `initialViews` — only falls back to
			// this widget's own getViews request when the caller didn't supply one. Either branch is
			// followed by ensureSelfViewer() (own-view bug fix — see class doc above).
			async loadInitialData() {
				if (main_core.Type.isPlainObject(this.initialViews) && Array.isArray(this.initialViews.viewers)) {
					this.applyViewsSnapshot(this.initialViews);
				} else {
					await this.loadSnapshot();
				}
				this.ensureSelfViewer();
			},
			// [own-view bug fix] Adds the current user to the viewers list with "now" if a snapshot
			// (server or own fetch) doesn't already carry them — see class doc above for why the
			// snapshot can lag behind the user's own join. Idempotent: a later, fresher snapshot that
			// already includes self (e.g. after reload) is left untouched, no duplicate row.
			ensureSelfViewer() {
				const selfId = Number(this.currentUser?.id) || 0;
				if (!(selfId > 0) || this.viewers.some(viewer => viewer.userId === selfId)) {
					return;
				}
				const name = String(this.currentUser?.name || '');
				const avatar = main_core.Type.isStringFilled(this.currentUser?.avatar) ? this.currentUser.avatar : null;
				const color = main_core.Type.isStringFilled(this.currentUser?.color) ? this.currentUser.color : null;
				this.viewers.unshift({
					userId: selfId,
					name,
					avatar,
					color,
					viewedAt: new Date()
				});
				this.loadedViewerIds.add(selfId);
				this.uniqueCount = (Number.isInteger(this.uniqueCount) ? this.uniqueCount : this.viewers.length - 1) + 1;
			},
			async loadSnapshot() {
				const documentId = Number(this.documentId);
				if (!(documentId > 0)) {
					return;
				}
				this.isLoading = true;
				try {
					const data = (await HistoryApi.getViews({
						documentId,
						limit: VIEWS_PAGE_SIZE
					})) ?? {};
					this.applyViewsSnapshot(data);
					// Own-fetch path already carries the keyset cursor — no separate fetch needed on open.
					this.viewsNextCursor = main_core.Type.isPlainObject(data.nextCursor) ? data.nextCursor : null;
					this.cursorInitialized = true;
				} catch {
					// Leave the eye control without a count rather than showing a misleading 0.
				} finally {
					this.isLoading = false;
				}
			},
			// [pagination] The bootstrap prop path (initialViews) drops the server cursor, so the first
			// popover open issues one getViews to establish it — that page re-covers the already-shown
			// rows, so it's merged (live/self rows the server doesn't yet know are kept on top). The
			// loadSnapshot path already has a cursor and skips this. Failure leaves cursorInitialized
			// false so a later open retries; the base list stays visible meanwhile.
			async ensureFirstPageLoaded() {
				if (this.cursorInitialized || this.isLoadingMore) {
					return;
				}
				const documentId = Number(this.documentId);
				if (!(documentId > 0)) {
					this.cursorInitialized = true;
					return;
				}

				// Everyone already fits in the base snapshot (uniqueCount <= shown rows) — there's nothing
				// to page, so skip the cursor-establishing fetch entirely. Without this the first open
				// always flashed a redundant "Loading" state even for a fully-loaded short list.
				const shown = this.viewers.length;
				const total = Number.isInteger(this.uniqueCount) ? this.uniqueCount : shown;
				if (total <= shown) {
					this.cursorInitialized = true;
					return;
				}
				this.isLoadingMore = true;
				try {
					const data = (await HistoryApi.getViews({
						documentId,
						limit: VIEWS_PAGE_SIZE
					})) ?? {};
					this.mergeFirstPage(data);
					this.viewsNextCursor = main_core.Type.isPlainObject(data.nextCursor) ? data.nextCursor : null;
					this.cursorInitialized = true;
				} catch {
					// Keep showing base data; a later open retries.
				} finally {
					this.isLoadingMore = false;
				}
			},
			// Adopts the server's first page as the authoritative base (order + avatars), keeping any
			// current rows the page doesn't include (live-only / not-yet-persisted self) on top.
			mergeFirstPage(data) {
				const serverViewers = Array.isArray(data?.viewers) ? data.viewers.map(normalizeViewer) : [];
				const serverIds = new Set(serverViewers.map(viewer => viewer.userId));
				const liveExtras = this.viewers.filter(viewer => !serverIds.has(viewer.userId));
				this.viewers = [...liveExtras, ...serverViewers];
				this.loadedViewerIds = new Set(this.viewers.map(viewer => viewer.userId));
				const serverUnique = Number.isInteger(data?.uniqueCount) ? data.uniqueCount : serverViewers.length;
				// liveExtras aren't in the server's count yet (unpersisted) — add them on top.
				this.uniqueCount = serverUnique + liveExtras.length;
			},
			// [SDD P3, pagination] Seamless infinite scroll over the keyset cursor — no "show more".
			async loadMoreViews() {
				if (this.isLoadingMore || !this.cursorInitialized || !this.viewsNextCursor) {
					return;
				}
				const documentId = Number(this.documentId);
				if (!(documentId > 0)) {
					return;
				}
				this.isLoadingMore = true;
				try {
					const data = (await HistoryApi.getViews({
						documentId,
						limit: VIEWS_PAGE_SIZE,
						afterCursor: this.viewsNextCursor
					})) ?? {};
					const serverViewers = Array.isArray(data?.viewers) ? data.viewers.map(normalizeViewer) : [];
					const fresh = serverViewers.filter(viewer => !this.loadedViewerIds.has(viewer.userId));
					fresh.forEach(viewer => this.loadedViewerIds.add(viewer.userId));
					this.viewers = [...this.viewers, ...fresh];
					this.viewsNextCursor = main_core.Type.isPlainObject(data.nextCursor) ? data.nextCursor : null;
				} catch {
					// Stop paginating silently — the already-loaded rows stay visible.
				} finally {
					this.isLoadingMore = false;
				}
			},
			handleViewsScroll(event) {
				const el = event.currentTarget;
				if (!(el instanceof HTMLElement)) {
					return;
				}
				if (el.scrollTop + el.clientHeight >= el.scrollHeight - VIEWS_SCROLL_THRESHOLD_PX) {
					void this.loadMoreViews();
				}
			},
			attachAwareness() {
				const awareness = this.provider?.awareness;
				if (awareness) {
					this.awarenessInstance = awareness;
					this.awarenessHandler = (changes, origin) => this.handleAwarenessUpdate(changes, origin);
					awareness.on('update', this.awarenessHandler);
					return;
				}

				// Provider may still be connecting (async `connect()`) when this widget mounts —
				// poll briefly for `provider.awareness` to appear instead of requiring a new callback
				// slot on the provider (its single `onParticipants` slot is already owned elsewhere).
				this.awarenessAttachAttempts += 1;
				if (this.awarenessAttachAttempts > AWARENESS_ATTACH_MAX_ATTEMPTS) {
					return;
				}
				this.awarenessAttachTimer = setTimeout(() => this.attachAwareness(), AWARENESS_ATTACH_RETRY_MS);
			},
			detachAwareness() {
				if (this.awarenessInstance && this.awarenessHandler) {
					this.awarenessInstance.off('update', this.awarenessHandler);
				}
				this.awarenessInstance = null;
				this.awarenessHandler = null;
			},
			handleAwarenessUpdate(changes, origin) {
				// Only remote-origin events describe other participants (local-origin fires on our
				// own cursor/mode changes and isn't relevant here). Leavers are intentionally ignored:
				// a viewer row stays after the peer disconnects (historicity comes from the snapshot).
				if (origin !== 'remote') {
					return;
				}
				const changedClientIds = [...(changes?.added || []), ...(changes?.updated || [])];
				if (changedClientIds.length === 0) {
					return;
				}
				changedClientIds.forEach(clientId => {
					const rawClientId = Number(clientId);
					if (!Number.isFinite(rawClientId) || rawClientId < SYNTHETIC_CLIENT_ID_OFFSET) {
						return;
					}
					const userId = rawClientId - SYNTHETIC_CLIENT_ID_OFFSET;
					if (!(userId > 0)) {
						return;
					}
					const state = this.awarenessInstance?.states?.get(clientId);
					const name = String(state?.user?.name || '');
					// Awareness carries the user's identity color (same md5-derived value the server stamps
					// on historical viewers) — pass it so a live row matches the caret/avatar elsewhere.
					const color = String(state?.user?.color || '');
					this.registerLivePresence(userId, name, color);
				});
			},
			registerLivePresence(userId, name, color = '') {
				const now = new Date();
				const normalizedColor = color !== '' ? color : null;
				const existingIndex = this.viewers.findIndex(viewer => viewer.userId === userId);
				if (existingIndex === -1) {
					// Awareness carries a name + identity color but never an avatar — live-added rows fall
					// back to the initial-avatar rendering until the next snapshot reload replaces them.
					this.viewers.unshift({
						userId,
						name,
						avatar: null,
						color: normalizedColor,
						viewedAt: now
					});
					this.loadedViewerIds.add(userId);
					this.uniqueCount = (Number.isInteger(this.uniqueCount) ? this.uniqueCount : this.viewers.length - 1) + 1;
					return;
				}
				const [viewer] = this.viewers.splice(existingIndex, 1);
				viewer.viewedAt = now;
				if (name !== '') {
					viewer.name = name;
				}
				if (normalizedColor !== null) {
					viewer.color = normalizedColor;
				}
				this.viewers.unshift(viewer);
			},
			toggleOpen() {
				if (this.isOpen) {
					this.closePopover();
					return;
				}
				this.isOpen = true;
				this.attachOutsideClick();
				// [pagination] Establish the keyset cursor on first open (bootstrap prop path has none).
				void this.ensureFirstPageLoaded();

				// Disclosure pattern: the popover itself takes focus (its rows aren't interactive).
				// [#5] Centered-under-trigger positioning must run after the popover is in the DOM
				// (needs its rendered offsetWidth/offsetHeight) — same tick as the focus move.
				this.$nextTick(() => {
					note_ui_popoverPosition.positionPopoverUnderTrigger(this.$refs.viewsTrigger, this.$refs.viewsPopover);
					this.$refs.viewsPopover?.focus?.();
					this.popoverAnchorDispose = note_ui_popoverPosition.keepPopoverAnchored(this.$refs.viewsTrigger, this.$refs.viewsPopover, () => this.closePopover());
				});
			},
			closePopover(refocusTrigger = false) {
				this.isOpen = false;
				this.detachOutsideClick();
				this.detachPopoverAnchor();
				if (refocusTrigger) {
					this.$nextTick(() => this.$refs.viewsTrigger?.focus?.());
				}
			},
			handleViewsPopoverFocusOut(event) {
				const popover = this.$refs.viewsPopover;
				const trigger = this.$refs.viewsTrigger;
				const nextFocus = event.relatedTarget;

				// [iOS] Close via focusout ONLY when focus moved to a real element (keyboard Tab). A
				// null/non-element relatedTarget means the blur came from a tap — iOS Safari doesn't focus
				// <button>s on tap, so closing here would race the trigger's own click and reopen the
				// popover ("second tap doesn't close"). Tap-outside and trigger re-tap are owned by the
				// outside-click listener and the toggle handler respectively.
				if (!(nextFocus instanceof HTMLElement)) {
					return;
				}

				// Focus moving onto the trigger button — let the button's own toggle handler decide.
				if (trigger instanceof HTMLElement && trigger.contains(nextFocus)) {
					return;
				}
				if (popover instanceof HTMLElement && !popover.contains(nextFocus)) {
					// Tab moved focus outside the popover — close without stealing focus back.
					this.closePopover();
				}
			},
			attachOutsideClick() {
				if (this.outsideClickHandler) {
					return;
				}
				this.outsideClickHandler = event => {
					if (this.$refs.root && !this.$refs.root.contains(event.target)) {
						this.closePopover();
					}
				};

				// Deferred so the opening click itself doesn't immediately close the popover.
				setTimeout(() => {
					document.addEventListener('click', this.outsideClickHandler, true);
				}, 0);
			},
			detachOutsideClick() {
				if (this.outsideClickHandler) {
					document.removeEventListener('click', this.outsideClickHandler, true);
					this.outsideClickHandler = null;
				}
			},
			detachPopoverAnchor() {
				if (typeof this.popoverAnchorDispose === 'function') {
					this.popoverAnchorDispose();
					this.popoverAnchorDispose = null;
				}
			},
			viewerDisplayName(viewer) {
				return viewer.name !== '' ? viewer.name : `#${viewer.userId}`;
			},
			viewerProfileHref(viewer) {
				const id = Number(viewer?.userId);
				return Number.isInteger(id) && id > 0 ? `/company/personal/user/${id}/` : '';
			},
			// [avatar profile] Mirrors the chip avatar's contract: modifier / non-primary clicks fall
			// through to the browser (native new tab from the href), a plain click routes via
			// openUserProfile (mobile-native card / desktop new tab).
			onViewerClick(viewer, event) {
				if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0) {
					return;
				}
				const id = Number(viewer?.userId);
				if (!Number.isInteger(id) || id <= 0 || typeof this.openUserProfile !== 'function') {
					return;
				}
				event.preventDefault();
				this.openUserProfile(id);
			},
			toTimestampSeconds(viewedAt) {
				if (!(viewedAt instanceof Date) || Number.isNaN(viewedAt.getTime())) {
					return null;
				}
				return Math.floor(viewedAt.getTime() / 1000);
			},
			// [#1/#13, date-format fix] Shared day+time convention — see format-date.js.
			formatViewedAt(viewedAt) {
				const ts = this.toTimestampSeconds(viewedAt);
				return ts === null ? '' : formatActivityTimestamp(ts);
			}
		},
		// language=Vue
		template: `
		<div ref="root" class="note-views-widget">
			<button
				ref="viewsTrigger"
				type="button"
				class="note-activity-line__control --interactive"
				:title="messages.activityViews"
				:aria-label="messages.activityViews"
				:aria-expanded="isOpen ? 'true' : 'false'"
				:aria-controls="viewsPopoverId"
				@click="toggleOpen"
			>
				<BIcon :name="Outline.OBSERVER" class="note-activity-line__control-icon" aria-hidden="true" />
				<span v-if="hasCount" class="note-activity-line__control-count">{{ uniqueCount }}</span>
			</button>
			<div
				v-if="isOpen"
				:id="viewsPopoverId"
				ref="viewsPopover"
				class="note-views-widget__popover"
				role="group"
				:aria-labelledby="viewsTitleId"
				tabindex="-1"
				@keydown.esc="closePopover(true)"
				@focusout="handleViewsPopoverFocusOut"
			>
				<div :id="viewsTitleId" class="note-views-widget__popover-title">{{ messages.activityViews }}</div>
				<div v-if="isLoading && viewers.length === 0" class="note-views-widget__popover-loading">
					<Loader :label="messages.loading" />
				</div>
				<div v-else-if="viewers.length === 0" class="note-views-widget__popover-empty">{{ messages.activityViewsEmpty }}</div>
				<template v-else>
					<ul class="note-views-widget__list" @scroll="handleViewsScroll">
						<li v-for="row in viewerRows" :key="row.viewer.userId" class="note-views-widget__row">
							<component
								:is="isViewerClickable ? 'a' : 'span'"
								class="note-views-widget__user"
								:class="{ '--clickable': isViewerClickable }"
								:href="isViewerClickable ? viewerProfileHref(row.viewer) : null"
								:title="viewerDisplayName(row.viewer)"
								@click="isViewerClickable ? onViewerClick(row.viewer, $event) : null"
							>
								<NoteAvatarStack
									class="note-views-widget__avatar"
									:participants="row.participants"
									:inline="true"
									:show-hints="false"
								/>
								<span class="note-views-widget__name">{{ viewerDisplayName(row.viewer) }}</span>
							</component>
							<span class="note-views-widget__time">{{ formatViewedAt(row.viewer.viewedAt) }}</span>
						</li>
					</ul>
					<!-- The first open also pages in the background, only to get a cursor under rows already shown. -->
					<div v-if="isLoadingMore && cursorInitialized" class="note-views-widget__popover-loading">
						<Loader :label="messages.loading" />
					</div>
				</template>
			</div>
		</div>
	`
	};

	// Thin client wrapper around SubscriptionController - mirrors
	// history-api.js's shape (one static method per action, plain data objects in/out).
	const SUBSCRIPTION_SCOPE_DOCUMENT$1 = 'document';
	const SUBSCRIPTION_SCOPE_COLLECTION = 'collection';
	const SUBSCRIPTION_MODE_SELF$1 = 'self';
	const SUBSCRIPTION_MODE_SUBTREE = 'subtree';
	const SUBSCRIPTION_MODE_ALL = 'all';
	// Negative override for a document covered by an ancestor subtree / collection subscription —
	// suppresses this document's notifications without touching the inherited subscription.
	const SUBSCRIPTION_MODE_MUTED = 'muted';

	// MODES-01: the modes the product actually ships, per scope - a document is subscribed with `self`
	// alone, a knowledge base has no shipped mode at all. Mirror of the server's list; the refusal lives
	// on the transport (SubscriptionController::setAction), this map only keeps the interface from
	// offering what the server would not accept. It is the single place on the client that says what is
	// shipped: no component decides that for itself, so widening the shipping is an edit of this map.
	const SHIPPED_SUBSCRIPTION_MODES = Object.freeze({
		[SUBSCRIPTION_SCOPE_DOCUMENT$1]: Object.freeze([SUBSCRIPTION_MODE_SELF$1]),
		[SUBSCRIPTION_SCOPE_COLLECTION]: Object.freeze([])
	});
	function isShippedSubscriptionMode(scope, mode) {
		return (SHIPPED_SUBSCRIPTION_MODES[scope] ?? []).includes(String(mode ?? ''));
	}

	// Whether the scope has a shipped mode at all - the build-time half of the question, asked on its
	// own only where no portal option applies (a mirror guard, a test).
	function hasShippedSubscriptionMode(scope) {
		return (SHIPPED_SUBSCRIPTION_MODES[scope] ?? []).length > 0;
	}

	// Whether a subscription surface exists here at all - what a component asks before it draws a bell
	// or a filter. Both halves meet in this one function: the shipping map above, and the
	// `notifications_enabled` option the server feeds to the mount. No component carries a rule of its
	// own, so widening the shipping or switching the option reaches every surface through here.
	function hasSubscriptionSurface(scope, notificationsEnabled) {
		return notificationsEnabled === true && hasShippedSubscriptionMode(scope);
	}
	class SubscriptionApi {
		// Subscribe / change scope - idempotent upsert. `mode` is `self`/`subtree`
		// for a document target, `all` for a collection target.
		static async set({
			scope,
			entityId,
			mode
		}) {
			return note_client.getNoteClient().run('note.infrastructure.SubscriptionController.set', {
				scope,
				entityId: Number(entityId),
				mode
			});
		}

		// Unsubscribe - removes the caller's own subscription.
		static async remove({
			scope,
			entityId
		}) {
			return note_client.getNoteClient().run('note.infrastructure.SubscriptionController.remove', {
				scope,
				entityId: Number(entityId)
			});
		}

		// State for the bell control. `collectionId` is optional - the server
		// falls back to the document's own collection when it's omitted.
		static async getState({
			documentId,
			collectionId = null
		}) {
			const data = {
				documentId: Number(documentId)
			};
			if (Number.isInteger(collectionId) && collectionId > 0) {
				data.collectionId = collectionId;
			}
			return note_client.getNoteClient().run('note.infrastructure.SubscriptionController.getState', data);
		}
	}

	// Presentation half of the subscription bell: the trigger, the scope popover
	// (self / subtree / off), the inherited/muted layouts and the keyboard model. It owns no
	// transport and no loading - the state arrives as a prop (DTO-02 plus `inheritedTitle`) and the
	// chosen action leaves as an event. Two hosts share it: the editor's own container
	// (subscription-bell.js, which loads the state itself) and the row of the favorites block, whose
	// state comes from the sidebar store. There is deliberately no second copy of this choice.
	//
	// [TPL-01] `toggleOnly` degenerates the control into a two-way toggle: the trigger announces itself
	// with `aria-pressed` instead of promising a menu it would not open, and the press leaves as
	// `select-mode(toggleMode)` or `unsubscribe`. Which form a host asks for depends on how many modes
	// the product ships - the control itself knows nothing about that.
	//
	// [#10 rework] `role="menu"` with `menuitemradio`/`menuitem` rows and roving tabindex -
	// same pattern as note.ui.avatar-stack's co-authors menu (onParticipantsMenuKeydown):
	// Arrow Up/Down move the roving focus, Home/End jump to the ends, Enter/Space activate the
	// focused row, Esc closes and returns focus to the bell, Tab closes and lets focus continue
	// naturally (in place; teleported the popover is the last child of body, so there Tab hands
	// focus back to the trigger and the browser's own move continues from it). A row is the menu
	// item itself and holds no interactive descendant: the scope rows keep the native radio for
	// what it draws, inert, and act on their own click, while "off"/"mute"/"resume" are native
	// buttons.
	//
	// [#9] Selecting a mode still closes the popover (mirrors the mockup's showPop/closePop flow -
	// see mockup lines 719-726) - that's a deliberate exception to "row click doesn't close" (#4 in
	// the filter popover): here the click IS the completed action, not just a toggle.

	// Module-level counter for a unique popover id + radio group name per instance
	// (mirrors ViewsWidgetComponent / NoteAvatarStack).
	let instanceCounter$4 = 0;
	const SubscriptionBellView = {
		name: 'NoteDocumentHistorySubscriptionBellView',
		components: {
			BIcon: ui_iconSet_api_vue.BIcon
		},
		props: {
			// `{ mode, subscribed, muted, inherited, inheritedSource }` plus the optional
			// `inheritedTitle` that names the covering source. An absent state reads as "nothing arrives".
			state: {
				type: Object,
				default: null
			},
			// A write is on the wire: the rows are disabled so a second press cannot race the first.
			isSaving: {
				type: Boolean,
				default: false
			},
			// TPL-01: nothing to choose, so the press is the whole action - the popover does not open and
			// the trigger hands the host one of the two events straight away. The host decides this (it is
			// the half that knows the shipped modes); the popover and its four layouts stay here, unopened.
			toggleOnly: {
				type: Boolean,
				default: false
			},
			// What one press turns on in that form. The host names it; the default is the mode the product
			// ships, taken from the dictionary rather than written here as a string.
			toggleMode: {
				type: String,
				default: SUBSCRIPTION_MODE_SELF$1
			},
			// Anchor of the trigger for e2e. The control has two hosts and each names its own surface, so
			// the value comes from the host; empty - no attribute at all.
			testId: {
				type: String,
				default: ''
			},
			// The trigger looks like a control of its host, so its classes come from the host. The active
			// modifier is separate because the host's design system names it (`--on` in the activity line,
			// `is-on` in a sidebar row) while the state behind it is known only here.
			triggerClass: {
				type: String,
				default: 'note-activity-line__control --interactive'
			},
			activeClass: {
				type: String,
				default: '--on'
			},
			// Muting is a state of its own for a host that keeps the control on screen by class (a sidebar
			// row shows a bell only while it has something to say). Empty where the host does not need it.
			mutedClass: {
				type: String,
				default: ''
			},
			iconClass: {
				type: String,
				default: 'note-activity-line__control-icon'
			},
			// Where the popover is rendered. Empty - in place, right after the trigger (the activity line,
			// where nothing clips it). A selector - teleported there, which is what a host inside a
			// transformed and clipping subtree needs: a sidebar panel would otherwise cut the popover off
			// and place it against the panel instead of the viewport.
			teleportTo: {
				type: String,
				default: ''
			},
			// Classes for the teleported popover - the design-system context of the host, which the popover
			// no longer inherits once it renders outside the application subtree.
			popoverClass: {
				type: String,
				default: ''
			},
			messages: {
				type: Object,
				required: true
			}
		},
		emits: ['select-mode', 'unsubscribe', 'mute', 'resume'],
		data() {
			return {
				isOpen: false,
				// [#10] Roving-tabindex cursor within the open popover's menu rows.
				activeIndex: 0
			};
		},
		computed: {
			Outline: () => ui_iconSet_api_vue.Outline,
			Solid: () => ui_iconSet_api_vue.Solid,
			subscribed() {
				return this.state?.subscribed === true;
			},
			mode() {
				return this.subscribed ? String(this.state?.mode || '') : null;
			},
			// [inherited] Covered by an ancestor subtree / collection subscription (no direct row) -
			// the bell reads as active and the popover explains the source instead of offering a
			// redundant scope choice. `muted` is the per-document negative override of that coverage.
			inherited() {
				return this.state?.inherited === true;
			},
			inheritedSource() {
				return this.inherited ? String(this.state?.inheritedSource || '') : null;
			},
			// Title of the covering source (nearest subtree-subscribed ancestor, or the collection) -
			// names it in the info line ("within the "..." section") so the coverage isn't a vague "parent".
			inheritedTitle() {
				return this.inherited ? String(this.state?.inheritedTitle || '') : '';
			},
			// A mute is the negative override of coverage from above, so it only means anything while that
			// coverage is there. The row survives the covering subscription being switched off, and reading it
			// on its own would show a bell that suppresses nothing and a popover naming a source that is gone.
			muted() {
				return this.state?.muted === true && this.inherited;
			},
			// Four mutually exclusive popover layouts (see template):
			//   'direct'    - a direct self/subtree subscription on this document (scope chooser + off)
			//   'inherited' - covered by an ancestor subtree / collection, no direct row (info + "mute")
			//   'muted'     - this document is muted despite inherited coverage (info + "resume")
			//   'none'      - no subscription and no coverage (scope chooser to subscribe)
			popoverState() {
				if (this.muted) {
					return 'muted';
				}
				if (this.subscribed) {
					return 'direct';
				}
				return this.inherited ? 'inherited' : 'none';
			},
			// The bell is filled whenever the user effectively gets this document's notifications -
			// direct OR inherited - and not muted.
			effectiveOn() {
				return (this.subscribed || this.inherited) && !this.muted;
			},
			triggerClasses() {
				const classes = [this.triggerClass];
				if (this.effectiveOn) {
					classes.push(this.activeClass);
				} else if (this.muted && this.mutedClass !== '') {
					classes.push(this.mutedClass);
				}
				return classes;
			},
			iconName() {
				if (this.muted) {
					return ui_iconSet_api_vue.Outline.NOTIFICATION_OFF;
				}
				return this.effectiveOn ? ui_iconSet_api_vue.Solid.NOTIFICATION : ui_iconSet_api_vue.Outline.NOTIFICATION;
			},
			inheritedInfoText() {
				const isCollection = this.inheritedSource === 'collection';
				const named = isCollection ? this.messages.subscriptionInheritedCollection : this.messages.subscriptionInheritedSubtree;
				const generic = isCollection ? this.messages.subscriptionInheritedCollectionGeneric : this.messages.subscriptionInheritedSubtreeGeneric;

				// Fall back to the source-less phrasing when the title is unknown (e.g. covering entity gone).
				if (!main_core.Type.isStringFilled(this.inheritedTitle) || !main_core.Type.isStringFilled(named)) {
					return generic || named || '';
				}
				return named.replace('#TITLE#', this.inheritedTitle);
			},
			bellTitle() {
				switch (this.popoverState) {
					case 'muted':
						return this.messages.activityMuted;
					case 'direct':
						return this.mode === SUBSCRIPTION_MODE_SUBTREE ? this.messages.activitySubscribedSubtree : this.messages.activitySubscribedSelf;
					case 'inherited':
						return this.inheritedSource === 'collection' ? this.messages.activitySubscribedInheritedCollection : this.messages.activitySubscribedInheritedSubtree;
					default:
						return this.messages.activitySubscribe;
				}
			},
			// [a11y] Accessible name of the trigger. In the toggle form the state is already announced by
			// `aria-pressed`, so the name has to stay put: a name that changes with the state reads as a
			// different control. The same function is named the same way by the star of this line and by the
			// bells of the sidebar rows. The `title` keeps following the state - it is a hint, not a name.
			bellName() {
				if (!this.toggleOnly) {
					return this.bellTitle;
				}
				return this.messages.activityNotifyState || this.bellTitle;
			},
			radioGroupName() {
				return `note-subscription-bell-scope-${this.instanceId}`;
			},
			// [#10] Actionable menu rows in DOM order - drives roving-tabindex indices and Enter/Space
			// activation. Differs per popoverState: the inherited/muted layouts expose a single action.
			menuOptionKeys() {
				switch (this.popoverState) {
					case 'direct':
						return [SUBSCRIPTION_MODE_SELF$1, SUBSCRIPTION_MODE_SUBTREE, 'off'];
					case 'inherited':
						return ['mute'];
					case 'muted':
						return ['resume'];
					default:
						return [SUBSCRIPTION_MODE_SELF$1, SUBSCRIPTION_MODE_SUBTREE];
				}
			}
		},
		created() {
			this.outsideClickHandler = null;
			this.popoverAnchorDispose = null;
			instanceCounter$4 += 1;
			this.instanceId = instanceCounter$4;
			this.bellPopoverId = `note-subscription-bell-popover-${this.instanceId}`;
			this.bellTitleId = `note-subscription-bell-title-${this.instanceId}`;
		},
		beforeUnmount() {
			this.detachOutsideClick();
			this.detachPopoverAnchor();
		},
		methods: {
			handleTriggerClick() {
				if (this.toggleOnly) {
					this.toggleSubscription();
					return;
				}
				this.toggleOpen();
			},
			// [TPL-01] The two-way form: what is on goes off, what is off goes on in the host's mode. The
			// popover is not opened - neither here nor from the keyboard, since Enter/Space on the trigger
			// arrive as this same click.
			toggleSubscription() {
				if (this.effectiveOn) {
					this.unsubscribe();
					return;
				}
				this.selectMode(this.toggleMode);
			},
			toggleOpen() {
				if (this.isOpen) {
					this.closePopover();
					return;
				}
				this.isOpen = true;
				this.attachOutsideClick();

				// [#10] Roving focus starts on the checked option (or the first row when
				// unsubscribed) - mirrors the previous "focus the checked radio" behaviour, now
				// expressed as a menu row index. [#5] Position centered under the trigger.
				const startIndex = this.popoverState === 'direct' && this.mode === SUBSCRIPTION_MODE_SUBTREE ? 1 : 0;
				this.activeIndex = startIndex;
				this.$nextTick(() => {
					note_ui_popoverPosition.positionPopoverUnderTrigger(this.$refs.bellTrigger, this.$refs.bellPopover);
					this.focusMenuItem(startIndex);
					this.popoverAnchorDispose = note_ui_popoverPosition.keepPopoverAnchored(this.$refs.bellTrigger, this.$refs.bellPopover, () => this.closePopover());
				});
			},
			// [#10] Menu rows in DOM order - mirrors note.ui.avatar-stack's menuItemElements().
			menuItemElements() {
				const popover = this.$refs.bellPopover;
				return popover instanceof HTMLElement ? [...popover.querySelectorAll('[role^="menuitem"]')] : [];
			},
			focusMenuItem(index) {
				const items = this.menuItemElements();
				if (items.length === 0) {
					return;
				}
				const clamped = Math.max(0, Math.min(items.length - 1, index));
				this.activeIndex = clamped;
				items[clamped]?.focus();
			},
			activateMenuItem(key) {
				if (key === 'off') {
					this.unsubscribe();
					return;
				}
				if (key === 'mute') {
					this.mute();
					return;
				}
				if (key === 'resume') {
					this.resume();
					return;
				}
				this.selectMode(key);
			},
			// [#10] Roving-tabindex menu keydown - same key set as note.ui.avatar-stack's
			// onParticipantsMenuKeydown, adapted to this popover's own row activation.
			onMenuKeydown(event) {
				const lastIndex = this.menuOptionKeys.length - 1;
				switch (event.key) {
					case 'ArrowDown':
						event.preventDefault();
						this.focusMenuItem(this.activeIndex + 1);
						break;
					case 'ArrowUp':
						event.preventDefault();
						this.focusMenuItem(this.activeIndex - 1);
						break;
					case 'Home':
						event.preventDefault();
						this.focusMenuItem(0);
						break;
					case 'End':
						event.preventDefault();
						this.focusMenuItem(lastIndex);
						break;
					case 'Enter':
					case ' ':
						event.preventDefault();
						this.activateMenuItem(this.menuOptionKeys[this.activeIndex]);
						break;
					case 'Escape':
						event.preventDefault();
						this.closePopover(true);
						break;
					case 'Tab':
						// In place the popover sits right after the trigger, so focus may leave naturally.
						// Teleported it is the last child of body, and leaving from there would land on the first
						// control of the page: focus goes back to the trigger first - synchronously, before the
						// browser acts on this Tab - so the move it makes continues from the bell.
						this.closePopover(this.teleportTo !== '');
						break;
				}
			},
			closePopover(refocusTrigger = false) {
				// Focus first, close second: a host that only shows the trigger while its row holds the focus
				// (a row of the sidebar) hides it the moment the focus leaves the popover, and a hidden element
				// cannot take the focus back. While the popover is still open the trigger is on screen.
				if (refocusTrigger) {
					this.$refs.bellTrigger?.focus?.();
				}
				this.isOpen = false;
				this.detachOutsideClick();
				this.detachPopoverAnchor();
			},
			// The popover may be teleported out of the component's own root, so "inside the control" is
			// the two nodes together, not the root alone.
			containsNode(node) {
				const root = this.$refs.root;
				const popover = this.$refs.bellPopover;
				return root instanceof HTMLElement && root.contains(node) || popover instanceof HTMLElement && popover.contains(node);
			},
			handleFocusOut(event) {
				const nextFocus = event.relatedTarget;

				// [iOS] Close via focusout ONLY when focus moved to a real element (keyboard Tab). A
				// null/non-element relatedTarget is a tap-induced blur - iOS Safari doesn't focus <button>s
				// on tap, so closing here would race the trigger's own click and reopen the popover
				// ("second tap doesn't close"). Tap-outside/trigger re-tap are owned by the outside-click
				// listener and the toggle handler.
				if (!(nextFocus instanceof HTMLElement)) {
					return;
				}
				if (!this.containsNode(nextFocus)) {
					this.closePopover();
				}
			},
			attachOutsideClick() {
				if (this.outsideClickHandler) {
					return;
				}
				this.outsideClickHandler = event => {
					if (!this.containsNode(event.target)) {
						this.closePopover();
					}
				};

				// Deferred so the opening click itself doesn't immediately close the popover.
				setTimeout(() => {
					document.addEventListener('click', this.outsideClickHandler, true);
				}, 0);
			},
			detachPopoverAnchor() {
				if (typeof this.popoverAnchorDispose === 'function') {
					this.popoverAnchorDispose();
					this.popoverAnchorDispose = null;
				}
			},
			detachOutsideClick() {
				if (this.outsideClickHandler) {
					document.removeEventListener('click', this.outsideClickHandler, true);
					this.outsideClickHandler = null;
				}
			},
			selectMode(mode) {
				if (this.isSaving) {
					return;
				}
				this.closePopover(true);
				if (this.subscribed && this.mode === mode) {
					// The mode already in force is not re-sent: the press only closes the popover.
					return;
				}
				this.$emit('select-mode', mode);
			},
			unsubscribe() {
				if (this.isSaving) {
					return;
				}
				this.closePopover(true);
				this.$emit('unsubscribe');
			},
			mute() {
				if (this.isSaving) {
					return;
				}
				this.closePopover(true);
				this.$emit('mute');
			},
			resume() {
				if (this.isSaving) {
					return;
				}
				this.closePopover(true);
				this.$emit('resume');
			}
		},
		// language=Vue
		template: `
		<div ref="root" class="note-subscription-bell">
			<button
				ref="bellTrigger"
				type="button"
				:class="triggerClasses"
				:title="bellTitle"
				:aria-label="bellName"
				:data-testid="testId || null"
				:aria-haspopup="toggleOnly ? null : 'menu'"
				:aria-expanded="toggleOnly ? null : (isOpen ? 'true' : 'false')"
				:aria-pressed="toggleOnly ? (effectiveOn ? 'true' : 'false') : null"
				:aria-controls="isOpen ? bellPopoverId : null"
				@click.stop="handleTriggerClick"
			>
				<BIcon :name="iconName" :class="iconClass" aria-hidden="true" />
			</button>
			<Teleport :to="teleportTo || 'body'" :disabled="teleportTo === ''">
			<div
				v-if="isOpen"
				:id="bellPopoverId"
				ref="bellPopover"
				class="note-subscription-bell__popover"
				:class="popoverClass"
				role="menu"
				:aria-labelledby="bellTitleId"
				@keydown="onMenuKeydown"
				@focusout="handleFocusOut"
			>
				<template v-if="popoverState === 'direct' || popoverState === 'none'">
					<div :id="bellTitleId" class="note-subscription-bell__popover-title">{{ messages.subscriptionTitle }}</div>
					<!-- [#10 a11y] The row is the menu item and nothing inside it is: a menuitemradio may hold no
							 interactive descendant, and the role itself is not allowed on a label. The native radio stays
							 for what it draws and is inert, so it takes neither focus nor pointer, and the choice is made
							 by the row (children of this role are presentational, so nothing is announced twice). -->
					<div
						class="note-subscription-bell__option"
						role="menuitemradio"
						:aria-checked="subscribed && mode === 'self' ? 'true' : 'false'"
						:aria-disabled="isSaving ? 'true' : null"
						:tabindex="activeIndex === 0 ? 0 : -1"
						@click="selectMode('self')"
					>
						<input
							type="radio"
							inert
							tabindex="-1"
							:name="radioGroupName"
							value="self"
							:checked="subscribed && mode === 'self'"
							:disabled="isSaving"
						/>
						<span class="note-subscription-bell__option-text">
							<span class="note-subscription-bell__option-title">{{ messages.subscriptionScopeSelf }}</span>
							<span class="note-subscription-bell__option-desc">{{ messages.subscriptionScopeSelfDesc }}</span>
						</span>
					</div>
					<div
						class="note-subscription-bell__option"
						role="menuitemradio"
						:aria-checked="subscribed && mode === 'subtree' ? 'true' : 'false'"
						:aria-disabled="isSaving ? 'true' : null"
						:tabindex="activeIndex === 1 ? 0 : -1"
						@click="selectMode('subtree')"
					>
						<input
							type="radio"
							inert
							tabindex="-1"
							:name="radioGroupName"
							value="subtree"
							:checked="subscribed && mode === 'subtree'"
							:disabled="isSaving"
						/>
						<span class="note-subscription-bell__option-text">
							<span class="note-subscription-bell__option-title">{{ messages.subscriptionScopeSubtree }}</span>
							<span class="note-subscription-bell__option-desc">{{ messages.subscriptionScopeSubtreeDesc }}</span>
						</span>
					</div>
					<template v-if="popoverState === 'direct'">
						<div class="note-subscription-bell__sep"></div>
						<button
							type="button"
							class="note-subscription-bell__off"
							role="menuitem"
							:tabindex="activeIndex === 2 ? 0 : -1"
							:disabled="isSaving"
							@click="unsubscribe"
						>
							<span class="note-subscription-bell__off-icon-col">
								<BIcon :name="Outline.NOTIFICATION_OFF" class="note-subscription-bell__off-icon" aria-hidden="true" />
							</span>
							{{ messages.subscriptionOff }}
						</button>
					</template>
				</template>
				<template v-else-if="popoverState === 'inherited'">
					<div :id="bellTitleId" class="note-subscription-bell__info">{{ inheritedInfoText }}</div>
					<div class="note-subscription-bell__sep"></div>
					<button
						type="button"
						class="note-subscription-bell__off"
						role="menuitem"
						:tabindex="activeIndex === 0 ? 0 : -1"
						:disabled="isSaving"
						@click="mute"
					>
						<span class="note-subscription-bell__off-icon-col">
							<BIcon :name="Outline.NOTIFICATION_OFF" class="note-subscription-bell__off-icon" aria-hidden="true" />
						</span>
						{{ messages.subscriptionMute }}
					</button>
				</template>
				<template v-else-if="popoverState === 'muted'">
					<div :id="bellTitleId" class="note-subscription-bell__info">{{ messages.subscriptionMutedInfo }}</div>
					<div class="note-subscription-bell__sep"></div>
					<button
						type="button"
						class="note-subscription-bell__off"
						role="menuitem"
						:tabindex="activeIndex === 0 ? 0 : -1"
						:disabled="isSaving"
						@click="resume"
					>
						<span class="note-subscription-bell__off-icon-col">
							<BIcon :name="Outline.NOTIFICATION" class="note-subscription-bell__off-icon" aria-hidden="true" />
						</span>
						{{ messages.subscriptionResume }}
					</button>
				</template>
			</div>
			</Teleport>
		</div>
	`
	};

	// [NEW-C] Shared client half of the document-history push contract. The server registers the
	// NOTE_DOC_HISTORY_{documentId} tag in CollaborationProvider::subscribeUserToDocumentTag and
	// broadcasts freshly recorded b_note_event rows on it via HistoryPullGateway; FE extendWatch only
	// renews an existing tag, it never subscribes a new one. Both the sidebar feed (version-timeline)
	// and the activity-line chip consume this same stream — hence a single helper instead of two
	// copies of the subscribe/extend/route plumbing.
	const HISTORY_PUSH_COMMAND = 'documentHistoryEvent';
	const HISTORY_PULL_TAG_PREFIX = 'NOTE_DOC_HISTORY_';

	// Subscription lifecycle of the current user, pushed on their personal channel. Only
	// these two commands are routed; anything else is dropped before a consumer sees it.
	const SUBSCRIPTION_PUSH_COMMANDS = Object.freeze(['subscriptionSet', 'subscriptionRemove']);
	const SUBSCRIPTION_SCOPE_DOCUMENT = 'document';
	// The one depth that reaches nobody but the object it is written on. Everything else - a subscription
	// on the knowledge base, a subtree subscription on an ancestor, and any removal (which carries no
	// depth at all) - can change what reaches a document that is not named in the payload.
	const SUBSCRIPTION_MODE_SELF = 'self';

	// Subscribes to the pushed history-event stream for one document. `onEvent(event)` gets each pushed
	// tile (a listFeed row shape, see HistoryPullGateway::emit/FeedProvider::enrichOne). Returns a
	// disposer; calling it detaches the subscription. Safe to call before BX.PULL exists (no-op disposer).
	function subscribeDocumentHistory(documentId, onEvent) {
		const id = Number(documentId);
		if (!main_core.Type.isFunction(BX?.PULL?.subscribe) || !(id > 0) || !main_core.Type.isFunction(onEvent)) {
			return () => {};
		}
		const handler = data => {
			if (data?.command !== HISTORY_PUSH_COMMAND) {
				return;
			}
			const params = data?.params;
			if (Number(params?.documentId) !== id || !main_core.Type.isPlainObject(params?.event)) {
				return;
			}
			onEvent(params.event);
		};
		const unsubscribe = BX.PULL.subscribe({
			type: pull_client.PullClient.SubscriptionType.Server,
			moduleId: 'note',
			callback: handler
		});
		extendDocumentHistoryWatch(id);
		return () => {
			if (typeof unsubscribe === 'function') {
				unsubscribe();
			}
		};
	}

	// Subscribes to the subscription commands that can concern one document - its own row and
	// anything that may cover it from above. `onChange({ command, mode })` carries the direct mode
	// of the change; the effective state of the document also depends on coverage, so a consumer re-reads
	// rather than adopting it blindly - which is why the filter errs towards passing a change through.
	// Returns a disposer. Safe to call before BX.PULL exists (no-op disposer). No per-document tag here:
	// these commands travel on the user's personal channel.
	function subscribeDocumentSubscription(documentId, onChange) {
		const id = Number(documentId);
		if (!main_core.Type.isFunction(BX?.PULL?.subscribe) || !(id > 0) || !main_core.Type.isFunction(onChange)) {
			return () => {};
		}
		const handler = data => {
			const command = String(data?.command || '');
			if (!SUBSCRIPTION_PUSH_COMMANDS.includes(command)) {
				return;
			}
			const params = data?.params;
			const mode = params?.mode ?? null;
			// Another document's own-depth row is the only change that provably cannot reach this document.
			const isForeignSelfRow = params?.scope === SUBSCRIPTION_SCOPE_DOCUMENT && Number(params?.entityId) !== id && mode === SUBSCRIPTION_MODE_SELF;
			if (isForeignSelfRow) {
				return;
			}
			onChange({
				command,
				mode
			});
		};
		const unsubscribe = BX.PULL.subscribe({
			type: pull_client.PullClient.SubscriptionType.Server,
			moduleId: 'note',
			callback: handler
		});
		return () => {
			if (typeof unsubscribe === 'function') {
				unsubscribe();
			}
		};
	}

	// Cheap keepalive for the per-document tag — extendWatch prolongs an already-registered tag, it
	// does not create one (that happened server-side). Call it when a consumer becomes visible again.
	function extendDocumentHistoryWatch(documentId) {
		if (!main_core.Type.isFunction(BX?.PULL?.extendWatch)) {
			return;
		}
		const id = Number(documentId);
		if (id > 0) {
			BX.PULL.extendWatch(`${HISTORY_PULL_TAG_PREFIX}${id}`);
		}
	}

	// Duplicated from note.editor's utils/show-error-toast.js on purpose: the helper depends on no
	// editor internals, and duplicating it keeps this extension free of a cross-bundle import back
	// into note.editor.
	function showErrorToast(message) {
		const content = String(message || '').trim();
		if (!content) {
			return;
		}

		// The text of a refusal comes from the server, and `ui.notification` renders the content of a
		// balloon as HTML (`Tag.render` in `balloon.ts`): anything angular in a message - a document title,
		// a file name, the text of an error - would be parsed as markup. Escaped before it goes in.
		note_ui_notify.notifyError({
			content: main_core.Text.encode(content),
			position: 'top-right',
			autoHideDelay: 4000
		});
	}

	// Subscription bell of the activity line: the "#bellLine" control plus the scope popover
	// per mockup-activity-line.html's #popSub. This half owns the state and the transport - it adopts
	// the bootstrap snapshot (or loads it from SubscriptionController.getState), writes through
	// SubscriptionApi and reconciles the effective state afterwards. The control itself, the popover
	// and its keyboard model live in SubscriptionBellView, shared with the row of the favorites block.
	//
	// A subscription changed in another session (or by the same user in another tab) re-reads the
	// state, so the bell of an open document stops relying on the page being reloaded.
	//
	// MODES-01: this half is also where the shipped modes are read. The state handed to the control is
	// brought to that map, and the form of the control follows from how many modes it holds - one leaves
	// nothing to choose. `mute()`/`resume()` stay in place and are out of reach while `muted` is not
	// shipped. Whether the bell exists at all is the caller's question (ActivityLine asks
	// hasSubscriptionSurface): a subscription no longer needs the document to be in the favorites list,
	// so the bell is offered on every article the line is drawn for.
	const SubscriptionBellComponent = {
		name: 'NoteDocumentHistorySubscriptionBell',
		components: {
			SubscriptionBellView
		},
		props: {
			documentId: {
				type: Number,
				required: true
			},
			// Not required by the document-scope set()/getState() contract (the server
			// resolves the document's own collection when it's omitted) — accepted so the
			// caller can pass it through explicitly when it already has it at hand.
			collectionId: {
				type: Number,
				default: 0
			},
			// Bell state bundled with the document bootstrap (see DocumentSubscriptionStateResolver):
			// `{ subscribed, mode, muted, inherited, inheritedSource }`. When present the bell adopts it
			// on mount instead of issuing its own getState request; absent → it falls back to getState.
			// Shape matches getState's `document` block, so both paths reuse applyState().
			initialState: {
				type: Object,
				default: null
			},
			messages: {
				type: Object,
				required: true
			}
		},
		data() {
			return {
				subscribed: false,
				mode: null,
				// [inherited] Covered by an ancestor subtree / collection subscription (no direct row) —
				// the bell reads as active and the popover explains the source instead of offering a
				// redundant scope choice. `muted` is the per-document negative override of that coverage.
				inherited: false,
				inheritedSource: null,
				// Title of the covering source (nearest subtree-subscribed ancestor, or the collection) —
				// names it in the info line ("within the «…» section") so the coverage isn't a vague "parent".
				inheritedTitle: '',
				muted: false,
				isLoading: false,
				isSaving: false
			};
		},
		computed: {
			// MODES-01 / Q-1: only a direct row in a shipped mode counts as a subscription here. A row of a
			// mode outside the shipping delivers nothing, so reading it as active would promise notifications
			// that never arrive - it reads as "not subscribed" instead, and one press rewrites it into the
			// shipped mode (set() upserts), after which the state has fixed itself.
			isShippedSubscription() {
				return this.subscribed && isShippedSubscriptionMode(SUBSCRIPTION_SCOPE_DOCUMENT$1, this.mode);
			},
			// Coverage from above is a state of the control only while `muted` is shipped: the inherited and
			// muted layouts exist to suppress that coverage, and coverage nothing can suppress has nothing to
			// offer. Derived from the mode map, so returning `muted` to it brings both layouts back by itself.
			isCovered() {
				return this.inherited && isShippedSubscriptionMode(SUBSCRIPTION_SCOPE_DOCUMENT$1, SUBSCRIPTION_MODE_MUTED);
			},
			// One shipped mode leaves nothing to choose, so the control is a plain toggle. A second mode
			// brings the scope popover back on its own - widening the shipping must not need a component edit.
			isToggleOnly() {
				return SHIPPED_SUBSCRIPTION_MODES[SUBSCRIPTION_SCOPE_DOCUMENT$1].length < 2;
			},
			toggleMode() {
				return SHIPPED_SUBSCRIPTION_MODES[SUBSCRIPTION_SCOPE_DOCUMENT$1][0] ?? SUBSCRIPTION_MODE_SELF$1;
			},
			// The state surface the view draws from - already brought to the shipped modes, because the
			// control is presentational and normalizes nothing itself.
			bellState() {
				return {
					mode: this.isShippedSubscription ? this.mode : null,
					subscribed: this.isShippedSubscription,
					muted: this.muted && this.isCovered,
					inherited: this.isCovered,
					inheritedSource: this.inheritedSource,
					inheritedTitle: this.inheritedTitle
				};
			}
		},
		created() {
			this.subscriptionPullDispose = null;
			// Own announcements come back through the same bus; adopting them would cost a second settle
			// request for a state this component already holds. Delivery is synchronous, so a flag set right
			// before the emit is enough to recognise the echo.
			this.skipOwnSubscriptionEcho = false;
			this.localSubscriptionHandler = event => {
				if (this.skipOwnSubscriptionEcho) {
					this.skipOwnSubscriptionEcho = false;
					return;
				}
				const data = event?.getData?.() ?? {};
				const scope = String(data.scope || SUBSCRIPTION_SCOPE_DOCUMENT$1);
				if (scope !== SUBSCRIPTION_SCOPE_DOCUMENT$1 || Number(data.entityId) !== Number(this.documentId)) {
					// Not this document's own row - but a subscription on the knowledge base or on the
					// subtree of an ancestor changes what reaches this document, and the payload does not say
					// whether it does. Only the server can tell, so the read waits for the announcement that
					// has the server's answer behind it; an unconfirmed one would be read before the write.
					if (data.confirmed === true) {
						void this.loadState();
					}
					return;
				}

				// The state travels with the announcement, so the bell lights up in the frame of the press with
				// no read of its own. A read here would race the sender: the sidebar announces the change
				// optimistically, before its write reaches the server, and getState would answer with the state
				// from before it - the bell would flip back and then forward again on the push. Coverage from
				// above is not touched by a write on this document's own row, so what is held stays valid, and
				// the push that follows settles the rest.
				if (data.state) {
					this.subscribed = Boolean(data.state.subscribed);
					this.mode = this.subscribed ? String(data.state.mode || '') : null;
					this.muted = Boolean(data.state.muted);
					return;
				}
				void this.loadState();
			};
			main_core_events.EventEmitter.subscribe('Note:subscriptionChanged', this.localSubscriptionHandler);
		},
		mounted() {
			// Adopt the bootstrap snapshot when the caller supplied it (see initialState prop) — no
			// getState round-trip on document open. Fall back to a fetch only when it's absent.
			if (main_core.Type.isPlainObject(this.initialState)) {
				this.applyState(this.initialState);
			} else {
				void this.loadState();
			}
			this.subscribeSubscriptionEvents();
		},
		beforeUnmount() {
			this.unsubscribeSubscriptionEvents();
			main_core_events.EventEmitter.unsubscribe('Note:subscriptionChanged', this.localSubscriptionHandler);
			this.localSubscriptionHandler = null;
		},
		watch: {
			// The editor remounts per document, so this rarely fires — but re-adopt the fresh bootstrap
			// snapshot (or refetch) defensively if the caller ever reuses the instance across documents.
			documentId() {
				if (main_core.Type.isPlainObject(this.initialState)) {
					this.applyState(this.initialState);
				} else {
					void this.loadState();
				}
				this.subscribeSubscriptionEvents();
			}
		},
		methods: {
			// Broadcasts a subscription change on this document over the local bus of the page. The state
			// travels with it: every other bell of the same object (the row of the favorites block) can then
			// light up in this frame instead of waiting for the pull round-trip.
			// `confirmed` distinguishes the announcement of the optimistic flip from the one backed by the
			// server's answer: a listener that has to re-read coverage from above can only trust the latter.
			emitSubscriptionChanged(confirmed = true) {
				this.skipOwnSubscriptionEcho = true;
				main_core_events.EventEmitter.emit('Note:subscriptionChanged', new main_core_events.BaseEvent({
					data: {
						scope: SUBSCRIPTION_SCOPE_DOCUMENT$1,
						entityId: Number(this.documentId),
						state: this.bellState,
						confirmed
					}
				}));
			},
			// Shared by the bootstrap-adopt and getState paths — both carry the same `document` shape.
			applyState(state) {
				this.subscribed = Boolean(state?.subscribed);
				this.mode = this.subscribed ? String(state?.mode || '') : null;
				this.inherited = Boolean(state?.inherited);
				this.inheritedSource = this.inherited ? String(state?.inheritedSource || '') : null;
				this.inheritedTitle = this.inherited ? String(state?.inheritedTitle || '') : '';
				this.muted = Boolean(state?.muted);
			},
			// The payload carries the direct mode only; the effective state also depends on
			// coverage from above, so the event is a signal to re-read rather than a state to adopt.
			subscribeSubscriptionEvents() {
				this.unsubscribeSubscriptionEvents();
				this.subscriptionPullDispose = subscribeDocumentSubscription(this.documentId, () => {
					void this.loadState();
				});
			},
			unsubscribeSubscriptionEvents() {
				if (typeof this.subscriptionPullDispose === 'function') {
					this.subscriptionPullDispose();
				}
				this.subscriptionPullDispose = null;
			},
			async loadState() {
				const documentId = Number(this.documentId);
				if (!(documentId > 0)) {
					return;
				}
				this.isLoading = true;
				try {
					const state = await SubscriptionApi.getState({
						documentId,
						collectionId: Number(this.collectionId) || null
					});
					this.applyState(state?.document ?? null);
				} catch {
					// Leave the bell in its default "not subscribed" state rather than showing
					// a misleading toggle — same reasoning as ViewsWidgetComponent.loadSnapshot().
				} finally {
					this.isLoading = false;
				}
			},
			async selectMode(mode) {
				if (this.isSaving) {
					return;
				}

				// Optimistic: flip colour this frame, reconcile against the server afterwards. set() is
				// idempotent, so the only reason to touch state again is a failure - then roll back to the
				// captured previous state and surface a toast.
				const previous = {
					subscribed: this.subscribed,
					mode: this.mode
				};
				this.subscribed = true;
				this.mode = mode;
				// The row of the sidebar lights up in the frame of the press, like the star does.
				this.emitSubscriptionChanged(false);
				this.isSaving = true;
				try {
					await SubscriptionApi.set({
						scope: SUBSCRIPTION_SCOPE_DOCUMENT$1,
						entityId: this.documentId,
						mode
					});
					// Reconcile: a direct subscription may sit atop inherited coverage — reload the true
					// effective state rather than trusting the optimistic flip.
					await this.loadState();
					this.emitSubscriptionChanged();
				} catch (error) {
					this.subscribed = previous.subscribed;
					this.mode = previous.mode;
					// The optimistic announcement has already been adopted elsewhere - take it back.
					this.emitSubscriptionChanged(false);
					showErrorToast(error?.message || this.messages.subscriptionSetError);
				} finally {
					this.isSaving = false;
				}
			},
			async unsubscribe() {
				if (this.isSaving) {
					return;
				}

				// Optimistic (see selectMode) — remove() is idempotent, so mirror the same flow.
				const previous = {
					subscribed: this.subscribed,
					mode: this.mode
				};
				this.subscribed = false;
				this.mode = null;
				this.emitSubscriptionChanged(false);
				this.isSaving = true;
				try {
					await SubscriptionApi.remove({
						scope: SUBSCRIPTION_SCOPE_DOCUMENT$1,
						entityId: this.documentId
					});
					// Removing the direct row can leave inherited coverage in place (ancestor subtree /
					// collection) — reload so the bell settles to the real effective state.
					await this.loadState();
					this.emitSubscriptionChanged();
				} catch (error) {
					this.subscribed = previous.subscribed;
					this.mode = previous.mode;
					// The optimistic announcement has already been adopted elsewhere - take it back.
					this.emitSubscriptionChanged(false);
					showErrorToast(error?.message || this.messages.subscriptionRemoveError);
				} finally {
					this.isSaving = false;
				}
			},
			// [inherited] Suppress this document's notifications despite an ancestor subtree / collection
			// subscription — writes a MODE_MUTED row (negative override). remove() later lifts it (resume).
			async mute() {
				if (this.isSaving) {
					return;
				}
				const previousMuted = this.muted;
				this.muted = true; // optimistic: bell off this frame
				this.emitSubscriptionChanged(false);
				this.isSaving = true;
				try {
					await SubscriptionApi.set({
						scope: SUBSCRIPTION_SCOPE_DOCUMENT$1,
						entityId: this.documentId,
						mode: SUBSCRIPTION_MODE_MUTED
					});
					await this.loadState();
					this.emitSubscriptionChanged();
				} catch (error) {
					this.muted = previousMuted;
					this.emitSubscriptionChanged(false);
					showErrorToast(error?.message || this.messages.subscriptionSetError);
				} finally {
					this.isSaving = false;
				}
			},
			// [inherited] Lift the mute (delete the MODE_MUTED row) — coverage falls back to the ancestor
			// subtree / collection subscription that was there before.
			async resume() {
				if (this.isSaving) {
					return;
				}
				const previousMuted = this.muted;
				this.muted = false; // optimistic: back to inherited coverage
				this.emitSubscriptionChanged(false);
				this.isSaving = true;
				try {
					await SubscriptionApi.remove({
						scope: SUBSCRIPTION_SCOPE_DOCUMENT$1,
						entityId: this.documentId
					});
					await this.loadState();
					this.emitSubscriptionChanged();
				} catch (error) {
					this.muted = previousMuted;
					this.emitSubscriptionChanged(false);
					showErrorToast(error?.message || this.messages.subscriptionRemoveError);
				} finally {
					this.isSaving = false;
				}
			}
		},
		// language=Vue
		template: `
		<SubscriptionBellView
			:state="bellState"
			:is-saving="isSaving"
			:toggle-only="isToggleOnly"
			:toggle-mode="toggleMode"
			test-id="note-activity-subscription"
			:messages="messages"
			@select-mode="selectMode"
			@unsubscribe="unsubscribe"
			@mute="mute"
			@resume="resume"
		/>
	`
	};

	// Thin client wrapper around FavoriteController for the star of the activity line -
	// same shape as subscription-api.js (one static method per action, plain data objects in/out). Only
	// the document scope is here: the star of a knowledge base lives in the sidebar row, not in a document.
	const ENTITY_TYPE_DOCUMENT = 'document';
	class FavoriteApi {
		// Adds the document to the personal list; without a position it goes in first.
		static add({
			documentId
		}) {
			return note_client.getNoteClient().run('note.infrastructure.FavoriteController.add', {
				entityType: ENTITY_TYPE_DOCUMENT,
				entityId: Number(documentId),
				position: null
			});
		}

		// Removes the row. Idempotent: a missing row is not an error.
		static remove({
			documentId
		}) {
			return note_client.getNoteClient().run('note.infrastructure.FavoriteController.remove', {
				entityType: ENTITY_TYPE_DOCUMENT,
				entityId: Number(documentId)
			});
		}
	}

	// Local bus of the page, shared with the sidebar (NoteEvent.FAVORITE_CHANGED there). A literal here on
	// purpose: note.sidebar already depends on this extension for the bell popover, so it cannot be
	// imported back.
	const FAVORITE_CHANGED_EVENT = 'Note:favoriteChanged';

	// A write per document at a time: a second request could only race the first.
	const pending = new Map();
	function emitFavoriteChanged(data) {
		main_core_events.EventEmitter.emit(FAVORITE_CHANGED_EVENT, new main_core_events.BaseEvent({
			data: {
				entityType: 'document',
				...data
			}
		}));
	}
	function request(documentId, isFavorite) {
		try {
			return isFavorite ? FavoriteApi.remove({
				documentId
			}) : FavoriteApi.add({
				documentId
			});
		} catch (error) {
			return Promise.reject(error);
		}
	}

	// Flips the favorite flag of a document the way the star of the activity line does, for any control of
	// the page. The announcement goes out with the optimistic flip, not after the answer - the row of the
	// sidebar has to light up in the same frame as the control that was pressed. The second announcement,
	// `confirmed`, carries the server's answer, including the refusal that rolls the press back; `item` is the
	// finished row of the favorites block, or null to leave the block to re-read. Resolves to the final state.
	function toggleDocumentFavorite({
		documentId,
		isFavorite,
		hint,
		messages
	}) {
		const entityId = Number(documentId);
		const previous = isFavorite === true;
		if (!(entityId > 0)) {
			return Promise.resolve(previous);
		}
		if (pending.has(entityId)) {
			return pending.get(entityId);
		}
		emitFavoriteChanged({
			entityId,
			isFavorite: !previous,
			hint: hint ?? null
		});

		// A chain rather than an async function: the answer settles the press in the fewest ticks, so the control
		// that waits for it is released in the frame the answer arrives.
		const write = request(entityId, previous).then(answer => {
			const isAdded = !previous;
			emitFavoriteChanged({
				entityId,
				isFavorite: isAdded,
				confirmed: true,
				item: isAdded ? answer?.item ?? null : null
			});
			return isAdded;
		}, error => {
			// A refused write leaves the server holding the state from before the press, so the roll-back
			// is as settled as an answer: it releases the press instead of opening a new one.
			emitFavoriteChanged({
				entityId,
				isFavorite: previous,
				confirmed: true,
				item: null
			});
			showErrorToast(error?.message || (previous ? messages?.favoriteRemoveError : messages?.favoriteAddError));
			return previous;
		});
		pending.set(entityId, write);
		void write.finally(() => pending.delete(entityId));
		return write;
	}

	// Star of the activity line: adds the open document to the personal favorites list and takes
	// it back out. Unlike the bell it is NOT gated by the notifications setting - the list exists on its
	// own - and it needs document VIEW, not edit, the same right the bell needs.
	//
	// State is one and the same as the sidebar's: when the sidebar is on the page its store is the owner
	// of the flag (optimistic toggles, EVENT-01 pushes, the loaded pages of the block all land there), so
	// a change made in a row of the sidebar shows up here without a reload. `initialFavorite` is the
	// bootstrap value for the case where the store has never heard of this document; the local
	// flag on top of both is what the user's own press flips this frame.
	const FavoriteStarComponent = {
		name: 'NoteDocumentHistoryFavoriteStar',
		components: {
			BIcon: ui_iconSet_api_vue.BIcon
		},
		props: {
			documentId: {
				type: Number,
				required: true
			},
			// Bootstrap value of the flag; `null` means the caller has not reported one.
			initialFavorite: {
				type: Boolean,
				default: null
			},
			// What the sidebar needs to draw the row of the favorites block within the frame of the press
			// instead of after a read of the list: it travels with the announcement below. An empty title
			// reports nothing - a nameless row is worse than the wait it saves.
			documentTitle: {
				type: String,
				default: ''
			},
			documentEmoji: {
				type: String,
				default: null
			},
			collectionId: {
				type: Number,
				default: 0
			},
			messages: {
				type: Object,
				required: true
			}
		},
		// The bell next to the star is gated by the same flag (notifications live on favorites), and the
		// star is its owner here - including the optimistic frame, which no store reports on a page
		// without a sidebar.
		emits: ['favorite-change'],
		inject: {
			// The sidebar of the page, when there is one. Optional by design: the activity line also
			// renders where no sidebar is mounted.
			noteSidebarState: {
				default: null
			}
		},
		data() {
			return {
				localFavorite: null,
				isSaving: false
			};
		},
		computed: {
			starIcon() {
				return this.isFavorite ? ui_iconSet_api_vue.Solid.FAVORITE : ui_iconSet_api_vue.Outline.FAVORITE;
			},
			sharedFavorite() {
				const favorites = this.noteSidebarState?.favorites;
				if (!favorites || typeof favorites.isFavorite !== 'function') {
					return null;
				}
				return favorites.isFavorite('document', Number(this.documentId));
			},
			isFavorite() {
				return this.localFavorite ?? this.initialFavorite ?? this.sharedFavorite ?? false;
			},
			starTitle() {
				return this.isFavorite ? this.messages.activityFavoriteOff : this.messages.activityFavoriteOn;
			}
		},
		created() {
			this.favoriteEventHandler = event => {
				const data = event?.getData?.() ?? {};
				if (String(data.entityType) !== 'document' || Number(data.entityId) !== Number(this.documentId)) {
					return;
				}
				this.localFavorite = data.isFavorite === true;
				// The answer releases the star in the frame it arrives, as the bell beside it is released.
				if (data.confirmed === true) {
					this.isSaving = false;
				}
			};
			main_core_events.EventEmitter.subscribe(FAVORITE_CHANGED_EVENT, this.favoriteEventHandler);
		},
		beforeUnmount() {
			main_core_events.EventEmitter.unsubscribe(FAVORITE_CHANGED_EVENT, this.favoriteEventHandler);
			this.favoriteEventHandler = null;
		},
		watch: {
			isFavorite: {
				immediate: true,
				handler(value) {
					this.$emit('favorite-change', value);
				}
			},
			// A change in the store is a change of the shared state - adopt it. Only changes are followed:
			// the store answers "not in the list" for a document it has never loaded, and that answer must
			// not overrule the bootstrap value on mount.
			sharedFavorite(value) {
				if (typeof value === 'boolean') {
					this.localFavorite = value;
				}
			},
			documentId() {
				this.localFavorite = null;
			}
		},
		methods: {
			// The open document as the sidebar's block would draw it. Nesting is left out: this page knows
			// nothing about the children of the document, and the push of the add reports them.
			favoriteHint() {
				const title = String(this.documentTitle ?? '').trim();
				if (title === '') {
					return null;
				}
				const hint = {
					title,
					collectionId: Number(this.collectionId) || 0
				};
				if (typeof this.documentEmoji === 'string' && this.documentEmoji !== '') {
					hint.emoji = this.documentEmoji;
				}
				return hint;
			},
			async toggle() {
				const documentId = Number(this.documentId);
				if (this.isSaving || !(documentId > 0)) {
					return;
				}

				// Optimistic: the star fills in this frame and falls back on failure.
				const previous = this.isFavorite;
				this.localFavorite = !previous;
				this.isSaving = true;
				try {
					const isFavorite = await toggleDocumentFavorite({
						documentId,
						isFavorite: previous,
						hint: this.favoriteHint(),
						messages: this.messages
					});
					if (Number(this.documentId) === documentId) {
						this.localFavorite = isFavorite;
					}
				} finally {
					this.isSaving = false;
				}
			}
		},
		// language=Vue
		// The star reports a write of its own while it is on the wire, the way the bell beside it does: a
		// press made in the meantime is dropped (see toggle), and dropped by a control that looks live it
		// left the reader with nothing at all - on a slow portal the press that undoes the first one went
		// missing, and the star stayed as the first press had left it.
		template: `
		<button
			type="button"
			class="note-activity-line__control --interactive"
			:class="{ '--on': isFavorite }"
			:title="starTitle"
			:aria-label="messages.activityFavoriteState"
			:aria-pressed="isFavorite ? 'true' : 'false'"
			:disabled="isSaving"
			data-testid="note-activity-favorite"
			@click="toggle"
		>
			<BIcon :name="starIcon" class="note-activity-line__control-icon" aria-hidden="true" />
		</button>
	`
	};

	// The application root sets note-mobile from the server flag or the window width (note-app.js);
	// it names the layout of the page, never the mobile application.
	function isMobileLayout() {
		return main_core.Dom.hasClass(document.documentElement, 'note-mobile');
	}

	// Activity line hub under the document title: three slots - last-change chip
	// (opens the history sidebar), views eye and subscription bell. The chip's payload is `lastChange`
	// (`{ authors, time }`, bundled into the document bootstrap payload by the backend) — `null` falls
	// back to a generic "open history" label instead of inventing an author/time.
	//
	// [#11/#12 rework] While a version preview is open (note.editor's DocumentEditorComponent — see
	// its `contentOnly`/preview state), the caller feeds `previewInfo` instead: same `{ authors, time }`
	// shape, but sourced from the previewed version rather than the live document. `previewInfo` wins
	// over `lastChange` for the chip, and also hides the eye/bell (mockup's `pvActions="meta"`:
	// `#eyeCtl,#bellLine{display:none}`) — those read live-document state that doesn't apply to a
	// past version.
	//
	// The eye slot is the working ViewsWidgetComponent. It needs `documentId` and the
	// live-collaboration `provider` (for the real-time overlay, reusing AwarenessManager per Block
	// 5 — see views-widget.js) — both are explicit props on this component now, handed down by the
	// caller (note.editor's DocumentEditorComponent). Previously read via `this.$parent` back when
	// this component still lived inside note.editor itself; that coupling is gone now that this
	// component is its own extension.
	//
	// The bell slot is the working SubscriptionBellComponent (self-contained - it loads its
	// own subscribed/mode state from SubscriptionController.getState, same pattern as the eye).
	// Subscribing only requires document VIEW rights (see SubscriptionController::assertTargetViewAccess),
	// not edit — the bell is NOT gated by `canEdit`.
	const ActivityLineComponent = {
		name: 'NoteDocumentHistoryActivityLine',
		components: {
			LastChangeChip,
			NoteAvatarStack: note_ui_avatarStack.NoteAvatarStack,
			ViewsWidgetComponent,
			BacklinksWidgetComponent: note_ui_backlinks.BacklinksWidgetComponent,
			SubscriptionBellComponent,
			FavoriteStarComponent
		},
		props: {
			documentId: {
				type: Number,
				required: true
			},
			// The PushPullYjsProvider instance — passed straight through to ViewsWidgetComponent,
			// see its own prop doc for details.
			provider: {
				type: Object,
				default: null
			},
			// Not consumed internally today — accepted for contract parity with
			// VersionTimelineComponent (both hubs render next to document content and may need it
			// for future edit-gated affordances).
			canEdit: {
				type: Boolean,
				default: false
			},
			// Handed down to SubscriptionBellComponent — optional (the server falls back to the
			// document's own collection when it's 0/omitted), passed through when the caller
			// already has it (see note-editor.js's own `collectionId` prop). Also read by
			// BacklinksWidgetComponent, which labels only the sources living in another knowledge base.
			collectionId: {
				type: Number,
				default: 0
			},
			// [#2] Bootstrap snapshot of the last content change: `{ authors: [{id,name,avatar}],
			// time: <ISO 8601 string> } | null`. Normalized upstream in note.app's
			// route-document-resolver.js and threaded through note.editor's state/EditorMount —
			// see note-editor.js's own `lastChange` prop doc. [NEW-C] This is only the page-load
			// value; after mount a live `content_changed` push overrides it via `liveLastChange`
			// (see effectiveChipInfo), so the chip stays fresh without a reload.
			lastChange: {
				type: Object,
				default: null
			},
			// ISO-8601 creation timestamp of the document. When there is no last-change info to
			// show, the chip falls back to "Created <date>" instead of the generic "open history" label.
			createdAt: {
				type: String,
				default: null
			},
			// ISO-8601 timestamp of the last change, as the public answer of the document reports it
			// (PublicResponseMapper::mapDocument). A visitor keeps the date of the last change - one of
			// the two exceptions to the meta information hidden from them - and the ordinary chip cannot
			// serve it: it is built from authors, and the public answer names none.
			updatedAt: {
				type: String,
				default: null
			},
			// notifications_enabled UI flag. When false the bell is not drawn at all - the feature is
			// hidden whole, and nothing is delivered behind it either (NotificationDrainAgent).
			notificationsEnabled: {
				type: Boolean,
				default: false
			},
			// [#11/#12] Same shape as `lastChange`, sourced from the version currently open in the
			// main editor's read-only preview. Non-null overrides `lastChange` for the chip and
			// hides the eye/bell (see class doc above).
			previewInfo: {
				type: Object,
				default: null
			},
			// [#6] Initial "who viewed" snapshot bundled with the document bootstrap payload —
			// passed straight through to ViewsWidgetComponent, which uses it as a base and skips
			// its own getViews call when present. See that component's own prop doc.
			initialViews: {
				type: Object,
				default: null
			},
			// Backlinks counter bundled with the document bootstrap - passed straight through
			// to BacklinksWidgetComponent, which adopts it instead of reading the count itself. See that
			// component's own prop doc.
			initialBacklinks: {
				type: Object,
				default: null
			},
			// The public-mode flag. Of the whole line a visitor keeps the incoming links and the date of the last
			// change: the history chip with its co-authors, the views widget with its counter and the favorite
			// star are not mounted at all - a widget that mounted and got a 401 from the combat action is not a
			// hidden one, it just failed. None of the three is described by a right of the permissions dictionary,
			// so the flag is what shuts them. The date is not shut with them: it is one of the two exceptions to
			// the meta information hidden from a visitor, and it is drawn as a plain date instead of the chip,
			// because the ordinary chip is built from authors the public answer does not carry. Also passed
			// straight through to BacklinksWidgetComponent: the public circuit has its own pair of backlink
			// actions. Never inject here - the meta line renders inside the editor's own Vue app, which note.app's
			// provide() does not reach.
			isPublicMode: {
				type: Boolean,
				default: false
			},
			// Off for a template: it is not read, followed, kept in favorites or linked to as an article is,
			// so the views, the incoming links, the star and the bell stay away, with their requests.
			showActions: {
				type: Boolean,
				default: true
			},
			// Bell state bundled with the document bootstrap — passed straight through to
			// SubscriptionBellComponent, which adopts it instead of its own getState call on mount.
			initialSubscription: {
				type: Object,
				default: null
			},
			// "In favorites" flag from the document bootstrap - passed straight through to
			// FavoriteStarComponent. `null` leaves the star to the sidebar's own state (see its prop doc).
			initialFavorite: {
				type: Boolean,
				default: null
			},
			// Title of the open document - handed to FavoriteStarComponent, which reports it with the star's
			// announcement so the sidebar can draw the row of the block at once (see its prop doc).
			documentTitle: {
				type: String,
				default: ''
			},
			documentEmoji: {
				type: String,
				default: null
			},
			// [own-view bug fix] `{ id, name, avatar, ... }` — passed straight through to
			// ViewsWidgetComponent, which uses it to add the current user to the viewers list on
			// mount when the bootstrap snapshot hasn't recorded their own view yet (see that
			// component's own prop/class doc).
			currentUser: {
				type: Object,
				default: () => ({})
			},
			messages: {
				type: Object,
				required: true
			},
			// [avatar profile] Optional function-prop from the caller (note.editor's note-editor.js) —
			// invoked with a user id when a chip author avatar or a views-list viewer row is clicked.
			// Threaded down to ViewsWidgetComponent as well.
			openUserProfile: {
				type: Function,
				default: null
			},
			// Colleagues reading the article right now, the reader excluded: `[{ id, name, color, avatar, mode }]`.
			// Shown on the mobile layout only - the wide header shows them as avatars.
			presentUsers: {
				type: Array,
				default: () => []
			},
			// Phrases of the presence menu, owned by the host: `{ title, viewing, editing }`.
			presenceLabels: {
				type: Object,
				default: () => ({})
			}
		},
		// open-internal-link is relayed from the backlinks widget: only the host has a router.
		emits: ['open-history', 'open-internal-link'],
		data() {
			return {
				// [NEW-C, live chip] Latest content-change snapshot learned from the pushed history
				// stream after mount — starts null (chip shows the bootstrap `lastChange` prop) and,
				// once a `content_changed` event arrives, overrides it so the chip updates in place
				// without a reload. Same `{ authors, time }` shape as `lastChange`.
				liveLastChange: null,
				mobileLayout: isMobileLayout()
			};
		},
		created() {
			// Non-reactive pull disposer (a bare function handle, deliberately outside data()).
			this.historyPullDispose = null;
			this.layoutObserver = null;
		},
		mounted() {
			this.subscribeHistory();
			// The presence is shown on the mobile layout only, and the layout can change under an open page.
			this.layoutObserver = new MutationObserver(() => {
				this.mobileLayout = isMobileLayout();
			});
			this.layoutObserver.observe(document.documentElement, {
				attributes: true,
				attributeFilter: ['class']
			});
		},
		beforeUnmount() {
			this.unsubscribeHistory();
			this.layoutObserver?.disconnect();
			this.layoutObserver = null;
		},
		watch: {
			// The host editor app is remounted per document, so this rarely fires — but reset+resubscribe
			// defensively in case the caller ever reuses the instance across documents.
			documentId() {
				this.liveLastChange = null;
				this.subscribeHistory();
			}
		},
		computed: {
			isPreviewMode() {
				return this.previewInfo !== null;
			},
			// An article is followed with `self`, and that is shipped, so the line carries a bell wherever
			// the option leaves the feature on. Asked of the policy rather than stated here, so neither
			// narrowing the shipping nor switching the option is an edit of this line.
			hasSubscriptionBell() {
				return !this.isPublicMode && hasSubscriptionSurface(SUBSCRIPTION_SCOPE_DOCUMENT$1, this.notificationsEnabled);
			},
			// The date of the last change for a visitor: the phrase of the combat chip, day and time, with
			// no author and no avatar - a visitor is told when the article changed, not by whom. Empty in
			// the combat circuit, where the same fact is served by the chip itself.
			publicChangedDate() {
				if (!this.isPublicMode) {
					return '';
				}
				const ts = toActivityTimestampSeconds(this.updatedAt);
				if (ts === null) {
					return '';
				}
				return buildActivityChipText(ts, {
					[ActivityDayKind.Today]: this.messages.activityChangedToday,
					[ActivityDayKind.Yesterday]: this.messages.activityChangedYesterday,
					[ActivityDayKind.Date]: this.messages.activityChangedAtDate
				});
			},
			// A person with the count, the names in its menu - compact, like the phone header had it.
			presenceParticipants() {
				if (!this.mobileLayout || this.isPublicMode || !Array.isArray(this.presentUsers)) {
					return [];
				}
				return this.presentUsers.filter(user => Number(user?.id) > 0);
			},
			effectiveChipInfo() {
				// A version preview wins over everything; otherwise the freshest live content-change
				// snapshot wins over the bootstrap one, so the chip tracks edits made after page load.
				const info = this.previewInfo ?? this.liveLastChange ?? this.lastChange;
				return main_core.Type.isPlainObject(info) ? info : null;
			}
		},
		methods: {
			// [NEW-C, live chip] Subscribe to the same pushed history stream the sidebar feed reads, but
			// only to keep the chip's "last change" fresh. `content_changed` is visible to every role
			// (EventVisibilityPolicy MTX-01), so reacting to it here leaks nothing the reader can't see.
			subscribeHistory() {
				this.unsubscribeHistory();
				this.historyPullDispose = subscribeDocumentHistory(this.documentId, event => this.handleHistoryEvent(event));
			},
			unsubscribeHistory() {
				if (typeof this.historyPullDispose === 'function') {
					this.historyPullDispose();
				}
				this.historyPullDispose = null;
			},
			handleHistoryEvent(event) {
				if (!main_core.Type.isPlainObject(event) || String(event.type || '') !== 'content_changed') {
					return;
				}

				// A content change is described by its authors alone: whoever compacted it is not one of them.
				const rawAuthors = Array.isArray(event.authors) ? event.authors : [];
				const authors = rawAuthors.map(author => ({
					id: Number(author?.id) || 0,
					name: String(author?.name || ''),
					avatar: author?.avatar || null,
					// Keep the server identity color (see version-timeline.js) so the chip avatar matches
					// the caret / timeline instead of falling back to the palette.
					color: author?.color || null
				}));
				const time = typeof event.createdAt === 'string' ? event.createdAt : '';
				if (authors.length === 0 || time === '') {
					return;
				}
				this.liveLastChange = {
					authors,
					time
				};
			},
			handleChipClick() {
				this.$emit('open-history');
			},
			handleAvatarClick(participant) {
				const id = Number(participant?.id);
				if (Number.isInteger(id) && id > 0 && typeof this.openUserProfile === 'function') {
					this.openUserProfile(id);
				}
			}
		},
		// language=Vue
		template: `
		<div class="note-activity-line" data-testid="note-activity-line">
			<span
				v-if="publicChangedDate !== ''"
				class="note-activity-line__chip note-activity-line__chip--static"
				data-testid="note-activity-chip-date"
			>{{ publicChangedDate }}</span>
			<template v-if="!isPublicMode">
			<LastChangeChip :last-change="effectiveChipInfo" :created-at="createdAt" :messages="messages"
				:show-authors="!isPreviewMode" @open-history="handleChipClick" @avatar-click="handleAvatarClick"/>
			<template v-if="presenceParticipants.length > 0">
				<span class="note-activity-line__chip-sep" aria-hidden="true">·</span>
				<span class="note-activity-line__presence" data-testid="note-activity-presence">
					<NoteAvatarStack
						:participants="presenceParticipants"
						:compact="true"
						:viewing-label="presenceLabels.viewing || ''"
						:editing-label="presenceLabels.editing || ''"
						:menu-aria-label="presenceLabels.title || ''"
					/>
				</span>
			</template>
			</template>
			<span v-if="!isPreviewMode && showActions" class="note-activity-line__actions" data-testid="note-activity-actions">
				<ViewsWidgetComponent
					v-if="!isPublicMode"
					:document-id="documentId"
					:provider="provider"
					:initial-views="initialViews"
					:current-user="currentUser"
					:messages="messages"
					:open-user-profile="openUserProfile"
				/>
				<!-- Slot order is fixed by the product: last change, views, incoming links,
						 favorites, subscription. -->
				<BacklinksWidgetComponent
					:document-id="documentId"
					:initial-backlinks="initialBacklinks"
					:is-public-mode="isPublicMode"
					@open-internal-link="$emit('open-internal-link', $event)"
				/>
				<!-- The star is not gated by the subscription shipping: the favorites list exists
						 independently of the bell. In "meta" mode (a version preview) it is hidden along
						 with the eye and the bell - see the wrapper above. -->
				<FavoriteStarComponent
					v-if="!isPublicMode"
					:document-id="documentId"
					:initial-favorite="initialFavorite"
					:document-title="documentTitle"
					:document-emoji="documentEmoji"
					:collection-id="collectionId"
					:messages="messages"
				/>
				<SubscriptionBellComponent
					v-if="hasSubscriptionBell"
					:document-id="documentId"
					:collection-id="collectionId"
					:initial-state="initialSubscription"
					:messages="messages"
				/>
			</span>
		</div>
	`
	};

	/**
	 * The whole feed-to-rows conversion of the history panel, kept away from the component: the panel
	 * loads events and owns the filter and the expanded runs, this module decides what is drawn.
	 *
	 * The order of the conversions is fixed: server order -> type filter -> day groups -> runs inside one
	 * day. Nothing here sorts or reorders the feed, and collapsing is presentation only — pagination
	 * counts loaded events, never drawn rows.
	 */

	// Canonical event types, mirroring EventVisibilityPolicy on the server. The labels are
	// gender-neutral nouns — no gendered "changed" verb forms.
	const EVENT_LABEL_KEYS = {
		created: 'historyEventCreated',
		content_changed: 'historyEventContentChanged',
		title_changed: 'historyEventTitleChanged',
		archived: 'historyEventArchived',
		archive_restored: 'historyEventArchiveRestored',
		trashed: 'historyEventTrashed',
		trash_restored: 'historyEventTrashRestored',
		moved: 'historyEventMoved',
		access_changed: 'historyEventAccessChanged'
	};

	// Two adjacent versions of one author already make a run; the mark of the latest version stays out
	// of every collapsed block.
	const RUN_MIN_SIZE = 2;

	// The panel rebuilds the model on every page, push, opened run and filter change. A row that comes
	// out the same is handed back as the very same object, and so is its list of authors: that is what
	// lets the row and its avatar stack skip the redraw. Keyed by objects only, so a feed that is gone
	// takes its rows with it.
	const milestoneCache = new WeakMap();
	const memberCache = new WeakMap();
	const runCache = new WeakMap();
	const runAuthorsCache = new WeakMap();
	// A day is kept by its first row: a fresh event lands in the day at the top, and every day below it
	// comes out the same and is not redrawn.
	const groupCache = new WeakMap();

	/**
	 * Rows of the panel, grouped by calendar day.
	 *
	 * @param {Array<Object>} events feed as loaded, in server order. The server narrows the pages by type
	 *        already, but pushed events of other types are kept in the feed too: they are still part of
	 *        the document's history and are drawn once the filter lets them through.
	 * @param {{
	 *   messages: Object,
	 *   selectedTypes: ?Array<string>,
	 *   expandedRuns: ?Array<string>,
	 *   newestKey: ?string,
	 * }} options
	 *        An empty (or absent) `selectedTypes` is not "nothing is shown" but "nothing is narrowed":
	 *        the whole feed passes through. Narrowing to an empty list is not a state the interface
	 *        offers — the way back to everything is the reset row of the filter.
	 *        `newestKey` names the freshest event of the document; without it, the head of the feed.
	 * @return {Array<Object>} groups of { key, testKey, dayKey, dateLabel, rows }
	 */
	function buildFeedGroups(events, options) {
		const feed = Array.isArray(events) ? events : [];
		const messages = main_core.Type.isPlainObject(options?.messages) ? options.messages : {};
		const selectedTypes = normalizeSelection(options?.selectedTypes);
		const expandedRuns = new Set(Array.isArray(options?.expandedRuns) ? options.expandedRuns : []);

		// The freshest milestone of the DOCUMENT, not of the narrowed feed: narrowing the list by type
		// must promote neither the mark of the latest version nor a run head. A feed loaded under
		// a filter does not start with that event, so the caller names it.
		const newestKey = main_core.Type.isStringFilled(options?.newestKey) ? options.newestKey : eventKey(feed[0]);
		const visible = selectedTypes === null ? feed : feed.filter(event => selectedTypes.has(String(event?.type || '')));

		// "today" and "yesterday" in the day headings move with the clock, not with the feed.
		const todayKey = main_date.DateTimeFormat.format('Ymd');
		const days = groupByDay(visible.map(event => getMilestone(event, messages, newestKey, todayKey)));
		return days.map(day => getGroup(day, collapseRuns(day.items, newestKey, expandedRuns, messages)));
	}
	function getGroup(day, rows) {
		const cached = groupCache.get(rows[0]);
		if (cached && cached.key === day.key && cached.dateLabel === day.dateLabel && cached.rows.length === rows.length && cached.rows.every((row, index) => row === rows[index])) {
			return cached;
		}
		const group = {
			...day,
			rows
		};
		groupCache.set(rows[0], group);
		return group;
	}
	function normalizeSelection(selectedTypes) {
		if (!Array.isArray(selectedTypes) || selectedTypes.length === 0) {
			return null;
		}
		return new Set(selectedTypes.map(type => String(type)));
	}
	function eventKey(event) {
		return String(event?.id ?? '');
	}
	function toTimestampSeconds(value) {
		if (!main_core.Type.isStringFilled(value)) {
			return null;
		}
		const ms = Date.parse(value);
		return Number.isNaN(ms) ? null : Math.floor(ms / 1000);
	}
	function getMilestone(event, messages, newestKey, todayKey) {
		if (!main_core.Type.isObject(event)) {
			return buildMilestone(event, messages, newestKey, normalizeAuthors(event));
		}

		// Read on every build, not only when something is rebuilt: an event changed in place must be
		// noticed.
		const fingerprint = fingerprintOf(event);
		const key = eventKey(event);
		const isNewest = key !== '' && key === newestKey;
		const cached = milestoneCache.get(event);
		const sameEvent = cached?.fingerprint === fingerprint;
		if (sameEvent && cached.messages === messages && cached.isNewest === isNewest && cached.todayKey === todayKey) {
			return cached.milestone;
		}

		// The people of a version depend on the event alone: a new mark or dictionary keeps them.
		const authors = sameEvent ? cached.milestone.authors : normalizeAuthors(event);
		const milestone = buildMilestone(event, messages, newestKey, authors);
		milestoneCache.set(event, {
			fingerprint,
			messages,
			isNewest,
			todayKey,
			milestone
		});
		return milestone;
	}

	// Everything of an event that its row is drawn from, so a row is rebuilt exactly when it may read
	// differently.
	function fingerprintOf(event) {
		const restoredFrom = event.restoredFrom;
		return JSON.stringify([eventKey(event), event.type, event.createdAt, event.versionId, event.openVersionId, event.openVersionCreatedAt, event.versionAvailable, main_core.Type.isPlainObject(restoredFrom) ? [restoredFrom.createdAt] : null, event.type === 'content_changed' ? null : fingerprintOfAuthor(event.actor), Array.isArray(event.authors) ? event.authors.map(author => fingerprintOfAuthor(author)) : null]);
	}
	function fingerprintOfAuthor(author) {
		return main_core.Type.isPlainObject(author) ? [author.id, author.name, author.avatar, author.color] : null;
	}
	function buildMilestone(event, messages, newestKey, authors) {
		const type = String(event?.type || '');
		const key = eventKey(event);
		const ts = toTimestampSeconds(event?.createdAt);
		const isNewest = key !== '' && key === newestKey;
		// What the row opens, decided by the server: for a content change its own snapshot, for a
		// rename or an archiving the state the document stood on back then. See
		// FeedProvider::resolveOpenVersion().
		const openVersionId = Number(event?.openVersionId);
		const cleared = isClearedContent(type, event);
		return {
			kind: 'milestone',
			key,
			// The test ids of a row follow its event, not its place: a fresh event on top must not
			// renumber, and so redraw, every row below it.
			testKey: key,
			type,
			// A restore names the version its content came from, and that is the whole story of the row:
			// saying "content changed" above it would only repeat what the signature already implies.
			// The signature is gone together with that version's own row, so an old milestone falls back
			// to the plain event name.
			title: buildTitle(type, event, cleared, messages),
			// The head of the unfiltered feed: the state the document is in right now. It is drawn like
			// any other row, with the mark of the latest version beside its time, and it is the row the
			// panel marks while no older version is being previewed.
			isNewest,
			timeText: buildTimeText(ts),
			latestText: isNewest ? String(messages.historyLabelLatestVersion || '') : '',
			label: buildStateLabel(type, event, cleared, messages),
			unavailable: isUnavailableContent(type, event, cleared),
			cleared,
			// dayKey is a non-displayed grouping key (stable 'Ymd'); dayLabel is the visible sticky
			// header — see formatDayLabel() for why no format is spelled out there.
			dayKey: ts === null ? '' : main_date.DateTimeFormat.format('Ymd', ts),
			dayLabel: ts === null ? '' : formatDayLabel(ts),
			// Raw ISO timestamp (not the localized time) — handed over as-is in the `preview` payload so
			// the caller's own chip (ActivityLineComponent) can format it the same way it formats
			// `lastChange.time`. It dates the VERSION the row opens, not the
			// event: on a rename those differ, and the strip above the document must not announce a time
			// other than the one whose content is on screen. The row itself still sits under the day of
			// its event — grouping goes by dayKey below.
			createdAt: main_core.Type.isString(event?.openVersionCreatedAt) && event.openVersionCreatedAt !== '' ? event.openVersionCreatedAt : main_core.Type.isString(event?.createdAt) ? event.createdAt : '',
			// Moment of the event itself, in seconds — what the time span of a run is read from.
			ts,
			authors,
			authorsLabel: buildAuthorsLabel(authors, messages),
			authorsTitle: authors.map(author => author.name).join(', '),
			// Any restore stands on its own row, signed or not: it is not an edit to fold with others.
			restored: main_core.Type.isPlainObject(event?.restoredFrom),
			// Any row with something behind it can be opened, service milestones included: a permission
			// change or an archiving happened to a document that looked a certain way, and that is what
			// opening the row shows. Only a row with nothing to show stays shut — an event older than the
			// first snapshot, an emptied document, or a content change whose own snapshot the TTL agent
			// has cleaned.
			restorable: Number.isInteger(openVersionId) && openVersionId > 0,
			versionId: Number.isInteger(openVersionId) && openVersionId > 0 ? openVersionId : null,
			// Set on the milestones of an expanded run: they give up their node on the rail.
			inRun: false
		};
	}

	// A content change that wrote no version at all is the document being emptied: there was nothing to
	// keep a version of.
	function isClearedContent(type, event) {
		const versionId = Number(event?.versionId);
		return type === 'content_changed' && event?.versionAvailable !== true && !(Number.isInteger(versionId) && versionId > 0);
	}

	// A version that was written and later cleaned up by the TTL agent. An emptied document had no
	// version to lose, so it is cleared rather than unavailable.
	function isUnavailableContent(type, event, cleared) {
		return type === 'content_changed' && !cleared && event?.versionAvailable !== true;
	}

	// What the row says happened. A restore names the version its content came from, and that is the
	// whole story: saying "content changed" above it would only repeat what the signature implies. The
	// signature is gone together with that version's own row, so an old restore falls back to the plain
	// name of the event.
	function buildTitle(type, event, cleared, messages) {
		return buildRestoredFromText(event, messages) || (cleared ? messages.historyEventContentCleared : '') || messages[EVENT_LABEL_KEYS[type]] || messages.historyEventContentChanged;
	}

	/**
	 * Everyone who took part in the milestone: of a content change — its authors in the order the server
	 * gives them, never whoever compacted or saved it; of any other event — whoever made it. An entry
	 * without a known user is dropped, so the list may be empty.
	 */
	function normalizeAuthors(event) {
		const actor = event?.type !== 'content_changed' && main_core.Type.isPlainObject(event?.actor) ? [event.actor] : [];
		const listed = Array.isArray(event?.authors) ? event.authors : [];
		const seen = new Set();
		const authors = [];
		[...actor, ...listed].forEach(author => {
			const id = Number(author?.id);
			if (!Number.isInteger(id) || id <= 0 || seen.has(id)) {
				return;
			}
			seen.add(id);
			authors.push({
				id,
				name: String(author?.name || ''),
				avatar: author?.avatar || null,
				// Preserve the server identity color so the avatar matches the caret / views / chip;
				// dropping it here made NoteAvatarStack fall back to the palette (wrong color).
				color: author?.color || null
			});
		});
		return authors;
	}

	// Time only, in the portal's 12h/24h format — the calendar day is named by the sticky group header
	// above, so the row does not repeat the date (see format-date.js).
	function buildTimeText(ts) {
		return ts === null ? '' : formatTime(ts);
	}

	// "today" / "yesterday" fall back to the portal's own long date for anything older. The words and
	// the date order are the culture's, not ours — no format is spelled out here.
	function formatDayLabel(ts) {
		return main_date.DateTimeFormat.format([['today', 'today'], ['yesterday', 'yesterday'], ['', main_date.DateTimeFormat.getFormat('LONG_DATE_FORMAT')]], ts);
	}

	/**
	 * State label of the row, or null when the row has none. Both conditions can meet on the only
	 * milestone of a document: it is the newest one (the mark of the latest version) and it is the
	 * creation (label).
	 *
	 * @return {?{text: string, style: string}}
	 */
	function buildStateLabel(type, event, cleared, messages) {
		if (type === 'created') {
			return {
				text: messages.historyLabelCreated,
				style: ui_system_label.LabelStyle.TINTED_NO_ACCENT
			};
		}
		if (isUnavailableContent(type, event, cleared)) {
			return {
				text: messages.historyLabelUnavailable,
				style: ui_system_label.LabelStyle.TINTED_ALERT
			};
		}
		return null;
	}
	function buildRestoredFromText(event, messages) {
		const restoredFrom = main_core.Type.isPlainObject(event?.restoredFrom) ? event.restoredFrom : null;
		const ts = toTimestampSeconds(restoredFrom?.createdAt);
		if (ts === null) {
			return '';
		}
		const format = [main_date.DateTimeFormat.getFormat('LONG_DATE_FORMAT'), main_date.DateTimeFormat.getFormat('SHORT_TIME_FORMAT')].join(', ');
		return fillPhrase(messages.historyRestoredFrom, {
			'#DATE#': main_date.DateTimeFormat.format(format, ts)
		});
	}

	// Only a single author is written out. A joint version is told by its avatars, as an avatar stack
	// usually is: each avatar names its person in a hint, and authorsTitle gives a screen reader all of
	// them.
	function buildAuthorsLabel(authors, messages) {
		if (authors.length !== 1) {
			return '';
		}
		return fillPhrase(messages.historyAuthorsOne, {
			'#NAME#': authors[0].name
		});
	}

	// All placeholders in one pass, each value taken literally: a user name may hold "$&" or another
	// placeholder, and neither may reshape the phrase.
	function fillPhrase(phrase, values) {
		return String(phrase || '').replaceAll(/#[\dA-Z_]+#/g, placeholder => main_core.Type.isString(values[placeholder]) ? values[placeholder] : placeholder);
	}

	// Adjacent milestones of the same calendar day. Adjacent only: the feed keeps the server order, so
	// one day interrupted by a milestone of another day legitimately gives two groups of the same date.
	// The key of a group is its date, and a repeated date is told apart by how many groups of it came
	// before. Nothing of the rows goes into it: a fresh event of today joins the group at its head, and
	// a key that moved with it would redraw the whole day under the reader's focus.
	function groupByDay(milestones) {
		const groups = [];
		const seenDays = new Map();
		let current = null;
		milestones.forEach(milestone => {
			if (!current || current.dayKey !== milestone.dayKey) {
				const repeat = seenDays.get(milestone.dayKey) ?? 0;
				seenDays.set(milestone.dayKey, repeat + 1);
				const testKey = repeat === 0 ? milestone.dayKey : `${milestone.dayKey}-${repeat}`;
				current = {
					key: `day-${testKey}`,
					testKey,
					dayKey: milestone.dayKey,
					dateLabel: milestone.dayLabel,
					items: [],
					rows: []
				};
				groups.push(current);
			}
			current.items.push(milestone);
		});
		return groups;
	}

	// A run is a stretch of adjacent plain content changes of one and the same author inside one day
	// group. Whatever tells its own story stays a row of its own: the freshest milestone (its mark),
	// a version whose snapshot is gone, an emptied document (no version to count), a restore, a joint
	// edit, an edit of nobody known.
	function isRunCandidate(milestone, newestKey) {
		return milestone.type === 'content_changed' && milestone.key !== newestKey && !milestone.unavailable && !milestone.cleared && !milestone.restored && milestone.authors.length === 1;
	}
	function collapseRuns(items, newestKey, expandedRuns, messages) {
		const rows = [];
		let index = 0;
		while (index < items.length) {
			const head = items[index];
			if (!isRunCandidate(head, newestKey)) {
				rows.push(head);
				index += 1;
				continue;
			}
			const authorId = head.authors[0].id;
			let last = index;
			while (last + 1 < items.length && isRunCandidate(items[last + 1], newestKey) && items[last + 1].authors[0].id === authorId) {
				last += 1;
			}
			const members = items.slice(index, last + 1);
			if (members.length < RUN_MIN_SIZE) {
				rows.push(head);
				index += 1;
				continue;
			}

			// A run stays open while any of its members was opened with it: a fresh event joins a run at
			// its head and the next page at its tail, and neither should fold what the reader unfolded.
			const memberKeys = members.map(member => memberRunKey(member));
			const expanded = memberKeys.some(key => expandedRuns.has(key));
			rows.push(getRun(members, memberKeys, expanded, messages));
			if (expanded) {
				// The members are drawn as siblings of the run row — only their node on the rail is traded
				// for a spacer.
				members.forEach(member => rows.push(getRunMember(member)));
			}
			index = last + 1;
		}
		return rows;
	}
	function memberRunKey(member) {
		return `run-${member.key}`;
	}

	// The row of a run is named after its oldest member. The newest end is the one that moves: the
	// latest version drops into the run as soon as a fresher one is saved, and a row renamed by that
	// would be drawn anew, taking the reader's focus with it.
	function runKey(members) {
		return memberRunKey(members[members.length - 1]);
	}
	function getRunMember(member) {
		let row = memberCache.get(member);
		if (!row) {
			row = {
				...member,
				inRun: true
			};
			memberCache.set(member, row);
		}
		return row;
	}
	function getRun(members, memberKeys, expanded, messages) {
		const head = members[0];
		const cached = runCache.get(head);
		if (cached && cached.expanded === expanded && cached.messages === messages && cached.members.length === members.length && cached.members.every((member, index) => member === members[index])) {
			return cached.run;
		}
		const run = buildRun(members, memberKeys, expanded, messages);
		runCache.set(head, {
			members,
			expanded,
			messages,
			run
		});
		return run;
	}
	function getRunAuthors(author) {
		let authors = runAuthorsCache.get(author);
		if (!authors) {
			authors = [author];
			runAuthorsCache.set(author, authors);
		}
		return authors;
	}
	function buildRun(members, memberKeys, expanded, messages) {
		const head = members[0];
		const title = main_core.Type.isFunction(messages.historyRunSummary) ? messages.historyRunSummary(members.length, buildRunTime(members, messages)) : '';
		return {
			kind: 'run',
			key: runKey(members),
			testKey: members[members.length - 1].key,
			memberKeys,
			count: members.length,
			title,
			// The author is drawn as a column of its own, the way a single version row draws it.
			authors: getRunAuthors(head.authors[0]),
			authorsLabel: head.authorsLabel,
			authorsTitle: head.authorsTitle,
			expanded,
			// A run row is neither restorable nor selectable: to reach a version inside it, open it.
			inRun: false
		};
	}

	// From the earliest version of the run to the latest, read by their moments rather than by their
	// places in the feed. A run that fits one minute prints that minute once.
	function buildRunTime(members, messages) {
		const moments = members.map(member => member.ts).filter(ts => ts !== null);
		if (moments.length === 0) {
			return '';
		}
		const from = formatTime(Math.min(...moments));
		const to = formatTime(Math.max(...moments));
		if (from === to) {
			return from;
		}
		return fillPhrase(messages.historyRunTimeRange, {
			'#FROM#': from,
			'#TO#': to
		});
	}

	/**
	 * One store of the document's history events, shared by every narrowing of the feed.
	 *
	 * Pages come from the server already narrowed by type, so the store remembers, per event type, how
	 * deep that type is loaded without gaps: a type is "covered" down to a cursor when every event of it
	 * newer than the cursor is in the store. A narrowing is shown down to the shallowest coverage among
	 * its types — below that one of them may still have a gap. The next page of a narrowing starts
	 * from that same point. Hence what one narrowing loaded is reused by every other one: lifting a
	 * filter after scrolling under it draws what is already here and only asks for what is missing.
	 *
	 * Order is the server's: newest first, by creation time, then by id.
	 *
	 * A coverage is null (nothing of the type loaded yet), a cursor { createdAt, id } (loaded down to and
	 * including that event) or FEED_END (all of the type is here).
	 */
	const FEED_END = 'end';
	function position(item) {
		const id = Number(item?.id);
		const time = main_core.Type.isStringFilled(item?.createdAt) ? Date.parse(item.createdAt) : Number.NaN;
		if (!Number.isInteger(id) || id <= 0 || Number.isNaN(time)) {
			return null;
		}
		return [time, id];
	}

	// Negative when `a` comes first in the feed, that is, when it is newer.
	function compare(a, b) {
		if (a[0] !== b[0]) {
			return b[0] - a[0];
		}
		return b[1] - a[1];
	}

	// Deeper is further down the feed. Nothing loaded is the shallowest of all, everything loaded the
	// deepest.
	function isShallower(a, b) {
		if (a === b || b === null || a === FEED_END) {
			return false;
		}
		if (a === null || b === FEED_END) {
			return true;
		}
		return compare(position(a), position(b)) < 0;
	}
	function deeper(a, b) {
		return isShallower(a, b) ? b : a;
	}
	function shallowest(coverages) {
		return coverages.reduce((found, coverage) => isShallower(coverage, found) ? coverage : found, FEED_END);
	}

	/**
	 * Events merged into the store: deduplicated by id, in feed order. An event without an id or a time
	 * cannot be placed and is dropped.
	 */
	function mergeEvents(stored, incoming) {
		if (isFreshHead(stored, incoming)) {
			return [incoming[0], ...stored];
		}
		const byId = new Map();
		[...stored, ...incoming].forEach(event => {
			const at = position(event);
			if (at !== null && !byId.has(at[1])) {
				byId.set(at[1], {
					event,
					at
				});
			}
		});
		return [...byId.values()].sort((a, b) => compare(a.at, b.at)).map(({
			event
		}) => event);
	}

	// A live event is as a rule the freshest one of the document: it goes on top, and the order of the
	// store stands as it is.
	function isFreshHead(stored, incoming) {
		const head = position(stored[0]);
		const at = incoming.length === 1 ? position(incoming[0]) : null;
		if (head === null || at === null || compare(at, head) >= 0) {
			return false;
		}
		return !stored.some(event => Number(event?.id) === at[1]);
	}

	/**
	 * What to ask the server for to extend the narrowing by one page, or null when it is loaded in full.
	 *
	 * Every type of the narrowing that is not loaded in full goes into the request, from the shallowest
	 * coverage on. Types already loaded deeper come back again and are deduplicated, but the page is then
	 * entirely below the point the narrowing is shown down to, so one page always shows one page more.
	 */
	function planNextPage(coverage, types) {
		const open = types.filter(type => coverage[type] !== FEED_END);
		if (open.length === 0) {
			return null;
		}
		const from = shallowest(open.map(type => coverage[type] ?? null));
		return {
			types: open,
			afterCursor: from === null ? null : {
				...from
			}
		};
	}

	/**
	 * Coverage after a page of `types` arrived: down to the page's cursor, or in full when there is no
	 * next page. A type already loaded deeper keeps its depth. A cursor that names no event cannot be
	 * continued from, and paging stops there.
	 */
	function applyPage(coverage, types, nextCursor) {
		const next = {
			...coverage
		};
		const reached = position(nextCursor) === null ? FEED_END : {
			...nextCursor
		};
		types.forEach(type => {
			next[type] = deeper(next[type] ?? null, reached);
		});
		return next;
	}

	/**
	 * The events of the narrowing that can be shown without a gap: of the given types, down to the
	 * shallowest coverage among them.
	 */
	function coveredEvents(stored, coverage, types) {
		const wanted = new Set(types);
		const until = shallowest(types.map(type => coverage[type] ?? null));
		if (until === null) {
			return [];
		}
		const limit = until === FEED_END ? null : position(until);
		return stored.filter(event => {
			if (!wanted.has(String(event?.type || ''))) {
				return false;
			}
			return limit === null || compare(position(event), limit) <= 0;
		});
	}
	function hasMorePages(coverage, types) {
		return types.some(type => coverage[type] !== FEED_END);
	}

	/**
	 * Rules of picking two versions to compare. The panel holds the picks and draws them, the document
	 * page decides what to do with a complete pair — so everything here is about the set itself and
	 * knows nothing about the editor.
	 */

	// A comparison is always between exactly two versions: there is no "compare three".
	const PAIR_SIZE = 2;
	const CONTENT_CHANGED = 'content_changed';

	/**
	 * A comparison is between versions the document was edited into, so only a change of the content can
	 * enter it, and the current version: it is a version too, whatever event happens to head the feed, and
	 * the switcher above the list is only a shortcut to comparing against it. A rename, a move or an
	 * archiving further down still opens the state the document stood on at that moment, but it writes no
	 * version of its own and carries no checkbox.
	 *
	 * A run stands for no single version, and to reach the versions inside it has to be opened. A change
	 * whose snapshot the TTL agent has cleaned has nothing to compare.
	 */
	function isPickable(row) {
		return row?.kind === 'milestone' && (row?.type === CONTENT_CHANGED || row?.isNewest === true) && row?.restorable === true && Number(row?.versionId) > 0;
	}

	/**
	 * Whether the pair already holds the version this row would bring. Taking it twice would compare a
	 * version against itself and show no difference at all, which looks like a broken comparison rather
	 * than an empty one.
	 */
	function holdsVersionOf(selection, row) {
		const versionId = Number(row?.versionId);
		return versionId > 0 && selection.some(pick => pick.versionId === versionId);
	}
	function isPicked(selection, row) {
		return selection.some(pick => pick.key === row?.key);
	}

	/**
	 * A pickable row the pair cannot take. Either it is full — the reader frees a slot by unpicking one
	 * of the two, which keeps "exactly two" true without silently dropping somebody's choice — or the
	 * row would bring a version already in the pair (see holdsVersionOf).
	 */
	function isPickBlocked(selection, row) {
		if (isPicked(selection, row)) {
			return false;
		}
		return selection.length >= PAIR_SIZE || holdsVersionOf(selection, row);
	}

	/**
	 * The picks after the row was clicked. Picking what is already picked releases it; picking a third
	 * one changes nothing — the interface does not offer it in the first place.
	 */
	function togglePick(selection, row) {
		if (!isPickable(row)) {
			return selection;
		}
		if (isPicked(selection, row)) {
			return selection.filter(pick => pick.key !== row.key);
		}

		// Both refusals are drawn as a disabled checkbox, but the rule lives here: the panel asks this
		// function what the picks become, and it must not be able to build a pair of one version twice.
		if (selection.length >= PAIR_SIZE || holdsVersionOf(selection, row)) {
			return selection;
		}
		return [...selection, {
			key: row.key,
			versionId: Number(row.versionId),
			createdAt: row.createdAt
		}];
	}

	/**
	 * The complete pair ordered from the older version to the newer one, whatever order they were
	 * clicked in: the base of a comparison is the older side.
	 *
	 * @return {?{left: number, right: number}} null while the pair is not complete
	 */
	function buildComparePair(selection) {
		const ordered = orderPicks(selection);
		if (ordered === null) {
			return null;
		}
		return {
			left: ordered[0].versionId,
			right: ordered[1].versionId
		};
	}

	/**
	 * The complete pair as picks, oldest first — for naming the two versions to the reader. Null while
	 * the pair is not complete.
	 *
	 * @return {?Array<Object>}
	 */
	function orderPicks(selection) {
		if (selection.length !== PAIR_SIZE) {
			return null;
		}
		return [...selection].sort(comparePicks);
	}

	// Older first. Timestamps decide; identical ones (or an unparsable date) fall back to the version
	// id, which grows with time as well.
	function comparePicks(one, other) {
		const oneTs = toTimestampSeconds(one.createdAt);
		const otherTs = toTimestampSeconds(other.createdAt);
		if (oneTs !== null && otherTs !== null && oneTs !== otherTs) {
			return oneTs - otherTs;
		}
		return one.versionId - other.versionId;
	}

	// One row of the filter: { type, label }.
	// The radio needs a group name, and a name is global to the document — two panels open at once
	// would otherwise share one radio group and unselect each other.
	let instanceCounter$3 = 0;

	/**
	 * Event-type filter of the history panel: a radio that resets the narrowing and one chip per type
	 * the role is allowed to see. Nothing here talks to the server — a chip press only reports the
	 * choice, and the panel decides what of it has to be loaded.
	 *
	 * The popup renders right after its own trigger, so Tab leaves it the way the browser wants and
	 * nothing routes focus by hand. Arrow keys are the addition, not the replacement: the radio and
	 * the chips are focusable elements of their own.
	 */
	const EventFilterPopupComponent = {
		name: 'NoteDocumentHistoryEventFilterPopup',
		components: {
			Chip: ui_system_chip_vue.Chip,
			RadioButton: ui_system_radiobutton_vue.RadioButton,
			TextSm: ui_system_typography_vue.TextSm
		},
		props: {
			// Every type the role may see, in the order the panel offers them.
			options: {
				type: Array,
				default: () => []
			},
			// The chosen types. Empty means nothing is narrowed and every event is shown — that is the
			// state the reset row stands for, and no chip is lit in it.
			selected: {
				type: Array,
				default: () => []
			},
			messages: {
				/** @type HistoryMessages */
				type: Object,
				required: true
			}
		},
		emits: ['reset', 'toggle', 'close'],
		setup() {
			return {
				ChipDesign: ui_system_chip_vue.ChipDesign,
				ChipSize: ui_system_chip_vue.ChipSize,
				RadioButtonSize: ui_system_radiobutton_vue.RadioButtonSize
			};
		},
		created() {
			instanceCounter$3 += 1;
			this.resetGroup = `note-history-event-filter-${instanceCounter$3}`;
			// The radio draws no text of its own: its name is the caption next to it.
			this.resetLabelId = `${this.resetGroup}-reset-label`;
		},
		computed: {
			isResetSelected() {
				return this.selected.length === 0;
			}
		},
		methods: {
			isSelected(type) {
				return this.selected.includes(type);
			},
			focusFirst() {
				this.focusableItems()[0]?.focus();
			},
			focusableItems() {
				const root = this.$el;
				return root instanceof HTMLElement ? [...root.querySelectorAll('.ui-radio-button__input, .note-event-filter-popup__chip')] : [];
			},
			moveFocus(step) {
				const items = this.focusableItems();
				if (items.length === 0) {
					return;
				}
				const current = items.indexOf(document.activeElement);
				const next = Math.max(0, Math.min(items.length - 1, (current < 0 ? 0 : current) + step));
				items[next]?.focus();
			},
			focusEdge(index) {
				const items = this.focusableItems();
				items[index < 0 ? items.length - 1 : 0]?.focus();
			},
			handleKeydown(event) {
				switch (event.key) {
					case 'ArrowDown':
					case 'ArrowRight':
						event.preventDefault();
						this.moveFocus(1);
						break;
					case 'ArrowUp':
					case 'ArrowLeft':
						event.preventDefault();
						this.moveFocus(-1);
						break;
					case 'Home':
						event.preventDefault();
						this.focusEdge(0);
						break;
					case 'End':
						event.preventDefault();
						this.focusEdge(-1);
						break;
					case ' ':
						// A chip answers Enter on its own; Space is the second half of the pair every
						// button-like control is expected to answer, and it must not scroll the panel.
						this.activateFocusedChip(event);
						break;
					case 'Escape':
						event.preventDefault();
						this.$emit('close', {
							refocusTrigger: true
						});
						break;
				}
			},
			activateFocusedChip(event) {
				const chip = document.activeElement?.closest?.('.note-event-filter-popup__chip');
				const index = chip instanceof HTMLElement ? this.focusableItems().indexOf(chip) : -1;
				if (index < 0) {
					return;
				}
				event.preventDefault();
				// The radio holds the first focusable slot, so the chips start one later.
				this.$emit('toggle', this.options[index - 1]?.type);
			},
			handleFocusOut(event) {
				const nextFocus = event.relatedTarget;
				// On iOS a tap does not focus the element it lands on, so `relatedTarget` is null and
				// closing here would race the trigger's own click and reopen the popup. Taps outside are
				// the caller's business (its outside-click listener); this branch is Tab only.
				if (!(nextFocus instanceof HTMLElement)) {
					return;
				}

				// A press on what takes no focus inside the popup - the text of "All events" - hands the
				// focus to the nearest focusable ancestor, the panel. That is not leaving the filter, and
				// closing here would take the row away before its click lands. Tab never goes there.
				if (this.$el instanceof HTMLElement && nextFocus.contains(this.$el)) {
					return;
				}

				// The trigger is a sibling of this popup, not a part of it, so focus landing on it reads as
				// "focus left" — and closing here would race the trigger's own click, which then reopens
				// what was just closed. Focus anywhere inside the anchor the popup lives in still counts
				// as being in the filter.
				const anchor = this.$el instanceof HTMLElement ? this.$el.parentElement : null;
				const scope = anchor instanceof HTMLElement ? anchor : this.$el;
				if (scope instanceof HTMLElement && !scope.contains(nextFocus)) {
					this.$emit('close', {
						refocusTrigger: false
					});
				}
			}
		},
		// language=Vue
		template: `
		<div
			class="note-event-filter-popup"
			role="group"
			:aria-label="messages.historyFilterTitle"
			data-testid="kb-change-history-web-event-filter-menu"
			@keydown="handleKeydown"
			@focusout="handleFocusOut"
		>
			<div
				class="note-event-filter-popup__reset"
				data-testid="kb-change-history-web-event-filter-reset-row"
				@click="$emit('reset')"
			>
				<RadioButton
					:group="resetGroup"
					:model-value="isResetSelected"
					:size="RadioButtonSize.Sm"
					:aria-labelledby="resetLabelId"
					data-testid="kb-change-history-web-event-filter-reset"
					@update:modelValue="$emit('reset')"
				/>
				<TextSm :id="resetLabelId" data-testid="kb-change-history-web-event-filter-reset-label">
					{{ messages.historyFilterAllEvents }}
				</TextSm>
			</div>
			<div
				class="note-event-filter-popup__divider"
				data-testid="kb-change-history-web-event-filter-divider"
			></div>
			<div class="note-event-filter-popup__chips" data-testid="kb-change-history-web-event-filter-chips">
				<Chip
					v-for="(option, index) in options"
					:key="option.type"
					class="note-event-filter-popup__chip"
					role="button"
					:text="option.label"
					:size="ChipSize.Sm"
					:design="isSelected(option.type) ? ChipDesign.Filled : ChipDesign.Outline"
					:aria-pressed="isSelected(option.type) ? 'true' : 'false'"
					:data-testid="'kb-change-history-web-event-chip-' + index"
					rounded
					@click="$emit('toggle', option.type)"
				/>
			</div>
		</div>
	`
	};

	/**
	 * The author column of a history row: the avatars of everyone who made the version and, for a single
	 * author, a label naming them. A joint version is told by its avatars alone, each naming its person
	 * in a hint. A version, the current version and a folded run all draw it, so the column has one width
	 * limit and cuts a long name the same way in every kind of row.
	 */
	const VersionAuthorComponent = {
		name: 'NoteDocumentHistoryVersionAuthor',
		components: {
			NoteAvatarStack: note_ui_avatarStack.NoteAvatarStack,
			TextSm: ui_system_typography_vue.TextSm
		},
		// <visually-hidden> comes from ui.a11y as a custom element, so it is not looked up among components
		compilerOptions: {
			isCustomElement: tag => tag === 'visually-hidden'
		},
		props: {
			authors: {
				type: Array,
				required: true
			},
			label: {
				type: String,
				default: ''
			},
			// Every name in full: the label may be cut, and a joint version has none, so the hover hint and
			// a screen reader get this list instead.
			title: {
				type: String,
				default: ''
			},
			testKey: {
				type: String,
				required: true
			},
			// 'version' or 'run': the test ids follow the row the column stands in.
			testidPrefix: {
				type: String,
				default: 'version'
			},
			clickable: {
				type: Boolean,
				default: false
			},
			menuAriaLabel: {
				type: String,
				default: ''
			},
			nameId: {
				type: String,
				default: null
			}
		},
		emits: ['avatar-click'],
		computed: {
			testid() {
				return `kb-change-history-web-${this.testidPrefix}`;
			},
			// ui.hint renders data-hint as HTML, as it does for the avatars: the names are user data.
			hint() {
				return this.title ? main_core.Text.encode(this.title) : null;
			},
			showsName() {
				return this.label !== '' && this.authors.length < 2;
			},
			// What a screen reader cannot take from the visible label: the names of a joint version, or
			// the full name behind a shortened one.
			hasHiddenNames() {
				return this.title !== '' && (!this.showsName || this.title !== this.label);
			}
		},
		mounted() {
			this.refreshHint();
		},
		updated() {
			this.refreshHint();
		},
		methods: {
			refreshHint() {
				if (this.$el instanceof HTMLElement) {
					ui_hint.Hint.init(this.$el);
				}
			}
		},
		// language=Vue
		template: `
		<div
			class="note-version-author"
			:data-testid="testid + '-author-' + testKey"
		>
			<NoteAvatarStack
				v-if="authors.length > 0"
				class="note-version-author__avatars"
				:data-testid="testid + '-avatar-' + testKey"
				:participants="authors"
				:avatars-clickable="clickable"
				:menu-aria-label="menuAriaLabel"
				@avatar-click="$emit('avatar-click', $event)"
			/>
			<!-- Keyed by the names: ui.hint binds a node once, so new names need a new node. -->
			<TextSm
				v-if="showsName"
				:id="nameId"
				:key="title"
				class="note-version-author__name"
				:data-hint="hint"
				data-hint-no-icon
				data-hint-html
				:aria-hidden="hasHiddenNames ? 'true' : null"
				:data-testid="testid + '-author-name-' + testKey"
			>{{ label }}</TextSm>
			<visually-hidden v-if="hasHiddenNames">{{ title }}</visually-hidden>
		</div>
	`
	};

	// Gives the explanation of every row an id of its own: the button that opens it points at it.
	let instanceCounter$2 = 0;

	// The author stack inside the card has controls of its own; their clicks bubble up to the card.
	const AUTHOR_STACK_SELECTOR = '.note-avatar-stack';

	/**
	 * One milestone of the history: a node on the timeline and a card next to it. The first line of the
	 * card carries the time, the mark of the latest version on the freshest row, the optional state label
	 * and the author; the second line names what happened - for a restore, that is the version its
	 * content came from.
	 *
	 * The explanation of an unavailable snapshot is a sibling of the row, not part of the card - it is
	 * aligned under the card, so the component renders two nodes rather than wrapping them into a
	 * container that would have no other job. It appears only when the row is pressed: a list where
	 * every dead version explains itself unprompted reads as a list of errors.
	 *
	 * The card itself is not a control: the clickable avatars live in it, and a control may not hold
	 * another. A mouse click anywhere on the card but the authors still opens the version; the keyboard and the screen
	 * reader get a real button around the time and the label, which the avatars stay outside of. A
	 * version that cannot be opened gets a button of its own that shows the explanation, and a static
	 * milestone has no button at all.
	 *
	 * Inside an opened run the row loses its node on the rail and keeps the column with a spacer - the
	 * stretch is marked by the run's own node above.
	 */
	const VersionRowComponent = {
		name: 'NoteDocumentHistoryVersionRow',
		inheritAttrs: false,
		components: {
			VersionAuthorComponent,
			UiCheckbox: ui_system_checkbox_vue.Checkbox,
			Label: ui_system_label_vue.Label,
			TextSm: ui_system_typography_vue.TextSm,
			TextXs: ui_system_typography_vue.TextXs
		},
		props: {
			// One milestone as the view model builds it: see buildMilestone() in feed-view-model.js.
			item: {
				type: Object,
				required: true
			},
			// What the test ids of the row end with: the key of its event, so a row keeps them wherever it
			// moves in the list.
			testKey: {
				type: String,
				required: true
			},
			// The version this row stands for is the one on screen: open in the preview, or the current one
			// when nothing is open.
			active: {
				type: Boolean,
				default: false
			},
			// The version is open because the reader opened it - not merely marked as the one the live
			// document stands on. Only this is a pressed button.
			previewed: {
				type: Boolean,
				default: false
			},
			// A milestone drawn inside an opened run: the run above already carries the node of the
			// whole stretch, so this row gives its own up and holds the column with a spacer.
			inRun: {
				type: Boolean,
				default: false
			},
			// This row stands for a version that can go into a comparison.
			pickable: {
				type: Boolean,
				default: false
			},
			// It is one of the two versions currently chosen.
			picked: {
				type: Boolean,
				default: false
			},
			// The pair is already full and this row is not in it: to take it, one of the two has to be
			// released first.
			pickBlocked: {
				type: Boolean,
				default: false
			},
			// Somewhere in the list a version is already chosen. While that lasts every checkbox stays
			// visible, so the reader sees both what is taken and what is out of reach.
			selecting: {
				type: Boolean,
				default: false
			},
			messages: {
				/** @type HistoryMessages */
				type: Object,
				required: true
			}
		},
		emits: ['select', 'avatar-click', 'pick'],
		data() {
			return {
				// Why the version cannot be opened is an answer to a question, so it waits until the
				// question is asked - a click on the row.
				noticeOpen: false,
				noticeId: `note-version-row-notice-${++instanceCounter$2}`
			};
		},
		setup() {
			return {
				LabelSize: ui_system_label.LabelSize,
				CheckboxSize: ui_system_checkbox.CheckboxSize
			};
		},
		computed: {
			latestText() {
				return this.item.isNewest ? String(this.item.latestText || '') : '';
			},
			// The event alone does not tell two rows apart - a list holds many edits of the text - so the
			// name carries the time the row shows. The mark of the latest version and a state label are
			// visible on the button too, so they are part of the name as well.
			ariaLabel() {
				const label = String(this.item.label?.text || '');
				return String(this.ariaPhrase(label !== '') || '').replace('#TITLE#', String(this.item.title || '')).replace('#TIME#', String(this.item.timeText || '')).replace('#LATEST#', this.latestText).replace('#LABEL#', label);
			},
			pickDescribedBy() {
				return [`${this.noticeId}-time`, this.latestText === '' ? null : `${this.noticeId}-latest`, `${this.noticeId}-kind`].filter(Boolean).join(' ');
			}
		},
		methods: {
			ariaPhrase(labeled) {
				if (this.latestText === '') {
					return labeled ? this.messages.historyTilePreviewAriaLabeled : this.messages.historyTilePreviewAria;
				}
				return labeled ? this.messages.historyTilePreviewLatestAriaLabeled : this.messages.historyTilePreviewLatestAria;
			},
			handleClick(event) {
				// A press of "+N" or of a co-author in its menu is an answer of the stack, not a choice
				// of the version.
				if (event?.target?.closest?.(AUTHOR_STACK_SELECTOR)) {
					return;
				}
				if (this.item.restorable) {
					this.$emit('select', this.item);
					return;
				}
				if (this.item.unavailable) {
					this.noticeOpen = !this.noticeOpen;
				}
			}
		},
		// language=Vue
		template: `
		<div
			class="note-version-row"
			:class="{
				'--restorable': item.restorable,
				'--active': active,
				'--current': item.isNewest,
				'--picked': picked,
				'--selecting': selecting,
			}"
			:data-testid="'kb-change-history-web-version-row-' + testKey"
		>
			<span
				v-if="inRun"
				class="note-version-row__spacer"
				:data-testid="'kb-change-history-web-timeline-spacer-' + testKey"
			></span>
			<span
				v-else
				class="note-version-row__node"
				:data-testid="'kb-change-history-web-timeline-node-' + testKey"
			></span>
			<!-- The buttons inside carry no handler of their own: their activation bubbles up here, so
					 a click on the card and a press of the button are one path. -->
			<div
				class="note-version-row__card"
				:data-testid="'kb-change-history-web-version-card-' + testKey"
				@click="handleClick"
			>
				<div class="note-version-row__head" :data-testid="'kb-change-history-web-version-head-' + testKey">
					<!-- The checkbox is not a second way into the version: a click on it must not open
							 the preview the card itself opens. -->
					<span v-if="pickable" class="note-version-row__pick" @click.stop>
						<!-- Every row has the same checkbox; the time and the event of the row tell them
								 apart. -->
						<UiCheckbox
							:model-value="picked"
							:disabled="pickBlocked"
							:size="CheckboxSize.Sm"
							:aria-label="messages.historyPickVersion"
							:aria-describedby="pickDescribedBy"
							:data-testid="'kb-change-history-web-version-pick-' + testKey"
							@update:model-value="$emit('pick', item)"
						/>
					</span>
					<component
						:is="item.restorable || item.unavailable ? 'button' : 'div'"
						:type="item.restorable || item.unavailable ? 'button' : null"
						class="note-version-row__stamp"
						:class="{ 'note-version-row__action': item.restorable }"
						:data-testid="'kb-change-history-web-version-action-' + testKey"
						:aria-label="item.restorable ? ariaLabel : null"
						:aria-pressed="item.restorable ? (previewed ? 'true' : 'false') : null"
						:aria-expanded="item.unavailable && !item.restorable ? (noticeOpen ? 'true' : 'false') : null"
						:aria-controls="item.unavailable && !item.restorable ? noticeId : null"
						:data-version-id="item.restorable ? item.versionId : null"
						:data-row-key="item.restorable ? item.key : null"
					>
						<TextSm
							:id="noticeId + '-time'"
							class="note-version-row__time"
							:data-testid="'kb-change-history-web-version-time-' + testKey"
						>{{ item.timeText }}</TextSm>
						<!-- A space as text: the flex row draws nothing of it, but the visible text of the
								 button reads "12:10 Created" and not "12:10Created", as its name does. -->
						<template v-if="latestText">{{ ' ' }}</template>
						<TextSm
							v-if="latestText"
							:id="noticeId + '-latest'"
							class="note-version-row__latest"
							:data-testid="'kb-change-history-web-version-latest-' + testKey"
						>{{ latestText }}</TextSm>
						<template v-if="item.label">{{ ' ' }}</template>
						<Label
							v-if="item.label"
							:value="item.label.text"
							:style="item.label.style"
							:size="LabelSize.XS"
							:data-testid="'kb-change-history-web-version-label-' + testKey"
						/>
					</component>
					<VersionAuthorComponent
						:authors="item.authors || []"
						:label="item.authorsLabel || ''"
						:title="item.authorsTitle || ''"
						:test-key="testKey"
						testid-prefix="version"
						:clickable="true"
						:menu-aria-label="messages.historyCoAuthorsTitle"
						@avatar-click="$emit('avatar-click', $event)"
					/>
				</div>
				<TextXs
					:id="noticeId + '-kind'"
					class="note-version-row__kind"
					:data-testid="'kb-change-history-web-version-kind-' + testKey"
				>{{ item.title }}</TextXs>
			</div>
		</div>
		<div
			v-if="item.unavailable && noticeOpen"
			:id="noticeId"
			class="note-version-row__unavailable"
			:data-testid="'kb-change-history-web-version-unavailable-notice-' + testKey"
		>
			<TextXs
				:data-testid="'kb-change-history-web-version-unavailable-text-' + testKey"
			>{{ messages.historyUnavailableNote }}</TextXs>
		</div>
	`
	};

	const CHEVRON_SIZE = 12;

	// Gives the caption and the author of every run ids of their own: the node that opens the run is
	// named by them.
	let instanceCounter$1 = 0;

	/**
	 * A stretch of adjacent versions of one author, folded into a single row: a node with a chevron on
	 * the timeline and a card naming how many versions are inside and when they were made, with the
	 * author in the same column every row of the list draws. Opening it draws
	 * the versions themselves right below, so a run is a way of shortening the list, not of hiding it.
	 *
	 * The run itself stands for no version — it cannot be opened and carries no selection.
	 */
	const VersionRunRowComponent = {
		name: 'NoteDocumentHistoryVersionRunRow',
		inheritAttrs: false,
		components: {
			BIcon: ui_iconSet_api_vue.BIcon,
			TextSm: ui_system_typography_vue.TextSm,
			VersionAuthorComponent
		},
		props: {
			// One run row as the view model builds it: see buildRun() in feed-view-model.js.
			row: {
				type: Object,
				required: true
			},
			// What the test ids of the row end with: the key of its oldest version, so a row keeps them wherever it
			// moves in the list.
			testKey: {
				type: String,
				required: true
			},
			messages: {
				/** @type HistoryMessages */
				type: Object,
				required: true
			}
		},
		emits: ['toggle'],
		data() {
			const id = ++instanceCounter$1;
			return {
				// The node is named by the run's own caption and its author, so a screen reader hears which
				// run it opens; whether it is open is told by aria-expanded alone.
				titleId: `note-version-run-title-${id}`,
				authorNameId: `note-version-run-author-${id}`
			};
		},
		setup() {
			return {
				CHEVRON_SIZE
			};
		},
		computed: {
			chevronName() {
				return this.row.expanded ? ui_iconSet_api_vue.Outline.CHEVRON_DOWN_L : ui_iconSet_api_vue.Outline.CHEVRON_RIGHT_L;
			},
			toggleLabel() {
				return this.row.expanded ? this.messages.historyRunCollapse : this.messages.historyRunExpand;
			},
			labelledBy() {
				return this.row.authorsLabel ? `${this.titleId} ${this.authorNameId}` : this.titleId;
			}
		},
		// language=Vue
		template: `
		<div
			class="note-version-run"
			:class="{ '--expanded': row.expanded }"
			:data-testid="'kb-change-history-web-version-run-' + testKey"
		>
			<!-- The node is the control itself: a run has no other action, and the 20px circle with a
					 chevron is what is clickable. -->
			<button
				type="button"
				class="note-version-run__node"
				:data-testid="'kb-change-history-web-run-node-' + testKey"
				:aria-expanded="row.expanded ? 'true' : 'false'"
				:aria-labelledby="labelledBy"
				:title="toggleLabel"
				@click="$emit('toggle')"
			>
				<span
					class="note-version-run__chevron"
					:data-testid="'kb-change-history-web-run-chevron-' + testKey"
				>
					<BIcon
						:name="chevronName"
						:size="CHEVRON_SIZE"
						:data-testid="'kb-change-history-web-run-chevron-glyph-' + testKey"
						aria-hidden="true"
					/>
				</span>
			</button>
			<!-- The card widens the hit area of the same action; it is not a second tab stop, so the
					 keyboard still has exactly one way in. The avatar of the run is no control either: a
					 press on it folds or unfolds the run like any other press on the card. -->
			<div
				class="note-version-run__card"
				:data-testid="'kb-change-history-web-run-card-' + testKey"
				@click="$emit('toggle')"
			>
				<TextSm
					:id="titleId"
					class="note-version-run__title"
					:data-testid="'kb-change-history-web-run-title-' + testKey"
				>{{ row.title }}</TextSm>
				<VersionAuthorComponent
					:authors="row.authors || []"
					:label="row.authorsLabel || ''"
					:title="row.authorsTitle || ''"
					:test-key="testKey"
					testid-prefix="run"
					:clickable="false"
					:name-id="authorNameId"
				/>
			</div>
		</div>
	`
	};

	/**
	 * One day of the history: its heading and its rows. A day is a component of its own so that a change
	 * of one day redraws that day alone: the view model hands an unchanged day back as the very same
	 * object, and a fresh event, which lands in the day at the top, leaves the rest of the list as it is.
	 */
	const VersionGroupComponent = {
		name: 'NoteDocumentHistoryVersionGroup',
		components: {
			Text2Xs: ui_system_typography_vue.Text2Xs,
			VersionRowComponent,
			VersionRunRowComponent
		},
		props: {
			// One day as the view model builds it: see buildFeedGroups() in feed-view-model.js.
			group: {
				type: Object,
				required: true
			},
			messages: {
				type: Object,
				required: true
			},
			previewVersionId: {
				type: Number,
				default: 0
			},
			previewRowKey: {
				type: String,
				default: ''
			},
			compareActive: {
				type: Boolean,
				default: false
			},
			selectedVersions: {
				type: Array,
				default: () => []
			}
		},
		emits: ['select', 'pick', 'avatar-click', 'toggle-run'],
		computed: {
			isSelecting() {
				return this.selectedVersions.length > 0;
			}
		},
		methods: {
			isRowPickable(row) {
				return isPickable(row);
			},
			isRowPicked(row) {
				return isPicked(this.selectedVersions, row);
			},
			isRowPickBlocked(row) {
				return isPickBlocked(this.selectedVersions, row);
			},
			// The row of the version the document is showing. With a preview open that is the previewed
			// version; with none, the document is showing its current state, so the freshest milestone is
			// marked — the reader always sees where they stand.
			//
			// A comparison is the exception: on screen are two chosen versions, and the current one is
			// not among them. Marking it there put a third row in the same chosen-looking state as the
			// pair, claiming the document stands on a version it does not. The pair carries its own mark.
			// A complete pair counts even before the caller has the comparison open, which is the gap
			// while it is being read; a single pick does not — until the pair is whole the document is
			// still showing its current state, and saying so is not noise.
			//
			// Rows no longer map one-to-one onto versions: a service milestone opens the state the
			// document stood on at its moment, which is the snapshot of some earlier change, so several
			// rows can name one and the same version. The caller hands the row back down alongside the
			// version, and the version alone decides only when the preview was not started from a row —
			// reopening the panel on an already previewed version, say.
			isActiveTile(item) {
				if (this.compareActive || this.selectedVersions.length >= PAIR_SIZE) {
					return false;
				}
				if (this.previewVersionId > 0) {
					if (this.previewRowKey !== '') {
						return item?.key === this.previewRowKey;
					}
					return Number(item?.versionId) === this.previewVersionId;
				}
				return item?.isNewest === true;
			}
		},
		// language=Vue
		template: `
		<div class="note-version-timeline__group">
			<div
				class="note-version-timeline__day"
				role="heading"
				aria-level="3"
				:data-testid="'kb-change-history-web-date-heading-' + group.testKey"
			>
				<Text2Xs
					class="note-version-timeline__day-text"
					transform="uppercase"
					:data-testid="'kb-change-history-web-date-heading-text-' + group.testKey"
				>{{ group.dateLabel }}</Text2Xs>
			</div>
			<div class="note-version-timeline__track" role="list">
				<!-- The wrapper is what the rail is drawn on: its position among the
						 siblings decides which piece of the line this row carries. -->
				<div
					v-for="row in group.rows"
					:key="row.key"
					class="note-version-timeline__item"
					role="listitem"
				>
					<VersionRunRowComponent
						v-if="row.kind === 'run'"
						:row="row"
						:test-key="row.testKey"
						:messages="messages"
						@toggle="$emit('toggle-run', row)"
					/>
					<VersionRowComponent
						v-else
						:item="row"
						:test-key="row.testKey"
						:in-run="row.inRun"
						:active="isActiveTile(row)"
						:previewed="previewVersionId > 0 && isActiveTile(row)"
						:pickable="isRowPickable(row)"
						:picked="isRowPicked(row)"
						:pick-blocked="isRowPickBlocked(row)"
						:selecting="isSelecting"
						:messages="messages"
						@select="$emit('select', $event)"
						@pick="$emit('pick', $event)"
						@avatar-click="$emit('avatar-click', $event)"
					/>
				</div>
			</div>
		</div>
	`
	};

	const GRAPHIC_SIZE = 80;

	/**
	 * The panel with nothing to list. The states tell different stories: a document nobody has changed
	 * yet is waiting for its first edit, a feed narrowed by the type filter is hiding what it holds — so
	 * it offers a way out — and a feed over a history not loaded to its end has simply not met a match
	 * yet, so it offers to load further rather than claim there is nothing.
	 */
	const TimelineEmptyStateComponent = {
		name: 'NoteDocumentHistoryEmptyState',
		inheritAttrs: false,
		components: {
			UiIllustration: ui_system_illustration_vue.Illustration,
			UiButton: ui_vue3_components_button.Button,
			TextMd: ui_system_typography_vue.TextMd,
			TextSm: ui_system_typography_vue.TextSm
		},
		props: {
			// The feed is empty because the reader narrowed it, not because the document has no history.
			// Any narrowing counts, an empty selection included — there is no separate story for it.
			narrowed: {
				type: Boolean,
				default: false
			},
			// Nothing to list so far, but the server still holds history that is not loaded.
			pending: {
				type: Boolean,
				default: false
			},
			messages: {
				/** @type HistoryMessages */
				type: Object,
				required: true
			}
		},
		emits: ['reset', 'load-more'],
		setup() {
			return {
				AirButtonStyle: ui_vue3_components_button.AirButtonStyle,
				ButtonSize: ui_vue3_components_button.ButtonSize,
				GRAPHIC_SIZE
			};
		},
		computed: {
			illustrationName() {
				return this.narrowed ? ui_system_illustration.IllustrationName.EMPTY_SEARCH : ui_system_illustration.IllustrationName.TIMELINE;
			},
			title() {
				if (this.pending) {
					return this.messages.historyEmptyPendingTitle;
				}
				return this.narrowed ? this.messages.historyEmptyFilteredTitle : this.messages.historyEmptyTitle;
			},
			description() {
				if (this.pending) {
					return this.messages.historyEmptyPendingDescription;
				}
				return this.narrowed ? this.messages.historyEmptyFilteredDescription : this.messages.historyEmptyDescription;
			}
		},
		watch: {
			// A narrowed feed turns empty while the focus stays on the filter: the result is said aloud,
			// or a screen reader user does not learn that the list is gone.
			title: {
				handler(title) {
					if (this.narrowed && title) {
						ui_a11y.LiveAnnouncer.announce(title);
					}
				},
				immediate: true
			}
		},
		// language=Vue
		template: `
		<div class="note-timeline-empty" data-testid="kb-change-history-web-empty-state">
			<UiIllustration
				class="note-timeline-empty__graphic"
				:name="illustrationName"
				:size="GRAPHIC_SIZE"
				data-testid="kb-change-history-web-empty-state-graphic"
			/>
			<TextMd
				accent
				align="center"
				class="note-timeline-empty__title"
				data-testid="kb-change-history-web-empty-state-title"
			>{{ title }}</TextMd>
			<TextSm
				align="center"
				class="note-timeline-empty__description"
				data-testid="kb-change-history-web-empty-state-description"
			>{{ description }}</TextSm>
			<!-- A history not loaded to its end is loaded further. Otherwise only the narrowed feed gets
					 an action, and it is a reset, not a call to create something: the history writes itself. -->
			<UiButton
				v-if="pending"
				class="note-timeline-empty__action"
				:text="messages.historyLoadMore"
				:style="AirButtonStyle.OUTLINE"
				:size="ButtonSize.SMALL"
				:dataset="{ testid: 'kb-change-history-web-empty-state-load-more' }"
				@click="$emit('load-more')"
			/>
			<UiButton
				v-else-if="narrowed"
				class="note-timeline-empty__action"
				:text="messages.historyEmptyFilteredAction"
				:style="AirButtonStyle.OUTLINE"
				:size="ButtonSize.SMALL"
				:dataset="{ testid: 'kb-change-history-web-empty-state-action' }"
				@click="$emit('reset')"
			/>
		</div>
	`
	};

	/**
	 * The caption of the switcher once a pair is chosen, cut into what it is drawn from.
	 *
	 * The phrase is one sentence with two places in it: #COUNT# for the counter of chosen versions and
	 * #RESET# for the button that drops the choice. Each language puts them where its grammar wants
	 * them; the panel only draws the pieces in the order the phrase gives.
	 */
	const PairCaptionPart = Object.freeze({
		Text: 'text',
		Count: 'count',
		Reset: 'reset'
	});
	const PLACES = Object.freeze({
		'#COUNT#': PairCaptionPart.Count,
		'#RESET#': PairCaptionPart.Reset
	});
	function splitPairCaption(phrase) {
		const text = String(phrase || '');
		const parts = [];
		const placed = new Set();
		const pushText = piece => {
			const trimmed = piece.trim();
			if (trimmed !== '') {
				parts.push({
					kind: PairCaptionPart.Text,
					text: trimmed
				});
			}
		};
		let from = 0;
		for (const match of text.matchAll(/#COUNT#|#RESET#/g)) {
			pushText(text.slice(from, match.index));
			const kind = PLACES[match[0]];
			if (!placed.has(kind)) {
				parts.push({
					kind
				});
				placed.add(kind);
			}
			from = match.index + match[0].length;
		}
		pushText(text.slice(from));

		// A translation that lost a place still shows the counter and the way out of the choice.
		[PairCaptionPart.Count, PairCaptionPart.Reset].forEach(kind => {
			if (!placed.has(kind)) {
				parts.push({
					kind
				});
			}
		});
		return parts;
	}

	// History sidebar - the right-hand 3rd column, pushes the document content
	// (see note.editor's document-page.js `--note-history-width` custom property), never overlays it.
	//
	// [#11/#12 rework] This sidebar no longer renders a version preview itself — clicking a
	// restorable tile emits `preview` with `{ versionId, item }` and the caller (note.editor's
	// document-page.js) takes it from there: it fetches the version markdown and pushes it into the
	// MAIN editor (read-only), not into a narrow column here. This keeps the sidebar a pure list —
	// restoring, compacting and the 409 retry (SDD P1.T2) now live with the caller too. `previewVersionId`
	// is handed back down only so the currently-previewed tile can be highlighted / toggled off.
	//
	// The feed (Block 2, listFeed API-04) is fetched and paginated by this component
	// itself — the parent (note.editor's document-page.js) only owns open/close state, it doesn't
	// pass data in. What is drawn out of the loaded feed is decided by the pure view model in
	// timeline/feed-view-model.js: this component only holds the feed, the filter and the opened runs
	// and hands them over.
	const FEED_PAGE_SIZE = 30;
	// The most a single request may ask for: the server caps the page at the same number.
	const FEED_PAGE_MAX = 200;

	// How many screens of the feed body ahead of its bottom the next page is asked for: a steady scroll
	// should not run into the end and wait for the request.
	const PREFETCH_SCREENS = 1;
	// The most pages one opening, scroll or click may pull in by itself to fill the screen. A history
	// folded into runs barely grows in height page after page, and without a bound one opening would
	// read all of it; the next scroll, opened run or "load more" starts counting again.
	const PREFETCH_CHAIN_MAX_PAGES = 20;
	// The panel slides closed in 0.3s (style.css). With no transition to wait for - reduced motion, a
	// layout that does not animate - the list is taken away after this anyway.
	const CLOSE_TRANSITION_FALLBACK_MS = 400;

	// The switcher of the control row: medium, filled and mute. The control spells its own state out
	// ("on"/"off") unless told otherwise, and this one has no such words — the state is the position of
	// the knob, and the caption next to it names what is being switched.
	// Each panel adds its own accessible name to it once, in created(): the wrapper re-creates the
	// control whenever the object identity of its options changes.
	const DIFF_SWITCHER_OPTIONS = Object.freeze({
		size: 'medium',
		useAirDesign: true,
		style: ui_switcher.AirSwitcherStyle.SOLID,
		showStateTitle: false
	});

	// Module-level counter for a unique filter-popover id per instance (mirrors NoteAvatarStack's
	// menuId) — avoids a hardcoded id colliding if this sidebar is ever rendered more than once.
	let instanceCounter = 0;
	const VersionTimelineComponent = {
		name: 'NoteDocumentHistoryVersionTimeline',
		components: {
			Loader: note_ui_loader.Loader,
			BIcon: ui_iconSet_api_vue.BIcon,
			UiButton: ui_vue3_components_button.Button,
			Switcher: ui_vue3_components_switcher.Switcher,
			Counter: ui_vue3_components_counter.Counter,
			HeadlineXs: ui_system_typography_vue.HeadlineXs,
			TextXs: ui_system_typography_vue.TextXs,
			EventFilterPopupComponent,
			VersionGroupComponent,
			TimelineEmptyStateComponent
		},
		props: {
			open: {
				type: Boolean,
				default: false
			},
			documentId: {
				type: Number,
				required: true
			},
			// [#11/#12 rework] Which version (if any) the caller currently has open in the main
			// editor's preview — used only to highlight the matching tile and let a second click on
			// the SAME tile toggle preview off (an explicit exit path alongside closing the sidebar).
			previewVersionId: {
				type: Number,
				default: 0
			},
			// Which row that preview was opened from. One version can answer for several rows (a service
			// milestone opens the state that stood before it), so the version id alone cannot say which
			// row is the open one. Owned by the caller together with the preview itself; empty when the
			// preview was started by something that named no row.
			previewRowKey: {
				type: String,
				default: ''
			},
			// [version-diff] Timeline-owned "highlight changes" checkbox state. Owned by the caller
			// (document-page.js) so it survives the sidebar's open/close and version switches; this
			// component only renders it and emits `toggle-diff` on change.
			highlightChanges: {
				type: Boolean,
				default: false
			},
			// Whether the caller currently has a comparison of the chosen pair open. Turning it off is
			// the page's way of taking the choice back — a failed read of the pair, for one.
			compareActive: {
				type: Boolean,
				default: false
			},
			messages: {
				type: Object,
				required: true
			},
			// [avatar profile] Optional function-prop from the caller (note.editor's document-page.js)
			// — invoked with a user id when an author avatar is clicked. Kept as a prop so this
			// extension stays free of note.editor's own link-opening utils.
			openUserProfile: {
				type: Function,
				default: null
			}
		},
		emits: ['close', 'preview', 'toggle-diff', 'compare', 'compare-reset', 'current-version'],
		data() {
			return {
				// The store of the document's events (timeline/feed-store.js): every page of every
				// narrowing and every push, deduplicated and in feed order, and per event type how deep
				// that type is loaded without gaps. An event is never changed in place - the store is
				// replaced as a whole - so its events are kept out of deep reactivity: a push would otherwise
				// pay for reading every one of them through a proxy.
				feedEvents: ui_vue3.markRaw([]),
				feedCoverage: {},
				feedInitialized: false,
				feedLoading: false,
				feedLoadingMore: false,
				filterOpen: false,
				// [types filter] Event types the current role may see — server-fed via listFeed's
				// `allowedTypes`, populated once on the first response. Drives the filter chips.
				allowedTypes: [],
				// Types the reader narrowed the feed to. Empty is not "show nothing" but "narrow by
				// nothing": that is the state the reset row of the filter stands for, and in it no chip
				// is lit. Narrowing to an empty list is not offered.
				selectedTypes: [],
				// Keys of the runs the reader opened. Panel-local presentation: it is never lifted into
				// props or events, and it never touches the loaded feed.
				expandedRuns: [],
				// Versions chosen for a comparison, at most two. The panel holds and draws the choice;
				// what to do with a complete pair is the document page's business.
				selectedVersions: [],
				// The list stays in the DOM while the panel slides closed, so it does not leave empty;
				// once it is gone, a closed panel draws nothing out of the pushes it keeps taking.
				listClosing: false
			};
		},
		created() {
			// Non-reactive bookkeeping. The narrowing changed and has not been checked against the store
			// yet: see settleNarrowing().
			this.narrowingChanged = false;
			// Bumped whenever the loaded feed is thrown away (a reload, another document): a page that
			// answers for an older generation is dropped instead of landing in the new feed.
			this.feedGeneration = 0;
			this.filterOutsideClickHandler = null;
			// [NEW-C] Pull subscription disposer, set up in mounted() regardless of `open` — pushes are
			// accumulated into the feed whether the sidebar is open or closed (see handleHistoryPushEvent),
			// so a closed-then-reopened sidebar never misses events recorded while it was closed.
			this.historyPullDispose = null;
			// A11Y: the element that had focus when the sidebar opened — focus returns to it on close.
			this.focusOpener = null;
			// Scroll of the feed body when the list left the DOM - put back when it returns.
			this.savedScrollTop = 0;
			this.closeFallbackTimer = null;
			instanceCounter += 1;
			this.titleId = `note-version-timeline-title-${instanceCounter}`;
			this.filterPopoverId = `note-version-timeline-filter-pop-${instanceCounter}`;
			this.diffLabelId = `note-version-timeline-diff-label-${instanceCounter}`;
			this.diffPairPartIdPrefix = `note-version-timeline-diff-pair-${instanceCounter}`;
			// Without `accessible` the switcher is a bare span: no tab stop, no role, no keys. Its name is
			// the caption next to it, whichever one is drawn — the mode, or the chosen pair in the order of
			// its phrase; an id that is not in the DOM adds nothing to the name. A pair is always two.
			const pairPartIds = splitPairCaption(this.pairPhrase(PAIR_SIZE)).map((part, index) => this.diffPairPartId(part, index)).filter(Boolean);
			this.diffSwitcherOptions = Object.freeze({
				...DIFF_SWITCHER_OPTIONS,
				accessible: true,
				ariaLabelledBy: [this.diffLabelId, ...pairPartIds].join(' ')
			});
		},
		mounted() {
			this.subscribeHistoryPull();
			this.syncFilterTriggerAria();
		},
		beforeUnmount() {
			this.detachFilterOutsideClick();
			this.unsubscribeHistoryPull();
			this.cancelListClosing();
		},
		watch: {
			// The version the document stands on now, told to the page whenever a push or a reload moves
			// it: a version opened as the current one stops being it once someone saves a newer one.
			currentVersionId: {
				handler(id) {
					this.$emit('current-version', id);
				},
				immediate: true
			},
			filterOpen() {
				this.syncFilterTriggerAria();
			},
			open(nextOpen) {
				// SDD UI-requirements: exiting preview happens by closing the sidebar — the caller
				// (document-page.js) owns that now, since the preview itself lives in the main editor.
				if (!nextOpen) {
					this.closeFilterPopover();
					this.restoreOpenerFocus();
					this.startListClosing();
					return;
				}
				const listWasHidden = !this.listClosing;
				this.cancelListClosing();
				if (listWasHidden) {
					this.restoreBodyScroll();
				}
				this.rememberOpener();
				this.focusPanel();
				if (!this.feedInitialized) {
					void this.reloadFeed();
				} else {
					// Paging in ahead stops while the panel is closed, and a page may have come back to a closed
					// one: the screen is filled from where it stopped, not on the next scroll.
					this.$nextTick(() => this.prefetchIfNearEnd());
				}

				// [NEW-C] Renew the watch tag each time the sidebar opens — extendWatch only
				// prolongs an existing subscription, it doesn't create it (that already happened
				// in mounted()), so this is a cheap keepalive, not a re-subscribe.
				this.extendHistoryPullWatch();
			},
			compareActive(active) {
				// The page dropped the comparison — the choice that fed it has no meaning any more. Only
				// the drawing is cleared here; telling the page about it would be telling it its own news.
				// A choice that is no longer a pair is the panel's own doing: one version was released
				// to take another, and the one still chosen stays.
				if (!active && this.selectedVersions.length >= PAIR_SIZE) {
					this.selectedVersions = [];
				}
			},
			documentId() {
				// [reactivity fix] Always invalidate the feed on navigation — the sidebar is usually
				// CLOSED while switching documents, and watch.open() only reloads when
				// `!feedInitialized`, so without resetting it here the next open would show the
				// PREVIOUS document's feed. Reset unconditionally, then reload now if open (a closed
				// sidebar's cleared feedInitialized guarantees a reload on its next open).
				this.resetFeed();
				// Role-allowed types are per-document — drop them so the next fetch re-seeds the filter
				// for the new doc (else a reader opening a doc after an owned one keeps the owner's
				// checkboxes, e.g. a "moved"/"access_changed" row they can never actually see).
				this.allowedTypes = [];
				this.selectedTypes = [];
				this.closeFilterPopover();
				if (this.open) {
					void this.reloadFeed();
				}

				// [NEW-C] The pull tag is per-document — re-subscribe for the new one.
				this.subscribeHistoryPull();
			}
		},
		computed: {
			// The snapshot the freshest event of the document opens - for a rename or a move too, it is
			// the last change. 0 while nothing is loaded.
			currentVersionId() {
				return Number(this.feedEvents[0]?.openVersionId) || 0;
			},
			Outline: () => ui_iconSet_api_vue.Outline,
			AirButtonStyle: () => ui_vue3_components_button.AirButtonStyle,
			ButtonSize: () => ui_vue3_components_button.ButtonSize,
			// Read from the layout class rather than a prop: the class is the one signal the whole
			// module shares.
			isMobile() {
				return isMobileLayout();
			},
			// One checkbox row per allowed event type, labelled from EVENT_LABEL_KEYS — built
			// dynamically from the server-fed `allowedTypes` (role visibility), not a fixed list.
			filterTypeItems() {
				return this.allowedTypes.map(type => ({
					type,
					label: this.messages[EVENT_LABEL_KEYS[type]] || type
				}));
			},
			isFilterNarrowed() {
				return this.selectedTypes.length > 0;
			},
			// The caption carries the state of the filter: "all" while nothing is narrowed, the number of
			// chosen types otherwise. The button is the only place that state is visible with the popup
			// closed.
			filterButtonText() {
				return this.isFilterNarrowed ? this.messages.historyFilterButtonSelected.replace('#COUNT#', String(this.selectedTypes.length)) : this.messages.historyFilterButtonAll;
			},
			PairCaptionPart: () => PairCaptionPart,
			CounterStyle: () => ui_cnt.CounterStyle,
			CounterSize: () => ui_cnt.CounterSize,
			// A pair is complete: the control row starts naming the choice instead of the mode.
			comparePair() {
				return buildComparePair(this.selectedVersions);
			},
			// The counter says how many are chosen; which two it stands for is one hover away.
			diffPairParts() {
				return splitPairCaption(this.pairPhrase(this.selectedVersions.length));
			},
			comparePairHint() {
				const ordered = orderPicks(this.selectedVersions);
				if (ordered === null) {
					return '';
				}
				const [older, newer] = ordered.map(pick => this.pickLabel(pick));
				return String(this.messages.historyComparePairHint || '').replace('#FIRST#', older).replace('#SECOND#', newer);
			},
			// Comparing needs a second milestone to compare with, so a document nobody has changed yet
			// and a document with a single milestone get no switcher — there is nothing to compare.
			//
			// The question is about the DOCUMENT, not about what the filter currently shows: narrowing
			// the feed to a type this document never had hides rows, it does not take the versions away.
			// Answering it over the narrowed feed would also strip the way out of a pair already chosen,
			// which lives in this same block — and the comparison over the document offers none of its own.
			canCompareVersions() {
				return this.feedEvents.length > 1;
			},
			// The feed is drawn only while the panel is open or sliding closed: groups is read from that
			// branch alone, so a closed panel neither rebuilds the view model nor renders rows on a push.
			listRendered() {
				return this.open || this.listClosing;
			},
			// The types the feed is narrowed to; nothing narrowed is every type the role may see.
			activeTypes() {
				return this.selectedTypes.length > 0 ? this.selectedTypes : this.allowedTypes;
			},
			// What the store can show of the narrowing without a gap.
			visibleEvents() {
				return coveredEvents(this.feedEvents, this.feedCoverage, this.activeTypes);
			},
			hasMoreFeed() {
				return hasMorePages(this.feedCoverage, this.activeTypes);
			},
			// The head of the store is the freshest event of the document whatever the narrowing: the
			// first page is always loaded unnarrowed, and a push only lands above it.
			groups() {
				return buildFeedGroups(this.visibleEvents, {
					messages: this.messages,
					selectedTypes: this.selectedTypes,
					expandedRuns: this.expandedRuns,
					newestKey: String(this.feedEvents[0]?.id ?? '')
				});
			}
		},
		methods: {
			// One page of the store. The first page of a document is asked for unnarrowed: it brings the
			// types the role may see, and with them what every narrowing is made of.
			async fetchFeed(limit = FEED_PAGE_SIZE, chainPage = 1) {
				const loadingMore = this.feedInitialized;
				const plan = loadingMore ? planNextPage(this.feedCoverage, this.activeTypes) : {
					types: [],
					afterCursor: null
				};
				if (plan === null) {
					return;
				}
				const generation = this.feedGeneration;
				const documentId = this.documentId;
				let taken = false;
				if (loadingMore) {
					this.feedLoadingMore = true;
				} else {
					this.feedLoading = true;
				}
				try {
					const feed = await HistoryApi.listFeed({
						documentId,
						// Empty asks for every type the role may see.
						types: plan.types,
						limit,
						afterCursor: plan.afterCursor
					});
					if (this.isCurrentFeed(generation, documentId)) {
						this.takeFeedPage(plan.types, feed);
						taken = true;
					}
				} catch (error) {
					if (this.isCurrentFeed(generation, documentId)) {
						showErrorToast(error?.message || this.messages.historyLoadError);
					}
				} finally {
					// The reset of a thrown-away feed has already cleared the flags, and a request of the
					// new feed may be holding them by now.
					if (this.isCurrentFeed(generation, documentId)) {
						this.releaseFeedLoading(loadingMore);
						this.settleNarrowing();
					}
				}

				// A page that did not reach a screen past the bottom - short, or folded into runs - asks for
				// the next one at once, not on the next scroll. A failed page does not: no retry loop. Each
				// such page is asked twice as large as the one before: a history folded into runs needs many
				// events per screen, and filling the screen should cost a few requests, not one per page.
				if (taken && chainPage < PREFETCH_CHAIN_MAX_PAGES) {
					await this.$nextTick();
					this.prefetchIfNearEnd(Math.min(FEED_PAGE_MAX, limit * 2), chainPage + 1);
				}
			},
			takeFeedPage(types, feed) {
				const allowed = Array.isArray(feed?.allowedTypes) ? feed.allowedTypes : [];
				if (allowed.length > 0 && this.allowedTypes.length === 0) {
					// First response only: it decides which chips the filter offers. The narrowing
					// itself starts empty — the feed opens on everything the role may see.
					this.allowedTypes = allowed;
				}
				const events = Array.isArray(feed?.events) ? feed.events : [];
				const nextCursor = main_core.Type.isPlainObject(feed?.nextCursor) ? feed.nextCursor : null;
				this.feedEvents = ui_vue3.markRaw(mergeEvents(this.feedEvents, events));
				this.feedCoverage = applyPage(this.feedCoverage, types.length > 0 ? types : this.allowedTypes, nextCursor);
				this.feedInitialized = true;
			},
			releaseFeedLoading(loadingMore) {
				if (loadingMore) {
					this.feedLoadingMore = false;
				} else {
					this.feedLoading = false;
				}
			},
			isCurrentFeed(generation, documentId) {
				return generation === this.feedGeneration && documentId === this.documentId;
			},
			resetFeed() {
				this.feedGeneration += 1;
				this.feedEvents = ui_vue3.markRaw([]);
				this.feedCoverage = {};
				this.feedInitialized = false;
				this.feedLoading = false;
				this.feedLoadingMore = false;
				this.narrowingChanged = false;
				this.expandedRuns = [];
				this.selectedVersions = [];
				this.savedScrollTop = 0;
			},
			async reloadFeed() {
				this.resetFeed();
				await this.fetchFeed();
			},
			async loadMoreFeed(limit = FEED_PAGE_SIZE, chainPage = 1) {
				if (!this.feedInitialized || this.feedLoading || this.feedLoadingMore || !this.hasMoreFeed) {
					return;
				}
				await this.fetchFeed(limit, chainPage);
			},
			// A new narrowing is drawn from the store at once. When the store holds less than a page of
			// it, one page is asked for — a single request, the rest comes with scrolling. A page already
			// on its way lands in the store first: it may well be enough. Enough events can still be too
			// few rows once they fold into runs, so the height decides as well.
			settleNarrowing() {
				if (!this.narrowingChanged || this.feedLoading || this.feedLoadingMore) {
					return;
				}
				this.narrowingChanged = false;
				if (this.visibleEvents.length < FEED_PAGE_SIZE) {
					void this.loadMoreFeed();
					return;
				}
				this.$nextTick(() => this.prefetchIfNearEnd());
			},
			changeNarrowing(types) {
				this.selectedTypes = types;
				this.narrowingChanged = true;
				this.settleNarrowing();
			},
			// Seamless infinite scroll over the keyset cursor - no "show more" button.
			handleBodyScroll() {
				// The list leaving the DOM of a closed panel scrolls the body to its top - not a request for more.
				if (!this.open) {
					return;
				}
				this.prefetchIfNearEnd();
			},
			prefetchIfNearEnd(limit = FEED_PAGE_SIZE, chainPage = 1) {
				const el = this.$refs.feedBody;
				// A body with no height is not laid out: it says nothing about how much is left.
				if (!this.open || !(el instanceof HTMLElement) || el.clientHeight === 0) {
					return;
				}
				const left = el.scrollHeight - el.scrollTop - el.clientHeight;
				if (left <= el.clientHeight * PREFETCH_SCREENS) {
					void this.loadMoreFeed(limit, chainPage);
				}
			},
			toggleFilterPopover() {
				if (this.filterOpen) {
					this.closeFilterPopover();
					return;
				}
				this.filterOpen = true;
				this.attachFilterOutsideClick();

				// The panel clips its own overflow, so the popup is fixed-positioned and centered
				// under the trigger by hand; focus starts on its first row.
				this.$nextTick(() => {
					note_ui_popoverPosition.positionPopoverUnderTrigger(this.$refs.filterButton, this.filterPopoverElement());
					this.$refs.filterPopover?.focusFirst?.();
				});
			},
			closeFilterPopover(refocusTrigger = false) {
				if (!this.filterOpen) {
					return;
				}
				this.filterOpen = false;
				this.detachFilterOutsideClick();
				if (refocusTrigger) {
					this.$nextTick(() => this.filterTriggerButton()?.focus?.());
				}
			},
			handleFilterPopupClose(payload) {
				this.closeFilterPopover(payload?.refocusTrigger === true);
			},
			filterPopoverElement() {
				const root = this.$refs.filterPopover?.$el;
				return root instanceof HTMLElement ? root : null;
			},
			// The trigger is a DS button that renders itself outside Vue, so focus goes to its own node
			// rather than to the anchor around it.
			filterTriggerButton() {
				const button = this.$refs.filterTrigger?.button?.getContainer?.();
				return button instanceof HTMLElement ? button : null;
			},
			syncFilterTriggerAria() {
				const button = this.filterTriggerButton();
				if (button) {
					main_core.Dom.attr(button, {
						'aria-expanded': this.filterOpen ? 'true' : 'false',
						'aria-controls': this.filterPopoverId
					});
				}
			},
			// Releasing the last chosen type is the way back to everything.
			toggleType(type) {
				this.changeNarrowing(this.selectedTypes.includes(type) ? this.selectedTypes.filter(chosen => chosen !== type) : [...this.selectedTypes, type]);
			},
			// "All events" is the absence of a narrowing, so it has nothing to select — it drops what
			// was chosen.
			resetFilter() {
				if (this.selectedTypes.length === 0) {
					return;
				}
				this.changeNarrowing([]);
			},
			// A chosen version is named by when it was written, the same way in the hint on the counter
			// and on the strip above the document. The current version is never among them: it cannot be
			// compared with itself.
			pickLabel(pick) {
				const ts = toTimestampSeconds(pick?.createdAt);
				if (ts === null) {
					return '';
				}
				const format = [main_date.DateTimeFormat.getFormat('LONG_DATE_FORMAT'), main_date.DateTimeFormat.getFormat('SHORT_TIME_FORMAT')].join(', ');
				return main_date.DateTimeFormat.format(format, ts);
			},
			pairPhrase(count) {
				const build = this.messages.historyDiffPair;
				return main_core.Type.isFunction(build) ? String(build(count) || '') : '';
			},
			// The reset button is named by itself and stays out of the caption.
			diffPairPartId(part, index) {
				if (part.kind === PairCaptionPart.Count) {
					return `${this.diffPairPartIdPrefix}-count`;
				}
				return part.kind === PairCaptionPart.Text ? `${this.diffPairPartIdPrefix}-${index}` : null;
			},
			// The test ids of the text pieces of the caption: the first one and the one after the counter.
			diffPairTextTestId(index) {
				const ordinal = this.diffPairParts.slice(0, index).filter(part => part.kind === PairCaptionPart.Text).length;
				return ['kb-change-history-web-diff-label', 'kb-change-history-web-diff-label-tail'][ordinal] ?? null;
			},
			// The pair is reported the moment it is complete, and only then: an unfinished choice is the
			// panel's own business. It travels with the names the list gave the two versions, because
			// naming them is the panel's job, not the page's.
			handlePick(row) {
				const wasComplete = this.comparePair !== null;
				this.selectedVersions = togglePick(this.selectedVersions, row);
				const pair = this.comparePair;
				if (pair !== null) {
					const [older, newer] = orderPicks(this.selectedVersions);
					this.$emit('compare', {
						...pair,
						leftLabel: this.pickLabel(older),
						rightLabel: this.pickLabel(newer)
					});
					return;
				}
				if (wasComplete) {
					this.$emit('compare-reset');
				}
			},
			resetSelection() {
				const hadPair = this.comparePair !== null;
				this.selectedVersions = [];
				if (hadPair) {
					this.$emit('compare-reset');
				}
			},
			// Opening a run only changes what is drawn: the loaded feed stays as it is. The run is
			// remembered by all of its members, so that it stays open when it grows. A folded run may leave
			// the list shorter than the screen, with nothing to scroll and so nothing to ask for the rest.
			toggleRun(row) {
				const memberKeys = Array.isArray(row?.memberKeys) ? row.memberKeys : [row?.key];
				this.expandedRuns = row?.expanded === true ? this.expandedRuns.filter(openKey => !memberKeys.includes(openKey)) : [...new Set([...this.expandedRuns, ...memberKeys])];
				this.$nextTick(() => this.prefetchIfNearEnd());
			},
			attachFilterOutsideClick() {
				if (this.filterOutsideClickHandler) {
					return;
				}
				this.filterOutsideClickHandler = event => {
					const popover = this.filterPopoverElement();
					const button = this.$refs.filterButton;
					const target = event.target;
					if (popover instanceof HTMLElement && target instanceof Node && popover.contains(target)) {
						return;
					}
					if (button instanceof HTMLElement && target instanceof Node && button.contains(target)) {
						return;
					}
					this.closeFilterPopover();
				};

				// Defer so the opening click itself doesn't immediately close the popover.
				setTimeout(() => {
					document.addEventListener('click', this.filterOutsideClickHandler, true);
				}, 0);
			},
			detachFilterOutsideClick() {
				if (this.filterOutsideClickHandler) {
					document.removeEventListener('click', this.filterOutsideClickHandler, true);
					this.filterOutsideClickHandler = null;
				}
			},
			// [NEW-C] Client half of the NOTE_DOC_HISTORY_{documentId} contract (server \CPullWatch::Add
			// already happened at render). Delegates the subscribe/extend/route plumbing to the shared
			// history-pull helper — the same helper the activity-line chip uses — and only owns how a
			// pushed event lands in this feed (handleHistoryPushEvent).
			subscribeHistoryPull() {
				this.unsubscribeHistoryPull();
				this.historyPullDispose = subscribeDocumentHistory(this.documentId, event => this.handleHistoryPushEvent(event));
			},
			unsubscribeHistoryPull() {
				if (typeof this.historyPullDispose === 'function') {
					this.historyPullDispose();
				}
				this.historyPullDispose = null;
			},
			extendHistoryPullWatch() {
				extendDocumentHistoryWatch(this.documentId);
			},
			// Puts a freshly pushed event into the store, whether the sidebar is open or closed —
			// a closed sidebar keeps accumulating so reopening shows events recorded meanwhile
			// (watch.open() won't reload an already-initialized feed). `event` has the same shape as a
			// listFeed row (see FeedProvider::enrichOne()), so the view model normalizes it unchanged. The
			// store deduplicates by id, so a push racing a page that brings the same event (or a
			// duplicate delivery) never draws it twice.
			handleHistoryPushEvent(event) {
				if (!main_core.Type.isPlainObject(event)) {
					return;
				}

				// Kept whatever the filter: it is the freshest event of the document, so it takes the
				// caption of the last saved version, and it is drawn once the filter lets its type through.
				this.feedEvents = ui_vue3.markRaw(mergeEvents(this.feedEvents, [event]));
			},
			startListClosing() {
				this.cancelListClosing();
				this.listClosing = true;
				this.closeFallbackTimer = setTimeout(() => this.finishListClosing(), CLOSE_TRANSITION_FALLBACK_MS);
			},
			cancelListClosing() {
				if (this.closeFallbackTimer !== null) {
					clearTimeout(this.closeFallbackTimer);
					this.closeFallbackTimer = null;
				}
				this.listClosing = false;
			},
			finishListClosing() {
				if (!this.listClosing) {
					return;
				}
				const body = this.$refs.feedBody;
				this.savedScrollTop = body instanceof HTMLElement ? body.scrollTop : 0;
				this.cancelListClosing();
			},
			// The panel itself slides (flex-basis on the desktop, width in the mobile layout); a transition
			// of anything inside it says nothing about the panel.
			handlePanelTransitionEnd(event) {
				if (event.target === this.$el) {
					this.finishListClosing();
				}
			},
			restoreBodyScroll() {
				if (this.savedScrollTop <= 0) {
					return;
				}
				this.$nextTick(() => {
					const body = this.$refs.feedBody;
					if (body instanceof HTMLElement) {
						body.scrollTop = this.savedScrollTop;
					}
				});
			},
			handleClose() {
				this.$emit('close');
			},
			// A11Y (WCAG 2.1.2): the panel the keyboard opened closes by Esc too. The filter popover
			// answers its own Esc first and marks the event, so only an unanswered press gets here.
			handlePanelEscape(event) {
				if (event.key !== 'Escape' || event.defaultPrevented || !this.open) {
					return;
				}

				// The press is answered here and goes no further: the slider around the page closes by
				// any Escape that reaches the document, and one press should close one thing.
				event.preventDefault();
				event.stopPropagation();
				this.handleClose();
			},
			rememberOpener() {
				this.focusOpener = ui_a11y.FocusNavigator.isFocusLost(this.$el) ? null : ui_a11y.FocusNavigator.getActiveElement(this.$el);
			},
			// A11Y (WCAG 2.4.3 Focus Order): opening moves focus onto the panel container, so a screen
			// reader reads the panel title and the next Tab walks the panel. No focus trap by design —
			// the sidebar is not modal, the document under it stays operable.
			focusPanel() {
				this.$nextTick(() => {
					ui_a11y.FocusNavigator.focusTarget(this.$refs.inner ?? null, {
						preventScroll: true
					});
				});
			},
			// Only when focus still stands inside the closing panel: a close the user didn't ask for
			// (the rail handed over to the chat, a document switch) must leave the caret where it is.
			restoreOpenerFocus() {
				const opener = this.focusOpener;
				this.focusOpener = null;
				if (!this.hasFocusInside()) {
					return;
				}
				this.$nextTick(() => {
					// By now the focus either sits on <body>, dropped by the collapsing panel, or still
					// waits inside it for the browser to drop it. A real element outside means another
					// panel has claimed the focus in the meantime (the hotkeys panel opens by taking
					// over this very rail), and the newer claim wins.
					if (!ui_a11y.FocusNavigator.isFocusLost(this.$el) && !this.hasFocusInside()) {
						return;
					}
					if (opener?.isConnected === true && this.focusLandedOn(opener)) {
						return;
					}

					// The opener left the DOM (the chip re-rendered, the document reloaded) or turned
					// inert with a panel of its own — park focus on the page content instead of dropping
					// it on <body> with the panel collapsed.
					const content = this.$el?.ownerDocument?.querySelector('main.content');
					if (content) {
						ui_a11y.FocusNavigator.focusContainer(content, {
							preventScroll: true
						});
					}
				});
			},
			// focus() on an element inside an inert subtree is silently ignored, and restoreFocus()
			// reports the target either way, so the only honest answer comes from the document itself.
			focusLandedOn(target) {
				return ui_a11y.FocusNavigator.restoreFocus(target, {
					preventScroll: true
				}) !== null && ui_a11y.FocusNavigator.getActiveElement(this.$el) === target;
			},
			// The page puts the focus back on the row it has just closed. Several rows may open one version -
			// a rename shows the state an earlier edit wrote - so the row the reader pressed is looked for
			// first, and any row of that version only when it is gone. False when the version has no button
			// in the list right now: the panel is closed, the row is filtered out or folded into a run.
			focusVersion(versionId, rowKey = '') {
				const id = Number(versionId);
				if (!this.open || !Number.isInteger(id) || id <= 0) {
					return false;
				}
				const rowStamp = rowKey === '' ? null : this.$el?.querySelector?.(`.note-version-row__action[data-row-key="${CSS.escape(rowKey)}"]`);
				if (rowStamp instanceof HTMLElement && this.focusLandedOn(rowStamp)) {
					return true;
				}
				const stamp = this.$el?.querySelector?.(`.note-version-row__action[data-version-id="${id}"]`);
				return stamp instanceof HTMLElement && this.focusLandedOn(stamp);
			},
			hasFocusInside() {
				const active = ui_a11y.FocusNavigator.getActiveElement(this.$el);
				return active !== null && this.$el?.contains(active) === true;
			},
			// [version-diff] Checkbox change — the caller owns the state, so just forward the intent.
			// The switcher reports which way it moved, so the state comes in as a value rather than
			// being read back out of a DOM node.
			handleToggleDiff(checked) {
				this.$emit('toggle-diff', checked);
			},
			// Author-avatar click inside a tile — the caller opens the user profile (new tab / native
			// card). NoteAvatarStack already stops the DOM click from bubbling to the tile's own
			// preview handler when avatarsClickable is set.
			handleAvatarClick(participant) {
				const id = Number(participant?.id);
				if (Number.isInteger(id) && id > 0 && typeof this.openUserProfile === 'function') {
					this.openUserProfile(id);
				}
			},
			// [#11 rework] No local fetch/render anymore — just tell the caller which version was
			// clicked. A second click on the already-active tile is the explicit "exit preview" path
			// (mirrors closing the sidebar, which also exits — see document-page.js).
			handleTileClick(item) {
				if (!item?.restorable || !Number.isInteger(Number(item?.versionId)) || Number(item.versionId) <= 0) {
					return;
				}
				this.$emit('preview', {
					versionId: Number(item.versionId),
					item
				});
			}
		},
		// language=Vue
		template: `
		<aside
			class="note-version-timeline"
			:class="{ '--open': open }"
			:aria-labelledby="titleId"
			:inert="!open"
			@keydown="handlePanelEscape"
			@transitionend="handlePanelTransitionEnd"
		>
			<div ref="inner" class="note-version-timeline__inner" tabindex="-1">
				<div class="note-version-timeline__head" data-testid="kb-change-history-web-panel-header">
					<HeadlineXs
						:id="titleId"
						tag="h2"
						class="note-version-timeline__title"
						data-testid="kb-change-history-web-panel-title"
					>{{ messages.historyTitle }}</HeadlineXs>
					<!-- Kept a plain button on purpose: an icon-only DS button cannot carry an
							 accessible name (ui.buttons has no aria option and drops attributes), and a
							 close control without a name is worse than a control without the DS class. -->
					<button
						ref="closeButton"
						type="button"
						class="note-version-timeline__close"
						data-testid="kb-change-history-web-close-section-btn"
						:title="messages.historyClose"
						:aria-label="messages.historyClose"
						@click="handleClose"
					>
						<BIcon :name="Outline.CROSS_S" class="note-version-timeline__icon" aria-hidden="true" />
					</button>
				</div>
				<div class="note-version-timeline__controls" data-testid="kb-change-history-web-panel-controls">
					<!-- Not a <label>: the switcher renders itself outside Vue and has no input inside,
							 so a label would not forward a click on the caption. The caption carries its own
							 handler, and the switcher keeps its own — hitting it twice would cancel out. -->
					<div
						v-if="canCompareVersions"
						class="note-version-timeline__diff-toggle"
						data-testid="kb-change-history-web-diff-toggle-box"
					>
						<Switcher
							:is-checked="highlightChanges"
							:options="diffSwitcherOptions"
							data-testid="kb-change-history-web-diff-switcher"
							@check="handleToggleDiff(true)"
							@uncheck="handleToggleDiff(false)"
						/>
						<TextXs
							v-if="comparePair === null"
							:id="diffLabelId"
							class="note-version-timeline__diff-label"
							data-testid="kb-change-history-web-diff-label"
							@click="handleToggleDiff(!highlightChanges)"
						>{{ messages.historyDiffSwitchLabel }}</TextXs>
						<!-- With a pair chosen the caption names the choice instead of the mode, and
								 gets a way to drop it. -->
						<!-- The caption is one phrase: the counter and the way out of the choice stand where
								 the language puts them, the way out inside the brackets with the choice it drops. -->
						<template v-else>
							<template v-for="(part, index) in diffPairParts" :key="index">
								<!-- Not the browser's own title: the counter says how many are chosen, and which
										 two it stands for has to answer the cursor at once, not a second later. -->
								<span
									v-if="part.kind === PairCaptionPart.Count"
									:id="diffPairPartId(part, index)"
									class="note-version-timeline__pair-counter"
									:data-ui-tooltip="comparePairHint"
								>
									<Counter
										:value="selectedVersions.length"
										:style="CounterStyle.FILLED"
										:size="CounterSize.SMALL"
										data-testid="kb-change-history-web-diff-pair-counter"
									/>
								</span>
								<button
									v-else-if="part.kind === PairCaptionPart.Reset"
									type="button"
									class="note-version-timeline__compare-reset"
									data-testid="kb-change-history-web-compare-reset-btn"
									:title="messages.historyCompareReset"
									:aria-label="messages.historyCompareReset"
									@click="resetSelection"
								>
									<BIcon
										:name="Outline.CROSS_M"
										class="note-version-timeline__compare-reset-glyph"
										data-testid="kb-change-history-web-compare-reset-glyph"
										aria-hidden="true"
									/>
								</button>
								<TextXs
									v-else
									:id="diffPairPartId(part, index)"
									class="note-version-timeline__diff-label"
									:data-testid="diffPairTextTestId(index)"
								>{{ part.text }}</TextXs>
							</template>
						</template>
					</div>
					<!-- The popup renders right after its trigger, so Tab walks into it and out of it
							 the way the browser wants — nothing routes focus by hand. -->
					<div ref="filterButton" class="note-version-timeline__filter-anchor">
						<!-- The component takes no aria attributes: whether the popup is open and which
								 element it is are put on its button by syncFilterTriggerAria. -->
						<UiButton
							ref="filterTrigger"
							:text="filterButtonText"
							:style="AirButtonStyle.OUTLINE"
							:size="ButtonSize.EXTRA_SMALL"
							:left-icon="Outline.FILTER"
							:dataset="{ testid: 'kb-change-history-web-event-filter-btn' }"
							dropdown
							@click="toggleFilterPopover"
						/>
						<EventFilterPopupComponent
							v-if="filterOpen"
							:id="filterPopoverId"
							ref="filterPopover"
							:options="filterTypeItems"
							:selected="selectedTypes"
							:messages="messages"
							@reset="resetFilter"
							@toggle="toggleType"
							@close="handleFilterPopupClose"
						/>
					</div>
				</div>
				<div class="note-version-timeline__divider" data-testid="kb-change-history-web-panel-divider"></div>
				<div ref="feedBody" class="note-version-timeline__body" @scroll="handleBodyScroll">
					<template v-if="listRendered">
						<!-- A push may land before the first page: the feed is not empty until that page says so. -->
						<div v-if="feedLoading && !feedInitialized" class="note-version-timeline__loading-more">
							<Loader :label="messages.loading" />
						</div>
						<div
							v-else-if="groups.length === 0 && feedLoadingMore"
							class="note-version-timeline__loading-more"
						>
							<Loader :label="messages.loading" />
						</div>
						<TimelineEmptyStateComponent
							v-else-if="groups.length === 0"
							:narrowed="isFilterNarrowed"
							:pending="isFilterNarrowed && hasMoreFeed"
							:messages="messages"
							@reset="resetFilter"
							@load-more="loadMoreFeed()"
						/>
						<div
							v-else
							class="note-version-timeline__list"
							data-testid="kb-change-history-web-version-list"
						>
							<VersionGroupComponent
								v-for="group in groups"
								:key="group.key"
								:group="group"
								:messages="messages"
								:preview-version-id="previewVersionId"
								:preview-row-key="previewRowKey"
								:compare-active="compareActive"
								:selected-versions="selectedVersions"
								@select="handleTileClick"
								@pick="handlePick"
								@avatar-click="handleAvatarClick"
								@toggle-run="toggleRun"
							/>
							<div v-if="feedLoadingMore" class="note-version-timeline__loading-more">
								<Loader :label="messages.loading" />
							</div>
						</div>
					</template>
				</div>
			</div>
		</aside>
	`
	};

	exports.ActivityLineComponent = ActivityLineComponent;
	exports.FavoriteApi = FavoriteApi;
	exports.FavoriteStarComponent = FavoriteStarComponent;
	exports.HistoryApi = HistoryApi;
	exports.LastChangeChip = LastChangeChip;
	exports.RESTORE_DIRTY_WINDOW_ERROR_CODE = RESTORE_DIRTY_WINDOW_ERROR_CODE;
	exports.SHIPPED_SUBSCRIPTION_MODES = SHIPPED_SUBSCRIPTION_MODES;
	exports.SUBSCRIPTION_MODE_ALL = SUBSCRIPTION_MODE_ALL;
	exports.SUBSCRIPTION_MODE_MUTED = SUBSCRIPTION_MODE_MUTED;
	exports.SUBSCRIPTION_MODE_SELF = SUBSCRIPTION_MODE_SELF$1;
	exports.SUBSCRIPTION_MODE_SUBTREE = SUBSCRIPTION_MODE_SUBTREE;
	exports.SUBSCRIPTION_SCOPE_COLLECTION = SUBSCRIPTION_SCOPE_COLLECTION;
	exports.SUBSCRIPTION_SCOPE_DOCUMENT = SUBSCRIPTION_SCOPE_DOCUMENT$1;
	exports.SubscriptionApi = SubscriptionApi;
	exports.SubscriptionBellComponent = SubscriptionBellComponent;
	exports.SubscriptionBellView = SubscriptionBellView;
	exports.VersionTimelineComponent = VersionTimelineComponent;
	exports.ViewsWidgetComponent = ViewsWidgetComponent;
	exports.createHistoryMessages = createHistoryMessages;
	exports.hasShippedSubscriptionMode = hasShippedSubscriptionMode;
	exports.hasSubscriptionSurface = hasSubscriptionSurface;
	exports.isRestoreDirtyWindowError = isRestoreDirtyWindowError;
	exports.isShippedSubscriptionMode = isShippedSubscriptionMode;
	exports.toggleDocumentFavorite = toggleDocumentFavorite;

})(this.BX.Note.Ui = this.BX.Note.Ui || {}, BX.UI.System.Checkbox, window, BX, BX.Note.Ui, BX.Main, BX.UI.IconSet, BX.Note.Ui, BX.Note, BX.Note.Ui, BX.Note.Ui, BX.Event, window, BX, BX.UI.Notification, BX.Note.Ui, BX.Vue3, BX.UI, BX.UI, BX.UI.Accessibility, BX.Vue3.Components, BX.UI.Vue3.Components, BX.UI.Vue3.Components, BX.UI.System.Typography.Vue, BX.UI.System.Tooltip, BX.UI.System.Label, BX.UI.System.Chip.Vue, BX.UI.System.RadioButton, BX.UI.System.RadioButton.Vue, BX.UI.System.Checkbox.Vue, BX.UI.System.Label.Vue, BX.UI, BX.UI.System.Illustration, BX.UI.System.Illustration.Vue);
//# sourceMappingURL=document-history.bundle.js.map
