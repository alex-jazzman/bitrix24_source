/**
 * @module im/messenger/controller/dialog/lib/header/buttons/buttons/call-menu
 */
jn.define('im/messenger/controller/dialog/lib/header/buttons/buttons/call-menu', (require, exports, module) => {
	const {
		PopupMenu,
		PopupMenuPosition,
	} = require('ui-system/popups/popup-menu');

	const { Loc } = require('im/messenger/loc');

	/**
	 * The choice behind a call button of a chat header while a call of Sync is available:
	 * the call the button has always made, or a call of Sync.
	 */
	class DialogHeaderCallMenu
	{
		#isVideo;
		#onPreviousCall;
		#onSyncCall;

		/**
		 * @param {{ isVideo: boolean, onPreviousCall: function(): void, onSyncCall: function(): void }} options
		 * @return {DialogHeaderCallMenu}
		 */
		static create({ isVideo, onPreviousCall, onSyncCall })
		{
			return new this({ isVideo, onPreviousCall, onSyncCall });
		}

		/**
		 * @param {{ isVideo: boolean, onPreviousCall: function(): void, onSyncCall: function(): void }} options
		 */
		constructor({ isVideo, onPreviousCall, onSyncCall })
		{
			this.#isVideo = isVideo;
			this.#onPreviousCall = onPreviousCall;
			this.#onSyncCall = onSyncCall;
		}

		/**
		 * The native bar button is no view of the layout, so there is no ref to anchor to: a popup
		 * with no target opens in the top right corner, where the buttons of the header stand.
		 */
		open()
		{
			const menu = new PopupMenu({ items: this.#getItems() });

			menu.show({ position: PopupMenuPosition.TOP_RIGHT });
		}

		#getItems()
		{
			return [
				this.#getPreviousCallItem(),
				{
					id: 'sync-call',
					testId: 'dialog-header-call-menu-sync',
					title: Loc.getMessage('IMMOBILE_MESSENGER_DIALOG_HEADER_CALL_MENU_SYNC'),
					onItemSelected: () => this.#onSyncCall(),
				},
			];
		}

		#getPreviousCallItem()
		{
			if (this.#isVideo)
			{
				return {
					id: 'video-call',
					testId: 'dialog-header-call-menu-video',
					title: Loc.getMessage('IMMOBILE_MESSENGER_DIALOG_HEADER_CALL_MENU_VIDEO'),
					onItemSelected: () => this.#onPreviousCall(),
				};
			}

			return {
				id: 'audio-call',
				testId: 'dialog-header-call-menu-audio',
				title: Loc.getMessage('IMMOBILE_MESSENGER_DIALOG_HEADER_CALL_MENU_AUDIO'),
				onItemSelected: () => this.#onPreviousCall(),
			};
		}
	}

	module.exports = { DialogHeaderCallMenu };
});
