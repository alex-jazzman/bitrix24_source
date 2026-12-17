/**
 * @module call/calls/layout
 */

jn.define('call/calls/layout', (require, exports, module) => {
	include('Calls');

	const layoutExtensionData = (jnExtensionData ? jnExtensionData.get('call:calls/layout') : null) || {};
	BX.message(layoutExtensionData.PHRASES || {});

	const { BottomSheet } = require('bottom-sheet');
	const { UserRegistry, UserModel } = require('call/calls/users');
	const { GridUserCount, StreamQuality, MediaStreamKind } = require('call/const');
	const Icons = require('icons/icons').Icons;
	const { Color, Corner, Component, Indent } = require('tokens');
	const { CallStatus, ScalingType } = require('call/const');
	const { CallMenu } = require('call/calls/menu');
	const { ContextMenu } = require('layout/ui/context-menu');
	const { CopilotDrawer } = require('call/calls/layout/copilot-drawer');
	const { FloorRequestsList } = require('call/calls/layout/floor-requests-list');
	const { ReactionPicker } = require('call/calls/reaction-picker');
	const { ReactionIcon, ReactionIconView } = require('ui-system/blocks/reaction/icon');
	const {
		ParticipantsList,
		getParticipantsListSubtitleMessageKey,
	} = require('call/calls/layout/participants-list');
	const { CallSettingsManager } = require('call/settings-manager');
	const { AhaMoment } = require('ui-system/popups/aha-moment');
	const { Icon, IconView } = require('ui-system/blocks/icon');
	const { Text3, Text5 } = require('ui-system/typography/text');
	const { Avatar, AvatarShape, AvatarEntityType } = require('ui-system/blocks/avatar');
	const Utils = require('src/util');
	// Re-exported below so consumers reach the comparators by extension name, not by bundle file name.
	const Comparators = require('src/comparators');
	const {
		deriveLayoutMode,
		deriveSpotlightPeriod,
		deriveReconnectSnapshot,
		deriveScreenshareReconciliation,
		describeScreenshareReconciliation,
	} = require('src/view-mode');
	const {
		isDialingParticipant,
		shouldRegisterDialingParticipant,
		selectCountedParticipants,
		selectListedParticipants,
		shouldRefreshParticipantsList,
	} = require('src/comparators');
	const { renderCenteredReaction } = require('src/reaction-overlay');
	const MobileUtils = require('utils/function');
	const pathToExtension = `${currentDomain}/bitrix/mobileapp/callmobile/extensions/call/calls/layout/`;
	const { BadgeCounter, BadgeCounterDesign, BadgeCounterSize } = require('ui-system/blocks/badges/counter');
	const { chain, transition } = require('animation');
	const { ScrollViewGrid } = require('call/calls/layout/scrollview-grid');
	const { ScrollManager } = require('call/calls/layout/scroll-manager');
	const { GridViewGrid } = require('call/calls/layout/gridview-grid');
	const { NameBadge } = require('call/calls/layout/name-badge');
	const { renderQoSAntenna } = require('call/calls/layout/qos-antenna');
	const { QoSConfig } = require('call/calls/qos/config');
	const { CallTopPanel } = require('call/calls/layout/call-top-panel');
	const { MonotonicClock } = require('call/calls/layout/monotonic-clock');
	const { RerankDelta } = require('call/calls/layout/rerank-delta');
	const { rank, V1_order } = require('call/calls/layout/ranker');
	const LenteOrder = require('call/calls/layout/lente-order');
	const { RerankWindowCoordinator } = require('src/rerank-window');
	const { ReactionOnboarding } = require('src/reaction-onboarding');

	const LARGE_AVATAR_SIZE = 180;
	const GRAY_MENU_OPTION = '#828B95';

	const Gradients = {
		top: '<svg xmlns="http://www.w3.org/2000/svg" width="50" height="60" fill="none"><path fill="url(#a)" d="M0 0h375v116H0V0Z"/><defs><linearGradient id="a" x1="0" x2="0" y1="60" y2="0" gradientUnits="userSpaceOnUse"><stop stop-opacity="0"/><stop offset="1" stop-opacity="0.36"/></linearGradient></defs></svg>',
		bottom: '<svg xmlns="http://www.w3.org/2000/svg" width="50" height="60" fill="none"><path fill="url(#a)" d="M0 0h375v116H0V0Z"/><defs><linearGradient id="a" x1="0" x2="0" y1="60" y2="0" gradientUnits="userSpaceOnUse"><stop stop-opacity="0.36"/><stop offset="1" stop-opacity="0"/></linearGradient></defs></svg>',
	};

	const BOTTOM_BUTTON_GAP = 4;

	// Raised-hands feed row: 24 tall plus 10 top margin; the reaction stack is placed above the feed.
	const FLOOR_REQUEST_ROW_HEIGHT = 34;
	// Slack over floatDurationMs before the guaranteed removal fires.
	const REACTION_REMOVE_FALLBACK_EXTRA_MS = 300;
	// Past REACTION_FADE_DEPTH the opacity reaches zero, so older pills are not drawn.
	const REACTION_FADE_STEP = 0.2;
	const REACTION_FADE_DEPTH = 5;
	// Same circle as Icons.buttonReaction, so the button does not change when it shows a reaction.
	const REACTION_BUTTON_CIRCLE_COLOR = '#40000000';
	const REACTION_BUTTON_ICON_RATIO = 0.58;

	const styles = {
		root: {
			width: '100%',
			height: '100%',
			backgroundColor: '#3A414B',
			backgroundResizeMode: 'stretch',
			alignItems: 'center',
		},
		overlay: {
			position: 'absolute',
			bottom: 0,
			height: '100%',
			opacity: 1,
			width: '100%',
			alignItems: 'center',
		},
		remoteVideo: {
			position: 'absolute',
			width: '100%',
			height: '100%',
			flex: 1,
		},
		localVideo: {
			width: 110,
			bottom: 11,
			right: 10,
			position: 'absolute',
			height: 150,
			borderRadius: 10,
			backgroundColor: '#00000000',
			zIndex: 11,
		},
		localVideoLandscape: {
			width: 150,
			height: 110,
		},
		participantsButton: {
			flexDirection: 'row',
			alignItems: 'center',
			height: 50, // 20(height) + 15(top padding) + 15 (bottom padding)
		},
		participantsButtonIcon: {
			width: 18,
			height: 15,
			marginRight: 8,
		},
		participantsButtonText: {
			fontWeight: 500,
			fontSize: 17,
			color: '#FFFFFF',
			marginRight: 7,
		},
		participantsButtonArrow: {
			backgroundImageSvgUrl: `${pathToExtension}img/arrow.svg`,
			width: 15,
			height: 10,
		},
		userSelector: {
			position: 'absolute',
			height: 19,
			paddingLeft: 8,
			paddingRight: 7,
			flexDirection: 'row',
			alignItems: 'center',
			alignSelf: 'center',
			justifyContent: 'center',
			backgroundColor: '#33000000',
			borderRadius: 9.5,
			// borderWidth: 1,
			// borderColor: "#00FF00"
		},
		userDotOuter: {
			width: 13,
			height: 13,
			alignItems: 'center',
			justifyContent: 'center',
			marginRight: 1,
		},
		userDotInner: {
			width: 7,
			height: 7,
			borderRadius: 3.5,
		},
		centralUser: {
			position: 'absolute',
			flexDirection: 'row',
			alignItems: 'center',
			justifyContent: 'center',
			alignContent: 'center',
			backgroundColor: '#7F000000',
			height: 24,
			borderRadius: 6,
			paddingLeft: 6,
			paddingRight: 10,
		},
		center: {
			position: 'absolute',
			flexDirection: 'row',
			flex: 1,
			justifyContent: 'space-between',
			alignItems: 'center',
			alignContent: 'center',
			width: '100%',
			height: '100%',
			clickable: false,
		},
		centerGrid: {
			flexDirection: 'row',
			justifyContent: 'space-between',
			alignContent: 'center',
			width: '100%',
			height: '100%',
			flex: 1,
		},
		leftArrow: {
			width: 40,
			height: 40,
			borderRadius: 20,
			backgroundColor: Color.baseBlackFixed.toHex(0.25),
		},
		rightArrow: {
			width: 40,
			height: 40,
			borderRadius: 20,
			backgroundColor: Color.baseBlackFixed.toHex(0.25),
		},

		largeAvatar: {
			width: LARGE_AVATAR_SIZE,
			height: LARGE_AVATAR_SIZE,
			borderRadius: 90,
		},

		centralUserAvatar: {
			width: 47,
			height: 47,
			marginRight: 10,
			borderRadius: 23.5,
		},
		centralUserAvatarImage: {
			width: 41,
			height: 41,
			borderRadius: 20.5,
			marginLeft: 3,
			marginTop: 3,
		},
		centralUserDescription: {
			height: 47,
			justifyContent: 'center',
		},
		centralUserDescriptionTop: {
			flexDirection: 'row',
			alignItems: 'center',
			height: 20,
		},
		centralUserDescriptionName: {
			marginLeft: 2,
			fontWeight: 400,
			fontSize: 13,
			height: 16,
			color: '#FFFFFF',
		},
		centralUserMicOff: {
			width: 14,
			height: 20,
			marginRight: 6,
		},
		centralUserCameraOff: {
			width: 18,
			height: 20,
			marginRight: 6,
		},
		centralUserArrow: {
			width: 13,
			height: 8,
			marginLeft: 7,
			marginTop: 8,
			marginBottom: 4,
		},
		centralUserDescriptionBottom: {
			height: 16,
			color: '#6FFFFFFF',
		},
		bottomButtonsContainer: {
			height: 66,
			width: '100%',
			flexDirection: 'row',
			alignContent: 'center',
			alignSelf: 'flex-end',
			resizeMode: 'cover',
			justifyContent: 'center',
			paddingHorizontal: 20,
		},
		bottomPanelContainer: {
			flex: 1,
			width: '100%',
			justifyContent: 'flex-end',
		},
		bottomButton: {
			height: 66,
			marginLeft: BOTTOM_BUTTON_GAP,
			marginRight: BOTTOM_BUTTON_GAP,
			alignSelf: 'flex-end',
			justifyContent: 'center',
			color: '#ffffff',
		},
		bottomButtonWidthLandscape: {
			width: 75,
		},
		bottomButtonWidthPortrait: {
			width: device.screen.width / 5.6,
		},
		bottomButtonImage: {
			width: 48,
			height: 48,

			alignSelf: 'center',
		},
		bottomButtonText: {
			alignSelf: 'center',
			fontSize: 12,
			fontWeight: '400',
			marginTop: 4,
			height: 14,
			lineHeight: 14,
			color: '#ffffff',
		},
		bottomButtonCounter: {
			position: 'absolute',
			top: 4,
			right: 6,
			height: 14,
			paddingLeft: 7,
			paddingRight: 7,

			borderRadius: 7,
			backgroundColor: '#FF5752',

		},
		bottomButtonCounterText: {
			color: '#ffffff',
			fontWeight: 'bold',
			fontSize: 11,
		},
		videoPausedOverlay: {
			position: 'absolute',
			height: '100%',
			opacity: 0.6,
			width: '100%',
			alignItems: 'center',
			justifyContent: 'center',
			backgroundColor: '#000000',
		},

		copilotOverlay: { position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, flex: 1 },
		copilotPopup: { marginTop: 70, marginLeft: 8, marginRight: 8, flexDirection: 'column' },
		copilotTopLine: { flexDirection: 'row', justifyContent: 'flex-end' },
		copilotBody: {
			paddingLeft: Indent.XL.toNumber(),
			paddingTop: Indent.XL.toNumber(),
			paddingBottom: Indent.XL.toNumber(),
			flexDirection: 'row',
			alignItems: 'center',
			borderRadius: Corner.XL.toNumber(),
			backgroundColor: '#8E52EC',
		},
		copilotIconHolder: {
			height: '100%',
			width: 98,
			backgroundColor: Color.baseWhiteFixed.toHex(0.12),
			borderRadius: Corner.M.toNumber(),
		},
		copilotMessageHolder: {
			flexDirection: 'column',
			paddingLeft: 12,
			justifyContent: 'space-between',
			height: '100%',
			flex: 1,
		},
		copilotButton: {
			height: 28,
			textAlign: 'center',
			borderRadius: Indent.S.toNumber(),
			borderWidth: 1,
			color: Color.baseWhiteFixed.toHex(),
			borderColor: Color.baseWhiteFixed.toHex(0.32),
		},
		copilotXHolder: {
			flexDirection: 'column',
			paddingRight: Indent.XL.toNumber(),
			alignSelf: 'flex-start',
		},
		deviceOffHint: {
			flexDirection: 'row',
			minHeight: 32,
			maxWidth: '100%',
			backgroundColor: Color.baseBlackFixed.toHex(0.5),
			paddingLeft: Indent.S.toNumber(),
			paddingRight: Indent.XL.toNumber(),
			borderRadius: Corner.M.toNumber(),
			alignContent: 'center',
			alignItems: 'center',
		},
		deviceOffHintText: {
			flexShrink: 1,
			marginLeft: 2,
			fontSize: 15,
			fontWeight: 400,
			lineHeight: 18,
			color: Color.baseWhiteFixed.toHex(),
		},
		dotsContainer: {
			display: 'flex',
			flexDirection: 'row',
			justifyContent: 'center',
			width: '100%',
			position: 'absolute',
			bottom: 5,
		},
		dotsBadge: {
			backgroundColor: '#26FFFFFF',
			padding: 7,
			borderRadius: 10,
			display: 'flex',
			flexDirection: 'row',
			justifyContent: 'center',
			alignItems: 'center',
		},
		videoContainer: {
			objectFit: 'contain',
			backgroundResizeMode: 'cover',
			width: '100%',
			height: '100%',
		},
		scrollListItem: {
			backgroundColor: '#26FFFFFF',
			borderRadius: 10,
			objectFit: 'cover',
			backgroundResizeMode: 'cover',
			position: 'relative',
			borderWidth: 2,
			display: 'flex',
			alignItems: 'center',
			justifyContent: 'center',
		},
		userPin: {
			objectFit: 'cover',
			backgroundResizeMode: 'cover',
			position: 'relative',
			backgroundColor: '#26FFFFFF',
			borderRadius: 15,
		},
		pinIconBadge: {
			position: 'absolute',
			width: 24,
			height: 24,
			top: 8,
			right: 8,
			backgroundColor: '#1BCE7B',
			zIndex: 20,
			borderRadius: 8,
			display: 'flex',
			justifyContent: 'center',
			alignItems: 'center',
		},
		screenshareViewBadgeContainer: {
			position: 'absolute',
			left: 8,
			backgroundColor: '#7F000000',
			borderRadius: 6,
			zIndex: 20,
			fontWeight: 400,
			display: 'flex',
			flexDirection: 'row',
			alignItems: 'center',
		},
	};

	const EventName = {
		Close: 'close',
		Destroy: 'destroy',
		MicButtonClick: 'micButtonClick',
		CameraButtonClick: 'cameraButtonClick',
		MenuButtonClick: 'menuButtonClick',
		FloorRequestButtonClick: 'floorRequestButtonClick',
		AllowSpeakPermissionButtonClick: 'allowSpeakPermissionButtonClick',
		ChatButtonClick: 'chatButtonClick',
		PrivateChatButtonClick: 'privateChatButtonClick',
		AnswerButtonClick: 'answerButtonClick',
		HangupButtonClick: 'hangupButtonClick',
		FinishForAllButtonClick: 'finishForAllButtonClick',
		DeclineButtonClick: 'declineButtonClick',
		BodyClick: 'bodyClick',
		ReplaceCamera: 'replaceCamera',
		ReplaceSpeaker: 'replaceSpeaker',
		SetCentralUser: 'setCentralUser',
		SelectAudioDevice: 'selectAudioDevice',
		ToggleSubscriptionRemoteVideo: 'toggleSubscriptionRemoteVideo',
		ToggleCopilot: 'toggleCopilot',
		TestSwitchConnectionType: 'testSwitchConnectionType',
		SwitchCallType: 'switchCallType',
		CallLayoutMounted: 'callLayoutMounted',
		CallControlUpdateRequired: 'callControlUpdateRequired',
		AddParticipantButtonClick: 'addParticipantButtonClick',
		ReactionButtonClick: 'reactionButtonClick',
		ReactionSelected: 'reactionSelected',
	};

	const STARTTALKING_DELAY = 500;
	const STOPTALKING_DELAY = 2000;
	// D10 — speech-promotion hold. A no-video tile only reaches the first page because speech promoted
	// it; demoting it the instant speech stops makes it flap between pages on intermittent talk. So the
	// tile is held on the first page for a fixed horizon measured from the promotion, NOT re-armed by
	// later speech, then demoted at the participant's first pause. The horizon is decided off the model
	// `talking` flag (which also drops on mute / disconnect, paths that bypass this seam), so the
	// deferred demotion is robust to how the speech ends. Separate from STOPTALKING_DELAY, which still
	// governs the `talking` flag itself (presenter/centre, speaking badge) — grid stickiness must not
	// extend the "speaking" state.
	const PROMOTION_HOLD = 30000;
	// Once the hold horizon elapses while the participant is still speaking, re-check this often so the
	// demotion lands on their first pause instead of mid-phrase (owner's product choice: wait for the pause).
	const PROMOTION_HOLD_RECHECK = 2000;
	const INACTIVITY_TIMEOUT = 5000;
	// How long the 'bad' antenna keeps its text label expanded before collapsing to the
	// bare red icon. Mirrors the web chip auto-collapse (call-user.js).
	const QOS_BAD_LABEL_DURATION_MS = 6000;
	// Standard trailing window for the rerank coordinator (#scheduleRerank). A burst of per-stream
	// setVideoStream calls on mass join/reconnect otherwise triggers one full re-rank and re-render
	// of every card per arriving stream (≈100 on a 100-user join). Trailing debounce collapses both
	// rapid bursts and irregularly-spaced arrivals; UPDATE_USER_INFO_MAX_WAIT caps the deferral so a
	// continuous stream of arrivals can't starve the grid update.
	const UPDATE_USER_INFO_DEBOUNCE = 250;
	const UPDATE_USER_INFO_MAX_WAIT = 700;
	// Short trailing window used once a confirmed speech transition is in the batch.
	// The speaker is confirmed after STARTTALKING_DELAY (500ms); a short trailing flush keeps the
	// total time-to-appear inside the speech-start debounce window without perceptible lag, while
	// UPDATE_USER_INFO_MAX_WAIT still caps starvation. Must stay <= UPDATE_USER_INFO_DEBOUNCE.
	const SPEECH_TRAILING = 100;

	// Entry window (ms) during which an arriving camera rebuilds the full V1 resting order
	// (#applyRestingOrder) instead of an incremental ranker swap. The mass-join base is built
	// before streams attach, so the first-page order is only correct once cameras land; this
	// window covers that post-join burst. Armed on every applyUsersJoined (call entry and any
	// mid-call mass-join). After it elapses steady-state owns ordering via the minimal-swap ranker.
	const ENTRY_RESTING_ORDER_WINDOW = 4000;

	// Lifetime (ms) of a buffered camera signal that outran its user model. The buffer only has to
	// bridge the gap between the join-response snapshot and the join event that creates the model —
	// same tick in practice, a couple of seconds on a slow entry. 30s is a generous multiple of that
	// window while still being far shorter than the minutes after which the entry stops describing
	// reality: a participant who joins that much later must not inherit a camera state captured
	// before they were ever in the room.
	const PENDING_CAMERA_STATE_TTL = 30000;

	// Grace (ms) before a screen demonstration is torn down on the strength of a media update alone.
	// A media update is NOT authoritative for screen sharing: the transport reports the participant's
	// WHOLE remote stream list on every add/remove (bitrix-jwt Peer.__onEndpointRemoteMediaAdded /
	// __onEndpointRemoteMediaRemoved, and getStreams() returns null for an empty list), so the same
	// participant merely adding or dropping a camera can momentarily deliver a list without the
	// sharing track. Acting on it flipped the whole layout out of screenshare and back within one
	// tick — a different render branch, a different order regime and a different subscription set.
	// The demonstration is therefore ended by its own signals (Call::screenState, the participant
	// leaving, reconnect reconciliation, call end); this grace is the safety net for the case where
	// none of them ever arrives, so a demonstration whose media is really gone cannot stick forever.
	// Long enough to absorb the observed toggle bursts (~300-700ms) and the rerank max-wait (700ms),
	// short enough that a genuinely lost stop signal leaves a frozen frame for barely a moment.
	const SCREENSHARE_MEDIA_TEARDOWN_GRACE = 1500;

	// Window (ms) inside which a camera off -> on edge counts as one flap of a single gesture rather
	// than two decisions. A web publisher reports cameraState Y -> N -> Y within ~300ms for one
	// "turn the camera on" (call/install/js/call/core/src/bitrix_call.js: setVideoEnabled, then
	// onGetUserMediaStarted, then onGetUserMediaSuccess), and the SFU adds its own trackCreated echo.
	// Re-stamping `videoOnAt` on the way back would move the tile to the end of the V1 video block
	// (sorted by videoOnAt asc) and leave it there, so inside this window the previous stamp is
	// restored instead. Comfortably above the observed burst and above UPDATE_USER_INFO_MAX_WAIT
	// (700), so a burst split across two flushes is still one flap; far below any deliberate
	// off-then-on by a person.
	const CAMERA_FLAP_WINDOW = 1000;

	const DEVICE_OFF_PHRASES = {
		camera: {
			M: 'MOBILE_CALL_PARTICIPANT_SWITCHED_OFF_CAMERA_M',
			F: 'MOBILE_CALL_PARTICIPANT_SWITCHED_OFF_CAMERA_F',
		},
		microphone: {
			M: 'MOBILE_CALL_PARTICIPANT_SWITCHED_OFF_MICROPHONE_M',
			F: 'MOBILE_CALL_PARTICIPANT_SWITCHED_OFF_MICROPHONE_F',
		},
	};

	const GRIDVIEW_VERSION = '5.6.300';

	// Dev-only invariant guard (INV-01). Ships OFF: the `false` const turns the assert
	// blocks in #flushRerank into dead branches with zero production cost. Flip to true locally
	// while debugging the rerank flush to surface invariant violations (self@0, duplicate index,
	// first-8 churn on a no-transition batch) as console warnings.
	const DEV_ASSERTS = false;

	const FINISH_FOR_ALL_MENU_WIDTH = 251;

	/**
	 * Anchored menu card shown over the hangup button (Figma node 3528-110217): a pill with the
	 * destructive "finish for all" action on the left and a circle-cross close control on the right.
	 *
	 * @class FinishForAllMenu
	 * @param {object} props
	 * @param {string} props.testId
	 * @param {function} props.onSelect finish the call for everyone
	 * @param {function} props.onClose dismiss the menu without finishing
	 */
	class FinishForAllMenu extends LayoutComponent
	{
		render()
		{
			// The native Spotlight host stretches its outermost component to the full available width
			// on iOS, so the fixed pill width only survives on a nested view. This transparent row keeps
			// the pill hugged to the hangup button (rightmost control); the Spotlight pointer is anchored
			// to the target, so it stays under the pill. On Android the wrapper hugs content — no change.
			return View(
				{
					style: {
						flexDirection: 'row',
						justifyContent: 'flex-end',
						alignItems: 'flex-end',
					},
				},
				View(
					{
						style: {
							width: FINISH_FOR_ALL_MENU_WIDTH,
							borderRadius: Component.popupCorner.toNumber(),
							backgroundColor: Color.bgContentPrimary.toHex(),
							flexDirection: 'row',
							alignItems: 'center',
						},
					},
					View(
						{
							testId: this.props.testId,
							onClick: () => this.props.onSelect(),
							style: {
								flex: 1,
								paddingLeft: Indent.XL2.toNumber(),
								paddingVertical: Indent.XL.toNumber(),
							},
						},
						Text3({
							text: BX.message('MOBILE_CALL_MENU_FINISH_FOR_ALL'),
							color: Color.accentMainAlert,
							numberOfLines: 1,
							ellipsize: 'end',
						}),
					),
					View(
						{
							testId: `${this.props.testId}Close`,
							onClick: () => this.props.onClose(),
							style: {
								paddingLeft: Indent.M.toNumber(),
								paddingRight: Indent.L.toNumber(),
							},
						},
						IconView({
							icon: Icon.CIRCLE_CROSS,
							color: Color.accentMainAlert,
							size: 28,
						}),
					),
				),
			);
		}
	}

	class CallLayout extends LayoutComponent
	{
		// Event accumulator (ALG-05) — instance field, NOT state. Collects confirmed
		// talking/camera transitions in the shadow between flushes; the coordinator drains it
		// on each flush. Cleared in destroy().
		#rerankDelta = new RerankDelta();

		// Return list (D5): talker -> evicted pairs carried across flushes so the ranker can
		// restore a displaced resting participant when speech ends. Owned here, threaded through
		// the pure ranker via input/output (never mutated outside the flush).
		#restoreList = [];

		// D10 — per-user promotion-hold timers (userId -> timeout handle). Armed once when a no-video
		// tile is promoted by speech (start-timer) and NOT re-armed by later speech, so a speech-promoted
		// tile is held on the first page for a bounded horizon and then demoted at the next pause, instead
		// of flapping. Only the delivery time of the `stoppedTalking` transition changes; the pure ranker
		// is untouched. Cleared in destroy().
		#promotionHolds = new Map();

		// Pending media-only screenshare teardowns (screenshareStreams key -> timeout handle). Armed
		// when a media update stops carrying a participant's sharing track, cancelled the moment the
		// track comes back or the demonstration is ended by one of its own signals. See
		// SCREENSHARE_MEDIA_TEARDOWN_GRACE. Cleared in destroy().
		#screenshareTeardownTimers = new Map();

		// Last videoOnAt stamp of a camera that just went off (userId -> { at, videoOnAt}), so an
		// off -> on flap inside CAMERA_FLAP_WINDOW restores the stamp instead of minting a new one and
		// dragging the tile across the V1 video block. Entries are consumed on the next raise and are
		// harmless when stale (they are only honoured inside the window). Cleared in destroy().
		#cameraFlap = new Map();

		// Single rerank-window coordinator (ALG-06): the four legacy recompute paths
		// (talk / video / screen / state) funnel through #scheduleRerank into one deferred
		// #flushRerank per batch. The coordinator owns only the timing (sticky speech window +
		// maxWait); the flush stays here (drain delta, run ranker, one setState, one subscription).
		#rerankWindow = new RerankWindowCoordinator({
			flush: () => this.#flushRerank(),
			now: () => Date.now(),
			setTimeout: (fn, ms) => setTimeout(fn, ms),
			clearTimeout: (handle) => clearTimeout(handle),
			debounce: UPDATE_USER_INFO_DEBOUNCE,
			speechTrailing: SPEECH_TRAILING,
			maxWait: UPDATE_USER_INFO_MAX_WAIT,
		});

		#reactionOnboarding = new ReactionOnboarding({
			canShow: () => this.#canAnchorReactionOnboarding(),
			getTargetRef: () => this.reactionButtonRef,
			holdAnchor: () => this.#holdReactionOnboardingAnchor(),
			releaseAnchor: () => this.#releaseReactionOnboardingAnchor(),
			onTargetClick: () => this.emit(EventName.ReactionButtonClick),
		});

		constructor(props = {})
		{
			super(props);

			// Stable reference, so the pure picker is not re-rendered by every CallLayout render.
			this.onReactionPickerSelect = this.onReactionPickerSelect.bind(this);

			this.userRegistry = new UserRegistry();
			this.lastPosition = 0;
			this.userId = env.userId;
			this.centralUserId = env.userId;

			this.presenterId = env.userId;
			this.userData = {};
			this.videoStreams = {};
			this.screenshareStreams = new Map();

			// QoS delta collector reference (Phase 2).
			// Set via setQoSCollector() from the controller after CallLayout is created.
			// Passed down to UserCard for the local user tile so the debug drawer can
			// display live metric values.
			this.qosCollector = props.qosCollector || null;

			this.switchPresenterTimeout = null;

			this.talkingUsersDelays = new Map();
			this.lastTap = null;

			this.userScrollProgress = 0;
			this.userScrollPage = 0;
			this.currentUserScrollPosition = 0;
			this.beginDragUserScrollPosition = 0;
			this.activeIds = [];
			this.debouncedSubscribe = MobileUtils.debounce(this.subscribeOnNewPage, 3000);
			this.inactivityTimeout = CallSettingsManager.optionsForTestingEnabled
				? CallSettingsManager.mobileCallUIVisibilityTimer
				: INACTIVITY_TIMEOUT;

			this.useGridView = CallSettingsManager.gridViewEnabled && Utils.isGridViewSupported();
			// Availability gate: server flag only. The feature is pure JS (adds nothing native),
			// so no native capability check is needed - same as the Copilot button.
			this.viewToggleAvailable = CallSettingsManager.viewToggleEnabled;
			this.viewableIds = [];

			// Not state: setState is async in JN, and a burst of reactions within one tick must see current counts.
			this.reactionSeq = 0;
			this.visibleReactions = [];
			this.reactionQueue = [];
			this.reactionBadges = {};
			this.reactionPillTimers = new Map();
			this.reactionBadgeTimers = new Map();
			this.selfReactionButtonTimer = null;

			this.state = {
				screenWidth: 0,
				screenHeight: 0,
				toggleListPrev: [],
				width: '100%',
				height: '100%',
				status: props.status || CallStatus.none,
				panelVisible: true,
				microphoneState: true,
				cameraState: props.cameraState === true,
				centralUserVideoPaused: false,
				remoteStream: null,
				localStream: null,
				mirrorLocalVideo: true,
				hideLocalVideo: false,
				showParticipants: true,
				showUserSelector: true,
				centralUserId: this.userId,
				pinnedUserId: 0,
				presenterUserId: 0,
				connectedUsers: [],
				floorRequestUsers: [],
				floorRequestSelf: false,
				// Pushed by the controller once a call is bound.
				reactionsSupported: false,
				reactionPickerVisible: false,
				// Render mirrors of the instance fields above.
				reactions: [],
				reactionBadges: {},
				selfReactionId: null,
				totalUsersCount: [],
				isGroupCall: props.isGroupCall === true,
				isVideoconf: props.isVideoconf === true,
				isVideoCall: props.isVideoCall === true,
				associatedEntityName: props.associatedEntityName,
				associatedEntityAvatar: props.associatedEntityAvatar,
				chatCounter: props.chatCounter || 0,
				soundOutputDevice: props.soundOutputDevice || CallUtil.getSdkAudioManager().currentDevice,
				copilotAvailable: Boolean(props.copilotAvailable),
				isNativeSwitchingTypeSupported: false,
				copilotEnabled: Boolean(props.copilotEnabled),
				associatedEntityAvatarColor: props.associatedEntityAvatarColor,
				activeScreenId: null,
				currentPage: 0,
				isScreenshareSwipeEnabled: true,
				isRotationIconVisible: true,
				screenshareOnEnter: null,
				currentGridPage: 1,
				recordState: false,
				isScreenshareFullScreen: false,
				gridContainerWidth: device.screen.width - 5,
				gridContainerHeight: device.screen.height,
				userScrollUserPerPage: 3,
				isAppActive: true,
				connectionType: 1,
				isReconnecting: false,
				cameraBlocked: false,
				// Ephemeral "force grid" flag (P2). NOT persisted. Subordinate to hasSource in ALG-01:
				// when there is no spotlight source it has no effect. Reset on period edges is P3.
				manualGrid: false,
			};

			// Machine field for the spotlight-period automaton (ALG-02, P3): presence of a
			// spotlight source at the last settle point. Instance field, NOT state - the edge
			// comparison must read/write it synchronously (setState is async in JN) and it never
			// drives UI. Seeded from the initial layout so the first settle sees no false edge.
			this.prevHasSource = this.#currentMode().hasSource;

			// Instance field, NOT state - setState is async in JN, and reading the timer
			// handle through state caused stale clearTimeout and a flood of duplicate
			// setTimeouts that all fired (panelVisible:false x 51 observed on stand).
			this.inactivityTimer = null;

			this.isDestroyed = false;

			// Open ParticipantsList bottom-sheet instance (or null). Held so the list header
			// (participant counter) can be refreshed in realtime while the sheet is open.
			this.participantsListView = null;

			// Open FloorRequestsList bottom-sheet instance (or null). Held for the same reason as
			// the participants list: rows come and go with raised hands and the "Allow" button of a
			// row appears and disappears with `permissionToSpeak`, all while the sheet is open.
			this.floorRequestsListView = null;
			// Its widget: the sheet closes itself once the last hand goes down.
			this.floorRequestsListWidget = null;

			// Debounce state for flushForceRender (empty force-render of in-place mic/video state).
			// Same window as below. Collapses both the call-start sync seed (53 users) and the
			// cross-tick per-bot mic-state stream on a live mass-join into one setState per window.
			this.forceRenderTimer = null;
			this.forceRenderDeferredSince = 0;

			// Deferred pin/screenshare resubscribe scheduled from #flushRerank (past the flush
			// setState). Stored so destroy() can cancel it — otherwise it fires against a torn-down
			// this.state ({} after destroy) and throws (RF-3 / H-2).
			this.resubscribeTimer = null;

			// Timestamp until which #flushRerank rebuilds the full V1 resting order on a camera arrival
			// (entry / mass-join window). 0 = closed (steady state). Armed in applyUsersJoined, disarmed
			// by time or by the first speech transition in #flushRerank.
			this.entryRestingDeadline = 0;

			// Camera signals that outran their user model: the join-response snapshot is delivered
			// before the mass-join builds the registry. Keyed by the numeric user id (signaling
			// delivers ids as both Int and numeric String, and one participant must own exactly one
			// entry), valued by { cameraOn, at } so a signal whose join never came can expire
			// (PENDING_CAMERA_STATE_TTL) instead of being replayed onto a much later joiner. Drained
			// on both model-creating paths (addAllUsers, setUserStates) and cleared in destroy().
			this.pendingCameraState = new Map();

			this.localUserModel = new UserModel({
				id: this.userId,
				localUser: true,
				state: BX.Call.UserState.Connected,
			});
			this.userRegistry.push(this.localUserModel);

			this.renderedUsers = [];

			this.scrollManager = new ScrollManager({
				getConnectedUsers: () => this.state.displayedUsers,
				getConnectedUserCount: () => this.getDisplayedUserCount(),
				subscribeOnNewPage: () => this.subscribeOnNewPage(),
			});
		}

		// region rerank delta accumulator (ALG-05)

		/**
		 * Records one confirmed transition into the shadow accumulator. It never triggers a
		 * recompute — the delta only accumulates; the single flush coordinator drains
		 * it. Opposite transitions of the same id collapse within a batch.
		 * @param {RerankTransitionKind} kind
		 * @param {number} userId
		 */
		#recordTransition(kind, userId)
		{
			this.#rerankDelta.record(kind, userId);
		}

		/**
		 * Drains the accumulated transitions as a SIG-01 `Delta` and atomically clears the
		 * accumulator. Normative accumulator seam (ALG-05) consumed by the single flush
		 * coordinator.
		 * @return {CallCallsLayoutRanker.Delta}
		 */
		#drainDelta()
		{
			return this.#rerankDelta.drain();
		}

		/**
		 * Drops every pending transition of a participant that left `Connected`.
		 * @param {number} userId
		 */
		#resetDeltaFor(userId)
		{
			this.#rerankDelta.resetFor(userId);
		}

		/**
		 * Reconciles the accumulator on reconnect (Q-1): drops ids whose participant is no
		 * longer `Connected`, keeping legitimate transitions of those that stayed connected.
		 */
		#reconcileDelta()
		{
			this.#rerankDelta.reconcile(
				(id) => {
					const user = this.userRegistry.get(id);

					return Boolean(user) && user.state === BX.Call.UserState.Connected;
				},
			);
		}

		// endregion

		// region rerank coordinator (ALG-06)

		/**
		 * Single entry point for every recompute trigger (talk / video / screen / state). Defers
		 * to the window coordinator, which collapses the batch into one #flushRerank. `flushNow`
		 * (mode change, G14) bypasses the window; `hasConfirmedSpeech` makes the batch window
		 * sticky-short (I5).
		 * @param {{ hasConfirmedSpeech?: boolean, flushNow?: boolean }} [options]
		 */
		#scheduleRerank(options = {})
		{
			this.#rerankWindow.schedule(options);
		}

		/**
		 * The single flush (ALG-06): drain the accumulated delta, run the ranker over the durable
		 * displayed order, apply the resulting permutations to the registry, then emit exactly one
		 * setState and one subscription recompute for the whole batch (INV-01). In grid mode the
		 * pure ranker drives the order; pin/screenshare are ordered by the LenteOrder strip
		 * function (ALG-07) with the centre projected from pinnedUserId / activeScreenId.
		 */
		#flushRerank()
		{
			if (this.isDestroyed)
			{
				return;
			}

			const delta = this.#drainDelta();
			// Before the mode is read: a stale activeScreenId would route this flush to the strip of a
			// demonstration that is over, or hand slot 1 to a sharer that has been replaced.
			this.#reconcileActiveScreenId();
			const mode = this.#currentRankMode();

			const displayed = this.getDisplayedUsers();
			// Dev-only (INV-01): snapshot the leading page before the flush to detect first-8 churn
			// on a batch that carried no transition. Gated so production never builds the snapshot.
			const firstEightBefore = DEV_ASSERTS ? this.#firstEightIds(displayed) : null;

			// Entry / mass-join before steady state: on the first camera arrivals rebuild the full V1
			// resting order instead of an incremental swap, because the incremental ranker cannot regroup
			// an interleaved no-video base (entry regrouping bug). Guarded so it fires only while the entry
			// window is open, on a real camera delta, and with no speech dynamics in flight (no talking
			// transition, no held promotion, empty return list), so steady-state promotions and the
			// return list are never overridden.
			// Deliberately NOT gated on the mode. What is rebuilt is the durable registry order, which
			// the grid ranker owns in every mode (see the comment on the incremental branch below); the
			// strip is a projection applied on top of it (#displayOrder), so entering a call that
			// already has a demonstration running still leaves the strip exactly where ALG-07 puts it.
			// With the gate, the entry window would expire unused in that case and the resting base
			// would surface interleaved the moment the demonstration ended — QA-1 again, just deferred.
			const entryForceRestingOrder = Date.now() < this.entryRestingDeadline
				&& (delta.videoOn.length > 0 || delta.videoOff.length > 0)
				&& delta.startedTalking.length === 0
				&& delta.stoppedTalking.length === 0
				&& this.#promotionHolds.size === 0
				&& this.#restoreList.length === 0;

			if (entryForceRestingOrder)
			{
				// Full V1 rebuild once cameras have landed; self stays at index 0 (#applyRestingOrder
				// keeps self@0). #restoreList is empty by the guard above, so it is left untouched.
				this.userRegistry.users = this.#applyRestingOrder();
			}
			else
			{
				// A speech transition in the batch closes the entry window: steady-state speech dynamics
				// own ordering from now on, so a later camera arrival no longer forces a full rebuild.
				if (delta.startedTalking.length > 0 || delta.stoppedTalking.length > 0)
				{
					this.entryRestingDeadline = 0;
				}

				// The grid ranker OWNS the durable registry order in every mode, including pin/screenshare:
				// it drains the delta and keeps userRegistry.users in grid order (it is mode-agnostic — it
				// never reads pinnedUserId/activeScreenId). So grid transitions are never dropped while a
				// non-grid strip is on screen, and returning to grid needs no reconstruction of the resting
				// order. The pin/screenshare strip order (ALG-07) is a pure display projection applied only
				// to state.displayedUsers (see #displayOrder), never written back to the registry — self
				// therefore stays at index 0 in the durable order and the centre stays a projection of
				// pinnedUserId / activeScreenId (ADR policy 3/4).
				const out = rank({
					users: displayed.map((user, index) => this.#toParticipant(user, index)),
					delta,
					mode: 'grid',
					state: {
						pinnedUserId: this.state.pinnedUserId,
						activeScreenId: this.state.activeScreenId,
					},
					restoreList: this.#restoreList,
				});
				this.#applyRankPermutations(displayed, out.permutations);
				this.#restoreList = out.restoreList;
			}

			if (mode !== 'grid')
			{
				// pin/screenshare run a rows:1 strip whose visible window (activeIds) is recomputed
				// from the freshly-ordered displayedUsers; defer past this flush's setState so the
				// scroll page slice reads the committed order, mirroring the prior resubscribe timing.
				// Cancel a prior pending resubscribe first so overlapping non-grid flushes do not stack
				// duplicate recomputes. Stored + cancelled in destroy() so it never fires against a
				// torn-down state (RF-3).
				if (this.resubscribeTimer)
				{
					clearTimeout(this.resubscribeTimer);
				}
				this.resubscribeTimer = setTimeout(() => {
					this.resubscribeTimer = null;
					this.resubscribeForUserScroll();
				});
			}

			this.setState({
				displayedUsers: this.#displayOrder(mode),
				floorRequestUsers: this.getFloorRequestUsers(3),
				floorRequestSelf: this.userRegistry.get(env.userId).floorRequestState,
			});

			// An open participants sheet keeps its own copy of the list, so it has to be re-fed when
			// the composition or a per-row indicator changes. This flush is the single collapse point
			// for join/leave/state, camera and screensharing transitions, so the re-feed rides the
			// same window instead of costing one push per event. No-op while the sheet is closed.
			this.refreshParticipantsListView();

			// Presenter is speaker-driven (getPresenterUserId reads wasTalkingAgo). Recompute it
			// only when the batch carried a talking transition, preserving the prior coupling
			// where video/screen/state flushes never moved the presenter.
			if (delta.startedTalking.length > 0 || delta.stoppedTalking.length > 0)
			{
				this.switchPresenter();
			}

			// Grid mode recomputes subscriptions synchronously here; non-grid modes defer that recompute
			// to resubscribeForUserScroll (scheduled above) so it runs once against the committed strip
			// projection, instead of a stale synchronous pass followed by the deferred one.
			if (mode === 'grid')
			{
				this.toggleSubscriptionRemoteVideo();
			}

			// Screenshare axis of the spotlight-period automaton (ALG-02): screenshareStreams is
			// settled here, and this flush is the single collapse point after stream changes (it
			// replaced #flushUserInfo, which is where the settle used to sit), so the hasSource edge
			// for a demonstration starting/stopping is detected at this settled point.
			this.#settleSpotlightPeriod();

			if (DEV_ASSERTS)
			{
				this.#assertFlushInvariants(delta, mode, firstEightBefore);
			}
		}

		/**
		 * Dev-only invariant guard (INV-01). Warns — never throws — when the committed order
		 * breaks a solution invariant: self is not at index 0 (except when self is the pinned centre,
		 * excluded from the strip), a duplicate `index` in the registry (the permutation mapping is no
		 * longer a bijection), or the first-8 set churned on a grid batch that carried no talking/camera
		 * transition (an uninvolved tile moved off the page — a needless re-subscribe/re-mount). Gated
		 * by DEV_ASSERTS so it is a dead branch in production.
		 * @param {CallCallsLayoutRanker.Delta} delta the drained batch delta
		 * @param {'grid'|'pin'|'screenshare'} mode
		 * @param {?number[]} firstEightBefore first-8 displayed ids captured before the flush
		 */
		#assertFlushInvariants(delta, mode, firstEightBefore)
		{
			const displayed = this.getDisplayedUsers();

			const selfPinned = this.state.pinnedUserId === env.userId;
			if (!selfPinned && displayed.length > 0 && !displayed[0].localUser)
			{
				console.warn('[flush INV-01] self is not at index 0', displayed[0] && displayed[0].id);
			}

			const indices = this.userRegistry.users.map((user) => user.index);
			if (new Set(indices).size !== indices.length)
			{
				console.warn('[flush INV-01] duplicate index in the registry order', indices);
			}

			const totalDelta = delta.startedTalking.length + delta.stoppedTalking.length
				+ delta.videoOn.length + delta.videoOff.length;
			if (firstEightBefore && totalDelta === 0 && mode === 'grid')
			{
				const firstEightAfter = this.#firstEightIds(displayed);
				if (firstEightBefore.length === firstEightAfter.length
					&& !this.#sameIdSet(firstEightBefore, firstEightAfter))
				{
					console.warn(
						'[flush INV-01] first-8 set changed on a no-transition grid batch',
						{ before: firstEightBefore, after: firstEightAfter },
					);
				}
			}
		}

		/**
		 * @param {UserModel[]} displayed
		 * @return {number[]} ids of the leading page (slots 0..fullFirstPageCount-1)
		 */
		#firstEightIds(displayed)
		{
			return displayed.slice(0, GridUserCount.fullFirstPageCount).map((user) => user.id);
		}

		/**
		 * @param {number[]} a
		 * @param {number[]} b
		 * @return {boolean} whether both arrays hold the same id set
		 */
		#sameIdSet(a, b)
		{
			if (a.length !== b.length)
			{
				return false;
			}

			const setB = new Set(b);

			return a.every((id) => setB.has(id));
		}

		/**
		 * Whether this participant has a screen demonstration running, whichever key form the
		 * transport used (the Map is keyed by the raw id — a number on some transports, a numeric
		 * string on others; the tolerant lookup is the convention every other reader follows).
		 * @param {number|string} userId
		 * @return {boolean}
		 */
		#hasScreenshareStream(userId)
		{
			return this.screenshareStreams.has(userId)
				|| this.screenshareStreams.has(String(userId))
				|| this.screenshareStreams.has(Number(userId));
		}

		/**
		 * Drops one participant's screen demonstration: the stream and the pending media-only
		 * teardown together, in every key form. The model flag is left to the caller — the leave path
		 * clears it through `UserModel._onUpdateState`, the signal path clears it explicitly.
		 * @param {number|string} userId a `screenshareStreams` key
		 * @return {boolean} whether a stream was actually removed
		 */
		#releaseScreenshareStream(userId)
		{
			this.#cancelScreenshareTeardown(userId);

			const removedRaw = this.screenshareStreams.delete(userId);
			const removedString = this.screenshareStreams.delete(String(userId));
			const removedNumeric = this.screenshareStreams.delete(Number(userId));

			return removedRaw || removedString || removedNumeric;
		}

		/**
		 * Every form the transport could have used for one `screenshareStreams` key. The registry of
		 * pending teardowns has to be as tolerant as #hasScreenshareStream / #releaseScreenshareStream
		 * around it: a timer armed under one form and looked up under another would be armed twice and
		 * cancelled never, leaving an orphan free to drop a demonstration that is live again.
		 * @param {number|string} userId a `screenshareStreams` key
		 * @return {Array<number|string>}
		 */
		#screenshareKeyForms(userId)
		{
			return [userId, String(userId), Number(userId)];
		}

		/**
		 * @param {number|string} userId a `screenshareStreams` key
		 * @return {boolean}
		 */
		#hasScreenshareTeardown(userId)
		{
			return this.#screenshareKeyForms(userId).some((key) => this.#screenshareTeardownTimers.has(key));
		}

		/**
		 * @param {number|string} userId a `screenshareStreams` key
		 */
		#cancelScreenshareTeardown(userId)
		{
			this.#screenshareKeyForms(userId).forEach((key) => {
				const timer = this.#screenshareTeardownTimers.get(key);
				if (timer)
				{
					clearTimeout(timer);
					this.#screenshareTeardownTimers.delete(key);
				}
			});
		}

		/**
		 * Arms the media-only safety net (SCREENSHARE_MEDIA_TEARDOWN_GRACE): a media update stopped
		 * carrying this participant's sharing track. If the track comes back — which is what a camera
		 * toggle of the same participant looks like — setVideoStream cancels the timer and nothing
		 * happens; if it does not, and no screen-state signal / leave ends the demonstration either,
		 * the stream is dropped so the layout cannot stay in screenshare over a dead feed. Only for
		 * feeds we observe: our own demonstration is owned by the sharing UI and is never collected
		 * here.
		 * @param {number|string} userId a `screenshareStreams` key
		 */
		#armScreenshareTeardown(userId)
		{
			if (this.userRegistry.get(userId)?.localUser)
			{
				return;
			}

			if (!this.#hasScreenshareStream(userId) || this.#hasScreenshareTeardown(userId))
			{
				return;
			}

			this.#screenshareTeardownTimers.set(userId, setTimeout(() => {
				this.#cancelScreenshareTeardown(userId);
				if (this.isDestroyed)
				{
					return;
				}

				if (!this.#releaseScreenshareStream(userId))
				{
					return;
				}

				/** @type {UserModel} */
				const userModel = this.userRegistry.get(userId);
				if (userModel)
				{
					userModel.screenState = false;
				}

				// The flush reconciles activeScreenId and the mode off the resulting list.
				this.#scheduleRerank();
			}, SCREENSHARE_MEDIA_TEARDOWN_GRACE));
		}

		/**
		 * Normalises a `screenshareStreams` key into the sharer's userId.
		 *
		 * ALG-07 defines `state.activeScreenId` as the sharer's userId (`ownerOf` = identity) and the
		 * strip matches it against `UserModel.id` with `===`. The Map, however, is keyed by the raw
		 * transport id, which bitrix-jwt delivers as a numeric STRING (`endpoint.endpointId`), while
		 * `UserModel.id` is always an integer (`BX.prop.getInteger`) — so the raw key never matched and
		 * the sharer never got its dedicated slot. Normalising here, at the writers of the field,
		 * keeps the pure strip module free of runtime specifics.
		 *
		 * The Map keys are deliberately NOT normalised: every reader of the Map is tolerant of both
		 * forms (`has(id) || has(String(id))`) and `toggleSubscriptionRemoteVideoForGridView` matches
		 * on `String(id)` alone, so re-keying would silently drop the sharer's subscription.
		 * A key that is not a positive integer id is passed through unchanged rather than turned into
		 * `NaN`, so an unexpected key shape degrades to the previous behaviour instead of a broken one.
		 * @param {number|string|null} rawId a `screenshareStreams` key
		 * @return {number|string|null} the sharer's userId when the key is one, otherwise `rawId`
		 */
		#toSharerId(rawId)
		{
			const userId = Number(rawId);

			return Number.isInteger(userId) && userId > 0 ? userId : rawId;
		}

		/**
		 * Keeps `state.activeScreenId` pointing at the demonstration that is actually on screen.
		 *
		 * The field used to be written only by the Slider — `onPageChange` fires on a swipe and
		 * `onLayout` initialises it under an `=== null` guard — and reset only by the `ScrollViewGrid`
		 * `onLayout` prop, so the native `GridViewGrid` and pin mode had no reset at all. A sharer that
		 * changed mid-call therefore left a stale id behind and the strip kept handing slot 1 (ALG-07)
		 * to the previous one. Reconciled on the flush tick so the correction rides the flush's single
		 * setState (INV-01) instead of adding one.
		 *
		 * The centre is projected BY PAGE NUMBER, not by looking up the previous id. The `Slider` is
		 * uncontrolled — the page is never passed to it as a prop, it is the native view that owns it
		 * — and `getScreenshareList()` is reversed, so a demonstration that starts takes the FRONT of
		 * the list and shifts every existing index. Searching for the previous id would then move
		 * `currentPage` (which only feeds the dots indicator, renderDots) away from the page the
		 * native Slider still shows, lighting one dot while another tile is centred and handing the
		 * ALG-07 sharer slot to someone who is not on screen. Projecting by index keeps all three in
		 * step, and `onPageChange` (the swipe) writes both fields together anyway. With a single
		 * demonstration — the ordinary case — nothing about this differs from a lookup by id.
		 *
		 * ASSUMPTION (not verifiable offline, manual multi-sharing check): the native Slider keeps its
		 * page index when the list of pages changes underneath it.
		 */
		#reconcileActiveScreenId()
		{
			const screenshareList = this.getScreenshareList();
			const wasOnStrip = this.state.activeScreenId !== null;
			// Pin wins over screenshare (#currentRankMode), so while a participant is pinned the visible
			// composition is the pin strip on both sides of this transition and its window must be left
			// alone. Only a grid <-> screenshare-strip switch changes which view owns viewableIds.
			const switchesTheVisibleComposition = !this.state.pinnedUserId;

			if (screenshareList.length === 0)
			{
				if (wasOnStrip)
				{
					this.state.activeScreenId = null;
					this.state.currentPage = 0;
					if (switchesTheVisibleComposition)
					{
						// Leaving the strip: drop its rows:1 window so it does not leak into the grid
						// subscription (symmetric to unpinUser).
						this.viewableIds = [];
					}
				}

				return;
			}

			// Only bring the page into the bounds of the new list; the number itself belongs to the
			// native Slider.
			const page = Math.min(Math.max(this.state.currentPage || 0, 0), screenshareList.length - 1);
			if (page !== this.state.currentPage)
			{
				this.state.currentPage = page;
			}

			this.state.activeScreenId = this.#toSharerId(screenshareList[page].id);

			if (!wasOnStrip && switchesTheVisibleComposition)
			{
				// Entering the strip: drop the grid's viewable window for the same reason the exit
				// drops the strip's one — a stale grid window reaches
				// toggleSubscriptionRemoteVideoForGridView and subscribes the whole former first page
				// to video (INV-01 p.2). The reset used to live in the Slider.onLayout `=== null`
				// branch, which this reconciliation now runs ahead of, so the branch never fires; it
				// stays as a safety net for a strip entered without a flush.
				this.viewableIds = [];
			}
		}

		/**
		 * Current ranking regime, derived from state: pin wins over screenshare, otherwise grid.
		 *
		 * Distinct from #currentMode(), which is the layout derive (ALG-01) and answers a different
		 * question - which SURFACE is rendered - with the opposite source priority. This one only
		 * selects the ordering regime: the grid ranker, or the ALG-07 strip projection over it.
		 * @return {'grid'|'pin'|'screenshare'}
		 */
		#currentRankMode()
		{
			// The manual "force grid" toggle hides the featured surface entirely, so the strip
			// projection must not run either: ranking falls through to the plain grid path, exactly
			// as the legacy swapUsers/rankUsers carousel branches did once they were gated on
			// `effectiveView`. Without this the grid would be rendered over a strip order (self off
			// slot 0, the sharer parked on slot 1). `effectiveView` is 'grid' either because there is
			// no source - where the branches below return 'grid' anyway - or because manualGrid
			// forces it, so reading the single derive costs nothing and keeps presence in one place.
			if (this.#currentMode().effectiveView === 'grid')
			{
				return 'grid';
			}

			if (this.state.pinnedUserId)
			{
				return 'pin';
			}

			// screenshareStreams.size guards a stale activeScreenId: native GridView has no
			// ScrollViewGrid onLayout to null activeScreenId when a demo ends, so without this the mode
			// would stay 'screenshare' forever once the streams are gone, routing every later flush to
			// the strip instead of the grid. Consistent with the screenshareStreams.size !== 0 checks
			// the subscription/render paths already use to detect an active demo.
			if (this.state.activeScreenId !== null && this.screenshareStreams.size > 0)
			{
				return 'screenshare';
			}

			return 'grid';
		}

		/**
		 * Flat SIG-01 projection of a UserModel for the pure ranker. `index` is the durable
		 * position at flush entry; `order` falls back to the position when a join order is absent
		 * (self has none and is excluded from ranking anyway).
		 * @param {UserModel} user
		 * @param {number} index
		 * @return {CallCallsLayoutRanker.Participant}
		 */
		#toParticipant(user, index)
		{
			return {
				id: user.id,
				index,
				order: Number.isInteger(user.order) ? user.order : index,
				cameraState: Boolean(user.cameraState),
				talking: Boolean(user.talking),
				localUser: Boolean(user.localUser),
				videoOnAt: user.videoOnAt ?? null,
				talkingStart: user.talkingStart ?? null,
			};
		}

		/**
		 * Applies the ranker's permutations (positions in the displayed self@0 space) to the
		 * registry by id: replay the swaps on the displayed refs, then write the result back into
		 * the registry's displayed slots. Non-displayed (non-Connected/Connecting) slots keep their
		 * absolute position.
		 * @param {UserModel[]} displayed the displayed order passed to the ranker (self@0)
		 * @param {Array<[number, number]>} permutations
		 */
		#applyRankPermutations(displayed, permutations)
		{
			if (!permutations || permutations.length === 0)
			{
				return;
			}

			const finalOrder = displayed.slice();
			for (const [a, b] of permutations)
			{
				const tmp = finalOrder[a];
				finalOrder[a] = finalOrder[b];
				finalOrder[b] = tmp;
			}

			const users = this.userRegistry.users;
			let cursor = 0;
			for (let i = 0; i < users.length; i++)
			{
				const user = users[i];
				if (user.state === BX.Call.UserState.Connected || user.state === BX.Call.UserState.Connecting)
				{
					users[i] = finalOrder[cursor];
					cursor += 1;
				}
			}

			users.forEach((user, i) => { user.index = i; });
		}

		/**
		 * The participant order handed to the view layer (state.displayedUsers) for the current mode.
		 * Grid mode renders the durable registry order directly; pin/screenshare render a pure ALG-07
		 * lente projection over that same grid order, computed here and NEVER written back to the
		 * registry. Every strip render path and the subscription recompute read state.displayedUsers,
		 * so projecting here is enough to order the strip without disturbing the durable self@0 grid
		 * order the ranker maintains.
		 * @param {'grid'|'pin'|'screenshare'} [mode]
		 * @return {UserModel[]}
		 */
		#displayOrder(mode = this.#currentRankMode())
		{
			const displayed = this.getDisplayedUsers();
			if (mode === 'grid')
			{
				return displayed;
			}

			// LenteOrder is driven off state (pinnedUserId/activeScreenId) and ignores the delta — the
			// grid ranker has already consumed it — so this is a pure re-projection of the strip order.
			const out = LenteOrder.rank({
				users: displayed.map((user, index) => this.#toParticipant(user, index)),
				mode,
				state: {
					pinnedUserId: this.state.pinnedUserId,
					activeScreenId: this.state.activeScreenId,
				},
				restoreList: this.#restoreList,
			});

			return this.#projectOrder(displayed, out.permutations);
		}

		/**
		 * Replays strip permutations on a COPY of the displayed order and returns the reordered array,
		 * leaving the registry untouched (the strip is a projection, not a registry move). Same swap
		 * contract as #applyRankPermutations.
		 * @param {UserModel[]} displayed grid-ordered displayed users (self@0)
		 * @param {Array<[number, number]>} permutations
		 * @return {UserModel[]}
		 */
		#projectOrder(displayed, permutations)
		{
			const order = displayed.slice();
			if (!permutations || permutations.length === 0)
			{
				return order;
			}

			for (const [a, b] of permutations)
			{
				const tmp = order[a];
				order[a] = order[b];
				order[b] = tmp;
			}

			return order;
		}

		/**
		 * Snapshots the leave context (ALG-08) while the leaver is still Connected: its slot class
		 * (first page vs other page, measured among DISPLAYED users so dead non-Connected registry
		 * slots never shift positions 0..7) and the other-page participants eligible to be
		 * pulled up.
		 * @param {UserModel} leaver
		 * @return {{ wasFirstPage: boolean, candidates: UserModel[] }}
		 */
		#captureLeaveContext(leaver)
		{
			const displayed = this.getDisplayedUsers();
			const leaverPos = displayed.indexOf(leaver);

			return {
				wasFirstPage: leaverPos !== -1 && leaverPos < GridUserCount.fullFirstPageCount,
				candidates: leaverPos === -1 ? [] : displayed.slice(GridUserCount.fullFirstPageCount),
			};
		}

		/**
		 * Leave handling (ALG-08): clears return-list pairs that reference the leaver (D7) and, when
		 * a first-page slot was freed, pulls the best other-page candidate (rule 3: video first, then
		 * videoOnAt asc / order asc) into it with a single swap. The pull is committed to the registry
		 * here; the trailing #scheduleRerank in setUserState renders it as one setState (INV-01).
		 * @param {UserModel} leaver
		 * @param {?{ wasFirstPage: boolean, candidates: UserModel[] }} leaveContext null when the
		 *   leaver only dropped to Connecting (still displayed) — cleanup runs, the pull does not.
		 */
		#handleLeave(leaver, leaveContext)
		{
			// D7 — drop return-list pairs where the leaver is either side of the eviction (ALG-04
			// onLeave, "Connected -> not Connected"; Q-1: a non-Connected side is never restored).
			this.#restoreList = this.#restoreList.filter(
				(pair) => pair.talkerId !== leaver.id && pair.evictedId !== leaver.id,
			);

			// The pull only runs when a first-page slot actually freed (leaveContext captured, i.e.
			// the leaver left the displayed set).
			if (!leaveContext || !leaveContext.wasFirstPage)
			{
				return;
			}

			// Q-1: only fully Connected participants are pulled up (a reconnecting/Connecting tile
			// must not be promoted onto the first page).
			const candidates = leaveContext.candidates.filter(
				(user) => user.state === BX.Call.UserState.Connected,
			);
			if (candidates.length === 0)
			{
				return;
			}

			// Rule 3 == the head of the V1 resting order over the candidates.
			const best = V1_order(candidates)[0];
			if (!best)
			{
				return;
			}

			const users = this.userRegistry.users;
			const freedSlot = users.indexOf(leaver);
			const candidateSlot = users.indexOf(best);
			if (freedSlot === -1 || candidateSlot === -1 || freedSlot === candidateSlot)
			{
				return;
			}

			// One swap: the candidate takes the freed first-page slot, the now non-displayed leaver
			// moves to the candidate's other-page slot.
			users[freedSlot] = best;
			users[candidateSlot] = leaver;
			users.forEach((user, index) => { user.index = index; });
		}

		/**
		 * Reconnect reconcile (Q-1): drops return-list pairs whose talker or evicted participant is
		 * no longer Connected, run alongside #reconcileDelta so the delta and the return list are
		 * verified against the current state together.
		 */
		#reconcileRestoreList()
		{
			this.#restoreList = this.#restoreList.filter((pair) => {
				const talker = this.userRegistry.get(pair.talkerId);
				const evicted = this.userRegistry.get(pair.evictedId);

				return Boolean(talker) && talker.state === BX.Call.UserState.Connected
					&& Boolean(evicted) && evicted.state === BX.Call.UserState.Connected;
			});
		}

		// endregion

		componentDidMount()
		{
			this.emit(EventName.CallLayoutMounted);
			this.#reactionOnboarding.schedule();
		}

		/**
		 * Reconnect-edge reconciliation for the spotlight-period automaton (ALG-02, ERR-006).
		 * While reconnecting, the automaton holds the period on a transient source drop (the
		 * `isReconnecting` branch keeps `prevHasSource`/`manualGrid`); nothing re-runs the settle
		 * when the reconnect ENDS. If the source vanished for good mid-reconnect, the marker would
		 * stay latched and the next new period could open in grid instead of auto-featured. Run one
		 * explicit settle on the falling edge `isReconnecting: true -> false`, now that the
		 * connection is live and `hasSource` reflects reality (the controller reconciles the
		 * screenshare map against the server snapshot via `reconcileScreenshareAfterReconnect`
		 * before clearing the flag, so a source that vanished mid-outage is already gone here).
		 */
		componentDidUpdate(prevProps, prevState)
		{
			if (prevState.isReconnecting && !this.state.isReconnecting)
			{
				this.#settleSpotlightPeriod();
			}

			// The reactions button appears several state changes after mount.
			this.#reactionOnboarding.schedule();
			if (this.isReactionButtonVisible())
			{
				ReactionPicker.preloadQuickList();
			}
			if (
				prevState.associatedEntityName !== this.state.associatedEntityName
				|| prevState.isVideoconf !== this.state.isVideoconf
			)
			{
				this.refreshParticipantsListView();
			}
		}

		setUserStates(userStates)
		{
			if (!BX.type.isPlainObject(userStates))
			{
				return;
			}

			const userIds = Object.keys(userStates);
			let registryChanged = false;
			for (const userId of userIds)
			{
				const userState = userStates[userId]

				if (this.userRegistry.get(userId))
				{
					continue;
				}

				this.userRegistry.push(new UserModel({
					id: userId,
					name: this.userData[userId] ? this.userData[userId].name : '',
					avatar: this.userData[userId] ? this.userData[userId].avatar_hr : '',
					gender: this.userData[userId] ? this.userData[userId].gender : 'M',
					extranet: this.userData[userId] ? this.userData[userId].extranet : false,
					invited: this.userData[userId] ? this.userData[userId].invited : false,
					lastActivityDate: this.userData[userId] ? this.userData[userId].lastActivityDate : '',
					state: userState || BX.Call.UserState.Idle,
					order: this.getNextPosition(),
				}));
				registryChanged = true;
			}

			if (registryChanged)
			{
				// A participant invited into a running call enters the registry right here, and an
				// open participants sheet holds its own copy of the list — it has to be re-fed to
				// show the new row and count it in the header. No-op while the sheet is closed.
				this.refreshParticipantsListView();
			}

			// The single-joiner path (controller.onCallUserJoined) creates its model here, not in
			// addAllUsers, so this is the second and last place a buffered camera signal can find its
			// owner. Transitions ARE recorded here: no V1 pass follows, the tile is placed by the
			// insertUser of the subsequent setUserState(Connected) and the ranker needs the delta.
			this.#applyPendingCameraState();
		}

		updateTotalUsersCount(users)
		{
			if (this.state.totalUsersCount === users)
			{
				return;
			}
			this.setState({
				totalUsersCount: users
			});
		}

		/**
		 * Stores a reference to the QoS delta collector (Phase 2, P2.T3).
		 * Called by the controller right after CallLayout is created so that
		 * the local-user UserCard can pass live metric data to the debug drawer.
		 *
		 * @param {QoSCollector} collector
		 */
		setQoSCollector(collector)
		{
			this.qosCollector = collector || null;
		}

		/**
		 * Profile the layout holds for a participant, or undefined. This store is the one behind
		 * the name and the avatar of a user model, and it is filled only by setUserData — the
		 * shared user cache is a different store, and a participant present there can still be
		 * unknown here.
		 *
		 * @param {number|string} userId
		 * @return {Object|undefined}
		 */
		getUserData(userId)
		{
			return this.userData[userId];
		}

		setUserData(userData, { skipUpdate = false } = {})
		{
			let changed = false;
			for (const userId in userData)
			{
				if (!Object.hasOwn(userData, userId) || !userData[userId])
				{
					continue;
				}

				if (!this.userData[userId])
				{
					this.userData[userId] = {
						first_name: '',
						last_name: '',
						name: '',
						workPosition: '',
						extranet: false,
						invited: false,
						lastActivityDate: '',
						avatar_hr: '',
						gender: 'M',
					};
					changed = true;
				}

				if (userData[userId].first_name && this.userData[userId].first_name !== userData[userId].first_name)
				{
					this.userData[userId].first_name = userData[userId].first_name;
					changed = true;
				}
				if (userData[userId].last_name && this.userData[userId].last_name !== userData[userId].last_name)
				{
					this.userData[userId].last_name = userData[userId].last_name;
					changed = true;
				}
				if (userData[userId].name && this.userData[userId].name !== userData[userId].name)
				{
					this.userData[userId].name = userData[userId].name;
					changed = true;
				}

				if (userData[userId].work_position && this.userData[userId].workPosition !== userData[userId].work_position)
				{
					this.userData[userId].workPosition = userData[userId].work_position;
					changed = true;
				}

				if (userData[userId].extranet && this.userData[userId].extranet !== userData[userId].extranet)
				{
					this.userData[userId].extranet = userData[userId].extranet;
					changed = true;
				}

				if (userData[userId].invited && this.userData[userId].invited !== userData[userId].invited)
				{
					this.userData[userId].invited = userData[userId].invited;
					changed = true;
				}

				if (userData[userId].last_activity_date && this.userData[userId].lastActivityDate !== userData[userId].last_activity_date)
				{
					this.userData[userId].lastActivityDate = userData[userId].last_activity_date;
					changed = true;
				}

				if (userData[userId].avatar_hr)
				{
					const nextAvatar = Utils.isAvatarBlank(userData[userId].avatar_hr) ? '' : userData[userId].avatar_hr;
					if (this.userData[userId].avatar_hr !== nextAvatar)
					{
						this.userData[userId].avatar_hr = nextAvatar;
						changed = true;
					}
				}

				if (userData[userId].gender)
				{
					const nextGender = userData[userId].gender === 'F' ? 'F' : 'M';
					if (this.userData[userId].gender !== nextGender)
					{
						this.userData[userId].gender = nextGender;
						changed = true;
					}
				}

				const userModel = this.userRegistry.get(userId);
				if (userModel)
				{
					if (userData[userId].avatar_hr)
					{
						const nextAvatar = Utils.isAvatarBlank(userData[userId].avatar_hr) ? '' : userData[userId].avatar_hr;
						if (this.userData[userId].avatar_hr !== nextAvatar)
						{
							this.userData[userId].avatar_hr = nextAvatar;
							changed = true;
						}
					}
					else if (userData[userId].avatar)
					{
						const nextAvatar = Utils.isAvatarBlank(userData[userId].avatar) ? '' : userData[userId].avatar;
						if (this.userData[userId].avatar_hr !== nextAvatar)
						{
							this.userData[userId].avatar_hr = nextAvatar;
							changed = true;
						}
					}
					if (userModel.firstName !== this.userData[userId].first_name)
					{
						userModel.firstName = this.userData[userId].first_name;
						changed = true;
					}
					if (userModel.lastName !== this.userData[userId].last_name)
					{
						userModel.lastName = this.userData[userId].last_name;
						changed = true;
					}
					if (userModel.name !== this.userData[userId].name)
					{
						userModel.name = this.userData[userId].name;
						changed = true;
					}
					if (userModel.workPosition !== this.userData[userId].workPosition)
					{
						userModel.workPosition = this.userData[userId].workPosition;
						changed = true;
					}
					if (userModel.extranet !== this.userData[userId].extranet)
					{
						userModel.extranet = this.userData[userId].extranet;
						changed = true;
					}
					if (userModel.invited !== this.userData[userId].invited)
					{
						userModel.invited = this.userData[userId].invited;
						changed = true;
					}
					if (userModel.lastActivityDate !== this.userData[userId].lastActivityDate)
					{
						userModel.lastActivityDate = this.userData[userId].lastActivityDate;
						changed = true;
					}
					if (userModel.avatar !== this.userData[userId].avatar_hr)
					{
						userModel.avatar = this.userData[userId].avatar_hr;
						changed = true;
					}
					if (userModel.gender !== this.userData[userId].gender)
					{
						userModel.gender = this.userData[userId].gender;
						changed = true;
					}
				}
			}

			// Non-batched callers (controller.onCallUserNameUpdate, onSetCurrentUser) rely on
			// the final empty setState to flush in-place UserModel mutations to UI. Skip when
			// nothing actually changed - controller calls setUserData 10+ times on call start
			// for profile loading; without the guard each fired a no-op setState (53x observed).
			if (changed && !skipUpdate)
			{
				this.flushForceRender();

				// The profile of a participant invited into a running call arrives after their row
				// is already on screen, so an open participants sheet has to be re-fed to replace
				// the placeholder name and avatar. No-op while the sheet is closed.
				this.refreshParticipantsListView();
			}
		}

		addAllUsers(users, { skipUpdate = false } = {})
		{
			users.forEach((userData) => {
				const userId = userData.id;
				// if (!Object.hasOwn(userData, userId) || !userData[userId])
				// {
				// 	continue;
				// }

				if (!this.userData[userId])
				{
					this.userData[userId] = {
						first_name: '',
						last_name: '',
						name: '',
						workPosition: '',
						extranet: false,
						invited: false,
						lastActivityDate: '',
						avatar_hr: '',
						gender: 'M',
					};
				}

				if (userData.first_name)
				{
					this.userData[userId].first_name = userData.first_name;
				}
				if (userData.last_name)
				{
					this.userData[userId].last_name = userData.last_name;
				}
				if (userData.name)
				{
					this.userData[userId].name = userData.name;
				}

				if (userData.work_position)
				{
					this.userData[userId].workPosition = userData.work_position;
				}

				if (userData.extranet)
				{
					this.userData[userId].extranet = userData.extranet;
				}

				if (userData.invited)
				{
					this.userData[userId].invited = userData.invited;
				}

				if (userData.last_activity_date)
				{
					this.userData[userId].lastActivityDate = userData.last_activity_date;
				}

				if (userData.avatar_hr)
				{
					this.userData[userId].avatar_hr = Utils.isAvatarBlank(userData.avatar_hr) ? '' : userData.avatar_hr;
				}

				if (userData.gender)
				{
					this.userData[userId].gender = userData.gender === 'F' ? 'F' : 'M';
				}

				const userModel = this.userRegistry.get(userId);
				if (userModel)
				{
					userModel.firstName = this.userData[userId].first_name;
					userModel.lastName = this.userData[userId].last_name;
					userModel.name = this.userData[userId].name;
					userModel.workPosition = this.userData[userId].workPosition;
					userModel.extranet = this.userData[userId].extranet;
					userModel.invited = this.userData[userId].invited;
					userModel.lastActivityDate = this.userData[userId].lastActivityDate;
					userModel.avatar = this.userData[userId].avatar_hr;
					userModel.gender = this.userData[userId].gender;
				}

				if (this.userRegistry.get(userId))
				{
					return;
				}

				this.userRegistry.push(new UserModel({
					id: userId,
					name: this.userData[userId] ? this.userData[userId].name : '',
					avatar: this.userData[userId] ? this.userData[userId].avatar_hr : '',
					gender: this.userData[userId] ? this.userData[userId].gender : 'M',
					extranet: this.userData[userId] ? this.userData[userId].extranet : false,
					invited: this.userData[userId] ? this.userData[userId].invited : false,
					lastActivityDate: this.userData[userId] ? this.userData[userId].lastActivityDate : '',
					state: BX.Call.UserState.Idle,
					order: this.getNextPosition(),
				}));
			});

			// Camera signals that arrived before their model existed are applied now, while the models
			// are fresh and before the ordering pass below reads cameraState. No transition is
			// recorded: #applyRestingOrder right below already places those tiles into the V1 video
			// block, so a delta entry would make the next flush replay the very same move.
			this.#applyPendingCameraState({ recordTransition: false });

			// Single source of the mass-join order: establish the V1 resting base (ALG-02) once.
			// The subsequent per-user setUserState(Connected, {skipUpdate:true}) loop does NOT
			// re-place each joiner (insertUser is subordinated to skipUpdate), so this is the only
			// ordering pass — one O(N log N) sort instead of the former sort + O(N) insertUser per
			// joiner.
			this.userRegistry.users = this.#applyRestingOrder();

			if (!skipUpdate)
			{
				this.setState({
					displayedUsers: this.#displayOrder(),
				});
			}
		}

		/**
		 * Rebuilds `userRegistry.users` into the V1 resting order (ALG-02): local user at index 0,
		 * then the video block by `videoOnAt` asc (D3 fallback `order`), then the no-video block by
		 * `order` asc. Reuses the ranker's `V1_order` so the resting specification lives in exactly
		 * one place. Non-Connected participants carry `cameraState=false` and settle into the
		 * no-video block by `order`; they stay out of the displayed projection via getDisplayedUsers.
		 * @return {UserModel[]}
		 */
		#applyRestingOrder()
		{
			const users = this.userRegistry.users;
			const selfUser = users.find((user) => user.localUser);
			const rest = users.filter((user) => !user.localUser);
			const ordered = selfUser ? [selfUser, ...V1_order(rest)] : V1_order(rest);
			ordered.forEach((user, index) => { user.index = index; });

			return ordered;
		}

		/**
		 * Bulk handler for the onUsersJoined event: a single setState plus a single
		 * toggleSubscriptionRemoteVideoGrid call for the whole users batch.
		 * See SDD-mobile-callmobile-start-freezes-2026-06-10, P1.T2 (TPL-01).
		 *
		 * @param {Array<{id, name?, avatar_hr?, avatar?, extranet?}>} users
		 * @param {{ totalUsersCount?: number }} [options]
		 */
		applyUsersJoined(users, { totalUsersCount } = {})
		{
			if (!Array.isArray(users) || users.length === 0)
			{
				return;
			}

			const userDataMap = {};
			const validUsers = [];
			for (const user of users)
			{
				// `id` may arrive as either Int (legacy) or numeric string (bitrix-jwt
				// endpoint.endpointId, signaling payload). Both are acceptable as object
				// keys and downstream callers (setUserData / userRegistry) tolerate them.
				if (!user || user.id == null || user.id === '')
				{
					console.error('applyUsersJoined: invalid user entry', user);
					continue;
				}

				userDataMap[user.id] = {
					name: user.name,
					avatar_hr: user.avatar_hr,
					avatar: user.avatar,
					extranet: user.extranet,
				};
				validUsers.push(user);
			}

			if (validUsers.length === 0)
			{
				return;
			}

			// A mass-join builds the V1 base before camera streams attach; open the entry window so the
			// first camera arrivals rebuild the full resting order instead of relying on incremental swaps
			// against an interleaved no-video base (entry regrouping bug).
			this.entryRestingDeadline = Date.now() + ENTRY_RESTING_ORDER_WINDOW;

			this.setUserData(userDataMap, { skipUpdate: true });
			this.addAllUsers(validUsers, { skipUpdate: true });
			for (const user of validUsers)
			{
				this.setUserState(user.id, BX.Call.UserState.Connected, false, { skipUpdate: true });
			}

			const stateUpdate = {
				displayedUsers: this.#displayOrder(),
				floorRequestUsers: this.getFloorRequestUsers(3),
				floorRequestSelf: this.userRegistry.get(env.userId).floorRequestState,
				status: this.getDisplayedUserCount() > 0 ? 'call' : this.state.status,
			};
			if (totalUsersCount !== undefined)
			{
				stateUpdate.totalUsersCount = totalUsersCount;
			}

			this.setState(stateUpdate);
			// Use the router (toggleSubscriptionRemoteVideo) instead of toggleSubscriptionRemoteVideoGrid
			// directly - the router selects between grid-view (viewable-based, with viewableIds) and
			// page-based subscription depending on useGridView. Calling Grid directly here skipped the
			// grid-view branch on call start.
			this.toggleSubscriptionRemoteVideo();

			this.refreshParticipantsListView();
		}

		redraw()
		{
			this.setState({});
		}

		// Trailing-debounced empty force-render that flushes in-place UserModel mutations
		// (mic/video state) to the UI. Collapses both a synchronous burst (native mic-state
		// seed for every participant on call start) AND a cross-tick stream (per-bot mic-state
		// arriving as separate onCallUserMicrophoneState events on a live mass-join) into one
		// setState per quiet window. A lone runtime mute/unmute renders after the debounce
		// window - imperceptible for a remote participant's mic icon.
		flushForceRender()
		{
			const now = Date.now();
			if (!this.forceRenderDeferredSince)
			{
				this.forceRenderDeferredSince = now;
			}

			if (this.forceRenderTimer)
			{
				clearTimeout(this.forceRenderTimer);
				this.forceRenderTimer = null;
			}

			if (now - this.forceRenderDeferredSince >= UPDATE_USER_INFO_MAX_WAIT)
			{
				this.#flushForceRenderNow();
				return;
			}

			this.forceRenderTimer = setTimeout(() => {
				this.forceRenderTimer = null;
				this.#flushForceRenderNow();
			}, UPDATE_USER_INFO_DEBOUNCE);
		}

		#flushForceRenderNow()
		{
			if (this.forceRenderTimer)
			{
				clearTimeout(this.forceRenderTimer);
				this.forceRenderTimer = null;
			}
			this.forceRenderDeferredSince = 0;

			if (this.isDestroyed)
			{
				return;
			}

			this.setState({});
		}

		hideUIAfterInactivity()
		{
			if (!this.inactivityTimeout || this.state.reactionPickerVisible)
			{
				return;
			}

			if (this.inactivityTimer)
			{
				clearTimeout(this.inactivityTimer);
				this.inactivityTimer = null;
			}

			this.inactivityTimer = setTimeout(() => {
				this.inactivityTimer = null;
				// Guard: only flush setState when panelVisible actually changes.
				if (this.state.panelVisible !== false)
				{
					this.setState({ panelVisible: false });
				}
			}, this.inactivityTimeout);
		}

		setIsNativeSwitchingTypeSupported(value)
		{
			this.setState({ isNativeSwitchingTypeSupported: value });
		}

		toggleUI()
		{
			if (this.state.reactionPickerVisible)
			{
				this.toggleReactionPicker(false);

				return;
			}

			if (this.state.floorRequestSelf)
			{
				this.setState({ panelVisible: !this.state.panelVisible });
				clearTimeout(this.inactivityTimer);
				return;
			}

			this.setState({ panelVisible: !this.state.panelVisible });
			this.hideUIAfterInactivity();
		}

		getNextPosition()
		{
			return this.lastPosition++;
		}

		setCentralUser(userId)
		{
			if (this.centralUserId === userId)
			{
				return;
			}
			/* if (userId == this.userId && this.getUsersWithVideo().length > 0)
			{
				return;
			} */
			const userModel = this.userRegistry.get(userId);

			if (!userModel)
			{
				return;
			}

			this.userRegistry.users.forEach((userModel) => {
				userModel.centralUser = (userModel.id == userId);
			});
			this.centralUserId = userId;
			this.setState({
				centralUserId: userId,
				centralUserVideoPaused: userModel.videoPaused,
				remoteStream: this.videoStreams.hasOwnProperty(userId)
					? this.videoStreams[userId]
					: (this.screenshareStreams.has(userId) || this.screenshareStreams.has(String(userId))
						? this.screenshareStreams.get(userId) || this.screenshareStreams.get(String(userId))
						: null),
				localStream: this.videoStreams.hasOwnProperty(this.userId) ? this.videoStreams[this.userId] : null,
			});
			this.emit(EventName.SetCentralUser, [userId]);

			this.toggleSubscriptionRemoteVideo();
		}

		pinUser(userId)
		{
			if (!this.userRegistry.get(userId))
			{
				console.error(`User ${userId} is not known`);

				return;
			}

			// The pin layout renders the pinned user out of displayedUsers, so a participant without a
			// tile (still being dialed, already gone) cannot be pinned.
			if (!this.getDisplayedUsers().some((user) => user.id === Number(userId)))
			{
				return;
			}

			this.setCentralUser(userId);
			this.setState({
				pinnedUserId: userId,
			}, () => {
				// Re-rank immediately on pin (G14), mirroring pinUserInGrid: without this the strip
				// stays in the prior order until an unrelated speech/camera event flushes it.
				this.#scheduleRerank({ flushNow: true });
				// Pin axis of the spotlight-period automaton (ALG-02): pinnedUserId is fresh
				// only in the setState callback, so the hasSource edge is settled here.
				this.#settleSpotlightPeriod();
			});
		}

		unpinUser()
		{
			// The viewable ids left from the pin-grid (rows: 1) describe a different
			// composition than the main grid we're switching back to. Resetting them
			// lets toggleSubscriptionRemoteVideoForGridView fall back to the first page
			// of users until native GridView emits onViewableItemsChanged again.
			this.viewableIds = [];

			this.setCentralUser(this.getPresenterUserId());
			this.setState({
				pinnedUserId: 0,
			}, () => {
				// Re-rank immediately on unpin (G14), mirroring unpinUserInGrid, so the returning
				// centre and the strip settle back to the current mode's order in one flush.
				this.#scheduleRerank({ flushNow: true });
				// Pin axis of the spotlight-period automaton (ALG-02): settled in the callback.
				this.#settleSpotlightPeriod();
			});
		}

		getPresenterUserId()
		{
			let currentPresenterId = this.presenterId;
			if (currentPresenterId === this.userId)
			{
				currentPresenterId = 0;
			}

			const currentPresenterModel = this.userRegistry.get(currentPresenterId);

			// 1. Current user, who is sharing screen has top priority
			if (currentPresenterModel && currentPresenterModel.screenState === true)
			{
				return currentPresenterId;
			}

			// 2. If current user is not sharing screen, but someone is sharing - he should become presenter
			const sharingUser = this.userRegistry.users.find((userModel) => userModel.screenState);
			if (sharingUser)
			{
				return sharingUser.id;
			}

			// 3. If current user is talking, or stopped talking less then one second ago - he should stay presenter
			if (currentPresenterModel && currentPresenterModel.wasTalkingAgo() < 1000)
			{
				return currentPresenterId;
			}

			// 4. Return currently talking user
			const usersByTalking = this.userRegistry.users
				.filter((userModel) => userModel.state === BX.Call.UserState.Connected && !userModel.localUser)
				.sort((user1, user2) => {
					return user1.wasTalkingAgo() - user2.wasTalkingAgo();
				});

			if (usersByTalking.length > 0)
			{
				return usersByTalking[0].id;
			}

			// return current presenter
			return this.presenterId;
		}

		getDisplayedUsers()
		{
			return this.userRegistry.users.filter((userModel) => userModel.state === BX.Call.UserState.Connected || userModel.state === BX.Call.UserState.Connecting)
		}

		getDisplayedUserCount()
		{
			return this.getDisplayedUsers().length;
		}

		getParticipants()
		{
			return selectCountedParticipants(this.userRegistry.users);
		}

		// Composition behind the participants sheet: connected participants plus the ones that are
		// still being dialed (AC-010). Separate from getParticipants() on purpose — that one feeds
		// the "N of M" indicator on the call screen, which counts who is actually in the call.
		getParticipantsForList()
		{
			return selectListedParticipants(this.userRegistry.users);
		}

		getFloorRequestUsers(limit = 0)
		{
			const result = [];
			for (const userModel of this.userRegistry.users)
			{
				if (
					userModel.state === BX.Call.UserState.Connected
					&& userModel.floorRequestState
				)
				{
					result.push(userModel);
					if (limit > 0 && result.length >= limit)
					{
						return result;
					}
				}
			}

			return result;
		}

		getLeftUser(userId)
		{
			let candidateUserId = null;
			for (let i = 0; i < this.userRegistry.users.length; i++)
			{
				const userModel = this.userRegistry.users[i];
				if (userModel.id === userId && candidateUserId)
				{
					return candidateUserId;
				}

				if (!userModel.localUser && userModel.state === BX.Call.UserState.Connected)
				{
					candidateUserId = userModel.id;
				}
			}

			return candidateUserId;
		}

		getRightUser(userId)
		{
			let candidateUserId = null;
			for (let i = this.userRegistry.users.length - 1; i >= 0; i--)
			{
				const userModel = this.userRegistry.users[i];
				if (userModel.id == userId && candidateUserId)
				{
					return candidateUserId;
				}

				if (!userModel.localUser && userModel.state == BX.Call.UserState.Connected)
				{
					candidateUserId = userModel.id;
				}
			}

			return candidateUserId;
		}

		switchPresenter(presenterId)
		{
			const newPresenterId = presenterId || this.getPresenterUserId();
			if (!newPresenterId || newPresenterId === this.presenterId)
			{
				return;
			}

			this.presenterId = newPresenterId;
			this.userRegistry.users.forEach((userModel) => userModel.presenter = userModel.id == this.presenterId);
			this.setState({
				presenterUserId: newPresenterId,
			});

			if (!this.state.pinnedUserId)
			{
				this.setCentralUser(newPresenterId);
			}
		}

		setChatCounter(chatCounter)
		{
			this.setState({
				chatCounter,
			});
		}

		getIsLandscapeOrientation()
		{
			return device.screen.orientation === 'landscape' || device.screen.height < device.screen.width;
		}

		setCameraState(cameraState)
		{
			if (!CallUtil.havePermissionToBroadcast('cam') && cameraState)
			{
				return;
			}

			this.setState({
				displayedUsers: this.#displayOrder(),
			});
			cameraState = Boolean(cameraState);
			this.localUserModel.cameraState = cameraState;
		}

		setMirrorLocalVideo(mirrorLocalVideo)
		{
			this.setState({
				mirrorLocalVideo,
			});
		}

		setHideLocalVideo(hideLocalVideo)
		{
			this.setState({
				hideLocalVideo,
			});
		}

		setMuted(isMuted)
		{
			const microphoneStateBefore = this.localUserModel.microphoneState;

			this.localUserModel.microphoneState = !isMuted;
			this.setState({
				microphoneState: !isMuted,
			});

			// Same reason as in setUserMicrophoneState (AC-008), but for the local row: the server
			// channel is cut off for the own userId there, so the owner of the local microphone state
			// is the only one left to feed an open participants sheet.
			if (shouldRefreshParticipantsList(microphoneStateBefore, !isMuted))
			{
				this.refreshParticipantsListView();
			}
		}

		setRecordState(recordState)
		{
			this.setState({
				recordState: recordState === 'started',
			});
		}

		setScreenState(screenState)
		{
			this.setState({
				screenState: screenState,
			});
		}

		/**
		 * Creates a model for a participant this device has no model for yet but that a provider
		 * already reports as being dialed, so the participants list can show them before they answer
		 * (AC-010). Whether this is such a participant is decided by
		 * `shouldRegisterDialingParticipant`; this method only performs the registration.
		 *
		 * @param {number|string} userId
		 * @return {UserModel|null}
		 */
		#registerDialingUser(userId)
		{
			this.setUserStates({ [userId]: BX.Call.UserState.Idle });

			return this.userRegistry.get(userId);
		}

		setUserState(userId, newState, shouldChangeUI = true, { skipUpdate = false } = {})
		{
			/** @type {UserModel} */
			let user = this.userRegistry.get(userId);
			if (shouldRegisterDialingParticipant(newState, Boolean(user)))
			{
				user = this.#registerDialingUser(userId);
			}

			let newStatus = this.state.status;
			if (!user || user.state == newState)
			{
				return;
			}

			if (newState !== BX.Call.UserState.Connected && this.talkingUsersDelays.has(userId))
			{
				clearTimeout(this.talkingUsersDelays.get(userId));
				this.talkingUsersDelays.delete(userId);
			}

			if (newState !== BX.Call.UserState.Connected)
			{
				// D10 — a leaving/reconnecting tile must not fire a deferred demotion later.
				this.#clearPromotionHold(userId);
			}

			// A participant leaving Connected must not carry pending transitions into the
			// next flush (Q-1): drop its delta entries alongside the state mutation.
			const leftConnected = user.state === BX.Call.UserState.Connected
				&& newState !== BX.Call.UserState.Connected;

			// Root cause of the stale restore-list pair: the return list and the delta reference
			// DISPLAYED candidates (Connected or Connecting). A tile that leaves the candidate set
			// WITHOUT going through Connected — e.g. a silently-evicted Connecting participant going
			// Connecting -> Idle — must ALSO drop its delta and any return-list pair referencing it
			// (by talkerId/evictedId, D7/ALG-04). Otherwise a stale pair survives until
			// reconnect-reconcile and can crash the 2.B.1.c ranker branch. Both cases route through
			// #handleLeave below.
			const leftConnectedCandidate = (user.state === BX.Call.UserState.Connected
					|| user.state === BX.Call.UserState.Connecting)
				&& newState !== BX.Call.UserState.Connected;

			// A first-page slot frees only when the participant leaves the DISPLAYED set — both
			// Connected and Connecting render a tile (getDisplayedUsers), so a Connected -> Connecting
			// reconnect blip keeps the slot occupied and must not trigger a candidate pull. Capture
			// the leave context (ALG-08) BEFORE the mutation, while the leaver is still displayed. The
			// pull stays keyed to the normative onLeave (Connected -> not-displayed); a Connecting
			// leave only triggers cleanup (leaveContext stays null, so #handleLeave skips the pull).
			const leftDisplayed = leftConnected && newState !== BX.Call.UserState.Connecting;
			const leaveContext = leftDisplayed ? this.#captureLeaveContext(user) : null;

			// Camera invariant R2 (#applyEffectiveCameraState): the two inputs of `cameraState` are
			// reset together. The assignment below runs UserModel._onUpdateState, which drops
			// `cameraSignal` (and the flag) once the participant leaves the DISPLAYED set; the other
			// input lives here in the layout, so the stale stream is dropped in the same step. Left
			// behind, it stays an input of the derivation: a re-joining participant would re-derive
			// `cameraState = true` off a stream that stopped arriving long ago, stamp a phantom
			// videoOn, and drop its D10 promotion hold on a transition that never happened.
			const leftDisplayedSet = newState !== BX.Call.UserState.Connected
				&& newState !== BX.Call.UserState.Connecting;

			if (leftDisplayedSet && this.videoStreams && this.videoStreams.hasOwnProperty(userId))
			{
				delete this.videoStreams[userId];
			}

			if (leftDisplayedSet)
			{
				// A participant that is gone can no longer end its own demonstration by signal, so the
				// leave IS the end of it. `UserModel._onUpdateState` clears `screenState` below; the
				// stream lives here in the layout and is dropped in the same step.
				this.#releaseScreenshareStream(userId);
				// Same reset, third input: the remembered `videoOnAt` of a camera that went off just
				// before the leave. `_onUpdateState` clears every per-camera field it can reach
				// (cameraSignal, videoOnAt, videoOnSuppressed); this one lives in the layout, so it is
				// dropped here or a re-join inside CAMERA_FLAP_WINDOW would redeem a stamp owed to the
				// participant that left and jump the tile ahead in the V1 video block. The user id
				// arrives both as a number and as a string here, while the flap is keyed by
				// `userModel.id` — normalise before deleting.
				this.#cameraFlap.delete(user.id);
			}

			user.state = newState;

			const isDisplayedState = newState === BX.Call.UserState.Connected
				|| newState === BX.Call.UserState.Connecting;

			if (isDisplayedState && !user.screenState && this.#hasScreenshareStream(userId))
			{
				// A Connected -> Connecting blip clears `screenState` (UserModel._onUpdateState) while
				// the demonstration stream stays subscribed. Restored for BOTH displayed states: on the
				// way into Connecting the strip would otherwise collapse for the length of the blip —
				// getScreenshareList filters on the flag, so the list empties, the reconciliation drops
				// activeScreenId, the mode falls back to grid and the subscriptions are recomputed under
				// grid rules — and on the way back Connected restores it for good. The leave path above
				// has already released the stream for any non-displayed state, and an ordinary stop
				// removes it from the Map, so nothing that really ended can be resurrected here.
				user.screenState = true;
			}

			if (leftConnectedCandidate)
			{
				this.#resetDeltaFor(userId);
				this.#handleLeave(user, leaveContext);
			}

			if (newState == BX.Call.UserState.Connected)
			{
				// In the mass-join path (applyUsersJoined) the resting order (V1, ALG-02) is set
				// once by addAllUsers; suppress per-joiner re-placement here so a batch stays a
				// single ordering pass (skipUpdate == the mass-join batch flag).
				this.insertUser(userId, { skipReorder: skipUpdate });
				newStatus = 'call';
				this.hideUIAfterInactivity();

			}

			if (newState == BX.Call.UserState.Connecting && this.getDisplayedUserCount() === 0)
			{
				newStatus = this.state.status == 'call' ? 'call' : 'connecting';
			}

			// maybe switch central user
			if (this.centralUserId == this.userId && newState == BX.Call.UserState.Connected)
			{
				this.setCentralUser(userId);
			}

			if (userId == this.state.pinnedUserId)
			{
				if (newState != BX.Call.UserState.Connected)
				{
					this.unpinUser();
				}
			}
			else if (userId == this.centralUserId)
			{
				if (newState == BX.Call.UserState.Connected)
				{
					// this.centralUser.blurVideo(false);
				}
				else
				{
					this.switchPresenter();
				}
			}

			if (!skipUpdate)
			{
				// Guard: skip setState when none of the values changed.
				// Without this guard, setUserState called from controller for already-Connected
				// users (or other transitions where status stays 'call' and floor-request stays
				// empty) fires ~50 no-op setStates per session - each cascading to NxUserCard +
				// NxNameBadge re-renders.
				const nextFloorRequestUsers = this.getFloorRequestUsers(3);
				const nextFloorRequestSelf = this.userRegistry.get(env.userId).floorRequestState;
				const prevFloorRequestUsers = this.state.floorRequestUsers;
				const floorRequestUsersChanged = !prevFloorRequestUsers
					|| prevFloorRequestUsers.length !== nextFloorRequestUsers.length
					|| nextFloorRequestUsers.some((u, i) => u !== prevFloorRequestUsers[i]);

				if (
					floorRequestUsersChanged
					|| nextFloorRequestSelf !== this.state.floorRequestSelf
					|| newStatus !== this.state.status
				)
				{
					this.setState({
						floorRequestUsers: nextFloorRequestUsers,
						floorRequestSelf: nextFloorRequestSelf,
						status: newStatus,
					});
				}

				if (shouldChangeUI)
				{
					this.updateDisplayedUsers();
				}
			}

			if (!skipUpdate)
			{
				const currentPage = this.scrollManager.getCurrentGridPage();
				if (currentPage !== 1)
				{
					let newPage = this.scrollManager.getCurrentPage();
					if (currentPage > newPage)
					{
						this.scrollManager.setCurrentGridPage(newPage);
						this.subscribeOnNewPage();
						//TODO: should we do smooth scroll after triggering page change due to another user exit?
						//this.scrollPage();
					}
				}

				// The subscription recompute moved into the rerank flush (INV-01: one per batch),
				// replacing the former per-call toggleSubscriptionRemoteVideo(). Scheduled
				// unconditionally so a state change with shouldChangeUI=false (reconnect restore)
				// still recomputes subscriptions; coalesces with the shouldChangeUI display refresh.
				this.#scheduleRerank();
			}
		}

		insertUser(userId, { skipReorder = false } = {})
		{
			// Mass-join subordinates placement to the single V1 pass in addAllUsers; a
			// per-joiner re-place here would re-tumble that order (risking O(N^2) over the batch).
			if (skipReorder)
			{
				return;
			}

			const users = this.userRegistry.users;
			const userIndex = users.findIndex(user => user.id === userId);

			if (userIndex === -1) return;

			const user = users[userIndex];

			// The local user must always stay first regardless of camera/screen state,
			// otherwise turning off the local camera in a large room would push
			// env.userId to the bottom of the list.
			if (user.localUser)
			{
				if (userIndex !== 0)
				{
					users.splice(userIndex, 1);
					users.unshift(user);
					users.forEach((u, i) => { u.index = i; });
				}
				else if (user.index !== 0)
				{
					user.index = 0;
				}
				return;
			}

			if (users.length <= GridUserCount.fullFirstPageCount) {
				if (user.index !== userIndex) {
					user.index = userIndex;
				}
				return;
			}

			const remainingStart = GridUserCount.fullFirstPageCount;
			let insertIndex;

			// Video block is keyed on cameraState ONLY, matching the V1 resting order (ALG-02):
			// screenState switches the lente regime, it does not order the main grid. A joiner
			// with video lands at the end of the video block, one without video at the end of the
			// no-video block (D6).
			if (user.cameraState)
			{
				let lastWithVideoIndex = remainingStart - 1;
				for (let i = users.length - 1; i >= remainingStart; i--)
				{
					if (users[i].cameraState) {
						lastWithVideoIndex = i;
						break;
					}
				}
				insertIndex = lastWithVideoIndex + 1;
			}
			else
			{
				insertIndex = users.length;
			}

			if (insertIndex === userIndex)
			{
				if (user.index !== userIndex)
				{
					user.index = userIndex;
				}
				return;
			}

			const adjustedIndex = insertIndex > userIndex ? insertIndex - 1 : insertIndex;

			users.splice(userIndex, 1);
			users.splice(adjustedIndex, 0, user);

			const startIndex = Math.min(userIndex, adjustedIndex);
			for (let i = startIndex; i < users.length; i++)
			{
				users[i].index = i;
			}
		}

		// State/join/leave display refresh. Funnels into the single rerank window so it coalesces
		// with talk/video/screen triggers of the same batch into one flush (one setState + one
		// subscription recompute, INV-01). Callers mutate the user model + state synchronously
		// before this, so deferring the render introduces no race; on a live mass-join the per-user
		// re-render of the whole growing list collapses into one render per quiet window.
		updateDisplayedUsers()
		{
			this.#scheduleRerank();
		}

		getUserTalking(userId)
		{
			const user = this.userRegistry.get(userId);
			if (!user)
			{
				return false;
			}

			return Boolean(user.talking);
		}

		setUserTalking(userId, talking)
		{
			/** @type {UserModel} */
			const user = this.userRegistry.get(userId);
			if (user)
			{
				if (this.talkingUsersDelays.has(userId))
				{
					clearTimeout(this.talkingUsersDelays.get(userId));
				}
				if (talking)
				{
					if (user.talking === talking) return;

					const startTimer = setTimeout(() => {
						if (user.state === BX.Call.UserState.Connected && user.microphoneState)
						{
							user.talking = true;
							user.talkingStart = MonotonicClock.nextTick();
							this.#recordTransition('startedTalking', userId);
							// D10 — confirmed speech is about to promote this no-video tile to the first page
							// (group 1). Arm the promotion hold here, once, so the horizon is fixed from the
							// promotion and survives however the speech later ends (mute/disconnect flip
							// `talking` outside this seam). Re-talk does not restart it (#armPromotionHold
							// is a no-op while a hold is already running).
							this.#armPromotionHold(userId);
							// Confirmed speech: sticky-short window so the speaker surfaces within the
							// speech-start debounce window. The transition already sits in the delta.
							this.#scheduleRerank({ hasConfirmedSpeech: true });
						}
					}, STARTTALKING_DELAY);

					this.talkingUsersDelays.set(userId, startTimer);
				}
				if (!talking)
				{
					const stopTimer = setTimeout(() => {
						if (user.state === BX.Call.UserState.Connected)
						{
							user.talking = false;
							// D10 — while a promotion hold is running this is a speech-promoted no-video
							// tile: it parks on the first page and the hold owns the demotion timing, so
							// here we only drop the speaking badge in place (no reorder). Tiles with no hold
							// (video, or never speech-promoted) take the immediate path.
							if (this.#promotionHolds.has(userId))
							{
								this.flushForceRender();
							}
							else
							{
								this.#recordTransition('stoppedTalking', userId);
								this.#scheduleRerank({ hasConfirmedSpeech: true });
							}
						}
					}, STOPTALKING_DELAY);

					this.talkingUsersDelays.set(userId, stopTimer);
				}

				if (userId == this.userId && this.state.floorRequestSelf)
				{
					this.hideUIAfterInactivity();
				}
			}
		}

		/**
		 * D10 — arm the promotion hold for a no-video tile that speech is about to lift onto the first
		 * page. Fixed horizon from the promotion: an already-running hold is left untouched, so repeated
		 * speech never restarts it (that is what stops the tile flapping). Self and video tiles are never
		 * speech-promoted over video, so they get no hold. The demotion itself is decided later off the
		 * model `talking` flag (see #onPromotionHoldElapsed), which is robust to mute/disconnect.
		 * @param {number} userId
		 */
		#armPromotionHold(userId)
		{
			const user = this.userRegistry.get(userId);
			if (!user || user.localUser || user.cameraState)
			{
				return;
			}
			if (this.#promotionHolds.has(userId))
			{
				return;
			}
			this.#promotionHolds.set(
				userId,
				setTimeout(() => this.#onPromotionHoldElapsed(userId), PROMOTION_HOLD),
			);
		}

		/**
		 * D10 — the hold horizon elapsed. If the participant has settled (model `talking` is false —
		 * true after a VAD stop, a mute, or a disconnect), deliver the deferred `stoppedTalking` so the
		 * ranker's group 2 demotes the tile (resolving the return-list pair, or no-op if there is nothing
		 * to pull up). If they are still speaking, keep the tile and re-check shortly so the demotion
		 * lands on their first pause instead of mid-phrase.
		 * @param {number} userId
		 */
		#onPromotionHoldElapsed(userId)
		{
			this.#promotionHolds.delete(userId);
			const user = this.userRegistry.get(userId);
			if (!user || user.state !== BX.Call.UserState.Connected)
			{
				return;
			}
			if (user.talking)
			{
				this.#promotionHolds.set(
					userId,
					setTimeout(() => this.#onPromotionHoldElapsed(userId), PROMOTION_HOLD_RECHECK),
				);

				return;
			}
			this.#recordTransition('stoppedTalking', userId);
			this.#scheduleRerank();
		}

		/**
		 * D10 — cancel a pending promotion hold (tile enables video, or leaves/reconnects).
		 * @param {number} userId
		 */
		#clearPromotionHold(userId)
		{
			if (this.#promotionHolds.has(userId))
			{
				clearTimeout(this.#promotionHolds.get(userId));
				this.#promotionHolds.delete(userId);
			}
		}

		setUserMicrophoneState(userId, isMicrophoneOn)
		{
			// The local microphone state belongs to setMuted() alone. In a multi-device call another
			// session of this user is a separate media server participant publishing under the SAME
			// userId, so its mic state would land on the local model and light up the mic-off badge.
			if (userId == this.userId)
			{
				return;
			}

			/** @type {UserModel} */
			const user = this.userRegistry.get(userId);
			if (user && user.microphoneState !== isMicrophoneOn)
			{
				if (!isMicrophoneOn && this.talkingUsersDelays.has(userId))
				{
					clearTimeout(this.talkingUsersDelays.get(userId));
					this.talkingUsersDelays.delete(userId);
				}

				user.microphoneState = isMicrophoneOn;
				// Coalesced force-render - NameBadge picks up the in-place mutation. Batched so
				// the call-start native seed (mic state for every user) costs one re-render.
				this.flushForceRender();

				// An open participants sheet renders a microphone indicator per row (AC-008); it holds
				// its own copy of the list, so the change has to be re-fed the same way a screensharing
				// change is. No-op while the sheet is closed.
				this.refreshParticipantsListView();
			}
		}

		setUserVideoPaused(userId, videoPaused)
		{
			/** @type {UserModel} */
			const user = this.userRegistry.get(userId);
			if (user && user.videoPaused != videoPaused)
			{
				user.videoPaused = videoPaused;

				if (userId == this.centralUserId)
				{
					this.setState({ centralUserVideoPaused: videoPaused });
					return;
				}

				// Non-central user: coalesced force-render of the paused-video overlay.
				this.flushForceRender();
			}
		}

		getUserFloorRequestState(userId)
		{
			const user = this.userRegistry.get(userId);
			if (!user)
			{
				return false;
			}

			return Boolean(user.floorRequestState);
		}

		setUserFloorRequestState(userId, userFloorRequestState)
		{
			/** @type {UserModel} */
			const user = this.userRegistry.get(userId);
			if (!user)
			{
				return;
			}
			const state = Boolean(userFloorRequestState);

			if (user.floorRequestState !== state)
			{
				user.floorRequestState = state;

				this.setState({
					floorRequestUsers: this.getFloorRequestUsers(3),
					floorRequestSelf: this.userRegistry.get(env.userId).floorRequestState,
				});
				this.refreshFloorRequestsListView();
			}

			if (userId == this.userId && !Boolean(userFloorRequestState))
			{
				this.hideUIAfterInactivity();
			}
		}

		/**
		 * Marks whether a participant holds the right to speak while the room forbids audio.
		 * Mirrors the web `CallView.setUserPermissionToSpeakState`: an unknown participant and an
		 * inactive one are left alone, so an event about somebody who never entered the call (or
		 * already left it) cannot flip a stale row.
		 *
		 * @param {number|string} userId
		 * @param {boolean} permissionToSpeakState
		 */
		setUserPermissionToSpeakState(userId, permissionToSpeakState)
		{
			/** @type {UserModel} */
			const user = this.userRegistry.get(userId);
			if (!user)
			{
				return;
			}

			const state = Boolean(permissionToSpeakState);
			if (user.permissionToSpeak === state)
			{
				return;
			}

			const userState = user.state;
			const userActive = (
				userState !== BX.Call.UserState.Idle
				&& userState !== BX.Call.UserState.Declined
				&& userState !== BX.Call.UserState.Unavailable
				&& userState !== BX.Call.UserState.Busy
			);
			if (!userActive)
			{
				return;
			}

			user.permissionToSpeak = state;
			this.refreshFloorRequestsListView();
		}

		/**
		 * Resets the right to speak for the whole registry: the room-wide restriction revokes
		 * every individual grant at once (web `setAllUserPermissionToSpeakState`).
		 *
		 * @param {boolean} permissionToSpeakState
		 */
		setAllUserPermissionToSpeakState(permissionToSpeakState)
		{
			const state = Boolean(permissionToSpeakState);
			for (const userModel of this.userRegistry.users)
			{
				userModel.permissionToSpeak = state;
			}

			this.refreshFloorRequestsListView();
		}

		/**
		 * Updates the QoS state of a participant tile and triggers a re-render of the
		 * antenna badge. Mirrors the pattern used by setUserFloorRequestState (TPL-01 / AC-001).
		 *
		 * Called by the controller after writing qosState/qosReason/qosSource to the
		 * UserModel so that the tile re-renders immediately without waiting for the next
		 * unrelated setState (e.g. talking timer).
		 *
		 * @param {number|string} userId
		 * @param {string} qosState  - 'neutral' | 'medium' | 'bad'
		 * @param {string} qosReason - reason string from DTO-01
		 * @param {string} qosSource - 'server' | 'local'
		 */
		setUserQosState(userId, qosState, qosReason, qosSource)
		{
			/** @type {UserModel} */
			const user = this.userRegistry.get(userId);
			if (!user)
			{
				return;
			}

			const nextQosState = qosState || 'neutral';
			const nextQosReason = qosReason || 'none';
			const nextQosSource = qosSource || 'server';

			// Local diagnostic writes the state every ~3s; skip the reconcile when nothing
			// changed so stable quality does not re-render the whole call layout each tick.
			if (
				user.qosState === nextQosState
				&& user.qosReason === nextQosReason
				&& user.qosSource === nextQosSource
			)
			{
				return;
			}

			const prevQosState = user.qosState;

			user.qosState = nextQosState;
			user.qosReason = nextQosReason;
			user.qosSource = nextQosSource;

			// Bad-connection chip: mirror the web behaviour — on the transition INTO 'bad'
			// expand the antenna text label, then auto-collapse to the bare red icon after
			// QOS_BAD_LABEL_DURATION_MS. Repeated 'bad' ticks are absorbed by the early-return
			// above, so the running timer is preserved; leaving 'bad' resets it.
			if (nextQosState === 'bad' && prevQosState !== 'bad')
			{
				user.qosLabelExpanded = true;
				this._startQosLabelCollapseTimer(userId);
			}
			else if (nextQosState !== 'bad')
			{
				this._clearQosLabelCollapseTimer(userId);
				user.qosLabelExpanded = false;
			}

			// Trigger re-render so the antenna badge reflects the new state immediately.
			// An empty setState forces a reconcile pass for all rendered tiles.
			this.setState({});
		}

		_startQosLabelCollapseTimer(userId)
		{
			this._qosLabelCollapseTimers = this._qosLabelCollapseTimers || {};
			if (this._qosLabelCollapseTimers[userId])
			{
				clearTimeout(this._qosLabelCollapseTimers[userId]);
			}

			this._qosLabelCollapseTimers[userId] = setTimeout(() => {
				delete this._qosLabelCollapseTimers[userId];
				if (this.isDestroyed)
				{
					return;
				}

				const user = this.userRegistry.get(userId);
				if (user && user.qosLabelExpanded)
				{
					user.qosLabelExpanded = false;
					this.setState({});
				}
			}, QOS_BAD_LABEL_DURATION_MS);
		}

		_clearQosLabelCollapseTimer(userId)
		{
			if (this._qosLabelCollapseTimers && this._qosLabelCollapseTimers[userId])
			{
				clearTimeout(this._qosLabelCollapseTimers[userId]);
				delete this._qosLabelCollapseTimers[userId];
			}
		}

		setUserScreenState(userId, screenState)
		{
			/** @type {UserModel} */
			const user = this.userRegistry.get(userId);
			if (!user)
			{
				return;
			}

			// Screen (screenshare) transitions are deliberately NOT recorded into the rerank
			// delta (groups 1-4): screenshare switches the feed regime (pin/screenshare lente),
			// handled by the lente order, not the main-grid rerank.
			user.screenState = screenState;

			if (!screenState)
			{
				// The screen-state signal is what ENDS a demonstration; the media update is not (see
				// SCREENSHARE_MEDIA_TEARDOWN_GRACE), so the stream has to go with the flag here.
				// Transport coverage of the incoming signal is uneven: bitrix-jwt, bitrix-dev and
				// voximplant relay Call::screenState and reach this method before the media is removed,
				// so for them this is the ordinary path and the grace timer the exception. plain has no
				// notion of a sharing stream at all. plain-jwt does deliver one (its Peer carries a
				// JNBXEndpoint whose remoteVideoStreams carry `kind: 'sharing'`) but its clientEvents
				// map has no `screenState` key, so the matching case reads `case undefined` and never
				// runs — there the grace timer is the only teardown path, and a frozen last frame for
				// its duration is the expected behaviour rather than a corner case.
				this.#releaseScreenshareStream(userId);
			}
			// if (userId != this.userId)
			// {
			// 	const newPresenterId = screenState ? userId : null;
			//
			// 	this.switchPresenter(newPresenterId);
			// }

			// Screenshare is a non-grid regime; the flush orders it via the LenteOrder strip (ALG-07).
			this.#scheduleRerank();
		}

		/**
		 * Live binding of the canonical layout-mode derive (ALG-01) to the current state.
		 * The single decision point for "is there a spotlight source", "which source wins"
		 * and "which view is rendered". Every layout consumer (render, ranker, subscription
		 * policy) reads from here instead of recomputing presence independently.
		 *
		 * `manualGrid` comes from the ephemeral state flag (P2): when true, an active source
		 * still yields `effectiveView === 'grid'` (subordinate to `hasSource` per ALG-01).
		 *
		 * @returns {{ hasSource: boolean, spotlightSource: ('none'|'pin'|'screenshare'), effectiveView: ('grid'|'featured') }}
		 */
		#currentMode()
		{
			return deriveLayoutMode({
				screenshareCount: this.screenshareStreams.size,
				pinnedUserId: this.state.pinnedUserId,
				manualGrid: this.state.manualGrid,
			});
		}

		/**
		 * View-toggle button props (TPL-01) for CallTopPanel. Reads the single derive (ALG-01),
		 * never recomputes presence. The button shows only under the availability gate AND when a
		 * spotlight source exists; its icon reflects the target view (featured now -> offer grid).
		 *
		 * @returns {{ showViewToggle: boolean, viewToggleTargetsGrid: boolean, viewToggleDisabled: boolean, onViewToggleClick: function }}
		 */
		#viewToggleProps()
		{
			const { hasSource, effectiveView } = this.#currentMode();

			return {
				// The two-user layout always renders the priority stream and ignores manualGrid,
				// so the toggle would be visually inert there - gate it out (DTO-01 / TPL-01).
				showViewToggle: this.viewToggleAvailable && hasSource && this.getDisplayedUserCount() !== 2,
				viewToggleTargetsGrid: effectiveView === 'featured',
				// Held-but-inert during reconnect (toggleManualView no-ops): dim so the tap is not "stuck".
				viewToggleDisabled: this.state.isReconnecting,
				onViewToggleClick: () => this.toggleManualView(),
			};
		}

		/**
		 * Spotlight-period automaton (ALG-02, P3). Reads the live presence (ALG-01 `hasSource`)
		 * and the reconnect flag, runs the pure transition against the `prevHasSource` marker,
		 * and applies its two effects: clear the manual "force grid" flag on a period edge and
		 * advance the marker. Edge-triggered - a call with `hasSource` unchanged vs `prevHasSource`
		 * is a no-op, so it is safe to invoke from every hasSource-mutating path (screenshare via
		 * `#flushRerank`, pin via the pin/unpin handlers). Must run only where state is settled:
		 * `screenshareStreams` is synchronous, but `pinnedUserId` is fresh only in the setState
		 * callback, so pin callers invoke this from there.
		 */
		#settleSpotlightPeriod()
		{
			const { hasSource } = this.#currentMode();

			const { resetManualGrid, nextPrevHasSource } = deriveSpotlightPeriod({
				prevHasSource: this.prevHasSource,
				hasSource,
				isReconnecting: this.state.isReconnecting,
			});

			this.prevHasSource = nextPrevHasSource;

			// Only touch state on a real change: when manualGrid is already false (no manual
			// toggle happened - e.g. the button is absent under the availability gate) this is a
			// no-op, keeping the automaton invisible to the legacy call flow. The callback lets
			// the video subscription policy follow the restored view, mirroring toggleManualView.
			if (resetManualGrid && this.state.manualGrid)
			{
				if (hasSource)
				{
					// Opening edge: the view actually flips grid -> featured, so refresh
					// subscriptions. Reset stale viewability first so the first-page
					// fallback covers the freshly shown layout.
					this.viewableIds = [];

					this.setState({ manualGrid: false }, () => {
						this.toggleSubscriptionRemoteVideo();
					});
				}
				else
				{
					// Closing edge: the view is already grid (hasSource is false) and the
					// source-removal path has already recomputed subscriptions. Just drop
					// the manual flag - a second resubscribe here would be a redundant
					// quadratic pass that also flashes the fallback page.
					this.setState({ manualGrid: false });
				}
			}
		}

		/**
		 * Returns the set of user ids that actually fit on screen right now ("on screen now").
		 *
		 * This is pure viewport geometry (who is rendered), independent of the subscription state:
		 * - pin / screenshare (priority): the pinned user plus screenshare publishers; in GridView
		 *   the `viewableIds` (no first-page fallback, like the pin branch of the toggle methods),
		 *   in the legacy grid the active page ids (`activeIds`);
		 * - GridView (not pin/screenshare): `effectiveViewableIds` = `viewableIds`, with the same
		 *   empty-`viewableIds` fallback to the first page before the first native
		 *   `onViewableItemsChanged`, capped at `MAX_VISIBLE_STREAMS`;
		 * - legacy grid: the rendered page window (`renderedUser`) via `scrollManager.getCurrentGridPage()`.
		 *
		 * Ids are normalized to `Number` and de-duplicated.
		 *
		 * @returns {Set<number>}
		 */
		#getOnScreenUserIds()
		{
			const onScreen = new Set();

			const addId = (rawId) => {
				const id = Number(rawId);
				if (!Number.isNaN(id))
				{
					onScreen.add(id);
				}
			};

			if (!this.state || !this.state.displayedUsers)
			{
				return onScreen;
			}

			if (!this.state.isAppActive)
			{
				return onScreen;   // app backgrounded → nobody is on screen (mirrors toggle methods setting isShowVideo:false when !isAppActive)
			}

			const MAX_VISIBLE_STREAMS = GridUserCount.fullFirstPageCount;
			const isPinMode = this.state.pinnedUserId !== 0;
			const hasScreenshare = (this.getDisplayedUsers().some((item) => item.data.screenState) && this.screenshareStreams.size !== 0)
				|| (this.screenshareStreams.size !== 0 && this.state.screenshareOnEnter === null);

			if (isPinMode || hasScreenshare)
			{
				if (isPinMode && this.state.pinnedUserId)
				{
					addId(this.state.pinnedUserId);
				}

				for (const [userId] of this.screenshareStreams)
				{
					addId(userId);
				}

				if (this.useGridView)
				{
					const viewableIds = Array.isArray(this.viewableIds) ? this.viewableIds : [];
					viewableIds.slice(0, MAX_VISIBLE_STREAMS).forEach(addId);
				}
				else
				{
					this.activeIds.forEach(addId);
				}

				return onScreen;
			}

			if (this.useGridView)
			{
				const ids = this.state.displayedUsers.map((user) => user.id);
				const viewableIds = Array.isArray(this.viewableIds) ? this.viewableIds : [];

				// Same fallback as toggleSubscriptionRemoteVideoForGridView: until the first native
				// onViewableItemsChanged (viewableIds empty) treat the first page as visible.
				const effectiveViewableIds = viewableIds.length === 0
					? ids.slice(0, MAX_VISIBLE_STREAMS)
					: viewableIds;

				effectiveViewableIds.slice(0, MAX_VISIBLE_STREAMS).forEach(addId);

				return onScreen;
			}

			// Legacy grid: the rendered page window.
			const actualDisplayedUsers = this.getDisplayedUsers();
			const displayedUserCount = actualDisplayedUsers.length;
			const currentGridPage = this.scrollManager.getCurrentGridPage();

			actualDisplayedUsers.forEach((user, displayedIndex) => {
				const renderedUser = displayedIndex < GridUserCount.fullFirstPageCount * currentGridPage
					&& displayedIndex >= GridUserCount.fullFirstPageCount * (currentGridPage - 1);

				if (renderedUser || displayedUserCount <= GridUserCount.fullFirstPageCount)
				{
					addId(user.id);
				}
			});

			return onScreen;
		}

		/**
		 * Returns a per-user snapshot of the users currently on screen, carrying the grid's own
		 * subscription fields, so a transport-side consumer (NQE auto-quality) can cap quality
		 * against what the grid actually asked for without re-deriving anything itself.
		 *
		 * It is the intersection of two authoritative sources, kept strictly separated:
		 * - WHO is returned is decided by the viewport set `#getOnScreenUserIds()` (geometry), NOT by
		 *   the `isShowVideo` subscription flag;
		 * - the fields `{ quality, isShowVideo }` are taken from the grid's last computed
		 *   subscription list (`this.state.toggleListPrev`, assigned as the full pre-diff list by the
		 *   toggle-subscription methods) reduced by id: `quality` = max over the numeric StreamQuality
		 *   enum (low=1 < medium=2 < high=3), `isShowVideo` = OR.
		 *
		 * Ids are normalized to `Number` and de-duplicated. Returns an empty array before the grid
		 * computed its first subscription (`toggleListPrev` empty) or when nothing is on screen.
		 *
		 * @returns {Array<{id: number, quality: number, isShowVideo: boolean}>}
		 */
		getVisibleUsers()
		{
			const toggleListPrev = this.state && Array.isArray(this.state.toggleListPrev)
				? this.state.toggleListPrev
				: [];

			if (toggleListPrev.length === 0)
			{
				return [];
			}

			const onScreen = this.#getOnScreenUserIds();
			if (onScreen.size === 0)
			{
				return [];
			}

			const reduced = new Map();

			toggleListPrev.forEach((entry) => {
				if (!entry)
				{
					return;
				}

				const id = Number(entry.id);
				if (Number.isNaN(id))
				{
					return;
				}

				const quality = Number(entry.quality);
				const isShowVideo = entry.isShowVideo === true;

				const existing = reduced.get(id);
				if (existing)
				{
					if (!Number.isNaN(quality))
					{
						existing.quality = Math.max(existing.quality, quality);
					}
					existing.isShowVideo = existing.isShowVideo || isShowVideo;
				}
				else
				{
					reduced.set(id, {
						id,
						quality: Number.isNaN(quality) ? StreamQuality.low : quality,
						isShowVideo,
					});
				}
			});

			// Intersection: fields from toggleListPrev, membership decided by the viewport set.
			return Array.from(reduced.values()).filter((entry) => onScreen.has(entry.id));
		}

		toggleSubscriptionRemoteVideoGrid()
		{
			if (!this.state.displayedUsers)
			{
				return;
			}

			const actualDisplayedUsers = this.getDisplayedUsers();
			const ids = actualDisplayedUsers.map(user => user.id)

			if (ids.length === 0)
			{
				return;
			}

			const toggleList = [];

			const displayedUserCount = actualDisplayedUsers.length;
			const currentGridPage = this.scrollManager.getCurrentGridPage();
			// Video subscriptions follow the VIEW (ALG-01): the source is promoted to `high`
			// only in `featured`. Presence comes from the single derive, not a local formula.
			const { effectiveView } = this.#currentMode();
			const isFeatured = effectiveView === 'featured';

			const checkNecessityAddUser = (newState) => {
				const currentUser = this.state.toggleListPrev.find((user) => user.id === newState.id);

				return Boolean(!currentUser
					|| (
						currentUser
						&& (
							currentUser.quality !== newState.quality
							|| currentUser.isShowVideo !== newState.isShowVideo
						)
					));
			};

			ids.forEach((id, displayedIndex) => {
				const userModel = this.userRegistry.get(id);

				if (!userModel || userModel.localUser || userModel.state !== 'Connected')
				{
					return;
				}

				if (!this.state.isAppActive)
				{
					toggleList.push({
						id,
						quality: StreamQuality.low,
						isShowVideo: false,
					});
					return;
				}

				const renderedUser = displayedIndex < GridUserCount.fullFirstPageCount * currentGridPage
					&& displayedIndex >= GridUserCount.fullFirstPageCount * (currentGridPage - 1);
				const isActiveUser = userModel.talking;

				if (!isFeatured)
				{
					if (renderedUser || displayedUserCount <= GridUserCount.fullFirstPageCount)
					{
						toggleList.push({
							id,
							quality: StreamQuality.medium,
							isShowVideo: true,
						});
					}
					if (isActiveUser)
					{
						toggleList.push({
							id,
							quality: StreamQuality.high,
							isShowVideo: true,
						});
					}
					if (!renderedUser && displayedUserCount > GridUserCount.fullFirstPageCount && !isActiveUser)
					{
						toggleList.push({
							id,
							quality: StreamQuality.low,
							isShowVideo: false,
						});
					}
				}

			if (isFeatured)
			{
				if (this.screenshareStreams.has(String(id)) || this.screenshareStreams.has(id))
				{
					toggleList.push({
						id,
						quality: StreamQuality.high,
						isShowVideo: true,
					});
					return;
				}
				if (this.state.pinnedUserId !== 0 && id === this.state.pinnedUserId)
				{
					toggleList.push({
						id,
						quality: StreamQuality.high,
						isShowVideo: true,
					});
					return;
				}
				if (this.activeIds.includes(id))
				{
					toggleList.push({
						id,
						quality: StreamQuality.low,
						isShowVideo: true,
					});
					return;
				}
				else
				{
					toggleList.push({
						id,
						quality: StreamQuality.low,
						isShowVideo: false,
					});
				}
			}
			});

			const filterToggleList = toggleList.filter((item) => checkNecessityAddUser(item));

			this.state.toggleListPrev = toggleList;

			if (filterToggleList.length > 0)
			{
				this.emit(EventName.ToggleSubscriptionRemoteVideo, [filterToggleList]);
			}
		}

		toggleSubscriptionRemoteVideoForGridView(viewableIds)
		{
			if (!this.state.displayedUsers)
			{
				return;
			}

			const ids = this.state.displayedUsers.map(user => user.id);

			if (ids.length === 0)
			{
				return;
			}

			const MAX_VISIBLE_STREAMS = GridUserCount.fullFirstPageCount;

			const toggleList = [];

			// Video subscriptions follow the VIEW (ALG-01): the source is promoted to `high`
			// only in `featured`. Presence comes from the single derive, not a local formula.
			const { effectiveView } = this.#currentMode();
			const isFeatured = effectiveView === 'featured';

			const checkNecessityAddUser = (newState) => {
				const currentUser = this.state.toggleListPrev.find((user) => user.id === newState.id);

				return Boolean(!currentUser
					|| (
						currentUser
						&& (
							currentUser.quality !== newState.quality
							|| currentUser.isShowVideo !== newState.isShowVideo
						)
					));
			};

			// Native GridView emits onViewableItemsChanged with a 500ms debounce, and may not
			// emit it at all on small lists. Until the first event, treat the users that fit
			// into the first page viewport as visible. Skip the fallback in the featured view
			// where the visible row is smaller (rows: 1) and a separate subscription
			// branch already covers the pinned/screenshare user.
			const effectiveViewableIds = viewableIds.length === 0 && !isFeatured
				? ids.slice(0, MAX_VISIBLE_STREAMS)
				: viewableIds;
			const visibleSet = new Set(effectiveViewableIds.slice(0, MAX_VISIBLE_STREAMS));

			ids.forEach((id) => {
				const userModel = this.userRegistry.get(id);

				if (!userModel || userModel.localUser || userModel.state !== 'Connected')
				{
					return;
				}

				if (!this.state.isAppActive)
				{
					toggleList.push({
						id,
						quality: StreamQuality.low,
						isShowVideo: false,
					});
					return;
				}

				const isVisible = visibleSet.has(id);
				const isActiveUser = userModel.talking;

				if (!isFeatured)
				{
					if (isVisible)
					{
						toggleList.push({
							id,
							quality: StreamQuality.medium,
							isShowVideo: true,
						});
					}

					if (isActiveUser)
					{
						toggleList.push({
							id,
							quality: StreamQuality.high,
							isShowVideo: true,
						});
					}

					if (!isVisible && !isActiveUser)
					{
						toggleList.push({
							id,
							quality: StreamQuality.low,
							isShowVideo: false,
						});
					}
				}

			if (isFeatured)
			{
				if (this.screenshareStreams.has(String(id)))
				{
					toggleList.push({
						id,
						quality: StreamQuality.high,
						isShowVideo: true,
					});
					return;
				}
				if (this.state.pinnedUserId !== 0 && id === this.state.pinnedUserId)
				{
					toggleList.push({
						id,
						quality: StreamQuality.high,
						isShowVideo: true,
					});
					return;
				}
				if (isVisible)
				{
					toggleList.push({
						id,
						quality: StreamQuality.low,
						isShowVideo: true,
					});
					return;
				}
				toggleList.push({
					id,
					quality: StreamQuality.low,
					isShowVideo: false,
				});
			}
			});

			const filterToggleList = toggleList.filter((item) => checkNecessityAddUser(item));

			this.state.toggleListPrev = toggleList;

			if (filterToggleList.length > 0)
			{
				this.emit(EventName.ToggleSubscriptionRemoteVideo, [filterToggleList]);
			}
		}

		toggleSubscriptionRemoteVideo()
		{
			if (this.useGridView)
			{
				if (this.viewableIds)
				{
					this.toggleSubscriptionRemoteVideoForGridView(this.viewableIds);
				}

				return;
			}

			this.toggleSubscriptionRemoteVideoGrid();
		}

		/**
		 * Writes `cameraState` for the layout's own camera pipeline and derives the V1 video-block
		 * transition from it. It is not the only writer of the field — `setCameraState` owns the
		 * local device flag and `UserModel._onUpdateState` clears it when a participant leaves the
		 * displayed set — but it is the only place a REMOTE camera change is turned into a
		 * videoOn/videoOff transition, and every such change funnels through it. The previous value
		 * is read once and the transition is decided once per call (Q-4), so a partial update can
		 * never produce a spurious videoOff+videoOn pair.
		 *
		 * The false -> true edge used to be gated on `state.isReconnecting` outright (ADR G16), back
		 * when raising the flag and re-placing the tile were the same event: the stream arrival in
		 * setVideoStream did both, so the gate skipped a reposition that addAllUsers was about to
		 * redo anyway — and, crucially, the flag WAS the stream, so a reconnect that re-created the
		 * media produced a false off -> on edge with nothing semantic behind it.
		 * Now that the flag is derived from two independent inputs, a call-wide gate is a one-way
		 * trap on the signaling path: the join-response snapshot of a reconnect raises the flag
		 * while `isReconnecting` is still true, so `videoOnAt` is never stamped and no transition is
		 * recorded — and the stream arriving afterwards re-derives the very same `true`, so the edge
		 * never comes back and the tile stays out of the video block for the rest of the call. The
		 * missing `videoOnAt` is the worse half: #applyRestingOrder runs INSIDE the reconnect window
		 * and sorts the video block by it, so suppressing the stamp corrupts the very restore order
		 * the gate was meant to protect.
		 * So the gate is narrowed to the case its rationale still describes, and it is a DEFERRAL
		 * rather than a swallow: while reconnecting, an edge that rests on the stream alone
		 * (`streamDerivedOnly`, i.e. the transport has never reported this participant's camera) is
		 * parked on `videoOnSuppressed` instead of being stamped, and it is redeemed the moment the
		 * transport does report the camera — which is what proves the edge semantic. A transport
		 * that never reports one (voximplant / bitrix-dev) never redeems it, so its behaviour
		 * through a reconnect is exactly the pre-fix one. `plain` does report it since Mantis
		 * 254004 and redeems the edge like the JWT schemes do. See R3 on
		 * #applyEffectiveCameraState, which owns the `streamDerivedOnly` decision.
		 * What keeps the reconnect restore from competing with the delta path is unchanged either
		 * way: addAllUsers drains its buffered signals with `recordTransition: false` (the V1
		 * rebuild on the next line already places those tiles), #reconcileDelta drops entries of
		 * participants that are no longer Connected, and setVideoStream/clearVideoStream still
		 * re-place through `insertUser({ skipReorder: false })` while reconnecting. A live camera
		 * change of a still-connected participant is a real transition and the ranker must see it.
		 * @param {UserModel} userModel
		 * @param {boolean} cameraOn
		 * @param {{ recordTransition?: boolean, streamDerivedOnly?: boolean }} [options]
		 *   `recordTransition: false` applies the flag (and its videoOnAt stamp, which V1 ordering
		 *   needs) without feeding the rerank delta — for the mass-join path, where the full V1
		 *   resting order is rebuilt immediately afterwards and a delta entry would have the next
		 *   flush replay the very same move. It is NOT a way to skip the stamp.
		 *   `streamDerivedOnly: true` says the flag rests on the video stream and nothing else, which
		 *   is what makes an off -> on edge suppressible while reconnecting (R3).
		 */
		#applyCameraState(userModel, cameraOn, { recordTransition = true, streamDerivedOnly = false } = {})
		{
			const userId = userModel.id;
			const prevCamera = userModel.cameraState;
			const nextCamera = Boolean(cameraOn);
			// R3 — a reconnect re-creates the media, so an edge carried by the stream alone says
			// nothing about the camera; hold it back rather than stamp an ordering mark on it.
			const suppressVideoOn = streamDerivedOnly && Boolean(this.state.isReconnecting);
			// The held-back edge is still owed: `videoOnSuppressed` redeems it as soon as the flag
			// stops resting on the stream alone, however much later that is.
			const raisesCamera = nextCamera === true
				&& (prevCamera === false || (userModel.videoOnSuppressed && !streamDerivedOnly));

			userModel.cameraState = nextCamera;

			if (raisesCamera && suppressVideoOn)
			{
				userModel.videoOnSuppressed = true;

				return;
			}

			if (raisesCamera)
			{
				userModel.videoOnSuppressed = false;
				userModel.videoOnAt = this.#reclaimVideoOnAt(userId) ?? MonotonicClock.nextTick();
				if (recordTransition)
				{
					this.#recordTransition('videoOn', userId);
				}
				// D10 — the tile is video now; it belongs on the first page on its own merit, so drop
				// any pending promotion hold.
				this.#clearPromotionHold(userId);
			}
			else if (nextCamera === false)
			{
				userModel.videoOnSuppressed = false;
				if (prevCamera === true && userModel.videoOnAt !== null)
				{
					// Keep the stamp aside: a camera-on gesture reaches us as an off/on flap
					// (CAMERA_FLAP_WINDOW), and re-stamping on the way back reshuffles the video block.
					this.#cameraFlap.set(userId, { at: Date.now(), videoOnAt: userModel.videoOnAt });
				}
				userModel.videoOnAt = null;
				if (prevCamera === true && recordTransition)
				{
					this.#recordTransition('videoOff', userId);
				}
			}
		}

		/**
		 * The `videoOnAt` a camera off -> on edge should carry: the stamp from just before the camera
		 * went off when the two edges are close enough to be one flap of a single gesture
		 * (CAMERA_FLAP_WINDOW), otherwise `null` for a fresh stamp. The remembered entry is consumed
		 * either way, so one off can redeem at most one on.
		 * @param {number} userId
		 * @return {?number}
		 */
		#reclaimVideoOnAt(userId)
		{
			const flap = this.#cameraFlap.get(userId);
			if (!flap)
			{
				return null;
			}

			this.#cameraFlap.delete(userId);

			// Wall clock, so the difference can come out negative if the device clock is set back
			// between the two edges; only a non-negative age inside the window counts as a flap.
			const age = Date.now() - flap.at;

			return (age >= 0 && age < CAMERA_FLAP_WINDOW) ? flap.videoOnAt : null;
		}

		/**
		 * CAMERA INVARIANT — read this before touching anything camera-related.
		 *
		 * `userModel.cameraState` is not a fact anyone stores; it is DERIVED from exactly two
		 * independent inputs and nothing else:
		 *
		 *     cameraState = (userModel.cameraSignal === true) || (videoStreams has userModel.id)
		 *
		 *   input 1 — `userModel.cameraSignal`: the last Call::onUserCameraState report, written by
		 *             setUserCameraState (or replayed from the buffer by #applyPendingCameraState).
		 *   input 2 — `this.videoStreams[id]`: a live video stream, written/removed by
		 *             setVideoStream and clearVideoStream.
		 *
		 * Three rules follow, and each of them has already been broken once:
		 *
		 *   R1. Every write to EITHER input must be followed by #applyEffectiveCameraState on the
		 *       same model in the same call. Never assign `cameraState` (or `videoOnAt`) directly —
		 *       #applyCameraState owns the field and the videoOn/videoOff transition derived from it.
		 *       A branch that changes an input without recomputing loses the edge for good, because
		 *       the next recompute sees the already-updated value and finds nothing to report.
		 *   R2. The inputs are reset TOGETHER. `UserModel._onUpdateState` drops `cameraSignal` when a
		 *       participant leaves the displayed set (Connected/Connecting), so `setUserState` deletes
		 *       `videoStreams[id]` in the same step. A stale stream left behind stays an input of the
		 *       derivation and resurrects the camera of a re-joining participant whose next honest
		 *       signal says "off". The rule covers the per-camera bookkeeping around the inputs as
		 *       well: `videoOnAt`, `videoOnSuppressed` and the layout's `#cameraFlap` entry all go on
		 *       the same leave, or a re-join redeems something owed to the participant that left.
		 *   R3. While `state.isReconnecting` is true, the off -> on edge is stamped only where it is
		 *       SEMANTIC, and "semantic" is a property of the INPUT, not of the call.
		 *       `cameraSignal === null` means the transport has never reported this participant's
		 *       camera, so `cameraState` is input 2 and nothing else. A reconnect re-creates the
		 *       media, which walks that input false -> true with no camera having been switched on:
		 *       a fresh `videoOnAt` and a re-shuffled video block (it sorts by `videoOnAt` asc) on
		 *       every reconnect. That is exactly the artefact ADR G16 / SDD P1.T3 suppress, and on
		 *       the transports that never emit an incoming camera state (voximplant, bitrix-dev —
		 *       `cameraSignal` stays null for the whole call) it is still the only thing that can
		 *       happen, so the suppression stays there in full. `plain` emits it since Mantis
		 *       254004, so it now walks the same path as the JWT schemes. Once `cameraSignal` is a
		 *       boolean the derivation no longer follows the stream — re-creating it re-derives the
		 *       same value — the edge means the participant actually turned the camera on, and
		 *       suppressing it would destroy the very ordering G16 protects (the blanket gate did:
		 *       it swallowed the join-response camera of a reconnect for good).
		 *       The suppression is therefore a DEFERRAL, parked on `videoOnSuppressed`: the edge is
		 *       owed until the flag stops resting on the stream alone. A signal arriving after the
		 *       stream (the same camera-on, reported a beat later) redeems it and stamps then; a
		 *       transport that never speaks never redeems it, which is the pre-fix behaviour to the
		 *       bit. Until redeemed the tile is video with `videoOnAt === null`, which D3 already
		 *       defines — the video block sorts those first, by join `order`.
		 *
		 * The union is deliberate and is never a choice between the two: the signal is authoritative
		 * for participants we never subscribe to (tiles beyond the visible page have no stream at
		 * all), while a live video stream is proof on its own — a lost `trackMuted`, a transport that
		 * never reports an incoming camera state, or a stale `cameraSignal === false` must not leave
		 * an avatar painted over rendered video, nor keep the tile out of the V1 video block.
		 * Making it a derivation also keeps the subscription churn harmless: dropping the stream of a
		 * participant whose signal says "on" changes nothing (S4).
		 *
		 * One consequence worth stating: because the flag is derived, ONE gesture can walk it more
		 * than once. A web publisher reports the camera as on, then off, then on again inside a few
		 * hundred milliseconds of a single "turn the camera on", and the media arrives later still.
		 * The derivation follows every step faithfully — that is correct — but the ORDERING mark must
		 * not: `videoOnAt` is restored rather than re-stamped inside CAMERA_FLAP_WINDOW
		 * (#reclaimVideoOnAt), and a report that repeats the value already recorded is dropped before
		 * it costs a flush (setUserCameraState / clearVideoStream). Neither weakens R1: an input that
		 * does not change is not a write.
		 * @param {UserModel} userModel
		 * @param {{ recordTransition?: boolean }} [options] forwarded to #applyCameraState.
		 */
		#applyEffectiveCameraState(userModel, options)
		{
			const hasVideoStream = Boolean(this.videoStreams)
				&& this.videoStreams.hasOwnProperty(userModel.id);
			// R3 — which of the two inputs the flag rests on is known only here.
			const streamDerivedOnly = userModel.cameraSignal === null;

			this.#applyCameraState(userModel, userModel.cameraSignal === true || hasVideoStream, {
				...options,
				streamDerivedOnly,
			});
		}

		/**
		 * Camera state as reported by the signaling layer (Call::onUserCameraState). It is the only
		 * source that covers participants we are not subscribed to (tiles beyond the visible page
		 * have no stream at all), which is exactly what lets the V1 resting order put them into the
		 * video block. It is recorded as `cameraSignal` and the rendered flag is then re-derived from
		 * it together with the stream (#applyEffectiveCameraState) — whether there is anything to
		 * render stays a separate question, answered by `this.videoStreams`.
		 * @param {number|string} userId
		 * @param {boolean} cameraOn
		 */
		setUserCameraState(userId, cameraOn)
		{
			const nextCameraState = Boolean(cameraOn);
			/** @type {UserModel} */
			const userModel = this.userRegistry.get(userId);

			if (!userModel)
			{
				// The join-response snapshot is delivered before the mass-join builds the registry, so
				// a camera signal can outrun its user model; buffer it for the drain on the join paths.
				// The key is normalised because signaling delivers ids as both Int and numeric String —
				// unnormalised, one participant would occupy two entries and "the last one wins" would
				// only hold by the accident of Map iteration order.
				const pendingUserId = Number(userId);
				const pending = this.pendingCameraState.get(pendingUserId);

				if (pending)
				{
					// Overwrite the value but KEEP the original `at`: the TTL measures how long the
					// signal has been waiting for a join, not how recently it changed. Refreshing it
					// would let a participant who toggles the camera and never joins keep its entry
					// alive for the whole call.
					pending.cameraOn = nextCameraState;
				}
				else
				{
					this.pendingCameraState.set(pendingUserId, {
						cameraOn: nextCameraState,
						at: Date.now(),
					});
				}

				return;
			}

			if (userModel.localUser)
			{
				// The local camera flag is owned by setCameraState (real device state). An echo of our
				// own camera signal must not take it over, nor disable the stream-driven fallback that
				// still turns the local flag off on onCallLocalMediaStopped.
				return;
			}

			if (userModel.state !== BX.Call.UserState.Connected
				&& userModel.state !== BX.Call.UserState.Connecting)
			{
				// Mirror of UserModel._onUpdateState: a participant outside the DISPLAYED set has no
				// camera. Its inputs were reset on the way out (R2 above) and must stay reset, or the
				// flag survives on the model forever — the rerank delta filters the tile out, so
				// nothing corrects it, and the participant would re-enter straight into the V1 video
				// block with an avatar to render. The next honest signal after the re-join sets it.
				return;
			}

			if (userModel.cameraSignal === nextCameraState)
			{
				// The input did not move, so the derivation cannot either — and the camera invariant
				// binds a recompute to a WRITE, which this is not. Duplicates are the norm rather than
				// the exception: a web publisher reports Y -> N -> Y for one camera-on gesture and the
				// SFU adds a trackCreated echo on top, and each of those used to cost a flush (one
				// setState plus a subscription recompute) that changed nothing on screen. The strict
				// comparison keeps the very first report flowing through even when it says `false`,
				// because `cameraSignal` starts as `null` — that report is what proves the transport
				// speaks at all (R3 on #applyEffectiveCameraState).
				return;
			}

			userModel.cameraSignal = nextCameraState;
			this.#applyEffectiveCameraState(userModel);
			this.#scheduleRerank();
		}

		/**
		 * Drains buffered camera signals onto the models that now exist. Called from BOTH places a
		 * remote user model is created: addAllUsers (mass join) and setUserStates (the single-joiner
		 * path behind controller.onCallUserJoined). Without the second one a signal that outran a
		 * lone joiner would sit in the buffer forever. Entries older than PENDING_CAMERA_STATE_TTL
		 * are dropped instead of applied — see the constant for why.
		 * @param {{ recordTransition?: boolean }} [options] `recordTransition: false` for the
		 *   addAllUsers path, whose caller rebuilds the whole V1 resting order right after and would
		 *   otherwise replay the same transition through the ranker on the next flush. Named exactly
		 *   as the #applyCameraState option it is forwarded to, so the two cannot be confused.
		 */
		#applyPendingCameraState({ recordTransition = true } = {})
		{
			if (this.pendingCameraState.size === 0)
			{
				return;
			}

			const now = Date.now();
			let applied = false;

			this.pendingCameraState.forEach((entry, pendingUserId) => {
				if (now - entry.at > PENDING_CAMERA_STATE_TTL)
				{
					// The join this signal was waiting for never came; whatever it described is long
					// over. Drop it so a much later joiner does not inherit it.
					this.pendingCameraState.delete(pendingUserId);

					return;
				}

				/** @type {UserModel} */
				const userModel = this.userRegistry.get(pendingUserId);
				if (!userModel)
				{
					return;
				}

				if (userModel.localUser)
				{
					// Same guard as the live path (setUserCameraState): setCameraState owns the local
					// device flag. Unreachable today — an echo of our own camera can only be buffered
					// before the local model exists, and it is created in the constructor — but the two
					// entry points into the same write must not diverge.
					this.pendingCameraState.delete(pendingUserId);

					return;
				}

				userModel.cameraSignal = entry.cameraOn;
				this.#applyEffectiveCameraState(userModel, { recordTransition });
				this.pendingCameraState.delete(pendingUserId);
				applied = true;
			});

			if (applied && recordTransition)
			{
				this.#scheduleRerank();
			}
		}

		/**
		 * Drops the video stream of a participant WITHOUT touching the screenshare. The camera-off
		 * signal used to route through `setVideoStream(userId, null)`, which tore down an active screen
		 * sharing session along with the camera. Camera and screen are separate publications, so only
		 * the video half is cleared here and the camera flag is re-derived
		 * (#applyEffectiveCameraState), which turns it off exactly when no signal keeps it on.
		 * A repeat of a camera-off we already have returns before any of that: with no stream to drop
		 * neither input of the flag moves, so the recompute and the flush would change nothing.
		 * @param {number|string} userId
		 */
		clearVideoStream(userId)
		{
			/** @type {UserModel} */
			const userModel = this.userRegistry.get(userId);

			if (!userModel)
			{
				// The join-response snapshot outruns the registry on entry, so this fires once per
				// muted participant on every join. There is nothing to clear yet and the buffered
				// signal (setUserCameraState) already carries the state — stay silent instead of
				// logging an error per participant.
				return;
			}

			if (userModel.localUser)
			{
				// The local preview is owned by setCameraState / setVideoStream, which also keep
				// state.localStream in sync; a camera signal must not reach into it.
				return;
			}

			if (!this.videoStreams || !this.videoStreams.hasOwnProperty(userId))
			{
				// Nothing to clear, so neither input of the camera flag moves and the derived value
				// stays what it is. Camera-off arrives both as a signal and as a media removal, and a
				// web publisher repeats the signal mid-gesture (see CAMERA_FLAP_WINDOW), so this is the
				// common case rather than a corner one — and each duplicate used to spend a setState.
				return;
			}

			delete this.videoStreams[userId];

			this.#applyEffectiveCameraState(userModel);

			if (userId == this.centralUserId && userId != env.userId)
			{
				// The central / 1:1 renderer draws state.remoteStream, so it has to let go of the
				// frame that stopped arriving. Only the camera half is gone: fall back to the
				// screenshare if the participant is still sharing, exactly as setCentralUser does.
				this.setState({
					remoteStream: this.screenshareStreams.get(userId)
						?? this.screenshareStreams.get(String(userId))
						?? null,
				});
			}

			// Same boundary as setVideoStream: steady state leaves the reposition to the ranker,
			// during reconnect the V1 re-place must stay. Reached only when a stream was actually
			// dropped — the early return above skips it for a repeat, which is correct on both sides of
			// the boundary: with neither input of the flag moved there is nothing to re-place and
			// nothing for the ranker to read.
			this.insertUser(userId, { skipReorder: !this.state.isReconnecting });
			this.#scheduleRerank();
		}

		setVideoStream(userId, stream, mirrorLocalVideo = false, { skipUpdate = false } = {})
		{
			const userModel = this.userRegistry.get(userId);
			if (!userModel)
			{
				console.error(`User ${userId} is not known`);

				return;
			}

			const cameraStateBefore = userModel.cameraState;

			// The stream only tells whether there is something to render; it is one of the two inputs
			// of the camera flag, which is re-derived once below from the final state of
			// `videoStreams` (#applyEffectiveCameraState). Nothing here writes cameraState directly,
			// so the subscription switching that happens on every page scroll can no longer feed the
			// ranker fake videoOff/videoOn transitions for a participant whose signal says "on".
			//
			// The same reasoning holds for the screen half, one level up: an update is a snapshot of
			// the participant's whole remote stream list, so a camera being added or dropped rewrites
			// it as well. It may therefore only START a demonstration; the absence of a sharing track
			// arms the delayed safety net (#armScreenshareTeardown) instead of ending one on the spot.
			if (stream)
			{
				const checkedStream = this.getProperStream(stream);

				let hasVideoInUpdate = false;
				let hasSharingInUpdate = false;

				if (Array.isArray(checkedStream))
				{
					checkedStream.forEach((item) => {
						if (item.kind === 'sharing')
						{
							hasSharingInUpdate = true;
							this.screenshareStreams.set(userId, item);
							userModel.screenState = true;
							this.#cancelScreenshareTeardown(userId);
						}
						else
						{
							hasVideoInUpdate = true;
							this.videoStreams[userId] = item;
						}
					});
				}
				else
				{
					if (stream.kind === 'sharing')
					{
						hasSharingInUpdate = true;
						this.screenshareStreams.set(userId, stream);
						userModel.screenState = true;
						this.#cancelScreenshareTeardown(userId);
					}
					else
					{
						hasVideoInUpdate = true;
						this.videoStreams[userId] = stream;
					}
				}

				if (!hasVideoInUpdate && this.videoStreams.hasOwnProperty(userId))
				{
					delete this.videoStreams[userId];
				}

				if (!hasSharingInUpdate)
				{
					this.#armScreenshareTeardown(userId);
				}
			}
			else
			{
				delete this.videoStreams[userId];
				this.#armScreenshareTeardown(userId);
			}

			this.#applyEffectiveCameraState(userModel);

			// Steady state hands camera-on/off repositioning to the ranker (MAP-01 groups 3/4 via
			// the #scheduleRerank below), so a video toggle is a minimal swap instead of a full V1
			// re-place that ripples the whole first page. During reconnect addAllUsers owns the
			// restore order and the flush may not have run yet, so the V1 reposition must stay.
			this.insertUser(userId, { skipReorder: !this.state.isReconnecting });

			if (userId == this.centralUserId && userId != env.userId)
			{
				this.setState({
					remoteStream: Array.isArray(stream) ? stream[0] : this.getProperStream(stream),
				});
			}
			else if (userId == this.userId)
			{
				this.setState({
					localStream: Array.isArray(stream) ? stream[0] : stream,
					cameraState: Boolean(stream),
					mirrorLocalVideo,
				});
			}

			if (!skipUpdate)
			{
				this.#scheduleRerank();
			}

			// Same reason as in setUserMicrophoneState (AC-008): the camera indicator in an open
			// participants sheet is fed from a snapshot of the list. Guarded by the before/after
			// comparison so plain stream churn (renegotiation, resubscription) costs nothing.
			if (shouldRefreshParticipantsList(cameraStateBefore, userModel.cameraState))
			{
				this.refreshParticipantsListView();
			}
		}

		setVideoStreams(userStreams)
		{
			userStreams.forEach((userStream) => {
				this.setVideoStream(
					userStream.id,
					userStream.stream,
					userStream.mirrorLocalVideo ?? false,
					{ skipUpdate: true },
				);
			});

			this.#scheduleRerank();
		}

		getProperStream(stream)
		{
			return stream?.stream ?? stream;
		}

		setSoundOutputDevice(device)
		{
			if (this.state.soundOutputDevice === device)
			{
				return;
			}
			this.setState({
				soundOutputDevice: device,
			});
		}

		getSoundOutputDevice()
		{
			return this.state.soundOutputDevice;
		}

		updateCopilotState(copilotState)
		{
			const copilotEnabled = Boolean(copilotState);
			if (this.state.copilotEnabled === copilotEnabled)
			{
				return;
			}
			this.setState({
				copilotEnabled: copilotEnabled,
			});
		}

		renderRemoteStreamByPriority()
		{
			if (!this.state.isAppActive)
			{
				return null;
			}
			const rendererParams = {};
			const hasScreenshare = this.screenshareStreams.size !== 0;
			if (hasScreenshare)
			{
				const firstKey = this.screenshareStreams.keys().next().value;
				rendererParams.source = this.screenshareStreams.get(firstKey);
			}
			else
			{
				rendererParams.source = this.state.remoteStream;
			}

			const videoRenderer = VideoRenderer({
				testId: `callsRemoteVideo_${this.state.centralUserId}`,
				resizeMode: 'center', // ? do we need it?
				// this renderer shows either a screenshare or the plain remote camera stream;
				// only the former must be shown whole, the latter keeps the native default
				scalingType: hasScreenshare ? ScalingType.fit : null,
				style: {
					backgroundImage: this.getBackground(),
					backgroundResizeMode: 'cover',
					...styles.remoteVideo,
				},
				...rendererParams,
			});

			// QoS antenna belongs on the participant's camera stream, not on a screenshare.
			const remoteUser = hasScreenshare ? null : this.userRegistry.get(this.state.centralUserId);
			const antenna = remoteUser ? renderQoSAntenna({ userModel: remoteUser }) : null;
			if (!antenna)
			{
				return videoRenderer;
			}

			return View(
				{ style: { ...styles.remoteVideo } },
				videoRenderer,
				antenna,
			);
		}


		renderLocalStream(showInFrame)
		{
			if (!this.state.localStream || !this.state.isAppActive)
			{
				return null;
			}
			const rendererParams = {
				source: ('getVideoTracks' in this.state.localStream)
					? this.state.localStream.getVideoTracks()[0]
					: this.state.localStream,
			};
			const isLandscape = this.getIsLandscapeOrientation();
			let style = null;
			if (showInFrame)
			{
				style = isLandscape
					? { ...styles.localVideo, ...styles.localVideoLandscape, marginRight: 5 }
					: { ...styles.localVideo };
				style.bottom = this.selfFrameBottom();
			}
			else
			{
				style = styles.remoteVideo;
			}

			// Camera switching blanks the frame for a moment (onReplaceCameraClick): the contents go away,
			// the frame itself stays. Unmounting it would drop the drag offset that the native
			// DraggableView keeps on its own, and the frame would jump back to the corner (Mantis 238048).
			if (this.state.hideLocalVideo)
			{
				return DraggableView({ style, enabled: showInFrame });
			}

			return DraggableView(
				{
					style,
					enabled: showInFrame,
				},

				View(
					{
						testId: showInFrame ? 'callsLocalVideoCenter' : 'callsLocalVideoFrame',
						onClick: () => {
							if (showInFrame)
							{
								this.emit(EventName.ReplaceCamera);
							}
						},
					},
					VideoRenderer({
						style: { width: '100%', height: '100%' },
						mirror: this.state.mirrorLocalVideo,
						scalingType: ScalingType.fill,
						local: true,
						...rendererParams,
					}),
					showInFrame && Image({
						style: { position: 'absolute', bottom: 8, right: 8, width: 24, height: 24 },
						resizeMode: 'cover',
						clickable: false,
						svg: { content: Icons.switchCamera },
					}),
					// Inside the frame: the self-view is draggable and the reaction has to move with it.
					this.renderVideoReaction(this.userId, showInFrame
						? { width: style.width, height: style.height }
						: { width: device.screen.width, height: device.screen.height }),
					renderQoSAntenna({ userModel: this.localUserModel, qosCollector: this.qosCollector }),
				),
			);
		}

		/**
		 * Local self view for the 1-on-1 layout that keeps the own QoS antenna
		 * visible regardless of camera state (PRD: the own antenna is shown always).
		 *
		 * Camera on  -> the existing video PiP (renderLocalStream), antenna included.
		 * Camera off -> a small avatar PiP carrying the antenna, mirroring how the
		 *               grid keeps the own antenna on the avatar tile. An explicitly
		 *               hidden self view and background state are respected: without a stream
		 *               there is no frame to keep mounted.
		 */
		renderLocalSelfFrame(showInFrame)
		{
			if (this.state.localStream)
			{
				return this.renderLocalStream(showInFrame);
			}

			// The camera-off avatar PiP exists only to keep the QoS antenna visible, so
			// it is gated on QoS support. When QoS is unsupported (flag off / API < 36)
			// preserve the pre-QoS behaviour: no local frame without a stream.
			if (!QoSConfig.isSupported())
			{
				return null;
			}

			if (this.state.hideLocalVideo || !this.state.isAppActive)
			{
				return null;
			}

			const localUser = this.userRegistry.get(this.userId);
			const color = (CallUtil.userData && CallUtil.userData[this.userId] && CallUtil.userData[this.userId].color)
				? CallUtil.userData[this.userId].color
				: this.state.associatedEntityAvatarColor;
			const isLandscape = this.getIsLandscapeOrientation();
			const style = isLandscape
				? { ...styles.localVideo, ...styles.localVideoLandscape }
				: { ...styles.localVideo };
			if (showInFrame)
			{
				style.bottom = this.selfFrameBottom();
				if (isLandscape)
				{
					style.marginRight = 5;
				}
			}

			return DraggableView(
				{
					style,
					enabled: showInFrame,
				},
				View(
					{
						testId: 'callsLocalAvatarFrame',
						style: {
							width: '100%',
							height: '100%',
							borderRadius: 10,
							backgroundColor: '#22000000',
							alignItems: 'center',
							justifyContent: 'center',
						},
					},
					Avatar({
						testId: 'calls-local-avatar',
						uri: (localUser && !Utils.isAvatarBlank(localUser.avatar)) ? localUser.avatar : '',
						name: localUser ? localUser.name : '',
						entityType: AvatarEntityType.OTHER,
						size: 64,
						useLetterImage: true,
						backgroundColor: Utils.convertHexToColorEnum(color),
						shape: AvatarShape.NONE,
					}),
					renderQoSAntenna({ userModel: this.localUserModel, qosCollector: this.qosCollector }),
				),
			);
		}

		renderOverlay(top = null)
		{
			return View(
				{
					style: {
						...styles.overlay,
						justifyContent: top === null ? 'flex-end' : 'space-between',
					},
					clickable: false,
				},
				top !== null && top,
				this.renderBottomPanel(),
			);
		}

		renderDeviceHints(bottomMargin)
		{
			const userModel = this.userRegistry.get(this.state.centralUserId);

			const hasBoth = !userModel.cameraState && !userModel.microphoneState;

			return View(
				{
					style: {
						position: 'absolute',
						bottom: 0,
						left: 16 + getSafeArea().left,
						right: 16 + getSafeArea().right,
						marginBottom: bottomMargin,
						flexDirection: 'column',
						alignItems: 'flex-start',
						justifyContent: 'space-between',
					},
				},
				!userModel.microphoneState && this.renderDeviceOffHint(
					userModel.name,
					userModel.gender,
					'microphone',
					hasBoth,
				),
				!userModel.cameraState && this.renderDeviceOffHint(
					userModel.name,
					userModel.gender,
					'camera',
					false,
				),
			);
		}

		renderDeviceOffHint(name, gender, device, addBottomMargin = false)
		{
			const normalizedGender = gender === 'F' ? 'F' : 'M';
			const normalizedDevice = device === 'camera' ? 'camera' : 'microphone';

			const phrase = DEVICE_OFF_PHRASES[normalizedDevice]?.[normalizedGender] || DEVICE_OFF_PHRASES.microphone.M;

			return View(
				{
					style: {
						...styles.deviceOffHint,
						...(addBottomMargin ? { marginBottom: 6 } : {}),
					},
				},
				IconView({
					size: 20,
					color: Color.baseWhiteFixed,
					icon: device === 'camera' ? Icon.CAMERA_OFF : Icon.MICROPHONE_OFF,
				}),
				Text({
					style: styles.deviceOffHintText,
					text: BX.message(phrase).replace('#FIRST_NAME#', name),
				}),
			);
		}

		renderVideoPaused()
		{
			const userName = this.userRegistry.get(this.state.centralUserId).name;

			return View(
				{
					style: styles.videoPausedOverlay,
					clickable: false,
				},
				Text({
					style: { fontSize: 15, color: '#FFFFFF' },
					text: BX.message('MOBILE_CALL_USER_PAUSED_VIDEO').replace('#NAME#', userName),
				}),
			);
		}

		/**
		 * @param {string} uri
		 * @param {string} text
		 * @param {string || null} color
		 */
		renderCenterAvatar(uri, text, color, userModel = null)
		{
			const avatar = Avatar({
				testId: 'center-avatar',
				uri: Utils.isAvatarBlank(uri) ? '' : uri,
				name: text,
				entityType: AvatarEntityType.OTHER,
				size: this.getIsLandscapeOrientation() ? 130 : 180,
				useLetterImage: true,
				backgroundColor: Utils.convertHexToColorEnum(color),
				shape: AvatarShape.NONE,
			});

			return View(
				{
					style: {
						alignItems: 'center',
						justifyContent: 'center',
						flexGrow: 1,
					},
				},
				avatar,
				userModel && renderQoSAntenna({ userModel }),
			)
		}

		renderConnectingOverlay()
		{
			return View(
				{
					style: {
						position: 'absolute',
						width: '100%',
						height: '100%',
						display: 'flex',
						flexDirection: 'column',
						justifyContent: 'center',
						alignItems: 'center',
						backgroundColor: '#99000000',
					},
					clickable: false,
				},
				Loader({
					style: {
						width: 24,
						height: 24,
					},
					tintColor: '#fff',
					animating: true,
					size: 'small',
				}),
				Text({
					style: {
						marginTop: 8,
						fontSize: 13,
						color: '#ffffff',
						textAlign: 'center',
					},
					text: BX.message('MOBILE_CALL_LAYOUT_GRID_CONNECTING'),
				}),
			);
		}

		getScreenshareLayout()
		{
			if (this.getIsLandscapeOrientation())
			{
				return this.renderScreenshareLayoutLandscape();
			}
			return this.renderScreenshareLayout();
		}

		getCenterHeight()
		{
			const androidOffset = device.screen.height * 0.9 - device.screen.safeArea.top
			const safeAreaLandscapeHeight = device.platform === 'android' ? androidOffset : '90%';

			if (this.state.isScreenshareFullScreen && this.getIsLandscapeOrientation())
			{
				return '100%';
			}

			if (!this.state.isScreenshareFullScreen && this.getIsLandscapeOrientation())
			{
				return safeAreaLandscapeHeight;
			}

			return '90%';
		}

		getMainGridViewGrid()
		{
			if (!this.mainGridViewGrid)
			{
				this.mainGridViewGrid = new GridViewGrid({
					userRegistry: this.userRegistry,
					connectedUsers: [],
					panelVisible: this.state.panelVisible,
					getConnectedUserCount: this.getDisplayedUserCount(),
					gridContainerHeight: this.state.gridContainerHeight,
					videoStreams: this.videoStreams,
					reactionBadges: this.state.reactionBadges,
					mirrorLocalVideo: this.state.mirrorLocalVideo,
					gridContainerWidth: this.state.gridContainerWidth,
					viewableIds: this.viewableIds,
					orientation: 'vertical',
					qosCollector: this.qosCollector,
					onUserClick: (userId) => {
						this.handleSingleTap(() => this.pinUserInGrid(userId));
					},
					onLongTap: (userId) => this.pinUserInGrid(userId),
					onReplaceCamera: () => this.emit(EventName.ReplaceCamera),
					onViewableItemsChanged: (viewableIds) => {
						this.viewableIds = viewableIds;
						this.toggleSubscriptionRemoteVideoForGridView(viewableIds);
					},
				});
			}

			this.mainGridViewGrid.update({
				connectedUsers: this.state.displayedUsers || [],
				panelVisible: this.state.panelVisible,
				getConnectedUserCount: this.getDisplayedUserCount(),
				gridContainerHeight: this.state.gridContainerHeight,
				videoStreams: this.videoStreams,
				reactionBadges: this.state.reactionBadges,
				mirrorLocalVideo: this.state.mirrorLocalVideo,
				gridContainerWidth: this.state.gridContainerWidth,
				viewableIds: this.viewableIds,
			});

			return this.mainGridViewGrid;
		}

		getPinGridViewGrid(users, size)
		{
			if (!this.pinGridViewGrid)
			{
				this.pinGridViewGrid = new GridViewGrid({
					userRegistry: this.userRegistry,
					connectedUsers: users,
					panelVisible: this.state.panelVisible,
					getConnectedUserCount: users.length,
					gridContainerWidth: this.state.gridContainerWidth,
					gridContainerHeight: this.state.gridContainerHeight,
					itemWidth: size,
					itemHeight: size,
					videoStreams: this.videoStreams,
					reactionBadges: this.state.reactionBadges,
					mirrorLocalVideo: this.state.mirrorLocalVideo,
					userId: env.userId,
					qosCollector: this.qosCollector,
					orientation: this.getIsLandscapeOrientation() ? 'vertical' : 'horizontal',
					rows: 1,
					initialVisibilityFallbackEnabled: false,
					onUserClick: (userId) => this.handleSingleTap(() => this.pinUserInGrid(userId)),
					onLongTap: (userId) => this.pinUserInGrid(userId),
					onReplaceCamera: () => this.emit(EventName.ReplaceCamera),
					onViewableItemsChanged: (viewableIds) => {
						this.viewableIds = viewableIds;
						this.toggleSubscriptionRemoteVideoForGridView(viewableIds);
					},
				});
			}
			else
			{
				this.pinGridViewGrid.update({
					connectedUsers: users,
					panelVisible: this.state.panelVisible,
					getConnectedUserCount: users.length,
					gridContainerWidth: this.state.gridContainerWidth,
					gridContainerHeight: this.state.gridContainerHeight,
					itemWidth: size,
					itemHeight: size,
					videoStreams: this.videoStreams,
					reactionBadges: this.state.reactionBadges,
					mirrorLocalVideo: this.state.mirrorLocalVideo,
					orientation: this.getIsLandscapeOrientation() ? 'vertical' : 'horizontal',
				});
			}

			return this.pinGridViewGrid;
		}

		getScreenshareGridViewGrid(size)
		{
			const isLandscape = this.getIsLandscapeOrientation();
			const gridContainerWidth = isLandscape ? this.state.gridContainerWidth * 0.22 : this.state.gridContainerWidth;
			const gridContainerHeight = isLandscape ? this.state.gridContainerHeight : this.state.gridContainerHeight * 0.2;
			const orientation = isLandscape ? 'vertical' : 'horizontal';

			if (!this.screenshareGridViewGrid)
			{
				this.screenshareGridViewGrid = new GridViewGrid({
					userRegistry: this.userRegistry,
					connectedUsers: this.state.displayedUsers,
					panelVisible: this.state.panelVisible,
					getConnectedUserCount: this.getDisplayedUserCount(),
					gridContainerWidth,
					gridContainerHeight,
					itemWidth: size,
					itemHeight: size,
					videoStreams: this.videoStreams,
					reactionBadges: this.state.reactionBadges,
					mirrorLocalVideo: this.state.mirrorLocalVideo,
					qosCollector: this.qosCollector,
					orientation,
					rows: 1,
					initialVisibilityFallbackEnabled: false,
					onUserClick: (userId) => this.handleSingleTap(() => this.pinUserInGrid(userId)),
					onLongTap: (userId) => this.pinUserInGrid(userId),
					onReplaceCamera: () => this.emit(EventName.ReplaceCamera),
					onViewableItemsChanged: (viewableIds) => {
						this.viewableIds = viewableIds;
						this.toggleSubscriptionRemoteVideoForGridView(viewableIds);
					},
				});
			}

			this.screenshareGridViewGrid.update({
				connectedUsers: this.state.displayedUsers,
				panelVisible: this.state.panelVisible,
				getConnectedUserCount: this.getDisplayedUserCount(),
				gridContainerWidth,
				gridContainerHeight,
				itemWidth: size,
				itemHeight: size,
				videoStreams: this.videoStreams,
				reactionBadges: this.state.reactionBadges,
				mirrorLocalVideo: this.state.mirrorLocalVideo,
				orientation,
			});

			return this.screenshareGridViewGrid;
		}

		renderCenterGrid()
		{
			// Featured-slot content reads the SOURCE axis (ALG-01): screenshare wins over pin.
			// The featured surface is shown ONLY when the VIEW axis is featured; manual grid
			// (effectiveView === 'grid' with an active source) falls through to the plain grid.
			const { spotlightSource, effectiveView } = this.#currentMode();
			const isFeatured = effectiveView === 'featured';

			const paddingVertical = {
				paddingTop: 5,
				paddingBottom: 5,
			}


			return View(
				{
					style: {
						...styles.centerGrid,
						height: this.getCenterHeight(),
						...paddingVertical,
						clickable: false,
						marginTop: !this.getIsLandscapeOrientation() && device.screen.safeArea.top,
					},
					onLayout: (params) => {
						this.setState({
							gridContainerWidth: params.width,
							gridContainerHeight: params.height - 5,
						});
					},
				},
				(isFeatured && spotlightSource === 'screenshare') ? this.getScreenshareLayout()
					: (isFeatured && spotlightSource === 'pin')
						? this.renderPinLayout()
						: (this.useGridView && this.getDisplayedUserCount() >= 7)
								? this.getMainGridViewGrid()
								: new ScrollViewGrid({
									scrollManager: this.scrollManager,
									userRegistry: this.userRegistry,
									connectedUsers: this.state.displayedUsers,
									panelVisible: this.state.panelVisible,
									mirrorLocalVideo: this.state.mirrorLocalVideo,
									getConnectedUserCount: this.getDisplayedUserCount(),
									subscribeOnNewPage: () => this.subscribeOnNewPage(),
									gridContainerHeight: this.state.gridContainerHeight,
									videoStreams: this.videoStreams,
									reactionBadges: this.state.reactionBadges,
									isReconnecting: this.state.isReconnecting,
									gridContainerWidth: this.state.gridContainerWidth,
									resetActiveScreenId: () => {
										// Exiting screenshare: drop the rows:1 viewableIds left from the
										// strip so they don't leak into the main grid subscription (symmetric
										// to unpinUser). Both halves — the id reset and the window reset —
										// now live in #reconcileActiveScreenId, which runs on every flush and
										// so covers the native GridViewGrid and pin mode too; neither renders
										// a ScrollViewGrid, so neither ever reached this callback. It also
										// owns the mirror image, entering the strip, which the Slider's
										// onLayout guard used to be the only place to handle. The window is
										// still cleared unconditionally here, as it was before, because this
										// callback fires on the render that leaves the strip.
										this.viewableIds = [];
										this.#reconcileActiveScreenId();
									},
									toggleUI: () => this.toggleUI(),
									qosCollector: this.qosCollector,
									onUserClick: (userId) => {
										this.handleSingleTap(() => this.pinUserInGrid(userId));
									},
									onLongTap: (userId) => this.pinUserInGrid(userId),
									onReplaceCamera: () => this.emit(EventName.ReplaceCamera),
								}),
			);
		}

		renderCenter()
		{
			if (this.state.centralUserId === this.userId)
			{
				return null;
			}
			const showLargeAvatar = this.state.centralUserId !== this.userId
				&& !this.state.remoteStream
				&& !this.state.centralUserVideoPaused
			;
			const showArrows = this.state.displayedUsers.length > 1;

			return View(
				{
					style: styles.center,
					clickable: false,
				},
				showArrows && View(
					{
						testId: 'callsArrowLeft',
						style: {
							marginLeft: (getSafeArea().left || 8),
							...styles.leftArrow,
						},
						onClick: () => {
							const userId = this.getLeftUser(this.centralUserId);
							this.pinUser(userId);
						},
					},
					Image({
						style: { width: 40, height: 40 },
						resizeMode: 'center',
						svg: { content: Icons.arrowLeft },
					}),
				),
				showLargeAvatar && this.renderCenterAvatar(
					this.userRegistry.get(this.state.centralUserId).avatar,
					this.userRegistry.get(this.state.centralUserId).name,
					CallUtil.userData[this.centralUserId].color,
				),
				showArrows && View(
					{
						testId: 'callsArrowRight',
						style: {
							marginRight: (getSafeArea().right || 8),
							...styles.rightArrow,
						},
						onClick: () => {
							const userId = this.getRightUser(this.centralUserId);
							this.pinUser(userId);
						},
					},
					Image({
						style: { width: 40, height: 40 },
						resizeMode: 'center',
						svg: { content: Icons.arrowRight },
					}),
				),
			);
		}

		/**
		 * @param {number} id
		 * @param {boolean} isLocal
		 * @param {ScalingType} scalingType
		 */
		getStream(id, isLocal = false, scalingType = ScalingType.fill)
		{
			if (!this.state.isAppActive)
			{
				return;
			}
			const rendererParams = {};
			if ('getVideoTracks' in this.videoStreams[id])
			{
				rendererParams.source = this.videoStreams[id].getVideoTracks()[0];
			}
			else
			{
				rendererParams.source = this.videoStreams[id];
			}

			return VideoRenderer({
				testId: `callsRemoteVideo_${this.state.centralUserId}`,
				resizeMode: 'center', // ? do we need it?
				mirror: isLocal,
				scalingType: scalingType,
				style: {
					backgroundResizeMode: 'cover',
					...styles.remoteVideo,
				},
				...rendererParams,
			});
		}

		getScreenStream(id)
		{
			if (!this.state.isAppActive)
			{
				return;
			}
			const rendererParams = {};

			rendererParams.source = this.screenshareStreams.get(id);

			return VideoRenderer({
				testId: `callsRemoteVideo_${this.state.centralUserId}`,
				resizeMode: 'center', // ? do we need it?
				scalingType: ScalingType.fit,
				style: {
					backgroundResizeMode: 'cover',
					...styles.remoteVideo,
				},
				...rendererParams,
			});
		}

		pinUserInGrid(id)
		{
			if (this.state.isReconnecting)
			{
				return;
			}

			// Entering pin flips the mode; flush after the state settles so the flush reads the new
			// mode and re-ranks immediately (G14) instead of waiting for the next talk/video trigger.
			this.setState({ pinnedUserId: id }, () => {
				this.#scheduleRerank({ flushNow: true });
				// Pin axis of the spotlight-period automaton (ALG-02): settled in the callback.
				this.#settleSpotlightPeriod();
			});
		}

		unpinUserInGrid()
		{
			// The pin strip's rows:1 window describes a different composition than the grid or the
			// screenshare strip we leave into, so drop it here as unpinUser already does. It cannot be
			// left to #reconcileActiveScreenId: activeScreenId keeps being set while pinned, so on the
			// way out neither of its branches sees a strip being entered or left.
			this.viewableIds = [];

			// Exiting pin flips the mode back to grid; flush immediately in the new mode (G14).
			this.setState({ pinnedUserId: 0 }, () => {
				this.#scheduleRerank({ flushNow: true });
				// Pin axis of the spotlight-period automaton (ALG-02): settled in the callback.
				this.#settleSpotlightPeriod();
			});
		}

		/**
		 * Toggle the ephemeral manualGrid flag (P2.T1). Only switches the view - pin/screenshare
		 * are NOT cleared. Reconnect guard mirrors pinUserInGrid. setState itself triggers the
		 * re-render; the flush in its callback re-projects the order for the new mode and
		 * recomputes the subscriptions, so the video policy follows the new effectiveView with no
		 * media reconnect.
		 */
		toggleManualView()
		{
			if (this.state.isReconnecting)
			{
				return;
			}

			// Reset stale viewability so the first-page fallback covers the freshly shown grid.
			this.viewableIds = [];

			this.setState({ manualGrid: !this.state.manualGrid }, () => {
				// Forcing the grid switches the ranking regime too (#currentRankMode), so this is a
				// mode change and takes the same immediate flush as pin/unpin (G14). The flush owns
				// the subscription recompute (INV-01), which is what the direct
				// toggleSubscriptionRemoteVideo call here used to do.
				this.#scheduleRerank({ flushNow: true });
			});
		}

		getIsAndroid()
		{
			return device.platform === 'android';
		}

		getScrollViewHeight()
		{
			return device.screen.height;
		}

		subscribeOnNewPage()
		{
			this.toggleSubscriptionRemoteVideo();
			this.redraw();
		}

		scrollToCurrentPage()
		{
			const offset = this.getIsIos() ? PREV_PAGE_TEASER : PREV_PAGE_TEASER_ANDROID;
			this.scrollView.scrollTo({
				x: 0,
				y: this.state.currentGridPage !== 1 ? ((this.state.currentGridPage - 1) * (this.getScrollViewHeight() - offset)) : 0,
				animated: true,
			})
		}

		renderCameraSwitcher()
		{
			return View(
				{
					style: {
						position: 'absolute',
						top: 8,
						right: 8,
						zIndex: 20,
					},
					onClick: () => {
						this.emit(EventName.ReplaceCamera);
					},
				},
				Image({
					style: { width: 24, height: 24 },
					svg: { content: Icons.rotateIcon },
				}),
			);
		}

		renderScrollItem(item)
		{
			const isThisUser = item.data.id === Number(this.userId);
			// cameraState answers "is the camera on", not "is there a stream": a participant outside
			// the current subscription page (or one whose signal outran the track) has the camera on
			// with nothing to render, and the video branch would draw an empty container. Fall back to
			// the avatar whenever the stream is missing.
			const hasVideoStream = Boolean(this.videoStreams) && this.videoStreams.hasOwnProperty(item.data.id);

			return (!item.data.cameraState || !hasVideoStream)
				? View(
					{
						style: {
							height: '100%',
							display: 'flex',
							justifyContent: 'center',
							alignItems: 'center',
						},
					},
					Avatar({
						testId: 'scrollItem-avatar',
						uri: this.userRegistry.get(item.data.id).avatar,
						name: Utils.htmlDecode(item.data.name),
						size: 90,
						backgroundColor: Utils.convertHexToColorEnum(CallUtil.userData[item.data.id]?.color),
					}),
					renderQoSAntenna({ userModel: item, qosCollector: isThisUser ? this.qosCollector : null }),
				)
				: View(
					{
						style: {
							...styles.videoContainer,
						},
						clickable: false,
					},
					this.videoStreams.hasOwnProperty(item.data.id) && this.getStream(item.data.id, isThisUser),
					isThisUser && this.renderCameraSwitcher(),
					renderQoSAntenna({ userModel: item, qosCollector: isThisUser ? this.qosCollector : null }),
				);
		}

		renderPinLayout()
		{
			const pinnedUser = this.state.displayedUsers.filter((item) => item.id === this.state.pinnedUserId)
			if (pinnedUser.length === 0)
			{
				// The pinned user has no tile (left, or never connected): drop the pin outside of render
				// instead of throwing on pinnedUser[0] and blanking the call screen. The tile may still
				// arrive with the next displayedUsers flush, so the pin is kept if it did.
				const stalePinnedUserId = this.state.pinnedUserId;
				setTimeout(() => {
					if (
						!this.isDestroyed
						&& this.state.pinnedUserId === stalePinnedUserId
						&& !this.state.displayedUsers.some((item) => item.id === stalePinnedUserId)
					)
					{
						this.unpinUser();
					}
				}, 0);

				return null;
			}

			const isThisUser = this.state.pinnedUserId === Number(this.userId);
			const size = this.getIsLandscapeOrientation()
				? (this.state.gridContainerWidth * 0.22 - 5.0 - device.screen.safeArea.right)
				: this.state.gridContainerHeight * 0.22 - 5.0;
			const users = this.state.displayedUsers.filter((item) => item.id !== this.state.pinnedUserId)
			const scrollList = this.renderUserScrollList(
				this.getIsLandscapeOrientation() ? '100%' : size,
				this.getIsLandscapeOrientation() ? size : '100%',
				this.getIsLandscapeOrientation() && 5,
				users,
			);

			return View(
				{
					style: {
						height: '100%',
						width: this.getIsLandscapeOrientation() ? '100%' : '100%',
						display: this.getIsLandscapeOrientation() && 'flex',
						flexDirection: this.getIsLandscapeOrientation() && 'row',
						paddingHorizontal: 5,
					},
					onLayout: () => {
						this.state.currentGridPage = 1;
						this.subscribeOnNewPage();
						this.setState({
							userScrollUserPerPage: Math.ceil(this.state.gridContainerWidth / size),
						});
					},
					onClick: () => {
						this.toggleUI();
					}
				},
				View(
					{
						style: {
							height: this.getIsLandscapeOrientation() ? '100%' : '78%',
							width: this.getIsLandscapeOrientation() ? '78%' : '100%',
						},
						onClick: () => {
							this.handleSingleTap(() => this.unpinUserInGrid())
						},
						onLongClick: () => {
							this.unpinUserInGrid();
						},
					},
					View(
						{
							style: {
								...styles.userPin,
							},
						},
						View(
							{
								style: {
									...styles.pinIconBadge
								}
							},
							Image({
								style: { width: 16, height: 16 },
								svg: { content: Icons.pinIcon },
							}),
						),
						this.state.panelVisible && new NameBadge({
							userId: pinnedUser[0].data.id,
							name: pinnedUser[0].data.name,
							microphoneState: pinnedUser[0].data.microphoneState,
						}),
						renderQoSAntenna({ userModel: pinnedUser[0], qosCollector: isThisUser ? this.qosCollector : null }),
						View(
							{
								style: {
									...styles.videoContainer,
								},
								clickable: false,
							},
							// Same as renderScrollItem: cameraState no longer implies a stream, so the pin
							// centre must fall back to the avatar instead of rendering an empty container.
							// The videoStreams guard mirrors renderScrollItem too — destroy() nulls the map
							// and a deferred render can still land after it.
							this.userRegistry.get(this.state.pinnedUserId).cameraState
							&& Boolean(this.videoStreams)
							&& this.videoStreams.hasOwnProperty(this.state.pinnedUserId)
								? this.getStream(this.state.pinnedUserId, isThisUser, ScalingType.fit)
								: View(
									{
										style: {
											display: 'flex',
											flexDirection: 'row',
											justifyContent: 'center',
											alignItems: 'center',
											width: '100%',
											height: '100%',
										}
									},
									Avatar({
										testId: 'pinnedUser-avatar',
										uri: this.userRegistry.get(this.state.pinnedUserId).avatar,
										name: Utils.htmlDecode(this.userRegistry.get(this.state.pinnedUserId).name),
										size: 180,
										backgroundColor: Utils.convertHexToColorEnum(CallUtil.userData[this.state.pinnedUserId].color),
									}),
								),
						)
					)
				),

				this.useGridView
					? View(
						{
							style: {
								flex: 1,
								width: this.getIsLandscapeOrientation() ? '22%' : '100%',
								height: this.getIsLandscapeOrientation() ? '100%' : '22%',
							},
						},
						this.getPinGridViewGrid(users, size),
					)
					: this.renderUserScrollView(scrollList, !this.getIsLandscapeOrientation(), this.getIsLandscapeOrientation() ? '100%' : '20%'),
			)
		}

		/**
		 * Mirror a `screenshareStreams` membership onto the user model. Keys carry whatever
		 * `setVideoStream` received (number from one provider path, string from another), while
		 * `userRegistry` is looked up numerically - and `get()` returns null for a user who has
		 * already left the call, so the write always needs a guard.
		 *
		 * @param {number|string} key `screenshareStreams` key
		 * @param {boolean} screenState
		 */
		#applyScreenState(key, screenState)
		{
			const userModel = this.userRegistry.get(Number(key));
			if (userModel)
			{
				userModel.screenState = screenState;
			}
		}

		checkIsScreenshareOnEnter()
		{
			if(this.state.screenshareOnEnter === null)
			{
				for (const [key] of this.screenshareStreams) {
					this.#applyScreenState(key, true);
				}
				this.state.screenshareOnEnter = false;
			}
		}

		/**
		 * Reconcile `screenshareStreams` with the authoritative server snapshot on the reconnect
		 * edge (ALG-03).
		 *
		 * Must run BEFORE `isReconnecting` is cleared, because clearing the flag is what closes the
		 * period: the map is pruned synchronously here, so the `componentDidUpdate` settle that
		 * fires on the falling edge `true -> false` reads an already-clean map and computes
		 * `hasSource: false` (ALG-02). The `#scheduleRerank()` below does NOT settle in time - it
		 * is debounced by UPDATE_USER_INFO_DEBOUNCE and its `#flushRerank` lands long after the
		 * flag is down; it only re-ranks, re-renders and re-subscribes.
		 *
		 * "No data" is not "nobody is sharing": a payload without a participant list, and a
		 * participant reported without track info, both leave the entry in `keptKeys`, so a
		 * reconnect on a provider that does not deliver the snapshot keeps a live screenshare
		 * alive (MT-19 steps 1-2). Kept entries also get `screenState` re-asserted, which is what
		 * the method did unconditionally before the snapshot existed.
		 *
		 * Removing entries here is a source removal that never went through `setVideoStream`, so
		 * the same collapse point is invoked explicitly (`#scheduleRerank` -> re-rank, re-render,
		 * re-subscribe). `viewableIds` is reset first, exactly like `toggleManualView` /
		 * `unpinUser` do: the ids left from the featured carousel (rows: 1) describe a different
		 * composition than the grid we fall back to, and keeping them would leave tiles without
		 * video until the user actually scrolls (MT-21 / MT-22 defect class).
		 *
		 * `localUserId` pins down the ALG-03 invariant "the snapshot never describes the local user"
		 * - see `deriveScreenshareReconciliation`.
		 *
		 * @param {*} participantsSnapshot raw `participantsSnapshot` of the onReconnected payload;
		 *   undefined on providers that do not publish it
		 */
		reconcileScreenshareAfterReconnect(participantsSnapshot)
		{
			// Reconnect barrier (Q-1): drop delta entries AND return-list pairs for participants
			// that are no longer Connected so the next flush never promotes/restores on stale ids.
			// This is the layout hook the controller calls on onCallReconnected; the per-user
			// setUserState leave path (#resetDeltaFor + #handleLeave) covers ids demoted to Idle
			// during the same reconnect, while legitimate transitions of still-Connected
			// participants are preserved. Delta and return list are reconciled together.
			this.#reconcileDelta();
			this.#reconcileRestoreList();

			const screenshareKeys = [...this.screenshareStreams.keys()];
			const snapshot = deriveReconnectSnapshot({
				participantsSnapshot,
				screenTrackSource: MediaStreamKind.Screen,
			});
			const { staleKeys, keptKeys } = deriveScreenshareReconciliation({
				screenshareKeys,
				snapshot,
				localUserId: Number(env.userId),
			});

			// Permanent diagnostic: exactly one line per reconnect, never from render. Without it,
			// "the snapshot never arrives, so nothing is ever reconciled" and "the scenario did not
			// reproduce" look identical on a stand - see `describeScreenshareReconciliation`.
			CallUtil.log(describeScreenshareReconciliation({
				participantsSnapshot,
				snapshot,
				screenshareKeys,
				staleKeys,
			}));

			keptKeys.forEach((key) => this.#applyScreenState(key, true));

			// Screen sharing is ended by its own signals, so reconnect is also where a demonstration
			// whose OWNER disappeared during the outage is collected: that participant can no longer
			// send the stop signal and the leave path never saw it either. Kept alongside the
			// snapshot pruning instead of folded into it: a provider that does not publish a snapshot
			// reports no stale key at all (MT-19 steps 1-2), so on those transports this is the only
			// thing that can drop a demonstration nobody owns any more.
			const orphanKeys = keptKeys.filter((key) => {
				/** @type {UserModel} */
				const userModel = this.userRegistry.get(key);

				return !userModel
					|| (userModel.state !== BX.Call.UserState.Connected
						&& userModel.state !== BX.Call.UserState.Connecting);
			});

			const removedKeys = [...staleKeys, ...orphanKeys];
			if (removedKeys.length === 0)
			{
				return;
			}

			// #releaseScreenshareStream rather than a bare Map delete: it drops every key form the
			// transport could have used AND cancels the pending media-only teardown together with the
			// stream (SCREENSHARE_MEDIA_TEARDOWN_GRACE), so no orphan timer survives the reconnect to
			// drop a demonstration that is live again.
			removedKeys.forEach((key) => {
				this.#releaseScreenshareStream(key);
				this.#applyScreenState(key, false);
			});

			this.viewableIds = [];
			this.#scheduleRerank();
		}

		renderScreenshareLayoutLandscape()
		{
			const size = this.getIsLandscapeOrientation()
				? (this.state.gridContainerWidth * 0.22 - 5.0 - device.screen.safeArea.right)
				: this.state.gridContainerHeight * 0.22;

			this.checkIsScreenshareOnEnter();
			const screenshareList = this.getScreenshareList();
			const scrollList = this.renderUserScrollList('100%', size, 5);
			const dots = this.renderDots(screenshareList);
			const screenShareViews = this.renderScreenShareViews(screenshareList);
			const slider = this.renderSlider(screenshareList, screenShareViews);
			const screenshareWidth = this.state.isScreenshareFullScreen ? '100%' : '78%';

			return View(
				{
					style: {
						height: '100%',
						width: '100%',
						flexDirection: 'row',
					},
					onLayout: () => {
						this.state.currentGridPage = 1;
						// this.subscribeOnNewPage();
						this.resubscribeForUserScroll();
					},
				},
				this.renderMainScreenshareView(slider, dots, screenshareList, '100%', screenshareWidth, true),
				this.useGridView
					? View(
						{
							style: {
								width: '22%',
								height: '100%',
							},
						},
						this.getScreenshareGridViewGrid(size),
					)
					: this.renderUserScrollView(scrollList, false, '100%'),
			);
		}

		renderScreenshareLayout() {
			const commonOffset = device.platform === 'iOS' ? 50 : 0;
			const topOffset = device.screen.safeArea.top + commonOffset;
			// The bottom carousel container is sized to 20% of the center grid height
			// (see getScreenshareGridViewGrid + the wrapper View below), so the tile
			// side must also be based on 20% - otherwise tiles overflow the container
			// and the native GridView ends up scrolling vertically.
			const size = this.getIsLandscapeOrientation()
				? (this.state.gridContainerWidth * 0.22 - 5.0 - device.screen.safeArea.right)
				: this.state.gridContainerHeight * 0.2 - 5.0;

			this.checkIsScreenshareOnEnter();
			const screenshareList = this.getScreenshareList();
			const scrollList = this.renderUserScrollList(size, '100%');
			const dots = this.renderDots(screenshareList);
			const screenShareViews = this.renderScreenShareViews(screenshareList);
			const slider = this.renderSlider(screenshareList, screenShareViews);

			return View(
				{
					style: {
						height: '100%',
						width: '100%',
						paddingHorizontal: 5,
					},
					onLayout: () => {
						this.state.currentGridPage = 1;
						// this.subscribeOnNewPage();
						this.resubscribeForUserScroll();
						this.setState({
							isScreenshareFullScreen: false,
						});
					},
				},
			this.renderMainScreenshareView(
				slider,
				dots,
				screenshareList,
				'78%',
				'100%',
				false,
			),
			this.useGridView
				? View(
					{
						style: {
							width: '100%',
							height: '20%',
						},
					},
					this.getScreenshareGridViewGrid(size),
				)
				: this.renderUserScrollView(scrollList, true, '20%'),
		);
	}

		getScreenshareList()
		{
			// Build the list from the same predicate the layout derive uses -
			// screenshareStreams membership - not from UserModel.screenState.
			// onUserScreenState(false) clears screenState before the media stream is
			// removed, so a screenState filter would empty this list while the derive
			// (screenshareStreams.size > 0) still renders the featured view; renderSlider
			// then reads screenshareList[0].id on an empty array when activeScreenId is null.
			return Array.from(this.screenshareStreams.keys())
				.map(id => ({ id: id }))
				.reverse();
		}

		renderUserScrollList(width, height, marginBottom = 0, users = this.state.displayedUsers) {
			return users.map((item, index) => (
				View(
					{
						style: {
							width,
							height,
							marginBottom,
							borderColor: item.talking && '#1BCE7B',
							marginRight: index !== this.state.displayedUsers.length - 1 ? 5 : 0,
							...styles.scrollListItem,
						},
						onClick: () => {
							this.handleSingleTap(() => this.pinUserInGrid(item.data.id));
						},
						// clickable: false,
					},
					item.screenState && View(
						{
							style: {
								...styles.pinIconBadge,
							},
						},
						Image({
							style: { width: 13, height: 13 },
							svg: { content: Icons.screenshareIcon },
						}),
					),
					this.state.panelVisible && new NameBadge({ userId: item.data.id, name: item.data.name, microphoneState: item.data.microphoneState }),
					this.renderScrollItem(item),
				)
			));
		}

		renderDots(screenshareList) {
			return screenshareList.map((item, index) => (
				View(
					{
						style: {
							marginLeft: 5,
							marginRight: 5,
						}
					},
					BadgeCounter({
						testId: 'BadgeCounterDotExample',
						dot: true,
						size: BadgeCounterSize.DOT,
						design: this.state.currentPage === index ? BadgeCounterDesign.WHITE_ALERT : BadgeCounterDesign.GREY,
					})
				)
			));
		}

		toggleScreenshareFullScreen()
		{
			this.setState({
				isScreenshareFullScreen: !this.state.isScreenshareFullScreen,
			})
		}

		renderScreenShareViews(screenshareList) {
			return screenshareList.map(item => (
				View(
					{
						style: {
							objectFit: 'cover',
							backgroundResizeMode: 'cover',
							position: 'relative',
						},
						onClick: () => {
							this.handleSingleTap(() => {})
						},
					},
					this.state.panelVisible && View(
						{
							style: {
								...styles.screenshareViewBadgeContainer,
								bottom: this.getIsLandscapeOrientation() ? this.getBottomLiftPosition() : 33,
							},
						},
						Image({
							style: { width: 13, height: 13, marginLeft: 5, marginRight: 5 },
							svg: { content: Icons.screenshareIcon },
						}),
						Text({
							style: {
								fontSize: 13,
								paddingTop: 2,
								paddingBottom: 2,
								paddingRight: 10,
								color: '#fff',
							},
							text: BX.message('MOBILE_CALL_LAYOUT_USER_SCREEN').replace('#NAME#', this.userRegistry.get(item.id).name),
						}),
					),
					View(
						{
							style: {
								...styles.videoContainer,
							},
							clickable: false,
						},
						this.screenshareStreams.has(item.id) && this.getScreenStream(item.id)
					)
				)
			));
		}

		renderSlider(screenshareList, screenShareViews) {
			return Slider(
				{
					ref: (ref) => {
						this.screenshareSlider = ref;
					},
					onPageChange: (page) => {
						// Centre is a projection of activeScreenId (the sharer's userId); no registry
						// move. Re-rank the lente immediately in the new screenshare feed (G14).
						// #toSharerId turns the raw Map key into the userId the strip compares against.
						const activeScreenId = this.#toSharerId(screenshareList[page].id);
						this.setState({
							currentPage: page,
							activeScreenId,
						}, () => {
							this.#scheduleRerank({ flushNow: true });
						});
						this.screenshareScrollView.scrollTo({ x: 0, y: 0, animated: true });
					},
					onLayout: () => {
						if (this.state.activeScreenId === null) {
							const activeScreenId = this.#toSharerId(screenshareList[0].id);
							// Entering screenshare: drop the rows:1 viewableIds left from the previous
							// grid so they don't leak into the strip subscription, then project the
							// centre onto activeScreenId and re-rank the lente immediately (G14).
							// A safety net rather than the ordinary path: #reconcileActiveScreenId does
							// both on the flush that precedes this render, so the guard normally sees a
							// non-null id and skips. Kept for a strip laid out without a flush.
							this.viewableIds = [];
							this.setState({
								currentPage: 0,
								activeScreenId,
							}, () => {
								this.#scheduleRerank({ flushNow: true });
							});
							this.screenshareScrollView.scrollTo({ x: 0, y: 0, animated: true });
						}
						else
						{
							// The native slider keeps its pixel offset when its width changes
							// (rotation, fullscreen toggle), leaving it between two pages.
							this.screenshareSlider?.scrollToPage(this.state.currentPage, false);
						}
					},
					onPageWillChange: (page, direction) => {
						if (page === screenShareViews.length && direction === 'right') {
							this.setState({
								isScreenshareSwipeEnabled: false,
							})
						}
						else {
							this.setState({
								isScreenshareSwipeEnabled: true,
							})
						}
					},
					style: {
						flex: 1,
						width: '100%',
						height: '100%',
					},
					swipeEnabled: this.state.isScreenshareSwipeEnabled,
				},
				...screenShareViews,
			);
		}

		getBottomLiftPosition()
		{
			return this.bottomPanelHeight() + 8;
		}

		renderMainScreenshareView(slider, dots, screenshareList, height, width, shouldShowButton) {
			return View(
				{
					style: {
						height: height,
						width: width,
						position: 'relative',
						backgroundColor: '#26FFFFFF',
						borderRadius: 10,
					},
				},
				slider,
				this.state.isRotationIconVisible && this.renderRotationIcon(),
				screenshareList.length > 1 && View(
					{
						style: {
							...styles.dotsContainer,
						},
					},
					View(
						{
							style: {
								...styles.dotsBadge,
							},
						},
						...dots,
					),
				),
				shouldShowButton && View(
					{
						style: {
							position: 'absolute',
							bottom: this.state.panelVisible ? this.getBottomLiftPosition() : 33,
							right: 8,
							zIndex: 23,
						},
						onClick: () => this.toggleScreenshareFullScreen(),
					},
					Image({
						style: { width: 24, height: 24 },
						svg: { content: this.state.isScreenshareFullScreen ? Icons.collapseFullScreen : Icons.fullScreen },
					}),
				),
			);
		}

		scrollPageUserScroll(horizontal, endDragScrollPosition)
		{
			const offset = horizontal ? ((this.state.gridContainerHeight * 0.22 + 5) * (this.state.userScrollUserPerPage - 1)) : (device.screen.height - 70);
			const diff = endDragScrollPosition - this.beginDragUserScrollPosition;

			if (diff > 0)
			{
				this.userScrollProgress += offset;
				this.userScrollPage++;
			}

			if (diff < 0)
			{
				if (this.beginDragUserScrollPosition < 50)
				{
					return;
				}
				this.userScrollProgress -= offset;
				this.userScrollPage--;
			}

			this.screenshareScrollView.scrollTo({
				x: horizontal ? this.userScrollProgress : 0,
				y: horizontal ? 0 : this.userScrollProgress,
				animated: true,
			});
			this.resubscribeForUserScroll();
			setTimeout(() => {
				this.hasScrolled = false;
			}, 1000);
		}

		resubscribeForUserScroll()
		{
			// RF-3: a deferred call (setTimeout in #flushRerank) can land after destroy(), where
			// this.state === {} — reading state.displayedUsers/userScrollUserPerPage would throw.
			if (this.isDestroyed)
			{
				return;
			}

			if (this.getDisplayedUserCount() === this.state.userScrollUserPerPage)
			{
				this.activeIds = this.state.displayedUsers.map(user => user.id);
			}
			else
			{
				const usersPerPage = this.state.userScrollUserPerPage + 1;
				const startIndex = this.userScrollPage * (this.state.userScrollUserPerPage - 1);
				const endIndex = startIndex + usersPerPage;

				const pageUsers = this.state.displayedUsers.slice(startIndex, endIndex);

				if (pageUsers.length < usersPerPage && this.userScrollPage > 0)
				{
					const needed = usersPerPage - pageUsers.length;
					const prevPageUsers = this.state.displayedUsers.slice(
						Math.max(0, startIndex - needed),
						startIndex
					);
					pageUsers.unshift(...prevPageUsers);
				}
				this.activeIds = pageUsers.map(user => user.id);
			}

			this.toggleSubscriptionRemoteVideo();
		}

		renderUserScrollView(scrollList, horizontal, heightOrWidth) {
			const verticalStyles = {
				flexWrap: 'wrap',
				width: '100%',
				minHeight: device.screen.height,
			};

			const horizontalStyles = {
				display: 'flex',
				flexDirection: 'row',
			};

			const showsScrollIndicators = {
				showsHorizontalScrollIndicator: false,
				showsVerticalScrollIndicator: false,
			};

			return horizontal
				? ScrollView(
					{
						ref: (ref) => {
							this.screenshareScrollView = ref;
						},
						onScrollBeginDrag: () => {
							this.beginDragUserScrollPosition = this.currentUserScrollPosition;
						},
						onScrollEndDrag: () => {
							if (!this.getIsAndroid())
							{
								const endDragScrollPosition = this.currentUserScrollPosition;
								this.scrollPageUserScroll(horizontal, endDragScrollPosition);
							}
						},
						onMomentumScrollEnd: () => {
							if (this.getIsAndroid())
							{
								this.scrollPageUserScroll(horizontal, this.currentUserScrollPosition);
								this.hasScrolled = true;
							}
						},
						onScroll: (params) => {
							this.currentUserScrollPosition = params.contentOffset.x;
							if (this.getIsAndroid() && !this.hasScrolled)
							{
								setTimeout(() => {
									if (!this.hasScrolled)
									{
										this.scrollPageUserScroll(horizontal, this.currentUserScrollPosition);
									}
								}, 1000)
								this.hasScrolled = true;
							}
						},
						onLayout: () => {
							this.userScrollProgress = 0;
							this.userScrollPage = 0;
							this.resubscribeForUserScroll();
						},
						...showsScrollIndicators,
						horizontal: horizontal,
						bounces: false,
						style: horizontal ? {
							flex: 1,
							height: heightOrWidth,
							marginTop: 5,
						} : {
							width: heightOrWidth,
						},
					},
					View(
						{
							style: horizontal ? horizontalStyles : verticalStyles,
						},
						...scrollList,
					),
				)
				: View(
					{
						style: {
							width: '20%',
							marginLeft: 5,
						},
					},
					ScrollView(
						{
							ref: (ref) => {
								this.screenshareScrollView = ref;
							},
							onScrollBeginDrag: () => {
								this.beginDragUserScrollPosition = this.currentUserScrollPosition;
							},
							onScrollEndDrag: () => {
								if (!this.getIsAndroid())
								{
									const endDragScrollPosition = this.currentUserScrollPosition;
									this.scrollPageUserScroll(horizontal, endDragScrollPosition);
								}
							},
							onScroll: (params) => {
								this.currentUserScrollPosition = params.contentOffset.y;
								if (this.getIsAndroid() && !this.hasScrolled)
								{
									setTimeout(() => {
										if (!this.hasScrolled)
										{
											this.scrollPageUserScroll(horizontal, this.currentUserScrollPosition);
										}
									}, 500);
									this.hasScrolled = true;
								}
							},
							onMomentumScrollEnd: () => {
								if (this.getIsAndroid())
								{
									this.scrollPageUserScroll(horizontal, this.currentUserScrollPosition);
									this.hasScrolled = true;
								}
							},
							onLayout: () => {
								this.userScrollProgress = 0;
								this.userScrollPage = 0;
								this.resubscribeForUserScroll();
							},
							...showsScrollIndicators,
							horizontal: horizontal,
							style: horizontal ? {
								width: '100%',
								height: heightOrWidth,
							} : {
								width: heightOrWidth,
								minHeight: device.screen.height,
							},
						},
						View(
							{
								style: horizontal ? horizontalStyles : verticalStyles,
								onClick: () => {
									this.toggleUI();
								}
							},
							...scrollList,
						),
					)
				)
		}

		renderRotationIcon()
		{
			return View(
				{
					style: {
						position: 'absolute',
						top: '44%',
						left: '44%',
						zIndex: 30,
					},
					ref: ref=> this.rotationIcon = ref,
					onLayout: () => {
						const options = {
							duration: 500,
							option: 'linear',
						};

						const transitionIn = transition(this.rotationIcon, {
							...options,
							rotate: 90,
						});

						const transitionOut = transition(this.rotationIcon, {
							...options,
							rotate: 0,
						});

						const animate = chain(
							transitionIn,
							transitionOut,
							transitionIn,
							transitionOut,
						);
						animate().then(() => {
							this.setState({
								isRotationIconVisible: false,
							});
						});
					},
				},
				Image({
					style: { width: 72, height: 72 },
					svg: { content: Icons.rotationIcon },
				}),
			)
		}

		render()
		{
			switch (this.state.status)
			{
				case 'incoming':
					return this.renderIncoming();
				case 'outgoing':
					return this.renderOutgoing();
				case 'connecting':
					return this.renderOutgoing();
				case 'call':
					return this.renderGrid();
			}
		}

		getBackground()
		{
			const suffix = this.getIsLandscapeOrientation() ? '_landscape' : '';

			return this.state.copilotEnabled
				? `${pathToExtension}img/back_highlighted${suffix}.png`
				: `${pathToExtension}img/back${suffix}.png`;
		}

		setAppActiveState(isActive)
		{
			this.setState({ isAppActive: isActive }, () => {
				this.toggleSubscriptionRemoteVideo();
			});
		}

		// Native widget layer is hidden on chat-open (fold) and shown on return (unfold).
		// On Android RecyclerView does NOT restore its data adapter after the hide/show
		// cycle - the grid stays visually empty until the app is restarted (Mantis 250774).
		// On iOS UICollectionView keeps rendered items correctly, so the bug does not
		// reproduce there.
		//
		// A plain setState({}) or re-instantiating GridViewGrid does not help: the JN VDOM
		// diff sees the same render slot and does not force a full native re-mount. The
		// only way to achieve a real native re-mount is to make JN traverse a DIFFERENT
		// render branch and come back. We flip status to 'connecting' (renderIncoming /
		// renderOutgoing instead of renderGrid), give native ~500 ms to process the
		// transition, then restore the original status. JN diff between the two render
		// trees produces a full unmount+mount of the grid.
		//
		// The `_foldRefreshInProgress` guard protects against re-entry: `CallController.unfold`
		// invokes `onReturnFromFold` once, but if the procedure is triggered again (e.g. a
		// second fold cycle before the timers finish) the second call is skipped so we do
		// not capture the transient `status='connecting'` as `originalStatus`.
		//
		// componentDidMount in GridViewGrid additionally kicks `forceUpdateVisibleRows`
		// with 50/150/400/800 ms delays - this ensures native GridView receives data once
		// the ref has been established.
		//
		// The F1/F2 perf skip-logic is untouched: this procedure only fires on return
		// from fold.
		onReturnFromFold()
		{
			if (this._foldRefreshInProgress)
			{
				return;
			}
			this._foldRefreshInProgress = true;

			const originalStatus = this.state.status;
			this.mainGridViewGrid = null;
			this.pinGridViewGrid = null;
			this.screenshareGridViewGrid = null;

			this.setState({ status: 'connecting' }, () => {
				setTimeout(() => {
					this.setState({ status: originalStatus }, () => {
						setTimeout(() => {
							this._foldRefreshInProgress = false;
						}, 200);
					});
				}, 500);
			});
		}

		renderIncoming()
		{
			// `onLayout: this.redraw()` removed - it caused a feedback loop:
			// onLayout -> setState({}) -> re-render -> onLayout -> ... (53+ empty setState calls observed).
			return View(
				{
					style: {
						backgroundImage: this.getBackground(),
						backgroundResizeMode: 'cover',
						alignItems: 'center',
					},
				},
				this.state.localStream
					? this.renderLocalStream(false)
					: null,
				View(
					{
						style: {
							position: 'absolute',
							width: '100%',
							height: '100%',
							backgroundColor: '#464D55',
							opacity: 0.5,
						},
					},
				),
				this.renderTop({
					text: BX.message('MOBILE_CALL_LAYOUT_INCOMING_CALL'),
					svgContent: Icons.calling,
				}),
				View(
					{
						style: styles.bottomPanelContainer,
					},
					this.renderBottomPanel(),
				),
			);
		}

		renderTop(props)
		{
			const showFullHeader = (this.state.status !== 'call' && Boolean(this.state.localStream))
				|| (this.state.status === 'call' && this.state.isGroupCall)
				|| (this.state.status === 'call' && Boolean(this.state.remoteStream));

			const showCopilot = this.state.copilotAvailable
				&& this.state.status === 'call'
				&& (this.state.isGroupCall || this.state.isNativeSwitchingTypeSupported);

			return this.state.panelVisible && new CallTopPanel({
				isVisible: this.state.panelVisible,
				associatedEntityAvatar: this.state.associatedEntityAvatar,
				associatedEntityName: this.state.associatedEntityName,
				associatedEntityAvatarColor: this.state.associatedEntityAvatarColor,
				statusText: props.text,
				statusIcon: props.svgContent,
				chatCounter: this.state.chatCounter,
				recordState: this.state.recordState,
				showCopilot,
				copilotEnabled: this.state.copilotEnabled,
				...this.#viewToggleProps(),
				showFullHeader,
				onClick: props.onClick,
				onChatClick: () => this.emit(EventName.ChatButtonClick),
				onCopilotClick: () => this.openCopilotDrawer(),
				styles: props.styles || {},
			});
		}

		renderGridTop(props)
		{
			const showCopilot = this.state.copilotAvailable
				&& this.state.status === 'call'
				&& (this.state.isGroupCall || this.state.isNativeSwitchingTypeSupported);

			return this.state.panelVisible && new CallTopPanel({
				isVisible: this.state.panelVisible,
				associatedEntityAvatar: this.state.associatedEntityAvatar,
				associatedEntityName: this.state.associatedEntityName,
				associatedEntityAvatarColor: this.state.associatedEntityAvatarColor,
				statusText: props.text,
				statusIcon: props.svgContent,
				chatCounter: this.state.chatCounter,
				recordState: this.state.recordState,
				isGroupCall: this.state.isGroupCall,
				showCopilot,
				copilotEnabled: this.state.copilotEnabled,
				...this.#viewToggleProps(),
				showFullHeader: true,
				onClick: props.onClick,
				onChatClick: () => this.emit(EventName.ChatButtonClick),
				onCopilotClick: () => this.openCopilotDrawer(),
				styles: props.styles || {},
			});
		}

		renderOutgoing()
		{
			// `onLayout: this.redraw()` removed - see renderIncoming() for rationale (feedback loop).
			return View(
				{
					style: {
						backgroundImage: this.getBackground(),
						backgroundResizeMode: 'cover',
						alignItems: 'center',
					},
				},
				this.state.localStream
					? this.renderLocalStream(false)
					: View({
						style: {
							position: 'absolute',
							width: '100%',
							height: '100%',
							backgroundResizeMode: 'cover',
							backgroundBlurRadius: 6,
						},
					}),
				this.renderTop({
					text: this.state.status === 'outgoing' ? BX.message('MOBILE_CALL_LAYOUT_WAITING_FOR_ANSWER') : BX.message('MOBILE_CALL_LAYOUT_CONNECTING_TO'),
					svgContent: Icons.calling,
				}),
				View(
					{
						style: styles.bottomPanelContainer,
					},
					this.renderBottomPanel(),
				),
			);
		}

		isReconnecting()
		{
			return this.userRegistry.get(this.centralUserId).state === BX.Call.UserState.Connecting;
		}

		renderGrid()
		{
			const showLocalVideoInFrame = this.state.centralUserId !== this.userId;
			let topParams = null;
			const reconnect = {
				svgContent: Icons.calling,
				text: BX.message('MOBILE_CALL_LAYOUT_RESTORING_CONNECTION'),
			};
			const participantCounterText = Utils.getParticipantCounterText({
				isGroupCall: this.state.isGroupCall,
				message: this.state.isGroupCall ? BX.message('MOBILE_CALL_USER_NUM_FROM_TOTAL') : '',
				participantCount: this.state.isGroupCall ? this.getParticipants().length : 0,
				totalCount: this.state.totalUsersCount,
			});

			if (participantCounterText !== null)
			{
				topParams = this.state.isReconnecting ? reconnect : {
					svgContent: Icons.participants,
					onClick: () => this.openParticipantsMenu(),
					text: participantCounterText,
				};
			}
			else
			{
				if (this.userRegistry.get(this.centralUserId).state === BX.Call.UserState.Connecting)
				{
					topParams = { ...reconnect };
				}
				else
				{
					topParams = {
						svgContent: this.state.remoteStream ? Icons.calling : null,
						text: this.userRegistry.get(this.centralUserId).workPosition !== '' ? this.userRegistry.get(this.centralUserId).workPosition : BX.message('MOBILE_CALL_LAYOUT_BITRIX24_CALL'),
					};
				}
			}

			topParams.styles = {
				backgroundColor: '#1A000000',
				backgroundBlurRadius: 10,
				paddingBottom: 10,
			};

			const panelBottomOffset = this.state.panelVisible ? 33 : 55;
			const floorRequestOffset = this.getIsLandscapeOrientation() ? panelBottomOffset : 0;
			const bottomMargin = this.getBottomMargin() + ((this.getIsLandscapeOrientation() && this.state.activeScreenId === null) ? 0 : floorRequestOffset);
			const remoteUser = (this.userRegistry?.users || []).find(
				(userModel) => userModel.id !== Number(this.userId)
					&& (userModel.state === BX.Call.UserState.Connected || userModel.state === BX.Call.UserState.Connecting)
			);
			const remoteUserId = remoteUser ? remoteUser.id : null;
			const areTwoUsers = this.getDisplayedUserCount() === 2;
			const renderRemoteUserAvatar = remoteUserId
				? this.renderCenterAvatar(
					this.userRegistry.get(remoteUserId).avatar,
					this.userRegistry.get(remoteUserId).name,
					this.state.isGroupCall ? CallUtil.userData[remoteUserId].color : this.state.associatedEntityAvatarColor,
					this.userRegistry.get(remoteUserId)
				)
				: null;

			const shouldShowStream = Boolean(this.state.remoteStream) && !this.isReconnecting();
			const shouldShowAvatar = !Boolean(this.state.remoteStream) || this.isReconnecting();

			return View(
				{
					style: {
						flex: 1,
						backgroundImage: this.getBackground(),
						backgroundResizeMode: 'cover',
					},
					clickable: true,
					onClick: () => {
						if (this.getDisplayedUserCount() === 2)
						{
							this.toggleUI();
						}
					},
					onLayout: ({ width, height }) => {
					},
				},
				this.state.centralUserVideoPaused && this.renderVideoPaused(),

				areTwoUsers && shouldShowStream && this.renderRemoteStreamByPriority(),
				areTwoUsers && shouldShowAvatar && renderRemoteUserAvatar,
				areTwoUsers && this.isReconnecting() && this.renderConnectingOverlay(),
				areTwoUsers && Boolean(remoteUserId) && this.renderVideoReaction(remoteUserId, {
					width: device.screen.width,
					height: device.screen.height,
				}),
				!areTwoUsers && this.renderCenterGrid(),
				areTwoUsers && this.renderLocalSelfFrame(showLocalVideoInFrame),
				this.renderOverlay(this.renderGridTop(topParams)),
				this.renderFloorRequests(bottomMargin),
				this.renderReactions(bottomMargin),
				!this.state.isGroupCall && this.renderDeviceHints(bottomMargin),
				areTwoUsers && this.state.isGroupCall && this.renderCurrentUser(this.userRegistry.get(remoteUserId), bottomMargin),
				// Last among the siblings on purpose: iOS hands a touch to the topmost view under the finger
				// and then up to its parent, never sideways to a sibling. The device hints share this band in
				// a 1-1 call, so rendered after the picker they swallowed every tap on it.
				this.renderReactionPicker(bottomMargin),
				// this.renderTestPanel(),
			);
		}

		handleSingleTap(doubleTapHandler)
		{
			// As in toggleUI(): while the picker is open a tap only closes it and resets the double-tap gesture.
			if (this.state.reactionPickerVisible)
			{
				if (this.singleTapTimeout)
				{
					clearTimeout(this.singleTapTimeout);
					this.singleTapTimeout = null;
				}
				this.lastTap = null;
				this.toggleReactionPicker(false);

				return;
			}

			const now = Date.now();

			if (this.lastTap && now - this.lastTap < 400)
			{
				if (this.singleTapTimeout)
				{
					clearTimeout(this.setState({ panelVisible: !this.state.panelVisible }));
					this.singleTapTimeout = null;
				}
				doubleTapHandler();
				this.lastTap = null;
			} else {
				this.lastTap = now;
				this.singleTapTimeout = setTimeout(() => {
					this.setState({ panelVisible: !this.state.panelVisible })
					this.singleTapTimeout = null;
				}, 200);
			}
			if (this.state.floorRequestSelf)
			{
				clearTimeout(this.inactivityTimer);
				return;
			}
			this.hideUIAfterInactivity();
		}

		bottomPanelHeight()
		{
			return this.state.panelVisible ? this.visibleBottomPanelHeight() : 0;
		}

		visibleBottomPanelHeight()
		{
			return Math.max(getSafeArea().bottom, 10) + 82;
		}

		/**
		 * The self view frame sits at a constant offset instead of following the bottom panel:
		 * its drag offset lives inside the native DraggableView and a new layout drops it,
		 * so the frame would jump back to the corner on every panel toggle (Mantis 228081).
		 */
		selfFrameBottom()
		{
			return this.visibleBottomPanelHeight() + 10;
		}

		renderBottomPanel()
		{
			return View(
				{
					style: {
						display: this.state.panelVisible ? 'flex' : 'none',
						height: this.bottomPanelHeight(),
						paddingTop: 12,
						width: '100%',
						backgroundImageSvg: Gradients.bottom,
						backgroundResizeMode: 'stretch',
						justifyContent: 'flex-start',
						backgroundColor: '#1A000000',
						backgroundBlurRadius: 10,
					},
					clickable: false,
				},
				this.buttonContainer(),
			);
		}

		onButtonClick()
		{
			const { counter } = this.state;
			this.setState({
				counter: counter + 1,
			});
		}

		onResetClick()
		{
			this.setState({
				counter: 0,
			});
		}

		incoming()
		{
			this.setState({ status: CallStatus.incoming });
		}

		buttonContainerIncoming()
		{
			return View(
				{
					style: styles.bottomButtonsContainer,
				},
				this.button(
					BX.message('MOBILE_CALL_LAYOUT_BUTTON_DECLINE_MSGVER_1'),
					Icons.buttonHangup,
					() => this.emit(EventName.DeclineButtonClick),
					'callsIncomingDeclineBtn',
				),
				this.button(
					BX.message('MOBILE_CALL_LAYOUT_BUTTON_MICROPHONE_LOW_MSGVER_1'),
					(this.state.microphoneState ? Icons.buttonMic : Icons.buttonMicOff),
					() => this.emit(EventName.MicButtonClick),
					`callsButtonMic_${this.state.microphoneState ? 'on' : 'off'}`,
				),
				this.button(
					BX.message('MOBILE_CALL_LAYOUT_BUTTON_CAMERA_LOW_MSGVER_1'),
					(this.state.cameraState ? Icons.buttonCamera : Icons.buttonCameraOff),
					() => this.emit(EventName.CameraButtonClick),
					`callsButtonCamera_${this.state.cameraState ? 'on' : 'off'}`,
				),
				this.renderSoundButton(),
				this.button(
					BX.message('MOBILE_CALL_LAYOUT_ANSWER_MSGVER_1'),
					Icons.incomingAnswer,
					() => this.emit(EventName.AnswerButtonClick, [this.state.cameraState]),
					'callsIncomingAnswerBtn',
				),
			);
		}

		buttonContainer()
		{
			if (this.state.status === 'incoming')
			{
				return this.buttonContainerIncoming();
			}

			const buttonCallback = (eventName) => {
				this.emit(eventName);
				if (this.state.floorRequestSelf)
				{
					clearTimeout(this.inactivityTimer);
					return;
				}
				this.state.status === 'call' && this.hideUIAfterInactivity();
			};

			return View(
				{
					style: styles.bottomButtonsContainer,
				},
				this.button(
					BX.message('MOBILE_CALL_LAYOUT_BUTTON_MICROPHONE_LOW_MSGVER_1'),
					(this.state.microphoneState ? Icons.buttonMic : Icons.buttonMicOff),
					() => buttonCallback(EventName.MicButtonClick),
					`callsButtonMic_${this.state.microphoneState ? 'on' : 'off'}`,
				),
				this.button(
					BX.message('MOBILE_CALL_LAYOUT_BUTTON_CAMERA_LOW_MSGVER_1'),
					(this.state.cameraState ? Icons.buttonCamera : Icons.buttonCameraOff),
					() => {
						if (this.state.cameraBlocked)
						{
							return;
						}

						buttonCallback(EventName.CameraButtonClick)
					},
					`callsButtonCamera_${this.state.cameraState ? 'on' : 'off'}`,
					{
						icon: Icons.buttonCameraBlocked,
						value: this.state.cameraBlocked
					}
				),
				this.renderSoundButton(),
				this.isFloorRequestButtonVisible() && this.button(
					BX.message('MOBILE_CALL_LAYOUT_BUTTON_RAISE_HAND_LOW_MSGVER_1'),
					this.state.floorRequestSelf ? Icons.buttonFloorRequestActive : Icons.buttonFloorRequestInactive,
					() => buttonCallback(EventName.FloorRequestButtonClick),
					`callsButtonFloorRequest_${this.state.cameraState ? 'on' : 'off'}`,
				),
				this.isReactionButtonVisible() && this.button(
					BX.message('MOBILE_CALL_LAYOUT_BUTTON_REACTION_LOW'),
					Icons.buttonReaction,
					() => this.emit(EventName.ReactionButtonClick),
					`callsButtonReaction_${this.state.reactionPickerVisible ? 'on' : 'off'}`,
					{
						ref: (ref) => {
							this.reactionButtonRef = ref;
						},
						renderIcon: (imageStyle, click) => this.renderReactionButtonIcon(imageStyle, click),
					},
				),
				this.button(
					BX.message('MOBILE_CALL_LAYOUT_BUTTON_HANGUP_LOW_MSGVER_1'),
					Icons.buttonHangup,
					() => {
						buttonCallback(EventName.HangupButtonClick);
					},
					'callsButtonHangup',
					{
						onLongClick: () => this.handleHangupLongClick(),
						ref: (ref) => {
							this.finishForAllButtonRef = ref;
						},
					},
				),
			);
		}

		renderTestPanel()
		{
			return DraggableView(
				{
					style: {
						position: 'absolute',
						top: 20,
						left: 20,
						width: 200,
					}
				},
				View(
					{
						style: {
							flexDirection: 'row',
							justifyContent: 'space-between',
							alignItems: 'center',
							width: '100%',
							backgroundColor: '#7F000000',
						}
					},
					this.button(
						'sendMessage',
						this.state.connectionType === 1 ? Icons.buttonCamera : Icons.buttonCameraOff,
						() => this.setState({ connectionType: this.state.connectionType === 1 ? 2 : 1 }, () => {
							this.emit(EventName.TestSwitchConnectionType)
						}),
						`callsButtonCamera_${this.state.cameraState ? 'on' : 'off'}`,
					),
					this.button(
						'switchCallType',
						this.state.connectionType === 1 ? Icons.buttonCamera : Icons.buttonCameraOff,
						() => this.setState({ connectionType: this.state.connectionType === 1 ? 2 : 1 }, () => {
							this.emit(EventName.SwitchCallType)
						}),
						`callsButtonCamera_${this.state.cameraState ? 'on' : 'off'}`,
					),
				)
			)
		}

		/**
		 * Each orientation keeps its base width while the row measures within the matching screen side;
		 * a wider row is measured down to it.
		 *
		 * @return {{width: number}}
		 */
		bottomButtonWidthStyle()
		{
			const isLandscape = this.getIsLandscapeOrientation();
			const base = isLandscape ? styles.bottomButtonWidthLandscape : styles.bottomButtonWidthPortrait;
			// device.screen may keep portrait metrics after a rotation, so Math.max takes the long side for
			// the landscape row whichever field carries it. The portrait branch is reached only while
			// height >= width (getIsLandscapeOrientation), so its Math.min is device.screen.width and
			// mirrors the pair rather than guarding it.
			const rowWidth = isLandscape
				? Math.max(device.screen.width, device.screen.height)
				: Math.min(device.screen.width, device.screen.height);
			// The side is bare: neither the paddingHorizontal of bottomButtonsContainer nor the safe area is
			// taken off it, so a row that passes this measure can still be wider than the content area.
			const fitWidth = Math.floor(rowWidth / this.getBottomButtonCount()) - (BOTTOM_BUTTON_GAP * 2);

			return { width: base.width <= fitWidth ? base.width : fitWidth };
		}

		/**
		 * Shrinks the icon only when the button gets narrower than it.
		 */
		bottomButtonImageStyle(buttonWidth)
		{
			if (!buttonWidth || buttonWidth >= styles.bottomButtonImage.width)
			{
				return styles.bottomButtonImage;
			}

			return { ...styles.bottomButtonImage, width: buttonWidth, height: buttonWidth };
		}

		button(text, svgContent, click, testId, block = {})
		{
			const style = {
				...styles.bottomButton,
				...this.bottomButtonWidthStyle(),
			};
			const imageStyle = this.bottomButtonImageStyle(style.width);
			// Optional own icon; null keeps the stock svg.
			const customIcon = block.renderIcon?.(imageStyle, click) ?? null;

			return View(
				{
					testId: testId || '',
					onClick: click,
					onLongClick: block.onLongClick || undefined,
					ref: block.ref || undefined,
					style,
				},
				View(
					{},
					customIcon || Image({
						// When the button also handles long-press, keep the icon passive so the gesture
						// reaches the root View's onLongClick instead of being swallowed here; the root
						// View's onClick still handles the normal tap.
						onClick: block.onLongClick ? undefined : click,
						style: imageStyle,
						svg: { content: block.value ? block.icon : svgContent },
						resizeMode: 'center',
					}),
				),
				Text({
					style: styles.bottomButtonText,
					text,
				}),
			);
		}

		/**
		 * Own reaction emoji in the circle of the stock icon; null falls back to the stock icon.
		 *
		 * @param {object} imageStyle - size the button gives its icon
		 * @param {function} click
		 * @return {?object}
		 */
		renderReactionButtonIcon(imageStyle, click)
		{
			const reactionId = this.state.selfReactionId;
			const icon = reactionId ? ReactionIcon.getIconByReactionId(reactionId) : null;
			if (!icon)
			{
				return null;
			}

			const size = imageStyle.width || styles.bottomButtonImage.width;

			return View(
				{
					testId: `callsButtonReactionIcon_${reactionId}`,
					onClick: click,
					style: {
						...imageStyle,
						borderRadius: Math.round(size / 2),
						backgroundColor: REACTION_BUTTON_CIRCLE_COLOR,
						alignItems: 'center',
						justifyContent: 'center',
					},
				},
				ReactionIconView({
					icon,
					size: Math.round(size * REACTION_BUTTON_ICON_RATIO),
					testId: `callsButtonReactionIconImage_${reactionId}`,
				}),
			);
		}

		renderSoundButton()
		{
			return this.button(
				this.getSoundDeviceTextForButton(this.state.soundOutputDevice),
				this.getSoundDeviceSVGForButton(this.state.soundOutputDevice),
				() => {
					if (CallUtil.getSdkAudioManager().showSoundOutputMenu !== false)
					{
						this.showSoundOutputMenu();
					}
				},
				`callsButtonSoundOutput_${this.state.soundOutputDevice}`,
			);
		}

		isFloorRequestButtonVisible()
		{
			return this.state.isGroupCall && this.state.status === 'call';
		}

		/**
		 * `reactionsSupported` is false on engines without a signaling socket (plain, legacy bitrix).
		 */
		isReactionButtonVisible()
		{
			return CallSettingsManager.reactionsInCallEnabled
				&& this.state.reactionsSupported
				&& this.state.status === 'call';
		}

		setReactionsSupported(supported)
		{
			const value = supported === true;
			if (this.state.reactionsSupported === value)
			{
				return;
			}

			const pickerWasVisible = this.state.reactionPickerVisible;
			this.setState({
				reactionsSupported: value,
				reactionPickerVisible: value && pickerWasVisible,
			}, () => {
				// The inactivity timer was stopped while the picker was open.
				if (pickerWasVisible && !this.state.reactionPickerVisible)
				{
					this.#resumePanelInactivityTimer();
				}
			});
		}

		#canAnchorReactionOnboarding()
		{
			return !this.isDestroyed
				&& this.isReactionButtonVisible()
				&& this.state.panelVisible === true
				&& !this.state.reactionPickerVisible
				&& Boolean(this.reactionButtonRef);
		}

		// Same hold as in showFinishForAllMenu(): the inactivity timer would hide the anchor under the hint.
		#holdReactionOnboardingAnchor()
		{
			if (this.isDestroyed)
			{
				return;
			}

			clearTimeout(this.inactivityTimer);
			this.inactivityTimer = null;
		}

		#releaseReactionOnboardingAnchor()
		{
			if (this.isDestroyed)
			{
				return;
			}

			this.#resumePanelInactivityTimer();
		}

		// Same rule as buttonCallback in buttonContainer(): a raised hand keeps the panel on screen.
		#resumePanelInactivityTimer()
		{
			if (this.state.floorRequestSelf)
			{
				clearTimeout(this.inactivityTimer);
				this.inactivityTimer = null;

				return;
			}

			this.state.status === 'call' && this.hideUIAfterInactivity();
		}

		toggleReactionPicker(visible = !this.state.reactionPickerVisible)
		{
			const value = visible === true && this.isReactionButtonVisible();
			if (this.state.reactionPickerVisible === value)
			{
				return;
			}

			if (value)
			{
				// The picker is anchored to the bottom panel, so the panel must not hide.
				clearTimeout(this.inactivityTimer);
				this.inactivityTimer = null;
			}

			this.setState({ reactionPickerVisible: value }, () => {
				if (!value)
				{
					this.#resumePanelInactivityTimer();
				}
			});
		}

		/**
		 * Input is already validated, throttled and deduplicated; only screen capacity and lifetime are decided here.
		 *
		 * @param {{reactionId: string, authorId: (number|string), authorName: string}} reaction
		 * @return {boolean} whether the reaction was put on screen
		 */
		showReaction(reaction)
		{
			if (this.isDestroyed || !BX.type.isPlainObject(reaction) || !BX.type.isNotEmptyString(reaction.reactionId))
			{
				return false;
			}

			this.reactionSeq += 1;
			const entry = {
				key: `reaction-${this.reactionSeq}`,
				reactionId: reaction.reactionId,
				authorId: reaction.authorId ?? 0,
				authorName: BX.type.isNotEmptyString(reaction.authorName) ? reaction.authorName : '',
			};

			if (this.visibleReactions.length >= CallSettingsManager.reactionMaxOnScreen)
			{
				// The ceiling is global, not per author: over it a reaction is queued, over the queue it is dropped.
				if (this.reactionQueue.length < CallSettingsManager.reactionMaxQueue)
				{
					this.reactionQueue.push(entry);
				}

				return false;
			}

			this.#showReactionEntry(entry);

			return true;
		}

		#showReactionEntry(entry)
		{
			this.visibleReactions.push(entry);
			this.#setReactionBadge(entry);
			this.#setSelfReactionButtonIcon(entry);

			// The fade is declarative and emits no completion event, so this timer is the only removal path.
			this.reactionPillTimers.set(entry.key, setTimeout(
				() => this.#removeReactionOnce(entry),
				CallSettingsManager.reactionFloatDurationMs + REACTION_REMOVE_FALLBACK_EXTRA_MS,
			));

			this.#pushReactionState();
		}

		#removeReactionOnce(entry)
		{
			const timer = this.reactionPillTimers.get(entry.key);
			if (timer === undefined)
			{
				return;
			}

			clearTimeout(timer);
			this.reactionPillTimers.delete(entry.key);
			this.visibleReactions = this.visibleReactions.filter((item) => item.key !== entry.key);

			if (this.isDestroyed)
			{
				return;
			}

			const next = this.reactionQueue.shift();
			if (next)
			{
				this.#showReactionEntry(next);

				return;
			}

			this.#pushReactionState();
		}

		/**
		 * One badge per author in `reactionBadges`; a newer reaction replaces the badge and its timer.
		 */
		#setReactionBadge(entry)
		{
			const authorId = entry.authorId;
			if (!authorId)
			{
				return;
			}

			clearTimeout(this.reactionBadgeTimers.get(authorId));
			this.reactionBadges = {
				...this.reactionBadges,
				[authorId]: { reactionId: entry.reactionId, ts: Date.now() },
			};
			this.reactionBadgeTimers.set(authorId, setTimeout(
				() => this.#removeReactionBadge(authorId, entry.reactionId),
				CallSettingsManager.reactionFloatDurationMs,
			));
		}

		#removeReactionBadge(authorId, reactionId)
		{
			// The id guard keeps a late timer from removing a newer badge.
			if (this.reactionBadges[authorId]?.reactionId !== reactionId)
			{
				return;
			}

			const next = { ...this.reactionBadges };
			delete next[authorId];
			this.reactionBadges = next;
			this.reactionBadgeTimers.delete(authorId);

			if (!this.isDestroyed)
			{
				this.#pushReactionState();
			}
		}

		/**
		 * Same lifetime as the video badge; a reaction from the same account on another device counts as own.
		 */
		#setSelfReactionButtonIcon(entry)
		{
			if (String(entry.authorId) !== String(this.userId))
			{
				return;
			}

			clearTimeout(this.selfReactionButtonTimer);
			this.selfReactionButtonTimer = setTimeout(
				() => this.#clearSelfReactionButtonIcon(),
				CallSettingsManager.reactionFloatDurationMs,
			);

			this.setState({ selfReactionId: entry.reactionId });
		}

		#clearSelfReactionButtonIcon()
		{
			this.selfReactionButtonTimer = null;
			if (!this.isDestroyed)
			{
				this.setState({ selfReactionId: null });
			}
		}

		#pushReactionState()
		{
			this.setState({
				reactions: [...this.visibleReactions],
				reactionBadges: this.reactionBadges,
			});
		}

		#clearReactions()
		{
			this.reactionPillTimers.forEach((timer) => clearTimeout(timer));
			this.reactionPillTimers.clear();
			this.reactionBadgeTimers.forEach((timer) => clearTimeout(timer));
			this.reactionBadgeTimers.clear();
			clearTimeout(this.selfReactionButtonTimer);
			this.selfReactionButtonTimer = null;
			this.visibleReactions = [];
			this.reactionQueue = [];
			this.reactionBadges = {};
		}

		getBottomButtonCount()
		{
			if (this.state.status === CallStatus.incoming)
			{
				return 5;
			}

			let count = 4;
			if (this.isFloorRequestButtonVisible())
			{
				count++;
			}

			if (this.isReactionButtonVisible())
			{
				count++;
			}

			return count;
		}

		isFinishForAllMenuAvailable()
		{
			return CallSettingsManager.finishForAllEnabled
				&& this.state.isGroupCall
				&& this.state.status === 'call';
		}

		handleHangupLongClick()
		{
			if (!this.isFinishForAllMenuAvailable())
			{
				return;
			}

			this.showFinishForAllMenu();
		}

		showFinishForAllMenu()
		{
			if (this.finishForAllSpotlight)
			{
				return;
			}

			if (!this.finishForAllButtonRef)
			{
				return;
			}

			// Keep the bottom panel (and thus the anchor button) mounted while the menu is open:
			// otherwise the pending inactivity timer would hide the panel and drop the Spotlight anchor.
			clearTimeout(this.inactivityTimer);
			this.inactivityTimer = null;

			const spotlight = dialogs.createSpotlight();
			this.finishForAllSpotlight = spotlight;
			spotlight.setTarget(this.finishForAllButtonRef, {
				type: 'rectangle',
				disableHideByOutsideClick: true,
			});
			spotlight.setComponent(
				new FinishForAllMenu({
					testId: 'callsMenuFinishForAll',
					onSelect: () => {
						spotlight.hide();
						this.emit(EventName.FinishForAllButtonClick);
					},
					onClose: () => {
						spotlight.hide();
					},
				}),
				{},
			);
			spotlight.setHandler((eventName) => {
				if (eventName === 'onHide')
				{
					this.finishForAllSpotlight = null;
					// Resume the inactivity auto-hide once the menu is dismissed.
					this.state.status === 'call' && this.hideUIAfterInactivity();
				}
			});
			spotlight.show();
		}

		getBottomMargin()
		{
			return this.state.panelVisible ? this.bottomPanelHeight() + 10 : getSafeArea().bottom + 11;
		}

		renderReactionPicker(bottomMargin)
		{
			if (!this.state.reactionPickerVisible || !this.isReactionButtonVisible())
			{
				return null;
			}

			return new ReactionPicker({
				bottomMargin,
				onSelect: this.onReactionPickerSelect,
			});
		}

		onReactionPickerSelect(reactionId, source)
		{
			this.toggleReactionPicker(false);
			this.emit(EventName.ReactionSelected, [reactionId, source]);
		}

		/**
		 * Reaction over a video in a 1:1 call, which has no tiles: own reaction on the self-view frame, others on the main video.
		 *
		 * Below the pills (13) and the picker (14), above the self-view frame (11).
		 *
		 * @param {number|string} authorId
		 * @param {{width: (number|string), height: (number|string)}} size - size of that video
		 * @return {?object}
		 */
		renderVideoReaction(authorId, size)
		{
			return renderCenteredReaction({
				reactionId: this.state.reactionBadges?.[authorId]?.reactionId,
				width: size.width,
				height: size.height,
				testId: `callsVideoReaction_${authorId}`,
				iconTestId: `callsVideoReactionIcon_${authorId}`,
				zIndex: 12,
			});
		}

		/**
		 * Reaction pills above the raised-hands feed. Below the picker (14) and not clickable, so a tap reaches the tile.
		 */
		renderReactions(bottomMargin)
		{
			const reactions = this.state.reactions;
			if (!reactions || reactions.length === 0)
			{
				return null;
			}

			// Pills past REACTION_FADE_DEPTH are invisible; the stack is bottom-anchored, so skipping them moves nothing.
			const visible = reactions.slice(-REACTION_FADE_DEPTH);
			const newestIndex = visible.length - 1;

			return View(
				{
					testId: 'callsReactionStack',
					clickable: false,
					style: {
						position: 'absolute',
						right: 10 + getSafeArea().right,
						bottom: bottomMargin + this.floorRequestsStackHeight(),
						zIndex: 13,
					},
				},
				...visible.map(
					(reaction, index) => this.renderReactionPill(reaction, 1 - ((newestIndex - index) * REACTION_FADE_STEP)),
				),
			);
		}

		renderReactionPill(reaction, opacity)
		{
			const icon = ReactionIcon.getIconByReactionId(reaction.reactionId);
			if (!icon)
			{
				return null;
			}

			return View(
				{
					testId: `callsReactionPill_${reaction.reactionId}_${reaction.authorId}`,
					style: {
						height: 24,
						marginTop: 10,
						flexDirection: 'row',
						borderRadius: 6,
						backgroundColor: Color.accentMainPrimary.toHex(),
						alignItems: 'center',
						opacity,
					},
				},
				ReactionIconView({
					icon,
					size: 16,
					style: { marginLeft: 6 },
					testId: `callsReactionPillIcon_${reaction.reactionId}`,
				}),
				BX.type.isNotEmptyString(reaction.authorName) && Text5({
					testId: `callsReactionPillName_${reaction.reactionId}_${reaction.authorId}`,
					style: {
						marginLeft: 4,
						marginRight: 10,
					},
					color: Color.baseWhiteFixed,
					text: reaction.authorName,
				}),
				!BX.type.isNotEmptyString(reaction.authorName) && View({ style: { width: 6 } }),
			);
		}

		/**
		 * Capped at three rows, so the reaction stack above it stays on screen.
		 */
		floorRequestsStackHeight()
		{
			return (this.state.floorRequestUsers?.length || 0) * FLOOR_REQUEST_ROW_HEIGHT;
		}

		renderFloorRequests(bottomMargin)
		{
			const floorRequests = this.state.floorRequestUsers.map((userModel, index) => {
				return this.renderFloorRequest(userModel, 1 - index * 0.2);
			});
			if (floorRequests.length === 0)
			{
				return null;
			}

			return View(
				{
					style: {
						position: 'absolute',
						right: 10 + getSafeArea().right,
						bottom: bottomMargin,
						zIndex: 12,
					},
					onClick: () => this.openFloorRequestsDrawer(),
				},
				...floorRequests,
			);
		}

		renderFloorRequest(userModel, opacity)
		{
			return View(
				{
					style: {
						height: 24,
						marginTop: 10,
						flexDirection: 'row',
						borderRadius: 6,
						backgroundColor: Color.accentMainWarning.toHex(opacity),
						alignItems: 'center',
					},
				},
				Image({
					style: {
						width: 20,
						height: 20,
						marginLeft: 6,
						// tintColor: Color.baseWhiteFixed.toHex(opacity),
						opacity: opacity,
					},
					svg: { content: Icons.floorRequest },
				}),
				Text({
					style: {
						marginLeft: 2,
						marginRight: 10,
						color: Color.baseWhiteFixed.toHex(opacity),
						fontSize: 13,
						fontWeight: 400,
					},
					text: userModel.name,
				}),
			);
		}

		renderCurrentUser(userModel, bottomMargin)
		{
			return View(
				{
					style: {
						left: 16 + getSafeArea().left,
						bottom: bottomMargin,
						...styles.centralUser,
					},
				},
				!userModel.cameraState && Image({
					style: { width: 20, height: 20 },
					svg: { content: Icons.userCameraOff },
				}),
				!userModel.microphoneState && Image({
					style: { width: 20, height: 20 },
					svg: { content: Icons.userMicOff },
				}),
				Text({
					style: styles.centralUserDescriptionName,
					text: userModel.name,
				}),
			);
		}

		getSoundDeviceName(deviceAlias)
		{
			switch (deviceAlias)
			{
				case 'receiver':
					return BX.message('MOBILE_CALL_SOUND_PHONE');
				case 'speaker':
					return BX.message('MOBILE_CALL_SOUND_SPEAKER');
				case 'bluetooth':
					return BX.message('MOBILE_CALL_SOUND_BLUETOOTH');
				case 'wired':
					return BX.message('MOBILE_CALL_SOUND_WIRED');
				case 'none':
					return BX.message('MOBILE_CALL_SOUND_NONE');
			}
		}

		getSoundDeviceIcon(deviceAlias)
		{
			switch (deviceAlias)
			{
				case 'speaker':
					return 'deviceSpeaker';
				case 'bluetooth':
					return 'deviceBlueTooth';
				case 'wired':
					return 'deviceWired';
				case 'receiver':
					return 'devicePhone';
				default:
					return 'devicePhone';
			}
		}

		getSoundDeviceTextForButton(deviceAlias)
		{
			switch (deviceAlias)
			{
				case 'speaker':
					return BX.message('MOBILE_CALL_SOUND_BUTTON_SPEAKER_MSGVER_1');
				case 'bluetooth':
					return BX.message('MOBILE_CALL_SOUND_BUTTON_BLUETOOTH_MSGVER_1');
				case 'wired':
					return BX.message('MOBILE_CALL_SOUND_BUTTON_WIRED_MSGVER_1');
				case 'receiver':
					return BX.message('MOBILE_CALL_SOUND_BUTTON_PHONE_MSGVER_1');
				default:
					return BX.message('MOBILE_CALL_SOUND_BUTTON_PHONE_MSGVER_1');
			}
		}

		getSoundDeviceSVGForButton(deviceAlias)
		{
			switch (deviceAlias)
			{
				case 'speaker':
					return Icons.buttonLoudSpeaker;
				case 'bluetooth':
					return Icons.buttonBluetooth;
				case 'wired':
					return Icons.buttonHeadphones;
				case 'receiver':
					return Icons.buttonPhoneSpeaker;
				default:
					return Icons.buttonPhoneSpeaker;
			}
		}

		showSoundOutputMenu()
		{
			let soundMenu;
			const menuItems = CallUtil.getSdkAudioManager().availableAudioDevices.map((deviceAlias) => {

				return {
					text: this.getSoundDeviceName(deviceAlias),
					iconClass: this.getSoundDeviceIcon(deviceAlias),
					selected: deviceAlias === CallUtil.getSdkAudioManager().currentDevice,
					onClick: () => {
						if (soundMenu)
						{
							soundMenu.close();
						}
						this.emit(EventName.SelectAudioDevice, [deviceAlias]);
					},
				};
			});
			menuItems.push({
				separator: true,
			});
			menuItems.push({
				text: BX.message('MOBILE_CALL_MENU_CANCEL'),
				color: GRAY_MENU_OPTION,
				onClick: () => {
					if (soundMenu)
					{
						soundMenu.close();
					}
				},
			});

			soundMenu = new CallMenu({
				items: menuItems,
				onClose: () => soundMenu.destroy(),
				onDestroy: () => soundMenu = null,
			});
			soundMenu.show();
		}

		showUserMenu(userId, parentWidget = null)
		{
			// todo: move userRegistry to controller maybe?
			const userModel = this.userRegistry.get(userId);
			if (!userModel)
			{
				return false;
			}

			// Popup over the participant row (UX frame 2) via the shared `layout/ui/context-menu`
			// primitive — replaces the former CallMenu backdrop bottomsheet. These base actions stay
			// available to every role (self-service); moderator actions are added in phase 5.
			const isPinned = this.state.pinnedUserId == userId;
			const actions = [];

			// A participant that is still being dialed has no tile to pin: the pin layout would find
			// nobody among the displayed users. Same gate as the moderator items below.
			if (isPinned || !isDialingParticipant(userModel.state))
			{
				actions.push({
					// Stable item testId is derived by the primitive: `participantMenu_CONTEXT_MENU_pin`.
					id: 'pin',
					sectionCode: 'participant-actions',
					title: isPinned ? BX.message('MOBILE_CALL_MENU_UNPIN') : BX.message('MOBILE_CALL_MENU_PIN'),
					icon: isPinned ? Icon.UNPIN : Icon.PIN,
					onClickCallback: () => {
						if (isPinned)
						{
							this.unpinUser();
						}
						else
						{
							this.pinUser(userId);
						}
					},
				});
			}

			// Moderator-only actions (P5.T2): turn off mic / camera / screensharing for this
			// participant. Visible only to an owner/moderator; "turn off screensharing" only when
			// the participant is sharing (AC-017). Each dials the P5.T1 orchestrator on the
			// controller singleton, which gates by role and forwards to the provider (P4).
			ParticipantsList.buildModeratorMenuActions(userModel).forEach((item) => {
				actions.push({
					id: item.id,
					sectionCode: item.sectionCode,
					title: item.title,
					icon: item.icon,
					onClickCallback: () => callController.turnOffParticipantStream(userId, item.mediaType),
				});
			});

			// The own row would open a private chat with oneself.
			if (!userModel.localUser)
			{
				actions.push({
					// Stable item testId: `participantMenu_CONTEXT_MENU_privateChat`.
					id: 'privateChat',
					sectionCode: 'participant-actions',
					title: BX.message('MOBILE_CALL_MENU_WRITE_TO_PRIVATE_CHAT'),
					icon: Icon.MESSAGE,
					onClickCallback: () => {
						this.emit(EventName.PrivateChatButtonClick, [userId]);
					},
				});
			}

			const userMenu = new ContextMenu({
				testId: 'participantMenu',
				params: {
					title: userModel.name,
				},
				actions,
			});

			userMenu.show(parentWidget);

			return true;
		}

		openParticipantsMenu()
		{
			const component = new ParticipantsList({
				avatarPath: Utils.isAvatarBlank(this.state.associatedEntityAvatar) ? '' : this.state.associatedEntityAvatar,
				avatarColor: this.state.associatedEntityAvatarColor,
				title: this.state.associatedEntityName,
				subtitle: BX.message(getParticipantsListSubtitleMessageKey(this.state.isVideoconf)),
				userList: this.getParticipantsForList(),
				// The "Add" button only signals intent; the controller owns the in-call
				// invite flow (opens the user selector → currentCall.inviteUsers), so bubble the
				// click up as a CallLayout event like the other participant-list actions.
				// A guest gets no callback at all, and with it no button: the selector reaches the
				// whole portal, while a guest calls the people of their own chat only.
				onAddParticipant: CallSettingsManager.isGuest
					? null
					: () => this.emit(EventName.AddParticipantButtonClick),
			});

			// ERR-005: this user may control the call (role granted by the media server), but the
			// build can't render the management surface (missing native capability). The participant
			// list stays available; the controller shows an "update the app" hint on top.
			if (CallUtil.canControlChangeSettings() && !CallSettingsManager.isCallControlSupported())
			{
				this.emit(EventName.CallControlUpdateRequired);
			}

			const bottomSheet = new BottomSheet({ component })
				.setBackgroundColor(Color.bgContentPrimary.toHex())
				.disableOnlyMediumPosition()
				.setTopPosition(100)
			;

			// The user menu is now a popup over the row (P2.T3): keep the list open and stack the
			// context-menu on top of the list widget instead of closing the sheet first.
			component.on('onUserMenuClick', (userId) => {
				this.showUserMenu(userId, this.participantsListWidget);
			});

			// Keep the open list's header (participant counter) live; drop the references once the
			// sheet is dismissed so we don't push state into an unmounted component.
			this.participantsListView = component;
			bottomSheet.open().then((widget) => {
				this.participantsListWidget = widget;
				widget.setListener((eventName) => {
					if (eventName === 'onViewRemoved')
					{
						this.participantsListView = null;
						this.participantsListWidget = null;
					}
				});
			});
			this.b = bottomSheet;
		}

		refreshParticipantsListView()
		{
			if (this.participantsListView)
			{
				this.participantsListView.setParticipants(
					this.getParticipantsForList(),
					this.state.associatedEntityName,
					BX.message(getParticipantsListSubtitleMessageKey(this.state.isVideoconf)),
				);
			}
		}

		refreshFloorRequestsListView()
		{
			if (!this.floorRequestsListView)
			{
				return;
			}

			const floorRequestUsers = this.getFloorRequestUsers();
			// Nobody is asking any more: a sheet titled "want to speak" with no rows tells nothing.
			if (floorRequestUsers.length === 0)
			{
				this.closeFloorRequestsDrawer();

				return;
			}

			this.floorRequestsListView.setFloorRequestUsers(floorRequestUsers);
		}

		toggleCopilotPopup()
		{
			AhaMoment.show({
				targetRef: this.ahaMomentButtonRef,
				testId: 'copilotAha',
				title: BX.message('MOBILE_CALL_COPILOT_TITLE_MSGVER_1'),
				description: BX.message('MOBILE_CALL_COPILOT_MESSAGE_MSGVER_1'),
				buttonText: BX.message('MOBILE_CALL_GOT_IT'),
				image: Image(
					{
						svg: {
							content: '<svg xmlns="http://www.w3.org/2000/svg" width="78" height="96" fill="none"><path fill="#B15EF5" d="M.062 12.26C.062 5.482 5.052.263 11.089.58L41.94 2.16c5.331.271 9.592 5.513 9.592 11.726v33.686c0 6.19-4.26 11.432-9.592 11.703l-30.85 1.491C5.053 61.061.063 55.82.063 49.041v-36.78Z" opacity=".9"/><path fill="#fff" fill-opacity=".18" fill-rule="evenodd" d="m41.939 2.861-30.85-1.559C5.417 1.01.747 5.934.747 12.26v36.736c0 6.349 4.67 11.251 10.343 10.98l30.85-1.468c5.013-.249 9-5.151 9-10.958V13.82c0-5.829-3.987-10.732-9-10.98v.022ZM11.089.58C5.053.263.063 5.505.063 12.26v36.781c0 6.778 4.99 12.02 11.027 11.726l30.85-1.491c5.331-.249 9.592-5.49 9.592-11.703V13.887c0-6.19-4.26-11.455-9.592-11.726L11.089.58Z" clip-rule="evenodd"/><path fill="#fff" fill-opacity=".9" fill-rule="evenodd" d="M27.015 42.919c5.879-.113 10.572-5.58 10.572-12.2 0-6.62-4.693-12.11-10.572-12.246-6.015-.135-10.959 5.332-10.959 12.2 0 6.869 4.967 12.359 10.96 12.246Zm-1.731-21.396c-.091-.293-.479-.316-.57 0l-1.07 3.299c-.32.949-.958 1.672-1.8 2.01l-2.963 1.22c-.273.114-.273.543 0 .656l2.962 1.242c.843.362 1.504 1.085 1.8 2.034l1.071 3.298a.294.294 0 0 0 .57 0l1.07-3.298c.297-.927.958-1.672 1.778-2.011l2.87-1.197c.251-.113.251-.52 0-.633l-2.87-1.22c-.82-.362-1.481-1.107-1.777-2.033l-1.071-3.299v-.068Zm6.129 9.534c-.046-.18-.274-.18-.32 0l-.614 1.898c-.183.543-.547.972-1.026 1.175l-1.663.7c-.16.068-.16.317 0 .362l1.663.7c.479.204.843.61 1.026 1.153l.615 1.875c.045.18.273.158.319 0l.615-1.898c.182-.542.547-.971 1.002-1.175l1.64-.7c.137-.068.137-.294 0-.362l-1.64-.677a1.765 1.765 0 0 1-1.002-1.153l-.615-1.875v-.023Z" clip-rule="evenodd"/><path fill="#fff" fill-opacity=".9" d="M42.121 31.442c1.003.045 1.777 1.039 1.64 2.191-1.207 9.24-8.133 16.56-16.723 16.832-8.59.27-17.954-8.54-17.954-19.792 0-11.251 8.184-20.179 17.954-19.746 5.903.262 8.635 2.282 11.62 5.603.752.813.66 2.17-.114 2.937-.774.746-1.936.61-2.711-.18-2.324-2.395-5.4-3.91-8.795-4-7.61-.203-13.898 6.688-13.898 15.409 0 8.72 6.311 15.634 13.898 15.43 7.587-.203 11.94-5.625 13.055-12.651.183-1.152 1.026-2.079 2.028-2.034Z"/><path fill="#35E961" fill-opacity=".74" d="M43.17 51.368c0-6.303 4.306-11.454 9.546-11.544l16.518-.25c4.83-.067 8.704 4.655 8.704 10.574v19.385c0 5.92-3.85 11.048-8.704 11.5l-16.518 1.514c-5.24.474-9.547-4.225-9.547-10.529v-20.65Z"/><path fill="#fff" fill-opacity=".18" fill-rule="evenodd" d="m69.234 40.253-16.518.27c-4.899.069-8.954 4.926-8.954 10.823v20.627c0 5.897 4.033 10.303 8.954 9.873l16.518-1.49c4.534-.407 8.157-5.242 8.157-10.778V50.171c0-5.535-3.623-9.986-8.157-9.918Zm-16.518-.43c-5.24.068-9.547 5.242-9.547 11.545v20.65c0 6.304 4.307 11.003 9.547 10.529l16.518-1.514c4.83-.452 8.704-5.58 8.704-11.5V50.148c0-5.919-3.85-10.64-8.704-10.573l-16.518.248Z" clip-rule="evenodd"/><path fill="#fff" fill-opacity=".9" d="M62.057 47.934c0-.7-.455-1.242-1.048-1.242-.592 0-1.048.587-1.048 1.288v1.242c0 .7.479 1.243 1.048 1.243.57 0 1.048-.61 1.048-1.31v-1.22ZM67.57 60.112c0 2.056-1.23 3.999-2.277 5.467-.365.52-.388 1.04-.41 1.514-.046 1.04-.069 1.875-3.874 2.124-3.85.27-3.919-.565-3.987-1.627-.023-.474-.068-.994-.433-1.468-1.094-1.379-2.301-3.209-2.301-5.332 0-4.496 3.03-8.247 6.721-8.405 3.691-.158 6.562 3.299 6.562 7.704v.023ZM57.364 72.244c0-.836.57-1.559 1.275-1.626l4.899-.34c.684-.044 1.23.588 1.23 1.424s-.546 1.536-1.23 1.604l-4.899.384c-.706.045-1.276-.587-1.276-1.423v-.023ZM53.764 49.493c.478-.452 1.14-.361 1.504.18l.638.95c.364.542.273 1.355-.183 1.807-.455.452-1.139.384-1.503-.158l-.638-.971c-.365-.543-.274-1.356.182-1.808ZM51.12 55.82c-.569-.159-1.184.27-1.32.97-.16.701.182 1.379.774 1.537l1.025.271c.57.158 1.162-.27 1.322-.971.16-.7-.182-1.379-.752-1.537l-1.025-.27h-.023ZM71.809 55.797c-.137-.656-.707-1.017-1.23-.814l-.958.362c-.546.203-.865.903-.706 1.559.137.655.706 1.016 1.23.813l.957-.361c.547-.204.866-.904.707-1.56ZM66.66 49.29c.341-.565.98-.678 1.435-.271.433.407.524 1.197.183 1.74l-.616.971c-.342.565-.98.678-1.435.271-.456-.407-.524-1.197-.182-1.762l.615-.972v.023Z"/></svg>',
						},
						style: {
							width: '100%',
							height: 78,
						},
						resizeMode: 'contain',
					},
				),
				closeButton: true,
				disableHideByOutsideClick: false,
				fadeInDuration: 100,
			});
		}

		openCopilotDrawer()
		{
			const getDrawerHeight = () => Math.min(
				600,
				device.screen.height - device.screen.safeArea.top - 40,
			);
			let layoutWidget = null;
			const resizeDrawer = () => {
				const height = getDrawerHeight();
				layoutWidget?.setBottomSheetParams?.({ mediumPositionHeight: height });
				layoutWidget?.setBottomSheetHeight?.(height);
			};
			const component = new CopilotDrawer({
				copilotConnected: this.state.copilotEnabled,
				onToggleCopilot: () => {
					bottomSheet?.close();

					this.emit(EventName.ToggleCopilot, [!this.state.copilotEnabled]);
				},
				onOrientationChange: resizeDrawer,
			});

			const bottomSheet = new BottomSheet({ component })
				.setBackgroundColor(Color.bgContentPrimary.toHex())
				.setMediumPositionHeight(getDrawerHeight())
			;
			bottomSheet.open().then((widget) => {
				layoutWidget = widget;
				resizeDrawer();
			});
		}

		openFloorRequestsDrawer()
		{
			const component = new FloorRequestsList({
				userList: this.getFloorRequestUsers(),
				onAllowSpeakPermission: (userId) => this.emit(EventName.AllowSpeakPermissionButtonClick, [userId]),
			});

			const bottomSheet = new BottomSheet({ component })
				.setBackgroundColor(Color.bgContentPrimary.toHex())
				.disableOnlyMediumPosition()
				.setTopPosition(100)
			;

			// Keep the open sheet in sync with the raised hands and with `permissionToSpeak`; drop the
			// references once the sheet is dismissed so we don't push state into an unmounted
			// component.
			this.floorRequestsListView = component;
			bottomSheet.open().then((widget) => {
				// The sheet was dropped while it was still opening: the last hand went down, and
				// closeFloorRequestsDrawer had no widget to close yet. Close it here — adopting the
				// widget now would leave a sheet that nothing refreshes and nothing ever closes.
				if (this.floorRequestsListView !== component)
				{
					widget?.close();

					return;
				}

				this.floorRequestsListWidget = widget;
				widget.setListener((eventName) => {
					if (eventName === 'onViewRemoved')
					{
						this.floorRequestsListView = null;
						this.floorRequestsListWidget = null;
					}
				});
			});
		}

		closeFloorRequestsDrawer()
		{
			this.floorRequestsListWidget?.close();
			this.floorRequestsListView = null;
			this.floorRequestsListWidget = null;
		}

		destroy()
		{
			this.isDestroyed = true;
			// Cancels a pending rerank flush and blocks further scheduling (a timer that outlives
			// destroy would flush against a torn-down state).
			this.#rerankWindow.destroy();
			// D10 — cancel pending promotion-hold timers so none fires against a torn-down state.
			this.#promotionHolds.forEach((timer) => clearTimeout(timer));
			this.#promotionHolds.clear();
			if (this.forceRenderTimer)
			{
				clearTimeout(this.forceRenderTimer);
				this.forceRenderTimer = null;
			}
			if (this._qosLabelCollapseTimers)
			{
				Object.keys(this._qosLabelCollapseTimers).forEach((userId) => {
					clearTimeout(this._qosLabelCollapseTimers[userId]);
				});
				this._qosLabelCollapseTimers = {};
			}
			// Cancel the deferred pin/screenshare resubscribe (RF-3): a timer that outlives destroy
			// reads this.state.displayedUsers on {} and throws.
			if (this.resubscribeTimer)
			{
				clearTimeout(this.resubscribeTimer);
				this.resubscribeTimer = null;
			}
			// Cancel pending media-only screenshare teardowns: a timer that outlives destroy would
			// touch a torn-down registry and schedule a rerank against an empty state.
			this.#screenshareTeardownTimers.forEach((timer) => clearTimeout(timer));
			this.#screenshareTeardownTimers.clear();
			// A reaction timer outliving destroy would setState on the reset state.
			this.#clearReactions();
			this.#reactionOnboarding.destroy();
			this.#cameraFlap.clear();
			this.videoStreams = null;
			this.pendingCameraState.clear();
			this.#rerankDelta.clear();
			this.participantsListView = null;
			this.state = {};

			if (this.finishForAllSpotlight)
			{
				this.finishForAllSpotlight.hide();
				this.finishForAllSpotlight = null;
			}

			this.emit(EventName.Destroy);
		}
	}

	BX.prop = {
		get(object, key, defaultValue)
		{
			return object && object.hasOwnProperty(key) ? object[key] : defaultValue;
		},
		getObject(object, key, defaultValue)
		{
			return object && BX.type.isPlainObject(object[key]) ? object[key] : defaultValue;
		},
		getElementNode(object, key, defaultValue)
		{
			return object && BX.type.isElementNode(object[key]) ? object[key] : defaultValue;
		},
		getArray(object, key, defaultValue)
		{
			return object && BX.type.isArray(object[key]) ? object[key] : defaultValue;
		},
		getFunction(object, key, defaultValue)
		{
			return object && BX.type.isFunction(object[key]) ? object[key] : defaultValue;
		},
		getNumber(object, key, defaultValue)
		{
			if (!(object && object.hasOwnProperty(key)))
			{
				return defaultValue;
			}

			let value = object[key];
			if (BX.type.isNumber(value))
			{
				return value;
			}

			value = parseFloat(value);

			return isNaN(value) ? defaultValue : value;
		},
		getInteger(object, key, defaultValue)
		{
			if (!(object && object.hasOwnProperty(key)))
			{
				return defaultValue;
			}

			let value = object[key];
			if (BX.type.isNumber(value))
			{
				return value;
			}

			value = parseInt(value, 10);

			return isNaN(value) ? defaultValue : value;
		},
		getBoolean(object, key, defaultValue)
		{
			if (!(object && object.hasOwnProperty(key)))
			{
				return defaultValue;
			}

			const value = object[key];

			return (BX.type.isBoolean(value)
					? value
					: (BX.type.isString(value) ? (value.toLowerCase() === 'true') : Boolean(value))
			);
		},
		getString(object, key, defaultValue)
		{
			if (!(object && object.hasOwnProperty(key)))
			{
				return defaultValue;
			}

			const value = object[key];

			return BX.type.isString(value) ? value : (value ? value.toString() : '');
		},
		extractDate(datetime)
		{
			if (!BX.type.isDate(datetime))
			{
				datetime = new Date();
			}

			datetime.setHours(0);
			datetime.setMinutes(0);
			datetime.setSeconds(0);
			datetime.setMilliseconds(0);

			return datetime;
		},
	};

	const blankAvatar = '/bitrix/js/im/images/blank.gif';

	function getSafeArea()
	{
		if (device.screen.safeArea)
		{
			return device.screen.safeArea;
		}

		return {
			top: 0,
			bottom: 0,
			left: 0,
			right: 0,
		};
	}

	CallLayout.Event = EventName;

	module.exports = {
		CallLayout,
		Comparators,
	};
});
