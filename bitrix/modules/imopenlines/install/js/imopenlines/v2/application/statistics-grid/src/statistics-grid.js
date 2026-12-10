import { Event, Text, Type } from 'main.core';
import { type BaseEvent, EventEmitter } from 'main.core.events';
import 'pull.client';

import { VoteHeadCells, type VoteHeadValue } from './vote-head-cells';
import { VoteHeadPopup } from './vote-head-popup';

type VoteHeadPullParams = {
	sessionId: number,
	voteValue?: number,
	commentValue?: ?string,
};

const EDITABLE_CELL_SELECTOR = '.ol-stat-vote-head--editable, .ol-stat-comment-head--editable';
const PULL_TAG = 'IMOL_STATISTICS';
const PULL_EVENT = 'onPullEvent-imopenlines';
const VOTE_HEAD_COMMAND = 'voteHead';

export class StatisticsGridApplication
{
	#popup: VoteHeadPopup;

	constructor()
	{
		this.#popup = new VoteHeadPopup(this.#onVoteSaved.bind(this));
	}

	start(): void
	{
		// main.ui.grid rebuilds its rows on every reload, so the listener has to outlive them
		Event.bind(document.body, 'click', this.#onCellClick.bind(this));

		BX.PULL.extendWatch(PULL_TAG);
		EventEmitter.subscribe(PULL_EVENT, this.#onPullEvent.bind(this));
	}

	#onCellClick(event: MouseEvent): void
	{
		if (!Type.isElementNode(event.target))
		{
			return;
		}

		const cell = event.target.closest(EDITABLE_CELL_SELECTOR);
		const sessionId = Text.toNumber(cell?.dataset.sessionId);
		if (sessionId <= 0)
		{
			return;
		}

		this.#popup
			.open({
				sessionId,
				bindElement: cell,
				...VoteHeadCells.read(sessionId),
			})
			.catch((error) => {
				console.error('imopenlines: vote head dialog is unavailable', error);
			});
	}

	#onVoteSaved(sessionId: number, saved: VoteHeadValue): void
	{
		VoteHeadCells.renderVote(sessionId, saved.rating);
		VoteHeadCells.renderComment(sessionId, saved.comment);
	}

	#onPullEvent(event: BaseEvent): void
	{
		const [command, params] = event.getData();
		if (command !== VOTE_HEAD_COMMAND)
		{
			return;
		}

		this.#applyPullUpdate(params);
	}

	#applyPullUpdate(params: VoteHeadPullParams): void
	{
		const sessionId = Text.toNumber(params.sessionId);

		if (!Type.isUndefined(params.voteValue))
		{
			VoteHeadCells.renderVote(sessionId, Text.toNumber(params.voteValue));
		}

		if (!Type.isUndefined(params.commentValue))
		{
			// the event carries the comment already html-encoded, empty (or null from older servers) once cleared
			VoteHeadCells.renderComment(sessionId, Text.decode(params.commentValue ?? ''));
		}
	}
}
