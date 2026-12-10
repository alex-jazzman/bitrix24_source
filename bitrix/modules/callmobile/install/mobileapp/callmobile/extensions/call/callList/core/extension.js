/*
 * @module call/callList/core
 */
jn.define('call/callList/core', (require, exports, module) => {
	const { CallLogType, DialogType } = require('call/const');
	const { restCall, parseStatusTime } = require('call/callList/utils');
	const { CallListAnalyticsController } = require('call/callList/analyticsController');
	const { SearchController } = require('call/callList/searchController');
	const { DialogOpener } = require('im/messenger/api/dialog-opener');
	const { LoaderItem } = require('im/messenger/lib/ui/base/loader');
	const {
		isSyncCallOffered,
		isSyncOnlyCall,
		showCallChoiceMenu,
		requestSyncEntry,
		requestSyncEntryOnEvent,
		SYNC_AVAILABILITY_CHANGED_EVENT,
	} = require('call/callList/syncCallChoice');

	const PER_PAGE = 40;

	const SCOPES = Object.freeze({
		ALL: 'all',
		MISSED: CallLogType.Status.MISSED,
		INCOMING: CallLogType.Type.INCOMING,
		OUTGOING: CallLogType.Type.OUTGOING,
	});

	const FILTER_BY_SCOPE = Object.freeze({
		[SCOPES.MISSED]: { STATUS: CallLogType.Status.MISSED },
		[SCOPES.INCOMING]: {
			STATUS: [
				CallLogType.Status.ANSWERED,
				CallLogType.Status.DECLINED,
			],
		},
		[SCOPES.OUTGOING]: { TYPE: CallLogType.Type.OUTGOING },
		[SCOPES.ALL]: {},
	});

	const CONTENT_STATE = Object.freeze({
		LOADING: 'loading',
		ERROR: 'error',
		EMPTY: 'empty',
		LIST: 'list',
	});

	const ACTION_SHEET_BUTTONS = Object.freeze({
		OUTSIDE_TAP: 0,
		PHONE_CALL: 1,
		PHONE_CANCEL: 2,
		CALL_WITH_VIDEO: 1,
		CALL_WITHOUT_VIDEO: 2,
		OPEN_CHAT: 3,
		CALL_CANCEL: 4,
	});

	const IS_ANDROID_PLATFORM = Application.getPlatform() === 'android';

	const SITE_ID = BX.componentParameters.get('SITE_ID', 's1');

	class CallListService
	{
		constructor(config)
		{
			this.setState = config.setState;
			this.getState = config.getState;
			this.isMounted = config.isMounted;
			this.layout = config.layout;

			this.isGuestMode = (env.modulesData?.mobile?.isGuest === true);
			// The screen is outside the calls component, so its parameters are unreachable: the portal
			// publishes the answer next to the guest flag. A missing key reads as "not allowed".
			this.guestOutgoingCallEnabled = (env.modulesData?.call?.guestOutgoingCallEnabled === true);
			this.guestOutgoingPrivateCallEnabled = (env.modulesData?.call?.guestOutgoingPrivateCallEnabled === true);

			this.isFetching = false;
			this.hasPendingScopeFetch = false;
			// A page whose records the selected tab filters out entirely leaves the screen with nothing to
			// draw - and an empty screen has no rows to report as visible, so the list view cannot ask for
			// the next page. The service asks for it instead.
			this.hasEmptyCutToFill = false;
			this.isSuspended = false;
			// The native iOS renderer may invoke a setState callback before getState() reflects the new tab.
			// Network actions must nevertheless use the tab the user selected, not the last rendered one.
			this.selectedScopeId = String(this.getState().selectedScopeId || SCOPES.ALL);
			// Generation of the current data cut: raised by every scope switch, so an answer in flight can be
			// told apart from the state it comes back to. The scope name alone cannot do it — a switch there
			// and back returns the same name to a list that was already emptied.
			this.scopeGeneration = 0;
			this.callLogCounterRevision = 0;
			this.lastAppliedMissedCount = null;
			this.hasMore = true;
			this.lastId = 0;
			this.lastStatusTime = null;
			this.unsubscribeFromPull = null;
			this.markMissedAsSeenPromise = null;
			this.hasPendingMissedMarkAfterFetch = false;
			this.markAllAsSeenPromise = null;

			this.loader = new LoaderItem({
				enable: true,
				text: BX.message('MOBILEAPP_LOADING_TEXT'),
			});

			this.searchController = new SearchController(this);

			// Requested here and not in init(): the sync screen inits the list on the first opening of its journal,
			// while its "+" offers calls from the start. The subscription outlives a suspension: the loader tries
			// again only on the event, so an event of a suspended list is kept for resume().
			this.isSubscribedToSyncAvailability = false;
			this.hasMissedSyncAvailabilityChange = false;
			this.onSyncAvailabilityChanged = () => {
				if (this.isSuspended)
				{
					this.hasMissedSyncAvailabilityChange = true;

					return;
				}

				requestSyncEntryOnEvent();
			};
			this.subscribeToSyncAvailability();
			requestSyncEntry();
		}

		init()
		{
			this.pullSubscribe();

			return this.fetchList(true);
		}

		destroy()
		{
			if (this.isSuspended)
			{
				return;
			}

			this.isSuspended = true;
			this.pullUnsubscribe();
			this.searchController.cleanup();
			this.markAllAsSeenPromise = this.markAllAsSeen();
		}

		// The end of the screen, unlike destroy(), which only suspends the list until resume().
		dispose()
		{
			this.destroy();
			this.unsubscribeFromSyncAvailability();
			this.hasMissedSyncAvailabilityChange = false;
		}

		switchScope(scopeId)
		{
			const selectedScopeId = String(scopeId);
			if (selectedScopeId === this.selectedScopeId)
			{
				return;
			}
			this.selectedScopeId = selectedScopeId;

			// Pagination of the previous scope must not outlive it: the request below can be skipped by the
			// in-flight guard, and the next onLoadMore would page from a foreign offset.
			this.lastId = 0;
			this.lastStatusTime = null;
			this.hasMore = true;
			this.scopeGeneration += 1;

			// Records of the previous scope are dropped: if kept, they would hide a failed first request of the new one.
			this.setState(
				{
					selectedScopeId,
					allItems: [],
					tabItems: [],
					isLoadingTab: true,
					hasLoadError: false,
				},
			);
			this.fetchList(true);
			// On iOS the native setState callback is not a reliable lifecycle boundary for a user action.
			// Start the acknowledgement after the request has begun, without waiting for rendering; the response
			// ids fetched above remain a second, more precise acknowledgement when this list was initially empty.
			if (selectedScopeId === SCOPES.MISSED)
			{
				this.markMissedAsSeen();
			}

			if (scopeId !== SCOPES.ALL)
			{
				CallListAnalyticsController.sendTabChange(scopeId);
			}
		}

		async fetchList(reset)
		{
			if (this.isFetching)
			{
				if (reset)
				{
					this.hasPendingScopeFetch = true;
				}

				return Promise.resolve();
			}

			this.isFetching = true;

			const selectedScopeId = this.selectedScopeId;
			const requestGeneration = this.scopeGeneration;
			const requestCounterRevision = this.callLogCounterRevision;

			if (this.getState().hasLoadError)
			{
				this.setState({ hasLoadError: false });
			}

			try
			{
				if (reset)
				{
					this.lastId = 0;
					this.lastStatusTime = null;
					this.hasMore = true;
				}

				// Read after the reset: the repeat that serves an unserved scope switch starts from an emptied
				// list, so it is an initial load all the same.
				const isInitial = (this.lastId === 0 && this.getState().allItems.length === 0);

				const filter = {
					...(FILTER_BY_SCOPE[selectedScopeId]),
				};

				const payload = await restCall('call.CallLog.list', {
					filter,
					lastId: this.lastId,
					lastStatusTime: this.lastStatusTime,
					count: PER_PAGE,
				});

				const calls = (payload?.calls && Array.isArray(payload.calls))
					? payload.calls
					: (payload?.result?.calls || []);
				const serverMissedCount = this.extractMissedCount(payload);

				// The cut changed while the answer was in flight: neither the records nor the paging position
				// of the abandoned cut belong here. The repeat is left to the finally below.
				if (requestGeneration !== this.scopeGeneration)
				{
					return Promise.resolve();
				}

				const mapped = calls.map((callData) => this.normalizeCallData(callData));
				// Do not read the ids back from component state to acknowledge the Missed tab. On iOS the
				// native setState callback may run after this response has already been handled, so the state
				// still belongs to the previous tab at that moment. The response itself is the authoritative
				// source for the records the user has just opened.
				const missedCallIds = (selectedScopeId === SCOPES.MISSED)
					? this.getUnseenMissedCallIds(mapped)
					: [];

				this.lastId = (calls.length > 0) ? Number(calls[calls.length - 1].id) : this.lastId;
				// Verbatim from the raw answer: normalizeCallData() keeps only the parsed ts, and the server
				// compares this half of the cursor as the string it sent.
				this.lastStatusTime = (calls.length > 0)
					? (calls[calls.length - 1].statusTime ?? null)
					: this.lastStatusTime;
				this.hasMore = (calls.length === PER_PAGE);

				this.setState((prev) => {
					if (requestGeneration !== this.scopeGeneration)
					{
						return prev;
					}

					const list = reset ? mapped : this.appendUnseenRecords(prev.allItems, mapped);
					const tabItems = this.computeTabItems(list, selectedScopeId);
					this.hasEmptyCutToFill = (tabItems.length === 0 && this.hasMore);
					let missedCount = prev.missedCount;

					if (
						serverMissedCount !== null
						&& requestCounterRevision === this.callLogCounterRevision
					)
					{
						missedCount = serverMissedCount;
						this.applyMissedCount(missedCount);
					}
					else if (serverMissedCount === null && selectedScopeId === SCOPES.ALL)
					{
						missedCount = this.recalcMissedCountFrom(list);
						this.applyMissedCount(missedCount);
					}

					return {
						allItems: list,
						tabItems,
						isReady: (isInitial ? true : prev.isReady),
						missedCount,
						isLoadingTab: false,
						hasLoadError: false,
					};
				});

				if (missedCallIds.length > 0)
				{
					this.markMissedAsSeen(missedCallIds);
				}
				else
				{
					this.startSeenTimerIfNeeded();
				}

				return Promise.resolve();
			}
			catch (e)
			{
				console.error('[CallListService][fetchList][error]', e);

				// A failed reset left the paging position at the top: lastId was zeroed before the request, so a
				// load-more would ask for the first page again and append it to whatever a pull event has
				// revived (see errorAfterRebuild) - paging stays off there until another reset succeeds. A failed
				// next page keeps lastId at the end of the last page that DID arrive, so the same request can be
				// repeated from that position; turning paging off would bury every older call with no way back.
				if (reset)
				{
					this.hasMore = false;
				}

				this.setState((prev) => {
					if (requestGeneration !== this.scopeGeneration)
					{
						return prev;
					}

					return {
						isReady: true,
						isLoadingTab: false,
						hasLoadError: true,
					};
				});
			}
			finally
			{
				this.isFetching = false;
				this.retryPendingMissedMarkAfterFetch();

				// A scope switch made during this request was dropped by the guard above: serve the current scope
				// now. Counted by generation, not by name — switching there and back also leaves the list empty
				// and unrequested. Fires again only if the scope changes during that request too, so the chain
				// ends by itself.
				if (requestGeneration !== this.scopeGeneration || this.hasPendingScopeFetch)
				{
					if (this.isMounted())
					{
						this.hasPendingScopeFetch = false;
						this.fetchList(true);
					}
					else
					{
						// The screen was left before the answer came: a request now would be dropped by the mount
						// check of setState, so the switch is remembered and served on return instead.
						this.hasPendingScopeFetch = true;
					}
				}
				else if (this.hasEmptyCutToFill && this.isMounted())
				{
					// The tab has nothing to show yet, and the screen draws the empty state instead of the list:
					// nobody is left to ask for the next page, so the service walks on by itself. Bounded by
					// hasMore - a page shorter than PER_PAGE ends the walk and the empty state becomes the truth.
					this.hasEmptyCutToFill = false;
					this.fetchList(false);
				}
			}
		}

		extractMissedCount(payload)
		{
			const hasDirectCounter = payload !== null
				&& typeof payload === 'object'
				&& Object.prototype.hasOwnProperty.call(payload, 'missedCounter');
			const candidate = hasDirectCounter ? payload.missedCounter : payload?.result?.missedCounter;

			if (
				typeof candidate !== 'number'
				&& (typeof candidate !== 'string' || candidate.trim() === '')
			)
			{
				return null;
			}

			const counter = Number(candidate);

			return Number.isFinite(counter) && Number.isInteger(counter) && counter >= 0 ? counter : null;
		}

		applyMissedCountFromMark(counterValue, requestCounterRevision)
		{
			const missedCount = this.extractMissedCount({ missedCounter: counterValue });
			if (missedCount === null || requestCounterRevision !== this.callLogCounterRevision)
			{
				return;
			}

			this.callLogCounterRevision += 1;
			this.applyMissedCount(missedCount);
		}

		normalizeCallData(api)
		{
			const statusTime = api?.statusTime || null;
			const ts = parseStatusTime(statusTime);
			const sourceType = api?.sourceType || '';
			const callData = api?.callData || {};
			const { title, phone } = this.extractTitleAndPhone(sourceType, callData);
			const id = String(api?.id ?? '');

			return {
				id,
				key: id,
				ts,
				title,
				phone,
				sourceType,
				dialogId: (callData?.dialogId ? String(callData.dialogId) : ''),
				chatId: Number(callData.chatId) || 0,
				chatType: (callData?.chatType || ''),
				avatar: (callData?.avatar || ''),
				color: (callData?.color || ''),
				type: (api?.type === CallLogType.Type.INCOMING
					? CallLogType.Type.INCOMING
					: CallLogType.Type.OUTGOING),
				status: (
					api?.status === CallLogType.Status.MISSED
					|| api?.status === CallLogType.Status.DECLINED
				)
					? api.status
					: CallLogType.Status.ANSWERED,
				isUnseen: Boolean(api?.isUnseen),
				duration: callData?.duration || 0,
				userCount: callData?.userCount || 0,
			};
		}

		extractTitleAndPhone(sourceType, callData)
		{
			let title = '';
			let phone = '';

			if (sourceType === 'voximplant')
			{
				title = callData.phoneNumber || callData.displayName || '';
				phone = callData.phoneNumber || '';
			}
			else if (sourceType === 'call')
			{
				title = callData.title || '';
			}

			return { title, phone };
		}

		computeTabItems(items, scopeId)
		{
			if (scopeId === CallLogType.Status.MISSED)
			{
				return items.filter((item) => item.status === CallLogType.Status.MISSED);
			}

			if (scopeId === CallLogType.Type.INCOMING)
			{
				return items.filter((item) => (
					item.type === CallLogType.Type.INCOMING && item.status !== CallLogType.Status.MISSED
				));
			}

			if (scopeId === CallLogType.Type.OUTGOING)
			{
				return items.filter((item) => item.type === CallLogType.Type.OUTGOING);
			}

			return items;
		}

		getSortedItems()
		{
			const state = this.getState();

			if (state.isSearchMode)
			{
				if (state.searchItems === null)
				{
					return [];
				}

				return [...state.searchItems].sort((a, b) => (b.ts || 0) - (a.ts || 0));
			}

			// tabItems is the cut the screen shows: an empty one means the current filter holds nothing, not
			// that the records are to be looked for elsewhere - falling back to allItems put rows of a foreign
			// filter on the tab.
			return [...state.tabItems].sort((a, b) => (b.ts || 0) - (a.ts || 0));
		}

		getTabEmptyStateText()
		{
			const { selectedScopeId } = this.getState();

			const TAB_EMPTY_STATE_TEXTS = {
				[SCOPES.ALL]: {
					title: BX.message('MOBILEAPP_EMPTY_TAB_MAIN_TITLE'),
					// The description invites to start a call, so it follows the same answer the tap does.
					...(this.isGuestMode && !this.guestOutgoingCallEnabled
						? {}
						: { description: BX.message('MOBILEAPP_EMPTY_TAB_MAIN_DESCRIPTION') }
					),
				},
				[SCOPES.MISSED]: {
					title: BX.message('MOBILEAPP_EMPTY_TAB_MISSED'),
				},
				[SCOPES.INCOMING]: {
					title: BX.message('MOBILEAPP_EMPTY_TAB_INCOMING'),
				},
				[SCOPES.OUTGOING]: {
					title: BX.message('MOBILEAPP_EMPTY_TAB_OUTGOING'),
				},
			};

			return TAB_EMPTY_STATE_TEXTS[selectedScopeId] || TAB_EMPTY_STATE_TEXTS[SCOPES.ALL];
		}

		getErrorStateText()
		{
			return {
				title: BX.message('MOBILEAPP_CALL_LIST_LOAD_ERROR'),
			};
		}

		/**
		 * Content branch shared by the call list tab and the sync screen.
		 *
		 * @param {Array} [renderedItems] the very array passed to ListView, to skip a second sort in the same frame
		 * @return {'loading' | 'error' | 'empty' | 'list'}
		 */
		resolveContentState(renderedItems)
		{
			const state = this.getState();
			const isSearch = state.isSearchMode;

			// isLoadingTab covers the frame between a scope switch and the request it starts: the screen is
			// redrawn on the state patch, before the setState callback raises isFetching.
			const isBodyLoading = !isSearch && (
				!state.isReady
				|| ((this.isFetching || state.isLoadingTab) && state.allItems.length === 0)
			);

			if (isBodyLoading)
			{
				return CONTENT_STATE.LOADING;
			}

			const items = renderedItems ?? this.getSortedItems();
			const hasNothingToShow = !isSearch && !state.isLoadingTab && items.length === 0;

			if (hasNothingToShow && state.hasLoadError)
			{
				return CONTENT_STATE.ERROR;
			}

			if (hasNothingToShow)
			{
				return CONTENT_STATE.EMPTY;
			}

			return CONTENT_STATE.LIST;
		}

		pullSubscribe()
		{
			if (this.unsubscribeFromPull)
			{
				return;
			}

			this.unsubscribeFromPull = BX.PULL.subscribe({
				moduleId: 'call',
				callback: (data) => this.processPullEvent(data),
			});
		}

		subscribeToSyncAvailability()
		{
			if (this.isSubscribedToSyncAvailability)
			{
				return;
			}

			BX.addCustomEvent(SYNC_AVAILABILITY_CHANGED_EVENT, this.onSyncAvailabilityChanged);
			this.isSubscribedToSyncAvailability = true;
		}

		unsubscribeFromSyncAvailability()
		{
			if (!this.isSubscribedToSyncAvailability)
			{
				return;
			}

			BX.removeCustomEvent(SYNC_AVAILABILITY_CHANGED_EVENT, this.onSyncAvailabilityChanged);
			this.isSubscribedToSyncAvailability = false;
		}

		pullUnsubscribe()
		{
			if (this.unsubscribeFromPull)
			{
				this.unsubscribeFromPull();
				this.unsubscribeFromPull = null;
			}
		}

		processPullEvent(data)
		{
			const command = data?.command || '';
			const params = data?.params || {};

			switch (command)
			{
				case 'Call::callLogAdd':
					this.onCallLogAdd(params);
					break;
				case 'Call::callLogUpdate':
					this.onCallLogUpdate(params);
					break;
				case 'Call::callLogCounterUpdate':
					this.onCallLogCounterUpdate(params);
					break;
				case 'Call::callLogDelete':
					this.onCallLogDelete(params);
					break;
				default:
			}
		}

		/**
		 * Rows deleted elsewhere leave the open list: a row deleted on another device, a call of Sync by its
		 * negative id as well, and the old records of a deleted chat in one push. The push goes to the owner of
		 * the rows alone. The missed count is not touched: the server sends it in a push of its own. A deletion
		 * made on this device comes back here too and finds its row already gone.
		 */
		onCallLogDelete(params)
		{
			const callIds = Array.isArray(params.callIds) ? params.callIds : [];
			const deletedIds = new Set(callIds.map((callId) => String(callId)));
			const isShown = (items) => items.some((item) => deletedIds.has(String(item.id)));
			const state = this.getState();

			if (!isShown(state.allItems) && !isShown(state.tabItems))
			{
				return;
			}

			this.setState((prev) => ({ ...this.withoutItems(prev, deletedIds), hasLoadError: false }));
			this.fillTabEmptiedByDeletion(deletedIds);
		}

		/**
		 * A deletion that empties the tab leaves the empty state on screen, with no rows to report as visible:
		 * the list view cannot ask for the next page, so the service does, as after a page the tab filters out.
		 *
		 * @param {Set<string>} deletedIds
		 */
		fillTabEmptiedByDeletion(deletedIds)
		{
			// The state may be read before the native renderer applies the deletion: the rows are filtered once more.
			const { tabItems } = this.withoutItems(this.getState(), deletedIds);

			if (tabItems.length === 0 && this.hasMore && this.isMounted())
			{
				this.fetchList(false);
			}
		}

		/**
		 * The list and the cut on screen without the rows of the given ids.
		 *
		 * @param {Set<string>} ids
		 */
		withoutItems(state, ids)
		{
			const keep = (items) => items.filter((item) => !ids.has(String(item.id)));

			return { allItems: keep(state.allItems), tabItems: keep(state.tabItems) };
		}

		onCallLogAdd(params)
		{
			const callData = {
				id: params.id,
				statusTime: params.statusTime,
				sourceType: params.sourceType,
				sourceCallId: params.sourceCallId,
				userId: params.userId,
				status: params.status,
				chatInfo: params.chatInfo,
				callData: params.callData || {},
				isUnseen: params.isUnseen,
				type: params.type,
			};

			const mappedCall = this.normalizeCallData(callData);
			const callId = String(mappedCall.id);

			this.setState((prev) => {
				const existingIndex = prev.allItems.findIndex((item) => String(item.id) === callId);
				const allItems = existingIndex === -1
					? [mappedCall, ...prev.allItems]
					: prev.allItems.map((item, index) => (index === existingIndex ? mappedCall : item));

				const tabItems = this.computeTabItems(allItems, prev.selectedScopeId);

				return { allItems, tabItems, hasLoadError: this.errorAfterRebuild(prev, tabItems) };
			});
		}

		onCallLogUpdate(params)
		{
			const callData = {
				id: params.id,
				statusTime: params.statusTime,
				sourceType: params.sourceType,
				sourceCallId: params.sourceCallId,
				userId: params.userId,
				status: params.status,
				chatInfo: params.chatInfo,
				callData: params.callData || {},
				isUnseen: params.isUnseen,
				type: params.type,
				previousStatus: params.previousStatus,
			};

			const mappedCall = this.normalizeCallData(callData);

			this.setState((prev) => {
				const allItems = prev.allItems.map((item) => {
					if (String(item.id) === String(mappedCall.id))
					{
						return mappedCall;
					}

					return item;
				});

				const tabItems = this.computeTabItems(allItems, prev.selectedScopeId);

				return { allItems, tabItems, hasLoadError: this.errorAfterRebuild(prev, tabItems) };
			});
		}

		/**
		 * The failure flag after a list rebuilt by a pull event. A rebuild that produced records FOR THE CUT
		 * ON SCREEN answers for the list the user now sees, so the flag of the request before it goes. A
		 * rebuild that produced nothing for that cut - the event named a record the screen does not hold, or
		 * one the selected filter drops - has restored no content, and dropping the flag there would replace
		 * "failed to load" with an empty state claiming the user has no calls, with no request in flight to
		 * correct it.
		 */
		errorAfterRebuild(prev, tabItems)
		{
			return tabItems.length > 0 ? false : prev.hasLoadError;
		}

		/**
		 * Appends a freshly loaded page to what the screen already holds, one row per record id.
		 *
		 * A page and the list can legitimately overlap: a pull event puts a record on screen while no
		 * request is in flight, and a later page may carry the same record. Two rows with one id break the
		 * list twice over - a duplicated row and a duplicated key.
		 */
		appendUnseenRecords(existing, incoming)
		{
			const known = new Set(existing.map((item) => String(item.id)));

			return [...existing, ...incoming.filter((item) => !known.has(String(item.id)))];
		}

		onCallLogCounterUpdate(params)
		{
			const callIds = params.callIds || [];
			const counterValue = params.counterValue ?? null;
			const missedCount = this.extractMissedCount({ missedCounter: counterValue });

			if (missedCount !== null)
			{
				this.callLogCounterRevision += 1;
				this.applyMissedCount(missedCount);
			}

			if (callIds.length > 0)
			{
				// Ids are compared as strings, as everywhere else in this file: the record id crosses the
				// network as a string on one path and as a number on another, and a strict includes() would
				// silently leave the rows marked unseen.
				const seenIds = new Set(callIds.map((callId) => String(callId)));

				this.setState((prev) => {
					const allItems = prev.allItems.map((item) => {
						if (seenIds.has(String(item.id)))
						{
							return {
								...item,
								isUnseen: false,
							};
						}

						return item;
					});

					const tabItems = this.computeTabItems(allItems, prev.selectedScopeId);

					return { allItems, tabItems, hasLoadError: this.errorAfterRebuild(prev, tabItems) };
				});
			}
		}

		startCall(item)
		{
			const dialogIdRaw = String(item.dialogId || '');
			const isGroup = dialogIdRaw.startsWith('chat') || item.chatType === 'group';
			const isTelephonyCall = Boolean(item.phone) || item.sourceType === 'voximplant';

			// Telephony stays outside the feature: neither answer of the portal opens a phone call to a guest.
			if (this.isGuestMode && (isTelephonyCall || !this.guestCanStartCall(isGroup)))
			{
				// No call is started here, so the call click below is not sent: openChat sends its own analytics.
				this.openChat(item);

				return;
			}

			const avatarRel = String(item.avatar || '');
			const avatarUri = avatarRel ? `${currentDomain}${avatarRel}` : null;
			const state = this.getState();

			// A conference record keeps the menu and the start it had: neither the camera nor Sync is offered there.
			if (item.chatType === DialogType.videoconf)
			{
				this.startConferenceCall(item, dialogIdRaw, avatarUri, isGroup, state);

				return;
			}

			// Fixed at the tap: the click may be sent later, from the menu, when the screen state is another one.
			const { isSearchMode, selectedScopeId } = state;
			const sendCallClick = () => {
				// A record whose chat is gone starts nothing further down, so the click is not a start either.
				if (this.canStartCall(item, dialogIdRaw, isGroup, isTelephonyCall))
				{
					CallListAnalyticsController.sendCallClick(item, isSearchMode, selectedScopeId);
				}
			};

			if (isTelephonyCall)
			{
				sendCallClick();

				if (isSearchMode)
				{
					this.executeCall(item, dialogIdRaw, avatarUri, isGroup, isTelephonyCall);
				}
				else
				{
					this.showTelephonyCallActionSheet(item);
				}

				return;
			}

			this.startCallWithSyncChoice(item, dialogIdRaw, avatarUri, isGroup, isSearchMode, sendCallClick);
		}

		// Search and the ready Sync-only mode use the call controller directly; records keep their action menu.
		startCallWithSyncChoice(item, dialogIdRaw, avatarUri, isGroup, isSearchMode, sendCallClick)
		{
			const syncTarget = this.getSyncCallTarget(item, dialogIdRaw, isGroup);
			const startPreviousCall = () => this.executeCall(item, dialogIdRaw, avatarUri, isGroup, false, true);

			if (isSearchMode || isSyncOnlyCall(syncTarget))
			{
				sendCallClick();
				startPreviousCall();

				return;
			}

			const offersSync = isSyncCallOffered(syncTarget);
			if (!offersSync)
			{
				sendCallClick();
			}

			showCallChoiceMenu({
				onPreviousCall: () => {
					if (offersSync)
					{
						sendCallClick();
					}
					startPreviousCall();
				},
				openChat: IS_ANDROID_PLATFORM ? null : {
					title: BX.message('MOBILEAPP_CALL_LIST_ACTION_OPEN_CHAT'),
					onSelect: () => this.openChat(item),
				},
			});
		}

		startConferenceCall(item, dialogIdRaw, avatarUri, isGroup, state)
		{
			if (this.canStartCall(item, dialogIdRaw, isGroup, false))
			{
				CallListAnalyticsController.sendCallClick(item, state.isSearchMode, state.selectedScopeId);
			}

			if (state.isSearchMode)
			{
				this.executeCall(item, dialogIdRaw, avatarUri, isGroup, false);

				return;
			}

			this.showConferenceCallActionSheet(item, dialogIdRaw, avatarUri, isGroup);
		}

		// The person or chat of a record determines whether the ready Sync-only mode can call it.
		// The people of the chat decide whether Sync may call it in the mode "outgoing calls through Sync only".
		getSyncCallTarget(item, dialogIdRaw, isGroup)
		{
			if (isGroup)
			{
				return { chatId: this.resolveGroupChatId(item, dialogIdRaw), userCounter: Number(item.userCount) || 0 };
			}

			return { userId: (item.chatType === 'private' ? Number(dialogIdRaw || 0) : 0) };
		}

		// A guest starts a call at a chat record while the portal allows it, and at a one-to-one record only
		// while the scheme serving that shape allows it too: the classic one refuses a guest a bare user id
		// whatever the portal says, so such a tap opens the chat instead of ending in a refusal.
		guestCanStartCall(isGroup)
		{
			return isGroup ? this.guestOutgoingCallEnabled : this.guestOutgoingPrivateCallEnabled;
		}

		// The conditions under which startGroupCall and startPrivateCall post their event: a record that
		// meets neither of them leaves both silently.
		canStartCall(item, dialogIdRaw, isGroup, isTelephonyCall)
		{
			if (isTelephonyCall)
			{
				return true;
			}

			if (isGroup)
			{
				return this.resolveGroupChatId(item, dialogIdRaw) > 0;
			}

			return item.chatType === 'private' && Boolean(Number(dialogIdRaw || 0));
		}

		showTelephonyCallActionSheet(item)
		{
			navigator.notification.confirm(
				'',
				(button) => {
					if (button === ACTION_SHEET_BUTTONS.PHONE_CALL)
					{
						this.startPhoneCall(item.phone);
					}
				},
				BX.message('MOBILEAPP_CALL_LIST_ACTION_CALL_TELEPHONY_TITLE'),
				[
					BX.message('MOBILEAPP_CALL_LIST_ACTION_CALL_TELEPHONY'),
					BX.message('MOBILEAPP_CALL_LIST_ACTION_CANCEL'),
				],
			);
		}

		showConferenceCallActionSheet(item, dialogIdRaw, avatarUri, isGroup)
		{
			const buttons = IS_ANDROID_PLATFORM
				? [
					BX.message('MOBILEAPP_CALL_LIST_ACTION_WITHOUT_VIDEO'),
					BX.message('MOBILEAPP_CALL_LIST_ACTION_CANCEL'),
					BX.message('MOBILEAPP_CALL_LIST_ACTION_WITH_VIDEO'),
				]
				: [
					BX.message('MOBILEAPP_CALL_LIST_ACTION_WITH_VIDEO'),
					BX.message('MOBILEAPP_CALL_LIST_ACTION_WITHOUT_VIDEO'),
					BX.message('MOBILEAPP_CALL_LIST_ACTION_OPEN_CHAT'),
					BX.message('MOBILEAPP_CALL_LIST_ACTION_CANCEL'),
				];

			navigator.notification.confirm(
				'',
				(button) => {
					if (IS_ANDROID_PLATFORM)
					{
						if (button === 1)
						{
							this.executeCall(item, dialogIdRaw, avatarUri, isGroup, false, false);
						}

						if (button === 3)
						{
							this.executeCall(item, dialogIdRaw, avatarUri, isGroup, false, true);
						}

						return;
					}

					if (button === ACTION_SHEET_BUTTONS.OPEN_CHAT)
					{
						this.openChat(item);

						return;
					}

					if (
						button === ACTION_SHEET_BUTTONS.CALL_WITH_VIDEO
						|| button === ACTION_SHEET_BUTTONS.CALL_WITHOUT_VIDEO
					)
					{
						const video = button === ACTION_SHEET_BUTTONS.CALL_WITH_VIDEO;
						this.executeCall(item, dialogIdRaw, avatarUri, isGroup, false, video);
					}
				},
				BX.message('MOBILEAPP_CALL_LIST_ACTION_CALL_TITLE'),
				buttons,
			);
		}

		executeCall(item, dialogIdRaw, avatarUri, isGroup, isTelephonyCall, video = false)
		{
			if (isTelephonyCall)
			{
				this.startPhoneCall(item.phone);

				return;
			}

			if (isGroup)
			{
				this.startGroupCall(item, dialogIdRaw, avatarUri, video);

				return;
			}

			this.startPrivateCall(item, dialogIdRaw, avatarUri, video);
		}

		startPhoneCall(phone)
		{
			BX.postComponentEvent('onPhoneTo', [{ number: phone }], 'calls');
		}

		resolveGroupChatId(item, dialogIdRaw)
		{
			return item.chatId || (dialogIdRaw.startsWith('chat') ? Number(dialogIdRaw.replace('chat', '')) : 0);
		}

		startGroupCall(item, dialogIdRaw, avatarUri, video = false)
		{
			const chatId = this.resolveGroupChatId(item, dialogIdRaw);

			if (chatId > 0)
			{
				const dialogId = dialogIdRaw || `chat${chatId}`;
				const eventData = {
					dialogId,
					video,
					chatData: {
						dialogId,
						chatId,
						name: item.title,
						avatar: avatarUri,
						color: item.color || '',
						userCounter: item.userCount,
					},
				};

				if (item.chatType === DialogType.videoconf)
				{
					eventData.chatData.type = DialogType.videoconf;
				}

				BX.postComponentEvent('onCallInvite', [eventData], 'calls');
			}
		}

		startPrivateCall(item, dialogIdRaw, avatarUri, video = false)
		{
			const isUserId = item.chatType === 'private';

			if (isUserId)
			{
				const userId = Number(dialogIdRaw || 0);

				if (!userId)
				{
					return;
				}

				const color = item.color || item.userColor || '';
				const eventData = {
					userId,
					video,
					chatData: {
						dialogId: userId,
						chatId: item.chatId,
						name: item.title,
						avatar: avatarUri,
						color,
					},
					userData: {
						[userId]: {
							id: userId,
							name: item.title,
							avatar: avatarUri,
							color,
						},
					},
				};

				BX.postComponentEvent('onCallInvite', [eventData], 'calls');
			}
		}

		openChat(item)
		{
			const dialogIdRaw = String(item.dialogId || (item.chatId ? `chat${item.chatId}` : ''));

			if (dialogIdRaw)
			{
				CallListAnalyticsController.sendOpenChat();
				DialogOpener.open({ dialogId: dialogIdRaw });
			}
		}

		deleteCallItem(item)
		{
			// The screen hides the action for a guest, but the call log stays read-only for any other caller too.
			if (this.isGuestMode)
			{
				return;
			}

			const callId = Number(item.id) || item.id;
			const state = this.getState();

			CallListAnalyticsController.sendDeleteCall(item, state.selectedScopeId);

			const deletedIds = new Set([String(item.id)]);

			restCall('call.CallLog.delete', { callId })
				.then((response) => {
					this.setState((prev) => {
						this.callLogCounterRevision += 1;

						const { allItems, tabItems } = this.withoutItems(prev, deletedIds);
						const missedCount = this.extractMissedCount(response)
							?? this.recalcMissedCountFrom(allItems);
						this.applyMissedCount(missedCount);

						// The list is rebuilt from records that were shown, so an older failure must not
						// outlive them: an emptied list is an empty state, not a failed load.
						return { allItems, tabItems, missedCount, hasLoadError: false };
					});
					this.fillTabEmptiedByDeletion(deletedIds);
				})
				.catch((e) => console.error('[CallListService][deleteCallItem][error]', e));
		}

		applyMissedCount(nextMissed)
		{
			this.lastAppliedMissedCount = nextMissed;
			this.setState({ missedCount: nextMissed });
			this.onBadgeUpdate(nextMissed);
		}

		recalcMissedCountFrom(items)
		{
			return items.filter(
				(item) => item.status === CallLogType.Status.MISSED && item.isUnseen,
			).length;
		}

		onBadgeUpdate(count)
		{
			Application.setBadges({ call_list: count, sync: count });
			BX.postComponentEvent('ImRecent::counter::list', [{ call_list: count, sync: count }], 'communication');
		}

		onUpdateUserCounters(data)
		{
			const counters = data?.[SITE_ID];
			if (!counters)
			{
				return;
			}

			if (typeof counters.call_list === 'undefined' && typeof counters.CALL_LIST === 'undefined')
			{
				return;
			}

			const missed = Number(counters.call_list ?? counters.CALL_LIST) || 0;
			if (missed === this.lastAppliedMissedCount)
			{
				return;
			}

			this.callLogCounterRevision += 1;
			this.applyMissedCount(missed);
		}

		onAppActive()
		{
			if (this.isMounted())
			{
				this.fetchList(true);
			}
		}

		// The scope the screen was left on has never been requested: the switch was dropped by the in-flight
		// guard and the answer that came after it belonged to the previous filter. The debt is dropped before
		// the request, so a repeated call does nothing.
		resumePendingFetch()
		{
			if (!this.hasPendingScopeFetch)
			{
				return;
			}

			this.hasPendingScopeFetch = false;
			this.fetchList(true);
		}

		resume()
		{
			if (!this.isSuspended)
			{
				return;
			}

			this.isSuspended = false;
			this.pullSubscribe();
			if (this.hasMissedSyncAvailabilityChange)
			{
				this.hasMissedSyncAvailabilityChange = false;
				requestSyncEntryOnEvent();
			}
			const markAllAsSeenPromise = this.markAllAsSeenPromise;

			if (markAllAsSeenPromise)
			{
				markAllAsSeenPromise.finally(() => {
					if (this.markAllAsSeenPromise !== markAllAsSeenPromise)
					{
						return;
					}
					this.markAllAsSeenPromise = null;

					if (!this.isSuspended && this.isMounted())
					{
						this.hasPendingScopeFetch = false;
						this.fetchList(true);
					}
				});

				return;
			}

			if (this.isFetching)
			{
				this.hasPendingScopeFetch = true;

				return;
			}

			this.hasPendingScopeFetch = false;
			this.fetchList(true);
		}

		markMissedAsSeen(callIds = null)
		{
			if (callIds === null && this.selectedScopeId !== CallLogType.Status.MISSED)
			{
				return Promise.resolve();
			}

			const unseenCallIds = callIds || this.getUnseenMissedCallIds(this.getState().allItems);
			if (unseenCallIds.length === 0)
			{
				// The first scope switch happens before its journal request finishes. Wait for the ids from that
				// response instead of issuing a second acknowledgement without a concrete journal record.
				this.hasPendingMissedMarkAfterFetch = this.isFetching;

				return Promise.resolve();
			}

			if (this.markMissedAsSeenPromise)
			{
				return this.markMissedAsSeenPromise;
			}

			const requestCounterRevision = this.callLogCounterRevision;

			const markMissedAsSeenPromise = this.markMissedAsSeenOnServer(unseenCallIds)
				.then((counterValue) => {
					this.applyMissedCountFromMark(counterValue, requestCounterRevision);
					const seenIds = new Set(unseenCallIds.map((callId) => String(callId)));
					this.setState((prev) => {
						const allItems = prev.allItems.map((item) => (
							seenIds.has(String(item.id)) ? { ...item, isUnseen: false } : item
						));
						const tabItems = this.computeTabItems(allItems, prev.selectedScopeId);

						return { allItems, tabItems, hasLoadError: this.errorAfterRebuild(prev, tabItems) };
					});

					this.fetchList(true);
				})
				.catch((e) => {
					console.error('[CallListService][markMissedAsSeen][rest][error]', e);
				})
				.finally(() => {
					if (this.markMissedAsSeenPromise === markMissedAsSeenPromise)
					{
						this.markMissedAsSeenPromise = null;
						this.retryPendingMissedMarkAfterFetch();
					}
				});

			this.markMissedAsSeenPromise = markMissedAsSeenPromise;

			return markMissedAsSeenPromise;
		}

		async markAllAsSeen()
		{
			const state = this.getState();
			const requestCounterRevision = this.callLogCounterRevision;

			if (!this.isFetching && state.allItems.length === 0)
			{
				return;
			}

			try
			{
				const counterValue = await restCall('call.CallLog.markAllAsSeen', {});
				this.applyMissedCountFromMark(counterValue, requestCounterRevision);

				this.setState((prev) => {
					const allItems = prev.allItems.map((item) => ({
						...item,
						isUnseen: (item.status === CallLogType.Status.MISSED ? false : item.isUnseen),
					}));
					return { allItems };
				});
			}
			catch (e)
			{
				console.error('[CallListService][markAllAsSeen][error]', e);
			}
		}

		getUnseenMissedCallIds(items)
		{
			return items
				.filter((item) => item.status === CallLogType.Status.MISSED && item.isUnseen)
				.map((item) => Number(item.id))
				.filter((callId) => Number.isInteger(callId) && callId !== 0);
		}

		async markMissedAsSeenOnServer(callIds = null)
		{
			const unseenCallIds = callIds || this.getUnseenMissedCallIds(this.getState().allItems);
			if (unseenCallIds.length === 0)
			{
				return this.getState().missedCount;
			}

			// A guest cannot call the id-based endpoint (CallLog::markAsSeen is DenyGuest), while the
			// existing bulk acknowledgement remains available for this read-only journal mode.
			if (this.isGuestMode)
			{
				return restCall('call.CallLog.markAllAsSeen', {});
			}

			return restCall('call.CallLog.markAsSeen', { callIds: unseenCallIds });
		}

		retryPendingMissedMarkAfterFetch()
		{
			if (!this.hasPendingMissedMarkAfterFetch || this.isFetching || this.markMissedAsSeenPromise)
			{
				return;
			}

			this.hasPendingMissedMarkAfterFetch = false;
			if (!this.isMounted() || this.selectedScopeId !== CallLogType.Status.MISSED)
			{
				return;
			}

			this.markMissedAsSeen();
		}

		startSeenTimerIfNeeded()
		{
			if (!this.isMounted())
			{
				return;
			}

			if (this.selectedScopeId === CallLogType.Status.MISSED)
			{
				this.markMissedAsSeen();
			}
		}
	}

	module.exports = { CallListService, SCOPES, CONTENT_STATE, FILTER_BY_SCOPE, PER_PAGE };
});
