import { type SettingsRecord } from 'crm.settings-hub';

import { SP_HUB_RECORDS } from '../../const/descriptor';
import { HUB_TREE_SECTION_BY_RECORD } from '../../const/hub-tree';

const START_CATALOG_RECORD_IDS = new Set([
	'sp-start-catalog',
	'sp-start-catalog-form',
	'sp-create-by-form',
]);

// Custom sections unavailable on the portal: prod hides the whole tab, and TypeFormAdapter keeps the
// seed block instead of the store values, so the record must not reach the hub either: otherwise the
// setting is shown, edited and silently dropped from the payload.
//
// sectionId is rewritten onto the recomposed tree (spec 2026-08-31). Records are COPIED, never
// mutated: descriptor.ts belongs to the kit's author and is not touched by this work.
export function resolveHubRecords(
	isCustomSectionsAvailable: boolean,
	isSmartProcessStartFormsEnabled: boolean = false,
	personUnavailableReason?: unknown,
): SettingsRecord[]
{
	const shouldHidePersonRecord = personUnavailableReason === 'featureOff'
		|| personUnavailableReason === 'schemaNotReady';
	const records = SP_HUB_RECORDS.filter((record) => {
		if (shouldHidePersonRecord && record.id === 'sp-person')
		{
			return false;
		}

		if (!isCustomSectionsAvailable && record.id === 'sp-custom-section')
		{
			return false;
		}

		return isSmartProcessStartFormsEnabled || !START_CATALOG_RECORD_IDS.has(record.id);
	});

	return records.map((record) => {
		const sectionId = HUB_TREE_SECTION_BY_RECORD[record.id];

		return (sectionId && sectionId !== record.sectionId) ? { ...record, sectionId } : record;
	});
}
