import { Reflection } from 'main.core';
import { Messenger } from 'im.public';
import { DesktopApi } from 'im.v2.lib.desktop-api';
import { DesktopBxLink, LegacyDesktopBxLink } from 'im.v2.const';
import { DesktopManager } from 'im.v2.lib.desktop';
import { Utils } from 'im.v2.lib.utils';

import { Encoder } from '../classes/encoder';

import { type DesktopBxLinkKey, type LegacyDesktopBxLinkKey, type RawParams } from '../classes/event-handlers/bx-link';

// Default of the call_sync_invite_period option, used when call.core is not loaded
const DEFAULT_MAX_INVITE_PERIOD = 300_000;

// An external link must not re-invite longer than the portal allows.
// call.core is read through the global namespace to keep the desktop lib independent of it.
const getMaxInvitePeriod = (): number => {
	const getSyncCallInvitePeriod = Reflection.getClass('BX.Call.Util.getSyncCallInvitePeriod');
	const invitePeriod = getSyncCallInvitePeriod?.();

	return Number.isInteger(invitePeriod) && invitePeriod > 0 ? invitePeriod : DEFAULT_MAX_INVITE_PERIOD;
};

// The link comes from outside the messenger, so only the known options pass through.
const prepareCallOptions = (encodedCallOptions: ?string): ?{ invitePeriod: number } => {
	const { invitePeriod } = Encoder.decodeParamsJson(encodedCallOptions) ?? {};
	if (Number.isInteger(invitePeriod) && invitePeriod > 0)
	{
		return { invitePeriod: Math.min(invitePeriod, getMaxInvitePeriod()) };
	}

	return null;
};

const startVideoCall = (params: RawParams): void => {
	const withVideo = params.withVideo !== 'N';
	const callOptions = prepareCallOptions(params.callOptions);
	if (callOptions)
	{
		void Messenger.startVideoCall(params.dialogId, withVideo, callOptions);

		return;
	}

	void Messenger.startVideoCall(params.dialogId, withVideo);
};

export const BxLinkProcessor = {
	handleCommand(command: DesktopBxLinkKey, rawParams: ?RawParams): void
	{
		const params = rawParams ?? {};

		Object.entries(params).forEach(([key, value]) => {
			params[key] = decodeURIComponent(value);
		});

		if (command !== DesktopBxLink.openPage)
		{
			DesktopApi.activateWindow();
		}

		if (command === DesktopBxLink.chat)
		{
			const messageId = params.messageId ?? 0;
			void Messenger.openChat(params.dialogId, messageId);
		}
		else if (command === DesktopBxLink.lines)
		{
			const messageId = params.messageId ?? 0;
			void Messenger.openLines(params.dialogId, messageId);
		}
		else if (command === DesktopBxLink.conference)
		{
			void DesktopManager.getInstance().openConference(params.code);
		}
		else if (command === DesktopBxLink.call)
		{
			startVideoCall(params);
		}
		else if (command === DesktopBxLink.phone)
		{
			const decodedParams = Encoder.decodeParamsJson(params.phoneParams);
			void Messenger.startPhoneCall(params.number, decodedParams);
		}
		else if (command === DesktopBxLink.callList)
		{
			const decodedParams = Encoder.decodeParamsJson(params.callListParams);
			void Messenger.startCallList(params.callListId, decodedParams);
		}
		else if (command === DesktopBxLink.notifications)
		{
			void Messenger.openNotifications();
		}
		else if (command === DesktopBxLink.recentSearch)
		{
			void Messenger.openRecentSearch();
		}
		else if (command === DesktopBxLink.copilot)
		{
			void Messenger.openCopilot(params.dialogId);
		}
		else if (command === DesktopBxLink.collab)
		{
			const { dialogId, compactMode, recentType } = params;
			void Messenger.openCollab(dialogId, { compactMode: Encoder.decodeParamsJson(compactMode), recentType });
		}
		else if (command === DesktopBxLink.channel)
		{
			void Messenger.openChannel(params.dialogId);
		}
		else if (command === DesktopBxLink.taskComments)
		{
			const messageId = params.messageId ?? 0;
			void Messenger.openTaskComments(params.dialogId, messageId);
		}
		else if (command === DesktopBxLink.settings)
		{
			void Messenger.openSettings({ onlyPanel: params.section });
		}
		else if (command === DesktopBxLink.chatCreation)
		{
			void Messenger.openChatCreation(params.chatType);
		}
		else if (command === DesktopBxLink.chatUpdate)
		{
			const { dialogId } = params;
			void Messenger.openChatUpdate(dialogId);
		}
		else if (command === DesktopBxLink.openLayout)
		{
			const { id, entityId } = params;

			void Messenger.openNavigationItem({
				id,
				entityId,
			});
		}
		else if (command === DesktopBxLink.timeManager)
		{
			BX.Timeman?.Monitor?.openReport();
		}
		else if (command === DesktopBxLink.openTab)
		{
			DesktopApi.setActiveTab();
		}
		else if (command === DesktopBxLink.openPage)
		{
			const options = Encoder.decodeParamsJson(params.options);
			DesktopApi.openPage(options.url, options.options);
		}
		else if (command === DesktopBxLink.botContext)
		{
			const { dialogId, context } = params;
			const decodedContext = Encoder.decodeParamsJson(context);

			void Messenger.openChatWithBotContext(dialogId, decodedContext);
		}
	},
	handleLegacyCommand(command: LegacyDesktopBxLinkKey, rawParams: ?RawParams): void
	{
		const params = rawParams ?? {};

		Object.entries(params).forEach(([key, value]) => {
			params[key] = decodeURIComponent(value);
		});

		if (command === LegacyDesktopBxLink.messenger)
		{
			if (params.dialog)
			{
				void Messenger.openChat(params.dialog);
			}
			else if (params.chat)
			{
				const dialogId = Utils.dialog.buildChatDialogId(params.chat);
				void Messenger.openChat(dialogId);
			}
			else
			{
				void Messenger.openChat();
			}
		}
		else if (command === LegacyDesktopBxLink.chat && params.id)
		{
			const dialogId = Utils.dialog.buildChatDialogId(params.id);
			void Messenger.openChat(dialogId);
		}
		else if (command === LegacyDesktopBxLink.notify)
		{
			void Messenger.openNotifications();
		}
		else if (command === LegacyDesktopBxLink.callTo)
		{
			if (params.video)
			{
				void Messenger.startVideoCall(params.video);
			}
			else if (params.audio)
			{
				void Messenger.startVideoCall(params.audio, false);
			}
			else if (params.phone)
			{
				void Messenger.startPhoneCall(params.phone);
			}
		}
		else if (command === LegacyDesktopBxLink.callList)
		{
			void Messenger.openRecentSearch();
		}
	},
};
