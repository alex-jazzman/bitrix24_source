import { JNWidgetTitleParams } from '../../../../../../../../../mobile/dev/janative/api';
import { ForwardMessageIds } from '../../controller/dialog/lib/reply-manager/types/reply-manager';
import { DialogId } from '../../types/common';

declare type DialogOpenOptions = {
	dialogId: string,
	messageId?: string | number,
	withMessageHighlight?: boolean,
	dialogTitleParams?: DialogTitleParams, /* @deprecated */
	forwardMessageIds?: ForwardMessageIds,
	chatType?: string,
	userCode?: string, // for openlines dialog only
	sessionId?: number, // for openlines dialog only
	fallbackUrl?: string, // for openlines dialog only
	parentWidget?: object,
	botContextData?: object,
	/** @deprecated */
	navigationTab?: string,
	changeMessengerTab?: boolean,
	/**
	 * the context of opening a chat
	 * @see OpenDialogContextType
	 */
	context: string,
	integrationSettings: ChatIntegrationSettings,
	actionsAfterOpen: DialogOptionActionsAfterOpen,
	/** labels of the screen that opens the dialog for the open_chat event, e.g. the voice widget */
	analytics?: DialogOpenAnalytics,
}

declare type DialogOpenAnalytics = {
	origin: 'voiceWidget',
	openSource: 'drawer',
	state: string,
	section?: string,
	subSection?: string,
}

/**
 * DialogOpener.openLine asks the messenger by EventType.messenger.getOpenLineParams.
 * An opener older than version 5 does not send nativeDialogSupported.
 */
declare type OpenLineParamsRequest = {
	userCode?: string,
	sessionId?: number,
	dialogTitleParams?: DialogTitleParams,
	nativeDialogSupported?: boolean,
};

/**
 * The messenger answers with the native dialog or its refusal when the opener supports it
 * and the flag is on, otherwise with the WebView params.
 */
declare type OpenLineParamsResponse =
	| { nativeDialog: { dialogId: DialogId } }
	| { error: { code: string, text: string } }
	| { data: { DIALOG_ID: DialogId | 0 } };

type DialogOptionActionsAfterOpen = [
	{
		type: string,
		messageId: string | number,
	},
]

declare type DialogTitleParams = {
	name?: string,
	description?: string,
	avatar?: string,
	color?: string,
	chatType?: DialogTitleParamsChatType,
}

declare type DialogTitleParamsChatType = 'lines' | 'open'

export type ChatIntegrationSettings = {
	relatedEntity: RelatedEntityData,
	header: ChatHeaderIntegrationConfig,
	sidebar: SidebarHeaderIntegrationConfig,
	message: MessageIntegrationConfig,
};

export type ChatHeaderIntegrationConfig = {
	title: {
		params: JNWidgetTitleParams,
		controller: ChatIntegrationControllerConfig,
	},
	buttons: {
		controller: ChatIntegrationControllerConfig,
	},
};

export type SidebarHeaderIntegrationConfigParams = {
	headerContextMenuItems?: string[],
	primaryActionButtons?: string[],
	avatarProps?: AvatarBaseProps,
};

export type SidebarHeaderIntegrationConfig = {
	enabled: boolean,
	params?: SidebarHeaderIntegrationConfigParams
};

export type MessageIntegrationConfig = {
	contextMenu: {
		controller: ChatIntegrationControllerConfig,
	},
};

export type ChatIntegrationControllerConfig = {
	extensionName: string,
	className: string,
};

export type RelatedEntityData = {
	type: string,
	id: string | number,
	customData: object,
};
