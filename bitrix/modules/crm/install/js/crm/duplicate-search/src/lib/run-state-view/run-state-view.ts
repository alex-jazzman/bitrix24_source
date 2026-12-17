// Pure "`state` -> how it looks" table. The wire value is the only key; there is no intermediate
// dictionary between the server's `state` and this table. Loc keys are returned rather than
// translated text: this file has no `Loc`/`this.loc()` dependency, the Vue component does the
// actual lookup.
import { RunState } from '../../const/run-state';
import type { RunStateValue } from '../../const/run-state';

export const ProgressBarKind = Object.freeze({
	None: 'none',
	Determinate: 'determinate',
	Indeterminate: 'indeterminate',
});

export type ProgressBarKindValue = typeof ProgressBarKind[keyof typeof ProgressBarKind];

export type RunStateSubtitle =
	| {
		type: 'processedOfTotal',
		unit: 'entities' | 'buckets' | 'mergeGroups',
		processedItems: number,
		totalItems: number,
	}
	| null
;

export type RunStateView = {
	isHidden: boolean,
	titleKey: string | null,
	subtitle: RunStateSubtitle,
	progressBarKind: ProgressBarKindValue,
	progressRatio: number | null,
	showStopButton: boolean,
	showResultLink: boolean,
	showFoundGroups: boolean,
	showTotalEntities: boolean,
	resultIncomplete: boolean,
};

export type RunStateViewFields = {
	processedItems: number,
	totalItems: number,
	foundGroups: number,
	totalEntities: number | null,
	processedEntities: number | null,
	resultIncomplete: boolean,
};

const HIDDEN_VIEW: RunStateView = Object.freeze({
	isHidden: true,
	titleKey: null,
	subtitle: null,
	progressBarKind: ProgressBarKind.None,
	progressRatio: null,
	showStopButton: false,
	showResultLink: false,
	showFoundGroups: false,
	showTotalEntities: false,
	resultIncomplete: false,
});

function baseView(titleKey: string, overrides: Partial<RunStateView> = {}): RunStateView
{
	return {
		isHidden: false,
		titleKey,
		subtitle: null,
		progressBarKind: ProgressBarKind.None,
		progressRatio: null,
		showStopButton: false,
		showResultLink: false,
		showFoundGroups: false,
		showTotalEntities: false,
		resultIncomplete: false,
		...overrides,
	};
}

function ratioOf(processedItems: number, totalItems: number): number
{
	return totalItems > 0 ? Math.min(processedItems / totalItems, 1) : 1;
}

export function getRunStateView(state: RunStateValue, fields: RunStateViewFields): RunStateView
{
	const hasFoundGroups = fields.foundGroups > 0;
	const hasKnownSnapshotTotal = fields.totalEntities !== null;
	const hasEntityProgress = fields.processedEntities !== null && fields.totalEntities !== null;
	const entitySubtitle: RunStateSubtitle = fields.processedEntities !== null
			&& fields.totalEntities !== null
			&& fields.totalEntities > 0
		? {
			type: 'processedOfTotal' as const,
			unit: 'entities' as const,
			processedItems: fields.processedEntities,
			totalItems: fields.totalEntities,
		}
		: null
	;
	const entityProgressRatio = entitySubtitle === null
		? null
		: ratioOf(entitySubtitle.processedItems, entitySubtitle.totalItems)
	;

	switch (state)
	{
		case RunState.Preparing:
			return baseView('CRM_DUPLICATE_SEARCH_PROGRESS_STATE_PREPARING', {
				progressBarKind: ProgressBarKind.Indeterminate,
				showStopButton: true,
			});

		case RunState.Waiting:
			return baseView('CRM_DUPLICATE_SEARCH_PROGRESS_STATE_WAITING', { showStopButton: true });

		case RunState.CollectingKeys:
		{
			if (hasEntityProgress)
			{
				return baseView('CRM_DUPLICATE_SEARCH_PROGRESS_STATE_COLLECTING_KEYS', {
					subtitle: entitySubtitle,
					progressBarKind: ProgressBarKind.Indeterminate,
					showStopButton: true,
				});
			}

			return baseView('CRM_DUPLICATE_SEARCH_PROGRESS_STATE_COLLECTING_KEYS', {
				subtitle: {
					type: 'processedOfTotal',
					unit: 'entities',
					processedItems: fields.processedItems,
					totalItems: fields.totalItems,
				},
				progressBarKind: ProgressBarKind.Determinate,
				progressRatio: ratioOf(fields.processedItems, fields.totalItems),
				showStopButton: true,
			});
		}

		case RunState.Grouping:
			if (!hasEntityProgress)
			{
				return baseView('CRM_DUPLICATE_SEARCH_PROGRESS_STATE_GROUPING', {
					progressBarKind: ProgressBarKind.Indeterminate,
					showFoundGroups: true,
					showStopButton: true,
				});
			}

			return baseView('CRM_DUPLICATE_SEARCH_PROGRESS_STATE_GROUPING', {
				subtitle: entitySubtitle,
				progressBarKind: entityProgressRatio === null ? ProgressBarKind.None : ProgressBarKind.Determinate,
				progressRatio: entityProgressRatio,
				showFoundGroups: true,
				showTotalEntities: hasKnownSnapshotTotal,
				showStopButton: true,
			});

		case RunState.AutoMerging:
			if (!hasEntityProgress)
			{
				return baseView('CRM_DUPLICATE_SEARCH_PROGRESS_STATE_AUTO_MERGING', {
					progressBarKind: ProgressBarKind.Indeterminate,
					showStopButton: true,
				});
			}

			return baseView('CRM_DUPLICATE_SEARCH_PROGRESS_STATE_AUTO_MERGING', {
				subtitle: entitySubtitle,
				progressBarKind: entityProgressRatio === null ? ProgressBarKind.None : ProgressBarKind.Determinate,
				progressRatio: entityProgressRatio,
				showTotalEntities: hasKnownSnapshotTotal,
				showStopButton: true,
			});

		case RunState.Deferred:
			return baseView('CRM_DUPLICATE_SEARCH_PROGRESS_STATE_DEFERRED', {
				showStopButton: true,
				showResultLink: hasFoundGroups,
			});

		case RunState.Stopping:
			return baseView('CRM_DUPLICATE_SEARCH_PROGRESS_STATE_STOPPING');

		case RunState.Stopped:
			return baseView('CRM_DUPLICATE_SEARCH_PROGRESS_STATE_STOPPED', { showResultLink: hasFoundGroups });

		case RunState.Done:
			return baseView(fields.resultIncomplete
				? 'CRM_DUPLICATE_SEARCH_PROGRESS_STATE_DONE_INCOMPLETE'
				: 'CRM_DUPLICATE_SEARCH_PROGRESS_STATE_DONE', {
				subtitle: entitySubtitle,
				progressRatio: entityProgressRatio,
				showTotalEntities: false,
				showResultLink: true,
				resultIncomplete: fields.resultIncomplete,
			});

		case RunState.Failed:
			return baseView('CRM_DUPLICATE_SEARCH_PROGRESS_STATE_FAILED', { showResultLink: hasFoundGroups });

		case RunState.Cancelled:
		default:
			return HIDDEN_VIEW;
	}
}
