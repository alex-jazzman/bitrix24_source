import {Dom, Type} from 'main.core';
import {Menu} from 'main.popup';
import {
	UserState,
	Provider,
	BackgroundDialog,
	MediaStreamsKinds,
	Util,
	LOCAL_STREAM_QUALITY_HEIGHT,
	Hardware,
	isQoSEnabled,
} from 'call.core';
import { logPlaybackError, setSrcObject } from './tools';
import { shouldShowVideo } from './user/video-visibility';
import { describeRendererRoles, rendererRolesKey } from './user/renderer-roles';
import type {UserModel} from './user/user-registry'
import { Utils } from 'im.v2.lib.utils';
import { VideoFrameKeeper } from './video-frame-keeper.js';
import { MediaLog } from 'call.lib.media-log';

// Share of the shorter card side the emoji takes, capped on both ends for full-screen and side-list cards.
const REACTION_SIZE_RATIO = 0.38;
const REACTION_MIN_SIZE = 24;
const REACTION_MAX_SIZE = 96;
// a card that is not laid out yet reports no size of its own
const REACTION_FALLBACK_SIZE = 48;

/**
 * @param {?HTMLElement} card
 * @returns {number}
 */
function reactionSizeFor(card)
{
	const width = card ? card.offsetWidth : 0;
	const height = card ? card.offsetHeight : 0;
	if (width <= 0 || height <= 0)
	{
		return REACTION_FALLBACK_SIZE;
	}

	const side = Math.round(Math.min(width, height) * REACTION_SIZE_RATIO);

	return Math.min(REACTION_MAX_SIZE, Math.max(REACTION_MIN_SIZE, side));
}

// the duration is read back from tile.css so a card rebuilt after the flash does not replay it
const TILE_FLASH_ANIMATION_NAME = 'bx-call-reaction-tile-flash';
const TILE_FLASH_DURATION_PROPERTY = '--bx-call-reaction-tile-flash-duration';

/**
 * @returns {?number} null while the stylesheet that names the flash is not loaded
 */
function tileFlashDurationMs()
{
	const value = getComputedStyle(document.documentElement).getPropertyValue(TILE_FLASH_DURATION_PROPERTY).trim();
	const duration = Number.parseFloat(value);

	return value.endsWith('ms') && Number.isFinite(duration) ? duration : null;
}

type CallUserElements = {
	root?: HTMLElement,
	container?: HTMLElement,
	videoContainer?: HTMLElement,
	video?: HTMLVideoElement,
	audio?: HTMLAudioElement,
	screenAudio?: HTMLAudioElement,
	preview?: HTMLVideoElement,
	videoBorder?: HTMLElement,
	avatarContainer?: HTMLElement,
	avatar?: HTMLElement,
	nameContainer?: HTMLElement,
	name?: HTMLElement,
	changeNameIcon?: HTMLElement,
	changeNameContainer?: HTMLElement,
	changeNameCancel?: HTMLElement,
	changeNameInput?: HTMLInputElement,
	changeNameConfirm?: HTMLElement,
	changeNameLoader?: HTMLElement,
	introduceYourselfContainer?: HTMLElement,
	floorRequest?: HTMLElement,
	reaction?: HTMLElement,
	reactionTint?: HTMLElement,
	badNetworkIndicator?: HTMLElement,
	state?: HTMLElement,
	removeButton?: HTMLElement,
	micState?: HTMLElement,
	cameraState?: HTMLElement,
	panel?: HTMLElement,
	buttonMenu?: HTMLElement,
	remoteParticipantButtonMenu?: HTMLElement,
	buttonBackground?: HTMLElement,
	buttonPin?: HTMLElement,
	buttonUnPin?: HTMLElement,
	connectionProblem?: HTMLElement,
	statsOverlay?: HTMLElement,
	connectionQualityIcon?: HTMLElement,
	connectionQualityLabel?: HTMLElement,
}

type CallUserParams = {
	parentContainer: HTMLElement,
	userModel: UserModel,
	screenAudioElement: ?HTMLAudioElement,
	externalSpeakerManagement: ?boolean,
	audioElement: ?HTMLAudioElement,
	allowBackgroundItem: ?boolean,
	allowMaskItem: ?boolean,
	allowPinButton: ?boolean,
	screenSharingUser: ?boolean,
	audioTrack: ?MediaStreamTrack,
	screenAudioTrack: ?MediaStreamTrack,
	videoTrack: ?MediaStreamTrack,

	onClick: () => void,
	onPin: () => void,
	onTurnOffParticipantMic: () => void,
	onTurnOffParticipantCam: () => void,
	onTurnOffParticipantScreenshare: () => void,
	onUnPin: () => void,
	onUserRename: () => void,
	onUserRenameInputFocus: () => void,
	onUserRenameInputBlur: () => void,

	avatarBackground: ?string,
	alwaysShowName?: boolean;
	flipVideo: ?boolean;
	hiddenFloorRequest: ?boolean;
	hiddenRemoteParticipantButtonMenu: ?boolean;
}

export class CallUser
{
	userModel: UserModel
	elements: CallUserElements = {}
	menu: ?Menu
	remoteParticipantMenu: ?Menu
	#videoDecision = null;
	#rendererRolesKey = null;

	constructor(config: CallUserParams = {})
	{
		this._onUserFieldChangedHandler = this._onUserFieldChanged.bind(this);
		this.userModel = config.userModel;
		this.userModel.subscribe('changed', this._onUserFieldChangedHandler);
		this.parentContainer = config.parentContainer;
		this.screenSharingUser = Type.isBoolean(config.screenSharingUser) ? config.screenSharingUser : false;
		// a function is asked every time it is needed; see backgroundItemAllowed
		this.allowBackgroundItem = Type.isBoolean(config.allowBackgroundItem) || Type.isFunction(config.allowBackgroundItem)
			? config.allowBackgroundItem
			: true;
		this.allowMaskItem = Type.isBoolean(config.allowMaskItem) ? config.allowMaskItem : true;
		this._allowPinButton = Type.isBoolean(config.allowPinButton) ? config.allowPinButton : true;
		this.externalSpeakerManagement = config.externalSpeakerManagement || false;
		this._visible = true;
		this._audioTrack = config.audioTrack;
		this._screenAudioTrack = config.screenAudioTrack;
		this._audioStream = this._audioTrack ? new MediaStream([this._audioTrack]) : null;
		this._screenAudioStream = this._screenAudioTrack ? new MediaStream([this._screenAudioTrack]) : null;
		this._videoTrack = config.videoTrack;
		this._stream = this._videoTrack ? new MediaStream([this._videoTrack]) : null;
		this._videoRenderer = null;
		this._previewRenderer = null;
		this._flipVideo = config.flipVideo || false;
		this._tracksSubscriptionFailed = {};
		this._alwaysShowName = config.alwaysShowName;
		this._hiddenFloorRequest = config.hiddenFloorRequest;
		this._hiddenRemoteParticipantButtonMenu = config.hiddenRemoteParticipantButtonMenu
		this.hidden = false;
		this.videoBlurState = false;
		this.isChangingName = false;

		this._badNetworkIndicator = false;

		this.incomingVideoConstraints = {
			width: 0, height: 0
		}

		if (config.audioElement)
		{
			this.elements.audio = config.audioElement;
		}

		if (config.screenAudioElement)
		{
			this.elements.screenAudio = config.screenAudioElement;
		}

		this.callBacks = {
			onClick: Type.isFunction(config.onClick) ? config.onClick : BX.DoNothing,
			onUserRename: Type.isFunction(config.onUserRename) ? config.onUserRename : BX.DoNothing,
			onUserRenameInputFocus: Type.isFunction(config.onUserRenameInputFocus) ? config.onUserRenameInputFocus : BX.DoNothing,
			onUserRenameInputBlur: Type.isFunction(config.onUserRenameInputBlur) ? config.onUserRenameInputBlur : BX.DoNothing,
			onPin: Type.isFunction(config.onPin) ? config.onPin : BX.DoNothing,
			onUnPin: Type.isFunction(config.onUnPin) ? config.onUnPin : BX.DoNothing,
			onTurnOffParticipantMic: Type.isFunction(config.onTurnOffParticipantMic) ? config.onTurnOffParticipantMic : BX.DoNothing,
			onTurnOffParticipantCam: Type.isFunction(config.onTurnOffParticipantCam) ? config.onTurnOffParticipantCam : BX.DoNothing,
			onTurnOffParticipantScreenshare: Type.isFunction(config.onTurnOffParticipantScreenshare) ? config.onTurnOffParticipantScreenshare : BX.DoNothing,
			onAudioElementCreated: Type.isFunction(config.onAudioElementCreated) ? config.onAudioElementCreated : BX.DoNothing,
			onAudioPlay: Type.isFunction(config.onAudioPlay) ? config.onAudioPlay : BX.DoNothing,
		};
		this.checkAspectInterval = setInterval(this.checkVideoAspect.bind(this), 500);

		this.hintManager = BX.UI.Hint.createInstance({
			popupParameters: {
				targetContainer: document.body,
				className: `bx-messenger-videocall-panel-item-hotkey-hint ${this.userModel.id}`,
				bindOptions: {forceBindPosition: true}
			}
		});

		this.connectionStats = {};
		this.mediaServerId = null;
		this.connectionStatsVisible = false;

		// P4.T1: QoS chip — timer handle for the 6-second label auto-collapse in 'bad' state.
		this._qosBadCollapseTimer = null;
		// Track previous QoS state to detect transitions (e.g. bad→bad re-entry).
		this._qosPrevState = null;

		this.avatarBackground = config.avatarBackground || Util.getAvatarBackground();

		this.removeAvatarPulseTimer = null;
		this.hideUserNameTimer = null;

		if (!this.userModel.localUser)
		{
			this.videoFrameKeeper = new VideoFrameKeeper();
		}
	};

	initUserNameState()
	{
		if (this._alwaysShowName)
		{
			this.toggleStateUserName(true);
		}
	}

	get id()
	{
		return this.userModel.id
	}

	get allowPinButton()
	{
		return this._allowPinButton;
	}

	set allowPinButton(allowPinButton)
	{
		if (this._allowPinButton == allowPinButton)
		{
			return;
		}
		this._allowPinButton = allowPinButton;
		this.update()
	}

	get audioTrack()
	{
		return this._audioTrack;
	}

	set audioTrack(audioTrack: ?MediaStreamTrack)
	{
		if (this._audioTrack === audioTrack)
		{
			return;
		}
		this._audioTrack = audioTrack;

		this._audioStream = this._audioTrack ? new MediaStream([this._audioTrack]) : null;
		this.playAudio()
	}

