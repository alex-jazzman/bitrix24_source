<?php

require($_SERVER['DOCUMENT_ROOT'] . '/bitrix/header.php');

if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
	die();
}

/** @var CMain $APPLICATION */
/** @var CUser $USER */

global $APPLICATION, $USER;

$userId = (int)($USER?->GetID() ?? 0);

$isPageAvailable =
	$userId > 0
	&& \Bitrix\Main\Loader::includeModule('stafftrack')
	&& class_exists(\Bitrix\StaffTrack\Public\Provider\Delivery\DeliveriesAvailabilityProvider::class)
	&& (new \Bitrix\StaffTrack\Public\Provider\Delivery\DeliveriesAvailabilityProvider())->isAvailable($userId)
;

if (!$isPageAvailable)
{
	$firstPagePath = '';
	if (\Bitrix\Main\Loader::includeModule('intranet'))
	{
		$firstPageLink = \Bitrix\Intranet\Portal\FirstPage::getInstance()->getLink();
		$firstPagePath = (new \Bitrix\Main\Web\Uri($firstPageLink))->getPath();
	}

	if (!str_starts_with($firstPagePath, '/'))
	{
		$firstPagePath = SITE_DIR . $firstPagePath;
	}

	if (stripos($firstPagePath . '/', SITE_DIR . 'stafftrack/deliveries/') === 0)
	{
		LocalRedirect(SITE_DIR . (
			\CBXFeatures::IsFeatureEnabled('WebMessenger') && \Bitrix\Main\ModuleManager::isModuleInstalled('im')
				? 'online/'
				: 'stream/'
		));
	}

	LocalRedirect(SITE_DIR);
}

$APPLICATION->IncludeComponent(
	'bitrix:ui.sidepanel.wrapper',
	'',
	[
		'POPUP_COMPONENT_NAME' => 'bitrix:stafftrack.deliveries',
		'POPUP_COMPONENT_TEMPLATE_NAME' => '.default',
		'POPUP_COMPONENT_PARAMS' => [],
		'USE_UI_TOOLBAR' => 'Y',
	]
);

require($_SERVER['DOCUMENT_ROOT'] . '/bitrix/footer.php');
