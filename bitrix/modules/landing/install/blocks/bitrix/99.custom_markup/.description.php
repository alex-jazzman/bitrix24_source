<?php
if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
	die();
}

use \Bitrix\Main\Localization\Loc;

return array(
	'block' => array(
		'name' => Loc::getMessage('LANDING_BLOCK_99_CUSTOM_MARKUP_NAME'),
		'section' => 'other',
		'system' => true,
		'subtype' => 'customcode',
		'subtype_params' => array(
			'mode' => 'fullpage',
		),
		'version' => '26.0.0',
	),
);