	get audioStream()
	{
		return this._audioStream;
	}

	get screenAudioTrack()
	{
		return this._screenAudioTrack;
	}

	set screenAudioTrack(screenAudioTrack: ?MediaStreamTrack)
	{
		if (this._screenAudioTrack === screenAudioTrack)
		{
			return;
		}
		this._screenAudioTrack = screenAudioTrack;
		this._screenAudioStream = this._screenAudioTrack ? new MediaStream([this._screenAudioTrack]) : null;
		this.playScreenAudio()
	}

	get screenAudioStream()
	{
		return this._screenAudioStream;
	}

	get flipVideo()
	{
		return this._flipVideo;
	}

	set flipVideo(flipVideo)
	{
		this._flipVideo = flipVideo;
		this.update()
	}

	get stream(): ?MediaStream
	{
		return this._stream;
	}

	get visible()
	{
		return this._visible;
	}

	set visible(visible)
	{
		if (this._visible !== visible)
		{
			this._visible = visible;
			this.update();
			this.updateRendererState();
		}
	}

	get videoRenderer()
	{
		return this._videoRenderer;
	}

	set videoRenderer(videoRenderer)
	{
		// we should to reset old video track after switching from a plain call
		// in order to properly check the camera video in hasCameraVideo
		if (this._videoTrack)
		{
			this._videoTrack = null;
		}

		if (this._badNetworkIndicator && (!isQoSEnabled() || !this._qosState))
		{
			// Voximplant calls logic with support of streams disabling.
			// Skip this path only once a real QoS state drives the antenna; transports
			// that never emit QoSState (Voximplant, legacy plain P2P) keep the legacy
			// hide-video-on-bad-network behaviour instead of re-showing the stream.
			if (videoRenderer.stream)
			{
				this._tempVideoRenderer = videoRenderer;
				this._videoRenderer = null;
			}
			else
			{
				this._tempVideoRenderer = this._videoRenderer = null;
			}
		}
		else
		{
			// Bitrix calls logic with support of preview
			this._tempVideoRenderer = null;
			const currentVideoRendererKind = this._videoRenderer?.kind;
			const newVideoRendererKind = videoRenderer?.kind;

			if (videoRenderer?.stream)
			{
				if (newVideoRendererKind === 'sharing' && currentVideoRendererKind === 'video')
				{
					this._previewRenderer = this._videoRenderer;
					this._videoRenderer = videoRenderer;
				}
				else if (newVideoRendererKind === 'video' && currentVideoRendererKind === 'sharing')
				{
					this._previewRenderer = videoRenderer;
				}
				else
				{
					this._videoRenderer = videoRenderer;
				}
			}
			else
			{
				if (newVideoRendererKind === 'sharing')
				{
					if (currentVideoRendererKind === 'sharing')
					{
						this._videoRenderer = this._previewRenderer;
					}
					this._previewRenderer = null;
					delete this.connectionStats[MediaStreamsKinds.Screen];
				}
				else if (newVideoRendererKind === 'video')
				{
					if (currentVideoRendererKind === 'sharing')
					{
						this._previewRenderer = null;
					}
					else
					{
						this._videoRenderer = null;
					}
					delete this.connectionStats[MediaStreamsKinds.Camera];
				}
				this.showConnectionStats();
			}
		}

		this.#logRendererRoles();
		this.update();
		this.updateRendererState();
	}

	// A screen squeezed into the round preview is a complaint the card alone cannot take apart:
	// the kinds it was given look correct even when the media behind them is crossed. So every
	// change of the roles goes to the call log together with the media that took them.
	#logRendererRoles()
	{
		const roles = describeRendererRoles({
			videoRenderer: this.videoRenderer,
			previewRenderer: this.previewRenderer,
		});
		const key = rendererRolesKey(roles);
		const previousKey = this.#rendererRolesKey;

		this.#rendererRolesKey = key;

		if (previousKey === key)
		{
			return;
		}

		Util.sendLog({
			description: 'video renderer roles changed',
			userModelId: this.userModel?.id,
			screenSharingUser: this.screenSharingUser,
			main: roles.main,
			preview: roles.preview,
		});
	}

	get previewRenderer()
	{
		return this._previewRenderer;
	}

	get videoTrack()
	{
		return this._videoTrack;
	}

	set videoTrack(videoTrack: MediaStreamTrack)
	{
		if (this._videoTrack === videoTrack)
		{
			return;
		}
		this._videoTrack = videoTrack;
		if (this._videoTrack && this._stream)
		{
			this._stream.removeTrack(this._stream.getVideoTracks()[0]);
			this._stream.addTrack(this._videoTrack);
		}
		else
		{
			this._stream = this._videoTrack ? new MediaStream([this._videoTrack]) : null;
		}

		this.update();
	}

	set badNetworkIndicator(badNetworkIndicator)
	{
		if (this._badNetworkIndicator === badNetworkIndicator)
		{
			return;
		}

		this._badNetworkIndicator = badNetworkIndicator;

		// When QoS drives this participant, quality is shown via the antenna independently
		// of camera/video state, so we do not hide the video renderer here. Keep the original
		// "hide video on bad network" logic when QoS is off OR when this participant has no
		// QoS state at all (e.g. Voximplant calls emit only badNetworkIndicator, never QoSState,
		// so the flag alone must not regress their behaviour).
		if (!isQoSEnabled() || !this._qosState)
		{
			if (this._badNetworkIndicator)
			{
				if (this._videoRenderer)
				{
					this._tempVideoRenderer = this._videoRenderer;
					this._videoRenderer = null;
				}
			}
			else
			{
				if (this._tempVideoRenderer)
				{
					this._videoRenderer = this._tempVideoRenderer;
					this._tempVideoRenderer = null;
				}
			}
		}

		this.#logRendererRoles();
		this.update();
	}

	set hasConnectionProblem(hasConnectionProblem)
	{
		this._hasConnectionProblem = hasConnectionProblem;
		if (this._hasConnectionProblem)
		{
			this.elements.connectionProblem.classList.add('connection-problem-visible');
		}
		else {
			this.elements.connectionProblem.classList.remove('connection-problem-visible');
		}
	}

	set connectionQuality(connectionQuality)
	{
		this._connectionQuality = connectionQuality;

		// Once a QoS state has arrived it drives the icon (via the qosState setter), so
		// skip the scalar mapping. Transports that never emit QoSState (legacy plain P2P)
		// keep the existing scalar-quality fallback instead of a stuck neutral antenna.
		if (isQoSEnabled() && this._qosState)
		{
			return;
		}

		const connectionQualityIcons = {
			excellent: '--excellent-quality-icon',
			good: '--good-quality-icon',
			poor: '--poor-quality-icon',
			bad: '--bad-quality-icon',
		}

		if (this._connectionQuality !== undefined && this.elements.connectionQualityIcon)
		{
			let resultIcon = connectionQualityIcons.bad;

			if (this._connectionQuality >= 4)
			{
				resultIcon = connectionQualityIcons.excellent;
			}

			if (this._connectionQuality >= 3 && this._connectionQuality < 4)
			{
				resultIcon = connectionQualityIcons.good;
			}

			if (this._connectionQuality >= 2 && this._connectionQuality < 3)
			{
				resultIcon = connectionQualityIcons.poor;
			}

			if (this._connectionQuality < 2)
			{
				resultIcon = connectionQualityIcons.bad;
			}

			this.elements.connectionQualityIcon.style.setProperty('--connection-quality-icon', `var(${resultIcon})`);
		}
	}

	// Sets QoS state chip on the antenna widget (QoS feature, Phase 2+).
	// Accepts { state: 'neutral'|'medium'|'bad', reason, source } or null to clear.
	// States:
	//   neutral — solid white antenna, no background, no label.
	//   medium  — yellow antenna (accent-main-warning), no background, no label.
	//   bad     — pill chip: semi-transparent dark background + red antenna + text label
	//             that auto-collapses after 6 s (class 'qos-collapsed' hides the label).
	// Note: subscription gating for remote participants is enforced upstream in call_api.js;
	// this setter does not enforce that itself.
	set qosState(qos)
	{
		if (!isQoSEnabled())
		{
			return;
		}

		const state  = qos?.state || 'neutral';
		const reason = qos?.reason || 'none';
		const source = qos?.source || 'server';

		// Skip redundant DOM/ARIA writes when the normalized state has not changed: the local
		// user receives a QoSState on every stats tick, so identical repeats are common and each
		// would otherwise rewrite style/classList/label/aria for every tile in a large call.
		const cur = this._qosState;
		if (cur
			&& (cur.state || 'neutral') === state
			&& (cur.reason || 'none') === reason
			&& (cur.source || 'server') === source)
		{
			return;
		}

		const prevState = this._qosPrevState;
		this._qosState  = qos;
		this._qosPrevState = state;

		const icon  = this.elements.connectionQualityIcon;
		const label = this.elements.connectionQualityLabel;

		if (!icon)
		{
			return;
		}

		// --- Icon visual: drive via CSS icon variable (one SVG file per state). ---
		// neutral → white antenna  (qos-neutral.svg,  #ffffff)
		// medium  → yellow antenna (qos-warning.svg,  accent-main-warning) — PRD colour
		// bad     → red antenna    (qos-critical.svg, #f2473d)
		const qosIcons = {
			neutral: '--qos-neutral-icon',
			medium:  '--qos-warning-icon', // yellow antenna
			bad:     '--qos-critical-icon', // red antenna
		};
		const iconVar = qosIcons[state] || qosIcons.neutral;
		icon.style.setProperty('--connection-quality-icon', `var(${iconVar})`);

		// --- State classes on the icon element for CSS chip styling. ---
		// NOTE: 'qos-collapsed' is managed explicitly below (NOT cleared on every tick),
		// otherwise the local user's per-tick 'bad' updates would keep re-expanding the chip.
		icon.classList.remove('qos-state-neutral', 'qos-state-medium', 'qos-state-bad');
		icon.classList.add(`qos-state-${state}`);

		// --- Chip label + 6-second auto-collapse. ---
		// The timer starts ONLY on the transition INTO 'bad' (prevState !== 'bad').
		// Repeated 'bad' updates (the local user gets one every stats tick) must NOT restart
		// the timer or re-expand the chip — otherwise the label never collapses on own video.
		if (state === 'bad')
		{
			if (prevState !== 'bad')
			{
				// Entering 'bad': show the generic label, expand the chip, (re)start the 6s timer.
				icon.classList.remove('qos-collapsed');
				if (label)
				{
					label.textContent = this._getQoSChipLabel();
					label.classList.remove('qos-label-hidden');
				}

				if (this._qosBadCollapseTimer)
				{
					clearTimeout(this._qosBadCollapseTimer);
				}
				this._qosBadCollapseTimer = setTimeout(() => {
					this._qosBadCollapseTimer = null;
					// Collapse: drop the pill background AND hide the label (CSS .qos-collapsed),
					// leaving only the bare red antenna.
					icon.classList.add('qos-collapsed');
					if (label)
					{
						label.classList.add('qos-label-hidden');
					}
				}, 6000);
			}
			// Staying 'bad': intentionally a no-op (preserve running timer / collapsed state).
		}
		else
		{
			// Leaving 'bad': cancel the timer and reset collapse + label.
			if (this._qosBadCollapseTimer)
			{
				clearTimeout(this._qosBadCollapseTimer);
				this._qosBadCollapseTimer = null;
			}
			icon.classList.remove('qos-collapsed');
			if (label)
			{
				label.textContent = '';
				label.classList.add('qos-label-hidden');
			}
		}

		// A11y: keep the accessible name in sync with the visual state/reason so screen
		// reader users perceive the quality change (WCAG 4.1.2).
		icon.setAttribute('aria-label', this._getQoSAriaLabel());
	}

