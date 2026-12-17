import { type CardsSectionLayout } from './cards-section';

export const START_CATALOG_FORM_RECORD_ID = 'sp-start-catalog-form';

export const START_CATALOG_SECTION_ICON = 'o-crm-form';

export const START_CATALOG_SECTION_LAYOUT: CardsSectionLayout = {
	sectionId: 'start-catalog',
	rootClass: 'crm-type-hub-cards-section crm-type-hub-start-catalog-section',
	cardId: 'start-catalog',
	title: 'CRM_TYPE_DETAIL_HUB_SECTION_START_CATALOG',
	icon: START_CATALOG_SECTION_ICON,
	cards: [
		{ recordId: 'sp-start-catalog', icon: 'o-business-process' },
		{ recordId: 'sp-create-by-form', icon: 'o-circle-plus' },
	],
	beforeCardsRecordIds: [START_CATALOG_FORM_RECORD_ID],
	layoutRecordIds: [
		START_CATALOG_FORM_RECORD_ID,
		'sp-start-catalog',
		'sp-create-by-form',
	],
};
