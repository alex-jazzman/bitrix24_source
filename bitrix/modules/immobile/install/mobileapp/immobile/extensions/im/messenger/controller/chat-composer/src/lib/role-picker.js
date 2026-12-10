/**
 * @module im/messenger/controller/chat-composer/lib/role-picker
 */
jn.define('im/messenger/controller/chat-composer/lib/role-picker', (require, exports, module) => {
	const { Loc } = require('im/messenger/loc');
	const { UserRole } = require('im/messenger/const');
	const { UIMenu } = require('layout/ui/menu');
	const { LoggerManager } = require('im/messenger/lib/logger');

	const logger = LoggerManager.getInstance().getLogger('chat-composer--role-picker');

	/**
	 * The three roles a rule of a chat can be given to, and the menu that picks one of them. Shared by
	 * every rule of the composer: the list of roles, their wording and the mark of the current one are
	 * one and the same wherever a rule is shown.
	 */
	class RolePicker
	{
		/**
		 * @param {UserRole} role
		 * @param {boolean} isChatType - a chat speaks of participants, a channel of subscribers
		 * @return {string}
		 */
		getRoleTitle(role, isChatType)
		{
			switch (role)
			{
				case UserRole.guest:
				case UserRole.member:
					return this.#getAllRoleTitle(isChatType);
				case UserRole.manager:
					return Loc.getMessage('IMMOBILE_CHAT_COMPOSER_RULES_LIST_ROLE_OWNER_AND_MANAGERS_MSGVER_1');
				case UserRole.owner:
					return Loc.getMessage('IMMOBILE_CHAT_COMPOSER_RULES_LIST_ROLE_ONLY_OWNER');
				default:
					return this.#getAllRoleTitle(isChatType);
			}
		}

		/**
		 * @param {object} params
		 * @param {UserRole} params.currentRole
		 * @param {boolean} params.isChatType
		 * @param {function(UserRole): void} params.onSelect
		 * @param {function(): void} [params.onSelectCurrent] - a tap on the role already in force
		 * @return {Array<object>}
		 */
		getActions({ currentRole, isChatType, onSelect, onSelectCurrent })
		{
			const actions = [
				{
					id: UserRole.member,
					title: this.#getAllRoleTitle(isChatType),
					onItemSelected: () => onSelect(UserRole.member),
					showIcon: false,
					testId: 'CHAT_COMPOSER_RULES_LIST_CONTEXT_MENU_ALL',
				},
				{
					id: UserRole.manager,
					title: Loc.getMessage('IMMOBILE_CHAT_COMPOSER_RULES_LIST_ROLE_OWNER_AND_MANAGERS_MSGVER_1'),
					onItemSelected: () => onSelect(UserRole.manager),
					showIcon: false,
					testId: 'CHAT_COMPOSER_RULES_LIST_CONTEXT_MENU_OWNER_AND_MANAGERS',
				},
				{
					id: UserRole.owner,
					title: Loc.getMessage('IMMOBILE_CHAT_COMPOSER_RULES_LIST_ROLE_ONLY_OWNER'),
					onItemSelected: () => onSelect(UserRole.owner),
					showIcon: false,
					testId: 'CHAT_COMPOSER_RULES_LIST_CONTEXT_MENU_ONLY_OWNER',
				},
			];

			actions.forEach((action) => {
				if (action.id === currentRole)
				{
					// the role already in force changes nothing, but the tap must still close the menu:
					// the rules are looked through one after another, so this item is met on the way
					// eslint-disable-next-line no-param-reassign
					action.checked = true;
					// eslint-disable-next-line no-param-reassign
					action.onItemSelected = () => {
						logger.log('RolePicker.onItemSelected: the item has already been selected');
						onSelectCurrent?.();
					};
				}
			});

			return actions;
		}

		/**
		 * @param {object} params
		 * @param {LayoutComponent} params.ref - the row the menu is anchored to
		 * @param {UserRole} params.currentRole
		 * @param {boolean} params.isChatType
		 * @param {function(UserRole): void} params.onSelect
		 */
		open({ ref, currentRole, isChatType, onSelect })
		{
			logger.log('RolePicker.open current role:', currentRole);

			let menu = null;
			const actions = this.getActions({
				currentRole,
				isChatType,
				onSelect,
				onSelectCurrent: () => menu?.hide(),
			});

			menu = new UIMenu(actions);
			menu.show({ target: ref });
		}

		/**
		 * @param {boolean} isChatType
		 * @return {string}
		 */
		#getAllRoleTitle(isChatType)
		{
			return isChatType
				? Loc.getMessage('IMMOBILE_CHAT_COMPOSER_RULES_LIST_ROLE_ALL_PARTICIPANTS')
				: Loc.getMessage('IMMOBILE_CHAT_COMPOSER_RULES_LIST_ROLE_ALL_SUBSCRIBERS');
		}
	}

	module.exports = {
		RolePicker: new RolePicker(),
		RolePickerClass: RolePicker,
	};
});
