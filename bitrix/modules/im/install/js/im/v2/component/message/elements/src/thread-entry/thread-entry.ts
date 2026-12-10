import { BIcon, Outline } from 'ui.icon-set.api.vue';
import 'ui.icon-set.outline';
import { defineComponent, type PropType } from 'ui.vue3';

import { Core } from 'im.v2.application.core';
import { ThreadManager } from 'im.v2.lib.channel';
import { canHaveThreadEntry } from 'im.v2.lib.message-component';
import { type ImModelMessage } from 'im.v2.model';

import { CommentsPanel } from '../comments-panel/comments-panel';

import './thread-entry.css';

const ICON_SIZE = 16;

// AC-007: whether the time row of a message with a bubble shows the entry into a thread nobody has
// started. An empty chat draws nothing - the rows of the copilot and of the bizproc know no chat and
// no threads. Channels are out as well: `canCreateThread` is false for them, and their posts keep
// the plate under the message. From the first reply on the plate takes the entry over, so a thread
// that exists is never offered twice. A bubbleless message asks none of this: it carries the compact
// panel, which stays beside the content and starts counting replies instead of disappearing.
export const canDrawThreadEntry = (message: ImModelMessage, dialogId: string): boolean => {
	if (dialogId === '' || !canHaveThreadEntry(message))
	{
		return false;
	}

	const { replyCount } = Core.getStore().getters['messages/comments/getByMessageId'](message.id);

	return ThreadManager.canCreateThread(dialogId) && replyCount === 0;
};

// The entry is a consumer of the CommentsPanel slot, like the compact pill of a bubbleless message:
// the panel keeps the rights and the analytics of the open, this component only draws the glyph. It
// renders an element or nothing at all, so a flex parent that spaces it with `gap` is left untouched
// where there is no thread to offer.
// @vue/component
export const ThreadEntry = defineComponent({
	name: 'ThreadEntry',
	components: { BIcon, CommentsPanel },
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
	setup(): { Outline: typeof Outline, ICON_SIZE: number }
	{
		return { Outline, ICON_SIZE };
	},
	computed: {
		message(): ImModelMessage
		{
			return this.item;
		},
		showEntry(): boolean
		{
			return canDrawThreadEntry(this.message, this.dialogId);
		},
	},
	template: `
		<CommentsPanel
			v-if="showEntry"
			v-slot="{ onCommentsClick, label }"
			:item="item"
			:dialogId="dialogId"
		>
			<button
				type="button"
				class="bx-im-message-thread-entry"
				:aria-label="label"
				:title="label"
				data-testid="im-message-thread-entry-btn"
				@click.stop="onCommentsClick"
			>
				<BIcon :name="Outline.THREAD_SINGLE" :size="ICON_SIZE" />
			</button>
		</CommentsPanel>
	`,
});
