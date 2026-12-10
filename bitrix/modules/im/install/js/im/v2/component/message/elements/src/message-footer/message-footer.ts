import { defineComponent, type PropType } from 'ui.vue3';

import { Core } from 'im.v2.application.core';
import { ThreadManager } from 'im.v2.lib.channel';
import { canHaveThreadEntry } from 'im.v2.lib.message-component';
import { type ImModelChat, type ImModelCommentInfo, type ImModelMessage } from 'im.v2.model';

import { CommentsPanel } from '../comments-panel/comments-panel';

// AC-007: a thread nobody has started is entered from the time row of the message, so the plate
// under it would be a second entry into the same discussion. It comes back with the first reply.
// A channel post keeps the plate at any count - commenting is the point of the channel feed.
// The answer lives outside the component because it decides more than the footer itself: the plate
// is drawn inside the bubble of the message, so a media message has to know whether it needs one.
export const shouldShowCommentsPanel = (dialogId: string, message: ImModelMessage): boolean => {
	if (!ThreadManager.hasDiscussions(dialogId) || !canHaveThreadEntry(message))
	{
		return false;
	}

	if (!ThreadManager.areThreadsAvailable(dialogId))
	{
		return true;
	}

	const { replyCount }: ImModelCommentInfo = Core.getStore().getters['messages/comments/getByMessageId'](message.id);

	return replyCount > 0;
};

// @vue/component
export const MessageFooter = defineComponent({
	name: 'MessageFooter',
	components: { CommentsPanel } as { CommentsPanel: typeof CommentsPanel },
	props: {
		item: {
			type: Object as PropType<ImModelMessage>,
			required: true,
		},
		dialogId: {
			type: String,
			required: true,
		},
	},
	data(): { plateAppearedLater: boolean }
	{
		return {
			plateAppearedLater: false,
		};
	},
	computed: {
		dialog(): ImModelChat
		{
			return this.$store.getters['chats/get'](this.dialogId);
		},
		message(): ImModelMessage
		{
			return this.item;
		},
		showCommentsPanel(): boolean
		{
			return shouldShowCommentsPanel(this.dialogId, this.message);
		},
	},
	// The footer outlives the plate: it is drawn for every message, while the plate of a thread
	// arrives with the first reply. A plate missing at that moment joins a message already on screen,
	// so its count pops; a plate drawn with the message keeps the feed of a channel from popping whole.
	created(): void
	{
		this.plateAppearedLater = !this.showCommentsPanel;
	},
	template: `
		<CommentsPanel
			v-if="showCommentsPanel"
			:dialogId="dialogId"
			:item="item"
			:popCountOnMount="plateAppearedLater"
		/>
	`,
});
