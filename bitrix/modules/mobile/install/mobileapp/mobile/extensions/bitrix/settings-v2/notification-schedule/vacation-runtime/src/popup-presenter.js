/**
 * @module settings-v2/notification-schedule/vacation-runtime/src/popup-presenter
 */
jn.define('settings-v2/notification-schedule/vacation-runtime/src/popup-presenter', (require, exports, module) => {
	const { guid } = require('utils/guid');
	const POPUP_EVENT = 'PushScheduleVacationPopup';
	const REQUEST_KEY = 'activeRequest';

	class VacationPopupPresenter
	{
		/** @param {VacationPopupPresenterOptions} options */
		constructor({ rootContext, scope, claim, store, events = BX, requestId = guid() })
		{
			this.events = events;
			this.store = store;
			this.requestId = requestId;
			this.scopeKey = scope.key;
			this.closed = false;
			this.readyReceived = false;
			this.showRequested = false;
			this.ready = new Promise((resolve, reject) => {
				this.resolveReady = resolve;
				this.rejectReady = reject;
			});
			this.shown = new Promise((resolve, reject) => {
				this.resolveShown = resolve;
				this.rejectShown = reject;
			});
			// A close can arrive before the coordinator starts awaiting either stage.
			void this.ready.catch(() => {});
			void this.shown.catch(() => {});
			this.onEvent = this.onEvent.bind(this);
			this.events.addCustomEvent(POPUP_EVENT, this.onEvent);
			this.registration = Promise.resolve().then(() => this.store.set(REQUEST_KEY, this.requestId));
			this.timeout = setTimeout(() => this.close(), 60_000);
			void this.open(rootContext, scope, claim);
		}

		async open(rootContext, scope, claim)
		{
			try
			{
				await this.registration;
				if (this.closed)
				{
					return;
				}
				await rootContext.openComponent('JSStackComponent', {
					componentCode: this.requestId,
					scriptPath: '/mobileapp/jn/notification-schedule.vacation-popup/',
					canOpenInDefault: true,
					params: { requestId: this.requestId, scopeKey: scope.key, dateTo: claim.dateTo },
					rootWidget: {
						name: 'layout',
						settings: {
							objectName: 'layout',
							titleParams: { type: 'dialog', testId: 'vacation-popup-navbar' },
							backdrop: { mediumPositionPercent: 66 },
						},
					},
				});
			}
			catch
			{
				this.close();
			}
		}

		onEvent(message)
		{
			if (this.closed || message?.requestId !== this.requestId || message?.scopeKey !== this.scopeKey)
			{
				return;
			}
			if (message.type === 'ready' && !this.readyReceived)
			{
				this.readyReceived = true;
				this.resolveReady();
			}
			else if (message.type === 'shown' && this.showRequested)
			{
				this.events.removeCustomEvent(POPUP_EVENT, this.onEvent);
				clearTimeout(this.timeout);
				this.resolveShown();
			}
			else if (message.type === 'failed' || message.type === 'closed')
			{
				this.close();
			}
		}

		show()
		{
			if (!this.closed && this.readyReceived && !this.showRequested)
			{
				this.showRequested = true;
				this.send('show');
			}

			return this.shown;
		}

		send(type)
		{
			this.events.postComponentEvent(POPUP_EVENT, [{
				type,
				requestId: this.requestId,
				scopeKey: this.scopeKey,
			}], this.requestId);
		}

		async close()
		{
			if (this.closed)
			{
				return;
			}
			this.closed = true;
			clearTimeout(this.timeout);
			this.events.removeCustomEvent(POPUP_EVENT, this.onEvent);
			this.rejectReady(new Error('Vacation popup closed'));
			this.rejectShown(new Error('Vacation popup closed'));
			this.send('close');
			try
			{
				await this.registration;
				if (this.store.getSync(REQUEST_KEY) === this.requestId)
				{
					await this.store.set(REQUEST_KEY, null);
				}
			}
			catch
			{
				// The request is already rejected; no show command can follow cancellation.
			}
		}
	}

	module.exports = { VacationPopupPresenter, POPUP_EVENT, REQUEST_KEY };
});
