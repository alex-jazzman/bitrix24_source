type StatefulProductCardProps = {
	ref?: (ref: StatefulProductCard | null) => void,
	productRow: ProductRow,
	// position of the card in the grid, starting from zero
	index: number,
	editable: boolean,
	measures: CrmProductGridMeasure[],
	vatRates: CrmProductGridVatRate[],
	showTax: boolean,
	iblockId: number,
	isAllowedReservation: boolean,
	inventoryControlMode: string,
	isReservationRestrictedByPlan: boolean,
	defaultDateReserveEnd: number,
	isCatalogHidden: boolean,
	entityDetailPageUrl: string,
	entityId: number,
	entityTypeId: number,
	permissions: CrmProductGridCatalogPermissions,
	onChange?: (productRow: ProductRow) => void,
	onRemove?: (productRow: ProductRow) => void,
};

type StatefulProductCardState = {
	productRow: ProductRow,
};
