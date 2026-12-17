// property id => the value id, or several ids for a multiple property
type SkuSelectorSkuTreeValues = Record<number, number | number[]>;

type SkuSelectorSkuTreeOffer = {
	ID: number;
	TREE: SkuSelectorSkuTreeValues;
};

type SkuSelectorSkuTreePropertyValue = {
	ID: number;
	NAME: string;
	PICT?: { SRC: string } | false;
};

type SkuSelectorSkuTreeProperty = {
	ID: number;
	NAME: string;
	VALUES?: SkuSelectorSkuTreePropertyValue[];
};

// the tree of the product offers built by Bitrix\Catalog\Component\SkuTree: only the fields the selector reads
type SkuSelectorSkuTree = {
	OFFERS: SkuSelectorSkuTreeOffer[];
	// property code => property; false when the offers have no tree properties
	OFFERS_PROP?: Record<string, SkuSelectorSkuTreeProperty> | false;
	SELECTED_VALUES?: SkuSelectorSkuTreeValues;
};
