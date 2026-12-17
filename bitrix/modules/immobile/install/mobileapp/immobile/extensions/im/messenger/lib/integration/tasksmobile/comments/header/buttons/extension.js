/**
 * @module im/messenger/lib/integration/tasksmobile/comments/header/buttons
 */
jn.define('im/messenger/lib/integration/tasksmobile/comments/header/buttons', (require, exports, module) => {
	const { Type } = require('type');
	const { Loc } = require('loc');
	const { inAppUrl } = require('in-app-url');
	const { isOnline } = require('device/connection');
	const { syncEntryLoader } = require('syncconnector-loader');
	const {
		PopupMenu,
		PopupMenuPosition,
	} = require('ui-system/popups/popup-menu');
	const { DialogHeaderButtons } = require('im/messenger/api/dialog-integration/header/buttons');
	const { serviceLocator } = require('im/messenger/lib/di/service-locator');
	const { ChatPermission } = require('im/messenger/lib/permission-manager');
	const {
		CallVideoButton,
	} = require('im/messenger/controller/dialog/lib/header/buttons/buttons/button-configuration');
	const { CallManager } = require('im/messenger/lib/integration/callmobile/call-manager');
	const { Feature } = require('im/messenger/lib/feature');
	const { Notification } = require('im/messenger/lib/ui/notification');
	const { Icon } = require('assets/icons');
	const { Analytics } = require('im/messenger/const');

	/** @type DialogHeaderButton */
	const OpenTaskButton = {
		id: 'open_task',
		testId: 'dialog-header-button-open-task',
		type: Icon.CIRCLE_CHECK_FORWARD.getIconName(),
		color: null,
	};

	/**
	 * @class CommentsHeaderButtons
	 */
	class CommentsHeaderButtons extends DialogHeaderButtons
	{
		/**
		 * @param {() => DialoguesModelState} getDialog
		 * @param {RelatedEntityData} relatedEntity
		 */
		constructor({ getDialog, relatedEntity })
		{
			super({ getDialog, relatedEntity });

			/** @private */
			this.store = serviceLocator.get('core').getStore();
			/** @private */
			this.isCallTapPending = false;
		}

		/**
		 * @return {DialogId}
		 */
		get dialogId()
		{
			return this.getDialog().dialogId;
		}

		/**
		 * @protected
		 * @return {Array<DialogHeaderButton>}
		 */
		getButtons()
		{
			const buttons = [];

			const dialog = this.getDialog();
			if (ChatPermission.canCall(dialog))
			{
				buttons.push(CallVideoButton);
			}

			if (Feature.isDialogHeaderButtonIconSupported)
			{
				buttons.push(OpenTaskButton);
			}

			return buttons;
		}

		/**
		 * @protected
		 * @param {string} buttonId
		 * @return void
		 */
		tapHandler(buttonId)
		{
			if (!isOnline())
			{
				Notification.showOfflineToast();

				return;
			}

			switch (buttonId)
			{
				case CallVideoButton.id:
					// Coalesce consecutive taps until the current action has been dispatched.
					if (this.isCallTapPending)
					{
						break;
					}

					this.isCallTapPending = true;
					void Promise.resolve()
						.then(() => this.handleCallButtonTap())
						.finally(() => {
							this.isCallTapPending = false;
						})
					;
					break;

				case OpenTaskButton.id:
					// eslint-disable-next-line no-case-declarations
					const dialog = this.getDialog();
					if (!Type.isStringFilled(dialog.entityLink.url))
					{
						return;
					}

					// eslint-disable-next-line no-case-declarations
					const url = `${currentDomain}${dialog.entityLink.url}`;
					inAppUrl.open(url);

					break;

				default:
					break;
			}
		}

		/**
		 * The call controller chooses the transport for the existing video call action.
		 *
		 * @private
		 * @return void
		 */
		handleCallButtonTap()
		{
			this.startVideoCall();
		}

		/**
		 * The entry of a version without the mode has no such method: the mode counts as off.
		 *
		 * @private
		 * @param {object|undefined} entry
		 * @return {boolean}
		 */
		isSyncOnly(entry)
		{
			try
			{
				return typeof entry?.isSyncOnly === 'function' && entry.isSyncOnly() === true;
			}
			catch
			{
				return false;
			}
		}

		/**
		 * The loader of an older `mobile` has no such method: Sync counts as unavailable.
		 *
		 * @private
		 * @return {boolean}
		 */
		isSyncChatCallAvailable()
		{
			try
			{
				return syncEntryLoader.isChatCallAvailable() === true;
			}
			catch
			{
				return false;
			}
		}

		/**
		 * The native bar button is no view of the layout, so the popup has no anchor.
		 *
		 * @private
		 * @param {DialoguesModelState} dialog
		 * @return void
		 */
		openCallMenu(dialog)
		{
			const menu = new PopupMenu({
				items: [
					{
						id: 'video-call',
						testId: 'task-chat-header-call-menu-video',
						title: Loc.getMessage('IMMOBILE_INTEGRATION_TASKSMOBILE_COMMENTS_HEADER_CALL_MENU_VIDEO'),
						onItemSelected: () => this.startVideoCall(),
					},
					{
						id: 'sync-call',
						testId: 'task-chat-header-call-menu-sync',
						title: Loc.getMessage('IMMOBILE_INTEGRATION_TASKSMOBILE_COMMENTS_HEADER_CALL_MENU_SYNC'),
						onItemSelected: () => syncEntryLoader.startChatCall(Number(dialog.chatId)),
					},
				],
			});

			menu.show({ position: PopupMenuPosition.TOP_RIGHT });
		}

		/**
		 * @private
		 * @return void
		 */
		startVideoCall()
		{
			CallManager.getInstance().sendAnalyticsEvent(
				this.dialogId,
				Analytics.Element.videocall,
				Analytics.Section.taskChat,
			);
			void CallManager.getInstance().createVideoCall(this.dialogId);
		}
	}

	module.exports = {
		CommentsHeaderButtons,
	};
});