	/**
	 * Builds the accessible name for the QoS quality icon-button.
	 * Combines the quality state with the human-readable reason so the icon is
	 * meaningful when announced by a screen reader.
	 *
	 * @returns {string}
	 */
	_getQoSAriaLabel(): string
	{
		const baseLabel = BX.message('CALL_QOS_ICON_LABEL') || BX.message('IM_M_CALL_CONNECTION_QUALITY_HINT') || '';
		const state = this._qosState?.state;

		if (!state || state === 'neutral')
		{
			return baseLabel;
		}

		const reasonText = this._getQoSReasonText(this._qosState?.reason || '', state);

		return reasonText ? `${baseLabel}: ${reasonText}` : baseLabel;
	}

	/**
	 * Returns the text displayed inside the QoS chip label for the 'bad' state.
	 * Uses the reason-specific string when available; falls back to the generic
	 * "Poor connection" key when reason is 'none', empty, or unknown.
	 *
	 * @param {string} reason - Reason code: 'none'|'network'|'loss'|'cpu'|'bandwidth'.
	 * @returns {string}
	 */
	_getQoSChipLabel(): string
	{
		// Per design: a single generic phrase for all bad-connection reasons (for now).
		return BX.message('CALL_QOS_CHIP_BAD') || '';
	}

	/**
	 * Toggles the connection-stats debug overlay. Shared by the mouse click handler
	 * and the keyboard (Enter/Space) handler on the quality icon-button so both
	 * interaction modes behave identically.
	 */
	_toggleConnectionStatsOverlay(): void
	{
		this.connectionStatsVisible = !this.connectionStatsVisible;
		if (this.connectionStatsVisible)
		{
			this.showConnectionStats();
			this.elements.statsOverlay.classList.add('stats-overlay-visble');
		}
		else
		{
			this.elements.statsOverlay.classList.remove('stats-overlay-visble');
		}
	}

	/**
	 * Returns a human-readable localized text for the given QoS reason code.
	 * Maps reason string codes from the backend DTO-01 enum to BX.message keys.
	 * Falls back to the state label (medium/bad) when reason is unknown or 'none'.
	 *
	 * @param {string} reason - Reason code from QoS state: 'none'|'network'|'loss'|'cpu'|'bandwidth'.
	 * @param {string} state  - QoS state: 'medium' | 'bad'.
	 * @returns {string}
	 */
	_getQoSReasonText(reason: string, state: string): string
	{
		// Mapping of DTO-01 reason codes to localisation keys.
		const reasonKeyMap = {
			network:   'CALL_QOS_REASON_NETWORK',
			loss:      'CALL_QOS_REASON_LOSS',
			cpu:       'CALL_QOS_REASON_CPU',
			bandwidth: 'CALL_QOS_REASON_BANDWIDTH',
			// 'none' intentionally omitted — falls through to state label below.
		};

		if (reason && reasonKeyMap[reason])
		{
			return BX.message(reasonKeyMap[reason]) || reason;
		}

		// Fallback to state label.
		const stateKey = state === 'bad' ? 'CALL_QOS_STATE_BAD' : 'CALL_QOS_STATE_MEDIUM';
		return BX.message(stateKey) || state;
	}

	set audioElement(audioElement)
	{
		this.elements.audio = audioElement;
	}

	set screenAudioElement(screenAudioElement)
	{
		this.elements.screenAudio = screenAudioElement;
	}

	isVisibleMediaStateIcon(isActive)
	{
		return !isActive && this.userModel.state === UserState.Connected;
	};

	isVisibleCameraStateIcon()
	{
		return this.isVisibleMediaStateIcon(this.userModel.cameraState);
	};

	isVisibleMicStateIcon()
	{
		return this.isVisibleMediaStateIcon(this.userModel.microphoneState);
	};

	showStats(stats, mediaServerId)
	{
		this.connectionStats = stats;
		this.mediaServerId = mediaServerId;
		if (this.elements.statsOverlay && this.connectionStatsVisible)
		{
			this.showConnectionStats();
		}
	}

	showTrackSubscriptionFailed(track)
	{
		this._tracksSubscriptionFailed[track.sid] = track;
	}

	_formatFailedSubscribtionTracks()
	{
		let result = '';

		for (let track in this._tracksSubscriptionFailed)
		{
			result += (this._tracksSubscriptionFailed[track].source + ` ` + track + `\n`);
		}

		return result;
	}

