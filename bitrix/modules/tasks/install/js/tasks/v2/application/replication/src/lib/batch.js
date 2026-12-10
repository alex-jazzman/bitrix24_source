/**
 * Section group actions (API-S7 `action`) + a separate pause/resume (API-S6).
 * Changing the replication conditions themselves is out of scope (PRD section 4).
 */
export const BatchAction = Object.freeze({
	ChangeResponsible: 'changeResponsible',
	ChangeOriginator: 'changeOriginator',
	ChangeAuditors: 'changeAuditors',
	ChangeAccomplices: 'changeAccomplices',
	MoveToProject: 'moveToProject',
	Delete: 'delete',
});

/**
 * Row menu actions (TPL-D1). Values are the wire ids main.ui.grid passes into
 * ONCLICK: `BX.Tasks.V2.Replication.runRowAction('<id>', templateId)`.
 */
export const RowAction = Object.freeze({
	OpenTemplate: 'openTemplate',
	EditRepeat: 'editRepeat',
	Pause: 'pause',
	Resume: 'resume',
	Delete: 'delete',
});

/** Per-row status of a batch result (API-S6/S7 `results[].status`). */
export const BatchResultStatus = Object.freeze({
	Ok: 'ok',
	Denied: 'denied',
	Error: 'error',
});

/**
 * Folds per-row batch results into a clear summary (ERR-S-011: not "silently").
 *
 * @param {{ id: number, status: string, message?: string }[]} results
 * @returns {{ ok: number[], denied: number[], error: number[], total: number }}
 */
export function summarizeBatchResults(results: Object[]): Object
{
	const summary = { ok: [], denied: [], error: [], total: 0 };

	(results ?? []).forEach((row: Object) => {
		summary.total += 1;
		if (row.status === BatchResultStatus.Ok)
		{
			summary.ok.push(row.id);
		}
		else if (row.status === BatchResultStatus.Denied)
		{
			summary.denied.push(row.id);
		}
		else
		{
			summary.error.push(row.id);
		}
	});

	return summary;
}
