/**
 * @module crm/product-grid/components/sku-selector/elements/bottom-panel
 */
jn.define('crm/product-grid/components/sku-selector/elements/bottom-panel', (require, exports, module) => {
	/**
	 * @param {CrmSkuSelectorBottomPanelProps} props
	 * @returns {BottomToolbar}
	 */
	function BottomPanel(props)
	{
		return new UI.BottomToolbar({
			style: {
				paddingTop: 8,
				paddingLeft: 20,
				paddingRight: 20,
				paddingBottom: 16,
			},
			renderContent: () => View(
				{
					style: {
						flexDirection: 'column',
						flexGrow: 1,
					},
				},
				View(
					{
						style: {
							flexDirection: 'row',
							justifyContent: 'space-between',
							marginBottom: 40,
						},
					},
					props.price,
					props.quantity,
				),
				new PrimaryButton({
					text: props.saveButtonCaption,
					rounded: true,
					style: {},
					onClick: () => props.onSave(),
				}),
			),
		});
	}

	module.exports = { BottomPanel };
});
