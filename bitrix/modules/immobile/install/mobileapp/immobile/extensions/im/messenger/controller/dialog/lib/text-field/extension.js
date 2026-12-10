/**
 * @module im/messenger/controller/dialog/lib/text-field
 */
jn.define('im/messenger/controller/dialog/lib/text-field', (require, exports, module) => {
	const { Loc } = require('im/messenger/controller/dialog/lib/loc');
	const { Type } = require('type');
	const { transparent } = require('utils/color');

	const { Theme } = require('im/lib/theme');
	const { UserRole, EventType } = require('im/messenger/const');
	const { serviceLocator } = require('im/messenger/lib/di/service-locator');
	const { ChatPermission } = require('im/messenger/lib/permission-manager');
	const { DialogHelper } = require('im/messenger/lib/helper');

	/**
	 * @class {DialogTextFieldManager}
	 */
	class DialogTextFieldManager
	{
		/**
		 * @type {DialogId}
		 */
		#dialogId;
		/**
		 * @type {DialogLocator}
		 */
		#dialogLocator;
		/**
		 * @type {DialogView}
		 */
		#view;
		/**
		 * @desc Rebuilds the input-buttons model from the owning dialog on demand.
		 * @type {(() => ({ left: object[], right: object[] }|undefined))|null}
		 */
		#getInputButtons;

		/**
		 * @param {DialogId} dialogId
		 * @param {DialogLocator} locator
		 * @param {(() => ({ left: object[], right: object[] }|undefined))} [getInputButtons]
		 */
		constructor({ dialogId, locator, getInputButtons = null })
		{
			this.#dialogLocator = locator;
			this.#dialogId = dialogId;
			this.#getInputButtons = getInputButtons;
		}

		get dialogId()
		{
			return this.#dialogId;
		}

		/**
		 * @return {DialogHelper||null}
		 */
		get dialogHelper()
		{
			return DialogHelper.createByDialogId(this.dialogId);
		}

		get view()
		{
			this.#view = this.#view ?? this.#dialogLocator.get('view');

			return this.#view;
		}

		subscribeViewEvents()
		{
			this.view.textField
				.on(EventType.dialog.textField.submit, this.#hideKeyboard)
			;
		}

		unsubscribeViewEvents()
		{
			this.view.textField
				.off(EventType.dialog.textField.submit, this.#hideKeyboard)
			;
		}

		update()
		{
			this.#updateInputButtons();

			const isHide = this.#shouldHide();
			if (isHide)
			{
				this.view.hideTextField(true);
				this.view.hideKeyboard();
				this.view.hideChatJoinButton();

				return;
			}

			const isHideByPermission = this.#shouldHideByPermissions();
			if (!isHideByPermission)
			{
				this.view.showTextField(true);
				this.view.hideChatJoinButton();

				return;
			}

			this.view.hideTextField(false);
			this.setJoinButton();
		}

		/**
		 * @desc Redraws the input buttons alone, leaving the visibility of the field as it is.
		 */
		updateInputButtons()
		{
			this.#updateInputButtons();
		}

		/**
		 * @desc Recomputes the input-buttons model together with text-field visibility,
		 * so the "/" button appears/disappears on chat-state changes (e.g. a bot leaving). A no-op
		 * when the model is undefined - the native default set is then left untouched.
		 */
		#updateInputButtons()
		{
			const model = this.#getInputButtons?.();
			if (model)
			{
				this.view.textField.updateButtons(model);
			}
		}

		setJoinButton()
		{
			// The bar under a thread is a join/mute control, and a thread whose switch is off has nothing
			// to join and no reason to be muted: the tap would silence the whole chat instead. The place
			// of the field is given to the explanation of why it is gone, the way the web panel does it
			// (ERR-002).
			if (this.dialogHelper?.threadsTurnedOff)
			{
				this.view.showChatJoinButton({
					text: Loc.getMessage('IMMOBILE_MESSENGER_DIALOG_THREAD_DISABLED_PANEL_HINT'),
					backgroundColor: Theme.colors.chatOverallTech3.length === 7
						? transparent(Theme.colors.chatOverallTech3, 0.16)
						: Theme.colors.chatOverallTech3,
					testId: 'DIALOG_THREAD_DISABLED_PANEL',
				});

				return;
			}

			const dialogModel = this.dialogHelper?.dialogModel;

			if (dialogModel?.role === UserRole.guest)
			{
				if (this.dialogHelper?.isOpenChat)
				{
					this.view.showChatJoinButton({
						text: Loc.getMessage('IMMOBILE_MESSENGER_DIALOG_JOIN_BUTTON_TEXT'),
						backgroundColor: transparent(Theme.colors.accentMainPrimaryalt, 1),
						testId: 'DIALOG_OPEN_CHAT_JOIN_BUTTON',
					});

					return;
				}

				if (this.dialogHelper?.isChannel || this.dialogHelper?.isComment)
				{
					this.view.showChatJoinButton({
						text: Loc.getMessage('IMMOBILE_MESSENGER_DIALOG_CHANNEL_JOIN_BUTTON_TEXT'),
						backgroundColor: transparent(Theme.colors.accentMainPrimaryalt, 1),
						testId: 'DIALOG_OPEN_CHANNEL_JOIN_BUTTON',
					});

					return;
				}
			}

			if (this.dialogHelper?.isMuted)
			{
				this.view.showChatJoinButton({
					text: Loc.getMessage('IMMOBILE_MESSENGER_DIALOG_CHANNEL_JOIN_BUTTON_UNMUTE_TEXT'),
					backgroundColor: Theme.colors.chatOverallTech3.length === 7
						? transparent(Theme.colors.chatOverallTech3, 0.16)
						: Theme.colors.chatOverallTech3,
					testId: 'DIALOG_UNMUTE_BUTTON',
				});

				return;
			}

			this.view.showChatJoinButton({
				text: Loc.getMessage('IMMOBILE_MESSENGER_DIALOG_CHANNEL_JOIN_BUTTON_MUTE_TEXT'),
				backgroundColor: Theme.colors.chatOverallTech3.length === 7
					? transparent(Theme.colors.chatOverallTech3, 0.16)
					: Theme.colors.chatOverallTech3,
				testId: 'DIALOG_MUTE_BUTTON',
			});
		}

		/**
		 * @desc Method check permission user for use text field
		 * @return {boolean}
		 */
		#shouldHideByPermissions()
		{
			const canPost = ChatPermission.canPost(this.dialogId)
				&& this.dialogHelper?.allowsThreadPosting !== false;
			const isGroupDialog = DialogHelper.isDialogId(this.dialogId);

			return !canPost && isGroupDialog;
		}

		/**
		 * @desc Method check additional settings for use text field (for bot yep)
		 * @return {boolean}
		 */
		#shouldHide()
		{
			const dialogModel = serviceLocator.get('core').getStore().getters['dialoguesModel/getById'](this.dialogId);
			if (!dialogModel)
			{
				return false;
			}

			if (!Type.isBoolean(dialogModel.textFieldEnabled))
			{
				return false;
			}

			return !dialogModel.textFieldEnabled;
		}

		/**
		 * @return {boolean}
		 */
		isHide()
		{
			return this.#shouldHide() || this.#shouldHideByPermissions();
		}

		#hideKeyboard = () => {
			const isCopilot = DialogHelper.createByDialogId(this.dialogId)?.isCopilot;
			if (isCopilot)
			{
				this.view.textField.hideKeyboard();
			}
		};

		setPlaceholder()
		{
			let placeholder = Loc.getMessage('IMMOBILE_MESSENGER_DIALOG_INPUT_PLACEHOLDER_TEXT_V2');

			if (this.dialogHelper?.isChannel)
			{
				placeholder = Loc.getMessage('IMMOBILE_MESSENGER_DIALOG_CHANNEL_INPUT_PLACEHOLDER_TEXT');
			}
			else if (this.dialogHelper?.isComment)
			{
				placeholder = Loc.getMessage('IMMOBILE_MESSENGER_DIALOG_COMMENT_INPUT_PLACEHOLDER_TEXT');
			}

			this.view.setInputPlaceholder(placeholder);
		}

		/**
		 * @param {AssistantButton[]} buttons
		 * @param {boolean?} animated
		 */
		setAssistantButtons(buttons, animated)
		{
			void this.view.showAssistantButtons(buttons, animated);
		}
	}

	module.exports = { DialogTextFieldManager };
});
