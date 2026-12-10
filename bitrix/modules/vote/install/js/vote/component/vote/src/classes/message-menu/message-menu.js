import { Loc, Type } from 'main.core';
import { EventEmitter } from 'main.core.events';
import { Outline as OutlineIcons } from 'ui.icon-set.api.core';
import { type MenuItemOptions } from 'ui.system.menu';

import { MessageMenu } from 'im.v2.lib.menu';

import { VoteAnalytics } from 'vote.analytics';
import { VoteApplication } from 'vote.application';
import { type VoteElementState, type QuestionElementState } from 'vote.store.vote';

export class VoteMessageMenu extends MessageMenu
{
	#app: VoteApplication;

	constructor(applicationContext)
	{
		super(applicationContext);
		this.#app = VoteApplication.getInstance();
	}

	getMenuItems(): MenuItemOptions | null[]
	{
		return [
			this.getReplyItem(),
			this.getShowResultsItem(),
			this.getRevokeItem(),
			this.getCopyLinkItem(),
			...this.getPinItems(),
			this.getFavoriteItem(),
			this.getCompleteItem(),
			this.getResumeItem(),
			this.getDeleteItem(),
		];
	}

	getCopyLinkItem(): MenuItemOptions
	{
		const copyLinkItem = super.getCopyLinkItem();
		const { onClick } = copyLinkItem;
		copyLinkItem.onClick = () => {
			onClick();
			VoteAnalytics.copyLink(this.context.dialogId, this.context.id, 'message_link');
		};

		return copyLinkItem;
	}

	getRevokeItem(): ?MenuItemOptions
	{
		if (!this.#canRevokeVote())
		{
			return null;
		}

		return {
			title: Loc.getMessage('VOTE_REVOKE'),
			icon: OutlineIcons.UNDO,
			onClick: () => {
				EventEmitter.emit('vote:message-menu:revoke-vote', { entityId: this.context.id });
				this.close();
			},
		};
	}

	getCompleteItem(): ?MenuItemOptions
	{
		if (!this.#canCompleteVote())
		{
			return null;
		}

		return {
			title: Loc.getMessage('VOTE_POPUP_BTN_COMPLETE'),
			icon: OutlineIcons.CHATS_WITH_CHECK,
			onClick: () => {
				EventEmitter.emit('vote:message-menu:complete-vote', { entityId: this.context.id });
				this.close();
			},
		};
	}

	getResumeItem(): ?MenuItemOptions
	{
		if (!this.#canResumeVote())
		{
			return null;
		}

		return {
			title: Loc.getMessage('VOTE_RESUME'),
			icon: OutlineIcons.RESUME,
			onClick: () => {
				// The menu returns the focus to its opener first: the form takes it from there and gives it back.
				this.close();
				EventEmitter.emit('vote:message-menu:resume-vote', { entityId: this.context.id });
			},
		};
	}

	getShowResultsItem(): ?MenuItemOptions
	{
		if (!this.#canShowResults())
		{
			return null;
		}

		return {
			title: Loc.getMessage('VOTE_SHOW_RESULTS'),
			icon: OutlineIcons.POLL,
			onClick: () => {
				EventEmitter.emit('vote:message-menu:results-vote', { entityId: this.context.id });
				this.close();
			},
		};
	}

	#getCurrentVote(): VoteElementState
	{
		const voteCollection = this.#app.getStore().getters['vote/getVoteCollection'];

		return voteCollection[this.context.componentParams.id];
	}

	#canCompleteVote(): boolean
	{
		const vote = this.#getCurrentVote();
		if (!vote)
		{
			return false;
		}

		return !vote.isCompleted && vote.canEdit;
	}

	// Only a card of the new mode with its cycle can be resumed: a legacy card keeps the old actions.
	#canResumeVote(): boolean
	{
		const vote = this.#getCurrentVote();
		if (!vote)
		{
			return false;
		}

		return vote.isCompleted
			&& vote.canEdit
			&& vote.lifecycleEnabled === true
			&& Type.isNumber(vote.cycleVersion)
		;
	}

	#canShowResults(): boolean
	{
		const vote = this.#getCurrentVote();
		const question = this.#getCurrentQuestion();

		if (!vote || !question)
		{
			return false;
		}

		return vote.canEdit
			&& this.#getCurrentQuestion().totalCounter > 0
		;
	}

	#canRevokeVote(): boolean
	{
		const vote = this.#getCurrentVote();
		if (!vote)
		{
			return false;
		}

		return !vote.isCompleted && vote.canRevoke && vote.isVoted;
	}

	#getCurrentQuestion(): QuestionElementState | null
	{
		const questions = this.context.componentParams.data?.questions;
		if (!questions)
		{
			return null;
		}

		const [firstQuestionId] = Object.keys(questions);
		const questionCollection = this.#app.getStore().getters['vote/getQuestionCollection'];

		return questionCollection[firstQuestionId] ?? null;
	}
}
