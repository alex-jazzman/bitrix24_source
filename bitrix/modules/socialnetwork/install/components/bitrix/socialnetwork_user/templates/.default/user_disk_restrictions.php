<?php
if(!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED!==true) die();
/** @var array $arParams */
/** @var array $arResult */
/** @global CMain $APPLICATION */
/** @var CBitrixComponentTemplate $this */
/** @var CBitrixComponent $component */

$request = \Bitrix\Main\Application::getInstance()->getContext()->getRequest();

// The section is opened by a slider from the settings menu of the Disk, and a page of the personal
// Disk answers an iframe with a fragment without the kernel unless it is wrapped - the same way the
// list of files is wrapped in user_disk.php. The address stays open by itself.
//
// The shell is asked for bare - no toolbar, no white card around the whole of it and no padding of
// its own - so the rail and the section lie on the ground of the slider and the section itself
// spaces them. The title of the page still stands: the slider names the dialog by it.
if ($request->get('IFRAME') === 'Y' && $request->get('IFRAME_TYPE') === 'SIDE_SLIDER')
{
	$APPLICATION->IncludeComponent(
		"bitrix:ui.sidepanel.wrapper",
		"",
		array(
			'POPUP_COMPONENT_NAME' => "bitrix:disk.restrictions",
			'POPUP_COMPONENT_TEMPLATE_NAME' => "",
			'POPUP_COMPONENT_PARAMS' => array(),
			'POPUP_COMPONENT_PARENT' => $component,
			'PLAIN_VIEW' => true,
			'USE_PADDING' => false,
			'USE_BACKGROUND_CONTENT' => false,
		)
	);

	return;
}

$APPLICATION->IncludeComponent(
	"bitrix:disk.restrictions",
	"",
	array(),
	$component,
	array("HIDE_ICONS" => "Y")
);
