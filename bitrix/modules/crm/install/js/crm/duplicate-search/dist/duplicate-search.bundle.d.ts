/* eslint-disable */
type DuplicateSearchParams = {
	entityTypeId: number;
	gridId: string;
	progressContainer: HTMLElement | null;
};

declare namespace BX.Crm {
	class DuplicateSearch {
		constructor(params: DuplicateSearchParams);
		/**
		 * The tool for this grid, created on first ask. Callers must not cache what they get back: the
		 * grid drops its tool on every reload (`destroyFor()`), and a held reference would go on
		 * pointing at a destroyed instance whose every entry point silently no-ops.
		 * The first caller decides the progress surface — on a list that is the panel, which asks on
		 * page load, long before the gear menu can be clicked.
		 */
		static getOrCreate(params: DuplicateSearchParams): DuplicateSearch;
		static getFor(gridId: string): DuplicateSearch | null;
		/**
		 * Tears down and forgets the tool of `gridId`, if there is one. The entry goes first, so a
		 * `destroy()` that throws still cannot leave the grid holding a half-destroyed tool.
		 */
		static destroyFor(gridId: string): void;
		static handlePanelReinitialize(gridId: string, progressContainer?: HTMLElement): void;
		/** Poll the run of this type at page load and, if one exists, mount the run progress panel. */
		restore(): Promise<void>;
		/** `entityIds === null` means "select all". The menu click and `restore()` both start
		 * by asking API-02 what is going on for this type before deciding what to show — a live run
		 * opens the progress panel instead of a blank editor (BRIEF 9), a finished one opens the result
		 * screen instead of losing the fact that a run already happened. `feature/open-tool` is the one
		 * place that table lives; this used to skip straight to the editor, leaving that table unused
		 * and, with it, a live run's click undetected. */
		openRuleEditor(context: {
			entityIds: number[] | null;
		}): Promise<void>;
		/** Reachable from three places today: the progress panel's "Открыть результат" link
		 * (`#mountProgressRoot`'s `onOpenResult`), the EVT-02 pull notification's action
		 * (`#handleRunFinishedPull`), and a menu click on an already-finished run
		 * (`openRuleEditor()`'s `action.type === 'openResult'` branch) — fixing this one method is what
		 * makes all three actually show the result instead of an empty slider. */
		openResult(runId: number, restartEntityIds?: number[] | null): void;
		destroy(): void;
		openExclusions(onClosed?: () => void): void;
	}
}
