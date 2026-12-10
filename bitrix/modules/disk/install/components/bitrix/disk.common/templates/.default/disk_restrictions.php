<?php
if(!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED!==true) die();
/** @var array $arParams */
/** @var array $arResult */
/** @global CMain $APPLICATION */
/** @var CBitrixComponentTemplate $this */
/** @var CBitrixComponent $component */

$request = \Bitrix\Main\Application::getInstance()->getContext()->getRequest();

// The section is opened by a slider from the settings menu, and a page of the Disk section answers
// an iframe with a fragment without the kernel unless it is wrapped: the wrapper is what brings the
// slider shell. The address stays open by itself, so the plain page is kept as it is.
//
// The shell is asked for bare - no toolbar, no white card around the whole of it and no padding of
// its own - so the rail and the section lie on the ground of the slider and the section itself
// spaces them. The title of the page still stands: the slider names the dialog by it. Nothing above
// the rail draws that name, so the rail carries the one title on the screen.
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

// The layout of the page draws the title of its own, out of the same one set for the section, so
// the rail is told to keep its title off the screen: the name would otherwise stand there twice.
$APPLICATION->IncludeComponent(
	"bitrix:disk.restrictions",
	"",
	array(
		'TITLE_DRAWN_BY_LAYOUT' => true,
	),
	$component,
	array("HIDE_ICONS" => "Y")
);
