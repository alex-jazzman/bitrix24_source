// Mirrors the backend enum Bitrix\Tasks\V2\Internal\Service\Ranking\RelationKind:
// the discriminator the relation selectors send so the server knows which kind of
// link is being created and which task the ranking journal must credit.
export const RelationKind = Object.freeze({
	Parent: 'parent',
	Related: 'related',
	Subtask: 'subtask',
	Gantt: 'gantt',
});
