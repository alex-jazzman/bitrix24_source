import { type JsonObject } from 'main.core';
import { type EventEmitter } from 'main.core.events';
import 'ui.notification';
import { type BitrixVueComponentProps } from 'ui.vue3';

import { Messenger } from 'im.public';
import { ChatType, Layout, UserRole, ErrorCode, PromoId } from 'im.v2.const';
import { Analytics } from 'im.v2.lib.analytics';
import { ChannelManager, ThreadManager } from 'im.v2.lib.channel';
import { Feature, FeatureManager } from 'im.v2.lib.feature';
import { FolderManager } from 'im.v2.lib.folder';
import { LayoutManager } from 'im.v2.lib.layout';
import { Logger } from 'im.v2.lib.logger';
import { PromoManager } from 'im.v2.lib.promo';
import { Utils } from 'im.v2.lib.utils';
import { type ImModelChat, type ImModelLayout } from 'im.v2.model';
import { ChatService } from 'im.v2.provider.service.chat';
import { PinService } from 'im.v2.provider.service.message';
import { BaseChatContent, BaseEmptyState as EmptyState } from 'im.v2.component.content.elements';

import { AiAssistantBotContent } from '../../content/ai-assistant-bot/ai-assistant-bot';
import { ChannelContent } from '../../content/channel/channel';
import { CollabContent } from '../../content/collab/collab';
import { CopilotContent } from '../../content/copilot/copilot';
import { MultidialogContent } from '../../content/multidialog/multidialog';
import { SelfChatContent } from '../../content/self-chat/self-chat';
import { TaskCommentsContent } from '../../content/task-comments/task-comments';
import { ChannelEmptyState } from './components/empty-state/channel';
import { EmbeddedChatEmptyState } from './components/empty-state/chat/embedded';
import { EmbeddedChatPromoEmptyState } from './components/empty-state/chat/embedded-promo';
import { CollabEmptyStateWrapper } from './components/empty-state/collab/wrapper.js';
import { AiAssistantEmptyState } from './components/empty-state/ai-assistant/empty-state.js';
import { CopilotLegacyEmptyState } from './components/empty-state/copilot/copilot.js';
import { TaskEmptyState } from './components/empty-state/task';
import { UserService } from './classes/user-service';

import './css/default-chat-content.css';

type ContentComponentConfigItem = {
	condition: boolean,
	component: BitrixVueComponentProps,
	props?: JsonObject
};

