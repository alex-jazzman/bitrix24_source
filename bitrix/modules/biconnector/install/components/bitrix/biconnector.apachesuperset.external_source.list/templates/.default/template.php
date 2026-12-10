<?php

if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
	die();
}

use Bitrix\Main\Localization\Loc;
use Bitrix\Main\UI\Extension;
use Bitrix\Main\Web\Json;

/**
 * @var CMain $APPLICATION
 * @var array $arResult
 */

Extension::load([
	'biconnector.grid',
	'biconnector.grid.editable-columns',
	'biconnector.apache-superset-analytics',
	'biconnector.dialog-a11y',
	'biconnector.error-message',
	'biconnector.focus-keeper',
	'ui.dialogs.messagebox',
	'ui.hint',
	'ui.notification',
	'ui.buttons',
	'ui.icons',
	'ui.alerts',
	'ui.system.dialog',
]);

if (!empty($arResult['ERROR_MESSAGE']))
{
	$APPLICATION->IncludeComponent(
		'bitrix:ui.info.error',
		'',
		[
			'TITLE' => $arResult['ERROR_MESSAGE'],
		]
	);

	return;
}

if ($arResult['ENABLED_TRACKING_SOURCE_DATASET_INFO'])
{
?>
	<div class='ui-alert ui-alert-primary ui-alert-icon-info biconnector-source-tracking-alert'>
		<span class='ui-alert-message'><?= Loc::getMessage('BICONNECTOR_SUPERSET_EXTERNAL_SOURCE_GRID_TRACKING_SOURCE_DATASET_INFO_MSGVER_1') ?></span>
	</div>
<?php
}
?>

<div id="biconnector-external-source-grid">
	<?php

	$grid = $arResult['GRID'];

	$APPLICATION->IncludeComponent(
		'bitrix:main.ui.grid',
		'',
		\Bitrix\Main\Grid\Component\ComponentParams::get(
			$grid,
			[
				'CURRENT_PAGE' => $grid->getPagination()?->getCurrentPage(),
				'STUB' => $arResult['GRID_STUB'] ?? null
			])
	);
	?>
</div>

<script>
	BX.ready(() => {
		BX.message(<?= Json::encode(Loc::loadLanguageFile(__FILE__)) ?>);
		BX.BIConnector.ExternalSourceManager.Instance = new BX.BIConnector.ExternalSourceManager(<?= Json::encode([
			'gridId' => $grid?->getId(),
			'sourceTitleList' => $arResult['SOURCE_TITLE_LIST'],
		])?>);
		BX.BIConnector.TrackingAnalyticsHandler.init();
	});
</script>
