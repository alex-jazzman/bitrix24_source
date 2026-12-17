import { Text } from 'main.core';
import { EventEmitter } from 'main.core.events';
import { MessageBox, MessageBoxButtons } from 'ui.dialogs.messagebox';
import { defineComponent, type PropType } from 'ui.vue3';

import { Messenger } from 'im.public';
import { ChatAvatar, AvatarSize } from 'im.v2.component.elements.avatar';
import {
	ChatButton,
	ButtonSize,
	ButtonColor,
	ButtonIcon,
	type CustomColorScheme,
} from 'im.v2.component.elements.button';
import { ChatTitle } from 'im.v2.component.elements.chat-title';
import { ChatType, RecentCallStatus, EventType } from 'im.v2.const';
import { Utils } from 'im.v2.lib.utils';
import { DesktopManager } from 'im.v2.lib.desktop';
import { type ImModelCallItem, type ImModelChat, type ImModelRecentItem } from 'im.v2.model';
import { ChatService } from 'im.v2.provider.service.chat';

import { ConferenceChannel } from 'call.application.conference-channel';
import { Analytics as CallAnalytics } from 'call.lib.analytics';
import { CallManager } from 'call.lib.call-manager';

import './css/active-call.css';

type ConferenceWindowFields = {
	isConferenceJoining: boolean;
	conferenceWindow: Window | null;
	conferenceWindowOwned: boolean;
};

type ActiveCallClickPayload = {
	item: ImModelRecentItem;
	$event: MouseEvent;
};

// im.public reads `windowOwned` too, its Flow signature lists only `code`, `link` and `window`
type ConferenceOpenOptions = Parameters<typeof Messenger.openConference>[0];

// the numeric fallback is sent as is, the signature lists only the string room identifier
type JoinConferenceClickParams = Parameters<CallAnalytics['onJoinConferenceClick']>[0];

// the im model carries a numeric call id, the signature lists a string and the id is passed on as is
type JoinCallId = Parameters<CallManager['joinCall']>[0];

function isConferenceWindow(targetWindow: Window, code: string): boolean
{
	const expectedUrl = new URL(Utils.conference.getUrlByCode(code) as string, window.location.href);
	const actualUrl = new URL(targetWindow.location.href, window.location.href);

	return targetWindow.name === Utils.conference.getWindowNameByCode(code)
		&& actualUrl.origin === expectedUrl.origin
		&& actualUrl.pathname.replace(/\/$/, '') === expectedUrl.pathname.replace(/\/$/, '')
	;
}

