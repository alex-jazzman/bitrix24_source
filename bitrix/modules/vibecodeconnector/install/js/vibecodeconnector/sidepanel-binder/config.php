<?php

if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
	die();
}

use Bitrix\Main\DI\ServiceLocator;
use Bitrix\Main\Loader;
use Bitrix\Main\Engine\CurrentUser;
use Bitrix\Vibecodeconnector\Internal\Service\AiLimits\AiLimitsAvailability;
use Bitrix\Vibecodeconnector\Public\Service\AvailabilityService;
use Bitrix\Vibecodeconnector\Public\Service\EmbedScreenAvailability;
use Bitrix\Vibecodeconnector\Internal\Service\Catalog\OpenApp\OpenAppSettings;
use Bitrix\Vibecodeconnector\Internal\Service\Catalog\Preview\BlackholeAppLinkDetector;

$moduleLoaded = Loader::includeModule('vibecodeconnector');
$serviceLocator = ServiceLocator::getInstance();
$userId = (int)CurrentUser::get()->getId();
$catalogAvailable = $moduleLoaded
	&& $serviceLocator->get(AvailabilityService::class)->isAvailableForUser($userId);
$openAppInIframe = $catalogAvailable && $serviceLocator->get(OpenAppSettings::class)->isOpenInIframeEnabled();

return [
	'js' => './dist/sidepanel-binder.bundle.js',
	'css' => './dist/sidepanel-binder.bundle.css',
	'rel' => [
		'main.core',
		'main.sidepanel',
	],
	'settings' => [
		'openAppInIframe' => $openAppInIframe,
		'personalAiLimitsEnabled' => $moduleLoaded && $userId > 0 && AiLimitsAvailability::isEnabled('personal', $userId),
		'companyAiLimitsEnabled' => $moduleLoaded && $userId > 0 && AiLimitsAvailability::isEnabled('company', $userId),
		'coworkAdminLinkEnabled' => $moduleLoaded
			&& $userId > 0
			&& (new EmbedScreenAvailability())->isCoworkAdminAvailable($userId),
		'blackholeDomains' => $openAppInIframe
			? $serviceLocator->get(BlackholeAppLinkDetector::class)->getServerBaseDomains()
			: [],
	],
	'skip_core' => false,
];
