/**
 * @module settings-v2/controller/smartfilter-status
 */
jn.define('settings-v2/controller/smartfilter-status', (require, exports, module) => {
	const { BaseSettingController } = require('settings-v2/controller/base');
	const { Type } = require('type');
	const { NotificationsCacheKey } = require('settings-v2/const');
	const { MessengerDBService } = require('settings-v2/services/db/messenger');

	class SmartFilterStatusSettingController extends BaseSettingController
	{
		constructor(props)
		{
			super(props);

			this.lastRefreshState = null;
			this.refreshPromise = null;
			this.refreshResolved = false;
			this.localChangeRevision = 0;
			this.storage = props.storage ?? Application.storage;
			this.callMethod = props.callMethod ?? ((method, params, callback) => {
				BX.rest.callMethod(method, params, callback);
			});
			this.messengerDBServiceFactory = props.messengerDBServiceFactory ?? (() => new MessengerDBService());
		}

		async get()
		{
			const cachedSmartFilterStatus = this.getCachedValue();
			if (
				this.lastRefreshState !== null
				&& (this.refreshPromise === null || this.refreshResolved)
			)
			{
				return this.lastRefreshState.value;
			}
			if (Type.isBoolean(cachedSmartFilterStatus))
			{
				return cachedSmartFilterStatus;
			}
			if (this.lastRefreshState !== null)
			{
				return this.lastRefreshState.value;
			}

			const state = await this.refresh();

			return state.value;
		}

		refresh()
		{
			if (this.refreshPromise !== null)
			{
				return this.refreshPromise;
			}

			const cachedValue = this.getCachedValue();
			const localChangeRevision = this.localChangeRevision;
			this.refreshResolved = false;
			const refreshPromise = new Promise((resolve) => {
				const onResponse = (response) => {
					this.refreshResolved = true;
					resolve(this.applyResponse(response, cachedValue, localChangeRevision));
				};

				try
				{
					this.callMethod('mobile.push.smartfilter.status.get', {}, onResponse);
				}
				catch (error)
				{
					onResponse(null);
				}
			});
			this.refreshPromise = refreshPromise;
			void refreshPromise.then(() => {
				if (this.refreshPromise === refreshPromise)
				{
					this.refreshPromise = null;
				}
			});

			return refreshPromise;
		}

		applyResponse(
			response,
			cachedValue = this.getCachedValue(),
			localChangeRevision = this.localChangeRevision,
		)
		{
			if (localChangeRevision !== this.localChangeRevision)
			{
				const currentValue = this.getCachedValue();
				const state = {
					value: Type.isBoolean(currentValue) ? currentValue : false,
					disabled: false,
				};
				this.lastRefreshState = state;

				return state;
			}

			const result = response?.answer?.result;
			let state = {
				value: Type.isBoolean(cachedValue) ? cachedValue : null,
				disabled: false,
			};

			if (!response?.answer?.error && result === null)
			{
				state = {
					value: Type.isBoolean(cachedValue) ? cachedValue : false,
					disabled: false,
				};
			}
			else if (!response?.answer?.error && Type.isBoolean(result))
			{
				this.setToCache(result);
				state = { value: result, disabled: false };
			}

			this.lastRefreshState = state;

			return state;
		}

		getCachedValue()
		{
			return this.storage.get(NotificationsCacheKey.smartFilterStatus);
		}

		async set(value)
		{
			this.localChangeRevision += 1;
			this.setToCache(value);
			this.lastRefreshState = { value, disabled: false };
			this.callMethod('mobile.push.smartfilter.status.set', this.getSetConfig(value));
		}

		getSetConfig(value)
		{
			return { active: value ? '1' : '0' };
		}

		setToCache(value)
		{
			this.storage.set(NotificationsCacheKey.smartFilterStatus, value);
			this.messengerDBServiceFactory().setNotifyConfig({ smartFilter: value });
		}
	}

	module.exports = {
		SmartFilterStatusSettingController,
	};
});
