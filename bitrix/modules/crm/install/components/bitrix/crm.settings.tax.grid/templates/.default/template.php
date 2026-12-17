<?php

if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
	die();
}

/** @var CMain $APPLICATION */
/** @var CBitrixComponent $component */
global $APPLICATION;

\Bitrix\Main\UI\Extension::load('crm.tax-grid-screen');
$screenOptions = [
	'gridId' => $arResult['IS_VAT_MODE'] ? $arResult['GRID_ID'] : 'CRM_TAX_LIST',
	'isVatMode' => $arResult['IS_VAT_MODE'],
	'productRowTaxUniform' => $arResult['PRODUCT_ROW_TAX_UNIFORM'] === 'Y',
];
$encodedScreenOptions = \Bitrix\Main\Web\Json::encode(
	$screenOptions,
	JSON_HEX_TAG | JSON_HEX_AMP | JSON_HEX_APOS | JSON_HEX_QUOT,
);
?>
<?php if ($arResult['IS_VAT_MODE']): ?>
	<div id="crm-tax-grid-settings" class="crm-tax-grid-settings"></div>
<?php endif; ?>
<?php

if ($arResult['IS_VAT_MODE'])
{
	$APPLICATION->IncludeComponent(
		'bitrix:crm.settings.vat.grid',
		'',
		[],
		$component,
	);
}
else
{
	$APPLICATION->IncludeComponent(
		'bitrix:crm.config.tax.list',
		'',
		[
			'USE_SLIDER_NAVIGATION' => true,
		],
		$component,
	);
}
?>
<script>
	BX.Crm.TaxGridScreen.create(<?=$encodedScreenOptions?>);
</script>
