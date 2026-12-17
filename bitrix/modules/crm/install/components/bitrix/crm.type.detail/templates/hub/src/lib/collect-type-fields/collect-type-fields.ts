import { LIVE_BOOLEAN_FIELD_NAMES } from '../../const/descriptor';
import { normalizeDaysBeforeClose } from '../hub-values/hub-values';
import {
	type CustomSectionSnapshotEntry,
	encodeCustomSectionsSnapshot,
} from '../custom-sections-snapshot/custom-sections-snapshot';
import { type TypeHubValues } from '../../model/type-hub-store';

export type TypeSeed = Record<string, unknown>;

// Compose the payload fields from the server seed (arResult['type']) overwritten by the
// store values, exactly as prod's save() writes onto TypeModel.data. Empty-collection collapse to
// `false` is NOT done here; it stays in TypeModel.getData() (crm.type-model), applied at save time
// by the adapter, so it is not reimplemented. The dead field
// isCrmTrackingEnabled is never written (it is not among the live names).
// The description is not in the seed: the converter does not send it, so it comes from the store only, passed
// through the injected field rule (normalizeHubDescription of crm.settings-hub). The store keeps what was typed.
// The snapshot of the workplaces goes along with the custom-section block; null means the form keeps none.
export function collectTypeFields(
	seed: TypeSeed,
	values: TypeHubValues,
	hasCustomSection: boolean,
	normalizeDescription: (value: string) => string,
	customSectionsSnapshot: CustomSectionSnapshotEntry[] | null = null,
): Record<string, unknown>
{
	const fields: Record<string, unknown> = { ...seed };
	// Only the typed code is the explicit input, never a key that came with the seed.
	delete fields.customSectionPageCode;

	fields.title = values.title; // client does NOT trim
	fields.description = normalizeDescription(values.description);
	fields.daysBeforeClose = normalizeDaysBeforeClose(values.daysBeforeClose);

	LIVE_BOOLEAN_FIELD_NAMES.forEach((name) => {
		fields[name] = Boolean(values[name]);
	});

	// A number the server stores as the bound form, or null when the choice is empty: the setting and
	// the form are independent, so switching the catalog off leaves the form where it was.
	fields.startCatalogFormId = normalizeStartCatalogFormId(values.startCatalogFormId);

	fields.linkedUserFields = values.linkedUserFields;
	fields.relations = {
		parent: values.relations.parent,
		child: values.relations.child,
	};

	// customSectionId / additionalCustomSectionIds / customSections / isExternal / isSaveFromTypeDetail are
	// written only when the custom-section control is present (prod: `if (this.customSectionController)`),
	// otherwise the seed values are preserved verbatim.
	if (hasCustomSection)
	{
		fields.customSectionId = values.customSectionId;
		fields.additionalCustomSectionIds = normalizeAdditionalCustomSectionIds(values.additionalCustomSectionIds);
		fields.customSections = values.customSections;
		fields.isExternal = values.isExternal;
		fields.isSaveFromTypeDetail = true;
		if (customSectionsSnapshot !== null)
		{
			fields.customSectionsSnapshot = encodeCustomSectionsSnapshot(customSectionsSnapshot);
		}

		// The presence of the key is the explicit input: without it the server keeps the code of the page or
		// generates one for a moved page. An erased code goes as '' and is refused, not dropped.
		const pageCode = readPageCodeDraft(values.customSectionPageCode);
		if (pageCode !== null)
		{
			fields.customSectionPageCode = pageCode;
		}
	}

	return fields;
}

export type SavedPageAddress = {
	pageCode: string | null,
	pageUrl: string | null,
};

// The typed code of the page is the explicit input only while it differs from the saved one: the saved code typed
// back, or an empty field of a page that has no address yet, sends nothing and leaves the code to the server.
export function normalizePageCodeDraft(typed: string, savedPageCode: string | null): string | null
{
	return typed === (savedPageCode ?? '') ? null : typed;
}

export function resolveSavedPageState<T extends { customSectionPageCode?: unknown }>(
	state: { pageCode: string | null, customSectionPageCode?: string | null, snapshot: T },
	saved: SavedPageAddress,
	submittedPageCode: string | null = readPageCodeDraft(state.snapshot.customSectionPageCode),
): { snapshot: T, customSectionPageCode: string | null }
{
	const live = state.customSectionPageCode ?? state.pageCode ?? '';
	const submitted = submittedPageCode ?? state.pageCode ?? '';

	return {
		snapshot: { ...state.snapshot, customSectionPageCode: null },
		customSectionPageCode: live === submitted ? null : normalizePageCodeDraft(live, saved.pageCode),
	};
}

// The page lives in the primary workplace: an explicit code without one has nowhere to go.
export function isPageCodeWithoutSection(values: TypeHubValues): boolean
{
	if (readPageCodeDraft(values.customSectionPageCode) === null)
	{
		return false;
	}

	return !hasPrimaryCustomSection(values.customSectionId);
}

// The primary workplace is chosen: a saved one or a new one with its temporary id.
export function hasPrimaryCustomSection(customSectionId: unknown): boolean
{
	return customSectionId !== null && customSectionId !== undefined && !['', '0'].includes(String(customSectionId));
}

// The address of the page in the answer of a save; null when the answer has no such keys.
export function readSavedPageAddress(responseData: unknown): SavedPageAddress | null
{
	if (
		!(responseData instanceof Object)
		|| !('pageCode' in responseData)
		|| !('pageUrl' in responseData)
	)
	{
		return null;
	}

	return {
		pageCode: readFilledString(responseData.pageCode),
		pageUrl: readFilledString(responseData.pageUrl),
	};
}

// The typed code of the page, '' included; null for no explicit input.
export function readPageCodeDraft(raw: unknown): string | null
{
	return isString(raw) ? raw : null;
}

function readFilledString(raw: unknown): string | null
{
	return isString(raw) && raw !== '' ? raw : null;
}

// main.core is not loaded where this file is unit-tested, so its Type.isString is not used here.
function isString(raw: unknown): raw is string
{
	return Object.prototype.toString.call(raw) === '[object String]';
}

function normalizeStartCatalogFormId(raw: unknown): number | null
{
	const formId = Number(raw ?? 0);

	return Number.isFinite(formId) && formId > 0 ? formId : null;
}

// TypeModel.getData() does not collapse this list, and an empty array is dropped by the form encoding,
// which the server reads as "keep the current ones". An empty value is what it reads as "none".
function normalizeAdditionalCustomSectionIds(raw: unknown): Array<number | string> | string
{
	return Array.isArray(raw) && raw.length > 0 ? [...raw] : '';
}
