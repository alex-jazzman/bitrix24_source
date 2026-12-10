/**
 * @module call/calls/layout/manage-tab
 */
jn.define('call/calls/layout/manage-tab', (require, exports, module) => {
	const { Color, Corner } = require('tokens');
	const { Icon, IconView } = require('ui-system/blocks/icon');
	const { Switcher } = require('ui-system/blocks/switcher');

	// "Mute all" cards (UX frame 1): one-shot mute of a media type for every participant.
	// The middle card ('cam') is labelled "Video". `requiresScreenSharing` dims/disables the
	// "Screen sharing" card while nobody is sharing (AC-021 order: Microphone / Video / Screen sharing).
	const MuteAllCards = [
		{
			mediaType: 'mic',
			testId: 'manageTab-muteAll-microphone',
			messageId: 'MOBILE_CALL_MANAGE_MUTE_ALL_MICROPHONE',
			icon: Icon.MICROPHONE_OFF,
		},
		{
			mediaType: 'cam',
			testId: 'manageTab-muteAll-video',
			messageId: 'MOBILE_CALL_MANAGE_MUTE_ALL_VIDEO',
			icon: Icon.CAMERA_OFF,
		},
		{
			mediaType: 'screenshare',
			testId: 'manageTab-muteAll-demonstration',
			messageId: 'MOBILE_CALL_MANAGE_MUTE_ALL_DEMONSTRATION',
			icon: Icon.SCREEN_SHARE,
			requiresScreenSharing: true,
		},
	];

	// Room-rights toggles (UX frame 1, SC-007): one switch per media type. Switching a toggle OFF
	// takes the right to broadcast that media away from every participant (AC-024); switching it ON
	// gives it back (AC-025). UX order — Screen sharing / Microphones / Cameras. `mediaType` feeds the
	// `changeSettings` orchestrator; the current state is read from `roomPermissions` (CCallUtil).
	const PermissionRows = [
		{
			mediaType: 'screenshare',
			testId: 'manageTab-permission-demonstration',
			messageId: 'MOBILE_CALL_MANAGE_PERMISSION_DEMONSTRATION',
		},
		{
			mediaType: 'mic',
			testId: 'manageTab-permission-microphone',
			messageId: 'MOBILE_CALL_MANAGE_PERMISSION_MICROPHONE',
		},
		{
			mediaType: 'cam',
			testId: 'manageTab-permission-camera',
			messageId: 'MOBILE_CALL_MANAGE_PERMISSION_CAMERA',
		},
	];

	const Styles = {
		container: {
			flex: 1,
			backgroundColor: Color.bgContentPrimary.toHex(),
		},
		content: {
			width: '100%',
			paddingTop: 12,
			paddingLeft: 18,
			paddingRight: 18,
		},
		blockHeader: {
			flexDirection: 'row',
			alignItems: 'center',
			paddingBottom: 10,
		},
		blockTitle: {
			fontSize: 15,
			fontWeight: 500,
			lineHeight: 18,
			color: Color.base1.toHex(),
		},
		hintButton: {
			width: 28,
			height: 28,
			marginLeft: 4,
			alignItems: 'center',
			justifyContent: 'center',
		},
		hint: {
			paddingBottom: 10,
			fontSize: 13,
			fontWeight: 400,
			lineHeight: 16,
			color: Color.base3.toHex(),
		},
		cardRow: {
			flexDirection: 'row',
		},
		card: {
			flex: 1,
			paddingTop: 12,
			paddingBottom: 12,
			paddingLeft: 14,
			paddingRight: 14,
			borderRadius: Corner.L.toNumber(),
			borderWidth: 1,
			borderColor: Color.bgSeparatorSecondary.toHex(),
			backgroundColor: Color.bgContentPrimary.toHex(),
			alignItems: 'center',
			justifyContent: 'center',
		},
		cardMiddle: {
			marginLeft: 8,
			marginRight: 8,
		},
		// Tap feedback (AC-001) by the design-system mechanism: `withPressed` gives the native view a
		// { default, pressed } background, so the card darkens/lightens while the finger is down and
		// no custom animation is needed. Only an enabled card gets it - see `cardDisabled`.
		cardPressable: {
			backgroundColor: Color.bgContentPrimary.withPressed(),
		},
		cardDisabled: {
			opacity: 0.4,
		},
		cardLabel: {
			marginTop: 8,
			fontSize: 13,
			fontWeight: 400,
			lineHeight: 16,
			color: Color.base1.toHex(),
			textAlign: 'center',
		},
		permissionsBlock: {
			marginTop: 24,
		},
		permissionRow: {
			height: 54,
			flexDirection: 'row',
			alignItems: 'center',
			justifyContent: 'space-between',
		},
		permissionLabel: {
			flex: 1,
			marginRight: 12,
			fontSize: 17,
			fontWeight: 400,
			lineHeight: 23,
			color: Color.base1.toHex(),
		},
		permissionSeparator: {
			width: '100%',
			height: 1,
			backgroundColor: Color.bgSeparatorSecondary.toHex(),
		},
	};

	/**
	 * "Manage" tab of the participants list.
	 *
	 * Delivers two moderator blocks:
	 * - "Mute all" (P5.T3): three one-shot actions (microphone / video / screensharing). Each
	 *   dials the P5.T1 mute-all orchestrator on the controller singleton; the initiator is not
	 *   affected (AC-023, enforced by the receive-side self-filter).
	 * - Room-rights toggles (P6.T1, SC-007): three switches (demonstration / microphones / cameras).
	 *   Each reflects `roomPermissions` (CCallUtil) and dials the P5.T1 `changeSettings` orchestrator
	 *   with the target "allowed" state; switching OFF revokes the right (AC-024), ON restores it
	 *   (AC-025). The switch is a view of `roomPermissions`, so re-rendering the tab converges it to
	 *   the confirmed state — that is how a change re-syncs for every moderator (AC-028) and how a
	 *   failed/rejected optimistic flip snaps back (AC-031).
	 *
	 * A plain LayoutComponent (not PureComponent) on purpose: the toggle state lives in the CCallUtil
	 * singleton, not in props, so the tab must re-render whenever the participants list refreshes to
	 * pick a rights change up — a props-diff would miss it.
	 *
	 * @class ManageTab
	 */
	class ManageTab extends LayoutComponent
	{
		constructor(props)
		{
			super(props);

			this.state = {
				hintVisible: false,
				permissionsHintVisible: false,
			};
		}

		render()
		{
			const userList = Array.isArray(this.props.userList) ? this.props.userList : [];
			const hasScreenSharing = userList.some((user) => Boolean(user && user.screenState));
			// Live rights state — re-read on every render so the toggles reflect the confirmed
			// server state (AC-028); the parent re-renders this tab whenever the list refreshes.
			const roomPermissions = CallUtil.getRoomPermissions();

			return ScrollView(
				{
					testId: 'participantsList-manageTab',
					style: Styles.container,
				},
				View(
					{ style: Styles.content },
					this.renderMuteAllBlock(hasScreenSharing),
					this.renderPermissionsBlock(roomPermissions),
				),
			);
		}

		renderMuteAllBlock(hasScreenSharing)
		{
			return View(
				{ testId: 'manageTab-muteAll' },
				this.renderBlockHeader(),
				this.state.hintVisible && Text({
					testId: 'manageTab-muteAll-hint',
					style: Styles.hint,
					text: BX.message('MOBILE_CALL_MANAGE_MUTE_ALL_HINT'),
				}),
				View(
					{ style: Styles.cardRow },
					...MuteAllCards.map((card, index) => this.renderCard(card, hasScreenSharing, index === 1)),
				),
			);
		}

		// info-hint ⓘ (AC-020): reveals the one-shot semantics — this is an action, not a right
		// removal (room-rights toggles come in P6).
		renderBlockHeader()
		{
			return View(
				{ style: Styles.blockHeader },
				Text({
					style: Styles.blockTitle,
					text: BX.message('MOBILE_CALL_MANAGE_MUTE_ALL_TITLE'),
				}),
				View(
					{
						testId: 'manageTab-muteAll-hintButton',
						accessibilityLabel: BX.message('MOBILE_CALL_MANAGE_MUTE_ALL_TITLE'),
						style: Styles.hintButton,
						onClick: () => this.setState({ hintVisible: !this.state.hintVisible }),
					},
					IconView({
						size: 20,
						color: Color.base4,
						icon: Icon.INFO_CIRCLE,
					}),
				),
			);
		}

		renderCard(card, hasScreenSharing, isMiddle)
		{
			const disabled = Boolean(card.requiresScreenSharing) && !hasScreenSharing;
			const style = {
				...Styles.card,
				...(isMiddle ? Styles.cardMiddle : {}),
				...(disabled ? Styles.cardDisabled : Styles.cardPressable),
			};

			return View(
				{
					testId: card.testId,
					style,
					onClick: disabled ? undefined : () => callController.turnOffAllParticipansStream(card.mediaType),
				},
				IconView({
					size: 24,
					color: Color.base1,
					icon: card.icon,
				}),
				Text({
					style: Styles.cardLabel,
					numberOfLines: 1,
					ellipsize: 'end',
					text: BX.message(card.messageId),
				}),
			);
		}

		// Room-rights block (SC-007): the toggles that grant/revoke a right for the whole call, as
		// opposed to the one-shot "Mute all" above. The ⓘ hint (AC-020 parity) spells out that
		// difference — a toggle keeps the media off until the moderator turns it back on.
		renderPermissionsBlock(roomPermissions)
		{
			return View(
				{
					testId: 'manageTab-permissions',
					style: Styles.permissionsBlock,
				},
				this.renderPermissionsHeader(),
				this.state.permissionsHintVisible && Text({
					testId: 'manageTab-permissions-hint',
					style: Styles.hint,
					text: BX.message('MOBILE_CALL_MANAGE_PERMISSIONS_HINT'),
				}),
				this.renderPermissionsList(roomPermissions),
			);
		}

		renderPermissionsHeader()
		{
			return View(
				{ style: Styles.blockHeader },
				Text({
					style: Styles.blockTitle,
					text: BX.message('MOBILE_CALL_MANAGE_PERMISSIONS_TITLE'),
				}),
				View(
					{
						testId: 'manageTab-permissions-hintButton',
						accessibilityLabel: BX.message('MOBILE_CALL_MANAGE_PERMISSIONS_TITLE'),
						style: Styles.hintButton,
						onClick: () => this.setState({ permissionsHintVisible: !this.state.permissionsHintVisible }),
					},
					IconView({
						size: 20,
						color: Color.base4,
						icon: Icon.INFO_CIRCLE,
					}),
				),
			);
		}

		renderPermissionsList(roomPermissions)
		{
			const rows = [];
			PermissionRows.forEach((row, index) => {
				rows.push(this.renderPermissionRow(row, roomPermissions));
				if (index < PermissionRows.length - 1)
				{
					rows.push(View({ style: Styles.permissionSeparator }));
				}
			});

			return View({}, ...rows);
		}

		renderPermissionRow(row, roomPermissions)
		{
			const checked = ManageTab.getRoomPermissionChecked(roomPermissions, row.mediaType);

			return View(
				{ style: Styles.permissionRow },
				Text({
					style: Styles.permissionLabel,
					numberOfLines: 1,
					ellipsize: 'end',
					text: BX.message(row.messageId),
				}),
				Switcher({
					testId: row.testId,
					checked,
					onClick: (settingEnabled) => this.onPermissionToggle(row.mediaType, settingEnabled),
				}),
			);
		}

		// The Switcher reports its NEW ("allowed") state after the tap, which is exactly the
		// `settingEnabled` the orchestrator expects (the payload inverts it to `muted`, DTO-01).
		// The controller owns analytics (restrict_* only when turning a right OFF) and error/retry
		// handling; a failed apply snaps the toggle back to the confirmed `roomPermissions` state.
		onPermissionToggle(mediaType, settingEnabled)
		{
			callController.changeSettings(mediaType, settingEnabled);
		}
	}

	/**
	 * Visibility rule for the "Manage" tab: the feature must be available on this
	 * build (double gate) AND the current user must be allowed to control the call.
	 *
	 * Kept a pure predicate (no global reads) so the caller supplies both signals and
	 * the rule stays unit-testable.
	 *
	 * @param {boolean} isSupported CallSettingsManager.isCallControlSupported()
	 * @param {boolean} canControl  CallUtil.canControlChangeSettings()
	 * @return {boolean}
	 */
	ManageTab.isVisible = (isSupported, canControl) => Boolean(isSupported) && Boolean(canControl);

	// Media type -> `roomPermissions` field (CCallUtil.getRoomPermissions). This is the mapping the
	// toggle state is read through; keeping it explicit guards against mixing up audio/video/screen.
	ManageTab.PERMISSION_KEY_BY_MEDIA_TYPE = Object.freeze({
		mic: 'AudioEnabled',
		cam: 'VideoEnabled',
		screenshare: 'ScreenShareEnabled',
	});

	/**
	 * Toggle "checked" state for a media type: the room right is currently ALLOWED (toggle ON) when
	 * the corresponding `roomPermissions` flag is true. Pure (no globals) so the mic↔Audio /
	 * cam↔Video / screenshare↔ScreenShare mapping stays unit-testable — the "allowed" value is what
	 * the `changeSettings` orchestrator later inverts to `muted` (DTO-01).
	 *
	 * @param {Object} roomPermissions { AudioEnabled, VideoEnabled, ScreenShareEnabled }
	 * @param {string} mediaType one of mic | cam | screenshare
	 * @return {boolean}
	 */
	ManageTab.getRoomPermissionChecked = (roomPermissions, mediaType) => {
		const key = ManageTab.PERMISSION_KEY_BY_MEDIA_TYPE[mediaType];

		return Boolean(key && roomPermissions && roomPermissions[key]);
	};

	module.exports = {
		ManageTab,
	};
});
