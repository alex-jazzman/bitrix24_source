// a file of the variation gallery as Bitrix\Mobile\UI\File serializes it
type SkuSelectorVariationImage = {
	id: number;
	name: string;
	type: string;
	url: string;
	width: number;
	height: number;
	// the preview fields come only when the preview is built
	previewUrl?: string;
	previewWidth?: number;
	previewHeight?: number;
};

// the fields of a loaded variation the base selector reads; a module selector extends it with its own
type SkuSelectorVariation = {
	ID: number;
	NAME: string;
	GALLERY: SkuSelectorVariationImage[];
};

type SkuSelectorSaveParams<TVariation extends SkuSelectorVariation = SkuSelectorVariation> = {
	// a copy of the tree with SELECTED_VALUES of the chosen variation
	skuTree: SkuSelectorSkuTree;
	variationId: number;
	variationData: TVariation;
	// the state quantity: a number, or the raw input text ('' after clearing) once the user edits it
	quantity?: number | string;
};
