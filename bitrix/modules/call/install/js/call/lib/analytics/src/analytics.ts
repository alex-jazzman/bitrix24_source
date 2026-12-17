import {
	Background,
	type BackgroundBaseParams,
	type BackgroundEffectParams,
	type BackgroundErrorParams,
	type BackgroundUnavailableParams,
} from './classes/background';
import {
	CallLifecycle,
	type DisconnectCallParams,
	type FinishCallParams,
	type JoinCallErrorParams,
	type JoinCallParams,
	type JoinVideoconfParams,
	type StartCallErrorParams,
	type StartCallParams,
	type StartVideoconfParams,
} from './classes/call-lifecycle';
import {
	CallWindow,
	type ClickUserParams,
	type InviteUserParams,
	type ToggleCameraParams,
	type ToggleMicrophoneParams,
} from './classes/call-window';
import {
	ChatCallClick,
	type ChatCallClickParams,
	type ChatMessageCallClickParams,
	type ConferenceClickParams,
	type ContextMenuCallClickParams,
} from './classes/chat-call-click';
import { Copilot } from './classes/copilot';
import { Documents, type DocumentWithTypeParams } from './classes/documents';
import { Moderation, type SettingTypeParams, type StreamTypeParams } from './classes/moderation';
import { Reconnect, type ReconnectParams, type ReconnectResultParams } from './classes/reconnect';
import { Recording, type RecordStartParams, type RecordStateParams, type RecordStopParams } from './classes/recording';
import { ScreenShare, type ScreenShareStoppedParams } from './classes/screen-share';
import { Sync } from './classes/sync';
import { SyncTabBanner } from './classes/sync-tab-banner';
import {
	AnalyticsType,
	AnalyticsSection,
	AnalyticsElement,
	AnalyticsStatus,
	AnalyticsSubSection,
	AnalyticsStorageType,
} from './const';
import { type BaseCallParams, type BaseCallTypeParams } from './types';
import { normalizeChatId, safeDecode } from './utils';

export { shouldSendToggleMicrophone, toAnalyticsErrorStatus } from './utils';
export type { ToggleMicrophoneCommand } from './utils';

export class Analytics
{
	static #instance: Analytics;
	static AnalyticsType = AnalyticsType;
	static AnalyticsStatus = AnalyticsStatus;
	static AnalyticsSection = AnalyticsSection;
	static AnalyticsElement = AnalyticsElement;
	static AnalyticsSubSection = AnalyticsSubSection;
	static AnalyticsStorageType = AnalyticsStorageType;

	copilot: Copilot = new Copilot();
	sync: Sync = new Sync();
	syncTabBanner: SyncTabBanner = new SyncTabBanner();

	#callLifecycle: CallLifecycle = new CallLifecycle();
	#reconnect: Reconnect = new Reconnect();
	#screenShare: ScreenShare = new ScreenShare();
	#recording: Recording = new Recording();
	#callWindow: CallWindow = new CallWindow();
	#moderation: Moderation = new Moderation();
	#documents: Documents = new Documents();
	#chatCallClick: ChatCallClick = new ChatCallClick();
	#background: Background = new Background();

