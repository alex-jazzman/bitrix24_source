import { Loc } from 'main.core';
import { BIcon, Outline } from 'ui.icon-set.api.vue';
import 'ui.icon-set.outline';
import { defineComponent } from 'ui.vue3';

import { ThreadManager } from 'im.v2.lib.channel';
import { ThreadMenu } from 'im.v2.lib.menu';
import { type ImModelCommentInfo } from 'im.v2.model';
import { CommentSubscriptionSource } from 'im.v2.provider.service.comments';

import { ThreadParticipants } from './participants';
import { SubscribeToggle } from './subscribe-toggle';

import '../css/header.css';

const ACTION_ICON_SIZE = 24;

// @vue/component
export const ThreadHeader = defineComponent({
	name: 'ImThreadHeader',
	components: { BIcon, SubscribeToggle, ThreadParticipants },
	props: {
		parentDialogId: {
			type: String,
			required: true,
		},
		dialogId: {
			type: String,
			default: '',
		},
		postId: {
			type: Number,
			required: true,
		},
		// the panel names its region by this heading
		titleId: {
			type: String,
			default: '',
		},
		// the thread reached through the list of threads goes back to that list, a thread opened straight
		// from a message has nothing behind it - so the leading action is a chevron in one case and a
		// cross in the other, and the panel decides which
		secondLevel: {
			type: Boolean,
			default: false,
		},
		// the panel is the same in both states and only its width differs; the header follows that width
		isExpanded: {
			type: Boolean,
			default: false,
		},
	},
	emits: ['back', 'toggleExpand'],
	setup(): {
		Outline: typeof Outline,
		ACTION_ICON_SIZE: number,
		CommentSubscriptionSource: typeof CommentSubscriptionSource,
		contextMenu: ThreadMenu | null,
	}
	{
		return { Outline, ACTION_ICON_SIZE, CommentSubscriptionSource, contextMenu: null };
	},
	data(): { isMenuOpened: boolean }
	{
		return {
			isMenuOpened: false,
		};
	},
	computed: {
		commentInfo(): ImModelCommentInfo
		{
			return this.$store.getters['messages/comments/getByMessageId'](this.postId);
		},
		// the aggregate the server keeps, the same one the plate in the feed counts by: MESSAGE_COUNT
		// holds the system root and is not decreased by deletions
		replyCount(): number
		{
			return this.commentInfo.replyCount;
		},
		// a thread with no replies has nothing to count, and an empty line under the heading says less
		// than no line at all
		replyCountText(): string
		{
			return this.locPlural('IM_CONTENT_THREAD_HEADER_REPLY_COUNT', this.replyCount);
		},
		// LBS-84: asked of the parent, the same value the bell on the message plate reads - otherwise
		// the plate and the header would disagree about following the thread
		showSubscribeToggle(): boolean
		{
			if (this.dialogId === '')
			{
				return false;
			}

			return ThreadManager.canSubscribe(this.parentDialogId);
		},
		// the stack of followers needs room the narrow panel does not have, so it belongs to the wide state
		showParticipants(): boolean
		{
			return this.isExpanded;
		},
		leadingActionTitle(): string
		{
			return this.secondLevel
				? this.loc('IM_CONTENT_THREAD_BACK_TO_LIST')
				: this.loc('IM_CONTENT_THREAD_CLOSE');
		},
		// one switch with two directions: the panel is either as wide as the sidebar or as wide as the
		// whole content area, and the title says where the click leads
		expandActionTitle(): string
		{
			return this.isExpanded
				? this.loc('IM_CONTENT_THREAD_FULL_SCREEN_COLLAPSE')
				: this.loc('IM_CONTENT_THREAD_FULL_SCREEN_EXPAND');
		},
		expandActionIcon(): string
		{
			return this.isExpanded ? Outline.COLLAPSE_M : Outline.EXPAND_M;
		},
		// every item of the menu speaks about the thread, and the header outlives the loading of it
		showMenu(): boolean
		{
			return this.dialogId !== '';
		},
	},
	created(): void
	{
		const contextMenu = new ThreadMenu({ emitter: this.$Bitrix.eventEmitter });
		contextMenu.subscribe(ThreadMenu.events.close, this.onMenuClose);

		this.contextMenu = contextMenu;
	},
	beforeUnmount(): void
	{
		this.contextMenu?.unsubscribe(ThreadMenu.events.close, this.onMenuClose);
		this.contextMenu?.destroy();
	},
	methods: {
		onMenuClick(event: PointerEvent): void
		{
			this.isMenuOpened = true;
			this.contextMenu?.openMenu({ dialogId: this.dialogId }, event.currentTarget as HTMLElement);
		},
		onMenuClose(): void
		{
			this.isMenuOpened = false;
		},
		loc(phraseCode: string): string
		{
			return this.$Bitrix.Loc.getMessage(phraseCode);
		},
		// the plural forms have no counterpart on $Bitrix.Loc, and the template asks the component
		// for its phrases - so the call to main.core lives here and not in a computed
		locPlural(phraseCode: string, count: number): string
		{
			return Loc.getMessagePlural(phraseCode, count, { '#COUNT#': String(count) }) ?? '';
		},
	},
	template: `
		<div class="bx-im-content-thread-header__container" data-testid="im-thread-header">
			<button
				type="button"
				class="bx-im-content-thread-header__action"
				:title="leadingActionTitle"
				:data-testid="secondLevel ? 'im-thread-header-back-btn' : 'im-thread-header-close-btn'"
				@click="$emit('back')"
			>
				<BIcon :name="secondLevel ? Outline.CHEVRON_LEFT_L : Outline.CROSS_L" :size="ACTION_ICON_SIZE" />
			</button>
			<div class="bx-im-content-thread-header__title-box">
				<h2 class="bx-im-content-thread-header__title"
					:id="titleId || null"
					data-testid="im-thread-header-title"
				>{{ loc('IM_CONTENT_THREAD_HEADER_TITLE') }}</h2>
				<span
					v-if="replyCount > 0"
					class="bx-im-content-thread-header__reply-count"
					data-testid="im-thread-header-reply-count"
				>{{ replyCountText }}</span>
			</div>
			<ThreadParticipants
				v-if="showParticipants"
				:parentDialogId="parentDialogId"
				:dialogId="dialogId"
				:postId="postId"
			/>
			<SubscribeToggle
				v-if="showSubscribeToggle"
				:dialogId="dialogId"
				:withLabel="isExpanded"
				:source="CommentSubscriptionSource.threadHeader"
			/>
			<span class="bx-im-content-thread-header__divider" aria-hidden="true"></span>
			<button
				type="button"
				class="bx-im-content-thread-header__action --width"
				:class="isExpanded ? '--shrink' : '--grow'"
				:title="expandActionTitle"
				data-testid="im-thread-header-expand-btn"
				@click="$emit('toggleExpand')"
			>
				<BIcon :name="expandActionIcon" :size="ACTION_ICON_SIZE" />
			</button>
			<button
				v-if="showMenu"
				type="button"
				class="bx-im-content-thread-header__action"
				:title="loc('IM_CONTENT_THREAD_MENU')"
				aria-haspopup="true"
				:aria-expanded="isMenuOpened ? 'true' : 'false'"
				data-testid="im-thread-header-menu-btn"
				@click="onMenuClick"
			>
				<BIcon :name="Outline.MORE_M" :size="ACTION_ICON_SIZE" />
			</button>
		</div>
	`,
});
