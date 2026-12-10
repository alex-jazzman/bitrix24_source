import type { ImModelChat } from 'im.v2.model';
import type { ImolModelRecentItem } from 'imopenliens.v2.model';

// @vue/component
export const ItemCounter = {
	name: 'ItemCounter',
	props:
	{
		item: {
			type: Object,
			required: true,
		},
	},
	computed:
	{
		recentItem(): ImolModelRecentItem
		{
			return this.item;
		},
		dialog(): ?ImModelChat
		{
			return this.$store.getters['chats/get'](this.item.dialogId);
		},
		counter(): number
		{
			return this.$store.getters['counters/getCounterByChatId'](this.dialog.chatId);
		},
		isChatMarkedUnread(): boolean
		{
			return this.$store.getters['counters/getUnreadStatus'](this.dialog.chatId);
		},
		formattedCounter(): string
		{
			return this.formatCounter(this.counter);
		},
		showUnreadWithoutCounter(): boolean
		{
			return this.isChatMarkedUnread && this.counter === 0;
		},
		showUnreadWithCounter(): boolean
		{
			return this.isChatMarkedUnread && this.counter > 0;
		},
		showCounter(): boolean
		{
			return this.counter > 0 && !this.isChatMarkedUnread;
		},
	},
	methods:
	{
		formatCounter(counter: number): string
		{
			return counter > 99 ? '99+' : counter.toString();
		},
	},
	template: `
		<div class="bx-imol-list-recent-item__counter_wrap">
			<div class="bx-imol-list-recent-item__counter_container">
				<div
					v-if="showUnreadWithoutCounter"
					class="bx-imol-list-recent-item__counter_number --no-counter"
					data-testid="imol-recent-item-unread-marker"
				></div>
				<div
					v-else-if="showUnreadWithCounter"
					class="bx-imol-list-recent-item__counter_number --with-unread"
					data-testid="imol-recent-item-counter"
				>
					{{ formattedCounter }}
				</div>
				<div
					v-else-if="showCounter"
					class="bx-imol-list-recent-item__counter_number"
					data-testid="imol-recent-item-counter"
				>
					{{ formattedCounter }}
				</div>
			</div>
		</div>
	`,
};
