<?php

use Bitrix\Intranet\Public\Service\AnnualSummary\AdminAccess;
use Bitrix\Main\Loader;
use Bitrix\Main\Localization\Loc;

if (!Loader::includeModule('intranet') || !(new AdminAccess())->isAllowed())
{
	return [];
}

Loc::loadMessages(__FILE__);

return [
	'parent_menu' => 'global_menu_services',
	'section' => 'intranet',
	'sort' => 100,
	'text' => Loc::getMessage('INTRANET_AS_ADMIN_MENU_TITLE'),
	'title' => Loc::getMessage('INTRANET_AS_ADMIN_MENU_TITLE'),
	'url' => 'intranet_annual_summary.php?lang=' . LANGUAGE_ID,
	'items_id' => 'intranet_annual_summary',
];
