import { Text, type JsonObject } from 'main.core';
import { type EventEmitter } from 'main.core.events';
import { FocusNavigator, LiveAnnouncer } from 'ui.a11y';

import { ThreadDialog, ThreadDisabledPanel, ThreadHeader, ThreadSubscribePanel } from 'im.v2.component.content.thread';
import { ChatButton, ButtonColor, ButtonSize } from 'im.v2.component.elements.button';
import { ChatTextarea } from 'im.v2.component.textarea';
import { ActionByRole, EventType, SidebarDetailBlock, UserRole } from 'im.v2.const';
import { Analytics } from 'im.v2.lib.analytics';
import { ThreadManager } from 'im.v2.lib.channel';
import { Logger } from 'im.v2.lib.logger';
import { PermissionManager } from 'im.v2.lib.permission';
import { ThemeManager, type BackgroundStyle } from 'im.v2.lib.theme';
import { type ImModelChat, type ImModelCommentInfo } from 'im.v2.model';
import { ChatService } from 'im.v2.provider.service.chat';

import { DetailEmptyState } from '../../elements/detail-empty-state/detail-empty-state';
import { ThreadSkeleton } from './thread-skeleton';

import './css/thread-detail-panel.css';

/**
 * The one surface of a thread. It is a panel of the sidebar of the parent chat and it has two widths:
 * the ordinary one of the sidebar, and the whole content area of the chat, which it takes by pushing
 * the feed of the parent shut. Both are the same mounted panel - the chat of the thread is loaded once
 * and lives on across the change of width.
 */
