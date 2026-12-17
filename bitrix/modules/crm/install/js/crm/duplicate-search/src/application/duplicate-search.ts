// Public entry point (EXT-01, NORMATIVE) — owns the current run, the poller and whichever Vue
// app is mounted, but does not keep those app instances as reactive Vue state (they are private
// class fields, per the Vue-component reference: the proxy breaks access to private fields).
import { Event, Loc, Reflection, Tag, Text, Type } from 'main.core';
import { type BaseEvent, EventEmitter } from 'main.core.events';
import { SidePanel } from 'main.sidepanel';
import 'ui.design-tokens';
import 'ui.icon-set.outline';
import { Center } from 'ui.notification';
import { locMixin } from 'ui.vue3.mixins.loc-mixin';
import { createApp, markRaw, type App as VueApp } from 'vue';

import { type DuplicateSearchOnboarding } from 'crm.duplicate-search-onboarding';

import { RuleEditor } from '../component/rule-editor/rule-editor';
import { RunProgress } from '../component/run-progress/run-progress';
import { EventName } from '../const/event';
import { ActiveRunStates, FinalRunStates, RunState } from '../const/run-state';
import { applyRunFinished, type RunFinishedPayload } from '../feature/announce-finish/announce-finish';
import { isRunClosed } from '../feature/close-run/close-run';
import { fetchRunState } from '../feature/fetch-run-state/fetch-run-state';
import { decideOpenToolAction } from '../feature/open-tool/open-tool';
import { RunWatcher, type WatchRunCallbacks } from '../feature/watch-run/watch-run';
import { Run } from '../model/run/run';
import { type RunSnapshot, type RunSnapshotOrNone } from '../types';
import { ExclusionSlider } from './exclusion-slider';
import { ResultSlider } from './result-slider';

export type DuplicateSearchParams = {
	entityTypeId: number,
	gridId: string,
	progressContainer: HTMLElement | null,
};

const NOTIFICATION_AUTO_HIDE_DELAY = 5000;
const PANEL_REINITIALIZE_EVENT = 'BX.Crm.EntityList.Panel:onReinitialize';

/**
 * Types this page has already been refused for. `restore()` runs on every grid load and every ajax
 * reload of it, and `crm.entity-list.panel` drops the previous instance before each one — so an
 * instance field would forget the refusal every time and ask again. Module level outlives that.
 */
const restrictedEntityTypeIds = new Set<number>();

export class DuplicateSearch
{
	/**
	 * One tool per grid, shared by both entry points: the list panel (`crm.entity-list.panel`) and
	 * the gear menu (`crm.settings-button-extender`). Each used to keep its own instance, so a list
	 * page polled the same run twice — and the gear's copy outlived the grid it belonged to, since
	 * nothing ever destroys the extender that created it. Owning the registry here keeps both
	 * callers on the instance the grid's own lifecycle tears down.
	 */
	static #instances: Map<string, DuplicateSearch> = new Map();

	static #pendingPanelRestore: Map<string, number> = new Map();

	readonly #entityTypeId: number;

	readonly #gridId: string;

	readonly #progressContainer: HTMLElement | null;

	readonly #run: Run = new Run();

	#isRestricted: boolean = false;

	#restrictionMessage: string | null = null;

	#isDestroyed: boolean = false;

	#sliderId: string | null = null;

	#isRuleEditorOpening: boolean = false;

	#ruleEditorGeneration: number = 0;

	#ruleEditorRoot: HTMLElement | null = null;

	#ruleEditorReady: boolean = false;

	#tourRegisteredGeneration: number | null = null;

	#ruleEditorApp: VueApp | null = null;

	/** Its own instance per open, unlike the rule editor above — the result screen is never
	 * cached between openings (`ResultSlider`'s `cacheable: false`), so a fresh one replaces
	 * whatever was open the previous time `openResult()` ran. */
	#resultSlider: ResultSlider | null = null;

	#exclusionSlider: ExclusionSlider | null = null;

