/**
 * @module push/device-time-context/src/registration-coordinator
 */
jn.define('push/device-time-context/src/registration-coordinator', (require, exports, module) => {
	const { Type } = require('type');

	const REGISTRATION_TIMEOUT = 15_000;
	const isSameContext = (left, right) => left?.timeZoneId === right?.timeZoneId
		&& left?.timeZoneOffsetMinutes === right?.timeZoneOffsetMinutes
	;

	class PushTokenRegistrationCoordinator
	{
		/** @param {PushTokenRegistrationCoordinatorOptions} options */
		constructor(options)
		{
			this.application = options.application;
			this.device = options.device;
			this.sync = options.sync;
			this.request = options.request;
			this.getAppId = options.getAppId;
			this.isRegistered = options.isRegistered;
			this.markRegistered = options.markRegistered;
			this.registrationTimeout = options.registrationTimeout ?? REGISTRATION_TIMEOUT;
			this.setTimeout = options.setTimeout ?? ((callback, timeout) => setTimeout(callback, timeout));
			this.clearTimeout = options.clearTimeout ?? ((timeoutId) => clearTimeout(timeoutId));
			this.activeContext = null;
			this.latestDesiredContext = null;
			this.lateOperations = [];
			this.sequencePromise = null;
		}

		/**
		 * @param {PushTokenRegistrationOptions} options
		 * @return {Promise<PushTokenRegistrationResult>}
		 */
		register(options = {})
		{
			const force = options.force ?? false;
			if (this.isRegistered() && !force)
			{
				return Promise.resolve({ skipped: true });
			}

			const context = options.timeContext ?? this.sync.observe();
			if (this.sequencePromise !== null)
			{
				this.latestDesiredContext = isSameContext(this.activeContext, context) ? null : context;

				return this.sequencePromise;
			}

			this.markRegistered();

			return this.startSequence(context);
		}

		/**
		 * @param {PushDeviceTimeContextDto|null} initialContext
		 * @return {Promise<PushTokenRegistrationResult>}
		 */
		startSequence(initialContext)
		{
			const sequencePromise = this.runSequence(initialContext).finally(() => {
				if (this.sequencePromise === sequencePromise)
				{
					this.activeContext = null;
					this.latestDesiredContext = null;
					this.sequencePromise = null;
				}
			});

			this.sequencePromise = sequencePromise;

			return sequencePromise;
		}

		/**
		 * @param {PushDeviceTimeContextDto|null} initialContext
		 * @return {Promise<PushTokenRegistrationResult>}
		 */
		async runSequence(initialContext)
		{
			let nextContext = initialContext;
			do
			{
				if (nextContext !== null)
				{
					this.activeContext = nextContext;
					this.latestDesiredContext = null;
					await this.registerChannels(nextContext);
				}
				else
				{
					const operation = this.lateOperations.shift();
					this.activeContext = this.sync.observe();
					this.latestDesiredContext = null;
					await operation(this.activeContext);
				}

				nextContext = this.latestDesiredContext;
				if (nextContext === null && this.lateOperations.length > 0)
				{
					nextContext = null;
				}
			}
			while (nextContext !== null || this.lateOperations.length > 0);

			return { skipped: false };
		}

		/**
		 * @param {(context: PushDeviceTimeContextDto) => Promise<unknown>} operation
		 */
		enqueueLateOperation(operation)
		{
			this.lateOperations.push(operation);
			if (this.sequencePromise === null)
			{
				this.startSequence(null);
			}
		}

		/** @return {Promise<PushTokenRegistrationResult>} */
		synchronizeOnAppActive()
		{
			const context = this.sync.getContextForSynchronization();
			if (context === null)
			{
				return Promise.resolve({ skipped: true });
			}

			return this.register({ force: true, timeContext: context });
		}

		/**
		 * @param {PushDeviceTimeContextDto} context
		 * @return {Promise<PushTokenRegistrationResult>}
		 */
		async registerChannels(context)
		{
			const channels = [this.registerPush(context)];
			if (Type.isFunction(this.application.registerVoipNotifications))
			{
				channels.push(this.registerVoip(context));
			}

			await Promise.all(channels);

			return { skipped: false };
		}

		/**
		 * @param {PushDeviceTimeContextDto} context
		 * @return {Promise<unknown>}
		 */
		registerPush(context)
		{
			return this.runTimedChannel((complete) => {
				let callbackHandled = false;
				this.application.registerPushNotifications((data) => {
					if (callbackHandled)
					{
						return;
					}

					callbackHandled = true;
					const registrationData = this.createPushRegistrationData(data);
					complete((effectiveContext) => this.saveDeviceToken(registrationData, effectiveContext));
				});
			}, context);
		}

		/**
		 * @param {PushDeviceTimeContextDto} context
		 * @return {Promise<unknown>}
		 */
		registerVoip(context)
		{
			return this.runTimedChannel((complete) => {
				const nativeRegistration = this.application.registerVoipNotifications();
				complete((effectiveContext) => (
					Promise.resolve(nativeRegistration)
						.then((data) => this.saveDeviceToken({
							...this.createBaseRegistrationData(),
							device_token_voip: data?.token,
							device_type: 'APPLE',
						}, effectiveContext))
				));
			}, context);
		}

		/**
		 * @param {(complete: (operation: Function) => void) => void} start
		 * @param {PushDeviceTimeContextDto} context
		 * @return {Promise<unknown>}
		 */
		runTimedChannel(start, context)
		{
			return new Promise((resolve) => {
				let settled = false;
				let operationStarted = false;
				let timeoutId = null;
				const settle = (result) => {
					if (settled)
					{
						return;
					}

					settled = true;
					if (timeoutId !== null)
					{
						this.clearTimeout(timeoutId);
					}
					resolve(result);
				};
				const complete = (operation) => {
					if (operationStarted)
					{
						return;
					}

					operationStarted = true;
					if (settled)
					{
						this.enqueueLateOperation(operation);

						return;
					}

					Promise.resolve(operation(context))
						.then(settle)
						.catch(() => {
							this.sync.markPending(context);
							settle(null);
						})
					;
				};

				timeoutId = this.setTimeout(() => {
					if (settled)
					{
						return;
					}

					this.sync.markPending(context);
					settle(null);
				}, this.registrationTimeout);

				try
				{
					start(complete);
				}
				catch (error)
				{
					this.sync.markPending(context);
					settle(null);
				}
			});
		}

		/**
		 * @param {Record<string, unknown>} registrationData
		 * @param {PushDeviceTimeContextDto} context
		 * @return {Promise<unknown>}
		 */
		saveDeviceToken(registrationData, context)
		{
			// The server stores nothing without a token and answers with a failure.
			if (
				!Type.isStringFilled(registrationData.device_token)
				&& !Type.isStringFilled(registrationData.device_token_voip)
			)
			{
				return Promise.resolve(null);
			}

			this.sync.markAttempt(context);
			let request;
			try
			{
				request = this.request(this.sync.appendToRequest(registrationData, context));
			}
			catch (error)
			{
				this.sync.markPending(context);

				return Promise.resolve(null);
			}

			return Promise.resolve(request)
				.then((response) => {
					this.sync.handleResponse(context, response);

					return response;
				})
				.catch(() => {
					this.sync.markPending(context);

					return null;
				})
			;
		}

		/** @return {Record<string, unknown>} */
		createBaseRegistrationData()
		{
			return {
				mobile_action: 'save_device_token',
				device_name: this.device.model,
				uuid: this.device.uuid,
				app_id: this.getAppId(),
			};
		}

		/**
		 * @param {unknown} data
		 * @return {Record<string, unknown>}
		 */
		createPushRegistrationData(data)
		{
			let deviceType = this.application.getPlatform() === 'ios' ? 'APPLE' : 'GOOGLE/REV2';
			let token = null;

			if (Type.isObjectLike(data))
			{
				if (data.voipToken)
				{
					token = data.voipToken;
					deviceType = 'APPLE/VOIP';
				}
				else if (data.type === 'huawei')
				{
					token = data.token;
					deviceType = 'HUAWEI';
				}
				else if (data.token)
				{
					token = data.token;
				}
			}
			else
			{
				token = data;
			}

			return {
				...this.createBaseRegistrationData(),
				device_token: token,
				device_type: deviceType,
			};
		}
	}

	module.exports = { PushTokenRegistrationCoordinator };
});
