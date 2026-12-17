<?php

declare(strict_types=1);

use Bitrix\Main\Localization\Loc;

if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
	return;
}

if (!$arResult['CAN_READ'])
{
	echo '<div data-testid="crm-legal-access-denied">';
	ShowError(Loc::getMessage('CRM_LEGAL_REGISTRY_DENIED'));
	echo '</div>';
	return;
}

if (($arResult['MODE'] ?? 'list') === 'fact')
{
	\Bitrix\Main\UI\Extension::load('crm.legal-document');
	$mountId = 'crm-legal-fact-' . bin2hex(random_bytes(6));
	$bootstrap = [
		'mountId' => $mountId,
		'factId' => $arResult['FACT_ID'],
		'actions' => [
			'list' => 'crm.v2.LegalRegistry.Registry.list',
			'get' => 'crm.v2.LegalRegistry.Registry.get',
			'revoke' => 'crm.v2.LegalRegistry.Registry.revoke',
		],
		'denied' => Loc::getMessage('CRM_LEGAL_REGISTRY_FACT_UNAVAILABLE_ARIA'),
	];
	$json = json_encode($bootstrap, JSON_THROW_ON_ERROR | JSON_UNESCAPED_UNICODE
		| JSON_HEX_TAG | JSON_HEX_AMP | JSON_HEX_APOS | JSON_HEX_QUOT | JSON_INVALID_UTF8_SUBSTITUTE);
	?>
	<div id="<?= htmlspecialcharsbx($mountId) ?>-status" role="status" aria-live="polite">
		<?= htmlspecialcharsbx(Loc::getMessage('CRM_LEGAL_REGISTRY_FACT_LOADING_ARIA')) ?>
	</div>
	<div id="<?= htmlspecialcharsbx($mountId) ?>"></div>
	<script>
	BX.ready(function() {
		const bootstrap = <?= $json ?>;
		const container = document.getElementById(bootstrap.mountId);
		const status = document.getElementById(bootstrap.mountId + '-status');
		if (!container || !status || !BX.Crm || !BX.Crm.LegalDocument) { return; }
		BX.Crm.LegalDocument.loadFact(container, bootstrap).then(function() {
			status.hidden = true;
		}).catch(function() {
			status.textContent = bootstrap.denied;
			status.setAttribute('role', 'alert');
		});
	});
	</script>
	<?php
	return;
}
?>
<h2><?= htmlspecialcharsbx(Loc::getMessage('CRM_LEGAL_REGISTRY_TITLE')) ?></h2>
<?php
$APPLICATION->IncludeComponent('bitrix:main.ui.filter', '', [
	'FILTER_ID' => $arResult['GRID_ID'],
	'GRID_ID' => $arResult['GRID_ID'],
	'FILTER' => $arResult['FILTER'],
	'ENABLE_LIVE_SEARCH' => false,
	'ENABLE_LABEL' => true,
], $component);

$navigation = $arResult['NEXT_URL'] === null ? ''
	: '<a href="' . htmlspecialcharsbx($arResult['NEXT_URL']) . '">'
		. htmlspecialcharsbx(Loc::getMessage('CRM_LEGAL_REGISTRY_NEXT')) . '</a>';

if ($arResult['EXPORT'] !== null)
{
	$filterJson = json_encode((object)$arResult['EXPORT']['filters'], JSON_THROW_ON_ERROR | JSON_UNESCAPED_UNICODE
		| JSON_HEX_TAG | JSON_HEX_AMP | JSON_HEX_APOS | JSON_HEX_QUOT | JSON_INVALID_UTF8_SUBSTITUTE);
	$navigation = '<div>' . $navigation . '<span hidden data-crm-legal-registry-export-filters="'
		. htmlspecialcharsbx($filterJson) . '"></span></div>';
}

$APPLICATION->IncludeComponent('bitrix:main.ui.grid', '', [
	'GRID_ID' => $arResult['GRID_ID'],
	'COLUMNS' => $arResult['COLUMNS'],
	'ROWS' => $arResult['ROWS'],
	'TOTAL_ROWS_COUNT' => $arResult['TOTAL_COUNT'],
	'SHOW_TOTAL_COUNTER' => true,
	'SHOW_ROW_CHECKBOXES' => $arResult['EXPORT'] !== null,
	'SHOW_ROW_ACTIONS_MENU' => false,
	'SHOW_ACTION_PANEL' => false,
	'SHOW_GRID_SETTINGS_MENU' => false,
	'SHOW_PAGINATION' => $navigation !== '',
	'NAV_STRING' => $navigation,
	'SHOW_PAGESIZE' => false,
	'SHOW_SELECTED_COUNTER' => false,
	'ALLOW_SORT' => false,
	'ALLOW_COLUMNS_SORT' => false,
	'ALLOW_COLUMNS_RESIZE' => true,
	'STUB' => $arResult['ROWS'] === []
		? ['title' => htmlspecialcharsbx(Loc::getMessage('CRM_LEGAL_REGISTRY_EMPTY'))] : null,
	'AJAX_MODE' => 'Y',
	'AJAX_OPTION_JUMP' => 'N',
	'AJAX_OPTION_HISTORY' => 'N',
], $component);

\Bitrix\Main\UI\Extension::load('crm.legal-document');
$gridIdJson = json_encode($arResult['GRID_ID'], JSON_THROW_ON_ERROR | JSON_UNESCAPED_UNICODE
	| JSON_HEX_TAG | JSON_HEX_AMP | JSON_HEX_APOS | JSON_HEX_QUOT | JSON_INVALID_UTF8_SUBSTITUTE);
?>
<script>
BX.ready(function() {
	if (BX.Crm && BX.Crm.LegalDocument) {
		BX.Crm.LegalDocument.initRegistryAccessibility(<?= $gridIdJson ?>);
	}
});
</script>
<?php

if ($arResult['EXPORT'] !== null)
{
	$exportJson = json_encode($arResult['EXPORT'], JSON_THROW_ON_ERROR | JSON_UNESCAPED_UNICODE
		| JSON_HEX_TAG | JSON_HEX_AMP | JSON_HEX_APOS | JSON_HEX_QUOT | JSON_INVALID_UTF8_SUBSTITUTE);
	?>
	<script>
	BX.ready(function() {
		const options = <?= $exportJson ?>;
		const trigger = document.getElementById(options.triggerId);
		if (trigger && BX.Crm && BX.Crm.LegalDocument) {
			BX.Crm.LegalDocument.mountRegistryExport(trigger, options);
		}
	});
	</script>
	<?php
}
