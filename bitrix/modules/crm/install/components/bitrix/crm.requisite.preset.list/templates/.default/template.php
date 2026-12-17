<?php

if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
	die();
}

use Bitrix\Main\UI\Extension;
use Bitrix\Main\Web\Json;
use Bitrix\UI\Toolbar\Facade\Toolbar;

/** @var array $arResult */
global $APPLICATION;

Extension::load(['crm.requisite-preset-list']);
foreach ($arResult['TOOLBAR_BUTTONS'] as $toolbarButton)
{
	Toolbar::addButton($toolbarButton['button'], $toolbarButton['location']);
}
?>
<div data-testid="crm-requisite-preset-list-root">
	<?php $APPLICATION->IncludeComponent('bitrix:main.ui.grid', '', $arResult['grid']); ?>
</div>
<script>
	BX.ready(() => BX.Crm.RequisitePresetList.create(<?= Json::encode($arResult['BOOTSTRAP']) ?>));
</script>
