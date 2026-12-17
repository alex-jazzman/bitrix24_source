<?php

use Bitrix\Main\Page\Asset;
use Bitrix\Main\UI\Extension;
use Bitrix\Main\Web\Json;

if (!defined("B_PROLOG_INCLUDED") || B_PROLOG_INCLUDED !== true)
{
	die();
}

global $APPLICATION;

$asset = Asset::getInstance();
$asset->addString('<meta name="viewport" content="width=device-width, user-scalable=no, initial-scale=1.0, maximum-scale=1.0, minimum-scale=1.0">');
$webShared = $arResult['WEB_SHARED'] ?? null;
$APPLICATION->SetPageProperty('BodyClass', 'annual-summary-public-page');
Extension::load(['intranet.notify-banner.annual-summary']);
$APPLICATION->SetTitle(htmlspecialcharsbx($arResult['FEATURE_TITLE']));

Asset::getInstance()->addString(
	'<meta property="og:title" content="' . htmlspecialcharsbx($arResult['FEATURE_TITLE']) . '" />',
);
Asset::getInstance()->addString(
	'<meta property="og:description" content="' . htmlspecialcharsbx($arResult['FEATURE_DESCRIPTION']) . '" />',
);
Asset::getInstance()->addString(
	'<meta property="og:type" content="website" />',
);
Asset::getInstance()->addString(
	'<meta property="og:site_name" content="'
	. htmlspecialcharsbx($arResult['SITE_NAME']) . '" />',
);
Asset::getInstance()->addString(
	'<meta property="og:url" content="' . htmlspecialcharsbx(($_SERVER['REQUEST_SCHEME'] ?? 'https') . '://'
		. ($_SERVER['SERVER_NAME'] ?? '') . ($_SERVER['REQUEST_URI'] ?? '')) . '" />',
);
// PNG is intentional: external Open Graph consumers do not reliably support WebP.
Asset::getInstance()->addString(
	'<meta property="og:image" content="' . htmlspecialcharsbx(($_SERVER['REQUEST_SCHEME'] ?? 'https') . '://'
		. ($_SERVER['SERVER_NAME'] ?? '') . '/bitrix/images/intranet/annual-summary/rich.png?v=20261120') . '" />',
);
?>

<div id="annual-summary-public"></div>
<script>
	BX.ready(() => {
		BX.Intranet.NotifyBanner.PublicCard.show(
			document.getElementById('annual-summary-public'),
			<?= Json::encode($webShared, JSON_HEX_TAG | JSON_HEX_AMP | JSON_HEX_APOS | JSON_HEX_QUOT) ?>
		);
	});
</script>