	render()
	{
		if (this.elements.root)
		{
			return this.elements.root;
		}
		this.elements.root = Dom.create('div', {
			props: {className: 'bx-messenger-videocall-user'},
			dataset: {userId: this.userModel.id, order: this.userModel.order, testid: `call-participant-${this.userModel.id}`},
			children: [
				this.elements.videoBorder = Dom.create('div', {
					props: {
						className: 'bx-messenger-videocall-user-border',
					},
				}),
				this.elements.container = Dom.create('div', {
					props: {className: 'bx-messenger-videocall-user-inner'},
					children: [
						this.elements.avatarContainer = Dom.create('div', {
							props: {className: 'bx-messenger-videocall-user-avatar-border'},
							dataset: {testid: 'call-participant-avatar'},
							children: [
								this.elements.avatar = Dom.create('div', {
									props: {className: 'bx-messenger-videocall-user-avatar'},
									text: ''
								}),
								Dom.create('div', {
									props: {className: 'bx-messenger-videocall-user-avatar-overlay-border'}
								}),
								Dom.create('div', {
									props: {className: 'bx-messenger-videocall-user-avatar-pulse-element', style: 'animation-delay: -2s;'}
								}),
								Dom.create('div', {
									props: {className: 'bx-messenger-videocall-user-avatar-pulse-element', style: 'animation-delay: -1.5s;'}
								}),
								Dom.create('div', {
									props: {className: 'bx-messenger-videocall-user-avatar-pulse-element', style: 'animation-delay: -1s;'}
								}),
								Dom.create('div', {
									props: {className: 'bx-messenger-videocall-user-avatar-pulse-element', style: 'animation-delay: -0.5s;'}
								}),
							]
						}),
						this.elements.panel = Dom.create('div', {
							props: {className: 'bx-messenger-videocall-user-panel'}
						}),
						this.elements.state = Dom.create('div', {
							props: {className: 'bx-messenger-videocall-user-status-text'},
							text: this.getStateMessage(this.userModel.state)
						}),
						Dom.create('div', {
							props: { className: 'bx-messenger-videocall-user-bottom-gradient' },
						}),
						this.elements.userBottomContainer = Dom.create('div', {
							props: {className: 'bx-messenger-videocall-user-bottom'},
							children: [
								this.elements.nameContainer = Dom.create('div', {
									props: {className: 'bx-messenger-videocall-user-name-container' + ((this.userModel.allowRename && !this.userModel.wasRenamed) ? ' hidden' : '')},
									children: [
										this.elements.name = Dom.create('span', {
											props: {className: 'bx-messenger-videocall-user-name', title: (this.screenSharingUser ? BX.message('IM_CALL_USERS_SCREEN').replace('#NAME#', this.userModel.name) : this.userModel.name)},
											dataset: {testid: 'call-participant-name'},
											text: (this.screenSharingUser ? BX.message('IM_CALL_USERS_SCREEN').replace('#NAME#', this.userModel.name) : this.userModel.name),
										}),
										this.elements.changeNameIcon = Dom.create('div', {
											props: {className: 'bx-messenger-videocall-user-name-icon bx-messenger-videocall-user-change-name-icon hidden'},
										})],
									events: {
										click: this.toggleNameInput.bind(this)
									}
								}),
								this.elements.changeNameContainer = Dom.create('div', {
									props: {className: 'bx-messenger-videocall-user-change-name-container hidden'},
									children: [
										this.elements.changeNameCancel = Dom.create('div', {
											props: {className: 'bx-messenger-videocall-user-change-name-cancel'},
											dataset: { testid: 'call-participant-name-cancel' },
											events: {
												click: this.toggleNameInput.bind(this)
											}
										}),
										this.elements.changeNameInput = Dom.create('input', {
											props: {
												className: 'bx-messenger-videocall-user-change-name-input'
											},
											dataset: { testid: 'call-participant-name-input' },
											attrs: {
												type: 'text', value: this.userModel.name, placeholder: BX.message('IM_CALL_GUEST_INPUT_NAME')
											}, events: {
												keydown: this.onNameInputKeyDown.bind(this),
												focus: this.callBacks.onUserRenameInputFocus,
												blur: this.callBacks.onUserRenameInputBlur,
												click: function(event) {
													event.stopPropagation();
												},
											}
										}),
										this.elements.changeNameConfirm = Dom.create('div', {
											props: {className: 'bx-messenger-videocall-user-change-name-confirm'},
											dataset: { testid: 'call-participant-name-confirm' },
											events: {
												click: this.changeName.bind(this)
											}
										}),
										this.elements.changeNameLoader = Dom.create('div', {
											props: {className: 'bx-messenger-videocall-user-change-name-loader hidden'},
											children: [
												Dom.create('div', {
													props: {className: 'bx-messenger-videocall-user-change-name-loader-icon'}
												})
											]
										})
									]
								}),
								this.elements.introduceYourselfContainer = Dom.create('div', {
									props: {className: 'bx-messenger-videocall-user-introduce-yourself-container' + (!this.userModel.allowRename || this.userModel.wasRenamed ? ' hidden' : '')},
									dataset: { testid: 'call-participant-introduce-hint' },
									children: [
										Dom.create('div', {
											props: {className: 'bx-messenger-videocall-user-introduce-yourself-text'},
											text: BX.message('IM_CALL_GUEST_INTRODUCE_YOURSELF'),
										})
									],
									events: {
										click: this.toggleNameInput.bind(this)
									}
								}),
							]
						}),
						this.elements.floorRequest = Dom.create('div', {
							props: {className: 'bx-messenger-videocall-user-floor-request bx-messenger-videocall-floor-request-icon'}
						}),
						this.elements.statsOverlay = Dom.create('div', {
							props: {className: 'bx-messenger-videocall-user-stats-overlay'},
							attrs: isQoSEnabled() ? {'data-testid': 'call-qos-debug'} : {},
						})
					]
				}),
			],
			style: {
				order: this.userModel.order
			},
			events: {
				click: function (e)
				{
					e.stopPropagation();
					this.callBacks.onClick({
						userId: this.id
					});
				}.bind(this)
			}
		});

		if (this.userModel.talking)
		{
			this.updateAvatarPulseState()
		}

		this.elements.debugPanel = Dom.create('div', {
			props: {className: 'bx-messenger-videocall-user-debug-panel'},
			children: [
				Dom.create('div', {
					props: {
						// A11y (QoS feature): mark the wrapper so CSS can keep the keyboard
						// focus ring of the inner icon-button from being clipped (overflow).
						// In QoS mode the wrapper also acts as the chip container.
						className: 'bx-messenger-videocall-user-debug-panel-button connection-stats'
							+ (isQoSEnabled() ? ' qos-quality-button' : '')
					},
					children: [
						this.elements.connectionQualityIcon = Dom.create('div', {
							props: {
								className: 'bx-messenger-videocall-user-debug-panel-button-icon connection-quality-icon',
								title: isQoSEnabled() ? '' : BX.message('IM_M_CALL_CONNECTION_QUALITY_HINT'),
							},
							// A11y (QoS feature): make the quality icon a real, keyboard-operable button.
							// role/tabindex are added only under QoS so the legacy icon stays untouched.
							attrs: isQoSEnabled()
								? {
									role: 'button',
									tabindex: '0',
									'aria-haspopup': 'true',
									'aria-label': this._getQoSAriaLabel(),
									'data-testid': 'call-qos-antenna',
								}
								: {},
							events: {
								// A11y: activate via Enter/Space to toggle the debug stats overlay.
								// Hover-hint (QoS Phase 2) has been replaced by the inline chip; no
								// mouseover/mouseout handlers are needed anymore.
								keydown: (e) => {
									if (!isQoSEnabled())
									{
										return;
									}

									if (e.key === 'Enter' || e.key === ' ' || e.key === 'Spacebar')
									{
										e.preventDefault();
										e.stopPropagation();
										this._toggleConnectionStatsOverlay();
									}
								},
							},
							children: isQoSEnabled()
								? [
									this.elements.connectionQualityLabel = Dom.create('span', {
										props: {
											className: 'connection-quality-label qos-label-hidden',
										},
										attrs: {
											'aria-hidden': 'true', // label is redundant for AT; aria-label on icon covers it
										},
									}),
								]
								: [],
						}),
					],
					events: {
						click: e => {
							e.stopPropagation();
							this._toggleConnectionStatsOverlay();
						}
					}
				}),
				this.elements.connectionProblem = Dom.create('div', {
					props: {
						className: 'bx-messenger-videocall-user-debug-panel-button connection-problem'
					},
					children: [
						Dom.create('div', {
							props: {
								className: 'bx-messenger-videocall-user-debug-panel-button-icon connection-problem-icon'
							},
							events: {
								mouseover: (e) =>
								{
									this.hintManager.show(e.currentTarget, BX.message('IM_M_CALL_POOR_CONNECTION_WITH_USER'));
								},
								mouseout: (e) =>
								{
									this.hintManager.hide();
								}
							}
						}),
					]
				})
			]
		});

		// In QoS mode set the default 'neutral' chip state until real data arrives (ERR-001/AC-017).
		// Without QoS the CSS default (excellent quality icon) is preserved unchanged.
		if (isQoSEnabled() && this.elements.connectionQualityIcon)
		{
			if (this._qosState)
			{
				// A real QoS state arrived before this tile had a DOM icon (lazily rendered
				// participant in a large call): the value was stored but never painted.
				// Paint it now the icon exists. Clear the dedup guard first so the setter
				// does not skip it as an unchanged repeat and leave the antenna neutral.
				const storedQos = this._qosState;
				this._qosState = null;
				this._qosPrevState = null;
				this.qosState = storedQos;
			}
			else
			{
				this.elements.connectionQualityIcon.style.setProperty('--connection-quality-icon', 'var(--qos-neutral-icon)');
				this.elements.connectionQualityIcon.classList.add('qos-state-neutral');
			}
		}

		if (this.userModel.localUser)
		{
			this.elements.root.classList.add('bx-messenger-videocall-user-self');
		}

		if (this.userModel.avatar !== '')
		{
			this.elements.root.style.setProperty('--avatar', `url('${this.userModel.avatar}')`);
			this.elements.avatar.innerText = '';
			this.elements.root.style.removeProperty('--avatar-background');
		}
		else
		{
			this.elements.root.style.removeProperty('--avatar');
			this.elements.root.style.setProperty('--avatar-background', this.avatarBackground);
			this.elements.avatar.innerText = this.getAvatarInnerText();
		}

		this.elements.videoContainer = Dom.create('div', {
			props: {
				className: 'bx-messenger-videocall-video-container',
			},
			children: [
				this.elements.video = Dom.create('video', {
					props: {
						className: 'bx-messenger-videocall-video', volume: 0, autoplay: true
					},
					dataset: {testid: 'call-participant-video'},
					attrs: {
						playsinline: true, muted: true
					}
				}),
				Dom.create('div', {
					props: {
						className: 'bx-messenger-videocall-preview',
					},
					children: [
						Dom.create('div', {
							props: {
								className: 'bx-messenger-videocall-preview-container',
							},
							children: [
								this.elements.preview = Dom.create('video', {
									props: {
										className: 'bx-messenger-videocall-preview-video', volume: 0, autoplay: true,
									},
									dataset: { testid: 'call-participant-preview-video' },
									attrs: {
										playsinline: true, muted: true
									}
								})
							]
						})
					]
				}),
			]
		});
		this.elements.container.appendChild(this.elements.videoContainer);

		if (this.videoFrameKeeper)
		{
			this.videoFrameKeeper.attach(this.elements.video, {
				captureInterval: 10000,
			});
		}

		if (this.stream && this.stream.active)
		{
			this.elements.video.srcObject = this.stream;
		}

		if (this.flipVideo)
		{
			this.elements.video.classList.add('bx-messenger-videocall-video-flipped');
		}
		if (this.userModel.screenState)
		{
			this.elements.video.classList.add('bx-messenger-videocall-video-contain');
		}

		if (this.isVisibleCameraStateIcon() && this.isVisibleMicStateIcon())
		{
			this.elements.nameContainer.classList.add('extra-padding');
		}

		//this.elements.nameContainer.appendChild(this.elements.micState);

		// todo: show button only if user have the permission to remove user
		/*this.elements.removeButton = Dom.create('div', {
			props: {className: 'bx-messenger-videocall-user-close'}
		});

		this.elements.container.appendChild(this.elements.removeButton);*/

		this.elements.buttonBackground = Dom.create('div', {
			props: {
				className: 'bx-messenger-videocall-user-panel-button'
			},
			children: [
				Dom.create('div', {
					props: {
						className: 'bx-messenger-videocall-user-panel-button-icon background'
					}
				}),
				Dom.create('div', {
					props: {
						className: 'bx-messenger-videocall-user-panel-button-text'
					},
					text: BX.message('IM_CALL_CHANGE_BACKGROUND')
				})
			],
			events: {
				click: e => {
					e.stopPropagation();
					BackgroundDialog.open();
				}
			}
		});
		this.elements.buttonMenu = Dom.create('div', {
			props: {
				className: 'bx-messenger-videocall-user-panel-button'
			},
			children: [
				Dom.create('div', {
					props: {
						className: 'bx-messenger-videocall-user-panel-button-icon menu'
					}
				}),
			],
			events: {
				click: e => {
					e.stopPropagation();
					this.showMenu();
				}
			}
		});

		if (!this._hiddenRemoteParticipantButtonMenu)
		{
			this.elements.remoteParticipantButtonMenu = Dom.create('div', {
				props: {
					className: 'bx-messenger-videocall-user-panel-button'
				},
				children: [
					Dom.create('div', {
						props: {
							className: 'bx-messenger-videocall-user-panel-button-icon menu'
						}
					}),
				],
				events: {
					click: e => {
						e.stopPropagation();
						this.showRemoteParticipantMenu();
					}
				}
			});
		}

		this.elements.buttonPin = Dom.create('div', {
			props: {
				className: 'bx-messenger-videocall-user-panel-button'
			},
			children: [
				Dom.create('div', {
					props: {
						className: 'bx-messenger-videocall-user-panel-button-icon pin'
					}
				}),
				Dom.create('div', {
					props: {
						className: 'bx-messenger-videocall-user-panel-button-text'
					}, text: BX.message('IM_CALL_PIN')
				})
			],
			events: {
				click: (e) =>
				{
					e.stopPropagation();
					this.callBacks.onPin({userId: this.userModel.id});
				}
			}
		});
		this.elements.buttonUnPin = Dom.create('div', {
			props: {
				className: 'bx-messenger-videocall-user-panel-button'
			},
			children: [
				Dom.create('div', {
					props: {
						className: 'bx-messenger-videocall-user-panel-button-icon unpin'
					}
				}),
				Dom.create('div', {
					props: {
						className: 'bx-messenger-videocall-user-panel-button-text'
					},
					text: BX.message('IM_CALL_UNPIN')
				})
			],
			events: {
				click:  (e) =>
				{
					e.stopPropagation();
					this.callBacks.onUnPin();
				}
			}
		});

		this.elements.userBottomContainer.appendChild(
			Dom.create('div', {
				props: {className: 'bx-messenger-videocall-user-device-state-container'},
				children: [
					this.elements.micState = Dom.create('div', {
						props: {
							className: `bx-messenger-videocall-user-name-icon bx-messenger-videocall-user-device-state mic${
							this.isVisibleMicStateIcon() ? '' : ' hidden'}`,
						},
					}),
					this.elements.cameraState = Dom.create('div', {
						props: {
							className: `bx-messenger-videocall-user-name-icon bx-messenger-videocall-user-device-state camera${
							this.isVisibleCameraStateIcon() ? '' : ' hidden'}`,
						},
						dataset: {testid: 'call-participant-camera-state'},
					}),
				],
			}),
		);

		this.updatePanelDeferred();
		this.updateReactionState();
		return this.elements.root;
	};

