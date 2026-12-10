import { type CardsSectionLayout } from './cards-section';

// The form control and both settings render as ordered records inside this section.
export const START_CATALOG_FORM_RECORD_ID = 'sp-start-catalog-form';

// 'o-crm-form' verified verbatim in the Outline set. No collision with the two row glyphs of this
// section.
export const START_CATALOG_SECTION_ICON = 'o-crm-form';

export const START_CATALOG_SECTION_LAYOUT: CardsSectionLayout = {
	sectionId: 'start-catalog',
	rootClass: 'crm-type-hub-cards-section crm-type-hub-start-catalog-section',
	cardId: 'start-catalog',
	title: 'CRM_TYPE_DETAIL_HUB_SECTION_START_CATALOG',
	icon: START_CATALOG_SECTION_ICON,
	cards: [],
	layoutRecordIds: [
		START_CATALOG_FORM_RECORD_ID,
		'sp-start-catalog',
		'sp-create-by-form',
	],
};
