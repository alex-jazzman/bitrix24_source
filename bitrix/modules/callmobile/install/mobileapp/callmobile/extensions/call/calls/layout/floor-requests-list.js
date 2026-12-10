/*
* @module call/calls/layout/floor-requests-list
*/
jn.define('call/calls/layout/floor-requests-list', (require, exports, module) => {
	const { Color, Corner } = require('tokens');
	const { Avatar } = require('ui-system/blocks/avatar');
	const { CallSettingsManager } = require('call/settings-manager');
	const { ManageTab } = require('call/calls/layout/manage-tab');
	const { isChatModeratorParticipant } = require('src/comparators');
	const Utils = require('src/util');

	const Events = {
		onAllowSpeakPermission: 'onAllowSpeakPermission',
	};

	const Icons = {
		emptyAvatar: '<svg width="55" height="54" viewBox="0 0 55 54" fill="none" xmlns="http://www.w3.org/2000/svg"><circle cx="27.5" cy="27" r="26.7" fill="#C4C4C4"/><path fill-rule="evenodd" clip-rule="evenodd" d="M24.8275 14.6978C23.8798 13.203 31.7392 11.9567 32.4892 16.3612L32.5183 16.5653C32.7304 17.966 32.7304 19.3895 32.5183 20.7902L32.5867 20.7894C32.8227 20.8016 33.5583 20.9762 32.9875 22.7497L32.8546 23.1586C32.7064 23.592 32.3202 24.513 31.7915 24.2264L31.7946 24.4308C31.7902 24.965 31.6952 26.3813 30.8251 26.667L30.9021 27.8537L31.8025 27.9876L31.8015 28.1998C31.8052 28.4797 31.8304 28.9453 31.9548 29.0148C32.7762 29.5429 33.6766 29.9433 34.6238 30.2014C37.3262 30.8843 38.7429 32.0399 38.8344 33.0749L38.8391 33.1815L39.5901 36.9888C36.3543 38.3389 32.5989 39.1464 28.5826 39.2309H27.1789C23.1717 39.1466 19.4242 38.3425 16.1934 36.998L16.2873 36.3541C16.4186 35.4854 16.573 34.5999 16.7316 33.9845C17.1569 32.3336 19.5496 31.1074 21.7512 30.1646C22.8907 29.6764 23.1375 29.3835 24.2842 28.884C24.3325 28.656 24.3591 28.4244 24.3638 28.1919L24.3612 27.9593L25.3364 27.8441L25.3489 27.8578C25.3754 27.8715 25.4218 27.7921 25.2589 26.7124L25.2019 26.692C24.9764 26.5984 24.156 26.13 24.1122 24.2579L24.0509 24.272C23.8687 24.303 23.3369 24.3106 23.2487 23.3711L23.2386 23.2148C23.2051 22.3624 22.5612 21.617 23.3893 20.9935L23.5116 20.9092L22.9972 19.5438L22.9709 19.2023C22.8993 18.0413 22.825 14.3374 24.8275 14.6978Z" fill="white"/></svg>',
		hand: '<svg xmlns="http://www.w3.org/2000/svg" width="24" height="25" fill="none"><path fill="#FAA72C" fill-rule="evenodd" d="M11.488 4.524c0-.05.031-.154.162-.264a.76.76 0 0 1 .475-.175c.357 0 .584.274.584.495v6.626c0 .35.24.66.596.717a.678.678 0 0 0 .786-.678V6.531c0-.032.024-.127.16-.237a.73.73 0 0 1 .433-.167.73.73 0 0 1 .44.155c.114.092.16.193.16.294v5.431c0 .412.325.684.658.705.17.01.364-.042.518-.19a.709.709 0 0 0 .214-.515l-.002-.343c-.003-.242-.005-.595-.008-1.02l-.01-1.486v-.006c0-.233.078-.35.151-.414a.607.607 0 0 1 .405-.132c.162 0 .325.059.44.165.106.097.206.263.206.558 0 .305.002.606.004.907a84.35 84.35 0 0 1-.004 1.85v.01c-.015.98-.023 1.497-.16 2.446-.075.522-.476 1.807-1.006 2.977-.263.58-.542 1.097-.807 1.459a1.975 1.975 0 0 1-.334.373.428.428 0 0 1-.076.051H9.845a1.243 1.243 0 0 1-.114-.083 5.545 5.545 0 0 1-.541-.523c-.436-.468-.968-1.119-1.518-1.831a80.861 80.861 0 0 1-2.76-3.824.625.625 0 0 1-.087-.292c-.004-.11.026-.17.074-.212.24-.214.415-.224.57-.193.207.041.427.171.703.357.415.279.71.575.919.82.106.123.19.233.263.329l.015.02c.054.071.144.19.232.267l.023.02.022.02h.001v.001c.015.013.053.047.098.079l.002.001a.624.624 0 0 0 .918-.211.75.75 0 0 0 .08-.248c.008-.053.012-.107.014-.155.004-.095.005-.221.004-.374-.005-1.352-.003-3.503-.002-5.092l.001-1.475c0-.537.163-.773.279-.88a.6.6 0 0 1 .384-.157c.112 0 .305.041.452.142.12.082.211.198.211.428v4.357c0 .218.1.412.26.538a.716.716 0 0 0 .862.015.673.673 0 0 0 .278-.545V4.524Zm5.722 2.882a1.92 1.92 0 0 0-.727.14v-.97a1.57 1.57 0 0 0-.608-1.23 1.93 1.93 0 0 0-1.191-.419c-.27 0-.536.066-.775.177V4.58c0-.974-.858-1.695-1.784-1.695-.47 0-.914.178-1.244.454-.327.273-.593.689-.593 1.185v.242a2.086 2.086 0 0 0-.863-.2c-.333 0-.803.112-1.196.474-.41.377-.667.96-.667 1.763v1.47c-.002 1.24-.003 2.824-.001 4.104a5.67 5.67 0 0 0-.72-.572c-.262-.176-.665-.443-1.137-.538-.525-.105-1.084.01-1.605.475-.378.338-.486.78-.473 1.149.012.354.134.689.29.92.536.799 1.688 2.441 2.806 3.888.558.721 1.116 1.406 1.59 1.915.235.252.463.476.667.64.103.082.213.16.326.221a.983.983 0 0 0 .459.127h5.734c.328 0 .6-.154.799-.312.204-.163.39-.377.556-.605.334-.457.652-1.058.93-1.671.55-1.216 1.002-2.618 1.1-3.301.148-1.024.157-1.605.173-2.586v-.022c.01-.657.007-1.284.004-1.893a154.92 154.92 0 0 1-.004-.883c0-.606-.224-1.101-.593-1.44a1.857 1.857 0 0 0-1.253-.483Z" clip-rule="evenodd"/></svg>',
		micWhite: '<svg xmlns="http://www.w3.org/2000/svg" width="48" height="48" viewBox="0 0 48 48" fill="none"><path fill-rule="evenodd" clip-rule="evenodd" d="M19.5039 16.2622C19.5039 13.7802 21.5159 11.7682 23.9979 11.7682C26.4798 11.7682 28.4918 13.7802 28.4918 16.2622V23.471C28.4918 25.9529 26.4798 27.9649 23.9979 27.9649C21.5159 27.9649 19.5039 25.9529 19.5039 23.4709V16.2622ZM23.9979 13.3682C22.3995 13.3682 21.1039 14.6639 21.1039 16.2622V23.4709C21.1039 25.0693 22.3996 26.3649 23.9979 26.3649C25.5962 26.3649 26.8918 25.0693 26.8918 23.471V16.2622C26.8918 14.6639 25.5962 13.3682 23.9979 13.3682ZM15.1997 23.6063C15.1997 23.1645 15.5579 22.8063 15.9997 22.8063C16.4415 22.8063 16.7997 23.1645 16.7997 23.6063C16.7997 27.5827 20.0233 30.8063 23.9997 30.8063C27.9762 30.8063 31.1997 27.5827 31.1997 23.6063C31.1997 23.1645 31.5579 22.8063 31.9997 22.8063C32.4415 22.8063 32.7997 23.1645 32.7997 23.6063C32.7997 28.1967 29.285 31.9662 24.7997 32.3704V34.6209H27.1997C27.6415 34.6209 27.9997 34.9791 27.9997 35.4209C27.9997 35.8628 27.6415 36.2209 27.1997 36.2209H20.7997C20.3579 36.2209 19.9997 35.8628 19.9997 35.4209C19.9997 34.9791 20.3579 34.6209 20.7997 34.6209H23.1997V32.3704C18.7144 31.9662 15.1997 28.1967 15.1997 23.6063Z" fill="#fff"/></svg>',
	};

	const Styles = {
		body: {
			paddingTop: 12,
			flex: 1,
			backgroundColor: Color.bgContentPrimary.toHex(),
		},
		title: {
			textAlign: 'center',
			fontSize: 17,
			fontWeight: 500,
			lineHeight: 21,
		},
		separator: {
			width: '100%',
			height: 1,
			backgroundColor: Color.bgSeparatorSecondary.toHex(),
		},
		usersContainer: {
			marginTop: 11,
			width: '100%',
		},
		userRow: {
			flexDirection: 'row',
			height: 70,
			width: '100%',
		},
		userAvatar: {
			marginLeft: 19,
			marginRight: 12,
			alignSelf: 'center',
		},
		userRowInner: {
			paddingRight: 18,
			flexDirection: 'row',
			flex: 1,
			alignItems: 'center',
		},
		userName: {
			fontSize: 17,
			fontWeight: 400,
			lineHeight: 23,
			color: Color.base1.toHex(),
		},
		userPosition: {
			fontSize: 13,
			fontWeight: 400,
			lineHeight: 16,
			color: Color.base3.toHex(),
		},
		// The text and the icon are what set the width: `flexShrink` keeps a long
		// name from squeezing the button instead of being ellipsized itself.
		allowButton: {
			marginLeft: 8,
			height: 34,
			// The mic svg carries ~7.6pt of transparent margin on each side, so the left padding
			// absorbs it to keep both edges optically equal.
			paddingLeft: 12,
			paddingRight: 4,
			flexShrink: 0,
			flexDirection: 'row',
			borderRadius: Corner.M.toNumber(),
			backgroundColor: Color.accentMainWarning.toHex(),
			alignItems: 'center',
			justifyContent: 'center',
		},
		allowButtonText: {
			fontSize: 15,
			fontWeight: 500,
			lineHeight: 20,
			color: Color.baseWhiteFixed.toHex(),
		},

	};

	class FloorRequestsList extends LayoutComponent
	{
		constructor(props = {})
		{
			super(props);
			this.state = {
				userList: props.userList,
			};

			if (typeof props[Events.onAllowSpeakPermission] === 'function')
			{
				this.on(Events.onAllowSpeakPermission, props.onAllowSpeakPermission);
			}
		}

		/**
		 * Realtime refresh of the open sheet. Called by CallLayout when `permissionToSpeak` changes,
		 * so the "Allow" button of a row disappears without reopening the sheet.
		 *
		 * @param {UserModel[]} userList
		 */
		setFloorRequestUsers(userList)
		{
			this.setState({ userList });
		}

		render()
		{
			const users = this.state.userList.map((userModel) => this.renderUser(userModel));

			return View(
				{
					style: Styles.body,
				},
				Text({
					style: Styles.title,
					text: BX.message('MOBILE_CALL_FLOOR_REQUEST_LIST_TITLE'),
				}),
				ScrollView(
					{
						style: { flex: 1 },
					},
					View(
						{ style: Styles.usersContainer },
						...users,
					),
				),
			);
		}

		renderUser(userModel)
		{
			const { id, name } = userModel;
			const title = userModel.getDescription();
			const avatar = Avatar({
				testId: 'floor-request-list-avatar',
				uri: encodeURI(userModel.avatar),
				name: Utils.htmlDecode(name),
				size: 40,
				backgroundColor: Utils.convertHexToColorEnum(CallUtil.userData[id].color),
			});
			// The call is read on every row rather than captured once: the sheet is re-rendered while it
			// stays open (see `setFloorRequestUsers`), and `associatedEntity` may be refreshed meanwhile.
			const canAllowSpeakPermission = FloorRequestsList.canAllowSpeakPermission(
				userModel,
				ManageTab.isVisible(
					CallSettingsManager.isCallControlSupported(),
					CallUtil.canControlGiveSpeakPermission(),
				),
				CallUtil.getRoomPermissions(),
				isChatModeratorParticipant(
					id,
					callController?.currentCall,
					(userId) => CallUtil.getUserRoleByUserId(userId),
				),
			);

			return View(
				{
					style: Styles.userRow,
				},
				View(
					{
						style: Styles.userAvatar,
					},
					avatar,
				),
				View(
					{
						style: { flex: 1, width: '100%', flexDirection: 'column' },
					},

					View(
						{
							style: Styles.userRowInner,
						},
						View(
							{
								style: { flex: 1, flexDirection: 'column', justifyContent: 'center' },
							},
							Text({
								style: Styles.userName,
								numberOfLines: 1,
								ellipsize: 'end',
								text: name,
							}),
							Text({
								style: Styles.userPosition,
								numberOfLines: 1,
								ellipsize: 'end',
								text: title,
							}),
						),
						canAllowSpeakPermission
							? this.renderAllowButton(id)
							: this.renderHandIcon(id),
					),
					View({ style: Styles.separator }),
				),
			);
		}

		renderHandIcon(userId)
		{
			return Image({
				testId: `floor-request-list-hand-${userId}`,
				style: {
					width: 24, height: 25,
				},
				svg: { content: Icons.hand },
			});
		}

		renderAllowButton(userId)
		{
			return View(
				{
					testId: `floor-request-list-allow-${userId}`,
					style: Styles.allowButton,
					onClick: () => this.emit(Events.onAllowSpeakPermission, [userId]),
				},
				Text({
					style: Styles.allowButtonText,
					text: BX.message('MOBILE_CALL_FLOOR_REQUEST_LIST_ALLOW'),
				}),
				Image({
					style: { width: 24, height: 24, marginLeft: 4 },
					svg: { content: Icons.micWhite },
				}),
			);
		}
	}

	/**
	 * Whether the "Allow" button belongs in a participant's row. Pure (no globals) so the rule stays
	 * unit-testable: the caller supplies every signal. The button exists only while the room forbids
	 * audio, only for somebody else, only for a regular participant and only until that participant
	 * has been granted the right. The moderator test is needed here and not on the web because
	 * `permissionToSpeak` starts as `false` for everybody and only moves on permission events: a
	 * moderator holds the right from the start, so without it the button would be drawn for them too.
	 *
	 * Only a chat moderator hides the button, as `isChatModeratorParticipant` (src/comparators)
	 * decides it: the chat owner and the chat managers, which the call carries in `associatedEntity`.
	 * The initiator of the call is not one of them: the right to speak is granted by the call-token
	 * roles, and those are built from the chat author and the manager list alone, so an initiator
	 * outside both still needs the button. A participant nothing is known about reads as a regular
	 * one; reading it the other way round takes the button away from everybody.
	 *
	 * @param {UserModel} userModel row participant
	 * @param {boolean} canGiveSpeakPermission double gate, as in ParticipantsList.buildModeratorMenuActions:
	 *   ManageTab.isVisible(CallSettingsManager.isCallControlSupported(), CallUtil.canControlGiveSpeakPermission())
	 * @param {Object} roomPermissions CallUtil.getRoomPermissions()
	 * @param {boolean} isModeratorParticipant participant owns or manages the chat the call belongs to,
	 *   as isChatModeratorParticipant(id, callController?.currentCall, CallUtil.getUserRoleByUserId) decides
	 * @return {boolean}
	 */
	FloorRequestsList.canAllowSpeakPermission = (
		userModel,
		canGiveSpeakPermission,
		roomPermissions,
		isModeratorParticipant,
	) => {
		if (
			!canGiveSpeakPermission
			|| isModeratorParticipant
			|| !userModel
			|| userModel.localUser
			|| userModel.permissionToSpeak
		)
		{
			return false;
		}

		return !ManageTab.getRoomPermissionChecked(roomPermissions, 'mic');
	};

	module.exports = {
		FloorRequestsList,
	};
});