// @vue/component
export const ChatOpener = {
	name: 'ChatOpener',
	props:
	{
		dialogId: {
			type: String,
			required: true,
		},
	},
	emits: ['close'],
	computed:
	{
		layout(): ImModelLayout
		{
			return this.$store.getters['application/getLayout'];
		},
		dialog(): ImModelChat
		{
			return this.$store.getters['chats/get'](this.dialogId, true);
		},
		isUser(): boolean
		{
			return this.dialog.type === ChatType.user;
		},
		isChannel(): boolean
		{
			return ChannelManager.isChannel(this.dialogId);
		},
		// plates under the messages live on comment metadata, and a chat opened a second time keeps the
		// messages it already has - without this refresh they would stay empty
		hasDiscussions(): boolean
		{
			return ThreadManager.hasDiscussions(this.dialogId);
		},
		isCollab(): boolean
		{
			return this.dialog.type === ChatType.collab;
		},
		isMultidialog(): boolean
		{
			return this.$store.getters['sidebar/multidialog/isSupport'](this.dialogId);
		},
		isSelfChat(): boolean
		{
			return this.$store.getters['chats/isSelfChat'](this.dialogId);
		},
		isCopilot(): boolean
		{
			return this.dialog.type === ChatType.copilot;
		},
		// Cross-fade the empty-state → chat swap only for the chat the send just activated; every
		// other navigation carries no mark, so it stays instant — as does every non-copilot chat type.
		withOpenerTransition(): boolean
		{
			return FeatureManager.isFeatureAvailable(Feature.isCopilotDraftChatAvailable)
				&& this.$store.getters['copilot/isChatOpenedBySend'](this.dialogId);
		},
		isAiAssistantBot(): boolean
		{
			return this.$store.getters['users/bots/isAiAssistant'](this.dialogId);
		},
		isTaskComments(): boolean
		{
			return this.dialog.type === ChatType.taskComments;
		},
		isGuest(): boolean
		{
			return this.dialog.role === UserRole.guest;
		},
		contentComponentConfig(): ContentComponentConfigItem[]
		{
			return [
				{
					condition: this.isChannel,
					component: ChannelContent,
				},
				{
					condition: this.isCollab,
					component: CollabContent,
				},
				{
					condition: this.isMultidialog,
					component: MultidialogContent,
				},
				{
					condition: this.isSelfChat,
					component: SelfChatContent,
				},
				{
					condition: this.isCopilot,
					component: CopilotContent,
					props: { withKeyboardNavigation: true, withDictation: true },
				},
				{
					condition: this.isAiAssistantBot,
					component: AiAssistantBotContent,
					props: { withKeyboardNavigation: true },
				},
				{
					condition: this.isTaskComments,
					component: TaskCommentsContent,
				},
			];
		},
		matchingContentConfig(): ContentComponentConfigItem | null
		{
			return this.contentComponentConfig.find((item) => item.condition === true) ?? null;
		},
		contentComponent(): BitrixVueComponentProps
		{
			return this.matchingContentConfig?.component ?? BaseChatContent;
		},
		contentComponentProps(): JsonObject
		{
			return this.matchingContentConfig?.props ?? {};
		},
		emptyStateComponent(): BitrixVueComponentProps
		{
			const copilotEmptyState = FeatureManager.isFeatureAvailable(Feature.isCopilotDraftChatAvailable)
				? AiAssistantEmptyState
				: CopilotLegacyEmptyState;

			const EmptyStateComponentByLayout = {
				[Layout.channel]: ChannelEmptyState,
				[Layout.collab]: CollabEmptyStateWrapper,
				[Layout.copilot]: copilotEmptyState,
				[Layout.chat]: this.chatEmptyStateComponent,
				[Layout.folderAll]: this.chatEmptyStateComponent,
				[Layout.taskComments]: TaskEmptyState,
				default: EmptyState,
			};

			return EmptyStateComponentByLayout[this.layout.name] ?? EmptyStateComponentByLayout.default;
		},
		chatEmptyStateComponent(): BitrixVueComponentProps
		{
			const isEmbeddedMode = LayoutManager.getInstance().isEmbeddedMode();
			const needToShowPromoEmptyState = PromoManager.getInstance().needToShow(PromoId.embeddedChatEmptyState);

			if (!isEmbeddedMode)
			{
				return EmptyState;
			}

			return needToShowPromoEmptyState ? EmbeddedChatPromoEmptyState : EmbeddedChatEmptyState;
		},
	},
	watch:
	{
		dialogId: [
			function(newValue, oldValue)
			{
				Logger.warn(`ChatContent: switching from ${oldValue || 'empty'} to ${newValue}`);

				this.onChatChange();
			},
			{
				// clear the mark after the animated swap has rendered (post-flush, so it does not cancel
				// the running transition) — a later navigation into the same chat stays instant
				flush: 'post',
				handler()
				{
					if (this.$store.getters['copilot/isChatOpenedBySend'](this.dialogId))
					{
						void this.$store.dispatch('copilot/setActivatedChatDialogId', '');
					}
				},
			},
		],
	},
	created()
	{
		if (!this.dialogId)
		{
			return;
		}

		this.onChatChange();
	},
	methods:
	{
		async onChatChange(): void
		{
			if (this.dialogId === '')
			{
				return;
			}

			if (Utils.dialog.isExternalId(this.dialogId))
			{
				const realDialogId = await this.getChatService().prepareDialogId(this.dialogId);

				void LayoutManager.getInstance().setLayout({
					...FolderManager.getRegularChatsLayout(),
					entityId: realDialogId,
					contextId: this.layout.contextId,
				});

				return;
			}

			if (this.dialog.inited)
			{
				Logger.warn(`ChatContent: chat ${this.dialogId} is already loaded`);
				this.resumeReadingPins();
				if (this.isUser)
				{
					const userId = parseInt(this.dialog.dialogId, 10);
					this.getUserService().updateLastActivityDate(userId);
				}
				else if (this.hasDiscussions && !this.isGuest)
				{
					Logger.warn(`ChatContent: chat ${this.dialogId} is loaded, loading comments metadata`);
					void this.getChatService().loadCommentInfo(this.dialogId);
				}
				Analytics.getInstance().onOpenChat(this.dialog);

				return;
			}

			if (this.dialog.loading)
			{
				Logger.warn(`ChatContent: chat ${this.dialogId} is loading`);

				return;
			}

			if (this.layout.contextId)
			{
				await this.loadChatWithContext();
				Analytics.getInstance().onOpenChat(this.dialog);

				return;
			}

			await this.loadChat();
			Analytics.getInstance().onOpenChat(this.dialog);
		},
		async loadChatWithContext(): Promise
		{
			Logger.warn(`ChatContent: loading chat ${this.dialogId} with context - ${this.layout.contextId}`);

			await this.getChatService().loadChatWithContext(this.dialogId, this.layout.contextId)
				.catch((error) => {
					this.sendAnalytics(error);
					Messenger.openChat();
				});

			Logger.warn(`ChatContent: chat ${this.dialogId} is loaded with context of ${this.layout.contextId}`);
		},
		async loadChat(): Promise
		{
			Logger.warn(`ChatContent: loading chat ${this.dialogId}`);

			await this.getChatService().loadChatWithMessages(this.dialogId)
				.catch(() => {
					Messenger.openChat();
				});

			Logger.warn(`ChatContent: chat ${this.dialogId} is loaded`);
		},
		/**
		 * A chat loaded while another one was on screen keeps its first block of pins and no more: the
		 * reading of the rest belongs to the chat the user is looking at. A chat that is loaded is never
		 * loaded again, so this is where the rest of its set is read - how far the reading got and
		 * whether one is already running is decided by the reading itself.
		 */
		resumeReadingPins(): void
		{
			void this.getPinService().resumePinsTail(this.dialog.chatId, this.dialogId);
		},
		getPinService(): PinService
		{
			if (!this.pinService)
			{
				this.pinService = new PinService();
			}

			return this.pinService;
		},
		sendAnalytics(error: Error)
		{
			if (error.code !== ErrorCode.message.notFound)
			{
				return;
			}

			Analytics.getInstance().messageDelete.onNotFoundNotification({ dialogId: this.dialogId });
		},
		getChatService(): ChatService
		{
			if (!this.chatService)
			{
				this.chatService = new ChatService();
			}

			return this.chatService;
		},
		getUserService(): UserService
		{
			if (!this.userService)
			{
				this.userService = new UserService();
			}

			return this.userService;
		},
		getEmitter(): EventEmitter
		{
			return this.$Bitrix.eventEmitter;
		},
		loc(phraseCode: string): string
		{
			return this.$Bitrix.Loc.getMessage(phraseCode);
		},
	},
	template: `
		<div class="bx-im-content-default-chat__container">
			<Transition name="im-content-opener-flip" :css="withOpenerTransition" :duration="400">
				<component :is="emptyStateComponent" v-if="!dialogId" />
				<component :is="contentComponent" v-else :dialogId="dialogId" v-bind="contentComponentProps" />
			</Transition>
		</div>
	`,
};
