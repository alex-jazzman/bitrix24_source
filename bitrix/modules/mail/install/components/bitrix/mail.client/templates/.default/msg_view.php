<?php
if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true) die();

/** @var \CMain $APPLICATION */
/** @var array $arResult */

$wrapperParams = [
	'POPUP_COMPONENT_NAME' => 'bitrix:mail.client.message.view',
	'POPUP_COMPONENT_PARAMS' => $arResult,
	'USE_PADDING' => false,
	'PLAIN_VIEW' => false,
	'PAGE_MODE' => false,
	'PAGE_MODE_OFF_BACK_URL' => '/mail/',
];

if (\Bitrix\Mail\Helper\Config\Feature::isReadRedesignAvailable())
{
	$wrapperParams['POPUP_COMPONENT_TEMPLATE_NAME'] = 'read';
	$wrapperParams['HIDE_TOOLBAR'] = true;
	$wrapperParams['PLAIN_VIEW'] = true;
	// the reading form shows the whole thread at once: the largest page the component allows covers it
	$wrapperParams['POPUP_COMPONENT_PARAMS']['PAGE_SIZE'] = 100;
}
else
{
	$wrapperParams['POPUP_COMPONENT_TEMPLATE_NAME'] = '';
	$wrapperParams['USE_UI_TOOLBAR'] = 'Y';
}

$APPLICATION->IncludeComponent(
	'bitrix:ui.sidepanel.wrapper',
	'',
	$wrapperParams,
);