	showConnectionStats()
	{
		if (!this.elements.statsOverlay)
		{
			return;
		}

		let statsString = '';

		const cameraStats = this.connectionStats?.[MediaStreamsKinds.Camera];
		const screenStats = this.connectionStats?.[MediaStreamsKinds.Screen];
		const audioStats = this.connectionStats?.[MediaStreamsKinds.Microphone];

		const failedTracksResult = this._formatFailedSubscribtionTracks();

		if (failedTracksResult)
		{
			statsString += 'Failed subscribe to:\n';
			statsString += failedTracksResult;
		}

		if (this.mediaServerId)
		{
			statsString += `Media server: #${this.mediaServerId}\n\n`;
		}
		if (cameraStats || !screenStats)
		{
			statsString += 'Video stats:\n';
			statsString += this._formatVideoStats(cameraStats);
		}

		if (screenStats)
		{
			statsString += '\n\nScreen share stats:\n';
			statsString += this._formatVideoStats(screenStats);
		}

		if (audioStats)
		{
			statsString += '\n\nAudio stats:\n';
			statsString += `Bitrate: ${audioStats?.bitrate || 0}\n`;
			statsString += `PacketsLost: ${audioStats?.packetsLostExtended || 0}\n`;
			statsString += `Codec: ${audioStats?.codecName || '-'}`;
		}

		// P4.T3: append QoS debug section when feature flag is enabled.
		if (isQoSEnabled() && this._qosState !== undefined)
		{
			statsString += '\n\n--- QoS ---\n';
			const qos = this._qosState;
			if (qos)
			{
				statsString += `State: ${qos.state || 'neutral'}\n`;
				statsString += `Reason: ${qos.reason || '-'}\n`;
				statsString += `Source: ${qos.source || '-'}`;
			}
			else
			{
				statsString += 'State: neutral\nReason: -\nSource: -';
			}
		}

		this.elements.statsOverlay.innerText = statsString;
	}

	setIncomingVideoConstraints(width, height)
	{
		this.incomingVideoConstraints.width = typeof (width) === 'undefined' ? this.incomingVideoConstraints.width : width;
		this.incomingVideoConstraints.height = typeof (height) === 'undefined' ? this.incomingVideoConstraints.height : height;

		if (!this.videoRenderer)
		{
			return;
		}

		// vox low quality temporary workaround
		// (disabled to test quality)
		// if (this.incomingVideoConstraints.width >= 320 && this.incomingVideoConstraints.width <= 640)
		// {
		// 	this.incomingVideoConstraints.width = 640;
		// }
		// if (this.incomingVideoConstraints.height >= 180 && this.incomingVideoConstraints.height <= 360)
		// {
		// 	this.incomingVideoConstraints.height = 360;
		// }

		this.videoRenderer.requestVideoSize(this.incomingVideoConstraints.width, this.incomingVideoConstraints.height);
	};

	updateRendererState()
	{
		/*if (this.videoRenderer)
		{
			if (this.visible)
			{
				this.videoRenderer.enable();
			}
			else
			{
				this.videoRenderer.disable();
			}
		}*/

		/*if (this.elements.video && this.elements.video.srcObject)
		{
			if (this.visible)
			{
				this.elements.video.play();
			}
			else
			{
				this.elements.video.pause();
			}
		}*/
	};

	_onUserFieldChanged(event)
	{
		const eventData = event.data;

		switch (eventData.fieldName)
		{
			case 'id':
				return this.updateId();
			case 'name':
				return this.updateName();
			case 'avatar':
				return this.updateAvatar();
			case 'state':
				return this.updateState();
			case 'talking':
				return this.updateTalking();
			case 'microphoneState':
				return this.updateMicrophoneState();
			case 'cameraState':
				if (!this.userModel.cameraState)
				{
					this.hideLastVideoFrame();
				}
				this.updateCameraState();

				// the avatar comes back at the redraw of the card and nowhere else: the rerender
				// queue of the grid leaves an already mounted card alone
				return this.update();
			case 'videoPaused':
				return this.updateVideoPaused();
			case 'floorRequestState':
				return this.updateFloorRequestState();
			case 'reactionState':
				return this.updateReactionState();
			case 'screenState':
				return this.updateScreenState();
			case 'pinned':
				return this.updatePanel();
			case 'allowRename':
				return this.updateRenameAllowed();
			case 'wasRenamed':
				return this.updateWasRenamed();
			case 'renameRequested':
				return this.updateRenameRequested();
			case 'order':
				return this.updateOrder();

		}
	};

	toggleRenameIcon()
	{
		if (!this.userModel.allowRename)
		{
			return;
		}

		this.elements.changeNameIcon.classList.toggle('hidden');
	};

	toggleNameInput(event)
	{
		if (!this.userModel.allowRename || !this.elements.root)
		{
			return;
		}

		event.stopPropagation();

		if (this.isChangingName)
		{
			this.isChangingName = false;
			this.setRenameInFlight(false);
			if (!this.userModel.wasRenamed)
			{
				this.elements.introduceYourselfContainer.classList.remove('hidden');
				this.elements.changeNameContainer.classList.add('hidden');
			}
			else
			{
				this.elements.changeNameContainer.classList.add('hidden');
				this.elements.nameContainer.classList.remove('hidden');
			}
		}
		else
		{
			if (!this.userModel.wasRenamed)
			{
				this.elements.introduceYourselfContainer.classList.add('hidden');
			}
			this.isChangingName = true;
			this.elements.nameContainer.classList.add('hidden');
			this.elements.changeNameContainer.classList.remove('hidden');
			this.elements.changeNameInput.value = this.userModel.name;
			this.elements.changeNameInput.focus();
			this.elements.changeNameInput.select();
		}
	};

	onNameInputKeyDown(event)
	{
		if (!this.userModel.allowRename)
		{
			return;
		}

		//enter
		if (event.keyCode === 13)
		{
			this.changeName(event);
		}
		//escape
		else if (event.keyCode === 27)
		{
			this.toggleNameInput(event);
		}
	};

	onNameInputFocus(event)
	{

	};

	onNameInputBlur(event)
	{

	};

	setRenameInFlight(inFlight)
	{
		if (!this.elements.changeNameConfirm || !this.elements.changeNameLoader)
		{
			return;
		}

		// Absolute, never a bare toggle: three different paths write this pair, and a toggle
		// assumes a starting state none of them can guarantee.
		this.elements.changeNameConfirm.classList.toggle('hidden', inFlight);
		this.elements.changeNameLoader.classList.toggle('hidden', !inFlight);
	};

	changeName(event)
	{
		event.stopPropagation();

		// A request is already on the wire: a second submit would queue a duplicate rename and
		// restore the idle look while the first one is still running.
		if (this.userModel.renameRequested)
		{
			return;
		}

		const inputValue = this.elements.changeNameInput.value;
		const newName = inputValue.trim();
		let needToUpdate = true;
		if (newName === this.userModel.name || newName === '')
		{
			needToUpdate = false;
		}

		if (needToUpdate)
		{
			this.setRenameInFlight(true);
			this.callBacks.onUserRename(newName);
		}
		else
		{
			this.toggleNameInput(event);
		}
	};

	/**
	 * Whether this tile offers the background settings. The answer can change while the call
	 * runs: a machine nobody has measured yet is measured on the first open of the gallery, and
	 * one the measurement refuses loses the feature from that moment. A tile built at the start
	 * of the call must not go on offering what the gate has since taken away, so the owner of
	 * the condition may hand it over as a function and be asked at every use.
	 */
	get backgroundItemAllowed(): boolean
	{
		return Type.isFunction(this.allowBackgroundItem)
			? this.allowBackgroundItem() === true
			: this.allowBackgroundItem === true;
	}

	showMenu()
	{
		const menuItems = [];

		if (this.userModel.localUser && this.backgroundItemAllowed)
		{
			menuItems.push({
				text: (this.allowMaskItem ? BX.message('IM_CALL_CHANGE_BG_MASK') : BX.message('IM_CALL_CHANGE_BACKGROUND')),
				onclick: () =>
				{
					this.menu.close();
					BackgroundDialog.open();
				}
			});
		}
		if (menuItems.length === 0)
		{
			return;
		}

		let rect = Dom.getRelativePosition(this.elements.buttonMenu, this.parentContainer)
		this.menu = new Menu({
			id: 'call-view-user-menu-' + this.userModel.id,
			className: 'bx-call-user-context-menu',
			background: '#00428F',
			contentBackground: '#00428F',
			darkMode: true,
			contentBorderRadius: '6px',
			borderRadius: '6px',
			bindElement: {
				left: rect.left,
				top: rect.top,
				bottom: rect.bottom
			},
			items: menuItems,
			targetContainer: this.parentContainer,
			autoHide: true,
			closeByEsc: true,
			offsetTop: 0,
			offsetLeft: 0,
			bindOptions: {
				position: 'bottom'
			},
			angle: true,
			overlay: {
				backgroundColor: 'white', opacity: 0
			},
			cacheable: false,
			events: {
				onPopupDestroy: () => this.menu = null
			}
		});
		this.menu.show();
	};

