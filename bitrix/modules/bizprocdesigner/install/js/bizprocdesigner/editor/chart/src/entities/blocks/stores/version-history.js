import { Loc, Type } from 'main.core';
import { defineStore } from 'ui.vue3.pinia';

import { editorAPI } from '../../../shared/api';
import { getErrorCode } from '../../../shared/utils/response';
import { isTemplateId } from '../../../shared/utils/template-id';

export type TemplateVersion = {
	id: number,
	versionNumber: number,
	publicationType: number,
	createdTimestamp: ?number,
	authorId: ?number,
	isCurrent: boolean,
};

export type TemplateChangeEntry = {
	elementType: string,
	elementId: ?string,
	elementTitle: ?string,
	kind: string,
	oldValue: ?string,
	newValue: ?string,
	settingTitle: ?string,
};

export type BlockDiffCategory = 'new' | 'changed';

type DifferencesByBlockId = { [blockId: string]: Array<TemplateChangeEntry> };

type VersionHistoryState = {
	versions: Array<TemplateVersion>,
	authorNames: { [string]: string },
	isLoading: boolean,
	errorMessage: ?string,
	selectedVersionId: ?number,
	selectedVersion: ?TemplateVersion,
	lastFetchId: number,
	differencesByBlockId: DifferencesByBlockId,
	isDifferencesLoaded: boolean,
	lastDifferencesFetchId: number,
};

const VERSION_NOT_FOUND_ERROR_CODE = 'TEMPLATE_VERSION_NOT_FOUND';

const ERROR_PHRASES = {
	[VERSION_NOT_FOUND_ERROR_CODE]: 'BIZPROCDESIGNER_EDITOR_VERSION_HISTORY_ERROR_VERSION_NOT_FOUND',
	TEMPLATE_HISTORY_UNAVAILABLE: 'BIZPROCDESIGNER_EDITOR_VERSION_HISTORY_ERROR_HISTORY_UNAVAILABLE',
	TEMPLATE_VERSION_CONFLICT: 'BIZPROCDESIGNER_EDITOR_VERSION_HISTORY_ERROR_VERSION_CONFLICT',
	TEMPLATE_RESTORE_UNDO_UNAVAILABLE: 'BIZPROCDESIGNER_EDITOR_VERSION_HISTORY_ERROR_UNDO_UNAVAILABLE',
	ACCESS_DENIED: 'BIZPROCDESIGNER_EDITOR_VERSION_HISTORY_ERROR_ACCESS_DENIED',
	FEATURE_DISABLED: 'BIZPROCDESIGNER_EDITOR_VERSION_HISTORY_ERROR_FEATURE_DISABLED',
};

const COMMON_ERROR_PHRASE = 'BIZPROCDESIGNER_EDITOR_VERSION_HISTORY_ERROR_COMMON';

function createDifferencesByBlockId(): DifferencesByBlockId
{
	return Object.create(null);
}

export function resolveVersionHistoryErrorMessage(error: Error): string
{
	const phraseCode = ERROR_PHRASES[getErrorCode(error)] ?? COMMON_ERROR_PHRASE;

	return Loc.getMessage(phraseCode) ?? '';
}

function groupDifferencesByBlockId(differences: Array<?TemplateChangeEntry>): DifferencesByBlockId
{
	const differencesByBlockId = createDifferencesByBlockId();
	differences.forEach((entry) => {
		if (!Type.isStringFilled(entry?.elementId))
		{
			return;
		}

		differencesByBlockId[entry.elementId] ??= [];
		differencesByBlockId[entry.elementId].push(entry);
	});

	return differencesByBlockId;
}

function resolveDiffCategory(entries: ?Array<TemplateChangeEntry>): ?BlockDiffCategory
{
	if (!Type.isArrayFilled(entries))
	{
		return null;
	}

	const isAdded = entries.some((entry) => entry.elementType === 'block' && entry.kind === 'added');

	return isAdded ? 'new' : 'changed';
}

