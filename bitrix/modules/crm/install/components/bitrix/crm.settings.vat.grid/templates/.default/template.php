<?php

if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
	die();
}

/** @var CMain $APPLICATION */
/** @var CBitrixComponent $component */
global $APPLICATION;

\Bitrix\Main\UI\Extension::load('crm.vat-grid');
$vatGridOptions = [
	'gridId' => $arResult['GRID_ID'],
];

$APPLICATION->IncludeComponent('bitrix:main.ui.grid', '', $arResult, $component);
?>
<script>
	BX.Crm.VatGrid.create({
		...<?=\Bitrix\Main\Web\Json::encode($vatGridOptions, JSON_HEX_TAG | JSON_HEX_AMP | JSON_HEX_APOS | JSON_HEX_QUOT)?>,
	});
</script>
