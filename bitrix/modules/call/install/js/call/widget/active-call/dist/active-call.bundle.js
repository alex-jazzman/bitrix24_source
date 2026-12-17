/* eslint-disable */
this.BX = this.BX || {};
this.BX.Call = this.BX.Call || {};
(function (exports, main_core, main_core_events, ui_dialogs_messagebox, ui_vue3, im_public, im_v2_component_elements_avatar, im_v2_component_elements_button, im_v2_component_elements_chatTitle, im_v2_const, im_v2_lib_utils, im_v2_lib_desktop, im_v2_provider_service_chat, call_application_conferenceChannel, call_lib_analytics, call_lib_callManager) {
	'use strict';

	function isConferenceWindow(targetWindow, code) {
		const expectedUrl = new URL(im_v2_lib_utils.Utils.conference.getUrlByCode(code), window.location.href);
		const actualUrl = new URL(targetWindow.location.href, window.location.href);
		return targetWindow.name === im_v2_lib_utils.Utils.conference.getWindowNameByCode(code) && actualUrl.origin === expectedUrl.origin && actualUrl.pathname.replace(/\/$/, '') === expectedUrl.pathname.replace(/\/$/, '');
	}
	const ActiveCall = ui_vue3.defineComponent({
		name: 'ActiveCall',
		components: {
			ChatAvatar: im_v2_component_elements_avatar.ChatAvatar,
			ChatTitle: im_v2_component_elements_chatTitle.ChatTitle,
			ChatButton: im_v2_component_elements_button.ChatButton
		},
		props: {
			item: {
				type: Object,
				required: true
			}
		},
		emits: ['click'],
		setup() {
			return {};
		},
		computed: {
			AvatarSize: () => im_v2_component_elements_avatar.AvatarSize,
			ButtonSize: () => im_v2_component_elements_button.ButtonSize,
			ButtonColor: () => im_v2_component_elements_button.ButtonColor,
			ButtonIcon: () => im_v2_component_elements_button.ButtonIcon,
			activeCall() {
				return this.item;
			},
			dialog() {
				return this.$store.getters['chats/get'](this.activeCall.dialogId, true);
			},
			isConference() {
				return this.dialog.type === im_v2_const.ChatType.videoconf;
			},
			preparedName() {
				return main_core.Text.decode(this.activeCall.name);
			},
			anotherDeviceColorScheme() {
				return {
					backgroundColor: 'transparent',
					borderColor: '#bbde4d',
					iconColor: '#525c69',
					textColor: '#525c69',
					hoverColor: 'transparent'
				};
			},
			isTabWithActiveCall() {
				return this.$store.getters['recent/calls/hasActiveCall']() && Boolean(this.getCallManager().hasCurrentCall());
			},
			hasJoined() {
				return this.activeCall.state === im_v2_const.RecentCallStatus.joined;
			}
		},
		created() {
			this.isConferenceJoining = false;
			this.conferenceWindow = null;
			this.conferenceWindowOwned = false;
			if (this.hasJoined) {
				return;
			}
			if (this.isConference) {
				void this.getCallManager().syncActiveConferenceState(this.activeCall.dialogId, this.activeCall.call.uuid, this.dialog.public.code);
				return;
			}
			void this.getCallManager().syncActiveCallState(this.activeCall.dialogId, this.activeCall.call.uuid);
		},
		beforeUnmount() {
			this.closeConferenceWindow();
		},
		methods: {
			async onJoinClick() {
				main_core_events.EventEmitter.emit(im_v2_const.EventType.call.onJoinFromRecentItem);
				if (this.isConference) {
					call_lib_analytics.Analytics.getInstance().onJoinConferenceClick({
						callId: this.activeCall.call.uuid || this.activeCall.call.id
					});
					await this.openConferenceFromRecent(true);
					return;
				}
				const hasThisActiveCall = await this.getCallManager().sendBroadcastRequest(this.activeCall.call.uuid);
				if (hasThisActiveCall) {
					return;
				}
				this.getCallManager().joinCall(this.activeCall.call.id, this.activeCall.call.uuid, this.activeCall.dialogId);
			},
			async onBackToCallClick() {
				if (this.isConference) {
					await this.openConferenceFromRecent();
					return;
				}
				const hasThisActiveCall = await this.getCallManager().sendBroadcastRequest(this.activeCall.call.uuid);
				if (hasThisActiveCall) {
					return;
				}
				if (this.dialog.type === im_v2_const.ChatType.user) {
					new ui_dialogs_messagebox.MessageBox({
						title: this.loc('CALL_MULTI_DEVICE_DIALOG_TITLE'),
						message: this.loc('CALL_MULTI_DEVICE_DIALOG_MESSAGE'),
						buttons: ui_dialogs_messagebox.MessageBoxButtons.OK_CANCEL,
						okCaption: this.loc('CALL_MULTI_DEVICE_DIALOG_CONFIRM'),
						cancelCaption: this.loc('CALL_MULTI_DEVICE_DIALOG_CANCEL'),
						onOk: async messageBox => {
							await this.getCallManager().takeOverCall(this.activeCall.dialogId, this.activeCall.call.uuid);
							messageBox.close();
						}
					}).show();
					return;
				}
				this.getCallManager().joinCall(this.activeCall.call.id, this.activeCall.call.uuid, this.activeCall.dialogId);
			},
			async openConferenceFromRecent(releaseRingingSlot = false) {
				if (this.isConferenceJoining) {
					return;
				}
				this.isConferenceJoining = true;
				try {
					const isDesktop = im_v2_lib_desktop.DesktopManager.isDesktop();
					if (!isDesktop) {
						const knownCode = this.dialog.public.code;
						this.conferenceWindow = im_v2_lib_utils.Utils.conference.isValidCode(knownCode) ? window.open('', im_v2_lib_utils.Utils.conference.getWindowNameByCode(knownCode)) : window.open('about:blank', '_blank');
						this.conferenceWindowOwned = this.isConferenceWindowReserved();
						if (!this.conferenceWindow) {
							this.showConferenceJoinError();
							return;
						}
					}
					const code = await this.getConferenceCode();
					if (!code) {
						return;
					}
					const activeConferences = await call_application_conferenceChannel.ConferenceChannel.getInstance().sendRequest(code);
					if (activeConferences.some(call => call) || !isDesktop && !this.isConferenceWindowReserved(code)) {
						return;
					}
					if (releaseRingingSlot) {
						this.getCallManager().releaseRingingCallSlot();
					}
					await im_public.Messenger.openConference(isDesktop ? {
						code
					} : {
						code,
						window: this.conferenceWindow,
						windowOwned: this.conferenceWindowOwned
					});
					this.conferenceWindow = null;
				} catch {
					this.showConferenceJoinError();
				} finally {
					this.closeConferenceWindow();
					this.isConferenceJoining = false;
				}
			},
			isConferenceWindowReserved(code) {
				try {
					const conferenceWindow = this.conferenceWindow;
					return conferenceWindow !== null && !conferenceWindow.closed && (conferenceWindow.location.href === 'about:blank' || im_v2_lib_utils.Utils.conference.isValidCode(code) && isConferenceWindow(conferenceWindow, code));
				} catch {
					return false;
				}
			},
			closeConferenceWindow() {
				if (this.conferenceWindowOwned && this.isConferenceWindowReserved()) {
					this.conferenceWindow?.close();
				}
				this.conferenceWindow = null;
				this.conferenceWindowOwned = false;
			},
			async getConferenceCode() {
				if (im_v2_lib_utils.Utils.conference.isValidCode(this.dialog.public.code)) {
					return this.dialog.public.code;
				}
				try {
					await new im_v2_provider_service_chat.ChatService().loadChat(this.activeCall.dialogId, {
						silent: true
					});
					if (im_v2_lib_utils.Utils.conference.isValidCode(this.dialog.public.code)) {
						return this.dialog.public.code;
					}
				} catch {
					this.showConferenceJoinError();
					return null;
				}
				this.showConferenceJoinError();
				return null;
			},
			showConferenceJoinError() {
				const message = this.loc('CALL_LIST_RECENT_ACTIVE_CALL_JOIN_ERROR');
				new ui_dialogs_messagebox.MessageBox({
					message,
					buttons: ui_dialogs_messagebox.MessageBoxButtons.OK,
					popupOptions: {
						closeByEsc: true,
						ariaLabel: message,
						focusTrap: {
							initialFocus: true
						}
					}
				}).show();
			},
			onClick(event) {
				const recentItem = this.$store.getters['recent/get'](this.activeCall.dialogId);
				if (!recentItem) {
					return;
				}
				this.$emit('click', {
					item: recentItem,
					$event: event
				});
			},
			returnToCall() {
				if (!this.hasJoined) {
					return;
				}
				this.getCallManager().unfoldCurrentCall();
			},
			getCallManager() {
				return call_lib_callManager.CallManager.getInstance();
			},
			loc(phraseCode) {
				return this.$Bitrix.Loc.getMessage(phraseCode);
			}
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
	`
	});

	exports.ActiveCall = ActiveCall;

})(this.BX.Call.Widget = this.BX.Call.Widget || {}, BX, BX.Event, BX.UI.Dialogs, BX.Vue3, BX.Messenger.v2.Lib, BX.Messenger.v2.Component.Elements, BX.Messenger.v2.Component.Elements, BX.Messenger.v2.Component.Elements, BX.Messenger.v2.Const, BX.Messenger.v2.Lib, BX.Messenger.v2.Lib, BX.Messenger.v2.Service, BX.Messenger.Application, BX.Call.Lib, BX.Call.Lib);
//# sourceMappingURL=active-call.bundle.js.map
