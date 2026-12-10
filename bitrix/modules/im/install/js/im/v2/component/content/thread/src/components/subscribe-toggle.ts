import { BIcon, Outline } from 'ui.icon-set.api.vue';
import 'ui.icon-set.outline';
import { Chip, ChipDesign, ChipSize } from 'ui.system.chip.vue';
import { defineComponent } from 'ui.vue3';

import { type ImModelChat } from 'im.v2.model';
import { CommentsService } from 'im.v2.provider.service.comments';

const ICON_SIZE = 24;

// @vue/component
export const SubscribeToggle = defineComponent({
	name: 'SubscribeToggle',
	components: { BIcon, Chip },
	props: {
		dialogId: {
			type: String,
			required: true,
		},
		/**
		 * The presentation, and the surface that mounts the control knows it: the expanded panel of a
		 * thread is as wide as the whole content area and takes the chip the mockup draws, the narrow one
		 * has room for the bare icon only. Nothing here watches the width - since the resizable dock went
		 * away, no surface can be one thing at one width and another at another.
		 */
		withLabel: {
			type: Boolean,
			default: false,
		},
		// AC-017: the surface that mounts the control names itself to the server.
		source: {
			type: String,
			default: '',
		},
	},
	setup(): Object
	{
		return { Outline, ICON_SIZE, ChipDesign, ChipSize };
	},
	computed: {
		dialog(): ImModelChat
		{
			return this.$store.getters['chats/get'](this.dialogId, true);
		},
		// Absent while the store holds no link between the chat of the discussion and the message it hangs
		// on - the same pair ThreadMessageMenu asks about before offering its own items.
		postMessageId(): number | undefined
		{
			return this.$store.getters['messages/comments/getMessageIdByChatId'](this.dialog.chatId);
		},
		isSubscribed(): boolean
		{
			return this.$store.getters['messages/comments/isUserSubscribed'](this.postMessageId);
		},
		// the eye is crossed out while nobody is watching, and open the moment the thread is followed
		followIcon(): string
		{
			return this.isSubscribed ? Outline.OBSERVER : Outline.CROSSED_EYE;
		},
		// the chip says the state it is in, so it names itself by that state as well
		followLabel(): string
		{
			return this.isSubscribed
				? this.loc('IM_CONTENT_THREAD_FOLLOW_CHIP_FOLLOWING')
				: this.loc('IM_CONTENT_THREAD_FOLLOW_CHIP_NOT_FOLLOWING');
		},
		// the accent belongs to the followed state, the way the chips of the copilot toolbar carry theirs
		chipDesign(): string
		{
			return this.isSubscribed ? ChipDesign.OutlineAccent2 : ChipDesign.Outline;
		},
	},
	methods: {
		onToggleClick(): void
		{
			// without the root message there is nothing to follow, and the service would go to the server
			// with an empty id
			if (!this.postMessageId)
			{
				return;
			}

			if (this.isSubscribed)
			{
				CommentsService.unsubscribe(this.postMessageId, this.source);

				return;
			}

			CommentsService.subscribe(this.postMessageId, this.source);
		},
		loc(phraseCode: string): string
		{
			return this.$Bitrix.Loc.getMessage(phraseCode);
		},
	},
	/**
	 * Two presentations of one control, and both of them are switches: the chip of the mockup, which
	 * names itself by the visible state it shows, and the bare icon, which has no text and is named by
	 * the action instead - the state it is in comes from `aria-checked`, so the tooltip repeats the
	 * name rather than the state. The DS chip is a div with a
	 * tabindex and no semantics of its own, so the role, the state and the key it misses are put on it
	 * from here - Enter it handles itself, Space it does not, and a switch has to answer both.
	 */
	template: `
		<Chip
			v-if="withLabel"
			class="bx-im-content-thread-header__follow-chip"
			:design="chipDesign"
			:size="ChipSize.Sm"
			:rounded="true"
			:icon="followIcon"
			:text="followLabel"
			role="switch"
			:aria-checked="isSubscribed ? 'true' : 'false'"
			data-testid="im-comments-header-follow-toggle"
			@click="onToggleClick"
			@keydown.space.prevent="onToggleClick"
		/>
		<button
			v-else
			type="button"
			class="bx-im-content-thread-header__action --follow"
			:class="{ '--following': isSubscribed }"
			role="switch"
			:aria-checked="isSubscribed ? 'true' : 'false'"
			:aria-label="loc('IM_CONTENT_THREAD_FOLLOW_TOGGLE_TEXT')"
			:title="loc('IM_CONTENT_THREAD_FOLLOW_TOGGLE_TEXT')"
			data-testid="im-comments-header-follow-toggle"
			@click="onToggleClick"
		>
			<BIcon :name="followIcon" :size="ICON_SIZE" />
		</button>
	`,
});
