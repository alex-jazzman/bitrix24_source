<?php
if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
	die();
}

$arComponentParameters = [
	'GROUPS' => [
	],
	'PARAMETERS' => [
		'CACHE_TIME'  => ['DEFAULT' => 20],
		'CACHE_FOR_ADMIN' => [
			'PARENT' => 'ADDITIONAL_SETTINGS',
			'NAME' => GetMessage('C_STAT_CACHE_FOR_ADMIN'),
			'TYPE' => 'CHECKBOX',
			'DEFAULT' => 'N',
		],
	],
];
