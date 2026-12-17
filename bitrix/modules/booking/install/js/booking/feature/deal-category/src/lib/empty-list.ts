import { type DealCategoryList } from 'booking.infrastructure.service.deal-category';

// A failed request answers with an empty list of an available crm on purpose: the wizard shows
// an empty state instead of hiding the setting, and a live category is never passed off as deleted.
export function emptyList(): DealCategoryList
{
	return {
		crmAvailable: true,
		categories: [],
		defaultCategoryId: 0,
		currentCategoryMissing: false,
	};
}
