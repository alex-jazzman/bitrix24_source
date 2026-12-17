/**
 * @module im/messenger/controller/sidebar-v2/controller/openline/src/header-menu
 */
jn.define('im/messenger/controller/sidebar-v2/controller/openline/src/header-menu', (require, exports, module) => {
	const { Type } = require('type');
	const { OpenlineStatus } = require('im/messenger/const');

	const OpenlineSidebarMenuItemId = Object.freeze({
		pin: 'openline_pin',
		unpin: 'openline_unpin',
		openContact: 'openline_open_contact',
		openDeal: 'openline_open_deal',
		copyLink: 'openline_copy_link',
		spam: 'openline_spam',
	});

	/**
	 * @class OpenlineSidebarMenu
	 */
	class OpenlineSidebarMenu
	{
		/**
		 * @param {SidebarOpenlineMenuState} state
		 * @return {Array<(typeof OpenlineSidebarMenuItemId)[keyof typeof OpenlineSidebarMenuItemId]>}
		 */
		static buildItemIds({ session, crm, currentUserId, dialogOwnerId, canSpam })
		{
			const itemIds = [];

			if (OpenlineSidebarMenu.#canPin(session, currentUserId, dialogOwnerId))
			{
				itemIds.push(session.pinned === true ? OpenlineSidebarMenuItemId.unpin : OpenlineSidebarMenuItemId.pin);
			}

			if (OpenlineSidebarMenu.#isPositiveId(crm?.contactId))
			{
				itemIds.push(OpenlineSidebarMenuItemId.openContact);
			}

			if (OpenlineSidebarMenu.#isPositiveId(crm?.dealId))
			{
				itemIds.push(OpenlineSidebarMenuItemId.openDeal);
			}

			itemIds.push(OpenlineSidebarMenuItemId.copyLink);

			if (canSpam === true)
			{
				itemIds.push(OpenlineSidebarMenuItemId.spam);
			}

			return itemIds;
		}

		/**
		 * The server link when it is a portal-relative path, otherwise the details path by id, otherwise empty.
		 * @param {OpenlinesCrm|null} crm
		 * @param {OpenlinesCrmLinkKey} entity
		 * @return {string}
		 */
		static getCrmPath(crm, entity)
		{
			const link = crm?.links?.[entity];
			if (OpenlineSidebarMenu.#isPortalRelativePath(link))
			{
				return link;
			}

			const id = crm?.[`${entity}Id`];
			if (!OpenlineSidebarMenu.#isPositiveId(id))
			{
				return '';
			}

			return `/crm/${entity}/details/${id}/`;
		}

		/**
		 * @param {OpenlinesSessionModelState|null} session
		 * @param {number} currentUserId
		 * @param {number} dialogOwnerId
		 * @return {boolean}
		 */
		static #canPin(session, currentUserId, dialogOwnerId)
		{
			if (!OpenlineSidebarMenu.#isPositiveId(session?.id))
			{
				return false;
			}

			if (session.isClosed === true || session.status === OpenlineStatus.new)
			{
				return false;
			}

			return dialogOwnerId === currentUserId || session.operatorId === currentUserId;
		}

		/**
		 * The path is appended to the portal domain, so anything but a single leading slash could change the host.
		 * @param {unknown} path
		 * @return {boolean}
		 */
		static #isPortalRelativePath(path)
		{
			return Type.isStringFilled(path) && path.startsWith('/') && !path.startsWith('//');
		}

		/**
		 * @param {unknown} id
		 * @return {boolean}
		 */
		static #isPositiveId(id)
		{
			return Type.isNumber(id) && id > 0;
		}
	}

	module.exports = {
		OpenlineSidebarMenu,
		OpenlineSidebarMenuItemId,
	};
});
