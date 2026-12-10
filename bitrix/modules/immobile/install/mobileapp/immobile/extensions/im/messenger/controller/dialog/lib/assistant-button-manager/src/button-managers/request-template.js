/**
 * @module im/messenger/controller/dialog/lib/assistant-button-manager/src/button-managers/request-template
 */
jn.define('im/messenger/controller/dialog/lib/assistant-button-manager/src/button-managers/request-template', (require, exports, module) => {
	const { DialogWidgetType } = require('im/messenger/const');
	const { RequestTemplateButton } = require('im/messenger/controller/dialog/lib/assistant-button-manager/src/const/buttons');
	const { Feature } = require('im/messenger/lib/feature');
	const { Loc } = require('im/messenger/loc');
	const { Notification } = require('im/messenger/lib/ui/notification');
	const { PerfPoint } = require('debug/prism');

	const { getLogger } = require('im/messenger/lib/logger');
	const logger = getLogger('dialog--request-template-manager');

	const LIBRARY_EXTENSION = 'im:messenger/controller/request-template-library';

	/**
	 * @class RequestTemplateManager
	 */
	class RequestTemplateManager
	{
		/** @type {Object} */
		#view;

		/** @type {DialogId} */
		#dialogId;

		/** @type {string} */
		#dialogType;

		/** @type {?AssistantButton} */
		#currentButton = null;

		/** @type {DialogLocator} */
		#dialogLocator;

		/**
		 * @param {DialogLocator} dialogLocator
		 * @param {string} dialogType
		 */
		constructor({ dialogLocator, dialogType })
		{
			this.#dialogLocator = dialogLocator;
			this.#view = dialogLocator.get('view');
			this.#dialogId = dialogLocator.get('dialogId');
			this.#dialogType = dialogType;
		}

		/**
		 * @returns {boolean}
		 */
		get isActive()
		{
			return false;
		}

		/**
		 * @returns {Promise<boolean>}
		 */
		async canShow()
		{
			return this.#dialogType === DialogWidgetType.copilot && Feature.isAiRequestTemplatesAvailable;
		}

		/**
		 * @returns {AssistantButton}
		 */
		buildButton()
		{
			return { ...RequestTemplateButton };
		}

		/**
		 * @returns {AssistantButton}
		 */
		buildCurrentButton()
		{
			return this.#currentButton ?? this.buildButton();
		}

		/**
		 * @param {boolean} hasAnyActive
		 */
		applyCollapsedOverlay(hasAnyActive)
		{
			const text = hasAnyActive ? '' : RequestTemplateButton.text;
			void this.#applyButton({ ...RequestTemplateButton, text });
		}

		/**
		 * @desc The library is loaded on the tap, not with the chat: its screens and their dependencies
		 *       are dead weight for everyone who never opens it, the flag being off included.
		 * @returns {Promise<void>}
		 */
		async menuButtonTapHandler()
		{
			logger.log(`${this.constructor.name}.menuButtonTapHandler`);

			try
			{
				const point = new PerfPoint('IM Request Template Library Load').start();
				let RequestTemplateLibrary;
				try
				{
					({ RequestTemplateLibrary } = await requireLazy(LIBRARY_EXTENSION));
				}
				finally
				{
					point.end();
				}

				return await RequestTemplateLibrary.open({
					dialogId: this.#dialogId,
					onSelect: (record) => this.#sendRecord(record),
				});
			}
			catch (error)
			{
				logger.error(`${this.constructor.name}.menuButtonTapHandler: open failed`, error);
			}
		}

		/**
		 * @desc The launched record goes to the chat as an ordinary message: its full text is the text,
		 *       and the mark says which record produced it.
		 *
		 *       The send runs in the mode that does not touch the input field. By default the public
		 *       send clears the field and the draft, and that would wipe the text the person had already
		 *       typed before opening the library.
		 *
		 *       While the assistant is still answering, the send button of the chat means "stop" and not
		 *       "send". A launch at that moment would put a second request past that state, so it is
		 *       refused out loud instead.
		 *
		 * @param {{id: string, type: string, version: number, instruction: string, section?: string}} record
		 */
		#sendRecord({ id, type, version, instruction, section })
		{
			const messageSender = this.#dialogLocator.get('message-sender');

			if (messageSender.isStopStateActive())
			{
				Notification.showErrorToast({
					message: Loc.getMessage('IMMOBILE_MESSENGER_DIALOG_ASSISTANT_BUTTON_REQUEST_TEMPLATE_WAIT_ANSWER'),
				});

				return;
			}

			// The section the launch came from rides inside the same mark: it has no default, so an
			// undefined one leaves the mark without the field at all.
			const launchMark = { id, type, version };
			if (section)
			{
				launchMark.section = section;
			}

			messageSender
				.sendTextMessage(instruction, null, false, launchMark)
				.catch((error) => {
					logger.error(`${this.constructor.name}.sendRecord: send failed`, error);
				});
		}

		/**
		 * @param {AssistantButton} button
		 * @returns {Promise<any>}
		 */
		#applyButton(button)
		{
			this.#currentButton = button;

			return this.#view.textField.updateAssistantButton(button.id, button);
		}
	}

	module.exports = { RequestTemplateManager };
});
