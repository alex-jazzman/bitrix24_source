<?php

if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
	die();
}

\Bitrix\Main\UI\Extension::load('crm.old-entity-view.invoice-export');

$options = [
	'canExport' => $arResult['canExport'],
	'exportableCount' => $arResult['exportableCount'],
	'processParams' => $arResult['processParams'],
	'helpdeskCode' => $arResult['helpdeskCode'],
	'smartInvoiceUrl' => $arResult['smartInvoiceUrl'],
];
?>
<div id="crm-old-invoice-export-root"></div>
<script>
	BX.ready(() => {
		const container = document.getElementById('crm-old-invoice-export-root');
		if (container)
		{
			new BX.Crm.OldEntityView.InvoiceExport({
				...<?= CUtil::PhpToJSObject($options) ?>,
				container,
			}).render();
		}
	});
</script>
