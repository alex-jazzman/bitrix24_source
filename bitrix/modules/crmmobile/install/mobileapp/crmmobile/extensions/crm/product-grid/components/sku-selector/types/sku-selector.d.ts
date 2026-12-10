// SkuSelector is also the name of the base component in mobile: the module prefix keeps these global types apart
type CrmSkuSelectorProps = SkuSelectorProps<CrmSkuSelectorVariation> & {
	entityId: number,
	entityTypeId: number,
	// the quantity field of the bottom panel starts from it, so the crm selector requires it
	quantity: number,
	currencyId: string,
	measureName: string,
};