	#progressApp: VueApp | null = null;

	#progressRunId: number | null = null;

	/** Own slider id/app/run, distinct from `#sliderId` (rule editor) and `#resultSlider` (result):
	 * the surface a host with no `#progressContainer` (the gear-menu entry point) shows the progress
	 * panel in instead of silently mounting into nothing. */
	#progressSliderId: string | null = null;

	#progressSliderApp: VueApp | null = null;

	#progressSliderRunId: number | null = null;

	/** Owned here, not by `component/run-progress`, so it survives the result slider
	 * opening and closing. */
	#watcher: RunWatcher | null = null;

	#watcherRunId: number | null = null;

	/** Listened to for the whole lifetime of this instance — a finished-run event
	 * may arrive for a run this instance only knows about through `restore()`. The PULL subscription
	 * behind it belongs to `infrastructure/pull` and lasts as long as the page; this only listens on
	 * the in-page bus, and stops when the instance does. */
	#isListeningForRunFinished: boolean = false;

	/** Guards the `#run.subscribe()` callback below: set around the one call site
	 * (`#handleWatcherSnapshot`) that applies the watcher's own poll response, so every *other*
	 * `#run.update()` — a stop response, a pull event, a fresh/restored snapshot — reads as an
	 * external change and invalidates whatever poll is in flight. Without this a poll issued
	 * before, say, a stop request can still land after it and drag the panel back to an earlier
	 * state. */
	#isApplyingWatcherSnapshot: boolean = false;

