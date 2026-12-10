/**
 * @module im/messenger/controller/sidebar-v2/ui/primary-button/factory
 */
jn.define('im/messenger/controller/sidebar-v2/ui/primary-button/factory', (require, exports, module) => {
	const { Type } = require('type');
	const { Icon } = require('assets/icons');
	const { Color, Indent } = require('tokens');
	const { Text6 } = require('ui-system/typography/text');
	const { SpinnerLoader } = require('layout/ui/loaders/spinner');
	const { Loc } = require('im/messenger/controller/sidebar-v2/loc');
	const { SidebarPrimaryActionButtonId } = require('im/messenger/controller/sidebar-v2/const');
	const { ChatEntityType } = require('im/messenger/const');
	const { SidebarAvatar } = require('im/messenger/controller/sidebar-v2/ui/sidebar-avatar');

	const ChatEntityLinkParams = Object.freeze({
		[ChatEntityType.tasks]: {
			title: Loc.getMessage('IMMOBILE_SIDEBAR_V2_COMMON_BUTTON_OPEN_TASK'),
			icon: Icon.CIRCLE_CHECK_FORWARD,
		},
		[ChatEntityType.calendar]: {
			title: Loc.getMessage('IMMOBILE_SIDEBAR_V2_COMMON_BUTTON_OPEN_MEETING'),
			icon: Icon.CALENDAR_SHARE,
		},
		[ChatEntityType.sonetGroup]: {
			title: Loc.getMessage('IMMOBILE_SIDEBAR_V2_COMMON_BUTTON_OPEN_GROUP'),
			icon: Icon.MOVE_TO,
		},
		[ChatEntityType.mail]: {
			title: Loc.getMessage('IMMOBILE_SIDEBAR_V2_COMMON_BUTTON_OPEN_MAIL'),
			icon: Icon.MAIL_SEND,
		},
		[ChatEntityType.contact]: {
			title: Loc.getMessage('IMMOBILE_SIDEBAR_V2_COMMON_BUTTON_OPEN_CONTACT'),
			icon: Icon.CONTACT_SEND,
		},
		[ChatEntityType.deal]: {
			title: Loc.getMessage('IMMOBILE_SIDEBAR_V2_COMMON_BUTTON_OPEN_DEAL'),
			icon: Icon.HANDSHAKE_SEND,
		},
		[ChatEntityType.lead]: {
			title: Loc.getMessage('IMMOBILE_SIDEBAR_V2_COMMON_BUTTON_OPEN_LEAD'),
			icon: Icon.LEAD_SEND,
		},
		[ChatEntityType.dynamic]: {
			title: Loc.getMessage('IMMOBILE_SIDEBAR_V2_COMMON_BUTTON_OPEN_DYNAMIC_ELEMENT'),
			icon: Icon.MY_DEALS_SEND,
		},
		[ChatEntityType.company]: {
			title: Loc.getMessage('IMMOBILE_SIDEBAR_V2_COMMON_BUTTON_OPEN_COMPANY'),
			icon: Icon.COMPANY_SEND,
		},
		[ChatEntityType.vibecodeApp]: {
			title: Loc.getMessage('IMMOBILE_SIDEBAR_V2_COMMON_BUTTON_OPEN_VIBECODE_APP'),
			icon: Icon.APPS,
		},
	});

	const createSearchButton = ({ onClick, ...rest }) => ({
		id: SidebarPrimaryActionButtonId.SEARCH,
		icon: Icon.SEARCH,
		title: Loc.getMessage('IMMOBILE_SIDEBAR_V2_COMMON_BUTTON_SEARCH'),
		onClick,
		...rest,
	});

	const createMuteButton = ({ onClick, muted, ...rest }) => ({
		id: SidebarPrimaryActionButtonId.MUTE,
		testIdSuffix: muted ? 'muted' : 'unmuted',
		icon: muted ? Icon.NOTIFICATION_OFF : Icon.NOTIFICATION,
		title: Loc.getMessage('IMMOBILE_SIDEBAR_V2_COMMON_BUTTON_MUTE'),
		onClick,
		...rest,
	});

	const createVideoCallButton = ({ onClick, disabled, ...rest }) => ({
		id: SidebarPrimaryActionButtonId.VIDEO_CALL,
		icon: Icon.RECORD_VIDEO,
		title: Loc.getMessage('IMMOBILE_SIDEBAR_V2_COMMON_BUTTON_VIDEO_CALL'),
		onClick,
		disabled,
		...rest,
	});

	const createAudioCallButton = ({ onClick, disabled, ...rest }) => ({
		id: SidebarPrimaryActionButtonId.AUDIO_CALL,
		icon: Icon.PHONE_UP,
		title: Loc.getMessage('IMMOBILE_SIDEBAR_V2_COMMON_BUTTON_AUDIO_CALL'),
		onClick,
		disabled,
		...rest,
	});

	const createAutoDeleteButton = ({ onClick, selected, ...rest }) => {
		return {
			id: SidebarPrimaryActionButtonId.MESSAGE_AUTO_DELETE,
			icon: Icon.TIMER_DOT,
			title: Loc.getMessage('IMMOBILE_SIDEBAR_V2_COMMON_BUTTON_AUTO_DELETE'),
			onClick,
			selected,
			...rest,
		};
	};

	/**
	 * @param {object} props
	 * @param {Function} props.onClick
	 * @param {number|string} [props.counter]
	 * @return {SidebarPrimaryActionButton}
	 */
	const createScheduledMessagesButton = ({ onClick, counter, ...rest }) => ({
		id: SidebarPrimaryActionButtonId.SCHEDULED_MESSAGES,
		icon: Icon.PLANNING_2,
		title: Loc.getMessage('IMMOBILE_SIDEBAR_V2_COMMON_BUTTON_SCHEDULED_MESSAGES'),
		counter,
		// the overflow counter comes as a ready string and has to reach the badge as it is:
		// on its own BadgeCounter folds everything above 99 into '99+'
		showRawValue: Type.isString(counter),
		onClick,
		...rest,
	});

	const createCopilotRoleButton = ({
		onClick, disabled, selected, dialogId, copilotBotId, chatId, ahaMoment, ...rest
	}) => {
		const title = Loc.getMessage('IMMOBILE_SIDEBAR_V2_COMMON_BUTTON_COPILOT_ROLE_MSGVER_1');
		const id = SidebarPrimaryActionButtonId.COPILOT_ROLE;

		return {
			id,
			icon: Icon.COPILOT,
			title,
			onClick,
			selected,
			ahaMoment,
			renderCustomContent: () => [
				SidebarAvatar({
					dialogId: copilotBotId ?? dialogId,
					options: { chatId },
					size: 32,
					isNotes: false,
					style: {
						marginBottom: 4,
					},
				}),
				Text6({
					testId: `${id}-text`,
					color: disabled ? Color.base5 : Color.base1,
					text: title,
					numberOfLines: 1,
					ellipsize: 'end',
					style: {
						marginBottom: Indent.M.toNumber(),
					},
				}),
			],
			...rest,
		};
	};

	const createCopilotModelButton = ({ onClick, disabled, selected, ...rest }) => {
		const title = Loc.getMessage('IMMOBILE_SIDEBAR_V2_COMMON_BUTTON_COPILOT_MODEL');
		const id = SidebarPrimaryActionButtonId.COPILOT_MODEL;

		return {
			id,
			icon: Icon.COPILOT,
			title,
			onClick,
			selected,
			...rest,
		};
	};

	const createCopilotChangeModelStateButton = ({ onClick, disabled, selected, title, ...rest }) => {
		const stateTitle = title ?? Loc.getMessage('IMMOBILE_SIDEBAR_V2_COMMON_BUTTON_COPILOT_MODEL');
		const id = SidebarPrimaryActionButtonId.COPILOT_MODEL;

		return {
			id,
			icon: Icon.COPILOT,
			title: stateTitle,
			onClick,
			selected,
			renderCustomContent: () => [
				View(
					{
						style: {
							width: '100%',
							height: '100%',
							alignItems: 'center',
							justifyContent: 'center',
						},
					},
					SpinnerLoader({ size: 32 }),
				),
			],
			...rest,
		};
	};

	/**
	 * @param {object} props
	 * @param {string} props.entityType
	 * @param {Function} props.onClick
	 * @return {SidebarPrimaryActionButton|null}
	 */
	const createEntityButton = ({ entityType, onClick, ...rest }) => {
		const params = ChatEntityLinkParams[entityType];
		if (!Type.isPlainObject(params))
		{
			return null;
		}

		const { title, icon } = params;

		return {
			id: SidebarPrimaryActionButtonId.ENTITY_LINK,
			icon,
			title,
			onClick,
			selected: false,
			...rest,
		};
	};

	module.exports = {
		createEntityButton,
		createSearchButton,
		createMuteButton,
		createVideoCallButton,
		createAudioCallButton,
		createAutoDeleteButton,
		createScheduledMessagesButton,
		createCopilotRoleButton,
		createCopilotModelButton,
		createCopilotChangeModelStateButton,
	};
});
