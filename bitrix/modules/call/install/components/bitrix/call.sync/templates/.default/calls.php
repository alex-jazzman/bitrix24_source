<?php
if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
	die();
}

/** @var array $arResult */
/** @var array $arParams */
/** @var CBitrixComponentTemplate $this */
/** @global CMain $APPLICATION */

global $APPLICATION;

$bodyClass = $APPLICATION->GetPageProperty('BodyClass');
$APPLICATION->SetPageProperty(
	'BodyClass',
	($bodyClass ? $bodyClass . ' ' : '') . 'no-background no-page-header no-footer-endless no-all-paddings',
);

\Bitrix\Main\UI\Extension::load('call.application.sync-calls-page');

// The illustration is a CSS background of a node the Vue application creates, so its download would
// otherwise start only after the whole chain mounts.
// The paths repeat the dist layout of the call.component.view.sync-calls-page extension: once the built
// file is renamed or moved, getLocalPath() stops finding it and the preload disappears without any error.
$illustrationDir = 'js/call/component/view/sync-calls-page/dist/images/css/images/';
$illustrationSrc = getLocalPath($illustrationDir . 'promo-illustration.webp');
$illustrationSrc2x = getLocalPath($illustrationDir . 'promo-illustration@2x.webp');
if ($illustrationSrc && $illustrationSrc2x)
{
	// No href on purpose: a browser without imagesrcset support would take it instead of the density
	// it needs and download the picture twice.
	\Bitrix\Main\Page\Asset::getInstance()->addString(
		'<link rel="preload" as="image" imagesrcset="'
			. htmlspecialcharsbx($illustrationSrc) . ' 1x, '
			. htmlspecialcharsbx($illustrationSrc2x) . ' 2x">',
		true,
		\Bitrix\Main\Page\AssetLocation::BEFORE_CSS,
	);
}

$applicationProps = [
	'pageTitle' => $arResult['PAGE_TITLE'] ?? '',
	'copilotName' => $arResult['COPILOT_NAME'] ?? '',
	'phoneSettings' => $arResult['PHONE_SETTINGS'] ?? null,
	'isGuest' => (bool)($arResult['IS_GUEST'] ?? false),
];
?>
<div class="call-sync-calls-page" id="call-sync-calls-page" data-testid="call-sync-calls-page"></div>
<script>
	BX.ready(function()
	{
		// the extension chain may not arrive: leave the container empty instead of throwing
		if (!BX.Call || !BX.Call.Application || !BX.Call.Application.SyncCallsPage)
		{
			return;
		}

		BX.Call.Application.SyncCallsPage.mount(
			document.getElementById('call-sync-calls-page'),
			<?= \Bitrix\Main\Web\Json::encode($applicationProps) ?>
		);
	});
</script>
