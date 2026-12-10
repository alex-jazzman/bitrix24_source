/**
 * @module im/messenger/controller/chat-composer/lib/area/thread-settings
 */
jn.define('im/messenger/controller/chat-composer/lib/area/thread-settings', (require, exports, module) => {
	const { Loc } = require('im/messenger/loc');
	const { Card } = require('ui-system/layout/card');
	const { SettingSelector } = require('ui-system/blocks/setting-selector');
	const { StageSelector, Icon } = require('ui-system/blocks/stage-selector');

	const { UserRole, DialogPermissions } = require('im/messenger/const');

	const { RolePicker } = require('im/messenger/controller/chat-composer/lib/role-picker');
	const { RuleDivider } = require('im/messenger/controller/chat-composer/lib/element/rule-divider');

	const RULE_TITLE_PHRASE = {
		[DialogPermissions.manageThreadCreate]: 'IMMOBILE_CHAT_COMPOSER_RULES_LIST_MANAGE_THREAD_CREATE_RULE_TITLE',
		[DialogPermissions.manageThreadPost]: 'IMMOBILE_CHAT_COMPOSER_RULES_LIST_MANAGE_THREAD_POST_RULE_TITLE',
	};

	/**
	 * The rows of the thread settings: the switch of the whole mechanics and the two rules under it.
	 * Shown both in the settings of a chat and in the form that creates one, so their composition,
	 * wording and dependency on the switch live here once (AC-040).
	 *
	 * The section gives out rows and no card of its own: the settings list puts them among the other
	 * rules of one card, while the create form gives them a card of their own.
	 *
	 * It holds no state either - the value shown is the one its host holds, because the two hosts
	 * answer a change differently: the settings wait for the server and take a refusal back, while the
	 * form only remembers what to send once the chat is created.
	 *
	 * The refs of the rows belong to the host for the same reason: both hosts build the section inside
	 * their own render, so a section of its own would start every redraw with an empty set, and the menu
	 * of a rule would open with no row to anchor to.
	 *
	 * @class ThreadSettingsSection
	 */
	class ThreadSettingsSection
	{
		/**
		 * @param {ThreadSettingsSectionProps} props
		 */
		constructor(props)
		{
			this.props = props;
			this.ruleRefs = props.ruleRefs ?? {};
		}

		/**
		 * @return {Array<object>}
		 */
		renderRows()
		{
			const rows = [this.renderThreadsEnabledSelector()];

			// while threads are off both rules change nothing: the dependent rules are hidden rather
			// than left inert, the way the web section of this setting does it
			if (!this.isThreadsEnabled())
			{
				return rows;
			}

			Object.keys(RULE_TITLE_PHRASE).forEach((rule) => {
				rows.push(RuleDivider(), this.renderRuleSelector(rule));
			});

			return rows;
		}

		renderThreadsEnabledSelector()
		{
			return Card(
				{ testId: 'CHAT_COMPOSER_RULES_LIST_THREADS_ENABLED' },
				SettingSelector({
					testId: 'CHAT_COMPOSER_RULES_LIST_THREADS_ENABLED',
					title: Loc.getMessage('IMMOBILE_CHAT_COMPOSER_RULES_LIST_THREADS_ENABLED_TITLE'),
					checked: this.isThreadsEnabled(),
					onClick: (checked) => this.props.callbacks.onChangeThreadsEnabled(checked),
				}),
			);
		}

		/**
		 * @param {string} rule
		 */
		renderRuleSelector(rule)
		{
			return View(
				{
					ref: (ref) => {
						if (ref)
						{
							this.ruleRefs[rule] = ref;
						}
					},
				},
				StageSelector({
					title: Loc.getMessage(RULE_TITLE_PHRASE[rule]),
					subtitle: RolePicker.getRoleTitle(this.getRole(rule), this.isChatType()),
					leftIconColor: '',
					rightIcon: Icon.CHEVRON_DOWN_SIZE_M,
					onClick: () => this.onRuleClick(rule),
				}),
			);
		}

		/**
		 * @param {string} rule
		 */
		onRuleClick(rule)
		{
			RolePicker.open({
				ref: this.ruleRefs[rule],
				currentRole: this.getRole(rule),
				isChatType: this.isChatType(),
				onSelect: (userRole) => this.props.callbacks.onChangeUserRoleInRule(rule, userRole),
			});
		}

		/**
		 * @desc An absent value is the server default: the switch is on and the rule admits everyone.
		 * @param {string} rule
		 * @return {UserRole}
		 */
		getRole(rule)
		{
			return this.props.permissions?.[rule] ?? UserRole.member;
		}

		/**
		 * @return {boolean}
		 */
		isThreadsEnabled()
		{
			return this.props.threadsEnabled !== false;
		}

		/**
		 * @return {boolean}
		 */
		isChatType()
		{
			return this.props.isChatType !== false;
		}
	}

	module.exports = { ThreadSettingsSection };
});
