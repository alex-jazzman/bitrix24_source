// the variation type is a parameter: a module selector loads its variations with extra fields and hands them to onSave
type SkuSelectorProps<TVariation extends SkuSelectorVariation = SkuSelectorVariation> = {
	layout: LayoutWidget;
	selectedVariationId: number;
	// handed back to onSave as is when the selector does not edit it
	quantity?: number;
	skuTree: SkuSelectorSkuTree;
	saveButtonCaption?: string;
	onSave?: (params: SkuSelectorSaveParams<TVariation>) => void;
};

type SkuSelectorState = {
	loading: boolean;
	// the variation and the quantity are absent until the variations are loaded
	selectedVariationId?: number;
	// a child selector with a quantity field keeps the raw input text in it after the user edits it
	quantity?: number | string;
};
