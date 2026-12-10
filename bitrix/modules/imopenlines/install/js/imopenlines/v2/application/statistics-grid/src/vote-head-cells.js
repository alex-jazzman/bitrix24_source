import { Dom, Text } from 'main.core';

export type VoteHeadValue = {
	rating: number,
	comment: string,
};

const VOTE_CELL_ID_PREFIX = 'ol-vote-head-';
const COMMENT_CELL_ID_PREFIX = 'ol-comment-head-';
const NEW_LINE_PATTERN = /\r\n|\r|\n/g;

const getCell = (idPrefix: string, sessionId: number): ?HTMLElement => {
	return document.getElementById(`${idPrefix}${sessionId}`);
};

/**
 * Head vote and comment cells of a statistics grid row. Rebuilds them exactly as the component
 * renders them on the server, so a live update is indistinguishable from a page reload.
 */
export class VoteHeadCells
{
	static read(sessionId: number): VoteHeadValue
	{
		return {
			rating: Text.toNumber(getCell(VOTE_CELL_ID_PREFIX, sessionId)?.dataset.rating),
			comment: getCell(COMMENT_CELL_ID_PREFIX, sessionId)?.dataset.comment ?? '',
		};
	}

	static renderVote(sessionId: number, rating: number): void
	{
		const cell = getCell(VOTE_CELL_ID_PREFIX, sessionId);
		if (!cell)
		{
			return;
		}

		const ratingClass = rating > 0 ? ` ol-stat-rating-head-${rating}` : '';

		Dom.adjust(cell, {
			attrs: { title: rating > 0 ? `${rating}/5` : '' },
			dataset: { rating: String(rating) },
			html: `<span class="ol-stat-rating-head"><span class="ol-stat-rating-head-wrap${ratingClass}"></span></span>`,
		});
	}

	static renderComment(sessionId: number, comment: string): void
	{
		const cell = getCell(COMMENT_CELL_ID_PREFIX, sessionId);
		if (!cell)
		{
			return;
		}

		const content = comment === ''
			? { text: cell.dataset.emptyText ?? '' }
			: { html: Text.encode(comment).replaceAll(NEW_LINE_PATTERN, '<br />') };

		Dom.adjust(cell, { dataset: { comment }, ...content });
	}
}
