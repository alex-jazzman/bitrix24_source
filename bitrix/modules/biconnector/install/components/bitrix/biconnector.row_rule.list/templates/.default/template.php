<?php

/**
 * Bitrix vars
 * @var array $arParams
 * @var array $arResult
 * @var CMain $APPLICATION
 * @var CBitrixComponent $component
 */

if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
	die();
}

use Bitrix\Main\Grid\Component\ComponentParams;
use Bitrix\Main\UI\Extension;
use Bitrix\Main\Web\Json;

if (!empty($arResult['ERROR_MESSAGES']))
{
	$APPLICATION->IncludeComponent(
		'bitrix:ui.info.error',
		'',
		[
			'TITLE' => $arResult['ERROR_MESSAGES'][0],
		]
	);

	return;
}

Extension::load([
	'biconnector.row-rules',
	'biconnector.grid',
	'main.ui.filter',
	'ui.buttons',
	'ui.hint',
	'ui.icon-set.actions',
	'ui.icon-set.main',
	'ui.icons',
]);

$bodyClass = $APPLICATION->GetPageProperty('BodyClass');
$APPLICATION->SetPageProperty('BodyClass', ($bodyClass ? $bodyClass . ' ' : '') . 'pagetitle-toolbar-field-view');

/** @var \Bitrix\BIConnector\Internal\Grid\RowRule\RowRuleGrid $grid */
$grid = $arResult['GRID'];

$gridParams = [
	'CURRENT_PAGE' => $grid->getPagination()?->getCurrentPage(),
];
if (!empty($arResult['GRID_STUB']))
{
	$gridParams['STUB'] = $arResult['GRID_STUB'];
}
?>
<div class="ui-icon-set__scope">
<?php
$APPLICATION->IncludeComponent(
	'bitrix:main.ui.grid',
	'',
	ComponentParams::get($grid, $gridParams)
);
?>
</div>
<script>
	BX.ready(() => {
		BX.BIConnector.RowRulesGrid.Instance = new BX.BIConnector.RowRulesGrid(<?= Json::encode([
			'gridId' => $grid->getId(),
		]) ?>);
		BX.BIConnector.RowRulesGrid.Instance.bindGridEvents();
	});
</script>
