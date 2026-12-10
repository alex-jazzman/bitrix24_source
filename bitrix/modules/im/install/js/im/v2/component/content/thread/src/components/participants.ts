import { defineComponent } from 'ui.vue3';

import { Core } from 'im.v2.application.core';
import { AvatarSize, ChatAvatar } from 'im.v2.component.elements.avatar';
import { UserListPopup } from 'im.v2.component.elements.user-list-popup';
import { Utils } from 'im.v2.lib.utils';
import { type ImModelUser } from 'im.v2.model';

import { ThreadMembersService } from '../classes/members-service';

import '../css/participants.css';

const POPUP_ID = 'bx-im-content-thread-participants';
// The stack assembles itself avatar by avatar; the mockup staggers them by index, and the step is
// small enough that the whole row is in place well before the animation of one avatar ends.
const POP_STAGGER = 60;

type ThreadParticipantsData = {
	showPopup: boolean,
	isLoading: boolean,
	memberIds: number[],
	subscribersCount: number | null,
};

type ThreadParticipantsSetup = {
	POPUP_ID: string,
	POP_STAGGER: number,
	membersService: ThreadMembersService | null,
	loadRequestId: number,
	unsubscribePull: (() => void) | null,
};

// @vue/component
export const ThreadParticipants = defineComponent({
	name: 'ImThreadParticipants',
	components: { ChatAvatar, UserListPopup } as { ChatAvatar: typeof ChatAvatar, UserListPopup: typeof UserListPopup },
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
	},
	setup(): ThreadParticipantsSetup
	{
		return { POPUP_ID, POP_STAGGER, membersService: null, loadRequestId: 0, unsubscribePull: null };
	},
	data(): ThreadParticipantsData
	{
		return {
			showPopup: false,
			isLoading: false,
			memberIds: [],
			subscribersCount: null,
		};
	},
	computed: {
		participants(): ImModelUser[]
		{
			return this.memberIds.slice(0, 3)
				.map((userId: number) => this.$store.getters['users/get'](userId));
		},
		memberCount(): number | null
		{
			return this.subscribersCount;
		},
		hiddenCount(): number
		{
			return Math.max(0, (this.memberCount ?? 0) - this.participants.length);
		},
		// the list needs the chat of the thread, and the header outlives its loading
		canOpenList(): boolean
		{
			return this.dialogId !== '' && this.memberIds.length > 0;
		},
		// the rendered mockup measures 24px per avatar and the scale has no such step - 22 (S) is two
		// pixels away, 32 (M) is eight, so the stack takes S
		avatarSize(): string
		{
			return AvatarSize.S;
		},
		stackLabel(): string
		{
			if (this.memberCount === null || this.memberCount === 0)
			{
				return this.loc('IM_CONTENT_THREAD_PARTICIPANTS');
			}

			return this.loc('IM_CONTENT_THREAD_PARTICIPANTS_COUNT', { '#COUNT#': this.memberCount });
		},
	},
	watch: {
		dialogId(): void
		{
			this.resetMembers();
			void this.loadMembers();
		},
	},
	created(): void
	{
		this.unsubscribePull = Core.getPullClient().subscribe({
			moduleId: 'im',
			command: 'commentSubscribeChanged',
			callback: this.onSubscriptionChange,
		}) as () => void;
		void this.loadMembers();
	},
	beforeUnmount(): void
	{
		this.unsubscribePull?.();
		this.resetMembers();
	},
	methods: {
		resetMembers(): void
		{
			this.loadRequestId++;
			this.membersService = null;
			this.memberIds = [];
			this.subscribersCount = null;
			this.showPopup = false;
			this.isLoading = false;
		},
		async loadMembers(): Promise<void>
		{
			if (this.dialogId === '')
			{
				return;
			}

			const service = this.getMembersService();
			const requestId = ++this.loadRequestId;
			this.isLoading = true;
			const page = await service.loadFirstPage();
			if (service !== this.membersService || requestId !== this.loadRequestId)
			{
				return;
			}

			if (page)
			{
				this.memberIds = page.ids;
				this.subscribersCount = page.subscribersCount;
				if (page.ids.length === 0)
				{
					this.showPopup = false;
				}
			}
			this.isLoading = false;
		},
		onSubscriptionChange(params: { dialogId: string, messageId: number }): void
		{
			if (params.dialogId === this.dialogId && params.messageId === this.postId)
			{
				void this.loadMembers();
			}
		},
		async onStackClick(): Promise<void>
		{
			if (this.showPopup)
			{
				this.showPopup = false;

				return;
			}

			this.showPopup = true;
			await this.loadMembers();
		},
		async onScroll(event: Event): Promise<void>
		{
			const target = event.target as HTMLElement;
			const service = this.getMembersService();
			const requestId = this.loadRequestId;
			if (this.isLoading || !Utils.dom.isOneScreenRemaining(target) || !service.hasMoreItemsToLoad())
			{
				return;
			}

			const page = await service.loadNextPage();
			if (page && service === this.membersService && requestId === this.loadRequestId)
			{
				this.memberIds = [...new Set([...this.memberIds, ...page.ids])];
			}
		},
		onPopupClose(): void
		{
			this.showPopup = false;
		},
		getMembersService(): ThreadMembersService
		{
			this.membersService = this.membersService ?? new ThreadMembersService(this.dialogId);

			return this.membersService;
		},
		loc(phraseCode: string, replacements: Record<string, string | number> = {}): string
		{
			return this.$Bitrix.Loc.getMessage(phraseCode, replacements);
		},
	},
	template: `
		<div v-if="participants.length > 0" class="bx-im-content-thread-participants__container">
			<button
				ref="stack"
				type="button"
				class="bx-im-content-thread-participants__stack"
				:class="{ '--open': showPopup }"
				:disabled="!canOpenList"
				:aria-label="stackLabel"
				aria-haspopup="true"
				:aria-expanded="showPopup ? 'true' : 'false'"
				data-testid="im-thread-header-participants"
				@click="onStackClick"
			>
				<span
					v-for="(participant, index) in participants"
					:key="participant.id"
					class="bx-im-content-thread-participants__avatar"
					:style="{ animationDelay: index * POP_STAGGER + 'ms' }"
				>
					<ChatAvatar
						:avatarDialogId="participant.id"
						:contextDialogId="parentDialogId"
						:size="avatarSize"
					/>
				</span>
				<span
					v-if="hiddenCount > 0"
					class="bx-im-content-thread-participants__counter"
					data-testid="im-thread-header-participants-counter"
				>+{{ hiddenCount }}</span>
			</button>
			<UserListPopup
				:id="POPUP_ID"
				:showPopup="showPopup"
				:loading="isLoading"
				:userIds="memberIds"
				:bindElement="$refs.stack || {}"
				:contextDialogId="dialogId"
				@close="onPopupClose"
				@scroll="onScroll"
			/>
		</div>
	`,
});
