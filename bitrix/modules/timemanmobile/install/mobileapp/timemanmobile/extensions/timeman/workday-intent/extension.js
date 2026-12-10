/**
 * @module timeman/workday-intent
 */
jn.define('timeman/workday-intent', (require, exports, module) => {
	const { BackgroundUIManager } = require('background/ui-manager');
	const { requireLazy } = require('require-lazy');
	const { ComponentHelper } = require('helpers/component');
	const { StorageCache } = require('storage-cache');
	const { RunActionExecutor } = require('rest/run-action-executor');
	const { DialogOpener } = require('im/messenger/api/dialog-opener');
	const { CheckLog } = require('timeman/workday-intent/src/check-log');
	const { CheckWait, WAIT_KIND, resolveSilenceKind } = require('timeman/workday-intent/src/check-wait');

	/** @type {?typeof import('stafftrack/feature').Feature} */
	let Feature = null;
	try
	{
		Feature = require('stafftrack/feature').Feature;
	}
	catch (error)
	{
		console.error(error);
	}

	// The box belongs to the new check-in: the verdict read before every show opens the v3 box or none.
	const BOX_FAMILY = {
		V3: {
			componentName: 'timeman:workday-intent-box-v3',
			layoutExtension: 'timeman:layout/workday-intent-box-v3',
			variant: 'v3',
		},
	};

	// The platform reports a request that broke with this code: the server did not answer it.
	const NETWORK_ERROR_CODE = 'NETWORK_ERROR';
	// The transport may never end a request, and a cold start queues it in the app: unanswered by then, it is broken.
	const BOX_DATA_REQUEST_TIMEOUT_MS = 60 * 1000;

	// Contract tool-usage-banner-shown: TOOL_USAGE_BANNER_SHOWN_EVENT of layout/ui/tool-usage-banner in the mobile
	// module, posted when the banner has actually opened. The name is repeated so as not to depend on that module.
	const TOOL_USAGE_BANNER_SHOWN_EVENT = 'ToolUsageBanner::onShown';

	class WorkdayIntent
	{
		#checkLog = null;
		#wait = new CheckWait();
		// A navigation starts no check while one of these checks holds the lock: a check holds it until it ends,
		// one that got the permission of the show until 3 s after it at most, and one put in the queue of the slot
		// until its open starts. A return checks whatever the lock, unless a check waits in the queue, and holds it
		// as well; every check releases only its own hold.
		#lockHolders = new Set();
		// The checks waiting in the queue of the slot, each with its callback and onSlotLost: the timers of their looks
		// at the queue may be lost in the background, so a return sets them anew, and a trigger past queueWaitEndsAt
		// ends the check.
		#queueWaits = new Map();
		// A return starts no check while one of these checks of the launch or of a return has not asked for the slot:
		// the background is read before the slot, so the return would only repeat the request and the show.
		#checksBeforeSlot = new Set();
		// The checks a return was left to: one that fails before the slot repeats the return as it ends, and the wait
		// after the failure decides then whether the return checks.
		#checksOwingReturn = new Set();
		// The server may allow a show before it has counted the show of another check: on the screen, the box shown
		// in this context is not shown again in its period until the interval of the retry after the show is over.
		#shownPeriodKey = null;
		#showWindowEndsAt = 0;
		// The check allowed the show last, unless a check has failed since: only its lost slot starts the pauses anew.
		// A later permission or failure has the last say on the wait, its count and the permission of the show.
		#lastAllowedCheck = null;
		// The server allowed the show the background skipped, and the timer of an earlier answer stays: the next
		// return checks past a timer it trusts, once.
		#isShowSkippedInBackground = false;
		// The box or the ToolUsageBanner has actually opened in this session of the app (the memory of the background
		// context): a navigation does not ask for the slot of the box any more.
		#isWindowShownInSession = false;

		constructor()
		{
			// One record per device of the last answer: { timestampToOpenAt, userId, portal, hasErrorCode, writtenAt,
			// boundAt }. A return trusts the timer only when it was written today and lies within its bound.
			this.storage = new StorageCache('timeman', 'workdayIntent');

			this.lastPeriodKey = null;
			this.lastRetryIntervalSeconds = 3600;

			this.isComponentOpen = false;
			this.sessionHasTargetAction = false;
			this.isLastRolloutUnknown = false;
			this.isBoxLoadPending = false;
			// The server of the box allowed the show, and the show failed: until the show, the next answer
			// of the server or the restart, a silence of the server is a failure of a due check.
			this.isShowAllowed = false;

			this.#checkLog = new CheckLog({
				// The timer of another account counts as due, as in the check by time.
				getTimerAt: () => (this.#isReadyToOpenByTime() ? 0 : this.storage.get().timestampToOpenAt),
				getWaitUntil: () => this.#wait.until,
			});

			this.#subscribeToBoxEvents();
			this.#subscribeToOpenEvents();
			this.#subscribeToSessionWindows();

			void this.#tryToOpenComponent(true, CheckLog.TRIGGER.LAUNCH);
		}

		#subscribeToBoxEvents()
		{
			BX.addCustomEvent('workday-intent-box.onViewRemoved', () => {
				const wasOpen = this.isComponentOpen;

				this.isComponentOpen = false;

				if (wasOpen && !this.sessionHasTargetAction)
				{
					void this.#registerOutcome('dismiss');
				}

				BX.postComponentEvent('BackgroundUIManager::onCloseActiveComponent', [BOX_FAMILY.V3.componentName]);
			});
			BX.addCustomEvent('workday-intent-box.onChatOpen', ({ dialogId }) => {
				void DialogOpener.open({ dialogId });
			});
			// The EVENT-01 payload { intentId } is intentionally ignored here:
			// the outcome is the same for every intent — targetAction.
			BX.addCustomEvent('workday-intent-box.onTargetAction', () => {
				this.sessionHasTargetAction = true;

				void this.#registerOutcome('targetAction');
			});
		}

		#subscribeToSessionWindows()
		{
			BX.addCustomEvent(TOOL_USAGE_BANNER_SHOWN_EVENT, () => {
				this.#isWindowShownInSession = true;
			});
		}

		#subscribeToOpenEvents()
		{
			const events = [
				'onTabsSelected',

				'DetailCard::onClose_Global',
				'livefeed.postform::onClose',
				'calendar.event:onClosed',
				'tasks.view-new:onClosed',
				'tasks.create-new:onClosedAfterSave',

				'callList:onTabSelected',
				'mail.message-grid:onTabSelected',
				'sign.grid:onTabSelected',
				'stream.tabs:onTabSelected',
				'crm.tabs:onTabSelected',
				'disk.tabs:onTabSelected',
				'catalog.store.document.list:onTabSelected',
				'tasks.tabs:onTabSelected',
				'stafftrack.check-in-v2.tabs:onTabSelected',
			];
			// Wrapper ignores the event payload so it is not passed as the `force` argument.
			const handler = () => {
				void this.#tryToOpenComponent(false, CheckLog.TRIGGER.NAVIGATION);
			};

			events.forEach((event) => BX.addCustomEvent(event, handler));

			// A return passes the lock, unless a check waits in the queue of the slot; without a wait it waits for
			// the timer only while the timer can be trusted.
			// iOS sends both events on an ordinary return, and only onAppActiveBefore on the first activation
			// of a process that went to the background before it.
			const returnHandler = () => {
				void this.#tryToOpenComponent(true, CheckLog.TRIGGER.FOREGROUND);
			};
			BX.addCustomEvent('onAppActiveBefore', returnHandler);
			BX.addCustomEvent('onAppActive', returnHandler);

			BX.addCustomEvent('Comments.UploadQueue::setItem', (data) => {
				if (data.formId === 'bitrix:socialnetwork.blog.post.comment')
				{
					handler();
				}
			});

			void requireLazy('im:messenger/api/event-handler', false)
				.then(({ navigationHandler, dialogHandler }) => {
					navigationHandler.onTabChanged(() => handler());
					dialogHandler.onClosed(() => handler());
				})
			;
		}

		/**
		 * The early exits are not checks and write nothing; a check ends in one record, and a check broken
		 * by an unexpected error ends in the console instead. Every trigger first ends a check of the queue past its
		 * wait, which writes the record of that check.
		 *
		 * @param {boolean} force past the lock; the launch passes the timer, a return only an untrusted one (#isHeld)
		 * @param {string} trigger CheckLog.TRIGGER
		 */
		async #tryToOpenComponent(force, trigger)
		{
			this.#endLostQueueWaits();
			if (trigger === CheckLog.TRIGGER.FOREGROUND)
			{
				this.#rewatchQueueWaits();
			}

			if (this.#lockHolders.size > 0 && !force)
			{
				return;
			}

			if (trigger === CheckLog.TRIGGER.FOREGROUND && this.#checksBeforeSlot.size > 0)
			{
				this.#checksBeforeSlot.forEach((owner) => this.#checksOwingReturn.add(owner));

				return;
			}

			// The box waits in the queue with the data of its check: a return would only ask the server again and find
			// the place in the queue taken, or take away the slot the queue has given to the check.
			if (trigger === CheckLog.TRIGGER.FOREGROUND && this.#hasCheckWaitingInQueue())
			{
				return;
			}

			if (this.#isHeld(force, trigger))
			{
				return;
			}

			const check = this.#checkLog.startCheck(trigger);
			this.#isShowSkippedInBackground = false;
			this.#lockHolders.add(check);
			if (trigger !== CheckLog.TRIGGER.NAVIGATION)
			{
				this.#checksBeforeSlot.add(check);
			}

			try
			{
				await this.#runCheck(check);
			}
			catch (error)
			{
				this.#endOnError(check, error);
			}
			finally
			{
				this.#checksBeforeSlot.delete(check);
				this.#checksOwingReturn.delete(check);
			}
		}

		/**
		 * @param {WorkdayIntentCheck} check
		 */
		async #runCheck(check)
		{
			// The flag is final for the navigation, so the server is not asked: the skip leaves the timer as it is,
			// and the next navigation would ask again.
			if (this.#isNavigationHeldByShownWindow(check))
			{
				this.#skipOnShownInSession(check);

				return;
			}

			// The box that did not load is loaded first: until it loads, its data would be thrown away again.
			if (this.isBoxLoadPending)
			{
				if (!await this.#loadBoxFamily(BOX_FAMILY.V3))
				{
					this.#skipOnBoxNotLoaded(check);

					return;
				}

				this.isBoxLoadPending = false;
			}

			// After an unknown verdict the verdict goes first, so the server does not build the data of a box
			// that would be skipped again. A verdict asked here is not asked again for the show.
			let family = null;
			if (this.isLastRolloutUnknown)
			{
				family = await this.#resolveBoxFamily();
				if (family === null)
				{
					this.#skipShowOnUnknownRollout(check);

					return;
				}
			}

			const { data, errors } = await this.#requestWorkdayIntentBoxData();
			if (data?.canOpen)
			{
				// A show advances the timer only in #openComponent (the real show) and #registerShow (backend
				// reschedule). Here we just remember the schedule and the answer without an error code: if the show
				// is cancelled (app backgrounded, screen left), timestampToOpenAt stays "ready" and the retry
				// happens on the next trigger.
				this.#rememberSchedule(data.schedule);
				this.#markAnsweredWithoutErrorCode();

				family ??= await this.#resolveBoxFamily();
				if (family === null)
				{
					this.#skipShowOnUnknownRollout(check);

					return;
				}

				if (family === false)
				{
					this.#skipShowWithoutNewCheckIn(check, data.schedule);

					return;
				}

				// The flag may have been set while the answer was on its way.
				if (this.#isNavigationHeldByShownWindow(check))
				{
					this.#skipOnShownInSession(check);

					return;
				}

				if (this.#isAppInBackground())
				{
					this.#skipShowInBackground(check);

					return;
				}

				if (this.#isWithinShowWindow(data.schedule))
				{
					this.#skipShowAlreadyShown(check);

					return;
				}

				// The answer ends the wait and the permission of an earlier show. The pauses start anew only when
				// the check ends without a failure: a box that does not load is the next failure in a row.
				this.#wait.end();
				this.isShowAllowed = false;
				this.#lastAllowedCheck = check;
				this.#requestSlot(data, family, check);

				return;
			}

			this.#skipOnAnswer(check, data, errors);
		}

		/**
		 * After a failure the wait alone holds the triggers, whatever the timer says. Without a wait
		 * a navigation waits for the timer, and a return waits for the timer it can trust, unless the show
		 * was skipped in the background since the last check.
		 *
		 * @param {boolean} force
		 * @param {string} trigger CheckLog.TRIGGER
		 * @return {boolean}
		 */
		#isHeld(force, trigger)
		{
			if (this.#wait.until > 0)
			{
				return this.#wait.holds(trigger, Date.now());
			}

			if (trigger === CheckLog.TRIGGER.FOREGROUND)
			{
				return !this.#isShowSkippedInBackground && this.#isTimerTrusted() && !this.#isReadyToOpenByTime();
			}

			return !force && !this.#isReadyToOpenByTime();
		}

		/**
		 * A timer of the account written today, not later than now (the clock did not go back), and not later than
		 * the bound kept with it. A record without the mark or the bound is not trusted until the next write.
		 *
		 * @return {boolean}
		 */
		#isTimerTrusted()
		{
			const record = this.storage.get();
			if (this.#isRecordOfAnotherAccount(record))
			{
				return false;
			}

			const { timestampToOpenAt, writtenAt, boundAt } = record;
			if (!Number.isFinite(writtenAt) || !Number.isFinite(boundAt) || !Number.isFinite(timestampToOpenAt))
			{
				return false;
			}

			return writtenAt >= this.#startOfCurrentLocalDayMs()
				&& writtenAt <= Date.now()
				&& timestampToOpenAt <= boundAt
			;
		}

		// Unknown verdict: the show the server allowed failed, and the next check asks the verdict first.
		#skipShowOnUnknownRollout(check)
		{
			this.isShowAllowed = true;
			this.#skipOnFailure(check, WAIT_KIND.PAUSE, (failed) => this.#checkLog.recordRolloutUnknown(failed));
		}

		// The box the server allowed did not load: the next check loads it first.
		#skipOnBoxNotLoaded(check)
		{
			this.isBoxLoadPending = true;
			this.isShowAllowed = true;
			this.#skipOnFailure(check, WAIT_KIND.PAUSE, (failed) => this.#checkLog.recordLayoutNotLoaded(failed));
		}

		/**
		 * A failure of the network leaves the timer as the last answer set it: the wait holds the next checks.
		 *
		 * @param {WorkdayIntentCheck} check
		 * @param {string} kind WAIT_KIND
		 * @param {function(WorkdayIntentCheck): void} record writes the skip of the check
		 */
		#skipOnFailure(check, kind, record)
		{
			this.#wait.fail(kind, Date.now());
			this.#lastAllowedCheck = null;
			this.#lockHolders.delete(check);
			record(check);
			this.#repeatReturnOwedBy(check);
		}

		// The return left to a check that has failed before the slot is a return after the failure.
		#repeatReturnOwedBy(check)
		{
			if (!this.#checksOwingReturn.delete(check))
			{
				return;
			}

			this.#checksBeforeSlot.delete(check);
			void this.#tryToOpenComponent(true, CheckLog.TRIGGER.FOREGROUND);
		}

		// A check without a failure of the network: the pauses start anew, and the permission of the show is over.
		#forgetFailures()
		{
			this.#wait.reset();
			this.isShowAllowed = false;
		}

		// An unexpected error is no failure of the network: the check gives back its own hold and leaves the count
		// of the failures as it was.
		#endOnError(check, error)
		{
			this.#lockHolders.delete(check);
			console.error(error);
		}

		#isNavigationHeldByShownWindow(check)
		{
			return this.#isWindowShownInSession && check.trigger === CheckLog.TRIGGER.NAVIGATION;
		}

		// A window has been shown in the session: the navigation leaves the timer, the counters and the wait as they are.
		#skipOnShownInSession(check)
		{
			this.#checkLog.recordShownInSession(check);
			this.#lockHolders.delete(check);
		}

		// No box without the new check-in: the next check goes by the schedule of the answer, as after a refusal.
		#skipShowWithoutNewCheckIn(check, schedule)
		{
			this.#forgetFailures();
			this.#planNextAttempt(schedule);
			this.#checkLog.recordNewCheckInDisabled(check);
			this.#lockHolders.delete(check);
		}

		// A box opened in the background is shown to no one, while the server would count the show. No failure
		// either: the deadline stays, and the return of the app to the screen checks at once.
		#skipShowInBackground(check)
		{
			this.#isShowSkippedInBackground = true;
			this.#forgetFailures();
			this.#checkLog.recordAppInBackground(check);
			this.#lockHolders.delete(check);
		}

		// A build of the app without the flag opens the box as before.
		#isAppInBackground()
		{
			return Application.isBackground?.() === true;
		}

		// The box of the period has been shown on the screen: no failure either, and the deadline stays.
		#skipShowAlreadyShown(check)
		{
			this.#forgetFailures();
			this.#checkLog.recordAlreadyShown(check);
			this.#lockHolders.delete(check);
		}

		#isWithinShowWindow(schedule)
		{
			const periodKey = schedule?.periodKey ?? this.lastPeriodKey;

			return periodKey === this.#shownPeriodKey && Date.now() < this.#showWindowEndsAt;
		}

		/**
		 * @param {?object} [schedule] of the answer that opened the box; the last known one without it
		 */
		#rememberShow(schedule)
		{
			const { periodKey, retryIntervalSeconds } = schedule ?? {
				periodKey: this.lastPeriodKey,
				retryIntervalSeconds: this.lastRetryIntervalSeconds,
			};

			this.#shownPeriodKey = periodKey;
			this.#showWindowEndsAt = Date.now() + retryIntervalSeconds * 1000;
		}

		/**
		 * The answer does not open the box: the server refused it or answered with an error code, or it did not
		 * answer at all.
		 *
		 * @param {WorkdayIntentCheck} check
		 * @param {?WorkdayIntentBoxData} data
		 * @param {Array<{ code?: string|number }>} errors
		 */
		#skipOnAnswer(check, data, errors)
		{
			if (!data && errors.every((error) => error?.code === NETWORK_ERROR_CODE))
			{
				const kind = resolveSilenceKind({
					record: this.storage.get(),
					userId: env.userId,
					portal: currentDomain,
					now: Date.now(),
					isShowAllowed: this.isShowAllowed,
				});
				this.#skipOnFailure(check, kind, (failed) => this.#checkLog.recordRequestFailed(failed, errors));

				return;
			}

			this.#forgetFailures();
			if (data)
			{
				this.#planNextAttempt(data.schedule, false);
				this.#checkLog.recordServerSkip(check, data);
			}
			else
			{
				this.#planNextAttempt(undefined, true);
				this.#checkLog.recordRequestFailed(check, errors);
			}

			this.#lockHolders.delete(check);
		}

		#requestSlot(data, family, check)
		{
			this.#checksBeforeSlot.delete(check);
			this.#checksOwingReturn.delete(check);

			// Defensive (Android lifecycle): a previously scheduled open can latch BackgroundUIManager
			// (currentComponent set, openCallback never fired because JS timers were suspended while the
			// app was backgrounded during the debounce). A latched slot with an equal priority blocks every
			// new open. Release our own stuck slot by its name before retrying; guarded so we never cancel
			// another feature's pending component.
			if (
				!this.isComponentOpen
				&& this.#isOwnComponent(BackgroundUIManager.currentComponent?.componentName)
				&& !BackgroundUIManager.isComponentOpened
			)
			{
				BackgroundUIManager.onCloseActiveComponent(BOX_FAMILY.V3.componentName);
			}

			const openCallback = () => {
				void this.#openComponent(data, family, check, openCallback)
					.catch((error) => this.#endOnError(check, error))
				;
			};

			// The server of the box has answered the check: a slot that is busy or lost ends it without a failure,
			// unless a later check has been allowed the show or has failed by the time the slot is lost. The slot the
			// queue gave to the check and the manager has not opened is given back: left latched, it would keep the
			// other components out until the next check of the box.
			const onSlotLost = () => {
				this.#lockHolders.delete(check);
				this.#queueWaits.delete(check);
				if (check.isQueueGivenUp)
				{
					this.#leaveQueue(openCallback);
				}

				if (check.isQueued && !check.isOpenStarted)
				{
					this.#releaseOwnSlot(openCallback);
				}

				if (this.#lastAllowedCheck === check)
				{
					this.#forgetFailures();
				}
			};
			// A busy slot puts the check in the queue of the manager, where it waits for the slot for a while;
			// an older manager has no queue and drops the call.
			BackgroundUIManager.openComponent(family.componentName, openCallback, 10000, undefined, {
				enqueueIfBusy: true,
			});
			if (!this.#checkLog.watchSlot(check, openCallback, onSlotLost))
			{
				this.#forgetFailures();
			}

			// A check in the queue holds the lock until its open starts or it ends: a navigation meanwhile would only
			// ask the server again and find the slot busy, or take away the slot the queue has given to the check.
			if (check.isQueued)
			{
				this.#queueWaits.set(check, { openCallback, onSlotLost });

				return;
			}

			setTimeout(() => {
				this.#lockHolders.delete(check);
			}, 3000);
		}

		/**
		 * @return {Promise<?object|false>} the v3 box, false when there is no box, null when the verdict is unknown
		 */
		async #resolveBoxFamily()
		{
			const family = await this.#readBoxFamily();
			this.isLastRolloutUnknown = family === null;

			return family;
		}

		/**
		 * The verdict of the new check-in picks the v3 box or none, and anything else is unknown. An older
		 * stafftrackmobile has no such verdict: there the verdict of the rollout of the check-in v3 picks the box
		 * the same way, an unknown rollout failing the check as an unknown verdict does. Older still, the rollout is
		 * a boolean alone, false for an unknown rollout as well: the v3 box or none.
		 *
		 * @return {Promise<?object|false>}
		 */
		async #readBoxFamily()
		{
			if (!Feature)
			{
				return false;
			}

			if (Feature.getNewCheckInVerdict || Feature.getCheckInRolloutVerdict)
			{
				const verdict = Feature.getNewCheckInVerdict
					? await Feature.getNewCheckInVerdict()
					: await Feature.getCheckInRolloutVerdict()
				;
				if (verdict === 'enabled')
				{
					return BOX_FAMILY.V3;
				}

				return verdict === 'disabled' ? false : null;
			}

			return (await Feature.isCheckInRolloutEnabled()) === true ? BOX_FAMILY.V3 : false;
		}

		#isOwnComponent(componentName)
		{
			return Object.values(BOX_FAMILY).some((family) => family.componentName === componentName);
		}

		// The manager holds its only slot after the open until it is released: a box that did not load or is skipped
		// in the background, and a check of the queue that ends without the open, give back the slot of their check by
		// its name, and leave the slot a later check of the box or another component has taken since.
		#releaseOwnSlot(openCallback)
		{
			if (BackgroundUIManager.currentComponent?.openCallback === openCallback && !this.isComponentOpen)
			{
				BackgroundUIManager.onCloseActiveComponent(BOX_FAMILY.V3.componentName);
			}
		}

		// A check in the queue holds the lock until its open starts or it ends, and its looks at the queue end it
		// by queueWaitEndsAt. A trigger past it has ended the check already (#endLostQueueWaits).
		#hasCheckWaitingInQueue()
		{
			const now = Date.now();

			return [...this.#lockHolders].some((check) => now < check.queueWaitEndsAt);
		}

		// A check waiting in the queue past its queueWaitEndsAt has lost its timers in the background (Android) or gets
		// them late (iOS): any trigger ends it as its last look would, and onSlotLost gives back its lock and its place
		// in the queue or the slot latched for it; its late looks touch neither the slot nor the queue.
		#endLostQueueWaits()
		{
			const now = Date.now();
			this.#queueWaits.forEach(({ openCallback, onSlotLost }, check) => {
				if (now >= check.queueWaitEndsAt)
				{
					this.#checkLog.endQueueWait(check, openCallback, onSlotLost);
				}
			});
		}

		// The app comes back from the background, where the timers of the checks waiting in the queue may have been
		// lost: their looks at the queue are set anew for what is left of the wait.
		#rewatchQueueWaits()
		{
			this.#queueWaits.forEach(({ openCallback, onSlotLost }, check) => {
				this.#checkLog.rewatchQueue(check, openCallback, onSlotLost);
			});
		}

		// A check that gives up its place takes its call out of the queue, and its data, maybe old by then, are not
		// shown: left there, the call would take the slot only to give it back, holding it for the debounce of the
		// manager and freeing it without the event the components of the other contexts wait for. The place another
		// component has taken stays with it.
		#leaveQueue(openCallback)
		{
			if (BackgroundUIManager.pendingComponent?.openCallback === openCallback)
			{
				BackgroundUIManager.pendingComponent = null;
			}
		}

		async #openComponent(data, family, check, openCallback)
		{
			this.#checkLog.markOpenStarted(check);
			if (check.isQueued)
			{
				this.#lockHolders.delete(check);
				this.#queueWaits.delete(check);
			}

			if (this.isComponentOpen)
			{
				this.#forgetFailures();
				this.#setToOpenInMinutes(this.lastRetryIntervalSeconds / 60);
				this.#checkLog.recordAlreadyOpen(check);

				return;
			}

			const WorkdayIntentBox = await this.#loadBoxFamily(family);
			if (!WorkdayIntentBox)
			{
				this.#releaseOwnSlot(openCallback);
				this.#skipOnBoxNotLoaded(check);

				return;
			}

			// The app may have gone to the background during the debounce of the manager or the load. The slot is given
			// back only after the load: the manager marks the box opened once its callback returns, and a slot given
			// back within the callback would keep the box from opening in this context.
			if (this.#isAppInBackground())
			{
				this.#releaseOwnSlot(openCallback);
				this.#skipShowInBackground(check);

				return;
			}

			this.#forgetFailures();
			this.#setToOpenInMinutes(this.lastRetryIntervalSeconds / 60);

			this.isComponentOpen = true;
			this.sessionHasTargetAction = false;
			this.#rememberShow(data.schedule);

			ComponentHelper.openLayout(
				{
					name: family.componentName,
					object: 'layout',
					canOpenInDefault: true,
					componentParams: {
						intentList: data.intentList,
						shifts: data.shifts,
						preselectedIntentId: data.preselectedIntentId,
						chatIdWithAiAdvice: data.chatIdWithAiAdvice,
						isDayStartCheckInEnabled: data.isDayStartCheckInEnabled,
					},
					widgetParams: WorkdayIntentBox.getWidgetParams(data),
				},
				PageManager,
			);
			this.#isWindowShownInSession = true;

			this.#checkLog.recordShown(check, family, family);
			void this.#registerShow();
		}

		/**
		 * @param {object} family descriptor the verdict picked
		 * @return {Promise<?object>} the box, null when it does not load
		 */
		async #loadBoxFamily(family)
		{
			const { WorkdayIntentBox } = await requireLazy(family.layoutExtension, false) ?? {};

			return WorkdayIntentBox ?? null;
		}

		async #registerShow()
		{
			const periodKey = this.lastPeriodKey;
			if (!periodKey)
			{
				return;
			}

			const response = await this.#registerShowApi(periodKey);
			if (response === null)
			{
				this.#setToOpenInMinutes(this.lastRetryIntervalSeconds / 60);

				return;
			}

			const errors = response.errors ?? [];
			const isPeriodMismatchOrLimit = errors.some(
				(error) => error?.code === 'period_mismatch_or_limit',
			);
			if (isPeriodMismatchOrLimit)
			{
				const data = await this.#getWorkdayIntentBoxData();
				this.#planNextAttempt(data ? data.schedule : undefined);

				return;
			}

			this.#planNextAttempt(response.data?.schedule);
		}

		async #registerOutcome(outcome)
		{
			const periodKey = this.lastPeriodKey;
			if (!periodKey)
			{
				return;
			}

			const response = await this.#registerOutcomeApi(periodKey, outcome);
			if (response === null)
			{
				this.#setToOpenInMinutes(this.lastRetryIntervalSeconds / 60);

				return;
			}

			const errors = response.errors ?? [];
			const isPeriodMismatchOrLimit = errors.some(
				(error) => error?.code === 'period_mismatch_or_limit',
			);
			if (isPeriodMismatchOrLimit)
			{
				const data = await this.#getWorkdayIntentBoxData();
				this.#planNextAttempt(data ? data.schedule : undefined);

				return;
			}

			this.#planNextAttempt(response.data?.schedule);
		}

		#rememberSchedule(schedule)
		{
			if (schedule)
			{
				this.lastPeriodKey = schedule.periodKey;
				this.lastRetryIntervalSeconds = schedule.retryIntervalSeconds;
			}
		}

		// The answer allowed the show: the deadline of the account stays, a record of another account gives way
		// to the account with the deadline of now.
		// The record of the account keeps the mark and the bound of its timer as they are.
		#markAnsweredWithoutErrorCode()
		{
			const record = this.storage.get();
			if (this.#isRecordOfAnotherAccount(record))
			{
				this.#setTimestampToOpenAt(Date.now(), false);

				return;
			}

			this.storage.set({
				...this.#toRecord(record.timestampToOpenAt, false),
				writtenAt: record.writtenAt,
				boundAt: record.boundAt,
			});
		}

		/**
		 * @param {?object} [schedule] of the answer: null waits for the next day, undefined ten minutes
		 * @param {boolean} [hasErrorCode] the answer came with an error code; the mark of the record by default
		 */
		#planNextAttempt(schedule, hasErrorCode)
		{
			const now = Date.now();
			const nowSec = Math.floor(now / 1000);

			// An undefined schedule repeats the attempt in ten minutes.
			let openAtMs = now + 10 * 60 * 1000;
			// A timer counted from now is its own bound.
			let isCountedFromNow = true;
			if (schedule === null)
			{
				openAtMs = this.#startOfNextLocalDayMs();
				isCountedFromNow = false;
			}
			else if (schedule !== undefined)
			{
				const s = schedule;

				this.lastPeriodKey = s.periodKey;
				this.lastRetryIntervalSeconds = s.retryIntervalSeconds;

				isCountedFromNow = false;
				if (s.targetStartTimestamp === 0)
				{
					openAtMs = this.#startOfNextLocalDayMs();
				}
				else if (
					s.suppressedUntilTimestamp > nowSec
					|| s.hasTargetAction
					|| s.showCount >= s.maxShows
					|| s.dismissCount >= s.maxDismisses
				)
				{
					openAtMs = Math.max(s.suppressedUntilTimestamp, s.periodEndTimestamp) * 1000;
				}
				else if (nowSec < s.targetStartTimestamp)
				{
					openAtMs = s.targetStartTimestamp * 1000;
				}
				else
				{
					openAtMs = now + s.retryIntervalSeconds * 1000;
					isCountedFromNow = true;
				}
			}

			const boundAt = Math.max(this.#scheduleBoundMs(schedule), isCountedFromNow ? openAtMs : 0);
			this.#setTimestampToOpenAt(openAtMs, hasErrorCode, boundAt);
		}

		/**
		 * The latest moment of the answer a timer may lie at: the start of the next local day or a later moment
		 * of the schedule.
		 *
		 * @param {?object} [schedule]
		 * @return {number}
		 */
		#scheduleBoundMs(schedule)
		{
			const scheduleSec = Math.max(
				Number(schedule?.periodEndTimestamp) || 0,
				Number(schedule?.suppressedUntilTimestamp) || 0,
				Number(schedule?.targetStartTimestamp) || 0,
			);

			return Math.max(this.#startOfNextLocalDayMs(), scheduleSec * 1000);
		}

		#startOfCurrentLocalDayMs()
		{
			const today = new Date();
			today.setHours(0, 0, 0, 0);

			return today.getTime();
		}

		#startOfNextLocalDayMs()
		{
			const tomorrow = new Date();
			tomorrow.setDate(tomorrow.getDate() + 1);
			tomorrow.setHours(0, 0, 0, 0);

			return tomorrow.getTime();
		}

		#setToOpenInMinutes(minutes)
		{
			const openAtMs = Date.now() + minutes * 60 * 1000;

			this.#setTimestampToOpenAt(openAtMs, undefined, Math.max(this.#startOfNextLocalDayMs(), openAtMs));
		}

		/**
		 * Every write marks the record with the moment of the write and the bound of the timer.
		 *
		 * @param {number} timestampMs
		 * @param {boolean} [hasErrorCode] the last answer came with an error code; the mark of the record by default
		 * @param {number} [boundAt] the latest moment the timer may lie at; the start of the next local day by default
		 */
		#setTimestampToOpenAt(
			timestampMs,
			hasErrorCode = this.storage.get().hasErrorCode,
			boundAt = this.#startOfNextLocalDayMs(),
		)
		{
			this.storage.set({
				...this.#toRecord(timestampMs, hasErrorCode),
				writtenAt: Date.now(),
				boundAt,
			});
		}

		#toRecord(timestampMs, hasErrorCode)
		{
			return {
				timestampToOpenAt: timestampMs,
				userId: env.userId,
				portal: currentDomain,
				hasErrorCode,
			};
		}

		#isReadyToOpenByTime()
		{
			const record = this.storage.get();
			// The stored timer belongs to another account (storage is not per-user on all platforms),
			// so treat it as ready and let a fresh getData decide.
			if (this.#isRecordOfAnotherAccount(record))
			{
				return true;
			}

			return record.timestampToOpenAt <= Date.now();
		}

		// The same user ID on another portal is another account, and so is a timer saved without the portal.
		#isRecordOfAnotherAccount({ userId, portal })
		{
			return String(userId) !== String(env.userId) || portal !== currentDomain;
		}

		async #getWorkdayIntentBoxData()
		{
			const { data } = await this.#requestWorkdayIntentBoxData();

			return data;
		}

		/**
		 * A request that never reached the server calls no handler and rejects the call instead:
		 * it ends as a failed answer without errors. A request past its deadline ends as a broken one,
		 * and whatever comes of it later is not taken.
		 *
		 * @return {Promise<{ data: ?WorkdayIntentBoxData, errors: Array<{ code?: string|number }> }>}
		 */
		#requestWorkdayIntentBoxData()
		{
			return new Promise((resolve) => {
				void new RunActionExecutor('timemanmobile.WorkdayIntent.getWorkdayIntentBoxData')
					.setHandler((response) => {
						if (response?.status === 'success')
						{
							resolve({ data: response.data, errors: [] });

							return;
						}

						resolve({ data: null, errors: response?.errors ?? [] });
					})
					.setTimeoutHandler(BOX_DATA_REQUEST_TIMEOUT_MS, () => {
						resolve({ data: null, errors: [{ code: NETWORK_ERROR_CODE }] });
					})
					.call()
					.catch((error) => {
						console.error(error);
						resolve({ data: null, errors: [] });
					})
				;
			});
		}

		#registerShowApi(periodKey)
		{
			return new Promise((resolve) => {
				void new RunActionExecutor('timemanmobile.WorkdayIntent.registerShow', { periodKey })
					.setHandler((response) => {
						if (!response)
						{
							resolve(null);

							return;
						}

						resolve({
							data: response.data,
							errors: response.data?.errors ?? response.errors ?? [],
						});
					})
					.call()
				;
			});
		}

		#registerOutcomeApi(periodKey, outcome)
		{
			return new Promise((resolve) => {
				void new RunActionExecutor('timemanmobile.WorkdayIntent.registerOutcome', { periodKey, outcome })
					.setHandler((response) => {
						if (!response)
						{
							resolve(null);

							return;
						}

						resolve({
							data: response.data,
							errors: response.data?.errors ?? response.errors ?? [],
						});
					})
					.call()
				;
			});
		}
	}

	module.exports = { WorkdayIntent };
});
