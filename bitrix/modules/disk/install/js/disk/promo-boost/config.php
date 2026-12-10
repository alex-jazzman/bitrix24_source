<?php

if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
	die();
}

use Bitrix\Disk\Document\Vibeoffice\Feature;
use Bitrix\Disk\Integration\Baas\BaasAvailableServices;
use Bitrix\Disk\Integration\Baas\BaasSessionBoostService;
use Bitrix\Intranet\Util;
use Bitrix\Main\Engine\CurrentUser;
use Bitrix\Main\Loader;


$userId = (int)CurrentUser::get()->getId();

return [
	'css' => 'dist/promo-boost.bundle.css',
	'js' => 'dist/promo-boost.bundle.js',
	'rel' => [
		'ui.design-tokens',
		'ui.buttons',
		'ui.icon-set.api.core',
		'ui.icon-set.solid',
		'disk.onlyoffice-session-restrictions',
		'main.core',
	],
	'skip_core' => false,
	'settings' => [
		'canDisplay' => Loader::includeModule('intranet') && Util::isIntranetUser($userId),
		'sessionBoostServiceCode' => BaasSessionBoostService::SERVICE_CODE,
		'availableServices' => Feature::servesPortalEditing() ? [] : array_keys(BaasAvailableServices::get()),
	]
];
