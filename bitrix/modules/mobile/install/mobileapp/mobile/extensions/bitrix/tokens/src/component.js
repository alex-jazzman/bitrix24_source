/**
 * Attention!
 * This file is generated automatically from the apptheme generator
 * Any manual changes to this file are not allowed.
 */

/**
 * @module tokens/src/component
 */
jn.define('tokens/src/component', (require, exports, module) => {
	const AppTheme = require('apptheme');
	const { StyleEnum } = require('tokens/src/enums/style-enum');

	/**
	 * @class Component
	 * @extends {StyleEnum<Component>}
	 */
	class Component extends StyleEnum
	{}

	/**
	 * Every token follows the same pattern: Component[name] = new Component(name, AppTheme.styles[name]).
	 * So only names are listed here.
	 *
	 * @type {string[]}
	 */
	const COMPONENT_NAMES = [
		'areaBoxPaddingLr',
		'areaCorner',
		'areaListGap',
		'areaListGapMore',
		'areaListPaddingTb',
		'areaPaddingB',
		'areaPaddingBNs',
		'areaPaddingLr',
		'areaPaddingT',
		'areaPaddingTAt',
		'areaPaddingTFirst',
		'areaStroke',
		'areaStrokeConfig',
		'avatarStroke',
		'bgTransparentBlur',
		'buttonLCorner',
		'buttonMCorner',
		'buttonSCorner',
		'buttonXLCorner',
		'buttonXSCorner',
		'cardCorner',
		'cardCornerL',
		'cardCornerXL',
		'cardListGap',
		'cardListGapAlt',
		'cardListPaddingLr',
		'cardListPaddingTb',
		'cardListPaddingTbAlt',
		'cardPaddingB',
		'cardPaddingLr',
		'cardPaddingT',
		'cardShadowBlur',
		'cardShadowX',
		'cardShadowY',
		'cardStroke',
		'cardStrokeAccent',
		'cardStrokeConfig',
		'chipsLCorner',
		'chipsMCorner',
		'chipsSCorner',
		'drawerMinHeight',
		'elementAccentCorner',
		'elementLCorner',
		'elementMCorner',
		'elementSCorner',
		'elementXSCorner',
		'inputLCorner',
		'inputMCorner',
		'inputSCorner',
		'itbBoxGap',
		'itbBoxPaddingB',
		'itbBoxPaddingL',
		'itbBoxPaddingT',
		'itbChipCorner',
		'itbChipHeight',
		'itbChipPaddingLr',
		'itbChipPaddingLrLess',
		'itbChipStroke',
		'paddingLr',
		'paddingLrMore',
		'popupCorner',
		'separatorStroke',
	];

	for (const name of COMPONENT_NAMES)
	{
		Component[name] = new Component(name, AppTheme.styles[name]);
	}

	module.exports = { Component };
});
