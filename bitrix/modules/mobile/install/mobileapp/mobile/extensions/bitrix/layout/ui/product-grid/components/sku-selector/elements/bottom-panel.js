/**
 * @module layout/ui/product-grid/components/sku-selector/elements/bottom-panel
 */
jn.define('layout/ui/product-grid/components/sku-selector/elements/bottom-panel', (require, exports, module) => {
	const { Button, ButtonDesign, ButtonSize } = require('ui-system/form/buttons/button');
	const { Color } = require('tokens');

	/**
	 * @param {SkuSelectorBottomPanelProps} props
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
				backgroundColor: Color.bgContentPrimary.toHex(),
			},
			renderContent: () => View(
				{
					style: {
						flexDirection: 'column',
						flexGrow: 1,
					}
				},
				Button({
					testId: 'PRIMARYBUTTON',
					design: ButtonDesign.FILLED,
					rounded: true,
					size: ButtonSize.L,
					stretched: true,
					text: props.saveButtonCaption,
					onClick: () => props.onSave(),
				}),
			),
		});
	}

	module.exports = { BottomPanel };

});
