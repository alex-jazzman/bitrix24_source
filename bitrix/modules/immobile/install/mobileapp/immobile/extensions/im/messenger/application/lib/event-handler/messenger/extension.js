/**
 * @module im/messenger/application/lib/event-handler/messenger
 */
jn.define('im/messenger/application/lib/event-handler/messenger', (require, exports, module) => {
	const { Type } = require('type');
	const { DialogType, EventType } = require('im/messenger/const');
	const { Feature } = require('im/messenger/lib/feature');
	const { getLoggerWithContext } = require('im/messenger/lib/logger');
	const { serviceLocator } = require('im/messenger/lib/di/service-locator');
	const { Dialog } = require('im/messenger/controller/dialog/chat');
	const { DialogManager } = require('im/messenger/application/lib/dialog-manager');
	const { OpenlineDialogResolver } = require('im/messenger/provider/services/openline');
	const { VoteResult } = require('im/messenger/controller/vote/result');
	const { clearDatabaseHandler } = require('im/messenger/lib/clear-database-handler');
	const { ComponentRequestHandler } = require('im/messenger/application/lib/component-request-handler');

	/**
	 * @implements {Unsubscribable}
	 * @class MessengerEventHandler
	 */
	class MessengerEventHandler
	{
		constructor()
		{
			this.logger = getLoggerWithContext('messenger--messenger-event-handler', this);
			this.componentRequestHandler = new ComponentRequestHandler();
			this.openlineDialogResolver = new OpenlineDialogResolver();

			this.#bindMethods();
		}

		/**
		 * @type {DialogManager|null}
		 */
		get #dialogManager()
		{
			const dialogManager = serviceLocator.get('dialog-manager');
			if (dialogManager)
			{
				return dialogManager;
			}

			this.logger.error('dialogManager is not initialized.');

			return null;
		}

		#bindMethods()
		{
			this.openDialogHandler = this.openDialogHandler.bind(this);
			this.openLineHandler = this.openLineHandler.bind(this);
			this.getOpenLineParamsHandler = this.getOpenLineParamsHandler.bind(this);
			this.notificationOpenHandler = this.notificationOpenHandler.bind(this);
			this.executeInComponentRequestHandler = this.executeInComponentRequestHandler.bind(this);
			this.openVoteResultHandler = this.openVoteResultHandler.bind(this);
		}

		subscribeEvents()
		{
			BX.addCustomEvent(EventType.messenger.openDialog, this.openDialogHandler);
			BX.addCustomEvent(EventType.messenger.openLine, this.openLineHandler);
			BX.addCustomEvent(EventType.messenger.getOpenLineParams, this.getOpenLineParamsHandler);
			BX.addCustomEvent(EventType.messenger.clearDatabase, clearDatabaseHandler);
			BX.addCustomEvent(EventType.notification.open, this.notificationOpenHandler);
			BX.addCustomEvent(EventType.messenger.api.executeInComponentRequest, this.executeInComponentRequestHandler);
			BX.addCustomEvent(EventType.messenger.openVoteResult, this.openVoteResultHandler);
		}

		unsubscribeEvents()
		{
			BX.removeCustomEvent(EventType.messenger.openDialog, this.openDialogHandler);
			BX.removeCustomEvent(EventType.messenger.openLine, this.openLineHandler);
			BX.removeCustomEvent(EventType.messenger.getOpenLineParams, this.getOpenLineParamsHandler);
			BX.removeCustomEvent(EventType.messenger.clearDatabase, clearDatabaseHandler);
			BX.removeCustomEvent(EventType.notification.open, this.notificationOpenHandler);
			BX.removeCustomEvent(EventType.messenger.api.executeInComponentRequest, this.executeInComponentRequestHandler);
			BX.removeCustomEvent(EventType.messenger.openVoteResult, this.openVoteResultHandler);
		}

		/**
		 * @param {DialogOpenOptions} options
		 * @return {Promise<boolean>}
		 */
		async openDialogHandler(options = {})
		{
			this.logger.log('openDialogHandler:', options);

			return this.#dialogManager.openDialog(options);
		}

		/**
		 * @param {DialogOpenOptions} options
		 */
		openLineHandler(options)
		{
			this.logger.log('openLineHandler:', options);

			if (Feature.isOpenlinesNativeDialogAvailable && Type.isStringFilled(options.dialogId))
			{
				void this.#dialogManager.openDialog({
					...options,
					dialogTitleParams: { ...options.dialogTitleParams, chatType: DialogType.lines },
				});

				return;
			}

			if (Feature.isOpenlinesNativeDialogAvailable && this.#hasOpenlineTarget(options))
			{
				void this.openLineByUnknownDialogId(options);

				return;
			}

			this.dialog = new Dialog();
			this.dialog.openLine(options);
		}

		/**
		 * @param {DialogOpenOptions} options
		 * @return {Promise<void>}
		 */
		async openLineByUnknownDialogId(options)
		{
			let dialogId = null;
			try
			{
				dialogId = await this.openlineDialogResolver.resolve(options);
			}
			catch (error)
			{
				this.logger.error('openLineByUnknownDialogId: resolve error', error);

				if (Type.isStringFilled(options.fallbackUrl))
				{
					this.openFallbackUrl(options.fallbackUrl);

					return;
				}

				DialogManager.showToastByOpenDialogError([{ code: error?.code }]);

				return;
			}

			void this.#dialogManager.openDialog({
				...options,
				dialogId,
				dialogTitleParams: { ...options.dialogTitleParams, chatType: DialogType.lines },
			});
		}

		/**
		 * @param {string} url
		 */
		openFallbackUrl(url)
		{
			Application.openUrl(url);
		}

		/**
		 * @param {OpenLineParamsRequest} options
		 * @return {Promise<void>}
		 */
		async getOpenLineParamsHandler(options = {})
		{
			this.logger.log('getOpenLineParamsHandler:', options);

			const requestId = options.userCode ?? options.sessionId;

			if (Feature.isOpenlinesNativeDialogAvailable && options.nativeDialogSupported === true)
			{
				try
				{
					const dialogId = await this.openlineDialogResolver.resolve(options);
					this.respondOpenLineParams(requestId, { nativeDialog: { dialogId } });
				}
				catch (error)
				{
					this.respondOpenLineParams(requestId, { error: { code: error?.code, text: error?.text } });
				}

				return;
			}

			try
			{
				const params = await Dialog.getOpenLineParams(options);
				this.respondOpenLineParams(requestId, params);
			}
			catch (error)
			{
				this.logger.error('getOpenLineParamsHandler: WebView params error', error);

				// An empty dialog id makes the old opener reject instead of waiting forever.
				this.respondOpenLineParams(requestId, { data: { DIALOG_ID: 0 } });
			}
		}

		/**
		 * @param {string|number} requestId
		 * @param {OpenLineParamsResponse} payload
		 */
		respondOpenLineParams(requestId, payload)
		{
			BX.postComponentEvent(`${EventType.messenger.openLineParams}::${requestId}`, [payload]);
		}

		/**
		 * @param {DialogOpenOptions} options
		 * @return {boolean}
		 */
		#hasOpenlineTarget(options)
		{
			return Type.isStringFilled(options.userCode) || Type.isNumber(options.sessionId);
		}

		/**
		 * @param {{result: boolean, newCounter: number}} params
		 */
		notificationOpenHandler(params)
		{
			if (params.result === true)
			{
				const tabCounters = serviceLocator.get('tab-counters');
				tabCounters.setNotificationCounters(params.newCounter);
				tabCounters.update();
			}
		}

		/**
		 * A vote result link carries the attach id only: the screen loads the vote by it itself.
		 *
		 * @param {{signedAttachId: string}} options
		 */
		openVoteResultHandler({ signedAttachId } = {})
		{
			this.logger.log('openVoteResultHandler:', signedAttachId);

			VoteResult.open({ signedAttachId });
		}

		/**
		 * @param {string} requestUuid
		 * @param {string} methodName
		 * @param {object} methodParams
		 */
		executeInComponentRequestHandler(requestUuid, methodName, methodParams)
		{
			this.logger.log('executeInComponentRequestHandler:', requestUuid, methodName, methodParams);

			void this.componentRequestHandler.handle(requestUuid, methodName, methodParams);
		}
	}

	module.exports = { MessengerEventHandler };
});
