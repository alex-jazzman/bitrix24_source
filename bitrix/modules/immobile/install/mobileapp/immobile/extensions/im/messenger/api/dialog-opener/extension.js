/**
 * @module im/messenger/api/dialog-opener
 */
jn.define('im/messenger/api/dialog-opener', (require, exports, module) => {
	const { Type } = require('type');
	const { EntityReady } = require('entity-ready');
	const {
		EventType,
		ComponentCode,
		OpenRequest,
		OpenDialogContextType,
	} = require('im/messenger/const');

	const componentWithoutNavigationStack = {
		'/bitrix/mobileapp/mobile/components/bitrix/background/': true,
		'/bitrix/mobileapp/mobile/components/bitrix/communication/': true,
	};

	/**
	 * @class DialogOpener
	 *
	 * This API is designed to be used in the context of other modules.
	 * Do not use code in it that depends on the im.messenger component like BX.componentParameters etc.
	 */
	class DialogOpener
	{
		static getVersion()
		{
			return 5;
		}

		static get context()
		{
			return OpenDialogContextType;
		}

		/**
		 * Opens a dialog on top of the parent widget.
		 *
		 * @param {DialogOpenOptions} options
		 *
		 * @return {Promise<DialoguesModelState>}
		 */
		static open(options)
		{
			return new Promise((resolve, reject) => {
				if (!Type.isObject(options))
				{
					reject({
						text: `options must be an object, ${options} given.`,
						code: 'INVALID_ARGUMENT',
					});

					return;
				}

				if (!Type.isStringFilled(options.dialogId) && !Type.isNumber(options.dialogId))
				{
					reject({
						text: `options.userCode must be a filled string or number, ${options.dialogId} given.`,
						code: 'INVALID_ARGUMENT',
					});

					return;
				}

				const openDialogCompleteHandler = ({ chatData, error }) => {
					if (String(chatData?.dialogId) !== String(options.dialogId))
					{
						return;
					}

					BX.removeCustomEvent(EventType.messenger.openDialogComplete, openDialogCompleteHandler);

					if (error)
					{
						reject(new Error(error));
					}
					else
					{
						resolve(chatData);
					}
				};
				BX.addCustomEvent(EventType.messenger.openDialogComplete, openDialogCompleteHandler);

				if (options.navigationTab)
				{
					// TODO: add support switching navigation tab
					// eslint-disable-next-line no-console
					console.warn('DialogOpener.open: navigationTab is deprecated');
				}

				if (BX.componentParameters.get('COMPONENT_CODE') === ComponentCode.imMessenger)
				{
					EntityReady.wait('chat').then(() => {
						BX.postComponentEvent(EventType.messenger.openDialog, [options], ComponentCode.imMessenger);
					});

					return;
				}

				EntityReady.wait('chat').then(() => {
					const isComponentWithNavigationStack = !componentWithoutNavigationStack[component.path];

					if (Type.isFunction(jnComponent.sendOpenRequest) && isComponentWithNavigationStack)
					{
						jnComponent.sendOpenRequest(ComponentCode.imMessenger, {
							[OpenRequest.dialog]: {
								options,
							},
						});

						return;
					}

					BX.postComponentEvent(EventType.messenger.openDialog, [options], ComponentCode.imMessenger);
				});
			});
		}

		/**
		 * Open an openline chat on top of the parent widget.
		 *
		 * @param {object} options
		 *
		 * one of them must be passed on:
		 * @param {string} [options.userCode]
		 * @param {number} [options.sessionId]
		 *
		 * @param {object} [options.dialogTitleParams]
		 * @param {string} [options.dialogTitleParams.name]
		 * @param {string} [options.dialogTitleParams.description]
		 * @param {string} [options.dialogTitleParams.avatar]
		 * @param {string} [options.dialogTitleParams.color]
		 *
		 * @param {object} [options.parentWidget] used by the WebView only: the native chat opens
		 * 	through {@link DialogOpener.open} in the navigation stack of the calling component
		 *
		 * @return {Promise}
		 */
		static openLine(options)
		{
			return new Promise((resolve, reject) => {
				if (!Type.isObject(options))
				{
					reject({
						text: `options must be an object, ${options} given.`,
						code: 'INVALID_ARGUMENT',
					});

					return;
				}

				let shouldOpenByUserCode = false;
				if (Type.isStringFilled(options.userCode))
				{
					shouldOpenByUserCode = true;
				}

				let shouldOpenBySessionId = false;
				if (Type.isNumber(options.sessionId))
				{
					shouldOpenBySessionId = true;
				}

				if (!shouldOpenByUserCode && !shouldOpenBySessionId)
				{
					reject({
						text: 'one of the required options.userCode or options.sessionId is not specified or invalid',
						code: 'INVALID_ARGUMENT',
					});

					return;
				}

				EntityReady.wait('chat').then(() => {
					// eslint-disable-next-line init-declarations
					let requestId;
					if (shouldOpenByUserCode)
					{
						requestId = options.userCode;
					}
					else if (shouldOpenBySessionId)
					{
						requestId = options.sessionId;
					}

					const openLineParamsEvent = `${EventType.messenger.openLineParams}::${requestId}`;

					const onOpenLineParams = async (response) => {
						BX.removeCustomEvent(openLineParamsEvent, onOpenLineParams);

						try
						{
							await DialogOpener.handleOpenLineResponse(response, options);
							resolve();
						}
						catch (error)
						{
							reject(error);
						}
					};

					BX.addCustomEvent(openLineParamsEvent, onOpenLineParams);

					BX.postComponentEvent(
						EventType.messenger.getOpenLineParams,
						[DialogOpener.buildOpenLineRequest(options)],
						ComponentCode.imMessenger,
					);
				});
			});
		}

		/**
		 * The request declares that the opener understands the native dialog answer.
		 * The parent widget stays in this context: the messenger cannot use it.
		 *
		 * @param {{ userCode?: string, sessionId?: number, dialogTitleParams?: DialogTitleParams }} options
		 * @return {OpenLineParamsRequest}
		 */
		static buildOpenLineRequest(options)
		{
			const request = {
				dialogTitleParams: options.dialogTitleParams,
				nativeDialogSupported: true,
			};

			if (Type.isStringFilled(options.userCode))
			{
				request.userCode = options.userCode;
			}
			else if (Type.isNumber(options.sessionId))
			{
				request.sessionId = options.sessionId;
			}

			return request;
		}

		/**
		 * Resolves once the chat has started opening: the native dialog is not awaited, like the WebView.
		 *
		 * @param {OpenLineParamsResponse} response
		 * @param {{ dialogTitleParams?: DialogTitleParams, parentWidget?: object }} options
		 * @return {Promise<void>}
		 */
		static handleOpenLineResponse(response, options)
		{
			const dialogId = response?.nativeDialog?.dialogId;
			if (Type.isStringFilled(dialogId))
			{
				DialogOpener.open({
					dialogId,
					dialogTitleParams: { ...options.dialogTitleParams, chatType: 'lines' },
					context: OpenDialogContextType.link,
				}).catch((error) => {
					console.error('DialogOpener.openLine: native dialog open error', error);
				});

				return Promise.resolve();
			}

			if (response?.error)
			{
				return DialogOpener.#rejectOpenLine(response.error.code || 'LOADING_ERROR', response.error.text ?? '');
			}

			if (!response?.data?.DIALOG_ID)
			{
				return DialogOpener.#rejectOpenLine('LOADING_ERROR', 'Failed to load the chat.');
			}

			DialogOpener.openWebComponent(response, options.parentWidget);

			return Promise.resolve();
		}

		/**
		 * @param {object} params
		 * @param {object} [parentWidget]
		 */
		static openWebComponent(params, parentWidget)
		{
			if (parentWidget)
			{
				PageManager.openWebComponent(params, parentWidget);

				return;
			}

			PageManager.openWebComponent(params);
		}

		/**
		 * @param {string} code
		 * @param {string} text
		 * @return {Promise<never>}
		 */
		static #rejectOpenLine(code, text)
		{
			// eslint-disable-next-line prefer-promise-reject-errors -- the callers read a plain { code, text }
			return Promise.reject({ code, text });
		}
	}

	module.exports = {
		DialogOpener,
	};
});
