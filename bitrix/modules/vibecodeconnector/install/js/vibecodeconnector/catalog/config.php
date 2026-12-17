<?php

if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
	die();
}

use Bitrix\Main\Config\Feature;
use Bitrix\Main\Engine\CurrentUser;
use Bitrix\Main\Loader;
use Bitrix\Vibecodeconnector\Internal\Config\Feature\CatalogTabCounters;
use Bitrix\Vibecodeconnector\Internal\Service\Catalog\Item\CatalogItemSettings;
use Bitrix\Vibecodeconnector\Internal\Service\Embed\EmbedCreateSettings;
use Bitrix\Vibecodeconnector\Internal\Service\Endpoint\VibecodeUrlProvider;
use Bitrix\Vibecodeconnector\Internal\Service\Vibecode\VibecodeBrandResolver;

$createInIframe = false;
$itemClickOpensChat = false;
$tabCounters = false;
$vibecodeUrl = null;
$dashboardUrl = null;
$marketUrl = null;
$isMarketplaceName = false;
$catalogBrand = 'bitrix24';
$brandName = '';
if (Loader::includeModule('vibecodeconnector'))
{
	$resolvedBrand = (new VibecodeBrandResolver())->resolve();
	$catalogBrand = $resolvedBrand->value;
	$brandName = $resolvedBrand->getDisplayName();
	$itemClickOpensChat = (new CatalogItemSettings())->isClickOpensChatEnabled();
	$tabCounters = Feature::isEnabled(CatalogTabCounters::class);
	$urlProvider = new VibecodeUrlProvider();
	$vibecodeUrl = $urlProvider->getEndpointUrl();

	$userId = (int)CurrentUser::get()->getId();
	$dashboardUrl = $urlProvider->getDashboardUrl($userId);
	if ($userId > 0)
	{
		$createInIframe = (new EmbedCreateSettings())->isEnabled();
	}
}
if (Loader::includeModule('intranet'))
{
	$marketUrl = \Bitrix\Intranet\Binding\Marketplace::getMainDirectory();
	$isMarketplaceName = class_exists(\Bitrix\Intranet\Integration\Market\Label::class)
		&& \Bitrix\Intranet\Integration\Market\Label::isRenamedMarket();
}

$settings = [
	'createInIframe' => $createInIframe,
	'itemClickOpensChat' => $itemClickOpensChat,
	'tabCounters' => $tabCounters,
	'vibecodeUrl' => $vibecodeUrl,
	'dashboardUrl' => $dashboardUrl,
	'marketUrl' => $marketUrl,
	'isMarketplaceName' => $isMarketplaceName,
	'catalogBrand' => $catalogBrand,
	'brandName' => $brandName,
];

return [
	'js' => './dist/catalog.bundle.js',
	'css' => './dist/catalog.bundle.css',
	'rel' => [
		'clipboard',
		'im.public',
		'main.core',
		'main.core.events',
		'main.popup',
		'main.sidepanel',
		'ui.analytics',
		'ui.buttons',
		'ui.cnt',
		'ui.date-picker',
		'ui.dialogs.messagebox',
		'ui.entity-selector',
		'ui.icon-set.api.core',
		'ui.icon-set.outline',
		'ui.icon-set.solid',
		'ui.notification',
		'ui.switcher',
		'ui.system.chip',
		'ui.system.dialog',
		'ui.system.input',
		'ui.system.menu',
		'ui.system.skeleton',
		'ui.system.typography',
		'vibecodeconnector.app-creation',
		'vibecodeconnector.catalog-analytics',
		'vibecodeconnector.open-app',
		'vibecodeconnector.open-platform',
	],
	'skip_core' => false,
	'settings' => $settings,
];
