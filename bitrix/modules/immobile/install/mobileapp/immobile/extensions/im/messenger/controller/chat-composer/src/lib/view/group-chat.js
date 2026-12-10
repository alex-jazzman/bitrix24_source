/**
 * @module im/messenger/controller/chat-composer/lib/view/group-chat
 */
jn.define('im/messenger/controller/chat-composer/lib/view/group-chat', (require, exports, module) => {
	const { Loc } = require('im/messenger/loc');
	const { Type } = require('type');
	const { isEqual } = require('utils/object');
	const { Color, Indent } = require('tokens');
	const { Icon } = require('ui-system/blocks/icon');
	const { Box } = require('ui-system/layout/box');
	const { Card } = require('ui-system/layout/card');
	const { Area } = require('ui-system/layout/area');
	const { Button, ButtonSize } = require('ui-system/form/buttons/button');
	const { BoxFooter } = require('ui-system/layout/dialog-footer');

	const { DialogType } = require('im/messenger/const');
	const { Feature } = require('im/messenger/lib/feature');

	const { DialogInfo } = require('im/messenger/controller/chat-composer/lib/area/dialog-info');
	const { SettingsPanel } = require('im/messenger/controller/chat-composer/lib/area/settings-panel');
	const { MessagesAutoDeletePanel } = require('im/messenger/controller/chat-composer/lib/area/messages-auto-delete');
	const { ThreadSettingsSection } = require('im/messenger/controller/chat-composer/lib/area/thread-settings');
	const { ComposerDialogType } = require('im/messenger/controller/chat-composer/lib/const');
	const { participantsAction, managersAction, rulesAction } = require('im/messenger/controller/chat-composer/lib/actions');
	const { ParticipantsList } = require('im/messenger/controller/chat-composer/lib/area/participants-list');

	/**
	 * @class GroupChatView
	 * @typedef {LayoutComponent<GroupChatViewProps, GroupChatViewState>} GroupChatView
	 */
	class GroupChatView extends LayoutComponent
	{
		static openToCreate(props)
		{
			return new this({
				...props,
				isCreate: true,
			});
		}

		static openToEdit(props)
		{
			return new this({
				...props,
				isCreate: false,
			});
		}

		constructor(props)
		{
			super(props);
			this.state = {
				name: props.title,
				description: props.description,
				avatar: props.avatar,
				type: props.type,
				userCounter: props.userCounter,
				managerCounter: props.managerCounter,
				permissions: props.permissions,
				isInputChanged: false,
				updateDialogInfoState: false,
				threadsEnabled: true,
				threadPermissions: {},
			};
			this.stateDialogInfo = {
				title: props.title,
				description: props.description,
				inputRef: null,
				messagesAutoDeleteDelay: 0,
			};
			// the rows of the thread section are rebuilt on every render, the store of their refs is not:
			// the menu of a rule opens after a redraw and has to find the row it is anchored to
			this.threadRuleRefs = {};
		}

		componentWillUnmount()
		{
			this.props.callbacks.onDestroy();
		}

		shouldComponentUpdate(nextProps, nextState)
		{
			return !isEqual(this.props, nextProps) || !isEqual(this.state, nextState);
		}

		render()
		{
			return Box(
				{
					withScroll: false,
					footer: this.renderCreateFooter() || this.renderDoneFooter(),
					resizableByKeyboard: true,
					onClick: this.onClickBox.bind(this),
				},
				this.renderEntityInfo(),
				this.renderMessagesAutoDeletePanel(),
				this.renderThreadSettingsPanel(),
				this.props.isCreate
					? this.renderParticipantsList()
					: this.renderSettingsPanel()
				,
			);
		}

		/**
		 * @desc The thread settings of a chat being created. The chat does not exist yet, so the sign of
		 * thread capability the settings screen asks for is unavailable - and unnecessary: this form
		 * creates a plain group chat, which admits threads by the server registry of relations whatever
		 * its place in the tree, so the flag alone decides. The settings of an existing chat keep their
		 * own section in the rules list.
		 */
		renderThreadSettingsPanel()
		{
			if (!this.props.isCreate || !Feature.isChatThreadsAvailable)
			{
				return null;
			}

			return Area(
				{},
				Card(
					{ border: true, excludePaddingSide: { all: true } },
					...this.buildThreadSettingsSection().renderRows(),
				),
			);
		}

		/**
		 * @return {ThreadSettingsSection}
		 */
		buildThreadSettingsSection()
		{
			return new ThreadSettingsSection({
				threadsEnabled: this.state.threadsEnabled,
				permissions: this.state.threadPermissions,
				ruleRefs: this.threadRuleRefs,
				callbacks: {
					onChangeThreadsEnabled: this.onChangeThreadsEnabled.bind(this),
					onChangeUserRoleInRule: this.onChangeThreadRule.bind(this),
				},
			});
		}

		renderMessagesAutoDeletePanel()
		{
			if (
				!this.props.isCreate
				|| !Feature.isMessagesAutoDeleteNativeAvailable
			)
			{
				return null;
			}

			return new MessagesAutoDeletePanel({
				onChange: this.onChangeMessagesAutoDeleteDelay.bind(this),
			});
		}

		renderCreateFooter()
		{
			if (!this.props.isCreate)
			{
				return null;
			}

			return this.renderBoxFooter(
				{
					locKeyboardButton: Loc.getMessage('IMMOBILE_CHAT_COMPOSER_FOOTER_CREATE_BUTTON'),
					locBottomButton: Loc.getMessage('IMMOBILE_CHAT_COMPOSER_FOOTER_CREATE_BUTTON'),
					onClick: this.onClickCreateButton.bind(this),
				},
			);
		}

		renderDoneFooter()
		{
			if (this.state.isInputChanged === false)
			{
				return null;
			}

			return this.renderBoxFooter(
				{
					locKeyboardButton: Loc.getMessage('IMMOBILE_CHAT_COMPOSER_FOOTER_DONE_BUTTON'),
					locBottomButton: Loc.getMessage('IMMOBILE_CHAT_COMPOSER_FOOTER_DONE_BUTTON'),
					isShowKeyboard: true,
					onClick: this.onClickDoneButton.bind(this),
				},
			);
		}

		renderBoxFooter({ locKeyboardButton, locBottomButton, onClick, isShowKeyboard = false })
		{
			const { safeArea } = this.props;

			return BoxFooter(
				{
					safeArea,
					isShowKeyboard,
					keyboardButton: {
						text: locKeyboardButton,
						color: Color.baseWhiteFixed,
						onClick,
					},
				},
				Button({
					testId: 'BUTTON_SAVE',
					text: locBottomButton,
					stretched: true,
					size: ButtonSize.L,
					onClick,
				}),
			);
		}

		renderEntityInfo()
		{
			const dialogInfoProps = {
				title: {
					placeholder: Loc.getMessage('IMMOBILE_CHAT_COMPOSER_DIALOG_INFO_TITLE_INPUT_PLACEHOLDER'),
					value: this.props.isCreate ? '' : this.state.name,
					onChange: this.onChangeTextInput.bind(this),
					onFocusTitle: this.onFocusTextInput.bind(this),
				},
				avatar: {
					type: ComposerDialogType.groupChat,
					preview: this.props.isCreate ? '' : this.state.avatar,
					canClick: true,
					onChange: this.onChangeAvatar.bind(this),
				},
				description: {
					placeholder: Loc.getMessage('IMMOBILE_CHAT_COMPOSER_DIALOG_INFO_DESCRIPTION_INPUT_PLACEHOLDER_CHAT'),
					value: this.props.isCreate ? '' : this.state.description,
					onChange: this.onChangeTextInput.bind(this),
					onFocusDesc: this.onFocusTextInput.bind(this),
				},
				shouldForceUpdateState: this.state.updateDialogInfoState,
			};

			if (this.props.isCreate || !this.state.permissions.update)
			{
				delete dialogInfoProps.description;
			}

			if (this.state.type === DialogType.copilot)
			{
				dialogInfoProps.avatar.canClick = false;
			}

			return new DialogInfo(dialogInfoProps);
		}

		renderSettingsPanel()
		{
			if (this.props.isCreate)
			{
				return null;
			}

			if (!this.props.isCreate && !this.state.permissions.update)
			{
				return null;
			}

			const actionList = this.createActionList();

			return View(
				{
					style: {
						marginTop: Indent.XL4.toNumber(),
						paddingRight: Indent.XL3.toNumber(),
						paddingLeft: Indent.XL3.toNumber(),
					},
				},
				new SettingsPanel({
					actionList,
				}),
			);
		}

		renderParticipantsList()
		{
			return new ParticipantsList({
				items: this.props.participantsList,
			});
		}

		createActionList()
		{
			return [
				participantsAction(
					{
						title: Loc.getMessage('IMMOBILE_CHAT_COMPOSER_SETTING_ACTION_PARTICIPANTS_TITLE'),
						subtitle: this.getParticipantCountSubtitle(this.state.userCounter),
						icon: this.getActionIcon(),
						onClick: this.props.callbacks.onClickParticipantAction,
					},
				),
				managersAction(
					{
						subtitle: this.getManagerCountSubtitle(this.state.managerCounter),
						icon: this.getActionIcon(),
						onClick: this.props.callbacks.onClickManagersAction,
					},
				),
				rulesAction(
					{
						icon: this.getActionIcon(),
						divider: false,
						onClick: this.props.callbacks.onClickRulesAction,
					},
				),
			];
		}

		/**
		 * @return {Icon}
		 */
		getActionIcon()
		{
			return Icon.CHEVRON_TO_THE_RIGHT;
		}

		/**
		 * @param {number} participantCounter
		 * @return {string}
		 */
		getParticipantCountSubtitle(participantCounter)
		{
			return Loc.getMessagePlural(
				'IMMOBILE_CHAT_COMPOSER_SETTING_ACTION_PARTICIPANTS_SUBTITLE',
				participantCounter,
				{
					'#COUNT#': participantCounter,
				},
			);
		}

		/**
		 * @param {number} managerCounter
		 * @return {string}
		 */
		getManagerCountSubtitle(managerCounter)
		{
			return Loc.getMessagePlural(
				'IMMOBILE_CHAT_COMPOSER_SETTING_ACTION_MANAGERS_SUBTITLE_MSGVER_1',
				managerCounter,
				{
					'#COUNT#': managerCounter,
				},
			);
		}

		/**
		 * @param {EntityInfoChangeEvent} inputState
		 */
		onChangeTextInput(inputState)
		{
			if (inputState?.isInputChanged !== this.state.isInputChanged)
			{
				this.setState({ ...this.state, isInputChanged: inputState.isInputChanged, updateDialogInfoState: false });
			}
			this.stateDialogInfo = inputState; // this state is not set in this.setState() to optimize the amount of rendering
		}

		/**
		 * @param {LayoutComponent} inputRef
		 */
		onFocusTextInput({ inputRef })
		{
			this.stateDialogInfo.inputRef = inputRef;
		}

		onClickDoneButton()
		{
			const changedFields = {};
			const newState = {};
			if (this.stateDialogInfo.title !== this.state.name)
			{
				changedFields.title = this.stateDialogInfo.title.trim();
				newState.name = this.stateDialogInfo.title.trim();
			}

			if (!Type.isNil(this.stateDialogInfo.description) && this.stateDialogInfo.description !== this.state.description)
			{
				changedFields.description = this.stateDialogInfo.description.trim();
				newState.description = this.stateDialogInfo.description.trim();
			}

			this.stateDialogInfo.inputRef?.blur({ hideKeyboard: true });
			this.setState({
				...this.state,
				...newState,
				isInputChanged: false,
				updateDialogInfoState: true,
			});
			this.props.callbacks?.onClickDoneButton(changedFields);
		}

		onClickCreateButton()
		{
			this.props.callbacks?.onClickCreateButton({ ...this.stateDialogInfo, avatar: this.state.avatar });
		}

		onClickBox()
		{
			this.stateDialogInfo?.inputRef?.blur?.({ hideKeyboard: true });
		}

		/**
		 * @param {object} event
		 * @param {string} event.avatar
		 * @param {string} event.preview
		 */
		onChangeAvatar(event)
		{
			this.props.callbacks?.onChangeAvatar(event.avatar, event.preview);
		}

		/**
		 * @param {string} delay
		 */
		onChangeMessagesAutoDeleteDelay(delay)
		{
			this.props.callbacks?.onChangeMessagesAutoDeleteDelay(delay);
		}

		/**
		 * @desc The switch of a chat being created takes at once: there is no chat to ask and nothing
		 * to take back.
		 * @param {boolean} threadsEnabled
		 */
		onChangeThreadsEnabled(threadsEnabled)
		{
			this.setState({ threadsEnabled });
			this.props.callbacks?.onChangeThreadsEnabled(threadsEnabled);
		}

		/**
		 * @param {string} rule
		 * @param {UserRole} userRole
		 */
		onChangeThreadRule(rule, userRole)
		{
			this.setState({ threadPermissions: { ...this.state.threadPermissions, [rule]: userRole } });
			this.props.callbacks?.onChangeThreadRule(rule, userRole);
		}
	}

	module.exports = { GroupChatView };
});
