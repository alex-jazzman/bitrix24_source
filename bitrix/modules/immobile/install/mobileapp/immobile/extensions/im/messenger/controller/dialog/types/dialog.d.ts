import {DialogId} from '../../../types/common';
import {DialoguesModelState} from '../../../model/dialogues/src/types';
import {MessengerCoreStore} from '../../../core/types/store';
import {IServiceLocator} from '../../../lib/di/service-locator/types';
import {ForwardMessageIds} from '../lib/reply-manager/types/reply-manager';
import {AvatarDetail} from "../../../lib/element/chat-avatar/chat-avatar";
import {ReactionLottieUrlMap, ReactionPngUrlMap, ReactionSvgUrlMap} from "../../../lib/reaction-manager/types";
import {DialogHeaderButton} from "../lib/header/buttons/buttons/extension";
import {ChatIntegrationSettings} from "../../../api/dialog-opener/dialog-opener";

declare type DialogOpenOptions = {
	dialogId: string,
	messageId?: string | number,
	withMessageHighlight?: boolean,
	dialogTitleParams?: DialogTitleParams,
	forwardMessageIds?: ForwardMessageIds,
	chatType?: string,
	userCode?: string, // for openlines dialog only
	fallbackUrl?: string, // for openlines dialog only
	botContextData?: string,
	/**
	 * the context of opening a chat
	 * @see OpenDialogContextType
	 */
	context: string,
	onClose?: function,
	/**
	 * lets the caller present the refusal to load the chat itself: answering true skips the
	 * standard toast of the manager for this error. Without the option the manager behaves
	 * exactly as before
	 */
	onOpenError?: (error: DialogOpenError) => boolean,
	makeTabActive?: boolean,
	skipNestedStrategy?: boolean,
	/**
	 * asked right before the open would reach the screen: answering true drops it. Lets a
	 * caller that has stopped waiting for the open - the nested strategy past its timeout -
	 * keep a late one from landing over what the user is looking at by then. Without the
	 * option the manager behaves exactly as before
	 */
	shouldCancelOpen?: () => boolean,
}

declare type DialogOpenError = Array<{ code: string, message?: string }> | Error

declare type DialogOpenOptimisticOptions = {
	onClose?: () => void,
	loadingPromise: Promise<{ chatId: number }>,
	chatType: string,
	integrationSettings?: ChatIntegrationSettings,
}

declare type DialogCreateOptimisticWidgetOptions = {
	titleParams: Object,
	rightButtons: Array<DialogHeaderButton>,
	background: object,
}

declare type DialogTitleParams = {
	name?: string,
	description?: string,
	avatar?: string,
	color?: string,
	chatType?: DialogTitleParamsChatType,
}

declare type DialogWidgetReactionSettings = {
	lottie: ReactionLottieUrlMap,
	svg?: ReactionSvgUrlMap,
	png?: ReactionPngUrlMap,
	currentUserAvatar: DialogReactionSettingCurrentUserAvatar,
	version?: number,
	isMultiSelection?: boolean,
}
declare type DialogReactionSettingCurrentUserAvatar = {
	defaultIconSvg?: string,
	imageUrl?: string,
	avatar: AvatarDetail,
}

declare type DialogTitleParamsChatType = 'lines' | 'open'

declare type DialogEvents = {
	chatLoad: [DialoguesModelState],
	beforeFirstPageRenderFromServer: [DialoguesModelState],
	afterFirstPageRenderFromServer: {},
}

declare interface IDialogEmitter
{
	on<T extends keyof DialogEvents>(eventName: T, handler: (...args: DialogEvents[T]) => void): this;
	emit<T extends keyof DialogEvents>(eventName: T,...args: DialogEvents[T]): Promise<void>;
}

declare type DialogLocatorServices = Partial<{
	'configurator': DialogConfigurator,
	'context-manager': ContextManager,
	'date-calendar-jump': DateCalendarJump,
	'chat-service': ChatService,
	'disk-service': DiskService,
	'mention-manager': MentionManager,
	'message-renderer': MessageRenderer,
	'message-service': MessageService,
	'pin-manager': PinManager,
	'reply-manager': ReplyManager,
	'select-manager': SelectManager,
	'draft-manager': DraftManager,
	'vote-manager': VoteManager,
	'action-button-manager': ActionButtonManager,
	'input-action-manager': InputActionManager,
	'audio-player': AudioPanel | AudioMessagePlayer,
	'text-field-manager': DialogTextFieldManager,
	'header-buttons': HeaderButtonsController,
	'openline-header-menu': OpenlineHeaderMenuController,
	'message-sender': MessageSender,
	'store': MessengerCoreStore,
	'view': DialogView,
	'emitter': DialogEmitter,
	'dialogId': DialogId,
	'dialogCode': string,
	'message-ui-converter': MessageUiConverter,
	'text-format-manager': TextFormatManager,
}>

declare type DialogSendAudioHandlerEventData = {
	duration: number
	localAudioUrl: string,
}

declare type DialogLocator = IServiceLocator<DialogLocatorServices>;
