/**
 * @module settings-v2/notification-schedule/vacation-runtime/src/popup-screen
 */
jn.define('settings-v2/notification-schedule/vacation-runtime/src/popup-screen', (require, exports, module) => {
	const { POPUP_EVENT, REQUEST_KEY } = require('settings-v2/notification-schedule/vacation-runtime/src/popup-presenter');

	class VacationPopupScreen
	{
		/** @param {VacationPopupScreenOptions} options */
		constructor({ widget, params, events, loadPopup, getTitle, resolveScope, loadSettingsPage, store })
		{
			this.widget = widget;
			this.store = store;
			this.params = params;
			this.events = events;
			this.loadPopup = loadPopup;
			this.getTitle = getTitle;
			this.resolveScope = resolveScope;
			this.loadSettingsPage = loadSettingsPage;
			this.closed = false;
			this.showRequested = false;
			this.onEvent = this.onEvent.bind(this);
			this.onAppActive = this.onAppActive.bind(this);
		}

		async start()
		{
			this.events.addCustomEvent(POPUP_EVENT, this.onEvent);
			this.events.addCustomEvent('onAppActive', this.onAppActive);
			this.widget.setListener((eventName) => {
				if (eventName === 'onViewRemoved')
				{
					this.dispose();
				}
			});
			try
			{
				this.Popup = await this.loadPopup();
				if (!this.isCurrent() || typeof this.Popup !== 'function')
				{
					await this.close();

					return;
				}
				this.widget.setTitle({
					text: this.getTitle(),
					type: 'dialog',
					testId: 'vacation-popup-navbar',
				});
				this.send('ready');
			}
			catch
			{
				await this.close();
			}
		}

		isCurrent()
		{
			return !this.closed
				&& this.store.getSync(REQUEST_KEY) === this.params.requestId
				&& this.resolveScope()?.key === this.params.scopeKey;
		}

		onAppActive()
		{
			if (!this.isCurrent())
			{
				void this.close();
			}
		}

		onEvent(message)
		{
			if (message?.requestId !== this.params.requestId || message?.scopeKey !== this.params.scopeKey)
			{
				return;
			}
			if (message.type === 'close')
			{
				void this.close();
			}
			else if (message.type === 'show' && !this.showRequested && this.Popup)
			{
				this.showRequested = true;
				void this.show();
			}
		}

		async show()
		{
			if (!this.isCurrent())
			{
				await this.close();

				return;
			}
			try
			{
				await this.widget.showComponent(new this.Popup({
					dateTo: this.params.dateTo,
					onDismiss: () => this.close(),
					onConfigure: () => this.configure(),
				}));
				this.send('shown');
				if (!this.isCurrent())
				{
					await this.close();
				}
			}
			catch
			{
				this.send('failed');
				await this.close();
			}
		}

		async configure()
		{
			try
			{
				const page = this.isCurrent() ? await this.loadSettingsPage() : null;
				if (!this.isCurrent() || typeof page?.componentFactory !== 'function')
				{
					await this.close();

					return;
				}
				this.widget.expandBottomSheet();
				this.widget.setTitle({ text: page.title, type: 'dialog' });
				await this.widget.showComponent(page.componentFactory({
					...page,
					layout: this.widget,
					scrollToExceptions: true,
				}));
				if (!this.isCurrent())
				{
					await this.close();
				}
			}
			catch
			{
				await this.close();
			}
		}

		send(type)
		{
			this.events.postComponentEvent(POPUP_EVENT, [{
				type,
				requestId: this.params.requestId,
				scopeKey: this.params.scopeKey,
			}]);
		}

		dispose()
		{
			if (!this.closed)
			{
				this.closed = true;
				this.events.removeCustomEvent(POPUP_EVENT, this.onEvent);
				this.events.removeCustomEvent('onAppActive', this.onAppActive);
				this.send('closed');
				if (this.store.getSync(REQUEST_KEY) === this.params.requestId)
				{
					void this.store.set(REQUEST_KEY, null).catch(() => {});
				}
			}
		}

		async close()
		{
			if (!this.closed)
			{
				this.dispose();
				try
				{
					await this.widget.close();
				}
				catch
				{
					// The native component may already be removed.
				}
			}
		}
	}

	module.exports = { VacationPopupScreen };
});