// @vue/component
export const ActiveCall = defineComponent({
	name: 'ActiveCall',
	components: { ChatAvatar, ChatTitle, ChatButton },
	props: {
		item: {
			type: Object as PropType<ImModelCallItem>,
			required: true,
		},
	},
	emits: ['click'],
	setup(): ConferenceWindowFields
	{
		// Only declares the fields created() assigns: as setup bindings they would go through proxyRefs,
		// which reads `__v_isRef` of the conference window and throws once it is cross-origin
		return {} as ConferenceWindowFields;
	},
	computed: {
		AvatarSize: () => AvatarSize,
		ButtonSize: () => ButtonSize,
		ButtonColor: () => ButtonColor,
		ButtonIcon: () => ButtonIcon,
		activeCall(): ImModelCallItem
		{
			return this.item;
		},
		dialog(): ImModelChat
		{
			return this.$store.getters['chats/get'](this.activeCall.dialogId, true);
		},
		isConference(): boolean
		{
			return this.dialog.type === ChatType.videoconf;
		},
		preparedName(): string
		{
			return Text.decode(this.activeCall.name);
		},
		anotherDeviceColorScheme(): Omit<CustomColorScheme, 'textHoverColor'>
		{
			return {
				backgroundColor: 'transparent',
				borderColor: '#bbde4d',
				iconColor: '#525c69',
				textColor: '#525c69',
				hoverColor: 'transparent',
			};
		},
		isTabWithActiveCall(): boolean
		{
			return (
				this.$store.getters['recent/calls/hasActiveCall']()
				&& Boolean(this.getCallManager().hasCurrentCall())
			);
		},
		hasJoined(): boolean
		{
			return this.activeCall.state === RecentCallStatus.joined;
		},
	},
	created()
	{
		this.isConferenceJoining = false;
		this.conferenceWindow = null;
		this.conferenceWindowOwned = false;

		if (this.hasJoined)
		{
			return;
		}

		if (this.isConference)
		{
			void this.getCallManager().syncActiveConferenceState(
				this.activeCall.dialogId,
				this.activeCall.call.uuid,
				this.dialog.public.code,
			);

			return;
		}

		void this.getCallManager().syncActiveCallState(this.activeCall.dialogId, this.activeCall.call.uuid);
	},
	beforeUnmount()
	{
		this.closeConferenceWindow();
	},
	methods: {
		async onJoinClick()
		{
			EventEmitter.emit(EventType.call.onJoinFromRecentItem);

			if (this.isConference)
			{
				CallAnalytics.getInstance().onJoinConferenceClick({
					// The room identifier, as everywhere else in analytics; the numeric one stands
					// behind it because this event builds `p5` itself and an empty tail would be sent.
					callId: this.activeCall.call.uuid || this.activeCall.call.id,
				} as JoinConferenceClickParams);

				await this.openConferenceFromRecent(true);

				return;
			}

			const hasThisActiveCall = await this.getCallManager().sendBroadcastRequest(this.activeCall.call.uuid);
			if (hasThisActiveCall)
			{
				return;
			}

			this.getCallManager().joinCall(
				this.activeCall.call.id as unknown as JoinCallId,
				this.activeCall.call.uuid,
				this.activeCall.dialogId,
			);
		},
		async onBackToCallClick()
		{
			if (this.isConference)
			{
				await this.openConferenceFromRecent();

				return;
			}

			const hasThisActiveCall = await this.getCallManager().sendBroadcastRequest(this.activeCall.call.uuid);

			if (hasThisActiveCall)
			{
				return;
			}

			if (this.dialog.type === ChatType.user)
			{
				new MessageBox({
					title: this.loc('CALL_MULTI_DEVICE_DIALOG_TITLE'),
					message: this.loc('CALL_MULTI_DEVICE_DIALOG_MESSAGE'),
					buttons: MessageBoxButtons.OK_CANCEL,
					okCaption: this.loc('CALL_MULTI_DEVICE_DIALOG_CONFIRM'),
					cancelCaption: this.loc('CALL_MULTI_DEVICE_DIALOG_CANCEL'),
					onOk: async (messageBox: MessageBox) => {
						await this.getCallManager().takeOverCall(this.activeCall.dialogId, this.activeCall.call.uuid);

						messageBox.close();
					},
				}).show();

				return;
			}

			this.getCallManager().joinCall(
				this.activeCall.call.id as unknown as JoinCallId,
				this.activeCall.call.uuid,
				this.activeCall.dialogId,
			);
		},
		async openConferenceFromRecent(releaseRingingSlot: boolean = false)
		{
			if (this.isConferenceJoining)
			{
				return;
			}

			this.isConferenceJoining = true;
			try
			{
				const isDesktop = DesktopManager.isDesktop();
				if (!isDesktop)
				{
					const knownCode = this.dialog.public.code;
					this.conferenceWindow = Utils.conference.isValidCode(knownCode)
						? window.open('', Utils.conference.getWindowNameByCode(knownCode) as string)
						: window.open('about:blank', '_blank');

					this.conferenceWindowOwned = this.isConferenceWindowReserved();
					if (!this.conferenceWindow)
					{
						this.showConferenceJoinError();

						return;
					}
				}

				const code = await this.getConferenceCode();
				if (!code)
				{
					return;
				}

				const activeConferences = await ConferenceChannel.getInstance().sendRequest(code);
				if (activeConferences.some((call) => call) || (!isDesktop && !this.isConferenceWindowReserved(code)))
				{
					return;
				}

				if (releaseRingingSlot)
				{
					this.getCallManager().releaseRingingCallSlot();
				}

				await Messenger.openConference(
					isDesktop
						? { code }
						: ({
							code,
							window: this.conferenceWindow,
							windowOwned: this.conferenceWindowOwned,
						} as ConferenceOpenOptions),
				);
				this.conferenceWindow = null;
			}
			catch
			{
				this.showConferenceJoinError();
			}
			finally
			{
				this.closeConferenceWindow();
				this.isConferenceJoining = false;
			}
		},
		isConferenceWindowReserved(code?: string): boolean
		{
			try
			{
				const conferenceWindow = this.conferenceWindow;

				return conferenceWindow !== null
					&& !conferenceWindow.closed
					&& (conferenceWindow.location.href === 'about:blank'
						|| (Utils.conference.isValidCode(code as string)
							&& isConferenceWindow(conferenceWindow, code as string)))
				;
			}
			catch
			{
				return false;
			}
		},
		closeConferenceWindow()
		{
			if (this.conferenceWindowOwned && this.isConferenceWindowReserved())
			{
				this.conferenceWindow?.close();
			}
			this.conferenceWindow = null;
			this.conferenceWindowOwned = false;
		},
		async getConferenceCode(): Promise<string | null | undefined>
		{
			if (Utils.conference.isValidCode(this.dialog.public.code))
			{
				return this.dialog.public.code;
			}

			try
			{
				await new ChatService().loadChat(this.activeCall.dialogId, { silent: true });
				if (Utils.conference.isValidCode(this.dialog.public.code))
				{
					return this.dialog.public.code;
				}
			}
			catch
			{
				this.showConferenceJoinError();

				return null;
			}

			this.showConferenceJoinError();

			return null;
		},
		showConferenceJoinError()
		{
			const message = this.loc('CALL_LIST_RECENT_ACTIVE_CALL_JOIN_ERROR');
			new MessageBox({
				message,
				buttons: MessageBoxButtons.OK,
				popupOptions: {
					closeByEsc: true,
					ariaLabel: message,
					focusTrap: { initialFocus: true },
				},
			}).show();
		},
		onClick(event: MouseEvent)
		{
			const recentItem: ImModelRecentItem | null = this.$store.getters['recent/get'](this.activeCall.dialogId);
			if (!recentItem)
			{
				return;
			}
			this.$emit('click', { item: recentItem, $event: event } satisfies ActiveCallClickPayload);
		},
		returnToCall()
		{
			if (!this.hasJoined)
			{
				return;
			}

			this.getCallManager().unfoldCurrentCall();
		},
		getCallManager(): CallManager
		{
			return CallManager.getInstance();
		},
		loc(phraseCode: string): string
		{
			return this.$Bitrix.Loc.getMessage(phraseCode);
		},
	},
	template: `
		<div :data-id="activeCall.dialogId" class="bx-im-list-recent-item__wrap bx-im-list-recent-active-call-item__wrap">
			<div @click="onClick" class="bx-im-list-recent-item__container bx-im-list-recent-active-call__container">
				<div class="bx-im-list-recent-item__avatar_container">
					<ChatAvatar 
						:avatarDialogId="activeCall.dialogId" 
						:contextDialogId="activeCall.dialogId" 
						:size="AvatarSize.XL" 
					/>
				</div>
				<div class="bx-im-list-recent-item__content_container">
					<div class="bx-im-list-recent-active-call__title_container">
						<ChatTitle :text="preparedName" />
						<div class="bx-im-list-recent-active-call__title_icon"></div>
					</div>
					<div v-if="!hasJoined" class="bx-im-list-recent-active-call__actions_container">
						<div class="bx-im-list-recent-active-call__actions_item --join">
							<ChatButton @click.stop="onJoinClick" :size="ButtonSize.M" :color="ButtonColor.Success" :isRounded="true" :text="loc('CALL_LIST_RECENT_ACTIVE_CALL_JOIN')" />
						</div>
					</div>
					<div v-else-if="hasJoined && isTabWithActiveCall" class="bx-im-list-recent-active-call__actions_container">
						<div class="bx-im-list-recent-active-call__actions_item --return">
							<ChatButton @click.stop="returnToCall" :size="ButtonSize.M" :color="ButtonColor.Success" :isRounded="true" :text="loc('CALL_LIST_RECENT_ACTIVE_CALL_RETURN')" />
						</div>
					</div>
					<div v-else-if="hasJoined && !isTabWithActiveCall" class="bx-im-list-recent-active-call__actions_container">
						<div class="bx-im-list-recent-active-call__actions_item --another-device">
							<ChatButton :size="ButtonSize.M" @click.stop="onBackToCallClick" :customColorScheme="anotherDeviceColorScheme" :isRounded="true" :text="loc('CALL_LIST_RECENT_ACTIVE_CALL_ANOTHER_DEVICE')" />
						</div>
					</div>
				</div>
			</div>
		</div>
	`,
});
