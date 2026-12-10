export const CallWindowNameType = Object.freeze({
	Private: 'private',
	Group: 'group',
	Conference: 'conference',
});

export type CallWindowNameTypeValue = typeof CallWindowNameType[keyof typeof CallWindowNameType];

/**
 * Carried by the blocking calls of the panel down to the picture-in-picture window, the only part
 * of the view that speaks a blocking out loud. A hold that reports the state of the transport
 * rather than a change of what the user may do - a button held while a track is being published -
 * passes `announce: false`: the user pressed it themselves and has nothing to be told.
 */
export type BlockButtonsOptions = {
	announce?: boolean;
};

/**
 * `force` applies the output device again even when its id is the current one: a device that came
 * back after a disconnect keeps its id, while the audio elements have already lost it.
 */
export type SetSpeakerIdOptions = {
	force?: boolean;
};

/**
 * Kind of popup layer a panel button opens: a menu, a dialog, or nothing at all.
 *
 * The vocabulary is declared here and not borrowed from the ARIA token dictionary of the view: that
 * dictionary belongs to the implementation, and the contract must not depend on it. Turning the
 * domain value into ARIA attributes is the job of the button.
 */
export type ButtonPopupKind = 'menu' | 'dialog' | null;

/**
 * Who put the cloud record informer on the screen: the user pressed the record button, or the
 * promo queue raised it on its own.
 *
 * The layer answers the two differently - the one the user asked for takes the keyboard focus,
 * the one that came by itself is announced instead - so the source is passed in rather than
 * guessed from the presence of a callback.
 */
export type CloudRecordInfoPopupSource = 'user' | 'promo';

/**
 * `senderId` is the author per transport and the only guaranteed field; `userId` is kept apart because
 * our own echo is told apart by the sender alone. Name parts are escaped by the renderer.
 */
export type CallReaction = {
	reactionId: string;
	senderId: number | string;
	userId?: number | string;
	firstName?: string;
	lastName?: string;
};

export type CloudRecordInfoPopupOptions = {
	// Called once the layer is done with the screen, whatever the outcome: the popup queue that
	// raised it holds the next popup until then.
	onDone?: (() => void) | null;
	source?: CloudRecordInfoPopupSource;
};

export interface CallView
{
	// region Properties

	speakerId: string;
	speakerMuted: boolean;
	visible: boolean;
	size: string;
	isFullScreen: boolean;
	isPreparing: boolean;
	isActivePiPFromController: boolean;
	microphoneId: string;
	container: HTMLElement;
	enableAutoPip: boolean;

	buttons: any;
	elements: any;
	localUser: any;
	userRegistry: any;
	talkingService: any;
	isHidden(): boolean;
	renameSlider: any;

	// endregion

	// region Lifecycle

	show(): void;
	hide(): void;
	close(): void;
	destroy(): void;

	// endregion

	// region Users

	addUser(userId: number, state?: string, direction?: string): void;
	appendUsers(userStates: { [userId: string]: string }): void;
	updateUserData(userData: { [userId: string]: any }): void;
	setLocalUserId(userId: number): void;
	setLocalUserDirection(direction: string): void;
	setUserState(userId: number, newState: string): void;
	setUserMicrophoneState(userId: number, isMicrophoneOn: boolean): void;
	setUserCameraState(userId: number, cameraState: boolean): void;
	setUserVideoPaused(userId: number, videoPaused: boolean): void;
	setUserMedia(userId: number, kind: string, track: MediaStreamTrack | null | undefined): void;
	setUserConnectionQuality(userId: number, connectionQuality: any): void;
	// Sets server-evaluated QoS state for a participant (QoS feature, Phase 2).
	setUserQosState(userId: number, qos: { state: string; reason: string; source: string }): void;
	setUserFloorRequestState(userId: number, userFloorRequestState: boolean): void;
	setUserTalking(userId: number, talking: boolean): void;
	setUserPermissionToSpeakState(userId: number, permissionToSpeakState: boolean): void;
	setAllUserPermissionToSpeakState(permissionToSpeakState: boolean): void;
	setUserScreenState(userId: number, screenState: boolean): void;
	setUserStats(userId: number, stats: any, mediaServerId: number): void;
	setUserDirection(userId: number, direction: string): void;
	removeScreenUsers(): void;
	getUserFloorRequestState(userId: number): boolean;
	getUserTalking(userId: number): boolean;
	getConnectedUserCount(withYou: boolean): number;
	pinUser(userId: number): void;
	unpinUser(): void;
	resetTalkingUsers(): void;
	notifyUserJoined(userId: number): void;
	notifyUserLeft(userId: number): void;

	// endregion

	// region Buttons