	showRemoteParticipantMenu()
	{
		if	(this.remoteParticipantMenu)
		{
			this.remoteParticipantMenu.destroy();
			this.remoteParticipantMenu = null;
		}

		const menuItems = [];

		if (!this.userModel.localUser)
		{
			if (this.userModel.microphoneState)
			{
				menuItems.push({
					text: BX.message('CALL_REMOTE_USER_DROPDOWN_MENU_TURN_OFF_MIC'),
					className: 'bx-call-remote-user-turn-off-mic',
					disabled: !this.userModel.microphoneState,
					onclick: () =>
					{
						this.remoteParticipantMenu.destroy();
						this.callBacks.onTurnOffParticipantMic({userId: this.userModel.id});
					}
				});
			}

			if (this.userModel.cameraState)
			{
				menuItems.push({
					text: BX.message('CALL_REMOTE_USER_DROPDOWN_MENU_TURN_OFF_CAM'),
					className: 'bx-call-remote-user-turn-off-cam',
					disabled: !this.userModel.cameraState,
					onclick: () =>
					{
						this.remoteParticipantMenu.destroy();
						this.callBacks.onTurnOffParticipantCam({userId: this.userModel.id});
					}
				});
			}
			if (this.userModel.screenState)
			{
				menuItems.push({
					text: BX.message('CALL_REMOTE_USER_DROPDOWN_MENU_TURN_OFF_SCREENSHARE'),
					className: 'bx-call-remote-user-turn-off-screenshare',
					disabled: !this.userModel.screenState,
					onclick: () =>
					{
						this.remoteParticipantMenu.destroy();
						this.callBacks.onTurnOffParticipantScreenshare({userId: this.userModel.id});
					}
				});
			}
		}
		if (menuItems.length === 0)
		{
			return;
		}

		let rect = Dom.getRelativePosition(this.elements.remoteParticipantButtonMenu, this.parentContainer);

		this.remoteParticipantMenu = new Menu({
			id: 'call-view-user-menu-' + this.userModel.id,
			className: 'bx-call-remote-user-menu-container',
			background: '#00428F',
			contentBackground: '#00428F',
			contentBorderRadius: '6px',
			borderRadius: '6px',
			bindElement: {
				left: rect.left,
				top: rect.top,
				bottom: rect.bottom
			},
			items: menuItems,
			targetContainer: this.parentContainer,
			darkMode: true,
			autoHide: true,
			closeByEsc: true,
			angle: true,
			offsetTop: 0,
			bindOptions: {
				position: 'bottom'
			},
			overlay: {
				backgroundColor: 'white', opacity: 0
			},
			cacheable: false,
			events: {
				onShow: (event) =>
				{
					const popup = event.getTarget();
					popup.adjustPosition();

					this.elements.root.classList.add('bx-messenger-videocall-user-dropdown-menu-opened');
				},
				onPopupDestroy: () =>
				{
					this.elements.root.classList.remove('bx-messenger-videocall-user-dropdown-menu-opened');
					this.remoteParticipantMenu = null;
				}
			}
		});
		this.remoteParticipantMenu.show();
	};

	updateAvatar()
	{
		if (this.elements.root)
		{
			if (this.userModel.avatar !== '')
			{
				this.elements.root.style.setProperty('--avatar', `url('${this.userModel.avatar}')`);
				this.elements.avatar.innerText = '';
				this.elements.root.style.removeProperty('--avatar-background');
			}
			else
			{
				this.elements.root.style.removeProperty('--avatar');
				this.elements.root.style.setProperty('--avatar-background', this.avatarBackground);
				this.elements.avatar.innerText = this.getAvatarInnerText();
			}
		}
	};

	updateId()
	{
		if (this.elements.root)
		{
			this.elements.root.dataset.userId = this.userModel.id;
			// The local user is built before its id is known, so a testid baked at render time
			// stays on the placeholder id for good and addresses nothing.
			this.elements.root.dataset.testid = `call-participant-${this.userModel.id}`;
		}
	};

	updateName()
	{
		if (this.isChangingName)
		{
			this.isChangingName = false;
			this.setRenameInFlight(false);
			this.elements.changeNameContainer.classList.add('hidden');
			this.elements.nameContainer.classList.remove('hidden');
		}

		if (this.elements.name)
		{
			const name = this.screenSharingUser
				? BX.message('IM_CALL_USERS_SCREEN').replace('#NAME#', this.userModel.name)
				: this.userModel.name
			;

			this.elements.name.innerText = name;
			this.elements.name.title = name;
		}
		if (this.userModel.avatar === '' && this.elements.avatar)
		{
			this.elements.avatar.innerText = this.getAvatarInnerText();
		}

	};

	getAvatarInnerText()
	{
		return Utils.text.getFirstLetters(this.userModel.name).toUpperCase();
	}

	updateRenameAllowed()
	{
		if (this.userModel.allowRename && this.elements.nameContainer && this.elements.introduceYourselfContainer)
		{
			this.elements.nameContainer.classList.add('hidden');
			this.elements.introduceYourselfContainer.classList.remove('hidden');
		}
	};

	updateWasRenamed()
	{
		if (!this.elements.root)
		{
			return;
		}

		if (this.userModel.allowRename)
		{
			this.elements.introduceYourselfContainer.classList.add('hidden');
			this.elements.changeNameIcon.classList.remove('hidden');
			if (this.elements.changeNameContainer.classList.contains('hidden'))
			{
				this.elements.nameContainer.classList.remove('hidden');
			}
		}
	};

	updateRenameRequested()
	{
		if (!this.userModel.allowRename || !this.elements.introduceYourselfContainer)
		{
			return;
		}

		if (this.userModel.renameRequested)
		{
			Dom.addClass(this.elements.introduceYourselfContainer, 'hidden');

			return;
		}

		// The request is over: an open input returns to the state it has when nothing is in flight,
		// otherwise it keeps the loader instead of the confirm button and can never be submitted again.
		if (this.isChangingName)
		{
			this.setRenameInFlight(false);
		}

		// Rename failed: the tile keeps neither a name nor an input, so the hint is the only way back.
		if (!this.userModel.wasRenamed && !this.isChangingName)
		{
			Dom.removeClass(this.elements.introduceYourselfContainer, 'hidden');
		}
	};

	updateOrder()
	{
		if (this.elements.root)
		{
			this.elements.root.dataset.order = this.userModel.order;
			this.elements.root.style.order = this.userModel.order;
		}
	};

	updatePanelDeferred()
	{
		setTimeout(this.updatePanel.bind(this), 0);
	};

	updatePanel()
	{
		if (!this.isMounted())
		{
			return;
		}
		const width = this.elements.root.offsetWidth;
		const initialUpdate = !this.elements.panel.hasChildNodes();

		const remoteControlBtn = this.elements.remoteParticipantButtonMenu;
		const hasRemoteControlBtn = Boolean(remoteControlBtn && remoteControlBtn.parentElement === this.elements.panel);
		const shouldShowRemoteControlBtn = this.#shouldShowRemoteParticipantButton() && Boolean(remoteControlBtn);
		const remoteBtnChanged = hasRemoteControlBtn !== shouldShowRemoteControlBtn;
		const canChangeBackground = this.userModel.localUser && this.backgroundItemAllowed;
		// the wide panel carries the button, the narrow one the menu behind it; either way this
		// tile is offering the background settings right now
		const showsBackgroundBtn = this.elements.buttonBackground.parentElement === this.elements.panel
			|| this.elements.buttonMenu.parentElement === this.elements.panel;
		// A machine can lose the feature in the middle of a call: the first open of the gallery is
		// what measures it, and a measurement that refuses takes the item away. The button is
		// already in the panel by then, and nothing about the width has changed to bring the
		// update below round to noticing.
		const backgroundBtnChanged = showsBackgroundBtn !== canChangeBackground;

		if (
			this.lastWIdth
			&& this.lastWIdth === width
			&& !initialUpdate
			&& !remoteBtnChanged
			&& !backgroundBtnChanged
		)
		{
			return;
		}

		const needChangeBackgroundButton = this.lastWIdth
			|| (this.lastWIdth <= 300 && width > 300)
			|| (this.lastWIdth > 300 && width <= 300);
		const needChangePinButton = this.userModel.pinned && Boolean(this.elements.buttonPin.parentElement);
		const needChangeUnPinButton = !this.userModel.pinned && Boolean(this.elements.buttonUnPin.parentElement);
		const needToUpdate = initialUpdate
			|| (canChangeBackground && needChangeBackgroundButton)
			|| backgroundBtnChanged
			|| needChangePinButton
			|| needChangeUnPinButton;

		this.lastWIdth = width;

		// The panel is emptied for any of several reasons - a width step, a pin toggle, the
		// background item appearing or going - and each of them takes the other buttons with it.
		// So what goes back is decided by what belongs there now, not by which reason fired:
		// listing the reasons again per button is how the background item took the pin with it.
		if (needToUpdate)
		{
			Dom.clean(this.elements.panel);
		}

		if (canChangeBackground && needToUpdate)
		{
			if (width > 300)
			{
				Dom.append(this.elements.buttonBackground, this.elements.panel);
			}
			else
			{
				Dom.append(this.elements.buttonMenu, this.elements.panel);
			}
		}

		if (this.allowPinButton)
		{
			if (needToUpdate)
			{
				if (this.userModel.pinned)
				{
					Dom.append(this.elements.buttonUnPin, this.elements.panel);
				}
				else
				{
					Dom.append(this.elements.buttonPin, this.elements.panel);
				}
			}

			if (width > 250)
			{
				this.elements.buttonPin.classList.remove('no-text');
				this.elements.buttonUnPin.classList.remove('no-text');
			}
			else
			{
				this.elements.buttonPin.classList.add('no-text');
				this.elements.buttonUnPin.classList.add('no-text');
			}
		}

		if (remoteControlBtn)
		{
			const isInPanel = remoteControlBtn.parentElement === this.elements.panel;
			if (shouldShowRemoteControlBtn && !isInPanel)
			{
				Dom.append(remoteControlBtn, this.elements.panel);
			}
			else if (!shouldShowRemoteControlBtn && isInPanel)
			{
				Dom.remove(remoteControlBtn);
			}
		}
	}

	#shouldShowRemoteParticipantButton()
	{
		if (this.userModel.localUser)
		{
			return false;
		}

		const currentBitrixCall = Util.getCurrentBitrixCall();
		const isControllable = Util.isUserControlFeatureEnabled() && Util.canControlChangeSettings();
		const hasActiveMedia = this.userModel.microphoneState || this.userModel.cameraState || this.userModel.screenState;
		const isBitrixCall = currentBitrixCall && currentBitrixCall.provider !== Provider.Plain;

		return isControllable && hasActiveMedia && isBitrixCall;
	}

	playVideoElements(videoElement)
	{
		const hasVideoEl = Boolean(videoElement);
		const isCanPlaying = hasVideoEl && Boolean(videoElement.srcObject);
		const isReadyPlaying = hasVideoEl && videoElement.readyState >= videoElement.HAVE_CURRENT_DATA;
		const isEnded = hasVideoEl && videoElement.ended;

		if (isCanPlaying && isReadyPlaying && !isEnded)
		{
			videoElement.play().catch(logPlaybackError);
		}

		if (isCanPlaying && isEnded)
		{
			videoElement.load();
		}

		if (isCanPlaying && !isReadyPlaying && !isEnded && !videoElement.onloadeddata)
		{
			videoElement.onloadeddata = () => {
				this.playVideoElements(videoElement);
			};
		}
	}

