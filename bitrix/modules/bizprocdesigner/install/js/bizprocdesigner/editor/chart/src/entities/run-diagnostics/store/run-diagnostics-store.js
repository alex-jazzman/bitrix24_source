import { Loc, Text } from 'main.core';
import { UI } from 'ui.notification';
import { defineStore } from 'ui.vue3.pinia';

import { runDiagnosticsApi, RunDiagnosticsErrorCode, runDiagnosticsErrorCodeOf } from '../api';
import {
	type NodeDiagnostics,
	type RunDiagnostics,
	type RunItem,
	type RunList,
	type RunNodeState,
	type TemplateJournal,
} from '../types';

const NEUTRAL_STATE: RunNodeState = 'neutral';
const PHRASE_PREFIX = 'BIZPROCDESIGNER_EDITOR_RUN_DIAGNOSTICS_';
// A page may hold no run available to the user while more follow it; a few such pages are read through at once.
const EMPTY_PAGE_FOLLOW_LIMIT = 2;

// A failure of a choice or a switch the user made is told by a notification: its button is already out of sight.
function notifyFailure(code: string): void
{
	UI.Notification.Center.notify({
		content: Text.encode(Loc.getMessage(`${PHRASE_PREFIX}${code}`) ?? ''),
		autoHideDelay: 4000,
	});
}

// Reads the page at the cursor, and the next ones while a page is empty, as long as the read is still wanted.
async function readRunPage(
	templateId: number,
	cursor: ?string,
	isWanted: () => boolean,
	follows: number = 0,
): Promise<RunList>
{
	const list = await runDiagnosticsApi.list({ templateId, cursor });
	const isFollowed = isWanted()
		&& list.items.length === 0
		&& list.nextCursor !== null
		&& follows < EMPTY_PAGE_FOLLOW_LIMIT
	;

	return isFollowed ? readRunPage(templateId, list.nextCursor, isWanted, follows + 1) : list;
}

type RunDiagnosticsState = {
	templateId: ?number,
	runs: RunItem[],
	nextCursor: ?string,
	journal: ?TemplateJournal,
	selected: ?RunDiagnostics,
	isLoadingList: boolean,
	isLoadingRun: boolean,
	isEnablingJournal: boolean,
	error: mixed,
	listError: mixed,
	listGeneration: number,
	selectGeneration: number,
};

/**
 * The production run chosen for the diagnostics on the canvas. A node of the run is keyed by its name, which
 * is the id of its block. Each list read and each select carries a generation: an answer overtaken by a later
 * request, or by an exit, is dropped.
 */
export const useRunDiagnosticsStore = defineStore('bizprocdesigner-editor-run-diagnostics', {
	state: (): RunDiagnosticsState => ({
		templateId: null,
		runs: [],
		nextCursor: null,
		journal: null,
		selected: null,
		isLoadingList: false,
		isLoadingRun: false,
		isEnablingJournal: false,
		error: null,
		listError: null,
		listGeneration: 0,
		selectGeneration: 0,
	}),
	getters: {
		isActive: (state: RunDiagnosticsState): boolean => state.selected !== null,
		nodeStateOf: (state: RunDiagnosticsState): (blockId: string) => RunNodeState | null => {
			return (blockId: string): RunNodeState | null => {
				if (state.selected === null)
				{
					return null;
				}

				return state.selected.nodes[blockId]?.state ?? NEUTRAL_STATE;
			};
		},
		nodeDiagnosticsOf: (state: RunDiagnosticsState): (blockId: string) => NodeDiagnostics | null => {
			return (blockId: string): NodeDiagnostics | null => state.selected?.nodes[blockId] ?? null;
		},
	},
	actions: {
		async loadRuns(templateId: number): Promise<void>
		{
			this.templateId = templateId;
			await this.readRuns(null, false);
		},
		async loadMore(): Promise<void>
		{
			if (this.templateId === null || this.nextCursor === null || this.isLoadingList)
			{
				return;
			}

			await this.readRuns(this.nextCursor, true);
		},
		async readRuns(cursor: ?string, append: boolean): Promise<void>
		{
			this.listGeneration += 1;
			const generation = this.listGeneration;
			this.isLoadingList = true;
			this.error = null;
			this.listError = null;

			try
			{
				const list = await readRunPage(this.templateId, cursor, () => generation === this.listGeneration);
				if (generation !== this.listGeneration)
				{
					return;
				}

				this.runs = append ? [...this.runs, ...list.items] : list.items;
				this.nextCursor = list.nextCursor;
				this.journal = list.journal ?? null;
			}
			catch (error)
			{
				if (generation === this.listGeneration)
				{
					this.error = error;
					this.listError = error;
				}
			}
			finally
			{
				if (generation === this.listGeneration)
				{
					this.isLoadingList = false;
				}
			}
		},
		async select(templateId: number, workflowId: string): Promise<void>
		{
			this.templateId = templateId;
			this.selectGeneration += 1;
			const generation = this.selectGeneration;
			this.isLoadingRun = true;
			this.error = null;

			try
			{
				const run = await runDiagnosticsApi.get({ templateId, workflowId });
				if (generation === this.selectGeneration)
				{
					this.selected = run;
				}
			}
			catch (error)
			{
				if (generation !== this.selectGeneration)
				{
					return;
				}

				const isNotFound = runDiagnosticsErrorCodeOf(error) === RunDiagnosticsErrorCode.runNotFound;
				if (isNotFound)
				{
					this.selected = null;
					this.runs = this.runs.filter((item) => item.workflowId !== workflowId);
				}
				this.error = error;
				notifyFailure(isNotFound ? 'RUN_NOT_FOUND' : 'SELECT_ERROR');
			}
			finally
			{
				if (generation === this.selectGeneration)
				{
					this.isLoadingRun = false;
				}
			}
		},
		async refresh(): Promise<void>
		{
			if (this.selected === null || this.templateId === null)
			{
				return;
			}

			await this.select(this.templateId, this.selected.run.workflowId);
		},
		exit(): void
		{
			this.selectGeneration += 1;
			this.selected = null;
			this.isLoadingRun = false;
			this.error = null;
		},
		async enableTemplateJournal(templateId: number): Promise<void>
		{
			if (this.isEnablingJournal)
			{
				return;
			}

			this.isEnablingJournal = true;
			this.error = null;

			try
			{
				const answer = await runDiagnosticsApi.enableTemplateJournal({ templateId });
				// An enabled journal is not offered again, whatever the answer leaves out.
				const renewed = {
					restricted: answer?.restricted === true,
					activeTill: answer?.activeTill ?? null,
					canEnable: false,
				};

				this.journal = { ...this.journal, ...renewed };
				if (this.selected !== null)
				{
					this.selected = { ...this.selected, journal: { ...this.selected.journal, ...renewed } };
				}
			}
			catch (error)
			{
				this.error = error;
				notifyFailure('JOURNAL_ENABLE_ERROR');
			}
			finally
			{
				this.isEnablingJournal = false;
			}
		},
	},
});