	#handleVisibilityChange = (): void => {
		this.#watcher?.handleVisibilityChange(document.visibilityState === 'hidden');
	};

	#handleRunFinishedEvent = (event: BaseEvent): void => {
		void this.#handleRunFinishedPull(event.getData() as RunFinishedPayload);
	};

	constructor(params: DuplicateSearchParams)
	{
		this.#entityTypeId = params.entityTypeId;
		this.#gridId = params.gridId;
		this.#progressContainer = params.progressContainer;
		DuplicateSearch.#instances.set(params.gridId, this);

		EventEmitter.subscribe(EventName.RunFinished, this.#handleRunFinishedEvent);
		this.#isListeningForRunFinished = true;
		Event.bind(document, 'visibilitychange', this.#handleVisibilityChange);

		this.#run.subscribe((): void => {
			if (!this.#isApplyingWatcherSnapshot)
			{
				this.#watcher?.invalidatePending();
			}
		});
	}

	/**
	 * The tool for this grid, created on first ask. Callers must not cache what they get back: the
	 * grid drops its tool on every reload (`destroyFor()`), and a held reference would go on
	 * pointing at a destroyed instance whose every entry point silently no-ops.
	 * The first caller decides the progress surface — on a list that is the panel, which asks on
	 * page load, long before the gear menu can be clicked.
	 */
	static getOrCreate(params: DuplicateSearchParams): DuplicateSearch
	{
		return DuplicateSearch.#instances.get(params.gridId) ?? new DuplicateSearch(params);
	}

	static getFor(gridId: string): DuplicateSearch | null
	{
		return DuplicateSearch.#instances.get(gridId) ?? null;
	}

	/**
	 * Tears down and forgets the tool of `gridId`, if there is one. The entry goes first, so a
	 * `destroy()` that throws still cannot leave the grid holding a half-destroyed tool.
	 */
	static destroyFor(gridId: string): void
	{
		const tool = DuplicateSearch.#instances.get(gridId);
		if (!tool)
		{
			return;
		}

		DuplicateSearch.#instances.delete(gridId);
		tool.destroy();
	}

	static handlePanelReinitialize(gridId: string, progressContainer?: HTMLElement): void
	{
		if (progressContainer === undefined)
		{
			const tool = DuplicateSearch.#instances.get(gridId);
			if (tool)
			{
				DuplicateSearch.#pendingPanelRestore.set(gridId, tool.#entityTypeId);
				DuplicateSearch.destroyFor(gridId);
			}

			return;
		}

		const entityTypeId = DuplicateSearch.#pendingPanelRestore.get(gridId);
		if (entityTypeId === undefined)
		{
			return;
		}

		DuplicateSearch.#pendingPanelRestore.delete(gridId);
		void DuplicateSearch.getOrCreate({ entityTypeId, gridId, progressContainer }).restore();
	}

	/** Poll the run of this type at page load and, if one exists, mount the run progress panel. */
	async restore(): Promise<void>
	{
		if (this.#isDestroyed || restrictedEntityTypeIds.has(this.#entityTypeId))
		{
			return;
		}

		const outcome = await fetchRunState(this.#entityTypeId);

		// `destroy()` may have run while the request was in flight: the grid drops the previous
		// instance on every ajax reload, so mounting now would attach a panel and a poller nobody
		// owns any more.
		if (this.#isDestroyed)
		{
			return;
		}

		if (outcome.type === 'restricted')
		{
			// An automatic probe fired by every grid load, not something the user asked for. Gate the
			// tool as usual, but say nothing: a balloon here would greet every list load on a portal
			// where the tool is off by tariff.
			this.#gate(outcome.message, true);

			return;
		}

		if (outcome.type !== 'success')
		{
			return;
		}

		this.#applySnapshot(outcome.snapshot);
	}

	/** `entityIds === null` means "select all". The menu click and `restore()` both start
	 * by asking API-02 what is going on for this type before deciding what to show — a live run
	 * opens the progress panel instead of a blank editor (BRIEF 9), a finished one opens the result
	 * screen instead of losing the fact that a run already happened. `feature/open-tool` is the one
	 * place that table lives; this used to skip straight to the editor, leaving that table unused
	 * and, with it, a live run's click undetected. */
	async openRuleEditor(context: { entityIds: number[] | null }): Promise<void>
	{
		if (this.#isDestroyed)
		{
			return;
		}

		if (this.#isRestricted)
		{
			this.#notifyRestriction();

			return;
		}

		const outcome = await fetchRunState(this.#entityTypeId);
		if (this.#isDestroyed || this.#isRestricted)
		{
			return;
		}

		if (outcome.type === 'restricted')
		{
			this.#gate(outcome.message);

			return;
		}

		if (outcome.type === 'error')
		{
			// A transport hiccup tells us nothing about whether a run exists — falling back to the
			// editor keeps today's behaviour (open it unconditionally) rather than leaving the click
			// silently unanswered.
			this.#openRuleEditorSlider(context.entityIds);

			return;
		}

		const action = decideOpenToolAction(outcome.snapshot);

		if (action.type === 'openRunProgress')
		{
			this.#run.update(action.run);
			this.#mountActiveOrFinalRun(action.run);

			return;
		}

		if (action.type === 'openResult')
		{
			this.#run.update(outcome.snapshot);
			this.openResult(action.runId, context.entityIds);

			return;
		}

		this.#openRuleEditorSlider(context.entityIds);
	}

	/** Reachable from three places today: the progress panel's "Открыть результат" link
	 * (`#mountProgressRoot`'s `onOpenResult`), the EVT-02 pull notification's action
	 * (`#handleRunFinishedPull`), and a menu click on an already-finished run
	 * (`openRuleEditor()`'s `action.type === 'openResult'` branch) — fixing this one method is what
	 * makes all three actually show the result instead of an empty slider. */
	openResult(runId: number, restartEntityIds: number[] | null = null): void
	{
		if (this.#isDestroyed || this.#isRestricted)
		{
			return;
		}

		// A re-entrant call for the run already on screen — a double click on "Открыть результат",
		// or the EVT-02 notification's action firing while the result is already open — must not
		// destroy and recreate the slider: `SliderManager` silently refuses to open a "new" slider
		// with the same id/url on top of itself, so the destroy would empty the panel and nothing
		// would replace it.
		if (this.#resultSlider?.isOpenFor(runId))
		{
			this.#resultSlider.setRestartEntityIds(restartEntityIds);

			return;
		}

		this.#resultSlider?.destroy();
		this.#resultSlider = new ResultSlider({
			runId,
			entityTypeId: this.#entityTypeId,
			gridId: this.#gridId,
			restartEntityIds,
			// Deliberately `#openRuleEditorSlider()` directly, not the public `openRuleEditor()`: that
			// method re-asks API-02 and, for a still-final run (which this one still is — nothing about
			// viewing its result changes its state), `decideOpenToolAction()` would send it straight
			// back to `openResult()` — the editor would never open, "Искать заново" would just reopen
			// the same result screen it was clicked from. Bypassing the decision table here is safe:
			// the server is still the one that enforces "no run over an active one" (BRIEF 9) the moment
			// the user actually presses "Запустить" inside the freshly-opened editor.
			openRuleEditor: (context: { entityIds: number[] | null }): void => {
				this.#openRuleEditorSlider(context.entityIds);
			},
			onRestricted: (message: string): void => this.#gate(message),
		});
		this.#resultSlider.open();
	}

	destroy(): void
	{
		this.#isDestroyed = true;

		// Only if this instance is still the registered one: a direct `new` for the same grid has
		// already replaced it, and dropping the entry would take the live tool down with it.
		if (DuplicateSearch.#instances.get(this.#gridId) === this)
		{
			DuplicateSearch.#instances.delete(this.#gridId);
		}

		this.#watcher?.stop();
		this.#watcher = null;
		this.#watcherRunId = null;

		this.#stopListeningForRunFinished();

		Event.unbind(document, 'visibilitychange', this.#handleVisibilityChange);

		this.#unmountProgress();
		this.#destroyRuleEditorApp();

		this.#resultSlider?.destroy();
		this.#resultSlider = null;
		this.#exclusionSlider?.destroy();
		this.#exclusionSlider = null;
	}

	#stopListeningForRunFinished(): void
	{
		if (!this.#isListeningForRunFinished)
		{
			return;
		}

		EventEmitter.unsubscribe(EventName.RunFinished, this.#handleRunFinishedEvent);
		this.#isListeningForRunFinished = false;
	}

	/** On `restore()` a *final* snapshot must still raise the panel — showing "Поиск завершён" with
	 * a result link — not just a fresh run. `feature/open-tool` is not reused here: its `openResult`
	 * branch is for the menu-click screen decision, and jumping straight past the panel on restore
	 * would silently break the guaranteed minimum — that coming back to the list is enough to learn
	 * the run has finished. */
	#applySnapshot(snapshot: RunSnapshotOrNone): void
	{
		this.#run.update(snapshot);

		if (snapshot.runId === null || snapshot.state === RunState.Cancelled)
		{
			return;
		}

		// The one case `restore()` and a menu-click decision disagree on: a *finished* run the
		// user already dismissed from this exact panel must not come back on every later list load
		// just because API-02 keeps returning it (task brief, "оживить первый слой" + close button
		// requirement) — closing is keyed by runId, so a later run of the same type still shows.
		if (FinalRunStates.includes(snapshot.state) && isRunClosed(snapshot.runId))
		{
			return;
		}

		this.#mountActiveOrFinalRun(snapshot);
	}

	/** Shared by `#applySnapshot` (restore / rule-started) and the menu-click decision in
	 * `openRuleEditor()`: mount the progress panel for a run snapshot and, if it is still active,
	 * start watching it. Assumes `this.#run` already reflects `run` — callers update the model
	 * themselves since they differ in exactly how (a full `update()` vs. merging in from an error's
	 * `customData`). */
	#mountActiveOrFinalRun(run: RunSnapshot): void
	{
		if (Type.isDomNode(this.#progressContainer))
		{
			this.#mountProgressRoot(run.runId);
		}
		else
		{
			// No embedded container to mount into (the gear-menu entry point) — the slider is the
			// only surface left to show progress in, same one the rule editor and the result screen
			// already use.
			this.#openProgressSlider(run.runId);
		}

		if (ActiveRunStates.includes(run.state))
		{
			this.#startWatcher(run.runId);
		}
	}

	/** API-03 answered `DUPLICATE_SEARCH_RUN_NOT_FOUND` on stop — the run is gone (removed by
	 * another tab, expired), not merely unreachable, so it gets the same treatment as a poll
	 * response with `runId: null` rather than sitting behind a red error banner while the panel
	 * keeps showing a run that no longer exists after a stop. */
	#handleRunNotFound(): void
	{
		this.#watcher?.stop();
		this.#watcher = null;
		this.#watcherRunId = null;

		this.#run.update({ runId: null });
		this.#unmountProgress();
	}

	#gate(message: string, isSilent: boolean = false): void
	{
		this.#isRestricted = true;
		this.#restrictionMessage = Type.isStringFilled(message) ? message : this.#restrictionMessage;
		restrictedEntityTypeIds.add(this.#entityTypeId);

		this.#watcher?.stop();
		this.#watcher = null;
		this.#watcherRunId = null;

		this.#stopListeningForRunFinished();

		this.#unmountProgress();

		if (this.#sliderId !== null)
		{
			SidePanel.Instance.getSlider(this.#sliderId)?.close();
		}

		// `DUPLICATE_SEARCH_RESTRICTED` can land on any action — including one fired
		// from inside the result slider (a dismiss, a load-more) — so gating has to reach a slider
		// this instance opened *after* the rule editor's, not just the one tracked by `#sliderId`.
		this.#resultSlider?.close();

		if (!isSilent)
		{
			this.#notifyRestriction();
		}
	}

	#notifyRestriction(): void
	{
		if (!Type.isStringFilled(this.#restrictionMessage))
		{
			return;
		}

		// `Center.notify()` interpolates `content` into Tag.render without escaping it.
		Center.notify({
			content: Text.encode(this.#restrictionMessage),
			autoHide: true,
			autoHideDelay: NOTIFICATION_AUTO_HIDE_DELAY,
		});
	}

	/** The poller lives here, not in `component/run-progress`, so it survives the result
	 * slider opening and closing. Reuse it for the same run, but replace it when a newer run is
	 * returned after the user restarts the search. */
	#startWatcher(runId: number): void
	{
		if (this.#watcher !== null)
		{
			if (this.#watcherRunId === runId)
			{
				return;
			}

			this.#watcher.stop();
			this.#watcher = null;
			this.#watcherRunId = null;
		}

		const callbacks: WatchRunCallbacks = {
			onSnapshot: (snapshot: RunSnapshotOrNone): void => this.#handleWatcherSnapshot(snapshot),
			onRestricted: (message: string): void => this.#gate(message),
			onAvailabilityChange: (isAvailable: boolean): void => this.#run.setStateAvailable(isAvailable),
		};

		this.#watcher = new RunWatcher(runId, callbacks);
		this.#watcherRunId = runId;
		this.#watcher.start();
	}

	#handleWatcherSnapshot(snapshot: RunSnapshotOrNone): void
	{
		this.#isApplyingWatcherSnapshot = true;
		this.#run.update(snapshot);
		this.#isApplyingWatcherSnapshot = false;

		if (snapshot.runId === null || snapshot.state === RunState.Cancelled)
		{
			// `cancelled` shows nothing per the state table — same treatment as "no run at all",
			// otherwise the panel is left mounted with every branch of its own template hidden:
			// a padded empty grey box under the list.
			this.#watcher = null;
			this.#watcherRunId = null;
			this.#unmountProgress();

			return;
		}

		if (FinalRunStates.includes(snapshot.state))
		{
			// The watcher already stopped itself on a final state — just drop the
			// reference, there is nothing left to cancel. The panel stays mounted: it now shows
			// the final view (`lib/run-state-view`) instead of disappearing.
			this.#watcher = null;
			this.#watcherRunId = null;
		}
	}

	/** The event signals a saved state; the feature fetches the authoritative snapshot before this
	 * instance stops its watcher or announces completion. */
	async #handleRunFinishedPull(payload: RunFinishedPayload): Promise<void>
	{
		const isTerminal = await applyRunFinished(
			this.#run,
			this.#entityTypeId,
			payload,
			(): void => this.openResult(payload.runId),
		);

		if (!isTerminal)
		{
			return;
		}

		this.#watcher?.stop();
		this.#watcher = null;
		this.#watcherRunId = null;
	}

	/** Mounts the run progress Vue app into `#progressContainer`, under the list panel —
	 * the same place massed actions show their progress. The container itself already comes from
	 * `ProgressBarRepository.getOrCreateProgressBarContainer(gridId)` one level up
	 * (`crm.entity-list.panel`'s `OpenDuplicateSearch::create()`), keyed by grid: this extension
	 * mounts into what it is given rather than resolving a second, nested container by run id —
	 * a grid never shows two runs at once (BRIEF 9), so gridId already identifies the one spot. */
	#mountProgressRoot(runId: number): void
	{
		if (!Type.isDomNode(this.#progressContainer))
		{
			return;
		}

		if (this.#progressRunId === runId && this.#progressApp !== null)
		{
			return;
		}

		this.#unmountProgress();

		this.#progressApp = createApp(RunProgress, {
			run: markRaw(this.#run),
			onRetryState: (): void => this.#watcher?.retry(),
			onOpenResult: (): void => this.openResult(runId),
			onRestricted: (message: string): void => this.#gate(message),
			onRunNotFound: (): void => this.#handleRunNotFound(),
			onClosed: (): void => this.#unmountProgress(),
		});
		this.#progressApp.mixin(locMixin);
		this.#progressApp.mount(this.#progressContainer);
		this.#progressRunId = runId;
	}

	/** Unmounting (rather than leaving the previous run's app in place) matters even when the
	 * container is reused: local UI-only state (`isStopping`, `isAlreadyFinished`, ...) must not
	 * survive onto a new run's panel. */
	#unmountProgress(): void
	{
		this.#progressApp?.unmount();
		this.#progressApp = null;
		this.#progressRunId = null;

		// Covers the slider variant too: a no-op when progress was never opened in a slider for
		// this instance, so every existing call site (gate, run-not-found, cancelled, destroy) also
		// closes it without having to know which surface is actually in use.
		this.#closeProgressSlider();
	}

	/** Slider counterpart of `#mountProgressRoot`, for a host with no `#progressContainer` to mount
	 * into. Own slider id, distinct from both the rule editor's (`#sliderId`) and the result's
	 * (`ResultSlider`): reusing either would race `SliderManager`'s "same id already open" check the
	 * moment this surface and that one need to be open one after the other. */
	#openProgressSlider(runId: number): void
	{
		if (this.#progressSliderRunId === runId && this.#progressSliderApp !== null)
		{
			return;
		}

		this.#progressSliderId = `crm-duplicate-search-progress-${this.#gridId}`;

		SidePanel.Instance.open(this.#progressSliderId, {
			cacheable: false,
			title: Loc.getMessage('CRM_DUPLICATE_SEARCH_SLIDER_TITLE') ?? '',
			contentCallback: (): Promise<Element> => Promise.resolve(this.#createProgressSliderRoot(runId)),
			events: {
				onCloseComplete: (): void => this.#destroyProgressSliderApp(),
				onDestroyComplete: (): void => this.#destroyProgressSliderApp(),
			},
		});
	}

	#createProgressSliderRoot(runId: number): Element
	{
		this.#progressSliderApp?.unmount();

		const root = Tag.render`<div class="crm-duplicate-search-progress-slider" data-testid="crm-duplicate-search-progress-slider-root"></div>`;

		this.#progressSliderApp = createApp(RunProgress, {
			run: markRaw(this.#run),
			onRetryState: (): void => this.#watcher?.retry(),
			onOpenResult: (): void => this.#handleProgressSliderOpenResult(runId),
			onRestricted: (message: string): void => this.#gate(message),
			onRunNotFound: (): void => this.#handleRunNotFound(),
			onClosed: (): void => this.#closeProgressSlider(),
		});
		this.#progressSliderApp.mixin(locMixin);
		this.#progressSliderApp.mount(root);
		this.#progressSliderRunId = runId;

		return root;
	}

	/** The panel's own "Открыть результат" link, slider variant: closes this slider before opening
	 * the result one — same close-before-open order `feature/restart-search` uses and for the same
	 * reason, so a finished run's progress screen does not linger stacked behind its own result. */
	#handleProgressSliderOpenResult(runId: number): void
	{
		this.#closeProgressSlider();
		this.openResult(runId);
	}

	#closeProgressSlider(): void
	{
		if (this.#progressSliderId !== null)
		{
			SidePanel.Instance.getSlider(this.#progressSliderId)?.close();
		}
	}

	/** Closes the slider itself, not only the app inside it — same asymmetry as
	 * `#destroyRuleEditorApp`, and for the same reason: called both as a reaction to the slider
	 * already closing and from `#unmountProgress()` acting on a still-open one. */
	#destroyProgressSliderApp(): void
	{
		this.#progressSliderApp?.unmount();
		this.#progressSliderApp = null;
		this.#progressSliderRunId = null;

		if (this.#progressSliderId !== null)
		{
			SidePanel.Instance.getSlider(this.#progressSliderId)?.close();
		}
	}

	/** The rule editor mounts its own Vue app; the result screen's own slider is a separate class
	 * (`ResultSlider`) with its own id, opened from `openResult()`. */
	#openRuleEditorSlider(entityIds: number[] | null): void
	{
		if (this.#isRuleEditorOpening || this.#ruleEditorRoot?.isConnected)
		{
			return;
		}

		this.#isRuleEditorOpening = true;
		this.#sliderId = `crm-duplicate-search-${this.#gridId}`;
		const generation = ++this.#ruleEditorGeneration;
		this.#ruleEditorRoot = null;
		this.#ruleEditorReady = false;
		this.#tourRegisteredGeneration = null;

		const isOpened = SidePanel.Instance.open(this.#sliderId, {
			cacheable: false,
			title: Loc.getMessage('CRM_DUPLICATE_SEARCH_SLIDER_TITLE') ?? '',
			contentCallback: (): Promise<Element> => Promise.resolve(this.#createRuleEditorRoot(entityIds)),
			events: {
				onOpenComplete: (): void => this.#tryRegisterTour(generation),
				onCloseComplete: (): void => this.#destroyRuleEditorApp(generation),
				onDestroyComplete: (): void => this.#destroyRuleEditorApp(generation),
			},
		});

		if (!isOpened)
		{
			this.#isRuleEditorOpening = false;
			this.#ruleEditorGeneration -= 1;
			this.#sliderId = null;
		}
	}

	openExclusions(onClosed?: () => void): void
	{
		if (this.#isDestroyed || this.#isRestricted)
		{
			return;
		}

		if (this.#exclusionSlider?.isOpen())
		{
			return;
		}

		this.#exclusionSlider?.destroy();
		this.#exclusionSlider = new ExclusionSlider({
			entityTypeId: this.#entityTypeId,
			onClosed,
			onRestricted: (message: string): void => this.#gate(message),
		});
		this.#exclusionSlider.open();
	}

	#createRuleEditorRoot(entityIds: number[] | null): Element
	{
		this.#destroyRuleEditorApp();

		const root = Tag.render`<div data-testid="crm-duplicate-search-rule-root"></div>`;
		const generation = this.#ruleEditorGeneration;
		this.#ruleEditorRoot = root;

		this.#ruleEditorApp = createApp(RuleEditor, {
			entityTypeId: this.#entityTypeId,
			gridId: this.#gridId,
			entityIds,
			onRunStarted: (run: RunSnapshot): void => this.#handleRuleEditorRunStarted(run),
			onRestricted: (message: string): void => this.#gate(message),
			onOnboardingReady: (): void => this.#handleOnboardingReady(root, generation),
			onOpenExclusions: (onClosed: () => void): void => this.openExclusions(onClosed),
		});
		this.#ruleEditorApp.mixin(locMixin);
		this.#ruleEditorApp.mount(root);

		return root;
	}

	/** The rule was queued (or a race with an already-active run resolved onto the same branch,
	 * `feature/start-run`) — the editor's job is done, the progress panel takes over. */
	#handleRuleEditorRunStarted(run: RunSnapshot): void
	{
		this.#applySnapshot(run);

		if (this.#sliderId !== null)
		{
			SidePanel.Instance.getSlider(this.#sliderId)?.close();
		}
	}

	/** Closes the slider itself, not only the app inside it — same asymmetry, and same fix, as
	 * `ResultSlider.destroy()`: called both as a reaction to the slider already closing
	 * (`onCloseComplete`/`onDestroyComplete` in `#openRuleEditorSlider()`, where `close()` below is
	 * a harmless no-op on an already-closing slider) and from the outside, by this class's own
	 * `destroy()` — the same embedded-list-reload path that used to leave the result slider open
	 * and empty leaves the rule editor's slider the same way if it happens to be the one open. */
	#destroyRuleEditorApp(generation: number = this.#ruleEditorGeneration): void
	{
		if (generation !== this.#ruleEditorGeneration)
		{
			return;
		}

		if (this.#ruleEditorRoot)
		{
			const onboardingClass = Reflection.getClass('BX.Crm.DuplicateSearchOnboarding') as
				(typeof DuplicateSearchOnboarding | null);
			onboardingClass?.getInstance().closeTour(this.#gridId, this.#ruleEditorRoot);
		}

		this.#ruleEditorApp?.unmount();
		this.#ruleEditorApp = null;
		this.#ruleEditorRoot = null;
		this.#ruleEditorReady = false;
		this.#isRuleEditorOpening = false;

		if (this.#sliderId !== null)
		{
			SidePanel.Instance.getSlider(this.#sliderId)?.close();
		}
	}

	#handleOnboardingReady(root: HTMLElement, generation: number): void
	{
		if (generation !== this.#ruleEditorGeneration || root !== this.#ruleEditorRoot)
		{
			return;
		}

		this.#ruleEditorReady = true;
		this.#tryRegisterTour(generation);
	}

	#tryRegisterTour(generation: number): void
	{
		const root = this.#ruleEditorRoot;
		if (
			generation !== this.#ruleEditorGeneration
			|| this.#tourRegisteredGeneration === generation
			|| !this.#ruleEditorReady
			|| !root?.isConnected
			|| !this.#isRuleEditorOpen(generation, root)
		)
		{
			return;
		}

		this.#tourRegisteredGeneration = generation;
		const onboardingClass = Reflection.getClass('BX.Crm.DuplicateSearchOnboarding') as
			(typeof DuplicateSearchOnboarding | null);
		onboardingClass?.getInstance().registerTour({
			gridId: this.#gridId,
			sliderId: this.#sliderId ?? undefined,
			root,
			isOpen: (): boolean => this.#isRuleEditorOpen(generation, root),
		});
	}

	#isRuleEditorOpen(generation: number, root: HTMLElement): boolean
	{
		const sliderId = this.#sliderId;

		return generation === this.#ruleEditorGeneration
			&& root === this.#ruleEditorRoot
			&& root.isConnected
			&& sliderId !== null
			&& SidePanel.Instance.getSlider(sliderId)?.isOpen() === true
		;
	}
}

EventEmitter.subscribe(PANEL_REINITIALIZE_EVENT, (event: BaseEvent): void => {
	const { gridId, progressContainer } = event.getData() as {
		gridId: string,
		progressContainer: HTMLElement,
	};
	DuplicateSearch.handlePanelReinitialize(gridId, progressContainer);
});
