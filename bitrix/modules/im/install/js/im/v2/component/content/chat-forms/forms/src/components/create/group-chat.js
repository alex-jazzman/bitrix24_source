import { type JsonObject } from 'main.core';
import { EventEmitter, type BaseEvent } from 'main.core.events';
import { MenuManager } from 'main.popup';

import {
	TitleInput,
	ChatAvatar,
	ChatMembersSelector,
	ButtonPanel,
	CreateChatHeading,
	SettingsSection,
	RightsSection,
	ThreadsSection,
} from 'im.v2.component.content.chat-forms.elements';
import { PopupType, ChatType, EventType, Layout, type UserRole, type OnLayoutChangeEvent, type SelectorEntityItem } from 'im.v2.const';
import { CreateChatManager, CreatableChatType } from 'im.v2.lib.create-chat';
import { Feature, FeatureManager } from 'im.v2.lib.feature';
import { PermissionManager } from 'im.v2.lib.permission';
import { ChatService } from 'im.v2.provider.service.chat';

type UserRoleItem = $Keys<typeof UserRole>;

// @vue/component
export const GroupChatCreation = {
	name: 'GroupChatCreation',
	components: {
		TitleInput,
		ChatAvatar,
		ChatMembersSelector,
		SettingsSection,
		RightsSection,
		ThreadsSection,
		ButtonPanel,
		CreateChatHeading,
	},
	data(): JsonObject
	{
		return {
			isCreating: false,
			avatarFile: null,
			chatTitle: '',
			chatMembers: [],
			undeselectedItems: [],
			settings: {
				isAvailableInSearch: false,
				description: '',
				autoDeleteDelay: 0,
			},
			rights: {
				ownerId: 0,
				managerIds: [],
				manageUsersAdd: '',
				manageUsersDelete: '',
				manageUi: '',
				manageMessages: '',
				manageGuestInvites: '',
			},
			// the keys repeat the keys of the transport, so the block travels to it as it is
			threadSettings: {
				threadsEnabled: true,
				manageThreadCreate: '',
				manageThreadPost: '',
			},
		};
	},
	computed:
	{
		ChatType: () => ChatType,
		// There is no chat to ask yet, so the thread capability of its payload is unavailable here and
		// only the feature flag is left: this form creates a plain group chat, and the relation
		// registry of the tree admits threads under it. A videoconference has a creation form of its
		// own and never reaches this one.
		hasThreadSettings(): boolean
		{
			return FeatureManager.isFeatureAvailable(Feature.isChatThreadsAvailable);
		},
		// A chat that shows no section sends none of its fields, so the server keeps its own defaults.
		threadFieldsToSend(): JsonObject
		{
			return this.hasThreadSettings ? { ...this.threadSettings } : {};
		},
	},
	watch:
	{
		chatTitle(newValue)
		{
			CreateChatManager.getInstance().setChatTitle(newValue);
		},
	},
	created()
	{
		EventEmitter.subscribe(EventType.layout.onLayoutChange, this.onLayoutChange);

		this.initDefaultRolesForRights();
		this.initDefaultThreadRules();

		this.undeselectedItems = CreateChatManager.getInstance().getUndeselectedItems();
		this.rights.ownerId = CreateChatManager.getInstance().getOwnerId();
		this.chatMembers = CreateChatManager.getInstance().getChatMembers();

		this.restoreFields();
		CreateChatManager.getInstance().setChatType(CreatableChatType.chat);
		CreateChatManager.getInstance().setCreationStatus(true);
		CreateChatManager.getInstance().setChatAvatar(this.avatarFile);
	},
	beforeUnmount()
	{
		CreateChatManager.getInstance().clearPresetFields();
		EventEmitter.unsubscribe(EventType.layout.onLayoutChange, this.onLayoutChange);

		if (this.exitByCancel || this.exitByChatTypeSwitch || this.exitByCreation)
		{
			return;
		}
		this.saveFields();
	},
	methods:
	{
		onMembersChange(currentTags: SelectorEntityItem[])
		{
			this.chatMembers = currentTags;
		},
		onOwnerChange(ownerId: number)
		{
			this.rights.ownerId = ownerId;
		},
		onManagersChange(managerIds: number[])
		{
			this.rights.managerIds = managerIds;
		},
		onChatTypeChange(isAvailableInSearch: boolean)
		{
			this.settings.isAvailableInSearch = isAvailableInSearch;
		},
		onAutoDeleteChange(delay: number)
		{
			this.settings.autoDeleteDelay = delay;
		},
		onDescriptionChange(description: string)
		{
			this.settings.description = description;
		},
		onRightChange({ name, value }: { name: string, value: UserRoleItem })
		{
			this.rights[name] = value;
		},
		onThreadsEnabledChange(threadsEnabled: boolean)
		{
			this.threadSettings.threadsEnabled = threadsEnabled;
		},
		onThreadRuleChange({ name, value }: { name: string, value: UserRoleItem })
		{
			this.threadSettings[name] = value;
		},
		async onCreateClick()
		{
			this.isCreating = true;

			const { newDialogId } = await this.getChatService().createChat({
				title: this.chatTitle,
				avatar: this.avatarFile,
				memberEntities: this.chatMembers,
				ownerId: this.rights.ownerId,
				managers: this.rights.managerIds,
				searchable: this.settings.isAvailableInSearch,
				description: this.settings.description,
				manageUsersAdd: this.rights.manageUsersAdd,
				manageUsersDelete: this.rights.manageUsersDelete,
				manageUi: this.rights.manageUi,
				manageMessages: this.rights.manageMessages,
				messagesAutoDeleteDelay: this.settings.autoDeleteDelay,
				manageGuestInvites: this.rights.manageGuestInvites,
				...this.threadFieldsToSend,
			}).catch(() => {
				this.isCreating = false;
			});

			this.isCreating = false;
			this.exitByCreation = true;
			void CreateChatManager.getInstance().completeChatCreation(newDialogId);
		},
		onCancelClick()
		{
			this.exitByCancel = true;
			void CreateChatManager.getInstance().cancelChatCreation();
		},
		onAvatarChange(newAvatarFile: File)
		{
			this.avatarFile = newAvatarFile;
			CreateChatManager.getInstance().setChatAvatar(this.avatarFile);
		},
		onScroll()
		{
			MenuManager.getMenuById(PopupType.createChatManageUsersAddMenu)?.close();
			MenuManager.getMenuById(PopupType.createChatManageUsersDeleteMenu)?.close();
			MenuManager.getMenuById(PopupType.createChatManageUiMenu)?.close();
			MenuManager.getMenuById(PopupType.createChatManageMessagesMenu)?.close();
			MenuManager.getMenuById(PopupType.createChatManageGuestInvitesMenu)?.close();
			MenuManager.getMenuById(PopupType.createChatManageThreadCreateMenu)?.close();
			MenuManager.getMenuById(PopupType.createChatManageThreadPostMenu)?.close();
		},
		onLayoutChange(event: BaseEvent<OnLayoutChangeEvent>)
		{
			const { to } = event.getData();
			if (to.name === Layout.createChat && to.entityId !== CreatableChatType.chat)
			{
				this.exitByChatTypeSwitch = true;
			}
		},
		saveFields()
		{
			CreateChatManager.getInstance().saveFields({
				chatTitle: this.chatTitle,
				avatarFile: this.avatarFile,
				chatMembers: this.chatMembers,
				settings: this.settings,
				rights: this.rights,
				threadSettings: this.threadSettings,
			});
		},
		restoreFields()
		{
			const savedFields = CreateChatManager.getInstance().getFields();
			if (!savedFields)
			{
				return;
			}

			const { chatTitle, avatarFile, chatMembers, settings, rights, threadSettings } = savedFields;
			this.chatTitle = chatTitle;
			this.avatarFile = avatarFile;
			this.chatMembers = chatMembers;
			this.settings = settings;
			this.rights = rights;
			// every creation form shares one draft slot, and only some of them save thread settings
			this.threadSettings = { ...this.threadSettings, ...threadSettings };
		},
		initDefaultThreadRules()
		{
			const {
				manageThreadCreate,
				manageThreadPost,
			} = PermissionManager.getInstance().getDefaultRolesForActionGroups();

			this.threadSettings.manageThreadCreate = manageThreadCreate;
			this.threadSettings.manageThreadPost = manageThreadPost;
		},
		initDefaultRolesForRights()
		{
			const {
				manageUsersAdd,
				manageUsersDelete,
				manageUi,
				manageMessages,
				manageGuestInvites,
			} = PermissionManager.getInstance().getDefaultRolesForActionGroups();

			this.rights.manageUsersAdd = manageUsersAdd;
			this.rights.manageUsersDelete = manageUsersDelete;
			this.rights.manageUi = manageUi;
			this.rights.manageMessages = manageMessages;
			this.rights.manageGuestInvites = manageGuestInvites;
		},
		getChatService(): ChatService
		{
			if (!this.chatService)
			{
				this.chatService = new ChatService();
			}

			return this.chatService;
		},
		loc(phraseCode: string): string
		{
			return this.$Bitrix.Loc.getMessage(phraseCode);
		},
	},
	template: `
		<div
			class="bx-im-content-chat-forms__content --chat"
			data-testid="im-chat-form-create-chat"
			@scroll="onScroll"
		>
			<div class="bx-im-content-chat-forms__header">
				<ChatAvatar :avatarFile="avatarFile" :chatTitle="chatTitle" @avatarChange="onAvatarChange" />
				<TitleInput v-model="chatTitle" :placeholder="loc('IM_CREATE_CHAT_TITLE_PLACEHOLDER')" />
			</div>
			<CreateChatHeading :text="loc('IM_CREATE_CHAT_MEMBERS_TITLE')" />
			<div class="bx-im-content-chat-forms__members_container">
				<ChatMembersSelector 
					:undeselectedItems="undeselectedItems" 
					:chatMembers="chatMembers"
					:chatType="ChatType.chat"
					:allowTeamsSelect="true"
					@membersChange="onMembersChange"
				/>
			</div>
			<SettingsSection
				:isAvailableInSearch="settings.isAvailableInSearch"
				:description="settings.description"
				:autoDeleteDelay="settings.autoDeleteDelay"
				@autoDeleteDelayChange="onAutoDeleteChange"
				@chatTypeChange="onChatTypeChange"
				@descriptionChange="onDescriptionChange"
			/>
			<RightsSection
				:ownerId="rights.ownerId"
				:managerIds="rights.managerIds"
				:manageUsersAdd="rights.manageUsersAdd"
				:manageUsersDelete="rights.manageUsersDelete"
				:manageUi="rights.manageUi"
				:manageMessages="rights.manageMessages"
				:manageGuestInvites="rights.manageGuestInvites"
				@ownerChange="onOwnerChange"
				@managersChange="onManagersChange"
				@rightChange="onRightChange"
			/>
			<ThreadsSection
				v-if="hasThreadSettings"
				:threadsEnabled="threadSettings.threadsEnabled"
				:manageThreadCreate="threadSettings.manageThreadCreate"
				:manageThreadPost="threadSettings.manageThreadPost"
				@threadsEnabledChange="onThreadsEnabledChange"
				@ruleChange="onThreadRuleChange"
			/>
		</div>
		<ButtonPanel
			:isCreating="isCreating"
			:createButtonTitle="loc('IM_CREATE_CHAT_CONFIRM')"
			@create="onCreateClick"
			@cancel="onCancelClick"
		/>
	`,
};
