/**
 * @module im/messenger/controller/dialog/lib/assistant-button-manager/src/button-managers/dictation
 */
jn.define('im/messenger/controller/dialog/lib/assistant-button-manager/src/button-managers/dictation', (require, exports, module) => {
	const { Type } = require('type');
	const { EventType } = require('im/messenger/const');
	const { Loc } = require('im/messenger/loc');
	const { Feature } = require('im/messenger/lib/feature');
	const { DialogHelper } = require('im/messenger/lib/helper');
	const { Notification } = require('im/messenger/lib/ui/notification');
	const { serviceLocator } = require('im/messenger/lib/di/service-locator');
	const {
		DictationSession,
		DictationSessionEvent,
		DictationState,
		DictationErrorCode,
		appendDictationText,
	} = require('im/messenger/controller/dialog/lib/dictation');
	const { showAiLimitNotification } = require('im/messenger/controller/dialog/lib/transcript-manager');
	const { DICTATION_INPUT_BUTTON_ID } = require('im/messenger/controller/dialog/lib/assistant-button-manager/src/const/type');

	const { getLogger } = require('im/messenger/lib/logger');
	const logger = getLogger('dialog--dictation-manager');

	const ErrorPhraseCode = Object.freeze({
		[DictationErrorCode.empty]: 'IMMOBILE_MESSENGER_DIALOG_DICTATION_ERROR_EMPTY',
		[DictationErrorCode.unavailable]: 'IMMOBILE_MESSENGER_DIALOG_DICTATION_ERROR_UNAVAILABLE',
		[DictationErrorCode.connectionLost]: 'IMMOBILE_MESSENGER_DIALOG_DICTATION_ERROR_CONNECTION',
		[DictationErrorCode.timeout]: 'IMMOBILE_MESSENGER_DIALOG_DICTATION_ERROR_TIMEOUT',
		[DictationErrorCode.recorder]: 'IMMOBILE_MESSENGER_DIALOG_DICTATION_ERROR_MICROPHONE_BUSY',
	});

	/**
	 * @typedef {object} DictationManagerSeams
	 * @property {() => boolean} [isDictationAvailable] the portal flag and both build flags
	 * @property {(dialogId: DialogId) => ?DialogHelper} [getDialogHelper]
	 * @property {(options: object) => DictationSession} [createSession]
	 * @property {(params: ShowToastParams) => void} [showToast]
	 * @property {(error: {errorCode: string, customData: ?object}) => void} [showLimitNotification]
	 * @property {() => void} [openSettings]
	 * @property {() => void} [requestPromotion] queues the onboarding hint at the button
	 */

	/** @type {DictationManagerSeams} */
	const defaultSeams = {
		isDictationAvailable: () => Feature.isDictationAvailable,
		getDialogHelper: (dialogId) => DialogHelper.createByDialogId(dialogId),
		createSession: (options) => new DictationSession(options),
		showToast: (params) => Notification.showToastWithParams(params),
		showLimitNotification: (error) => showAiLimitNotification(error),
		openSettings: () => Application.openSettings(),
		requestPromotion: (options) => {
			if (serviceLocator.has('promotion'))
			{
				return serviceLocator.get('promotion').requestDictationPromotion(options);
			}

			return false;
		},
	};

	/**
	 * @class DictationManager
	 * @desc The dictation input-panel button in a one-to-one chat with the copilot.
	 */
	class DictationManager
	{
		/** @type {DialogLocator} */
		#dialogLocator;

		/** @type {DialogView} */
		#view;

		/** @type {DialogId} */
		#dialogId;

		/** @type {DictationManagerSeams} */
		#seams;

		/** @type {?DictationSession} */
		#session = null;

		/** @type {() => void} */
		#onButtonsChange = () => {};

		/** @type {boolean} */
		#wasActive = false;

		/** @type {boolean} */
		#wasTranscribing = false;

		/** @type {boolean} */
		#isPromotionRequested = false;

		#hasDictationButton = false;

		#isDestroyed = false;

		/**
		 * @param {DialogLocator} dialogLocator
		 * @param {() => void} [onButtonsChange]
		 * @param {DictationManagerSeams} [seams]
		 */
		constructor({ dialogLocator, onButtonsChange, seams = {} })
		{
			this.#dialogLocator = dialogLocator;
			this.#view = dialogLocator.get('view');
			this.#dialogId = dialogLocator.get('dialogId');
			this.#seams = { ...defaultSeams, ...seams };
			this.#onButtonsChange = Type.isFunction(onButtonsChange) ? onButtonsChange : (() => {});

			this.#view.textField.on(EventType.dialog.textField.buttonTap, this.#inputButtonTapHandler);
		}

		/**
		 * @returns {boolean}
		 */
		get isEnabled()
		{
			return this.#seams.isDictationAvailable() === true
				&& this.#seams.getDialogHelper(this.#dialogId)?.isCopilotDirect === true;
		}

		/**
		 * @returns {boolean}
		 */
		get isActive()
		{
			return Boolean(this.#session) && this.#session.state !== DictationState.idle;
		}

		/**
		 * @desc The recorded speech is being recognised: the dictation button is disabled until the text
		 *       arrives, a second recording cannot start on top of it.
		 * @returns {boolean}
		 */
		get isTranscribing()
		{
			return this.#session?.state === DictationState.transcribing;
		}

		/**
		 * @desc Joins the row without a chip of its own, so that the row can be locked while the mode is on.
		 * @returns {Promise<boolean>}
		 */
		async canShow()
		{
			return this.isEnabled;
		}

		/**
		 * @param {{ left: object[], right: object[] }} model
		 */
		onInputButtonsUpdated(model)
		{
			this.#hasDictationButton = model.right.some((button) => {
				return button.id === DICTATION_INPUT_BUTTON_ID && button.enabled !== false;
			});
			if (!this.#hasDictationButton || !this.isEnabled || this.isActive)
			{
				return;
			}

			const targetRef = `copilotDictationButton-${this.#dialogId}`;
			const isRegistered = this.#view.textField.setSpotlightIds?.({
				[DICTATION_INPUT_BUTTON_ID]: targetRef,
			}) === true;
			if (isRegistered)
			{
				this.#requestPromotionOnce(targetRef);
			}
		}

		/**
		 * @returns {AssistantButton[]}
		 */
		buildCurrentButtons()
		{
			return [];
		}

		async start()
		{
			if (!this.isEnabled || this.isActive)
			{
				return;
			}

			await this.#getSession().start();
		}

		reset()
		{
			this.#session?.destroy();
			this.#session = null;
		}

		cancelIfUnavailable()
		{
			if (!this.isEnabled && this.#session)
			{
				this.reset();
			}
		}

		destroy()
		{
			this.#isDestroyed = true;
			this.reset();
			this.#view.textField.off(EventType.dialog.textField.buttonTap, this.#inputButtonTapHandler);
		}

		#requestPromotionOnce(targetRef)
		{
			if (this.#isPromotionRequested)
			{
				return;
			}

			this.#isPromotionRequested = true;
			try
			{
				const isRequested = this.#seams.requestPromotion({
					targetRef,
					canShow: () => {
						const dialog = serviceLocator.get('dialog-manager').getLastOpenDialog();

						return !this.#isDestroyed
							&& this.#hasDictationButton
							&& this.isEnabled
							&& !this.isActive
							&& this.#view.textField.isUiAvailable()
							&& dialog?.dialogId === this.#dialogId
							&& dialog.isShown === true;
					},
					onSkipped: () => {
						this.#isPromotionRequested = false;
					},
				});
				if (isRequested === false)
				{
					this.#isPromotionRequested = false;
				}
			}
			catch (error)
			{
				this.#isPromotionRequested = false;
				logger.error(`${this.constructor.name}: the promotion request failed`, error);
			}
		}

		#inputButtonTapHandler = (buttonId) => {
			if (buttonId === DICTATION_INPUT_BUTTON_ID)
			{
				void this.start();
			}
		};

		/**
		 * @returns {DictationSession}
		 */
		#getSession()
		{
			if (this.#session)
			{
				return this.#session;
			}

			const session = this.#seams.createSession({
				dialogId: this.#dialogId,
				textField: this.#view.textField,
				canStart: () => this.isEnabled,
			});
			session.on(DictationSessionEvent.onStateChange, this.#onStateChange);
			session.on(DictationSessionEvent.onResult, this.#onResult);
			session.on(DictationSessionEvent.onError, this.#onError);
			this.#session = session;

			return session;
		}

		// the row depends on isActive, the dictation button on isTranscribing as well
		#onStateChange = () => {
			const isActive = this.isActive;
			const isTranscribing = this.isTranscribing;
			if (isActive === this.#wasActive && isTranscribing === this.#wasTranscribing)
			{
				return;
			}

			this.#wasActive = isActive;
			this.#wasTranscribing = isTranscribing;
			this.#onButtonsChange();
		};

		/**
		 * @param {string} text
		 */
		#onResult = (text) => {
			appendDictationText(this.#view.textField, text, { draftManager: this.#getDraftManager() });
		};

		/**
		 * @param {{code: string, serverCode: ?string, customData: ?object, justDenied: boolean}} error
		 */
		#onError = ({ code, serverCode, customData, justDenied }) => {
			if (code === DictationErrorCode.limit)
			{
				this.#seams.showLimitNotification({ errorCode: serverCode, customData });

				return;
			}

			if (code === DictationErrorCode.microphone)
			{
				if (justDenied === true)
				{
					this.#seams.showToast({
						message: Loc.getMessage('IMMOBILE_MESSENGER_DIALOG_DICTATION_ERROR_MICROPHONE_DENIED_IN_PROMPT'),
					});

					return;
				}

				this.#seams.showToast({
					message: Loc.getMessage('IMMOBILE_MESSENGER_DIALOG_DICTATION_ERROR_MICROPHONE_DENIED'),
					buttonText: Loc.getMessage('IMMOBILE_MESSENGER_DIALOG_DICTATION_ERROR_MICROPHONE_SETTINGS'),
					onButtonTap: () => this.#seams.openSettings(),
				});

				return;
			}

			const phraseCode = ErrorPhraseCode[code] ?? ErrorPhraseCode[DictationErrorCode.unavailable];
			this.#seams.showToast({ message: Loc.getMessage(phraseCode) });
		};

		/**
		 * @returns {?DraftManager}
		 */
		#getDraftManager()
		{
			return this.#dialogLocator.get('draft-manager');
		}
	}

	module.exports = { DictationManager };
});
