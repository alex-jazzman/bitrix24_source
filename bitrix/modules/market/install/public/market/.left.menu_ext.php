<?php

use Bitrix\Intranet\Binding\Marketplace;
use Bitrix\Main\Loader;
use Bitrix\Main\ModuleManager;
use Bitrix\Market\Infrastructure\Menu\MenuApplicationAdapter;

if(!defined("B_PROLOG_INCLUDED") || B_PROLOG_INCLUDED !== true) {
	die();
}

IncludeModuleLangFile($_SERVER["DOCUMENT_ROOT"]."/bitrix/modules/market/install/public/market/.left.menu_ext.php");

$arMenu = [];

$extranetSite = (
	Loader::includeModule('extranet')
	&& \CExtranet::isExtranetSite(SITE_ID)
);

$marketDir = Marketplace::getMainDirectory();
if (mb_substr($marketDir, 0, 1) == '/') {
	$marketDir = mb_substr($marketDir, 1);
}

if(
	!$extranetSite
	&& (
		SITE_TEMPLATE_ID == 'bitrix24'
		|| ModuleManager::isModuleInstalled('bitrix24')
	)
) {
	$arMenu[] = [
		GetMessage("MENU_MARKET_ALL"),
		SITE_DIR . $marketDir,
		[],
		["menu_item_id" => "menu_market"],
		""
	];
}

if(
	!$extranetSite
	&& CModule::IncludeModule("rest")
)
{
	if (CRestUtil::isAdmin())
	{
		$arMenu[] = [
			GetMessage("MENU_MARKET_INSTALLED"),
			SITE_DIR . $marketDir . "installed/",
			[],
			["menu_item_id" => "menu_market_installed"],
			""
		];
	}

	global $USER;
	$arMenuApps = (new MenuApplicationAdapter())->getLeftMenuItems((int)$USER->GetID());

	if ($USER->IsAuthorized())
	{
		$urlDevOps = \Bitrix\Rest\Url\DevOps::getInstance()->getIndexUrl();
		$arMenu[] = [
			GetMessage("REST_MENU_MARKET_DEVOPS"),
			$urlDevOps,
			[],
			[
				"menu_item_id" => "menu_marketplace_hook"
			],
			"",
		];
	}

	$arMenu = array_merge($arMenu, $arMenuApps);
}


$aMenuLinks = array_merge($arMenu, $aMenuLinks);
