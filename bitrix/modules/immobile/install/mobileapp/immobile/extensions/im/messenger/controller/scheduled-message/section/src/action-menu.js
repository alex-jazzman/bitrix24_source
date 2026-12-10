/**
 * @module im/messenger/controller/scheduled-message/section/src/action-menu
 */
jn.define('im/messenger/controller/scheduled-message/section/src/action-menu', (require, exports, module) => {
	const { Icon } = require('ui-system/blocks/icon');
	const { PopupMenu } = require('ui-system/popups/popup-menu');
	const { Loc } = require('im/messenger/loc');

	const TEST_ID_PREFIX = 'scheduled-message-section-item-menu';

	/**
	 * The identifier of an item is the changing part of its locator as well, so it is written the
	 * way locators are.
	 */
	const ActionId = Object.freeze({
		sendNow: 'send-now',
		reschedule: 'reschedule',
		copy: 'copy',
		delete: 'delete',
	});

	/**
	 * Menu of one record of the section: the composition, the order, the captions, the icons, the
	 * styling and the locators of the four items.
	 *
	 * What an item does the caller hands in - the operations belong to the screen that owns the
	 * record, and the menu is not the place to reach the server from.
	 *
	 * The order is the one of the product statement and not of the mock-up, and it does not depend
	 * on the state of the record: a record the server failed to send carries the same four items.
	 */
	class ScheduledMessageSectionActionMenu
	{
		/** @type {ScheduledMessageSectionActionMenuProps} */
		#props;

		/**
		 * @param {ScheduledMessageSectionActionMenuProps} props
		 */
		constructor(props)
		{
			this.#props = props;
		}

		/**
		 * @return {Array<ScheduledMessageSectionMenuItem>}
		 */
		getActions()
		{
			return [
				this.#createItem({
					id: ActionId.sendNow,
					title: Loc.getMessage('IMMOBILE_SCHEDULED_MESSAGE_SECTION_ITEM_MENU_SEND_NOW'),
					icon: Icon.SEND,
					onItemSelected: this.#props.onSendNow,
				}),
				this.#createItem({
					id: ActionId.reschedule,
					title: Loc.getMessage('IMMOBILE_SCHEDULED_MESSAGE_SECTION_ITEM_MENU_RESCHEDULE'),
					icon: Icon.CALENDAR_EMPTY,
					onItemSelected: this.#props.onReschedule,
				}),
				this.#createItem({
					id: ActionId.copy,
					title: Loc.getMessage('IMMOBILE_SCHEDULED_MESSAGE_SECTION_ITEM_MENU_COPY'),
					icon: Icon.COPY,
					onItemSelected: this.#props.onCopy,
				}),
				this.#createItem({
					id: ActionId.delete,
					title: Loc.getMessage('IMMOBILE_SCHEDULED_MESSAGE_SECTION_ITEM_MENU_DELETE'),
					icon: Icon.TRASHCAN,
					onItemSelected: this.#props.onDelete,
					destructive: true,
				}),
			];
		}

		/**
		 * The menu is built anew for every showing, so its items always speak of the record as it is
		 * now - a record that has changed its state under an open screen leaves nothing stale behind.
		 *
		 * @param {object} target ref of the row the menu is anchored to
		 */
		show(target)
		{
			new PopupMenu(this.getActions()).show({ target });
		}

		/**
		 * The identifier of the record closes every locator of the menu: it is the only changing part
		 * of them.
		 *
		 * @param {string} actionId
		 * @return {string}
		 */
		getTestId(actionId)
		{
			return `${TEST_ID_PREFIX}-${actionId}-${this.#props.scheduledMessage.id}`;
		}

		/**
		 * @param {ScheduledMessageSectionMenuItemParams} params
		 * @return {ScheduledMessageSectionMenuItem}
		 */
		#createItem({ id, title, icon, onItemSelected, destructive = false })
		{
			return {
				id,
				testId: this.getTestId(id),
				title,
				iconName: icon,
				destructive,
				onItemSelected,
			};
		}
	}

	module.exports = { ScheduledMessageSectionActionMenu };
});
