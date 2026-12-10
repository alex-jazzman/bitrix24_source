import { Loc } from 'main.core';
import { type EventEmitter } from 'main.core.events';
import { defineComponent, type PropType } from 'ui.vue3';

import { FadeAnimation } from 'im.v2.component.animation';
import { ChatAvatar, AvatarSize } from 'im.v2.component.elements.avatar';
import { EventType, ActionByRole, SidebarDetailBlock } from 'im.v2.const';
import { Analytics } from 'im.v2.lib.analytics';
import { ThreadManager } from 'im.v2.lib.channel';
import { PermissionManager } from 'im.v2.lib.permission';
import { type ImModelChat, type ImModelCommentInfo, type ImModelMessage, type ImModelUser } from 'im.v2.model';
import { CommentsService, CommentSubscriptionSource } from 'im.v2.provider.service.comments';

import './css/comments-panel.css';

// @vue/component
export const CommentsPanel = defineComponent({
	name: 'CommentsPanel',
	components: { ChatAvatar, FadeAnimation },
	props: {
		item: {
			type: Object as PropType<ImModelMessage>,
			required: true,
		},
		dialogId: {
			type: String,
			required: true,
		},
		// A plate that mounts under a message already on screen shows a count that has just changed:
		// the transition happened while the plate itself was not there - the first reply of a thread.
		popCountOnMount: {
			type: Boolean,
			default: false,
		},
	},
	data(): { countChanged: boolean }
	{
		return {
			countChanged: this.popCountOnMount,
		};
	},
	computed: {
		AvatarSize: () => AvatarSize,
		dialog(): ImModelChat
		{
			return this.$store.getters['chats/get'](this.dialogId);
		},
		message(): ImModelMessage
		{
			return this.item;
		},
		commentInfo(): ImModelCommentInfo
		{
			return this.$store.getters['messages/comments/getByMessageId'](this.message.id);
		},
		commentsChatId(): number
		{
			return this.commentInfo.chatId;
		},
		isThreadEntry(): boolean
		{
			return ThreadManager.areThreadsAvailable(this.dialogId);
		},
		// the aggregate the server keeps, not a count of the whole chat: MESSAGE_COUNT holds the
		// system root and is not decreased by deletions, so subtracting one overstated the plate
		discussionCount(): number
		{
			return this.commentInfo.replyCount;
		},
		discussionCountText(): string
		{
			const phraseCode = this.isThreadEntry
				? 'IM_MESSAGE_COMMENTS_PANEL_REPLY_COUNT'
				: 'IM_MESSAGE_COMMENTS_PANEL_COMMENT_COUNT';

			return Loc.getMessagePlural(phraseCode, this.discussionCount, {
				'#COUNT#': String(this.discussionCount),
			}) ?? '';
		},
		emptyText(): string
		{
			return this.isThreadEntry
				? this.loc('IM_MESSAGE_COMMENTS_PANEL_THREAD_EMPTY_TEXT')
				: this.loc('IM_MESSAGE_COMMENTS_PANEL_EMPTY_TEXT');
		},
		noComments(): boolean
		{
			return this.discussionCount === 0;
		},
		// AC-045: without the right to start a thread, or with threads turned off in the chat, the empty
		// plate would offer an action the server refuses. A plate that already counts replies stays: a
		// discussion opened before remains readable at any value of the switch.
		// Channels keep their plate as it is - commenting has its own rules there.
		showEntry(): boolean
		{
			if (!this.isThreadEntry || !this.noComments)
			{
				return true;
			}

			return ThreadManager.canCreateThread(this.dialogId);
		},
		lastUsers(): ImModelUser[]
		{
			return [...this.commentInfo.lastUserIds]
				.map((userId) => {
					return this.$store.getters['users/get'](userId);
				})
				.reverse();
		},
		unreadCounter(): number
		{
			return this.$store.getters['counters/getCounterByChatId'](this.commentsChatId) ?? 0;
		},
		unreadCount(): string
		{
			if (!this.unreadCounter)
			{
				return '';
			}

			return `+${this.unreadCounter}`;
		},
		// The plate is the way back into an existing discussion, so its name repeats the visible text
		// and spells out the bare number of the unread badge next to it.
		plateLabel(): string
		{
			const text = this.noComments ? this.emptyText : this.discussionCountText;
			if (this.unreadCounter === 0)
			{
				return text;
			}

			return Loc.getMessage('IM_MESSAGE_COMMENTS_PANEL_UNREAD_ARIA', {
				'#TEXT#': text,
				'#COUNT#': String(this.unreadCounter),
			}) ?? text;
		},
		isSubscribed(): boolean
		{
			return this.$store.getters['messages/comments/isUserSubscribed'](this.message.id);
		},
		showSubscribeIcon(): boolean
		{
			return ThreadManager.canSubscribe(this.dialogId);
		},
		subscribeIconTitle(): string
		{
			if (this.isThreadEntry)
			{
				return this.isSubscribed
					? this.loc('IM_MESSAGE_COMMENTS_PANEL_THREAD_ICON_UNSUBSCRIBE')
					: this.loc('IM_MESSAGE_COMMENTS_PANEL_THREAD_ICON_SUBSCRIBE');
			}

			return this.isSubscribed
				? this.loc('IM_MESSAGE_COMMENTS_PANEL_ICON_UNSUBSCRIBE')
				: this.loc('IM_MESSAGE_COMMENTS_PANEL_ICON_SUBSCRIBE');
		},
		isRealMessage(): boolean
		{
			return this.$store.getters['messages/isRealMessage'](this.message.id);
		},
	},
	watch: {
		// The pop belongs to a number that changed, not to a plate that was just drawn: the plate lives
		// in the feed of a channel too, and the first paint there would pop every count at once.
		discussionCount(): void
		{
			this.countChanged = true;
		},
	},
	methods: {
		onCommentsClick()
		{
			if (!this.isRealMessage)
			{
				return;
			}

			const permissionManager = PermissionManager.getInstance();
			if (!permissionManager.canPerformActionByRole(ActionByRole.openComments, this.dialogId))
			{
				return;
			}

			if (this.isThreadEntry)
			{
				Analytics.getInstance().thread.onOpenFromMessagePlate();

				// the thread opens as a panel of the sidebar of its chat, by the same request the list
				// of threads makes - the plate names the post, the panel discovers the rest
				this.getEmitter().emit(EventType.sidebar.open, {
					panel: SidebarDetailBlock.threadDetail,
					dialogId: this.dialogId,
					entityId: String(this.message.id),
				});

				return;
			}

			this.getEmitter().emit(EventType.dialog.openComments, { messageId: this.message.id });
		},
		// AC-017: the bell of the plate is a surface of its own - neither the header of a thread, nor
		// the menu of one, nor the menu of a message - and it names itself accordingly. The plate also
		// stands under the posts of a channel, and those name nothing: their label keeps the shape it
		// has in production.
		onSubscribeIconClick()
		{
			const source = this.isThreadEntry ? CommentSubscriptionSource.messagePlate : null;

			if (this.isSubscribed)
			{
				CommentsService.unsubscribe(this.message.id as number, source);

				return;
			}

			CommentsService.subscribe(this.message.id as number, source);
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
	// The informational half of the plate is the button that opens the discussion, and the bell is a
	// button of its own next to it - a single button around both would nest one control inside another.
	// The container keeps its own click so that the strip around the two buttons opens the discussion
	// with the pointer exactly as it did before.
	template: `
		<slot v-if="showEntry" :totalCount="discussionCount" :unreadCount="unreadCount" :label="plateLabel" :onCommentsClick="onCommentsClick">
			<div
				class="bx-im-message-comments-panel__container"
				data-testid="im-message-comments-panel"
				@click="onCommentsClick"
			>
				<button
					type="button"
					class="bx-im-message-comments-panel__left"
					:aria-label="plateLabel"
					data-testid="im-message-comments-panel-open-btn"
					@click.stop="onCommentsClick"
				>
					<span v-if="noComments" class="bx-im-message-comments-panel__empty_container">
						<span class="bx-im-message-comments-panel__empty_icon"></span>
						<span class="bx-im-message-comments-panel__text">{{ emptyText }}</span>
					</span>
					<span v-else class="bx-im-message-comments-panel__meta_container">
						<span class="bx-im-message-comments-panel__user_container">
							<TransitionGroup name="bx-im-message-comments-panel__user_animation">
								<span v-for="(user, index) in lastUsers" :key="user.id" class="bx-im-message-comments-panel__user_avatar" :class="'--image-' + (index + 1)">
									<ChatAvatar
										:avatarDialogId="user.id"
										:contextDialogId="dialogId"
										:size="AvatarSize.S"
										:withTooltip="false"
									/>
								</span>
							</TransitionGroup>
						</span>
						<span :key="discussionCount" class="bx-im-message-comments-panel__text" :class="{'--count': countChanged}">{{ discussionCountText }}</span>
						<FadeAnimation :duration="200">
							<span v-if="unreadCount" class="bx-im-message-comments-panel__unread-counter">{{ unreadCount }}</span>
						</FadeAnimation>
					</span>
				</button>
				<div v-if="showSubscribeIcon" :title="subscribeIconTitle" class="bx-im-message-comments-panel__right">
					<button
						type="button"
						class="bx-im-message-comments-panel__subscribe-icon"
						:class="{'--active': isSubscribed}"
						:aria-label="subscribeIconTitle"
						data-testid="im-message-comments-panel-subscribe-btn"
						@click.stop="onSubscribeIconClick"
					></button>
				</div>
			</div>
		</slot>
	`,
});
