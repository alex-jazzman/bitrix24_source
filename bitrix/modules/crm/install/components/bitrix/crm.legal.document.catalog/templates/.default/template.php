<?php

declare(strict_types=1);

if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true || empty($arResult['CAN_READ']))
{
	return;
}

\Bitrix\Main\UI\Extension::load('crm.legal-document');
$mountId = 'crm-legal-catalog-' . bin2hex(random_bytes(6));
$bootstrap = [
	'mountId' => $mountId,
	'cardUrl' => $arResult['CARD_URL'],
	'export' => $arResult['EXPORT'] ?? null,
	'actions' => [
		'get' => 'crm.v2.LegalRegistry.Catalog.get',
		'schema' => 'crm.v2.LegalRegistry.Catalog.schema',
		'save' => 'crm.v2.LegalRegistry.Catalog.save',
		'list' => 'crm.v2.LegalRegistry.Catalog.list',
	],
];
$json = json_encode($bootstrap, JSON_THROW_ON_ERROR | JSON_UNESCAPED_UNICODE
	| JSON_HEX_TAG | JSON_HEX_AMP | JSON_HEX_APOS | JSON_HEX_QUOT | JSON_INVALID_UTF8_SUBSTITUTE);
?>
<div id="<?= htmlspecialcharsbx($mountId) ?>"></div>
<script>
BX.ready(function() {
	const bootstrap = <?= $json ?>;
	const container = document.getElementById(bootstrap.mountId);
	if (!container || !BX.Crm || !BX.Crm.LegalDocument) { return; }
	const exportTrigger = bootstrap.export && document.getElementById(bootstrap.export.triggerId);
	BX.Crm.LegalDocument.mountCatalog(container, {
		actions: bootstrap.actions,
		export: exportTrigger ? { trigger: exportTrigger, fields: bootstrap.export.fields } : undefined,
		openCard: function(options) {
			const url = new URL(bootstrap.cardUrl, window.location.origin);
			if (options && options.documentId) { url.searchParams.set('documentId', options.documentId); }
			if (options && options.versionId) { url.searchParams.set('versionId', options.versionId); }
			const slider = BX.SidePanel && BX.SidePanel.Instance;
			if (slider) { slider.open(url.toString(), { cacheable: false }); }
			else { window.location.assign(url.toString()); }
		},
	});
});
</script>
