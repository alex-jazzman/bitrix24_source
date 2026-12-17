import type { DealData } from 'booking.model.bookings';
import type { ClientData } from 'booking.model.clients';
import type { DealCategory } from 'booking.feature.deal-category';

/**
 * What a control that creates a deal by hand needs to know before it is drawn: whether creating is
 * possible at all, whether a choice of categories waits behind the click, and the categories
 * themselves as the server named them, so a caller can name one of them in its own texts.
 */
export type DealCreationOffer = {
	canCreate: boolean,
	hasCategoryMenu: boolean,
	categories: DealCategory[],
}

export type CreateDealByHandParams = {
	bindElement?: HTMLElement | null,
	menuId?: string,
	onOutcome?: (outcome: string) => void,
	onMenuShow?: () => void,
	onMenuClose?: () => void,
}

export type CreateCrmDealParams = {
	itemIdQueryParamName: string,
	itemId: number,
	queryParams?: { [key: string]: string },
	clients: ClientData[],
	onLoad: (data: CreateCrmDealLoadParams) => void,
	onClose: () => void,
}

export type CreateCrmDealLoadParams = {
	isDeal: boolean,
	isCanceled: boolean,
	itemIdFromQuery: number,
	dealData: DealData,
}
