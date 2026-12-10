(() => {
	const SITE_ID = BX.componentParameters.get('SITE_ID', 's1');
	const require = (ext) => jn.require(ext);
	const { qrauth } = require('qrauth/utils');
	const { setVoiceButton } = require('bitrix-gpt/button');
	const SINGLE_FEED = BX.componentParameters.get('SINGLE_FEED', false) === true;

	class StreamTabs
	{
		static get tabNames()
		{
			return {
				stream: 'stream',
				disk: 'disk',
				bp: 'bp',
				bp2: 'bp2',
				calendar: 'calendar',
				video: 'video',
			};
		}

		static get counterKeys()
		{
			return {
				livefeed: '**',
				bp: 'bp_tasks',
				bp2: 'bp_workflow',
			};
		}

		constructor(tabs)
		{
			this.tabs = tabs;
			this.singleFeed = SINGLE_FEED;
			this.singleFeedVisible = false;
			this.userId = parseInt(BX.componentParameters.get('USER_ID', 0), 10);
			this.pull = new Pull(this, this.userId);
			this.pauseTime = null;
			this.activationTime = null;
			this.postFabRequest = null;
			this.postFabShown = false;
			this.postFabRevision = 0;
			this.postFabDisposed = false;
			this.activeTabId = this.singleFeed ? StreamTabs.tabNames.stream : null;
			this.onPostFabRequest = (request) => this.acceptPostFabRequest(request);
			this.onPostFabTap = () => this.openPostForm();
			this.onRemoved = () => this.disposePostFab();
			this.onShown = () => {
				this.singleFeedVisible = true;
				BX.postComponentEvent('stream.tabs:onTabSelected', [{ tabId: StreamTabs.tabNames.stream, changed: false }]);
				if (!this.postFabShown)
				{
					void this.refreshPostFab();
				}
			};
			this.onHidden = () => {
				this.singleFeedVisible = false;
				this.postFabRevision++;
			};

			BX.onViewLoaded(() => {
				this.bindEvents();
				this.updateCounters();
				if (this.singleFeed)
				{
					setVoiceButton(this.tabs, true, () => ({ module: 'socialnetwork', screen: 'stream' }));
					this.onShown();
				}
			});
		}

		bindEvents()
		{
			BX.addCustomEvent('onAppActive', () => this.onAppActive());
			BX.addCustomEvent('onAppPaused', () => this.onAppPaused());

			if (this.singleFeed)
			{
				this.tabs.on('onViewShown', this.onShown);
				this.tabs.on('onViewHidden', this.onHidden);
			}
			else
			{
				this.tabs.on('onTabSelected', (tab, changed) => this.onTabSelected(tab, changed));
			}
			this.tabs.on('floatingButtonTap', this.onPostFabTap);
			this.tabs.on('onViewRemoved', this.onRemoved);
			BX.addCustomEvent('stream.tabs:postFabRequest', this.onPostFabRequest);
			BX.postWebEvent('stream.tabs::postFabReady');

			BX.addCustomEvent('onStreamTabsCalendarEventAddButtonPushed', () => {
				PageManager.openPage({
					url: '/mobile/calendar/edit_event.php',
					modal: true,
					data: {
						modal: 'Y',
					},
				});
			});

			BX.addCustomEvent('onUpdateUserCounters', (data) => this.onUpdateUserCounter(data));
			BX.addCustomEvent('onTabLoaded', this.hideProgress.bind(this));

			this.pull.subscribe();
		}

		onAppPaused()
		{
			this.pauseTime = new Date();

			this.pull.setCanExecute(false);
			this.pull.clear();
		}

		onAppActive()
		{
			this.activationTime = new Date();

			if (this.pauseTime)
			{
				const timePassed = this.activationTime.getTime() - this.pauseTime.getTime();
				const minutesPassed = Math.abs(Math.round(timePassed / 60000));

				if (minutesPassed > 29)
				{
					this.updateCounters();

					this.pull.setCanExecute(true);
					this.pull.clear();
				}
				else
				{
					this.pull.setCanExecute(true);
					void this.pull.freeQueue();
				}
			}
		}

		onTabSelected(tab, changed)
		{
			const tabId = tab.id;
			this.activeTabId = tabId;

			BX.postComponentEvent('stream.tabs:onTabSelected', [{ tabId, changed }]);
			void this.refreshPostFab();

			if (tabId === StreamTabs.tabNames.calendar)
			{
				PageManager.openList({
					url: `/mobile/?mobile_action=calendar&user_id=${this.userId}`,
					table_id: 'calendar_list',
					table_settings: {
						showTitle: 'YES',
						name: BX.message('MOBILE_STREAM_TABS_CALENDAR_TITLE'),
						useTagsInSearch: 'NO',
						button: {
							type: 'plus',
							eventName: 'onStreamTabsCalendarEventAddButtonPushed',
						},
					},
				});
			}
			else if (tabId === StreamTabs.tabNames.bp)
			{
				this.showProgress();
				BX.postWebEvent('stream.tabs::onBPTabSelected');
			}
			else if (tabId === StreamTabs.tabNames.video)
			{
				qrauth.open({
					redirectUrl: BX.componentParameters.get('VIDEO_WEB_PATH', '/conference/'),
					showHint: true,
					title: BX.message('MOBILE_STREAM_TABS_VIDEO_TITLE'),
					analyticsSection: 'conference',
				});
			}
		}

		acceptPostFabRequest(request)
		{
			if (this.postFabDisposed || !request || typeof request.requestId !== 'string' || !request.requestId)
			{
				return;
			}
			const accepted = request.canAddPost === true
				&& request.rootList === true
				&& request.nativePostFabEnabled === true;
			if (!accepted && this.postFabRequest?.requestId !== request.requestId)
			{
				this.ackPostFab(request.requestId, false);

				return;
			}

			if (this.postFabRequest && this.postFabRequest.requestId !== request.requestId)
			{
				this.releasePostFab(this.postFabRequest.requestId);
			}

			this.postFabRequest = accepted
				? { requestId: request.requestId }
				: null;
			const update = this.refreshPostFab();
			if (!this.postFabRequest)
			{
				this.ackPostFab(request.requestId, false);
			}

			return update;
		}

		refreshPostFab()
		{
			const revision = ++this.postFabRevision;
			const requestId = this.postFabRequest?.requestId;
			const selected = (this.activeTabId ?? this.tabs.getCurrentItem?.()?.id) === StreamTabs.tabNames.stream;
			if (this.postFabDisposed || !requestId || !selected || (this.singleFeed && !this.singleFeedVisible) || typeof this.tabs.setFloatingButton !== 'function')
			{
				this.releasePostFab(requestId);

				return;
			}

			if (
				this.postFabDisposed
				|| (this.singleFeed && !this.singleFeedVisible)
				|| revision !== this.postFabRevision
				|| this.postFabRequest?.requestId !== requestId
				|| (this.activeTabId ?? this.tabs.getCurrentItem?.()?.id) !== StreamTabs.tabNames.stream
			)
			{
				return;
			}

			try
			{
				this.tabs.setFloatingButton({ icon: 'edit', type: 'common' });
				this.postFabShown = true;
				this.ackPostFab(requestId, true);
			}
			catch (error)
			{
				this.releasePostFab(requestId);
			}
		}

		releasePostFab(requestId = this.postFabRequest?.requestId)
		{
			if (this.postFabShown && typeof this.tabs.setFloatingButton === 'function')
			{
				try
				{
					this.tabs.setFloatingButton({});
				}
				catch (error)
				{
					// The native owner may already have been removed.
				}
				finally
				{
					this.postFabShown = false;
				}
			}
			if (requestId)
			{
				this.ackPostFab(requestId, false);
			}
		}

		ackPostFab(requestId, accepted)
		{
			BX.postWebEvent('stream.tabs::postFabAck', { requestId, accepted });
		}

		openPostForm()
		{
			const requestId = this.postFabRequest?.requestId;
			if (this.postFabShown && (!this.singleFeed || this.singleFeedVisible) && requestId && (this.activeTabId ?? this.tabs.getCurrentItem?.()?.id) === StreamTabs.tabNames.stream)
			{
				BX.postWebEvent('stream.tabs::postFabTap', { requestId });
			}
		}

		disposePostFab()
		{
			this.postFabDisposed = true;
			this.postFabRevision++;
			this.releasePostFab();
			this.postFabRequest = null;
			BX.removeCustomEvent('stream.tabs:postFabRequest', this.onPostFabRequest);
			this.tabs.off('floatingButtonTap', this.onPostFabTap);
			this.tabs.off('onViewRemoved', this.onRemoved);
			if (this.singleFeed)
			{
				this.tabs.off('onViewShown', this.onShown);
				this.tabs.off('onViewHidden', this.onHidden);
			}
		}

		showProgress()
		{
			this.tabs.setTitle({
				useProgress: true,
			}, true);
		}

		hideProgress()
		{
			this.tabs.setTitle({
				useProgress: false,
			}, true);
		}

		updateCounters()
		{
			const cachedCounters = Application.sharedStorage().get('userCounters');
			if (cachedCounters)
			{
				try
				{
					const counters = JSON.parse(cachedCounters)[SITE_ID];
					if (counters)
					{
						this.processCounters(counters);
					}
				}
				catch (error)
				{
					console.error(error);
				}
			}
		}

		onUpdateUserCounter(data)
		{
			if (typeof data[SITE_ID] === 'undefined')
			{
				return;
			}

			this.processCounters(data[SITE_ID]);
		}

		processCounters(counters)
		{
			if (this.singleFeed)
			{
				return;
			}

			if (typeof counters[StreamTabs.counterKeys.livefeed] !== 'undefined')
			{
				this.updateLivefeedCounter(counters[StreamTabs.counterKeys.livefeed]);
			}

			if (typeof counters[StreamTabs.counterKeys.bp] !== 'undefined')
			{
				this.updateBPCounter(counters[StreamTabs.counterKeys.bp]);
			}

			if (typeof counters[StreamTabs.counterKeys.bp2] !== 'undefined')
			{
				this.updateBP2Counter(counters[StreamTabs.counterKeys.bp2]);
			}
			else if (typeof counters[StreamTabs.counterKeys.bp] !== 'undefined')
			{
				this.updateBP2Counter(counters[StreamTabs.counterKeys.bp]);
			}
		}

		updateLivefeedCounter(value)
		{
			this.tabs.updateItem(StreamTabs.tabNames.stream, {
				title: BX.message('MOBILE_STREAM_TABS_STREAM_TITLE2'),
				counter: Number(value),
				label: (value > 0 ? String(value) : ''),
			});
		}

		updateBPCounter(value)
		{
			this.tabs.updateItem(StreamTabs.tabNames.bp, {
				title: BX.message('MOBILE_STREAM_TABS_BP_TITLE'),
				counter: Number(value),
				label: (value > 0 ? String(value) : ''),
			});
		}

		updateBP2Counter(value)
		{
			this.tabs.updateItem(StreamTabs.tabNames.bp2, {
				title: BX.message('MOBILE_STREAM_TABS_BP_TITLE'),
				counter: Number(value),
				label: (value > 0 ? String(value) : ''),
			});
		}
	}

	class Pull
	{
		/**
		 * @param {StreamTabs} tabs
		 * @param {Integer} userId
		 */
		constructor(tabs, userId)
		{
			this.tabs = tabs;
			this.userId = userId;

			this.queue = new Set();
			this.canExecute = true;
		}

		getEventHandlers()
		{
			return {
				user_counter: {
					method: this.onUserCounter,
					context: this,
				},
			};
		}

		subscribe()
		{
			BX.PULL.subscribe({
				moduleId: 'main',
				callback: data => this.processPullEvent(data),
			});
		}

		processPullEvent(data)
		{
			if (this.canExecute)
			{
				void this.executePullEvent(data);
			}
			else
			{
				this.queue.add(data);
			}
		}

		executePullEvent(data)
		{
			return new Promise((resolve, reject) => {
				const has = Object.prototype.hasOwnProperty;
				const eventHandlers = this.getEventHandlers();
				const {command, params} = data;
				if (has.call(eventHandlers, command))
				{
					const {method, context} = eventHandlers[command];
					if (method)
					{
						method.apply(context, [params]).then(() => resolve(), () => reject()).catch(() => reject());
					}
				}
			});
		}

		freeQueue()
		{
			const commonCommands = [
				'user_counter',
			];
			this.queue = new Set([...this.queue].filter(event => commonCommands.includes(event.command)));

			const clearDuplicates = (result, event) => {
				if (
					typeof result[event.command] === 'undefined'
					|| event.extra.server_time_ago < result[event.command].extra.server_time_ago
				)
				{
					result[event.command] = event;
				}
				return result;
			};
			this.queue = new Set(Object.values([...this.queue].reduce(clearDuplicates, {})));

			const promises = [...this.queue].map(event => this.executePullEvent(event));
			return Promise.allSettled(promises);
		}

		clear()
		{
			this.queue.clear();
		}

		getCanExecute()
		{
			return this.canExecute;
		}

		setCanExecute(canExecute)
		{
			this.canExecute = canExecute;
		}

		onUserCounter(data)
		{
			return new Promise((resolve) => {
				if (typeof data[SITE_ID] === 'undefined')
				{
					resolve();

					return;
				}

				this.tabs.processCounters(data[SITE_ID]);

				resolve();
			});
		}
	}

	return new StreamTabs(tabs);
})();
