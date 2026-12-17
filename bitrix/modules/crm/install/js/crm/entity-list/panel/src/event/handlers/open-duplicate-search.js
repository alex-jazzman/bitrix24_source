import { Runtime, Text } from 'main.core';
import { EventEmitter } from 'main.core.events';
import { type SettingsCollection } from 'main.core.collections';

import { type ProgressBarRepository } from 'crm.autorun';
import { type DuplicateSearch as DuplicateSearchType } from 'crm.duplicate-search';

import { BaseHandler } from './base-handler';

let duplicateSearchExtension: ?typeof DuplicateSearchType = null;

// EVT-01 (NORMATIVE, owner: frontend). The server-side menu item (FindDuplicatesChildAction)
// fires `openDuplicateSearch` with only `entityTypeId`; `gridId`, the selection and "select
// all" all come from the grid itself.
//
// JavaScript, not TypeScript: `crm.entity-list.panel`'s bundle cannot parse a `.ts` file reached
// from its `.js` entry chain (CF1002), so this follows the other twenty-two handlers instead.
// Logic stays in `crm.duplicate-search`, so there is little left to type here beyond the event's
// own parameter.
export class OpenDuplicateSearch extends BaseHandler
{
	#entityTypeId: number;
	#progressBarRepo: ?ProgressBarRepository = null;
	#duplicateSearchAvailable: boolean = false;
	#legacyDuplicateSearchEntityTypeIds: number[] = [];

	constructor({ entityTypeId })
	{
		super();

		this.#entityTypeId = Text.toInteger(entityTypeId);
		if (!BX.CrmEntityType.isDefined(this.#entityTypeId))
		{
			throw new Error('entityTypeId is required');
		}
	}

	static getEventName(): string
	{
		return 'openDuplicateSearch';
	}

	injectDependencies(progressBarRepo: ProgressBarRepository, extensionSettings: SettingsCollection)
	{
		this.#progressBarRepo = progressBarRepo;
		this.#duplicateSearchAvailable = extensionSettings?.get('duplicateSearchAvailable') === true;
		this.#legacyDuplicateSearchEntityTypeIds = extensionSettings?.get('legacyDuplicateSearchEntityTypeIds') ?? [];
	}

	// One tool per grid — a nagged click should not spawn a second poller (same reasoning as
	// ExecuteMerge / BatchMergeManager's `static items`). The registry itself lives in
	// `crm.duplicate-search`, so the gear menu shares this instance instead of keeping its own.
	async execute(grid: BX.Main.grid, selectedIds: number[], forAll: boolean): Promise<void>
	{
		if (
			!this.#duplicateSearchAvailable
			|| this.#legacyDuplicateSearchEntityTypeIds.includes(this.#entityTypeId)
		)
		{
			return;
		}

		const { DuplicateSearch } = await Runtime.loadExtension('crm.duplicate-search');
		duplicateSearchExtension = DuplicateSearch;

		const tool = OpenDuplicateSearch.resolve(grid.getId(), this.#entityTypeId, this.#progressBarRepo);

		tool.openRuleEditor({ entityIds: forAll ? null : selectedIds });
	}

	static getItem(gridId: string): ?DuplicateSearchType
	{
		return duplicateSearchExtension?.getFor(gridId) ?? null;
	}

	// The progress bar container is built only when this grid has no tool yet: asking the repo for
	// one is a DOM mutation, not a lookup.
	static resolve(gridId: string, entityTypeId: number, progressBarRepo: ?ProgressBarRepository): DuplicateSearchType
	{
		if (!duplicateSearchExtension)
		{
			throw new Error('Duplicate search extension is not loaded');
		}

		const existing = duplicateSearchExtension.getFor(gridId);
		if (existing)
		{
			return existing;
		}

		const progressContainer = progressBarRepo
			? progressBarRepo.getOrCreateProgressBarContainer(gridId)
			: null
		;

		return duplicateSearchExtension.getOrCreate({ entityTypeId, gridId, progressContainer });
	}

	// Restores a run only when another user action has already loaded the extension in this page.
	// A list load alone must not load the duplicate-search application.
	static restore(gridId: string, entityTypeId: number, progressBarRepo: ?ProgressBarRepository): void
	{
		if (!duplicateSearchExtension)
		{
			return;
		}

		const resolvedEntityTypeId = Text.toInteger(entityTypeId);
		if (resolvedEntityTypeId <= 0 || !BX.CrmEntityType.isDefined(resolvedEntityTypeId))
		{
			return;
		}

		void OpenDuplicateSearch.resolve(gridId, resolvedEntityTypeId, progressBarRepo).restore();
	}

	// Tears down and forgets the cached instance for `gridId`, if any — used by `init.js` when a
	// grid is (re)initialized, so a stale poller/pull subscription pointed at a detached container
	// does not survive underneath the fresh one.
	static destroyItem(gridId: string): void
	{
		EventEmitter.emit('BX.Crm.EntityList.Panel:onReinitialize', { gridId });
	}

	static restoreItem(gridId: string, progressContainer: HTMLElement): void
	{
		EventEmitter.emit('BX.Crm.EntityList.Panel:onReinitialize', { gridId, progressContainer });
	}
}
