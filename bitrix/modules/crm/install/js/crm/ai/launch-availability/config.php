<?php
if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
    die();
}

use Bitrix\Crm\Feature\BitrixGptPermissions;
use Bitrix\Main\Config\Feature;

return [
    'js' => './dist/launch-availability.bundle.js',
    'css' => './dist/launch-availability.bundle.css',
    'rel' => [
		'main.core',
		'main.popup',
		'ui.hint',
	],
    'skip_core' => false,
    'settings' => [
        'isPermissionsEnabled' => Feature::isEnabled(BitrixGptPermissions::class),
    ],
];
