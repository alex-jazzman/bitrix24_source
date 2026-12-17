<?php

if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true) die();

/** @var array $arParams */
/** @var array $arResult */
/** @global \CMain $APPLICATION */
/** @global \CUser $USER */
/** @var \CBitrixComponentTemplate $this */
/** @var string $templateName */
/** @var string $templateFile */
/** @var string $templateFolder */
/** @var string $componentPath */
/** @var \CMailClientMessageViewComponent $component */

$message = $arResult['MESSAGE'];

// the files arrive into a letter of the reading form, which lays them out in its own way
if (\Bitrix\Mail\Helper\Config\Feature::isReadRedesignAvailable())
{
	\Bitrix\Main\Localization\Loc::loadMessages(dirname(__DIR__) . '/read/__body.php');
	include dirname(__DIR__) . '/read/__files.php';
}
else
{
	include __DIR__ . '/__files.php';
}
