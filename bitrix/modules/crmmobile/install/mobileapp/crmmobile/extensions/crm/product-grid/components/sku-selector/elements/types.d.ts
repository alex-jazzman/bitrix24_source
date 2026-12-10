// BottomPanel is a common component name across the modules: the module prefix keeps this global type apart
type CrmSkuSelectorBottomPanelProps = {
	saveButtonCaption: string,
	price: ReturnType<typeof View>,
	quantity: ReturnType<typeof View>,
	onSave: () => void,
};