// @vue/component
export const ThreadDetailPanel = {
	name: 'SidebarThreadDetailPanel',
	components: {
		ChatButton,
		ChatTextarea,
		DetailEmptyState,
		ThreadSkeleton,
		ThreadDialog,
		ThreadDisabledPanel,
		ThreadHeader,
		ThreadSubscribePanel,
	},
	inject:
	{
		bulkActionsPanel: {
			from: 'im.v2.chat.bulkActionsPanel',
			default: null,
		},
	},
	props:
	{
		dialogId: {
			type: String,
			required: true,
		},
		entityId: {
			type: String,
			default: '',
		},
		secondLevel: {
			type: Boolean,
			default: false,
		},
	},
	setup(): Object
	{
		return { ButtonColor, ButtonSize, SidebarDetailBlock };
	},
	data(): JsonObject
	{
		return {
			isLoading: false,
			hasLoadError: false,
			// the panel of every mounted chat needs a heading id of its own to be named by
			titleId: `bx-im-sidebar-thread-detail-title-${Text.getRandom()}`,
			// a request to close that comes from the store is answered only while the panel is on screen:
			// the store is cleared by the panel itself on the way out, and that must not be read as one
			isOnScreen: false,
		};
	},
	computed:
	{
		// The root post is the only identifier the panel needs: the chat of the thread is discovered
		// from the plate the load fills in, exactly as the docked panel of phase 1 does it.
		postId(): number
		{
			return Number.parseInt(this.entityId, 10) || 0;
		},
		commentInfo(): ImModelCommentInfo
		{
			return this.$store.getters['messages/comments/getByMessageId'](this.postId);
		},
		threadChat(): ?ImModelChat
		{
			return this.$store.getters['chats/getByChatId'](this.commentInfo.chatId);
		},
		threadDialogId(): string
		{
			return this.threadChat?.dialogId ?? '';
		},
		isReady(): boolean
		{
			return !this.isLoading && !this.hasLoadError && this.threadDialogId !== '';
		},
		/**
		 * The width of the panel, kept where both the sidebar and the layout of the chat can read it:
		 * the feed of the parent has to give its column away for the wide state.
		 */
		isExpanded(): boolean
		{
			return this.$store.getters['messages/comments/isThreadPanelExpandedForParent'](this.dialogId);
		},
		isThreadPanelOpened(): boolean
		{
			return this.$store.getters['messages/comments/isThreadPanelOpened'];
		},
		canSend(): boolean
		{
			if (!this.threadChat?.isTextareaEnabled)
			{
				return false;
			}

			// AC-045: the rules of the discussion live on the parent, and the reply field must go away
			// with them - the send filter of the server answers THREADS_DISABLED otherwise
			if (!ThreadManager.canPostInThread(this.dialogId))
			{
				return false;
			}

			return PermissionManager.getInstance().canPerformActionByRole(ActionByRole.send, this.threadDialogId);
		},
		isGuest(): boolean
		{
			return this.threadChat?.role === UserRole.guest;
		},
		// ERR-002: the thread stays open for reading after the owner turns threads off, and the reason
		// the reply field is gone takes its place. Asked of the parent, which keeps the switch.
		areThreadsTurnedOff(): boolean
		{
			return ThreadManager.areThreadsTurnedOff(this.dialogId);
		},
		isBulkActionsMode(): boolean
		{
			return this.threadDialogId !== ''
				&& this.$store.getters['messages/select/isBulkActionsModeActive'](this.threadDialogId);
		},
		/**
		 * The thread is a continuation of the parent feed, so its replies lie on the same ground: the
		 * background of the parent chat, asked for exactly the way that feed asks for it in
		 * BaseChatContent.
		 *
		 * The ground runs under the whole panel and not only under the replies: the mockup draws the
		 * reply card floating on the wallpaper, and with the white of the sidebar behind it the white
		 * card had nothing to read against. The style therefore sits on the root, and the header paints
		 * its own white over it (`thread-detail-panel.css`).
		 */
		feedBackgroundStyle(): BackgroundStyle
		{
			return ThemeManager.getCurrentBackgroundStyle(this.dialogId);
		},
	},
	watch:
	{
		postId()
		{
			this.registerOpenedThread();
			void this.loadThread();
		},
		// the thread is also taken away from outside - Escape, a deleted root post, a change of layout -
		// and all of them speak through the store
		isThreadPanelOpened(opened: boolean)
		{
			if (opened || !this.isOnScreen)
			{
				return;
			}

			this.closePanel();
		},
	},
	created()
	{
		this.chatService = new ChatService();
		void this.loadThread();
	},
	mounted()
	{
		this.isOnScreen = true;
		this.registerOpenedThread();
	},
	// the panel of the sidebar is kept alive when another one takes its place, so the two hooks below
	// are the ones that fire on the way back and on the way out of the cache
	activated()
	{
		this.isOnScreen = true;
		this.registerOpenedThread();
	},
	deactivated()
	{
		this.releasePanel();
	},
	beforeUnmount()
	{
		this.releasePanel({ leavingTheDom: true });
	},
	methods:
	{
		async loadThread()
		{
			if (this.postId === 0)
			{
				return;
			}

			this.hasLoadError = false;
			// the panel is mounted once and outlives every change of its width, so a chat already loaded
			// is loaded for good - only a thread this panel has not shown yet needs a page of messages
			if (this.threadChat?.inited)
			{
				return;
			}

			this.isLoading = true;
			try
			{
				await this.chatService.loadComments(this.postId);
			}
			catch (error)
			{
				Logger.warn('SidebarThreadDetailPanel: thread load failed', this.postId, error);
				this.hasLoadError = true;
			}
			finally
			{
				this.isLoading = false;
			}
		},
		/**
		 * The open thread is written to the store because things outside the sidebar have to know about
		 * it: Escape closes it, a deleted root post takes it away, and the layout of the chat gives its
		 * column to the wide state.
		 */
		registerOpenedThread()
		{
			if (this.postId === 0)
			{
				return;
			}

			const store = this.$store;
			const alreadyRegistered = store.getters['messages/comments/isThreadPanelOpenedForParent'](this.dialogId)
				&& store.getters['messages/comments/getOpenedThreadPostId'] === this.postId;
			if (alreadyRegistered)
			{
				return;
			}

			void store.dispatch('messages/comments/setThreadPanelOpened', {
				parentDialogId: this.dialogId,
				postId: this.postId,
			});
		},
		releasePanel(options: { leavingTheDom?: boolean } = {})
		{
			this.isOnScreen = false;
			this.releaseFocus(options);
			void this.$store.dispatch('messages/comments/setThreadPanelClosed');
		},
		/**
		 * The header of the second level offers a chevron and the one of the top level a cross, and
		 * both of them come here. A thread reached through the list of threads goes back to that list;
		 * one opened straight from a message plate is the whole sidebar and closes it.
		 */
		onBackClick()
		{
			if (!this.secondLevel)
			{
				this.closePanel();

				return;
			}

			this.getEmitter().emit(EventType.sidebar.open, {
				panel: SidebarDetailBlock.thread,
				dialogId: this.dialogId,
			});
		},
		closePanel()
		{
			this.getEmitter().emit(EventType.sidebar.close, { panel: SidebarDetailBlock.threadDetail });
		},
		// the same panel at another width: nothing is mounted or unmounted, the feed of the parent
		// gives its column away and takes it back
		onToggleExpand()
		{
			const expanded = !this.isExpanded;

			// the parent chat is what the label is asked of: the button is on screen before the chat of
			// the thread is loaded, and both chats resolve to the same category
			const threadAnalytics = Analytics.getInstance().thread;
			if (expanded)
			{
				threadAnalytics.onExpandPanel(this.dialogId);
			}
			else
			{
				threadAnalytics.onCollapsePanel(this.dialogId);
			}

			void this.$store.dispatch('messages/comments/setThreadPanelExpanded', expanded);
		},
		/**
		 * The panel goes away while the focus may still be inside it - the reply field, an action of the
		 * header - and a focus dropped on <body> is lost for the keyboard. The chat the thread belongs to
		 * is the only honest place left, and a nameless container says nothing on its own.
		 *
		 * A panel that leaves the DOM takes its own container with it: that container carries the leave
		 * transition, and a focus handed to it lands on <body> once the ride is over. The area of the
		 * chat outlives the ride and is the target there. A panel that only goes into the cache leaves
		 * its container standing, and the focus is kept as close to the panel taking its place as it can.
		 */
		releaseFocus({ leavingTheDom = false }: { leavingTheDom?: boolean } = {})
		{
			const panel = this.$el;
			if (!panel?.contains?.(document.activeElement))
			{
				return;
			}

			const target = leavingTheDom
				? panel.closest?.('.bx-im-content-chat__container')
				: panel.parentElement;
			if (target)
			{
				FocusNavigator.focusContainer(target, { preventScroll: true });
			}

			LiveAnnouncer.announce(this.loc('IM_CONTENT_THREAD_CLOSED_ANNOUNCEMENT'));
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
		<div
			class="bx-im-sidebar-thread-detail__scope"
			:style="feedBackgroundStyle"
			role="region"
			:aria-labelledby="titleId"
			data-testid="im-sidebar-thread-detail-panel"
		>
			<ThreadHeader
				:parentDialogId="dialogId"
				:dialogId="threadDialogId"
				:postId="postId"
				:titleId="titleId"
				:secondLevel="secondLevel"
				:isExpanded="isExpanded"
				@back="onBackClick"
				@toggleExpand="onToggleExpand"
			/>
			<div class="bx-im-sidebar-thread-detail__body">
				<ThreadSkeleton v-if="isLoading" />
				<div
					v-else-if="hasLoadError"
					class="bx-im-sidebar-thread-detail__error"
					data-testid="im-sidebar-thread-detail-error"
					role="alert"
				>
					<DetailEmptyState
						:title="loc('IM_SIDEBAR_THREAD_DETAIL_LOAD_ERROR')"
						:iconType="SidebarDetailBlock.messageSearch"
					/>
					<ChatButton
						:text="loc('IM_SIDEBAR_THREAD_DETAIL_LOAD_ERROR_RETRY')"
						:size="ButtonSize.M"
						:color="ButtonColor.PrimaryBorder"
						:isRounded="true"
						:isUppercase="false"
						data-testid="im-sidebar-thread-detail-retry-btn"
						@click="loadThread"
					/>
				</div>
				<ThreadDialog
					v-else-if="isReady"
					:key="threadDialogId"
					:dialogId="threadDialogId"
					:postId="postId"
				/>
			</div>
			<!-- While the feed loads the reply field already stands in its place, as a placeholder of the
				 same height and seating: otherwise the card would appear only after the load and
				 everything would shift at once. -->
			<div v-if="isLoading" class="bx-im-sidebar-thread-detail__textarea" aria-hidden="true">
				<div class="bx-im-sidebar-thread-detail__textarea-placeholder"></div>
			</div>
			<template v-if="isReady">
				<component
					v-if="bulkActionsPanel && isBulkActionsMode"
					:is="bulkActionsPanel"
					:key="threadDialogId"
					:dialogId="threadDialogId"
					class="bx-im-sidebar-thread-detail__bulk-actions-panel"
					compactMode
				/>
				<div
					v-else-if="canSend"
					class="bx-im-sidebar-thread-detail__textarea"
					data-testid="im-sidebar-thread-detail-textarea"
				>
					<!-- The same set of buttons as in an ordinary chat: the market icon is not turned off. -->
					<ChatTextarea
						:key="threadDialogId"
						:dialogId="threadDialogId"
						:placeholder="loc('IM_SIDEBAR_THREAD_DETAIL_TEXTAREA_PLACEHOLDER')"
						:withKeyboardNavigation="true"
					/>
				</div>
				<!-- Ahead of the guest branch on purpose: with threads turned off, joining the discussion
					 would no longer give the guest a reply field. -->
				<ThreadDisabledPanel v-else-if="areThreadsTurnedOff" />
				<ThreadSubscribePanel v-else-if="isGuest" :dialogId="threadDialogId" />
			</template>
		</div>
	`,
};
