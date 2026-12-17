<?php

if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
	die();
}

if (isset($arResult['ERROR']))
{
	ShowError($arResult['ERROR']);
	return;
}

$bootstrapJson = json_encode(
	$arResult['BOOTSTRAP'],
	JSON_HEX_TAG | JSON_HEX_AMP | JSON_HEX_APOS | JSON_HEX_QUOT | JSON_THROW_ON_ERROR,
);
CJSCore::Init();
$APPLICATION->AddHeadScript('/bitrix/js/sale/core_ui_widget.js');
$APPLICATION->AddHeadScript('/bitrix/js/sale/core_ui_etc.js');
$APPLICATION->AddHeadScript('/bitrix/js/sale/core_ui_itemtree.js');
\Bitrix\Main\UI\Extension::load('crm.location.import');
?>
<div id="crm-location-import" data-testid="crm-locations-import-form"></div>
<script type="extension/settings" id="crm-location-import-bootstrap"><?= $bootstrapJson ?></script>
<script>
	BX.ready(() => {
		BX.Crm.Location.mountLocationImport();
	});
</script>