	static getInstance(): Analytics
	{
		if (!this.#instance)
		{
			this.#instance = new this();
		}

		return this.#instance;
	}

	safeDecode(str: string): string
	{
		return safeDecode(str);
	}

	onScreenShareBtnClick(params: BaseCallTypeParams): void
	{
		this.#screenShare.onScreenShareBtnClick(params);
	}

	onScreenShareStarted(params: BaseCallTypeParams): void
	{
		this.#screenShare.onScreenShareStarted(params);
	}

	onScreenShareStopped(params: ScreenShareStoppedParams): void
	{
		this.#screenShare.onScreenShareStopped(params);
	}

	onAnswerConference(params: BaseCallParams): void
	{
		this.#callLifecycle.onAnswerConference(params);
	}

	onDeclineConference(params: BaseCallParams): void
	{
		this.#callLifecycle.onDeclineConference(params);
	}

	onStartVideoconf(params: StartVideoconfParams): void
	{
		this.#callLifecycle.onStartVideoconf(params);
	}

	onJoinVideoconf(params: JoinVideoconfParams): void
	{
		this.#callLifecycle.onJoinVideoconf(params);
	}

	onStartCall(params: StartCallParams): void
	{
		this.#callLifecycle.onStartCall(params);
	}

	onStartCallError(params: StartCallErrorParams): void
	{
		this.#callLifecycle.onStartCallError(params);
	}

	onJoinCall(params: JoinCallParams): void
	{
		this.#callLifecycle.onJoinCall(params);
	}

	onJoinCallError(params: JoinCallErrorParams): void
	{
		this.#callLifecycle.onJoinCallError(params);
	}

	onReconnect(params: ReconnectParams): void
	{
		this.#reconnect.onReconnect(params);
	}

	/**
	 * The outcome of a reconnect series, sent once per series. `status` carries the outcome itself,
	 * so the reason the series started travels in `p3`; otherwise `success` and `not_recovered`
	 * would not say what they are about. Underscores of the reason become hyphens in `p3`: a value
	 * of p1-p5 with two of them drops the whole event, and the `msg_` prefix already spends the
	 * only one allowed. A series that started without a reason leaves the key out altogether, the
	 * same way the initiation does.
	 */
	onReconnectResult(params: ReconnectResultParams): void
	{
		this.#reconnect.onReconnectResult(params);
	}

	onInviteUser(params: InviteUserParams): void
	{
		this.#callWindow.onInviteUser(params);
	}

	onDisconnectCall(params: DisconnectCallParams): void
	{
		this.#callLifecycle.onDisconnectCall(params);
	}

	onFinishCall(params: FinishCallParams): void
	{
		this.#callLifecycle.onFinishCall(params);
	}

	onRecordBtnClick(params: BaseCallTypeParams): void
	{
		this.#recording.onRecordBtnClick(params);
	}

	onRecordStart(params: RecordStartParams): void
	{
		this.#recording.onRecordStart(params);
	}

	onRecordPaused(params: RecordStateParams): void
	{
		this.#recording.onRecordPaused(params);
	}

	onRecordResumed(params: RecordStateParams): void
	{
		this.#recording.onRecordResumed(params);
	}

	onRecordDelete(params: RecordStateParams): void
	{
		this.#recording.onRecordDelete(params);
	}

	onRecordStop(params: RecordStopParams): void
	{
		this.#recording.onRecordStop(params);
	}

	onCloudRecordPopupShow(params: BaseCallParams & { popupType: string }): void
	{
		this.#recording.onCloudRecordPopupShow(params);
	}

	onToggleCamera(params: ToggleCameraParams): void
	{
		this.#callWindow.onToggleCamera(params);
	}

	onToggleMicrophone(params: ToggleMicrophoneParams): void
	{
		this.#callWindow.onToggleMicrophone(params);
	}

	onClickUser(params: ClickUserParams): void
	{
		this.#callWindow.onClickUser(params);
	}

	onFloorRequest(params: BaseCallTypeParams): void
	{
		this.#callWindow.onFloorRequest(params);
	}

	onShowChat(params: BaseCallTypeParams): void
	{
		this.#callWindow.onShowChat(params);
	}

	onDocumentBtnClick(params: BaseCallTypeParams): void
	{
		this.#documents.onDocumentBtnClick(params);
	}

	onDocumentCreate(params: DocumentWithTypeParams): void
	{
		this.#documents.onDocumentCreate(params);
	}

	onDocumentClose(params: DocumentWithTypeParams): void
	{
		this.#documents.onDocumentClose(params);
	}

	onDocumentUpload(params: DocumentWithTypeParams): void
	{
		this.#documents.onDocumentUpload(params);
	}

	onLastResumeOpen(params: BaseCallTypeParams): void
	{
		this.#documents.onLastResumeOpen(params);
	}

	normalizeChatId(chatId: string | undefined): string | number
	{
		return normalizeChatId(chatId);
	}

	onChatHeaderStartCallClick(params: ChatCallClickParams): void
	{
		this.#chatCallClick.onChatHeaderStartCallClick(params);
	}

	onContextMenuStartCallClick(params: ContextMenuCallClickParams): void
	{
		this.#chatCallClick.onContextMenuStartCallClick(params);
	}

	onStartConferenceClick(params: ConferenceClickParams): void
	{
		this.#chatCallClick.onStartConferenceClick(params);
	}

	onChatCreationMessageStartCallClick(params: ConferenceClickParams): void
	{
		this.#chatCallClick.onChatCreationMessageStartCallClick(params);
	}

	onChatStartConferenceClick(params: ConferenceClickParams): void
	{
		this.#chatCallClick.onChatStartConferenceClick(params);
	}

	onJoinConferenceClick(params: BaseCallParams): void
	{
		this.#chatCallClick.onJoinConferenceClick(params);
	}

	onStartCallMessageClick(params: ChatMessageCallClickParams): void
	{
		this.#chatCallClick.onStartCallMessageClick(params);
	}

	onFinishCallMessageClick(params: ChatMessageCallClickParams): void
	{
		this.#chatCallClick.onFinishCallMessageClick(params);
	}

	onOpenCallSettings(params: BaseCallTypeParams): void
	{
		this.#callWindow.onOpenCallSettings(params);
	}

	onCallSettingsChanged(params: SettingTypeParams): void
	{
		this.#moderation.onCallSettingsChanged(params);
	}

	onTurnOffAllParticipansStream(params: StreamTypeParams): void
	{
		this.#moderation.onTurnOffAllParticipansStream(params);
	}

	onTurnOffParticipantStream(params: SettingTypeParams): void
	{
		this.#moderation.onTurnOffParticipantStream(params);
	}

	onAllowPermissionToSpeakResponse(params: BaseCallTypeParams): void
	{
		this.#moderation.onAllowPermissionToSpeakResponse(params);
	}

	onDisallowPermissionToSpeakResponse(params: BaseCallTypeParams): void
	{
		this.#moderation.onDisallowPermissionToSpeakResponse(params);
	}

	onBackgroundUnavailable(params: BackgroundUnavailableParams): void
	{
		this.#background.onBackgroundUnavailable(params);
	}

	onBackgroundEffectChange(params: BackgroundEffectParams): void
	{
		this.#background.onBackgroundEffectChange(params);
	}

	onBackgroundError(params: BackgroundErrorParams): void
	{
		this.#background.onBackgroundError(params);
	}

	onBackgroundPromoShow(params: BackgroundBaseParams = {}): void
	{
		this.#background.onBackgroundPromoShow(params);
	}

	onBackgroundPromoClose(params: BackgroundBaseParams = {}): void
	{
		this.#background.onBackgroundPromoClose(params);
	}

	onBackgroundPromoSettingsOpen(params: BackgroundBaseParams = {}): void
	{
		this.#background.onBackgroundPromoSettingsOpen(params);
	}
}
