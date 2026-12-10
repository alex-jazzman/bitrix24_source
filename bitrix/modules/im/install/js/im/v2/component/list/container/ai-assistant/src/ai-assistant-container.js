import { computed } from 'ui.vue3';

import { Messenger } from 'im.public';
import { CopilotList } from 'im.v2.component.list.items.copilot';
import { ActionByUserType, ChatType, Layout, SystemFolderCode } from 'im.v2.const';
import { Analytics } from 'im.v2.lib.analytics';
import { CopilotManager } from 'im.v2.lib.copilot';
import { Feature, FeatureManager } from 'im.v2.lib.feature';
import { Logger } from 'im.v2.lib.logger';
import { PermissionManager } from 'im.v2.lib.permission';
import { type ImModelFolder } from 'im.v2.model';
import { CopilotChatService } from 'im.v2.provider.service.copilot';

import { AiAssistantCreateChatButton } from './create-chat-button-ai-assistant';

import './css/ai-assistant-container.css';

// @vue/component
export const AiAssistantListContainer = {
	name: 'AiAssistantListContainer',
	components: { CopilotList, AiAssistantCreateChatButton },
	provide(): { avatarsOnly: boolean }
	{
		return {
			avatarsOnly: computed(() => this.avatarsOnly),
		};
	},
	props: {
		avatarsOnly: {
			type: Boolean,
			default: false,
		},
	},
	emits: ['selectChat'],
	data()
	{
		return {
			isCreating: false,
		};
	},
	computed:
	{
		canCreate(): boolean
		{
			return PermissionManager.getInstance().canPerformActionByUserType(ActionByUserType.createCopilot);
		},
		headerTitle(): string
		{
			return this.loc('IM_LIST_CONTAINER_COPILOT_HEADER_MSGVER_1', {
				'#COPILOT_NAME#': this.copilotManager.getName(),
			});
		},
		folder(): ?ImModelFolder
		{
			// This container serves exactly one system folder, so its identity comes from the folder
			// registry and not from the layout the user happens to be on.
			return this.$store.getters['recent/folders/getByCode'](SystemFolderCode.copilot);
		},
		// No folder in the registry - the gate is off or the layout is not built yet. The tab then works
		// as it did before folders: this is the single place the branch lives.
		folderId(): ?number
		{
			return this.folder ? this.folder.id : null;
		},
	},
	created()
	{
		this.copilotManager = new CopilotManager();
		Logger.warn('List: Copilot container created');
	},
	methods:
	{
		onSelectChat(dialogId)
		{
			this.$emit('selectChat', { layoutName: Layout.copilot, dialogId });
		},
		async createChat(): Promise<void>
		{
			if (this.isCreating)
			{
				return;
			}

			Analytics.getInstance().chatCreate.onStartClick(ChatType.copilot);

			if (!FeatureManager.isFeatureAvailable(Feature.isCopilotDraftChatAvailable))
			{
				this.isCreating = true;
				try
				{
					const newDialogId = await this.getCopilotService().createDefaultChat();
					Analytics.getInstance().copilot.onCreateChat(newDialogId);
					Analytics.getInstance().ignoreNextChatOpen(newDialogId);
					void Messenger.openCopilot(newDialogId);
				}
				catch (error)
				{
					Logger.error('AiAssistantListContainer: createChat failed', error);
				}
				finally
				{
					this.isCreating = false;
				}

				return;
			}

			void Messenger.openCopilot();
		},
		getCopilotService(): CopilotChatService
		{
			if (!this.copilotService)
			{
				this.copilotService = new CopilotChatService();
			}

			return this.copilotService;
		},
		loc(phraseCode: string, replacements: {[p: string]: string} = {}): string
		{
			return this.$Bitrix.Loc.getMessage(phraseCode, replacements);
		},
	},
	template: `
		<div class="bx-im-list-container-copilot__scope bx-im-list-container-copilot__container" data-testid="im-list-ai-assistant">
			<div class="bx-im-list-container-copilot__header_container">
				<div class="bx-im-list-container-copilot__header_title">{{ headerTitle }}</div>
				<AiAssistantCreateChatButton
					v-if="canCreate"
					:isCreating="isCreating"
					@newChat="createChat"
				/>
			</div>
			<div class="bx-im-list-container-copilot__elements_container">
				<div class="bx-im-list-container-copilot__elements">
					<CopilotList :folderId="folderId" @selectChat="onSelectChat" />
				</div>
			</div>
		</div>
	`,
};
