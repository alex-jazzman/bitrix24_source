<?php

declare(strict_types=1);

if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true || !isset($arResult['HISTORY']))
{
	return;
}

\Bitrix\Main\UI\Extension::load('crm.legal-document');
$mountId = 'crm-legal-usage-' . bin2hex(random_bytes(6));
$bootstrap = ['mountId' => $mountId, 'history' => $arResult['HISTORY'],
	'cardUrl' => $arResult['CARD_URL'], 'nextCursor' => $arResult['NEXT_CURSOR'] ?? null];
$json = json_encode($bootstrap, JSON_THROW_ON_ERROR | JSON_UNESCAPED_UNICODE
	| JSON_HEX_TAG | JSON_HEX_AMP | JSON_HEX_APOS | JSON_HEX_QUOT | JSON_INVALID_UTF8_SUBSTITUTE);
?>
<div id="<?= htmlspecialcharsbx($mountId) ?>"></div>
<script>
BX.ready(function() {
	const bootstrap = <?= $json ?>;
	const container = document.getElementById(bootstrap.mountId);
	if (!container || !BX.Crm || !BX.Crm.LegalDocument) { return; }
	BX.Crm.LegalDocument.mountUsage(container, {
		items: bootstrap.history,
		cardUrl: bootstrap.cardUrl,
		nextCursor: bootstrap.nextCursor,
		onNextPage: function() {
			if (!Number.isSafeInteger(bootstrap.nextCursor) || bootstrap.nextCursor <= 0) { return; }
			const url = new URL(window.location.href);
			url.searchParams.set('cursor', String(bootstrap.nextCursor));
			window.location.assign(url.toString());
		},
	});
});
</script>
