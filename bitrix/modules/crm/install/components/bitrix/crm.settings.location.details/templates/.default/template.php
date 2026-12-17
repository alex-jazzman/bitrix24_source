<?php

if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
	die();
}

use Bitrix\Main\UI\Extension;
use Bitrix\Main\Web\Json;

Extension::load('crm.settings.location.details');
$controlId = 'crm_location_parent_' . bin2hex(random_bytes(8));
$containerId = $controlId . '_parked';
$bootstrap = Json::encode(
	$arResult['BOOTSTRAP'],
	JSON_HEX_TAG | JSON_HEX_AMP | JSON_HEX_APOS | JSON_HEX_QUOT,
);
$selector = Json::encode(
	['containerId' => $containerId, 'controlId' => $controlId],
	JSON_HEX_TAG | JSON_HEX_AMP | JSON_HEX_APOS | JSON_HEX_QUOT,
);

?>
<div id="crm-location-details-root"></div>
<div id="<?=htmlspecialcharsbx($containerId)?>" hidden>
	<?php
	global $APPLICATION;
	$APPLICATION->IncludeComponent(
		'bitrix:sale.location.selector.search',
		'',
		[
			'ID' => (int)$arResult['BOOTSTRAP']['fields']['parentId'] ?: '',
			'INPUT_NAME' => 'PARENT_ID',
			'PROVIDE_LINK_BY' => 'id',
			'SHOW_ADMIN_CONTROLS' => 'N',
			'SELECT_WHEN_SINGLE' => 'N',
			'FILTER_BY_SITE' => 'N',
			'SHOW_DEFAULT_LOCATIONS' => 'N',
			'SEARCH_BY_PRIMARY' => 'N',
			'ADMIN_MODE' => 'N',
			'EXCLUDE_SUBTREE' => (int)($arResult['BOOTSTRAP']['id'] ?? 0),
			'JS_CONTROL_GLOBAL_ID' => $controlId,
			'JS_CONTROL_DEFERRED_INIT' => $controlId,
		],
		false,
	);
	?>
</div>
<script>
	BX.ready(() => {
		BX.Crm.Settings.Location.Details.mount(
			document.getElementById('crm-location-details-root'),
			<?=$bootstrap?>,
			<?=$selector?>,
		);
	});
</script>
