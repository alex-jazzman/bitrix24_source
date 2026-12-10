/**
 * @module timeman/statemanager/redux/slices/worktime/subscription
 */
jn.define('timeman/statemanager/redux/slices/worktime/subscription', (require, exports, module) => {
	const { dispatch, getState, subscribe } = require('statemanager/redux/store');
	const { sliceName, RecordStatus } = require('timeman/statemanager/redux/slices/worktime/meta');
	const {
		selectRecord,
		selectShift,
		selectSchedule,
	} = require('timeman/statemanager/redux/slices/worktime/selector');
	const { fetchCurrentRecord } = require('timeman/statemanager/redux/slices/worktime/thunk');
	const { debounce } = require('utils/function');

	const DEBOUNCE_DELAY = 500;
	const APP_ACTIVE_REFETCH_DELAY = 1000;
	// A shorter background with pull online at the leave asks nothing unless pull fails.
	const LONG_BACKGROUND_DURATION = 10 * 60 * 1000;
	const PULL_DECISION_WINDOW = 5000;
	// An open day without a known boundary of expiry is asked again on a return once its answer is this old.
	const STALE_ANSWER_DURATION = 6 * 60 * 60 * 1000;
	// RECORDED_DURATION of the server is limited the same way.
	const MAX_RECORDED_DURATION = 86400;
	// A longer delay overflows setTimeout (2^31 - 1 ms) and fires at once; a capped timer is set again for the rest.
	const MAX_EXPIRY_TIMER_DELAY = 24 * 60 * 60 * 1000;

	const PULL_STATUS = {
		ONLINE: 'online',
		OFFLINE: 'offline',
	};

	const PULL_DECISION = {
		ONLINE: 'online',
		ERROR: 'error',
	};

	const WORKTIME_COMMANDS = new Set([
		'start',
		'pause',
		'continue',
		'stop',
		'relaunch',
		'edit',
		'approve',
	]);

	// The server acts on a record by its id only for these commands; for the rest it is the current record.
	const RECORD_BY_ID_COMMANDS = new Set([
		'edit',
		'approve',
	]);

	const STATE_MAP = {
		OPENED: RecordStatus.OPENED,
		PAUSED: RecordStatus.PAUSED,
		CLOSED: RecordStatus.CLOSED,
		EXPIRED: RecordStatus.EXPIRED,
	};

	const toTimestamp = (value) => {
		const timestamp = Number(value);

		return Number.isFinite(timestamp) && timestamp > 0 ? timestamp : null;
	};

	const toSeconds = (value) => {
		if (value === null || value === undefined || value === '')
		{
			return null;
		}

		const seconds = Number(value);

		return Number.isFinite(seconds) ? seconds : null;
	};

	const selectWorktime = (state) => state[sliceName] ?? null;

	/**
	 * Pull of edit or approve carries the state of the current day of the employee with the id and the dates
	 * of the record acted on, which may be a past one: it cannot be taken for the current record.
	 */
	const isPullOfAnotherRecord = (command, entityId, currentRecord) => {
		const pullRecordId = Number(entityId);

		return RECORD_BY_ID_COMMANDS.has(command)
			&& Number.isFinite(pullRecordId)
			&& pullRecordId > 0
			&& pullRecordId !== Number(currentRecord?.id);
	};

	const isActiveDay = (worktime) => {
		return worktime?.status === RecordStatus.OPENED || worktime?.status === RecordStatus.PAUSED;
	};

	const isSameLocalDate = (first, second) => new Date(first).toDateString() === new Date(second).toDateString();

	/**
	 * An open or paused day without an acting boundary of expiry is asked again when the context has no answer yet,
	 * the local date changed since the last answer, the answer is stale or the clock went back before it.
	 */
	const isAnswerStale = (worktime, now) => {
		if (!isActiveDay(worktime) || worktime.expiryBoundary)
		{
			return false;
		}

		const { answeredAt } = worktime;
		if (!Number.isFinite(answeredAt))
		{
			return true;
		}

		return now < answeredAt || now - answeredAt >= STALE_ANSWER_DURATION || !isSameLocalDate(answeredAt, now);
	};

	/**
	 * An open or paused day bound to a boundary of expiry expires locally after it: by a timer in the foreground,
	 * on every return and on every change of the slice.
	 *
	 * @param {Function} worktimeRecordExpired
	 * @return {Function} applies the expiry if it is due
	 */
	const subscribeToLocalExpiry = (worktimeRecordExpired) => {
		let timer = null;
		let scheduledAt = null;

		const cancelTimer = () => {
			clearTimeout(timer);
			timer = null;
			scheduledAt = null;
		};

		const syncExpiry = () => {
			const worktime = selectWorktime(getState());
			const expiresAt = isActiveDay(worktime) && worktime.expiryBoundary
				? worktime.expiryBoundary.timestamp * 1000
				: null;

			if (expiresAt !== null && Date.now() > expiresAt)
			{
				cancelTimer();
				dispatch(worktimeRecordExpired());

				return;
			}

			if (expiresAt === scheduledAt)
			{
				return;
			}

			cancelTimer();
			if (expiresAt !== null)
			{
				scheduledAt = expiresAt;
				// The day expires once the moment is later than the boundary.
				timer = setTimeout(() => {
					timer = null;
					scheduledAt = null;
					syncExpiry();
				}, Math.min(MAX_EXPIRY_TIMER_DELAY, expiresAt - Date.now() + 1));
			}
		};

		subscribe(syncExpiry);
		// Timers stand still in the background.
		BX.addCustomEvent('onAppActive', syncExpiry);

		return syncExpiry;
	};

	/**
	 * A return asks the record 1 s after it after a long background, when pull was not online at the leave
	 * or when the answer of an open day without a boundary of expiry is stale (isAnswerStale).
	 * After a short background with pull online the first of online (no request), offline with an error
	 * or the end of the window decides. One request per return; a leave cancels the waiting.
	 */
	const subscribeToAppReturn = () => {
		let pullStatus = null;
		let statusAtLeave = null;
		let pausedAt = null;
		let activeAt = null;
		// The first of online and offline with an error since the leave, PULL_DECISION.
		let pullDecision = null;
		let isReturnHandled = false;
		let isAwaitingPull = false;
		let timer = null;

		const cancelFetch = () => {
			clearTimeout(timer);
			timer = null;
			isAwaitingPull = false;
		};

		const fetchIn = (delay) => {
			cancelFetch();
			timer = setTimeout(() => {
				timer = null;
				isAwaitingPull = false;
				dispatch(fetchCurrentRecord());
			}, Math.max(0, delay));
		};

		const applyDecision = () => {
			if (pullDecision === PULL_DECISION.ERROR)
			{
				fetchIn(activeAt + APP_ACTIVE_REFETCH_DELAY - Date.now());

				return;
			}

			cancelFetch();
		};

		BX.addCustomEvent('onPullStatus', (data) => {
			pullStatus = data?.status ?? null;
			if (pausedAt === null || pullDecision !== null)
			{
				return;
			}

			if (pullStatus === PULL_STATUS.ONLINE)
			{
				pullDecision = PULL_DECISION.ONLINE;
			}
			else if (pullStatus === PULL_STATUS.OFFLINE && data?.additional?.isError)
			{
				pullDecision = PULL_DECISION.ERROR;
			}

			if (isAwaitingPull && pullDecision !== null)
			{
				applyDecision();
			}
		});

		BX.addCustomEvent('onAppPaused', () => {
			cancelFetch();
			isReturnHandled = false;
			pausedAt = Date.now();
			statusAtLeave = pullStatus;
			pullDecision = null;
		});

		BX.addCustomEvent('onAppActive', () => {
			// A repeated return without a leave between them changes nothing.
			if (isReturnHandled)
			{
				return;
			}

			isReturnHandled = true;
			activeAt = Date.now();

			const isLeaveUnknown = pausedAt === null;
			const isLongBackground = !isLeaveUnknown && activeAt - pausedAt >= LONG_BACKGROUND_DURATION;
			const isStale = isAnswerStale(selectWorktime(getState()), activeAt);
			if (isStale || isLeaveUnknown || isLongBackground || statusAtLeave !== PULL_STATUS.ONLINE)
			{
				fetchIn(APP_ACTIVE_REFETCH_DELAY);

				return;
			}

			if (pullDecision === null)
			{
				fetchIn(PULL_DECISION_WINDOW);
				isAwaitingPull = true;

				return;
			}

			applyDecision();
		});

		// The pull client lives in another context and answers with onPullStatus.
		BX.postComponentEvent('onPullGetStatus', [], 'communication');
	};

	/**
	 * A pause in pull carries its moment and the breaks of the day, so the worked duration of the update is restored;
	 * legacy DURATION is filled only when the day is closed. Otherwise an active day keeps the known duration.
	 */
	const getPullDuration = ({ isPaused, isClosed, info, startTime, endTime, breakLength }) => {
		if (isClosed)
		{
			return toSeconds(info.duration);
		}

		if (!isPaused || endTime === null || !Number.isFinite(startTime))
		{
			return null;
		}

		const duration = endTime - startTime - (breakLength ?? 0);

		return Math.min(MAX_RECORDED_DURATION, Math.max(0, duration));
	};

	/**
	 * @param {Function} worktimeRecordSet
	 * @param {Function} worktimeRecordExpired
	 */
	const initSubscriptions = (worktimeRecordSet, worktimeRecordExpired) => {
		const syncExpiry = subscribeToLocalExpiry(worktimeRecordExpired);

		const applyPullData = (command, params) => {
			const info = params?.info;
			if (!info)
			{
				return;
			}

			const { entityId } = params;
			const state = getState();
			const currentRecord = selectRecord(state);

			if (isPullOfAnotherRecord(command, entityId, currentRecord))
			{
				dispatch(fetchCurrentRecord({ yieldsToLaterPull: true }));

				return;
			}

			const status = STATE_MAP[info.state] ?? RecordStatus.UNKNOWN;
			const isOpened = status === RecordStatus.OPENED;
			const isPaused = status === RecordStatus.PAUSED;
			const isClosed = status === RecordStatus.CLOSED;
			const isExpired = status === RecordStatus.EXPIRED;

			const startTime = toTimestamp(info.dateStart) ?? currentRecord?.startTime ?? null;
			const endTime = toTimestamp(info.dateFinish);
			const breakLength = toSeconds(info.timeLeaks) ?? currentRecord?.breakLength ?? null;
			const pullDuration = getPullDuration({ isPaused, isClosed, info, startTime, endTime, breakLength });

			dispatch(worktimeRecordSet({
				id: entityId ?? currentRecord?.id,
				userId: currentRecord?.userId ?? env.userId,
				startTime,
				endTime,
				duration: pullDuration ?? currentRecord?.duration ?? null,
				breakLength,
				isApproved: currentRecord?.isApproved ?? false,
				state: {
					status,
					actions: {
						// canOpen names the main action of a closed day: OPEN starts a new one, REOPEN returns to the last one
						canStart: isClosed && info.canOpen === 'OPEN',
						canPause: isOpened,
						canStop: isOpened || isPaused || isExpired,
						canContinue: isPaused,
						canReopen: isClosed && info.canOpen === 'REOPEN',
						canEdit: false,
					},
				},
				shift: selectShift(state),
				schedule: selectSchedule(state),
			}));
			// Pull of the same record after the boundary expires the day again at once:
			// store listeners are notified with a debounce, so the subscription alone would lag behind.
			syncExpiry();
		};

		const applyPullDataDebounced = debounce((command, params) => {
			applyPullData(command, params);
		}, DEBOUNCE_DELAY);

		const handlePullEvent = (data) => {
			// the legacy web widget pushes its own event for the same command with an uppercase payload;
			// it is dropped here so that it cannot replace the actual update inside the debounce window
			if (!WORKTIME_COMMANDS.has(data.command) || !data.params?.info)
			{
				return;
			}

			applyPullDataDebounced(data.command, data.params);
		};

		BX.addCustomEvent('onPullEvent-timeman', (command, params) => {
			handlePullEvent({ command, params });
		});

		subscribeToAppReturn();
	};

	module.exports = {
		initSubscriptions,
	};
});