	update()
	{
		if (!this.elements.root)
		{
			return;
		}

		const showVideo = this.hasVideo() && this.#showsVideoOfKind(this.videoRenderer?.kind);

		if (showVideo)
		{
			if (this.visible)
			{
				if (this.videoRenderer)
				{
					this.videoRenderer.render(this.elements.video);
					this.playVideoElements(this.elements.video);
					// the preview renderer is always the camera, so an off camera empties it while
					// the main element goes on showing the screen
					if (this._previewRenderer && this.#showsVideoOfKind(this._previewRenderer.kind))
					{
						this._previewRenderer.render(this.elements.preview);
					}
					else
					{
						this.elements.preview.srcObject = null;
					}
				}
				else if (this.stream && this.elements.video.srcObject?.id !== this.stream?.id)
				{
					this.elements.video.srcObject = this.stream;
					this.playVideoElements(this.elements.video);
				}

				if (this.elements.avatarContainer)
				{
					this.elements.avatarContainer.classList.add('bx-messenger-videocall-hidden-avatar');
				}
			}

			if (this.videoRenderer?.kind === 'video' && this.flipVideo)
			{
				this.elements.video.classList.toggle('bx-messenger-videocall-video-flipped', this.flipVideo);
				this.elements.preview.classList.toggle('bx-messenger-videocall-video-flipped', !this.flipVideo);
			}
			else if (this.videoRenderer?.kind === 'sharing' && this.flipVideo)
			{
				this.elements.video.classList.toggle('bx-messenger-videocall-video-flipped', !this.flipVideo);
				this.elements.preview.classList.toggle('bx-messenger-videocall-video-flipped', this.flipVideo);
			}
			else
			{
				this.elements.video.classList.toggle('bx-messenger-videocall-video-flipped', this.flipVideo);
			}
			this.elements.video.classList.toggle('bx-messenger-videocall-video-contain', this.userModel.screenState);
		}
		else
		{
			this.elements.video.srcObject = null;
			this.elements.preview.srcObject = null;
			// the blur of a paused video is latched: the class is toggled without an explicit value,
			// so only a call that gets this far takes it off the element the video will come back to
			this.blurVideo(false);
			if (this.elements.avatarContainer)
			{
				this.elements.avatarContainer.classList.remove('bx-messenger-videocall-hidden-avatar');
			}
		}
		if (
			Util.isCallServerAllowed()
			&& this.userModel.state === UserState.Connected
			&& !this.elements.debugPanel.parentElement
			&& !this.screenSharingUser
		)
		{
			this.elements.container.appendChild(this.elements.debugPanel);
		}
		this.updatePanelDeferred();
		this.#logVideoDecision(showVideo);
	};

	// The camera state gates the camera alone; hasVideo() stays the wider question the grid asks.
	#showsVideoOfKind(videoRendererKind: ?string): boolean
	{
		return shouldShowVideo({
			isScreenSharingCard: this.screenSharingUser,
			videoRendererKind,
			cameraState: this.userModel.cameraState,
		});
	}

	// A card redraws in a stream on an active grid, so only a change of the decision goes to the
	// call log: next to the mute signals of the media layer it tells an unhandled signal from a
	// wrong condition when a complaint is taken apart. One participant has more than one card --
	// the tile of the participant and the tile of the screen are given the same model -- so the
	// record names the role of the card that wrote it.
	#logVideoDecision(showVideo: boolean)
	{
		const decision = showVideo ? 'video' : 'avatar';
		const previousDecision = this.#videoDecision;

		this.#videoDecision = decision;

		if (previousDecision === null || previousDecision === decision)
		{
			return;
		}

		Util.sendLog({
			description: 'video decision changed',
			userModelId: this.userModel?.id,
			screenSharingUser: this.screenSharingUser,
			decision,
			reason: this.#videoDecisionReason(showVideo),
		});
	}

	#videoDecisionReason(showVideo: boolean): string
	{
		if (showVideo)
		{
			return 'videoShown';
		}

		if (Hardware.maxLocalStreamQualityHeight === LOCAL_STREAM_QUALITY_HEIGHT.NO_VIDEO)
		{
			return 'videoQualityOff';
		}

		if (this.userModel.state !== UserState.Connected)
		{
			return 'notConnected';
		}

		if (!this.videoTrack && !this.videoRenderer)
		{
			return 'noMedia';
		}

		return 'cameraOff';
	}

	playAudio()
	{
		if (!this.audioStream)
		{
			setSrcObject(this.elements.audio, null);

			// An absent stream is the release of the track, not a failure: it is how the sound of a
			// participant who left is freed. One record per release - the setter is the only caller.
			Util.sendLog({
				description: 'audio track released',
				userModelId: this.userModel?.id,
			});

			return;
		}

		if (this.externalSpeakerManagement)
		{
			setSrcObject(this.elements.audio, this.audioStream);
			this.callBacks.onAudioElementCreated(this.elements.audio);
			this.elements.audio.play().catch(logPlaybackError);
			this.callBacks.onAudioPlay(this.elements.audio);

			return;
		}

		if (this.speakerId && Type.isFunction(this.elements.audio.setSinkId))
		{
			// the value the selection was made with: the handlers run later, when the field may have moved on
			const requestedSpeakerId = this.speakerId;
			this.elements.audio.setSinkId(requestedSpeakerId).then(() => {
				setSrcObject(this.elements.audio, this.audioStream);
				this.elements.audio.play().catch(logPlaybackError);
			}, (error) => {
				// the second handler of then() and not a catch: only the refusal of the selection
				// belongs to this record, not a failure of the attachment below it. The stream is
				// attached in the first handler alone, so a refused device leaves the element silent.
				Util.sendLog({
					description: 'speaker selection failed',
					scope: 'callUser',
					userModelId: this.userModel?.id,
					speakerId: MediaLog.describeDeviceId(requestedSpeakerId),
					errorName: error?.name,
					errorMessage: error?.message,
				});
			});
		}
		else
		{
			setSrcObject(this.elements.audio, this.audioStream);
			this.elements.audio.play().catch(logPlaybackError);
		}
	};

	playScreenAudio()
	{
		if (!this.screenAudioStream)
		{
			this.elements.screenAudio.srcObject = null;
			return;
		}

		this.elements.screenAudio.srcObject = this.screenAudioStream;
		this.elements.screenAudio.play().catch(logPlaybackError);
	}

	playVideo()
	{
		this.playVideoElements(this.elements.video);
		this.playVideoElements(this.elements.preview);
	};

	blurVideo(blurState)
	{
		blurState = !!blurState;

		if (this.videoBlurState == blurState)
		{
			return;
		}
		this.videoBlurState = blurState;
		if (this.elements.video)
		{
			this.elements.video.classList.toggle('bx-messenger-videocall-video-blurred');
		}
	};

	getStateMessage(userState, videoPaused)
	{
		switch (userState)
		{
			case UserState.Idle:
				return '';
			case UserState.Calling:
				return BX.message('IM_M_CALL_STATUS_WAIT_ANSWER');
			case UserState.Declined:
				return BX.message('IM_M_CALL_STATUS_DECLINED');
			case UserState.Ready:
			case UserState.Connecting:
				return BX.message('IM_M_CALL_STATUS_WAIT_CONNECT');
			case UserState.Connected:
				return videoPaused ? BX.message('IM_M_CALL_STATUS_VIDEO_PAUSED') : '';
			case UserState.Failed:
				return BX.message('IM_M_CALL_STATUS_CONNECTION_ERROR');
			case UserState.Unavailable:
				return BX.message('IM_M_CALL_STATUS_UNAVAILABLE');
			default:
				return '';
		}
	};


	mount(parent, force)
	{
		force = force === true;
		if (!this.elements.root)
		{
			this.render();
			this.initUserNameState();
		}

		if (this.isMounted() && this.elements.root.parentElement == parent && !force)
		{
			this.updatePanelDeferred();
			return false;
		}
		else
		{
			this.checkAspectInterval = setInterval(this.checkVideoAspect.bind(this), 500);
		}

		parent.appendChild(this.elements.root);
		this.update();
	};

	dismount()
	{
		// this.visible = false;
		if (!this.isMounted())
		{
			return false;
		}

		clearInterval(this.checkAspectInterval);
		this.elements.video.srcObject = null;
		this.elements.preview.srcObject = null;
		Dom.remove(this.elements.root);
	};

	isMounted()
	{
		return !!(this.elements.root && this.elements.root.parentElement);
	};

	updateState()
	{
		if (!this.elements.root)
		{
			return;
		}

		if (this.userModel.state == UserState.Calling || this.userModel.state == UserState.Connecting)
		{
			this.updateAvatarPulseState();
		}
		else
		{
			this.addAvatarPulseTimer();
		}

		if (this.userModel.state == UserState.Idle)
		{
			this._videoRenderer = null;
			this._previewRenderer = null;
			this._audioTrack = null;
			this._audioStream = null;
			this.#logRendererRoles();
		}

		this.elements.state.innerText = this.getStateMessage(this.userModel.state, this.userModel.videoPaused);

		this.updateMicrophoneState()
		this.updateCameraState()

		this.update();
	};

	updateTalking()
	{
		if (!this.elements.root)
		{
			return;
		}
		if (this.userModel.talking)
		{
			this.updateAvatarPulseState();
		}
		else
		{
			this.addAvatarPulseTimer();
		}
	};

	updateMicrophoneState()
	{
		if (!this.elements.root)
		{
			return;
		}
		if (!this.isVisibleMicStateIcon())
		{
			this.elements.micState.classList.add('hidden');
		}
		else
		{
			this.elements.micState.classList.remove('hidden');
			this.clearAvatarPulseTimer();
		}

		if (this.isVisibleCameraStateIcon() && this.isVisibleMicStateIcon())
		{
			this.elements.nameContainer.classList.add('extra-padding');
		}
		else
		{
			this.elements.nameContainer.classList.remove('extra-padding');
		}

		this.updateRemoteParticipantMenuState();
	};

	updateCameraState()
	{
		if (!this.elements.root)
		{
			return;
		}
		if (!this.isVisibleCameraStateIcon())
		{
			this.elements.cameraState.classList.add('hidden');
		}
		else
		{
			this.elements.cameraState.classList.remove('hidden');
		}

		if (this.isVisibleCameraStateIcon() && this.isVisibleMicStateIcon())
		{
			this.elements.nameContainer.classList.add('extra-padding');
		}
		else
		{
			this.elements.nameContainer.classList.remove('extra-padding');
		}

		this.updateRemoteParticipantMenuState();
	};

	updateRemoteParticipantMenuState()
	{
		if (this.remoteParticipantMenu)
		{
			this.showRemoteParticipantMenu();
		}

		this.updatePanelDeferred();
	}

	updateVideoPaused()
	{
		if (!this.elements.root)
		{
			return;

		}
		if (this.stream && this.hasVideo())
		{
			this.blurVideo(this.userModel.videoPaused);
		}
		this.updateState();
	};

	updateFloorRequestState()
	{
		if (!this.elements.floorRequest || this._hiddenFloorRequest)
		{
			return;
		}
		if (this.userModel.floorRequestState)
		{
			this.elements.floorRequest.classList.add('active');
		}
		else
		{
			this.elements.floorRequest.classList.remove('active');
		}
	};

	/** Idempotent: restores the reaction from the model whenever the grid rebuilds the card. */
	updateReactionState()
	{
		const state = this.userModel.reactionState;
		if (!this.elements.container || !state || !state.reactionId || state.expiresAt <= Date.now())
		{
			this.removeReaction();

			return;
		}

		this.updateReactionTint(state);

		if (!this.elements.reaction)
		{
			// the feed announces the reaction; the badge would repeat it with no context
			this.elements.reaction = Dom.create('div', {
				props: {className: 'bx-messenger-videocall-user-reaction'},
				attrs: {'aria-hidden': 'true'},
			});
		}

		Dom.clean(this.elements.reaction);
		Dom.adjust(this.elements.reaction, {
			dataset: {
				testid: 'call-participant-reaction',
				reactionId: state.reactionId,
				authorId: this.userModel.id,
			},
		});

		if (Type.isFunction(state.renderIcon))
		{
			this.elements.reaction.appendChild(state.renderIcon(reactionSizeFor(this.elements.root)));
		}

		this.elements.container.appendChild(this.elements.reaction);
	};

	/** Rebuilt on every call: a reused node could keep its running animation on top of the new delay. */
	updateReactionTint(state)
	{
		this.removeReactionTint();

		const startedAt = Type.isNumber(state.startedAt) ? state.startedAt : Date.now();
		const elapsed = Math.max(0, Date.now() - startedAt);
		const duration = tileFlashDurationMs();
		if (duration !== null && elapsed >= duration)
		{
			return;
		}

		const tint = Dom.create('div', {
			props: {className: 'bx-messenger-videocall-user-reaction-tint'},
			dataset: {testid: 'call-participant-reaction-tint'},
			style: {animationDelay: `${-elapsed}ms`},
			events: {
				animationend: (event) => {
					if (event.animationName === TILE_FLASH_ANIMATION_NAME && this.elements.reactionTint === tint)
					{
						this.removeReactionTint();
					}
				},
			},
		});

		this.elements.reactionTint = tint;
		this.elements.container.appendChild(tint);
	};

	removeReactionTint()
	{
		Dom.remove(this.elements.reactionTint);
		this.elements.reactionTint = null;
	};

	removeReaction()
	{
		this.removeReactionTint();

		if (!this.elements.reaction)
		{
			return;
		}

		Dom.remove(this.elements.reaction);
		this.elements.reaction = null;
	};

	updateScreenState()
	{
		if (!this.elements.video)
		{
			return;
		}
		if (this.userModel.screenState)
		{
			this.elements.video.classList.add('bx-messenger-videocall-video-contain');
		}
		else
		{
			this.elements.video.classList.remove('bx-messenger-videocall-video-contain');
		}
	};

	hide()
	{
		if (!this.elements.root)
		{
			return;
		}

		this.elements.root.dataset.hidden = 1;
	};

	show()
	{
		if (!this.elements.root)
		{
			return;
		}

		delete this.elements.root.dataset.hidden;
	};

	hasAudio()
	{
		const isConnected = this.userModel.state === UserState.Connected;
		const hasAudioTrack = Boolean(this._audioTrack) || Boolean(this._screenAudioTrack);
		return isConnected && hasAudioTrack;
	}

	hasVideo()
	{
		if (Hardware.maxLocalStreamQualityHeight === LOCAL_STREAM_QUALITY_HEIGHT.NO_VIDEO)
		{
			return false;
		}

		return this.userModel.state == UserState.Connected && (!!this._videoTrack || !!this._videoRenderer);
	}

	hasCameraVideo()
	{
		return this.userModel.state == UserState.Connected && (!!this._videoTrack || this._videoRenderer?.kind === 'video' || this._previewRenderer?.kind === 'video');
	}

	checkVideoAspect()
	{
		if (!this.elements.video)
		{
			return;
		}

		if (this.elements.video.videoHeight > this.elements.video.videoWidth)
		{
			this.elements.video.classList.add('bx-messenger-videocall-video-vertical');
		}
		else
		{
			this.elements.video.classList.remove('bx-messenger-videocall-video-vertical');
		}
	};

	releaseStream()
	{
		if (this._videoRenderer && !this._previewRenderer)
		{
			if (this.elements.video)
			{
				this.elements.video.srcObject = null;
			}
			this._videoRenderer = null;
			this.#logRendererRoles();
		}
		else
		{
			if (this.elements.video)
			{
				this.elements.video.srcObject = null;
			}
			this.videoTrack = null;
		}
	};

	_getVideoStats(videoStats) {
		let resultString = '';
		let limitationsString = '';

		resultString += `Bitrate: ${videoStats?.bitrate || 0}\n`;
		// outbound-rtp reports of the local stream carry no trackIdentifier
		if (!this.userModel.localUser)
		{
			resultString += `Track ID: ${videoStats?.trackIdentifier || 'no track id!'}\n`;
		}
		resultString += `PacketsLost: ${videoStats?.packetsLostExtended || 0}\n`;
		resultString += `Codec: ${videoStats?.codecName || '-'}\n`;
		resultString += `Resolution: ${videoStats?.frameWidth || 0}x${videoStats?.frameHeight || 0} \n`;
		resultString += `In Remote Tracks: ${videoStats?.inRemoteTracks || 'U'} \n`;

		if (videoStats?.qualityLimitationReason)
		{
			resultString += `(changes:${videoStats.qualityLimitationResolutionChanges}, FPS: ${videoStats?.framesPerSecond || 0})`;
			limitationsString = `Limitation: ${videoStats.qualityLimitationReason}`;
			limitationsString += ` (duration: ${Object.entries(videoStats.qualityLimitationDurations || {}).reduce(
				(accumulator, value, index) => accumulator + `${index ? ', ' : ''}` + `${value[0]}: ${value[1]}`,
				'',
			)})`;
		}
		else
		{
			resultString += `(${videoStats?.framesPerSecond || 0} FPS)`;
		}

		return ({
			resultString,
			limitationsString,
		})
	}

	_formatVideoStats(videoStats)
	{
		let result = '';
		let limitations = '';
		if (Type.isArray(videoStats))
		{
			videoStats.forEach((stats, trackIndex) =>
			{
				if (trackIndex)
				{
					result += `\n\n`;
				}

				if (videoStats.length > 1)
				{
					result += `Track ${trackIndex+1}\n`;
				}

				const {resultString, limitationsString} = this._getVideoStats(stats);

				if (resultString)
				{
					result += resultString;
				}

				if (limitationsString)
				{
					limitations = limitationsString;
				}
			});
		}
		else
		{
			const {resultString, limitationsString} = this._getVideoStats(videoStats);

			if (resultString)
			{
				result += resultString;
			}

			if (limitationsString)
			{
				limitations = limitationsString;
			}
		}

		return limitations ? `${limitations}\n\n${result}` : result;
	};

	toggleStateUserName(isActive)
	{
		if (!this.elements.nameContainer)
		{
			return;
		}

		const activeClassName = 'active';
		const hasActiveClass = this.elements.nameContainer.classList.contains(activeClassName);

		if (hasActiveClass !== isActive)
		{
			this.elements.nameContainer.classList.toggle(activeClassName);
		}
	}

	showLastVideoFrame()
	{
		if (!this.videoFrameKeeper || !this.elements.videoContainer)
		{
			return;
		}

		// the bridge repeats the terms of the redraw except the gap it exists for: missing media and
		// a participant on the way back are what the saved frame covers, while an off camera and the
		// local "no video" quality give the card an avatar the frame must not come back over
		if (
			Hardware.maxLocalStreamQualityHeight === LOCAL_STREAM_QUALITY_HEIGHT.NO_VIDEO
			|| !this.#showsVideoOfKind(this.videoRenderer?.kind)
		)
		{
			return;
		}

		this.videoFrameKeeper.showLastFrame(this.elements.videoContainer);
	}

	hideLastVideoFrame()
	{
		this.videoFrameKeeper?.hideLastFrame();
	}

	destroy()
	{
		if (this.hintManager)
		{
			this.hintManager.hide();
			this.hintManager = null;
		}

		// P4.T1: clear the QoS chip 6-second collapse timer to prevent post-destroy callbacks.
		if (this._qosBadCollapseTimer)
		{
			clearTimeout(this._qosBadCollapseTimer);
			this._qosBadCollapseTimer = null;
		}

		this.userModel.unsubscribe('changed', this._onUserFieldChangedHandler);
		this.releaseStream();
		clearInterval(this.checkAspectInterval);

		if (this.videoFrameKeeper)
		{
			this.videoFrameKeeper.destroy();
			this.videoFrameKeeper = null;
		}
	};

	addAvatarPulseTimer()
	{
		if (this.removeAvatarPulseTimer)
		{
			clearTimeout(this.removeAvatarPulseTimer);
			this.removeAvatarPulseTimer = null;
		}

		this.removeAvatarPulseTimer = setTimeout(() => {
			this.elements.avatarContainer.classList.remove('bx-messenger-videocall-user-avatar-pulse');
			this.elements.root.classList.remove('bx-messenger-videocall-user-talking');
		}, 1000);
	}

	clearAvatarPulseTimer()
	{
		if (this.removeAvatarPulseTimer)
		{
			clearTimeout(this.removeAvatarPulseTimer);
			this.removeAvatarPulseTimer = null;
		}

		this.elements.avatarContainer.classList.remove('bx-messenger-videocall-user-avatar-pulse');
		this.elements.root.classList.remove('bx-messenger-videocall-user-talking');
	}

	updateAvatarPulseState()
	{
		if (this.removeAvatarPulseTimer)
		{
			clearTimeout(this.removeAvatarPulseTimer);
			this.removeAvatarPulseTimer = null;
		}

		this.elements.avatarContainer.classList.add('bx-messenger-videocall-user-avatar-pulse');

		if (this.userModel.talking)
		{
			this.elements.root.classList.add('bx-messenger-videocall-user-talking');
		}
	}
}
