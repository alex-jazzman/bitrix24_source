import { EventEmitter } from 'main.core.events';
import { ReactionName } from 'ui.reaction.item';
import { defineComponent } from 'ui.vue3';

import { DialogScrollThreshold, EventType } from 'im.v2.const';
import { ChannelManager } from 'im.v2.lib.channel';
import { ReactionManager } from 'im.v2.lib.reaction';
import { type ImModelReactions, type ImModelMessage, type ImModelChat } from 'im.v2.model';

import { ReactionItem } from './components/item';

import './list.css';

// @vue/component
export const ReactionList = defineComponent({
	name: 'ReactionList',
	components: { ReactionItem },
	props: {
		messageId: {
			type: [String, Number],
			required: true,
		},
	},
	data(): { reactionsToAnimate: Set<string> }
	{
		return {
			reactionsToAnimate: new Set<string>(),
		};
	},
	computed: {
		message(): ImModelMessage
		{
			return this.$store.getters['messages/getById'](this.messageId);
		},
		dialog(): ImModelChat
		{
			return this.$store.getters['chats/getByChatId'](this.message.chatId);
		},
		reactionsData(): ImModelReactions
		{
			return this.$store.getters['messages/reactions/getByMessageId'](this.messageId);
		},
		reactionCounters(): { [key: string]: number }
		{
			return this.reactionsData?.reactionCounters ?? {};
		},
		ownReactions(): Set<string>
		{
			return this.reactionsData?.ownReactions ?? new Set();
		},
		ownReactionsList(): string[]
		{
			return [...this.ownReactions];
		},
		reactionListToShow(): string[]
		{
			return Object.keys(ReactionName).filter((reaction) => {
				return Boolean(this.reactionCounters[reaction]);
			});
		},
		needToShowReactionsContainer(): boolean
		{
			return Object.keys(this.reactionCounters).length > 0;
		},
		isChannel(): boolean
		{
			return ChannelManager.isChannel(this.dialog.dialogId);
		},
		showAvatars(): boolean
		{
			return !this.isChannel;
		},
	},
	watch: {
		reactionCounters(newCounters: { [key: string]: number }, oldCounters: { [key: string]: number })
		{
			const newReactions = Object.keys(newCounters);
			const oldReactions = Object.keys(oldCounters);

			for (const reaction of newReactions)
			{
				if (!oldReactions.includes(reaction))
				{
					this.reactionsToAnimate.add(reaction);
				}
			}
		},
		// The panel and the context menu choose a reaction without this list, so an own reaction of a kind
		// that others already put is the only sign that its plate has to play the animation.
		ownReactionsList(newReactions: string[], oldReactions: string[])
		{
			for (const reaction of newReactions)
			{
				if (!oldReactions.includes(reaction))
				{
					this.reactionsToAnimate.add(reaction);
				}
			}
		},
		needToShowReactionsContainer(newValue, oldValue)
		{
			if (!oldValue && newValue)
			{
				EventEmitter.emit(EventType.dialog.scrollToBottom, {
					chatId: this.message.chatId,
					threshold: DialogScrollThreshold.nearTheBottom,
					animation: false,
				});
			}
		},
	},
	methods: {
		onReactionClick(reaction: string)
		{
			if (!this.ownReactions.has(reaction) && ReactionManager.canSetReactions(this.messageId as number))
			{
				this.reactionsToAnimate.add(reaction);
			}

			ReactionManager.toggleReaction(this.messageId as number, reaction);
		},
		getReactionUsers(reaction: string): number[]
		{
			const users = this.reactionsData.reactionUsers[reaction];
			if (!users)
			{
				return [];
			}

			return [...users];
		},
	},
	template: `
		<div v-if="needToShowReactionsContainer" class="bx-im-reaction-list__container bx-im-reaction-list__scope">
			<ReactionItem
				v-for="reactionType in reactionListToShow"
				:key="reactionType + messageId"
				:messageId="messageId"
				:type="reactionType"
				:counter="reactionCounters[reactionType]"
				:users="getReactionUsers(reactionType)"
				:selected="ownReactions.has(reactionType)"
				:animate="reactionsToAnimate.has(reactionType)"
				:showAvatars="showAvatars"
				@click="onReactionClick(reactionType)"
				@animationFinish="reactionsToAnimate.delete(reactionType)"
			/>
		</div>
	`,
});
