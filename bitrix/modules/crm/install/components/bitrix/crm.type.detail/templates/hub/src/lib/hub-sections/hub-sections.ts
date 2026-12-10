import { type HubSectionDescriptor } from 'crm.settings-hub';

import {
	HUB_TREE_DEFAULT_SECTION_ID,
	HUB_TREE_SECTIONS,
	HUB_TREE_SECTION_BY_RECORD,
	HUB_TREE_SECTION_BY_TAB,
} from '../../const/hub-tree';
import { SP_HUB_RECORDS } from '../../const/descriptor';

const START_CATALOG_SECTION_ID = 'start-catalog';

// Menu of the hub. One tree since 2026-09-01: the module option that used to pick between the
// recomposed tree and the tabs it grew out of is gone, and so is the old tree — both were being
// edited anyway, so keeping the second one was cost without a reader (PM).
export function resolveHubSections(isSmartProcessStartFormsEnabled: boolean = false): HubSectionDescriptor[]
{
	return isSmartProcessStartFormsEnabled
		? HUB_TREE_SECTIONS
		: HUB_TREE_SECTIONS.filter((section) => section.id !== START_CATALOG_SECTION_ID)
	;
}

// isExternal has no tab of its own and opens the first section.
export function resolveActiveSectionId(
	activeTabId: string,
	isExternal: boolean,
	isSmartProcessStartFormsEnabled: boolean = false,
): string
{
	if (isExternal)
	{
		return HUB_TREE_DEFAULT_SECTION_ID;
	}

	const sectionId = HUB_TREE_SECTION_BY_TAB[activeTabId] ?? HUB_TREE_DEFAULT_SECTION_ID;
	if (!isSmartProcessStartFormsEnabled && sectionId === START_CATALOG_SECTION_ID)
	{
		return HUB_TREE_DEFAULT_SECTION_ID;
	}

	return sectionId;
}

// Section a single record belongs to. The one place that reads the remap besides resolveHubRecords,
// so navigation targets (passport meta) cannot drift from where records went. Records the
// recomposition does not move keep the sectionId the descriptor gave them.
export function resolveRecordSectionId(recordId: string, isSmartProcessStartFormsEnabled: boolean = false): string
{
	const descriptorSectionId = SP_HUB_RECORDS.find((record) => record.id === recordId)?.sectionId ?? '';
	const sectionId = HUB_TREE_SECTION_BY_RECORD[recordId] ?? descriptorSectionId;

	return !isSmartProcessStartFormsEnabled && sectionId === START_CATALOG_SECTION_ID
		? HUB_TREE_DEFAULT_SECTION_ID
		: sectionId
	;
}

// Sections with their own designed layout: the shared grey page surface and bottom padding
// (.crm-type-hub.--designed-section in style.css) apply to these. Every section is designed today,
// so this follows the section list instead of a hand-kept copy of it.
export function resolveDesignedSectionIds(isSmartProcessStartFormsEnabled: boolean = false): string[]
{
	return resolveHubSections(isSmartProcessStartFormsEnabled).map((section) => section.id);
}