	setButtonActive(buttonName: string, isActive: boolean): void;
	// Tells the button which popup layer it opens, so that it can announce it. `null` removes the
	// announcement: the button opens no layer and must be left with neither attribute of one.
	setButtonPopupKind(buttonName: string, kind: ButtonPopupKind): void;
	setButtonCounter(buttonName: string, counter: number): void;
	blockButtons(buttons: string[], options?: BlockButtonsOptions): void;
	unblockButtons(buttons: string[], options?: BlockButtonsOptions): void;
	blockAddUser(): void;
	unblockAddUser(): void;
	blockSwitchCamera(options?: BlockButtonsOptions): void;
	unblockSwitchCamera(options?: BlockButtonsOptions): void;
	blockSwitchMicrophone(options?: BlockButtonsOptions): void;
	unblockSwitchMicrophone(options?: BlockButtonsOptions): void;
	blockScreenSharing(): void;
	blockHistoryButton(): void;
	disableMediaSelection(): void;
	enableMediaSelection(): void;
	showButtons(buttons: string[]): void;
	hideButtons(buttons: string[]): void;
	updateButtons(skippedElementsList?: string[]): void;
	isButtonBlocked(buttonName: string): boolean;
	getButtonElement(buttonId: string, elementType?: string): HTMLElement | null;
	setGuestLink(link: string | null): void;

	// endregion

	// region UI State

	setUiState(uiState: string): void;
	setLayout(newLayout: string): void;
	setSize(size: string): void;
	setTitle(title: string): void;
	setAccessibleName(name: string, type: CallWindowNameTypeValue): void;
	focusWindow(options?: { force?: boolean }): void;
	// An ordered pair for a window that is hidden without being closed. The release must be asked
	// while the window is still rendered, the restore only after it is hidden.
	releaseFocusBeforeHide(): boolean;
	restoreFocusAfterHide(): void;
	setMaxWidth(maxWidth: number | null): void;
	removeMaxWidth(): void;
	setWindowFocusState(isActive: boolean): void;
	setRoomState(roomState: string): void;
	setHotKeyTemporaryBlock(isActive: boolean, force?: boolean): void;
	toggleStatePictureInPictureCallWindow(isActive: boolean): void;

	// endregion

	// region Call environment

	/**
	 * Facts of the call the window cannot see for itself: only the controller holds the raw events.
	 * The window is told them and drives whatever it owns with them - it is not asked to act.
	 */
	notifyConnectionLost(): void;
	/**
	 * The right to broadcast is revoked without touching the state of the microphone, so this is the
	 * only way the fact reaches the window.
	 */
	notifyBroadcastRightLost(): void;
	/**
	 * Speech signal as the call reports it, unfiltered by participant. `local` is missing on the
	 * endpoint path of the engines, so a reader that needs the local participant compares `userId`.
	 */
	notifySpeechSignal(signal: { userId: number; local?: boolean }, speaking: boolean): void;

	// endregion

	// region Reactions

	/** The only way a reaction reaches the screen; implementations validate the id against the visible set. */
	showReaction(reaction: CallReaction): void;

	// endregion

	// region Media

	setLocalStream(streamData: { mediaRenderer?: any; stream?: MediaStream; flipVideo?: boolean }): void;
	setLocalStreamVideoTrack(videoTrack: MediaStreamTrack | null | undefined): void;
	flipLocalVideo(flipVideo: boolean): void;
	setMicrophoneId(microphoneId: string): void;
	setSpeakerId(speakerId: string, options?: SetSpeakerIdOptions): void;
	setCameraId(cameraId: string): void;
	muteSpeaker(mute: boolean): void;
	releaseLocalMedia(): void;
	trackAvailabilityChanged(userId: number, kind: string, available: boolean): void;
	setVideoRenderer(userId: number, mediaRenderer: any): void;
	releaseVideoRenderer(userId: number): void;
	setBadNetworkIndicator(userId: number, badNetworkIndicator: boolean): void;
	setTrackSubscriptionFailed(data: any): void;
	setMicrophoneLevel(level: number): void;
	// The input of the microphone was turned off by the system or the device, not by the user: the view
	// draws the microphone off while this lasts and leaves the choice of the user as it is.
	setMicrophoneMutedBySystem(muted: boolean): void;
	confirmSpeakerSelection(deviceId: string): void;

	// endregion

	// region Recording

	setCommonRecordState(commonRecordState: any): void;
	getDefaultCommonRecordState(): any;

	// endregion

	// region Notifications & Popups

	showSelfTest(): void;
	showSecurityKeyError(): void;
	showFatalError(params: any): void;
	showCloudRecordPromo(isCloudRecordFeaturesEnabled: boolean, callId: string | number): void;
	showCloudRecordInfoPopup(
		isCloudRecordFeaturesEnabled: boolean,
		callId: string | number,
		options?: CloudRecordInfoPopupOptions,
	): void;
	showCommonRecordMenuPopup(isDesktopRecord?: boolean): void;
	showCommonRecordStartModal(): void;
	showCommonRecordStartNotify(userId: number, state?: string): void;
	showCopilotErrorNotify(errorType: string): void;
	showCopilotNotify(callId?: string | number, errorCode?: string, notifyText?: string | null): void;
	showCopilotResultNotify(): void;
	closeCopilotNotify(): void;
	updateCopilotState(isActive: boolean): void;
	updateCopilotFeatureState(isEnabled: boolean): void;
	updateFloorRequestNotification(): void;

	// endregion

	// region Modals

	showConfirmModal(params: any): Promise<string>;

	// endregion

	// region Events

	subscribe(eventName: string, listener: Function): any;
	unsubscribe(eventName: string, listener: Function): any;
	setCallback(name: string, cb: Function): void;
	removeCallback(name: string, cb: Function): void;

	// endregion
}
