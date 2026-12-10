<?php

if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
	die();
}

/** @var SignStartComponent $component */
/** @var array $arParams */
/** @var CMain $APPLICATION */

$component->setMenuIndex('sign_b2e_kanban');

$APPLICATION->IncludeComponent(
	'bitrix:ui.sidepanel.wrapper',
	'',
	[
		'POPUP_COMPONENT_NAME' => 'bitrix:sign.hand-out.result',
		'POPUP_COMPONENT_PARAMS' => [
			'OPERATION_ID' => (int)$arParams['VAR_OPERATION_ID'],
			'GRID_ID' => 'SIGN_HAND_OUT_RESULT_GRID',
		],
		'USE_UI_TOOLBAR' => 'Y',
		'USE_BACKGROUND_CONTENT' => false,
	],
	$this->getComponent(),
);
