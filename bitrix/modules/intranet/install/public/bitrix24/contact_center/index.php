<?php
require_once($_SERVER['DOCUMENT_ROOT'].'/bitrix/modules/main/include/prolog_before.php');

// With the new contact center on, the old section leads to it whoever the new one lets in
if (
	\Bitrix\Main\Loader::includeModule('contactcenter')
	&& class_exists(\Bitrix\ContactCenter\Public\Navigation\OldSectionRedirectFacade::class)
)
{
	$newSectionUrl = (new \Bitrix\ContactCenter\Public\Navigation\OldSectionRedirectFacade())->getTarget(
		(int)$USER->GetID(),
		\Bitrix\Main\Context::getCurrent()->getRequest()->getQueryList()->toArray(),
	);
	if ($newSectionUrl !== null)
	{
		LocalRedirect($newSectionUrl);
	}
}

require_once($_SERVER['DOCUMENT_ROOT'].'/bitrix/modules/main/include/prolog_after.php');

IncludeModuleLangFile($_SERVER['DOCUMENT_ROOT'].'/bitrix/modules/intranet/public_bitrix24/contact_center/index.php');
$APPLICATION->SetTitle(\Bitrix\Main\Localization\Loc::getMessage('TITLE'));

$APPLICATION->IncludeComponent(
	'bitrix:intranet.contact_center.menu.top',
	'',
	[
		'COMPONENT_BASE_DIR' => '/contact_center/',
		'SECTION_ACTIVE' => 'contact_center'
	],
	false
);

$APPLICATION->IncludeComponent(
	'bitrix:ui.sidepanel.wrapper',
	'',
	[
		'POPUP_COMPONENT_NAME' => 'bitrix:intranet.contact_center.list',
		"USE_PADDING" => false,
		'USE_UI_TOOLBAR' => 'Y',
	]
);

require($_SERVER['DOCUMENT_ROOT'].'/bitrix/footer.php');