export const useVersionHistoryStore = defineStore('bizprocdesigner-editor-version-history', {
	state: (): VersionHistoryState => ({
		versions: [],
		authorNames: {},
		isLoading: false,
		errorMessage: null,
		selectedVersionId: null,
		selectedVersion: null,
		lastFetchId: 0,
		differencesByBlockId: createDifferencesByBlockId(),
		isDifferencesLoaded: false,
		lastDifferencesFetchId: 0,
	}),
	getters:
	{
		currentVersion: (state: VersionHistoryState): ?TemplateVersion => {
			return state.versions.find((version) => version.isCurrent) ?? null;
		},
		selectedAuthorName: (state: VersionHistoryState): string => {
			return state.authorNames[String(state.selectedVersion?.authorId)] ?? '';
		},
		isEmpty: (state: VersionHistoryState): boolean => {
			return !state.isLoading && state.errorMessage === null && state.versions.length === 0;
		},
		getBlockDifferences: (state: VersionHistoryState) => (blockId: string): Array<TemplateChangeEntry> => {
			return state.differencesByBlockId[blockId] ?? [];
		},
		getBlockDiffCategory: (state: VersionHistoryState) => (blockId: string): ?BlockDiffCategory => {
			return resolveDiffCategory(state.differencesByBlockId[blockId]);
		},
		diffSummary: (state: VersionHistoryState): { newCount: number, changedCount: number } => {
			const categories = Object.values(state.differencesByBlockId).map((entries) => resolveDiffCategory(entries));
			const newCount = categories.filter((category) => category === 'new').length;

			return { newCount, changedCount: categories.length - newCount };
		},
		hasDifferences: (state: VersionHistoryState): boolean => {
			return Object.keys(state.differencesByBlockId).length > 0;
		},
	},
	actions:
	{
		async loadVersions(templateId: number): Promise<void>
		{
			if (!isTemplateId(templateId))
			{
				return;
			}

			const fetchId = ++this.lastFetchId;
			this.isLoading = true;
			this.errorMessage = null;
			try
			{
				const data = await editorAPI.getTemplateVersions({ templateId });
				if (this.lastFetchId !== fetchId)
				{
					return;
				}

				this.versions = Type.isArray(data?.versions) ? data.versions : [];
				await this.loadAuthorNames(fetchId);
			}
			catch (error)
			{
				if (this.lastFetchId !== fetchId)
				{
					return;
				}

				this.versions = [];
				this.errorMessage = resolveVersionHistoryErrorMessage(error);
			}
			finally
			{
				if (this.lastFetchId === fetchId)
				{
					this.isLoading = false;
				}
			}
		},
		async loadAuthorNames(fetchId: number): Promise<void>
		{
			const authorIds = [...new Set(
				this.versions
					.map((version) => version.authorId)
					.filter((authorId) => Type.isNumber(authorId) && authorId > 0),
			)];

			const names = authorIds.length > 0 ? await editorAPI.fetchUserNames(authorIds) : {};
			if (this.lastFetchId === fetchId)
			{
				this.authorNames = names;
			}
		},
		/**
		 * A version rotated out between the list load and the click is a regular outcome: the list is
		 * reloaded and the user gets the message instead of an error state.
		 */
		async loadVersion(templateId: number, versionId: number): Promise<?Object>
		{
			this.errorMessage = null;
			try
			{
				const data = await editorAPI.getTemplateVersion({ templateId, versionId });
				this.selectVersion(versionId, data?.version);

				return data;
			}
			catch (error)
			{
				const message = resolveVersionHistoryErrorMessage(error);
				if (getErrorCode(error) === VERSION_NOT_FOUND_ERROR_CODE)
				{
					this.clearSelection();
					await this.loadVersions(templateId);
				}

				this.errorMessage = message;

				return null;
			}
		},
		/**
		 * The selection outlives the list: the dialog closes when the version opens on the canvas,
		 * and the version bar keeps showing the version until the user leaves the view mode.
		 */
		selectVersion(versionId: number, version: ?TemplateVersion): void
		{
			const selectedVersion = version ?? this.versions.find((item) => item.id === versionId) ?? null;

			this.selectedVersionId = versionId;
			this.selectedVersion = selectedVersion;
		},
		clearSelection(): void
		{
			this.selectedVersionId = null;
			this.selectedVersion = null;
			this.clearDifferences();
		},
		/**
		 * The differences only decorate the version view: a failed or malformed response leaves the view
		 * without highlighting instead of reporting an error.
		 */
		async loadDifferences(templateId: number, versionId: number): Promise<void>
		{
			this.clearDifferences();
			const fetchId = this.lastDifferencesFetchId;
			const data = await editorAPI.getTemplateVersionDifferences({ templateId, versionId }).catch(() => null);
			if (this.lastDifferencesFetchId === fetchId && Type.isArray(data?.differences))
			{
				this.differencesByBlockId = groupDifferencesByBlockId(data.differences);
				this.isDifferencesLoaded = true;
			}
		},
		clearDifferences(): void
		{
			this.differencesByBlockId = createDifferencesByBlockId();
			this.isDifferencesLoaded = false;
			this.lastDifferencesFetchId++;
		},
		// The author names are a user id to name cache: the dialog unmounts as soon as a version opens
		// on the canvas, and the version bar still needs the name of the selection.
		reset(): void
		{
			this.versions = [];
			this.isLoading = false;
			this.errorMessage = null;
			this.lastFetchId++;
		},
	},
});
