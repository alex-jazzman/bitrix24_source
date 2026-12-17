<?php

if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
	die();
}

use Bitrix\Main\UI\Extension;

/** @var array $arResult */
global $APPLICATION;

Extension::load('crm.config.measure-form');

$bootstrapJson = json_encode(
	$arResult['BOOTSTRAP'],
	JSON_HEX_TAG | JSON_HEX_AMP | JSON_HEX_APOS | JSON_HEX_QUOT | JSON_THROW_ON_ERROR,
);
?>
<div id="crm-measure-form-root"></div>
<?php
$APPLICATION->IncludeComponent(
	'bitrix:ui.button.panel',
	'',
	[
		'ID' => 'crm-measure-form-panel',
		'~BUTTONS' => [
			'custom' => '<div id="crm-measure-form-actions"></div>',
		],
	],
);
?>
<script>
	BX.ready(() => {
		BX.Crm.Config.mountMeasureForm(<?= $bootstrapJson ?>, document.getElementById('crm-measure-form-root'));
	});
</script>
