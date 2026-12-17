/**
 * @module im/messenger/lib/helper/openline
 */
jn.define('im/messenger/lib/helper/openline', (require, exports, module) => {
	const { Type } = require('type');
	const { DialogType, OpenlineStatus } = require('im/messenger/const');
	const { Feature } = require('im/messenger/lib/feature');
	const { serviceLocator } = require('im/messenger/lib/di/service-locator');

	// Session::STATUS_WAIT_CLIENT: from this numeric status on the session is over for the operator.
	const SESSION_STATUS_WAIT_CLIENT = 50;

	const OpenlineAction = Object.freeze({
		answer: 'answer',
		skip: 'skip',
		transfer: 'transfer',
		finish: 'finish',
		spam: 'spam',
	});

	const AnswerButton = Object.freeze({
		action: OpenlineAction.answer,
		locKey: 'IMMOBILE_MESSENGER_DIALOG_OPENLINE_ANSWER_BUTTON',
		testId: 'DIALOG_OPENLINE_ANSWER_BUTTON',
	});

	const FinishButton = Object.freeze({
		action: OpenlineAction.finish,
		locKey: 'IMMOBILE_MESSENGER_DIALOG_OPENLINE_FINISH_BUTTON',
		testId: 'DIALOG_OPENLINE_FINISH_BUTTON',
	});

	const OpenlineBottomPanelTestId = Object.freeze({
		panel: 'DIALOG_OPENLINE_BOTTOM_PANEL',
		description: 'DIALOG_OPENLINE_BOTTOM_PANEL_DESCRIPTION',
	});

	const PanelDescriptionLocKey = Object.freeze({
		unanswered: 'IMMOBILE_MESSENGER_DIALOG_OPENLINE_BOTTOM_PANEL_DESCRIPTION',
		blocked: 'IMMOBILE_MESSENGER_DIALOG_OPENLINE_BOTTOM_PANEL_BLOCKED_DESCRIPTION',
	});

	const PanelAnswerButton = Object.freeze({
		id: AnswerButton.action,
		locKey: AnswerButton.locKey,
		testId: AnswerButton.testId,
		design: 'filled',
	});

	const PanelSkipButton = Object.freeze({
		id: OpenlineAction.skip,
		locKey: 'IMMOBILE_MESSENGER_DIALOG_OPENLINE_SKIP_BUTTON',
		testId: 'DIALOG_OPENLINE_SKIP_BUTTON',
		design: 'filled-alert',
	});

	const PanelTransferButton = Object.freeze({
		id: OpenlineAction.transfer,
		locKey: 'IMMOBILE_MESSENGER_DIALOG_OPENLINE_TRANSFER_BUTTON',
		testId: 'DIALOG_OPENLINE_TRANSFER_BUTTON',
		design: 'outline',
	});

	const PanelFinishButton = Object.freeze({
		id: FinishButton.action,
		locKey: FinishButton.locKey,
		testId: FinishButton.testId,
		design: 'filled',
	});

	class OpenlineHelper
	{
		/**
		 * @param {string} source connector id, the first part of the openline chat entityId
		 * @return {string}
		 */
		static getAvatarImageCode(source)
		{
			switch (source)
			{
				case 'livechat':
					return 'livechat';

				case 'viber':
					return 'viber';

				case 'telegrambot':
				case 'botframework.telegram':
					return 'telegram';

				case 'instagram':
					return 'instagram';

				case 'vkgroup':
					return 'vk';

				case 'facebook':
				case 'botframework.facebookmessenger':
					return 'fbm';

				case 'facebookcomments':
					return 'facebook';

				case 'network':
					return 'network';

				case 'botframework.skype':
					return 'skype';

				case 'botframework.slack':
					return 'slack';

				case 'botframework.kik':
					return 'kik';

				case 'botframework.groupme':
					return 'groupme';

				case 'botframework.twilio':
					return 'twilio';

				case 'botframework.webchat':
					return 'webchat';

				case 'botframework.emailoffice365':
					return 'email';

				default:
					return 'world';
			}
		}

		/**
		 * @param {OpenlinesSessionModelState|null} session
		 * @param {DialoguesModelState|null} dialog
		 * @return {string} the session connector, else the first part of the chat entityId
		 */
		static getConnectorSource(session, dialog)
		{
			if (Type.isStringFilled(session?.connectorId))
			{
				return session.connectorId;
			}

			const entityId = dialog?.entityId;

			return Type.isStringFilled(entityId) ? entityId.split('|')[0] : '';
		}

		/**
		 * @param {OpenlinesSessionModelState|null} session
		 * @return {string}
		 */
		static getLineName(session)
		{
			const lineName = session?.lineName;

			return Type.isString(lineName) ? lineName.trim() : '';
		}

		/**
		 * The legacy WebView is the fallback of the openline chat until the native dialog is rolled out.
		 *
		 * @param {string} dialogType
		 * @return {boolean}
		 */
		static shouldUseWebDialog(dialogType)
		{
			return dialogType === DialogType.lines && !Feature.isOpenlinesNativeDialogAvailable;
		}

		/**
		 * The single bottom button of the openline chat: answer an unanswered session
		 * or finish a blocked own one. Spam stays in the menus and never takes the button.
		 * Any other set of operator actions gives no button.
		 *
		 * @param {Array<string>} actions
		 * @return {{ action: 'answer'|'finish', locKey: string, testId: string } | null}
		 */
		static resolveBottomButton(actions)
		{
			if (!Type.isArrayFilled(actions))
			{
				return null;
			}

			if (actions.includes(OpenlineAction.answer))
			{
				return AnswerButton;
			}

			if (OpenlineHelper.#isOnlyFinishButton(actions))
			{
				return FinishButton;
			}

			return null;
		}

		/**
		 * The native bottom panel of the openline chat: answer, skip and transfer of an unanswered session
		 * in a fixed order, or the block reason with finish of a blocked own one. Spam stays in the menus.
		 *
		 * @param {Array<string>} actions
		 * @return {OpenlineBottomPanel | null}
		 */
		static resolveBottomPanel(actions)
		{
			if (!Type.isArrayFilled(actions))
			{
				return null;
			}

			if (actions.includes(OpenlineAction.answer))
			{
				const optionalButtons = [PanelSkipButton, PanelTransferButton]
					.filter((button) => actions.includes(button.id))
				;

				return {
					descriptionLocKey: PanelDescriptionLocKey.unanswered,
					buttons: [PanelAnswerButton, ...optionalButtons],
				};
			}

			if (OpenlineHelper.#isOnlyFinishButton(actions))
			{
				return {
					descriptionLocKey: PanelDescriptionLocKey.blocked,
					buttons: [PanelFinishButton],
				};
			}

			return null;
		}

		/**
		 * @param {Array<string>} actions
		 * @return {boolean}
		 */
		static #isOnlyFinishButton(actions)
		{
			const buttonActions = actions.filter((action) => action !== OpenlineAction.spam);

			return buttonActions.length === 1 && buttonActions[0] === OpenlineAction.finish;
		}

		/**
		 * The web rule: a session closed for the operator is closed, and a locally closed session
		 * does not come back by the answered status, only a client action changes the status.
		 * A kept local closing is derived and is not a server confirmation.
		 *
		 * @param {OpenlineFinalizedChatEventSession} incoming
		 * @param {OpenlinesSessionModelState | null} local
		 * @return {{ isClosed: boolean, isDerived: boolean }}
		 */
		static resolveSessionClosed(incoming, local)
		{
			if (incoming.isClosedForOperator === true || incoming.isClosed === true)
			{
				return { isClosed: true, isDerived: false };
			}

			const isSameSession = Boolean(local) && !Type.isNil(incoming.id) && local.id === incoming.id;
			const isAnswered = String(incoming.status).toLowerCase() === OpenlineStatus.answered;
			if (isSameSession && local.isClosed === true && isAnswered)
			{
				return { isClosed: true, isDerived: true };
			}

			return { isClosed: false, isDerived: false };
		}

		/**
		 * The message pull tells the numeric status of the session besides its group.
		 *
		 * @param {unknown} status
		 * @return {boolean}
		 */
		static isNumericSessionStatus(status)
		{
			return /^\d+$/.test(String(status));
		}

		/**
		 * The server rule of isClosedForOperator for the numeric status: the session waiting
		 * for the client vote is already over for the operator.
		 *
		 * @param {unknown} status
		 * @return {boolean}
		 */
		static isNumericStatusClosedForOperator(status)
		{
			return OpenlineHelper.isNumericSessionStatus(status) && Number(status) >= SESSION_STATUS_WAIT_CLIENT;
		}

		/**
		 * A late message pull of a finalized chat must not bring the chat back. Chats are finalized
		 * only by the native chat: with the legacy WebView chat every event is taken.
		 * The service registers itself when its extension is loaded, so it may be absent.
		 *
		 * @param {MessageAddParams} params
		 * @return {boolean}
		 */
		static isLateFinalizedChatEvent(params)
		{
			if (!Feature.isOpenlinesNativeDialogAvailable)
			{
				return false;
			}

			return serviceLocator.get('openline-service')
				?.isLateFinalizedChatEvent(Number(params.chatId), params.lines ?? null) === true
			;
		}
	}

	module.exports = { OpenlineHelper, OpenlineBottomPanelTestId };
});
