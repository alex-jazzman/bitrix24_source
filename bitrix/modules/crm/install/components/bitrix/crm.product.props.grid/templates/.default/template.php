<?php

if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
	die();
}

use Bitrix\Main\UI\Extension;
use Bitrix\Main\Web\Json;
use Bitrix\UI\Toolbar\ButtonLocation;
use Bitrix\UI\Toolbar\Facade\Toolbar;

/** @var array $arResult */
/** @var CBitrixComponent $component */
global $APPLICATION;

Extension::load('crm.product-property-grid');
Toolbar::deleteFavoriteStar();
Toolbar::addFilter($arResult['FILTER_PARAMS']);
foreach ($arResult['TOOLBAR_BUTTONS'] as $button)
{
	Toolbar::addButton($button, ButtonLocation::AFTER_TITLE);
}

$options = [
	'gridId' => $arResult['GRID_ID'],
	'filterId' => $arResult['FILTER_ID'],
	'editUrl' => $arResult['ADD_URL'],
	'scopeCount' => $arResult['SCOPE_COUNT'],
	'filter' => $arResult['CLIENT_FILTER'],
];
?>
<div data-role="crm-product-property-grid"
	data-options="<?= htmlspecialcharsbx(Json::encode($options)) ?>">
	<?php
	$APPLICATION->IncludeComponent('bitrix:main.ui.grid', '', $arResult, $component);
	?>
</div>
