<?php

if(!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED!==true) die();

/** @var array $arParams */
/** @var array $arResult */
/** @global CMain $APPLICATION */
/** @global CUser $USER */
/** @global CDatabase $DB */
/** @var CBitrixComponentTemplate $this */
/** @var string $templateName */
/** @var string $templateFile */
/** @var string $templateFolder */
/** @var string $componentPath */
/** @var CDiskExternalLinkComponent $component */

$connecting = $arResult['VIBEOFFICE_CONNECTING'] ?? null;
$editorParams = match (true)
{
	isset($arResult['VIBEOFFICE_CLOSE_UNPROVEN']) => $arResult['VIBEOFFICE_CLOSE_UNPROVEN'],
	!empty($arResult['VIBEOFFICE_RETRY_EXPIRED']) => ['TEMPLATE' => 'cloud-error'],
	$connecting !== null => [
		'TEMPLATE' => 'connecting',
		'CONNECTING_DOWNLOAD_URL' => !empty($arResult['CAN_DOWNLOAD']) ? $arResult['LINK_TO_DOWNLOAD'] : '',
		'CONNECTING_FILE_NAME' => $connecting['FILE_NAME'],
	],
	default => [
		'EXTERNAL_LINK_MODE' => true,
		'TRUSTED_OPENING' => $component->getVibeofficeTrustedOpening(),
		'LINK_TO_DOWNLOAD' => $arResult['LINK_TO_DOWNLOAD'] ?? '',
		'DOWNLOAD_ALLOWED_BY_EXTERNAL_LINK' => (bool)($arResult['CAN_DOWNLOAD'] ?? false),
		'DOCUMENT_SESSION' => $arResult['DOCUMENT_SESSION'],
		'SHORT_LINK_OPENING' => $arResult['SHORT_LINK_OPENING'] ?? null,
		'SHORT_LINK_MODE' => $arResult['SHORT_LINK_MODE'] ?? null,
		'RESTRICTION_OUTCOME' => $arResult['RESTRICTION_OUTCOME'] ?? null,
	],
};

$APPLICATION->includeComponent(
	'bitrix:ui.sidepanel.wrapper',
	'',
	[
		'POPUP_COMPONENT_NAME' => 'bitrix:disk.file.editor-vibeoffice',
		'POPUP_COMPONENT_TEMPLATE_NAME' => '',
		'POPUP_COMPONENT_PARAMS' => $editorParams,
		'PLAIN_VIEW' => true,
		'IFRAME_MODE' => true,
		'PREVENT_LOADING_WITHOUT_IFRAME' => false,
		'USE_PADDING' => false,
	],
);
