/**
 * @module im/messenger/controller/chat-composer/lib/view/rules-list
 */
jn.define('im/messenger/controller/chat-composer/lib/view/rules-list', (require, exports, module) => {
	const { Area } = require('ui-system/layout/area');
	const { Card } = require('ui-system/layout/card');
	const { Loc } = require('im/messenger/loc');
	const { isEqual } = require('utils/object');
	const { StageSelector, Icon } = require('ui-system/blocks/stage-selector');
	const { DialogPermissions } = require('im/messenger/const');
	const { DialogType } = require('im/messenger/const');
	const { DialogHelper } = require('im/messenger/lib/helper');
	const { Feature } = require('im/messenger/lib/feature');

	const { RolePicker } = require('im/messenger/controller/chat-composer/lib/role-picker');
	const { RuleDivider } = require('im/messenger/controller/chat-composer/lib/element/rule-divider');
	const { ThreadSettingsSection } = require('im/messenger/controller/chat-composer/lib/area/thread-settings');

	/**
	 * @class RulesListView
	 * @typedef {LayoutComponent<RulesListViewProps, RulesListViewState>} RulesListView
	 */
	class RulesListView extends LayoutComponent
	{
		/**
		 * @constructor
		 * @param {RulesListViewProps} props
		 */
		constructor(props)
		{
			super(props);

			this.state = {
				...this.props.permissions,
				threadsEnabled: this.props.threadsEnabled !== false,
			};
			// the thread section is rebuilt on every render, the store of its row refs is not: the rows
			// of this list keep their own refs on the view for the same reason
			this.threadRuleRefs = {};
		}

		shouldComponentUpdate(nextProps, nextState)
		{
			return !isEqual(this.props, nextProps) || !isEqual(this.state, nextState);
		}

		render()
		{
			return Area(
				{ isFirst: true },
				Card(
					{ border: true, excludePaddingSide: { all: true } },
					this.renderAddUserRuleSelector(),
					this.renderDivider(),
					...this.renderManageGuestInvitesRuleSelectorWithDivider(),
					this.renderRemoveUserRuleSelector(),
					this.renderDivider(),
					...this.renderEntityRuleSelectors(),
					...this.renderThreadSettingsWithDivider(),
				),
			);
		}

		renderEntityRuleSelectors()
		{
			if (this.isChatType())
			{
				return this.renderChatRuleSelectors();
			}

			return this.renderChannelRuleSelectors();
		}

		renderChatRuleSelectors()
		{
			return [
				this.renderChangeDecorRuleSelector(),
				this.renderDivider(),
				this.renderSendMessageRuleSelector(),
			];
		}

		renderChannelRuleSelectors()
		{
			return [this.renderAddPublicationRuleSelector()];
		}

		renderAddUserRuleSelector()
		{
			return View(
				{
					ref: (ref) => {
						if (ref)
						{
							this.selectorAddRef = ref;
						}
					},
				},
				StageSelector({
					title: this.getAddUserRuleSelectorTitle(),
					subtitle: this.getLocByPermissions(this.state.manageUsersAdd),
					leftIconColor: '',
					rightIcon: Icon.CHEVRON_DOWN_SIZE_M,
					onClick: () => this.onRuleClick(
						DialogPermissions.manageUsersAdd,
						this.state.manageUsersAdd,
						this.selectorAddRef,
					),
				}),
			);
		}

		renderRemoveUserRuleSelector()
		{
			return View(
				{
					ref: (ref) => {
						if (ref)
						{
							this.selectorRemoveRef = ref;
						}
					},
				},
				StageSelector({
					title: this.getRemoveUserRuleSelectorTitle(),
					subtitle: this.getLocByPermissions(this.state.manageUsersDelete),
					leftIconColor: '',
					rightIcon: Icon.CHEVRON_DOWN_SIZE_M,
					onClick: () => this.onRuleClick(
						DialogPermissions.manageUsersDelete,
						this.state.manageUsersDelete,
						this.selectorRemoveRef,
					),
				}),
			);
		}

		renderChangeDecorRuleSelector()
		{
			return View(
				{
					ref: (ref) => {
						if (ref)
						{
							this.selectorChangeDecorRef = ref;
						}
					},
				},
				StageSelector({
					title: Loc.getMessage('IMMOBILE_CHAT_COMPOSER_RULES_LIST_CHANGE_DECOR_RULE_TITLE'),
					subtitle: this.getLocByPermissions(this.state.manageUi),
					leftIconColor: '',
					rightIcon: Icon.CHEVRON_DOWN_SIZE_M,
					onClick: () => this.onRuleClick(
						DialogPermissions.manageUi,
						this.state.manageUi,
						this.selectorChangeDecorRef,
					),
				}),
			);
		}

		renderSendMessageRuleSelector()
		{
			return View(
				{
					ref: (ref) => {
						if (ref)
						{
							this.selectorSendMessageRef = ref;
						}
					},
				},
				StageSelector({
					title: Loc.getMessage('IMMOBILE_CHAT_COMPOSER_RULES_LIST_SEND_MESSAGE_RULE_TITLE'),
					subtitle: this.getLocByPermissions(this.state.manageMessages),
					leftIconColor: '',
					rightIcon: Icon.CHEVRON_DOWN_SIZE_M,
					onClick: () => this.onRuleClick(
						DialogPermissions.manageMessages,
						this.state.manageMessages,
						this.selectorSendMessageRef,
					),
				}),
			);
		}

		renderManageGuestInvitesRuleSelectorWithDivider()
		{
			if (!Feature.isChatWithGuestsAvailable || !this.isChatType())
			{
				return [];
			}

			return [
				this.renderManageGuestInvitesRuleSelector(),
				this.renderDivider(),
			];
		}

		renderManageGuestInvitesRuleSelector()
		{
			return View(
				{
					ref: (ref) => {
						if (ref)
						{
							this.selectorManageGuestInvitesRef = ref;
						}
					},
				},
				StageSelector({
					title: Loc.getMessage('IMMOBILE_CHAT_COMPOSER_RULES_LIST_MANAGE_GUEST_INVITES_RULE_TITLE'),
					subtitle: this.getLocByPermissions(this.state.manageGuestInvites),
					leftIconColor: '',
					rightIcon: Icon.CHEVRON_DOWN_SIZE_M,
					onClick: () => this.onRuleClick(
						DialogPermissions.manageGuestInvites,
						this.state.manageGuestInvites,
						this.selectorManageGuestInvitesRef,
					),
				}),
			);
		}

		renderAddPublicationRuleSelector()
		{
			return View(
				{
					ref: (ref) => {
						if (ref)
						{
							this.selectorAddPublicationRef = ref;
						}
					},
				},
				StageSelector({
					title: Loc.getMessage('IMMOBILE_CHAT_COMPOSER_RULES_LIST_ADD_PUBLICATION_RULE_TITLE'),
					subtitle: this.getLocByPermissions(this.state.manageMessages),
					leftIconColor: '',
					rightIcon: Icon.CHEVRON_DOWN_SIZE_M,
					onClick: () => this.onRuleClick(
						DialogPermissions.manageMessages,
						this.state.manageMessages,
						this.selectorAddPublicationRef,
					),
				}),
			);
		}

		/**
		 * @return {Array<LayoutComponent|object>}
		 */
		renderThreadSettingsWithDivider()
		{
			if (!this.hasThreadSettings())
			{
				return [];
			}

			return [this.renderDivider(), ...this.buildThreadSettingsSection().renderRows()];
		}

		/**
		 * @return {ThreadSettingsSection}
		 */
		buildThreadSettingsSection()
		{
			return new ThreadSettingsSection({
				threadsEnabled: this.state.threadsEnabled,
				isChatType: this.isChatType(),
				ruleRefs: this.threadRuleRefs,
				permissions: {
					[DialogPermissions.manageThreadCreate]: this.state[DialogPermissions.manageThreadCreate],
					[DialogPermissions.manageThreadPost]: this.state[DialogPermissions.manageThreadPost],
				},
				callbacks: {
					onChangeThreadsEnabled: (checked) => this.onThreadsEnabledClick(checked),
					onChangeUserRoleInRule: (rule, userRole) => this.changeUserRoleHandler(rule, userRole),
				},
			});
		}

		renderDivider()
		{
			return RuleDivider();
		}

		/**
		 * @desc The chat keeps thread settings of its own. Mirrors the server Chat::ownsThreadSettings(),
		 * the very condition at which the fields of the setting are sent, so the section shows exactly
		 * where a change has an owner to be stored on.
		 * The type check of the guest rule is deliberately not reused: it admits [chat, open] alone,
		 * while threads reach chats of projects, tasks and meetings as well.
		 * @return {boolean}
		 */
		hasThreadSettings()
		{
			return DialogHelper.createByDialogId(this.props.dialogId)?.hostsThreads === true;
		}

		/**
		 * @return {boolean}
		 */
		isChatType()
		{
			return [DialogType.chat, DialogType.open].includes(this.props.dialogType);
		}

		getAddUserRuleSelectorTitle()
		{
			return this.isChatType()
				? Loc.getMessage('IMMOBILE_CHAT_COMPOSER_RULES_LIST_GROUP_CHAT_ADD_USER_RULE_TITLE')
				: Loc.getMessage('IMMOBILE_CHAT_COMPOSER_RULES_LIST_CHANNEL_ADD_USER_RULE_TITLE');
		}

		getRemoveUserRuleSelectorTitle()
		{
			return this.isChatType()
				? Loc.getMessage('IMMOBILE_CHAT_COMPOSER_RULES_LIST_GROUP_CHAT_REMOVE_USER_RULE_TITLE')
				: Loc.getMessage('IMMOBILE_CHAT_COMPOSER_RULES_LIST_CHANNEL_REMOVE_USER_RULE_TITLE');
		}

		/**
		 * @param {UserRole} permission
		 * @return {string}
		 */
		getLocByPermissions(permission)
		{
			return RolePicker.getRoleTitle(permission, this.isChatType());
		}

		/**
		 * @param {string} rule
		 * @param {UserRole} userRule
		 * @param {LayoutComponent} ref
		 */
		onRuleClick(rule, userRule, ref)
		{
			RolePicker.open({
				ref,
				currentRole: userRule,
				isChatType: this.isChatType(),
				onSelect: (userRole) => this.changeUserRoleHandler(rule, userRole),
			});
		}

		/**
		 * @param {string} rule
		 * @param {UserRole} userRole
		 * @void
		 */
		async changeUserRoleHandler(rule, userRole)
		{
			this.props.callbacks.onChangeUserRoleInRule(rule, userRole);
		}

		/**
		 * @desc The switch moves at once, unlike a rule that waits for the server: the switcher has
		 * already redrawn itself by the time the handler runs, and the dependent rules follow it. A
		 * refusal is taken back here, because a chat whose value did not change publishes no update.
		 * @param {boolean} threadsEnabled
		 * @void
		 */
		async onThreadsEnabledClick(threadsEnabled)
		{
			this.setState({ threadsEnabled });

			const isApplied = await this.props.callbacks.onChangeThreadsEnabled(threadsEnabled);
			if (isApplied !== true)
			{
				this.setState({ threadsEnabled: !threadsEnabled });
			}
		}
	}

	module.exports = { RulesListView };
});
