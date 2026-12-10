import { BIcon } from 'ui.icon-set.api.vue';
import { BMenu, type MenuOptions } from 'ui.system.menu.vue';
import { RichMenuPopup } from 'ui.vue3.components.rich-menu';
import { Avatar } from 'ui.vue3.components.avatar';

import { ChatService } from '../../classes/chat-service';
import { OpenActionService } from '../../classes/open-action-service';
import { IconSetMixin } from '../../mixins/icon-set-mixin';
import { LocMixin } from '../../mixins/loc-mixin';
import { PopupPrefixId } from '../../user-mini-profile';
import { FirstAdminBadge } from './components/user-role/first-admin-badge/first-admin-badge';
import { UserRole } from './components/user-role/user-role';
import { UserStatusIcon } from './components/user-status-icon/user-status-icon';
import { UserStatusDescription } from './components/user-status-description/user-status-description';
import { UserTime } from './components/user-time/user-time';
import { UserAvatarTypeByRole } from './const';
import { UserStatus as UserStatusDict, UserRole as UserRoleCode } from '../../type';

import { type UserBaseInfoDataType } from './type';

import './style.css';

// @vue/component
export const UserBaseInfo = {
	name: 'UserBaseInfo',
	components: {
		BIcon,
		UserRole,
		UserStatusIcon,
		UserStatusDescription,
		RichMenuPopup,
		UserTime,
		Avatar,
		BMenu,
		FirstAdminBadge,
	},
	mixins: [LocMixin, IconSetMixin],
	props: {
		isShowExpand: {
			type: Boolean,
			default: false,
		},
		isExpanded: {
			type: Boolean,
			required: true,
		},
		userId: {
			type: Number,
			required: true,
		},
		info: {
			/** @type UserMiniProfileData['baseInfo'] */
			type: Object,
			required: true,
		},
		canChat: {
			type: Boolean,
			default: false,
		},
		isShowMapButton: {
			type: Boolean,
			default: false,
		},
		isMapView: {
			type: Boolean,
			default: false,
		},
		openChatInNewTab: {
			type: Boolean,
			default: false,
		},
		shownCount: {
			type: Number,
			default: 0,
		},
	},
	emits: ['expand', 'toggleView'],
	data(): UserBaseInfoDataType
	{
		return {
			isShowCallMenu: false,
			isSyncCallMenuItemEnabled: false,
		};
	},
	computed: {
		shouldShowStatus(): boolean
		{
			return Boolean(this.info.status) && !this.info.isSystemUser;
		},
		shouldShowUserTime(): boolean
		{
			return this.shouldShowStatus
				&& [UserStatusDict.Online, UserStatusDict.DoNotDisturb].includes(this.info.status.code);
		},
		shouldShowMessengerActionButtons(): boolean
		{
			return ChatService.isMessengerAvailable() && this.canChat;
		},
		shouldShowFirstAdminBadge(): boolean
		{
			return this.info.role === UserRoleCode.FirstAdmin;
		},
		shouldShowCallAction(): boolean
		{
			return this.info.isSystemUser !== true;
		},
		currentUserId(): number
		{
			return Number(this.loc('USER_ID'));
		},
		isOwnProfile(): boolean
		{
			return this.userId === this.currentUserId;
		},
		avatarType(): string
		{
			return UserAvatarTypeByRole[this.info.role] ?? 'round';
		},
	},
	watch: {
		// the card is reused between shows, and a call of the messenger may have begun or ended in between
		shownCount: {
			handler(): void
			{
				this.isSyncCallMenuItemEnabled = ChatService.isSyncCallMenuItemEnabled();
			},
			immediate: true,
		},
	},
	methods: {
		// not a computed: the arrow is rendered anew whenever Sync comes back, and a computed would keep the old one
		getCallMenuOptions(): MenuOptions
		{
			return {
				id: `${PopupPrefixId}call-menu`,
				autoHide: true,
				bindElement: this.$refs.callActionMenu,
				bindOptions: { forceBindPosition: true },
				minWidth: 190,
				width: 190,
				items: [
					{
						title: this.loc('INTRANET_USER_MINI_PROFILE_ACTION_SYNC_CALL'),
						onClick: () => this.onSyncCallMenuItemClick(),
					},
				],
			};
		},
		openChat(): void
		{
			ChatService.openMessenger(this.userId, this.openChatInNewTab);
		},
		openNotes(): void
		{
			ChatService.openMessenger(this.currentUserId);
		},
		call(): void
		{
			ChatService.call(this.userId, true);
		},
		onSyncCallMenuItemClick(): void
		{
			this.isShowCallMenu = false;
			ChatService.startSyncUserCall(this.userId);
		},
		openProfile(): void
		{
			OpenActionService.openUserProfile(this.info.url);
		},
	},
	template: `
		<div class="intranet-user-mini-profile__base-info">
			<div class="intranet-user-mini-profile__base-info__user">
				<div class="intranet-user-mini-profile__base-info__user-avatar-wrapper">
					<div
						class="intranet-user-mini-profile__base-info__user-avatar"
						data-test-id="usermp_avatar"
						@click="openProfile"
					>
						<Avatar 
							:type="avatarType"
							:options="{
								userName: info.name,
								size: 72,
								title: info.name,
								picPath: info.avatar ? encodeURI(info.avatar) : undefined,
							}"
						/>
					</div>
					<UserStatusIcon v-if="shouldShowStatus"
						:status="info.status.code"
						data-test-id="usermp_status"
					/>
				</div>
				<div class="intranet-user-mini-profile__base-info__user-data">
					<div class="intranet-user-mini-profile__base-info__user-data__name"
						:title="info.name"
						data-test-id="usermp_name"
						@click="openProfile"
					>
						{{ info.name }}
					</div>
					<div class="intranet-user-mini-profile__base-info__user-data__position"
						:title="info.workPosition"
						data-test-id="usermp_position"
					>
						{{ info.workPosition }}
					</div>
					<FirstAdminBadge v-if="shouldShowFirstAdminBadge"/>
					<div class="intranet-user-mini-profile__base-info__user-data__status">
						<UserStatusDescription v-if="shouldShowStatus"
							:personalGender="info.personalGender"
							:status="info.status"
							data-test-id="usermp_status-description"
						/>
						<UserTime v-if="shouldShowUserTime" 
							:utcOffset="info.utcOffset"
							data-test-id="usermp_user-time"
						/>
					</div>
				</div>
			</div>
			<div v-if="shouldShowMessengerActionButtons"
				class="intranet-user-mini-profile__base-info__actions"
			>
				<template v-if="isOwnProfile">
					<div class="intranet-user-mini-profile__base-info__action">
						<button
							class="ui-btn ui-btn-sm ui-btn-no-caps --air --wide --style-outline-accent-2"
							data-test-id="usermp_notes-button"
							@click="openNotes"
						>
							<span class="ui-btn-text">
								{{ loc('INTRANET_USER_MINI_PROFILE_ACTION_NOTES') }}
							</span>
						</button>
					</div>
				</template>
				<template v-else>
					<div class="intranet-user-mini-profile__base-info__action">
						<button
							class="ui-btn ui-btn-sm ui-btn-no-caps --air --wide --style-outline-accent-2"
							data-test-id="usermp_chat-button"
							@click="openChat"
						>
							<span class="ui-btn-text">
								{{ loc('INTRANET_USER_MINI_PROFILE_ACTION_CHAT') }}
							</span>
						</button>
					</div>
					<div v-if="shouldShowCallAction"
						class="intranet-user-mini-profile__base-info__action"
					>
						<div v-if="isSyncCallMenuItemEnabled"
							class="ui-btn-split --air ui-btn-sm --style-filled ui-btn-no-caps"
						>
							<button
								class="ui-btn-main --air"
								data-test-id="usermp_call-video-button"
								@click="call"
							>
								<span class="ui-btn-text">
									{{ loc('INTRANET_USER_MINI_PROFILE_ACTION_CALL_WITH_VIDEO') }}
								</span>
							</button>
							<button
								ref="callActionMenu"
								class="ui-btn-menu"
								data-test-id="usermp_call-menu-button"
								@click="isShowCallMenu = !isShowCallMenu"
							>
								<BMenu v-if="isShowCallMenu"
									:options="getCallMenuOptions()"
									@close="isShowCallMenu = false"
								/>
							</button>
						</div>
						<button v-else
							class="ui-btn ui-btn-sm ui-btn-no-caps --air --wide --style-filled"
							data-test-id="usermp_call-video-button"
							@click="call"
						>
							<span class="ui-btn-text">
								{{ loc('INTRANET_USER_MINI_PROFILE_ACTION_CALL_WITH_VIDEO') }}
							</span>
						</button>
					</div>
				</template>
			</div>
			<div class="intranet-user-mini-profile__header-actions">
				<div v-if="isShowMapButton"
					class="intranet-user-mini-profile__header-action"
					:class="{ '--active': isMapView }"
					data-test-id="usermp_map-button"
					@click="() => $emit('toggleView')"
				>
					<BIcon :name="set.PERSON_LOCATION"/>
				</div>
				<div v-if="isShowExpand"
					class="intranet-user-mini-profile__header-action"
					data-test-id="usermp_expand-button"
					@click="() => $emit('expand')"
				>
					<BIcon :name="!isExpanded ? outlineSet.OPEN_CHAT : outlineSet.CLOSE_CHAT"/>
				</div>
			</div>
			<div class="intranet-user-mini-profile__base-info__role">
				<UserRole 
					:role="info.role"
					data-test-id="usermp_role"
				/>
			</div>
		</div>
	`,
};
