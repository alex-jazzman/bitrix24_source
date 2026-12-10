// a variation from the crmmobile.ProductGrid.loadSkuCollection response
type CrmSkuSelectorVariation = SkuSelectorVariation & {
	PRICE: number,
	CURRENCY: string,
	PRICE_BEFORE_TAX: number,
	TAX_VALUE: number,
	TAX_RATE: number | null,
	TAX_INCLUDED: boolean,
	TAX_NAME: string | null,
	TAX_MODE: boolean,
	EMPTY_PRICE: boolean,
	BARCODE: string,
	// the store fields come only when the reservation is allowed
	HAS_STORE_ACCESS?: boolean,
	STORE_ID?: number | null,
	STORE_NAME?: string | null,
	STORE_AMOUNT?: number | null,
	STORE_AVAILABLE_AMOUNT?: number | null,
	STORES?: Record<string, unknown>[],
	SHOULD_SYNC_RESERVE_QUANTITY?: boolean,
	ROW_RESERVED?: number,
	DEDUCTED_QUANTITY?: number,
};

type CrmSkuSelectorSaveParams = SkuSelectorSaveParams<CrmSkuSelectorVariation>;
