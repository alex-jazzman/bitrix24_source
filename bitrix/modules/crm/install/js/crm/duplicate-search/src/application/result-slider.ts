// Mounts the result screen into its own slider — a factory/wrapper class, same shape as
// `crm.ai.report-drawer`'s `ReportDrawer` (`SidePanel.Instance.open()` with a `contentCallback`
// that mounts a Vue app into the returned node, torn down on `onCloseComplete`/`onDestroyComplete`).
//
// Deliberately its own slider id (`crm-duplicate-search-result-<gridId>`), distinct from the rule
// editor's (`crm-duplicate-search-<gridId>`, `application/duplicate-search.ts`): `SliderManager`
// treats two `.open()` calls for the *same* id/url as the same slider (`#createSlider()` returns
// the already-open one, or no-ops if it is still the top slider) — closing this one and opening the
// editor right after, which "Искать заново" does, would race that check if they shared an id.
import { Loc, Tag } from 'main.core';
import { SidePanel } from 'main.sidepanel';
import type { App as VueApp } from 'ui.vue3';
import { locMixin } from 'ui.vue3.mixins.loc-mixin';

import { ResultList } from '../component/result-list/result-list';
import { restartSearch } from '../feature/restart-search/restart-search';

const RESULT_SLIDER_WIDTH = 900;

function getBitrixVue(): typeof import('ui.vue3').BitrixVue
{
	return (window as unknown as {
		BX: { Vue3: { BitrixVue: typeof import('ui.vue3').BitrixVue } },
	}).BX.Vue3.BitrixVue;
}

export type ResultSliderParams = {
	runId: number,
	entityTypeId: number,
	gridId: string,
	restartEntityIds: number[] | null,
	openRuleEditor: (context: { entityIds: number[] | null }) => void,
	onRestricted: (message: string) => void,
};

export class ResultSlider
{
	readonly #sliderId: string;

	readonly #runId: number;

	readonly #params: ResultSliderParams;

	#app: VueApp | null = null;

	#isDestroyed: boolean = false;

	#restartEntityIds: number[] | null;

	constructor(params: ResultSliderParams)
	{
		this.#params = params;
		this.#runId = params.runId;
		this.#restartEntityIds = params.restartEntityIds;
		this.#sliderId = `crm-duplicate-search-result-${params.gridId}`;
	}

	setRestartEntityIds(entityIds: number[] | null): void
	{
		this.#restartEntityIds = entityIds;
	}

	open(): void
	{
		SidePanel.Instance.open(this.#sliderId, {
			width: RESULT_SLIDER_WIDTH,
			cacheable: false,
			title: Loc.getMessage('CRM_DUPLICATE_SEARCH_SLIDER_TITLE') ?? '',
			contentCallback: (): Promise<Element> => Promise.resolve(this.#createRoot()),
			events: {
				onCloseComplete: (): void => this.destroy(),
				onDestroyComplete: (): void => this.destroy(),
			},
		});
	}

	/** Whether this instance is still showing the given run's result in an open slider —
	 * `application/duplicate-search.ts`'s `openResult()` uses this to tell a genuine reopen (a
	 * closed or absent slider) from a re-entrant call for the run already on screen (a double
	 * click on "Открыть результат", or the EVT-02 notification's action firing while the result is
	 * already open): destroying and recreating in the latter case tore down the mounted app while
	 * `SliderManager` silently refused to open a "new" slider with the same id/url on top of
	 * itself, leaving an empty panel behind. */
	isOpenFor(runId: number): boolean
	{
		return !this.#isDestroyed
			&& this.#runId === runId
			&& (SidePanel.Instance.getSlider(this.#sliderId)?.isOpen() ?? false)
		;
	}

	close(): void
	{
		SidePanel.Instance.getSlider(this.#sliderId)?.close();
	}

	/** Closes the slider itself, not only the app inside it — called both as a reaction to the
	 * slider already closing (`onCloseComplete`/`onDestroyComplete` above, where `close()` below is
	 * a harmless no-op on an already-closing slider) and from the outside, by
	 * `application/duplicate-search.ts`'s own `destroy()`. That second path is the one that used to
	 * leave a slider open with nothing in it: an embedded list reload after a merge re-runs
	 * `crm.entity-list.panel`'s `init()`, which calls `OpenDuplicateSearch.destroyItem()` ->
	 * `tool.destroy()` -> here, while the result slider the user is looking at stays open
	 * behind it. */
	destroy(): void
	{
		if (this.#isDestroyed)
		{
			return;
		}

		this.#isDestroyed = true;
		this.#app?.unmount();
		this.#app = null;
		this.close();
	}

	#createRoot(): Element
	{
		// The testid lives on this wrapper, not inside `ResultList`'s own template — same convention
		// as `application/duplicate-search.ts`'s `#createRuleEditorRoot()`, and the shape the existing
		// `tests/unit/duplicate-search.test.ts` ("a finished run opens the result screen...") already
		// asserts against `contentCallback()`'s return value directly.
		//
		// Guarded by `#isDestroyed`: `SidePanel`'s `contentCallback` can still fire after `destroy()`
		// already ran (a second `openResult()` racing the first before it finished opening) — mounting
		// a fresh app here in that case would leak it, since nothing calls `destroy()` a second time
		// to unmount it.
		if (this.#isDestroyed)
		{
			return Tag.render`<div data-testid="crm-duplicate-search-result-root"></div>`;
		}

		const root = Tag.render`<div data-testid="crm-duplicate-search-result-root"></div>`;

		this.#app = getBitrixVue().createApp(ResultList, {
			runId: this.#params.runId,
			entityTypeId: this.#params.entityTypeId,
			gridId: this.#params.gridId,
			onRestartSearch: (): void => this.#handleRestartSearch(),
			onRestricted: (message: string): void => this.#params.onRestricted(message),
		});
		this.#app.mixin(locMixin);
		this.#app.mount(root);

		return root;
	}

	#handleRestartSearch(): void
	{
		restartSearch({
			closeResult: (): void => this.close(),
			openRuleEditor: this.#params.openRuleEditor,
			entityIds: this.#restartEntityIds,
		});
	}
}
