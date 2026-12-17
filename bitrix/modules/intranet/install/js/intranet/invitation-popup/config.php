<?php

use Bitrix\Intranet\Internal\Config\Feature\InvitationPopup;
use Bitrix\Main\Config\Feature;

if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
	die();
}

return [
	'css' => 'dist/invitation-popup.bundle.css',
	'js' => 'dist/invitation-popup.bundle.js',
	'rel' => [
		'main.core',
		'main.core.events',
		'main.popup',
		'ui.icon-set.api.core',
		'ui.icon-set.outline',
		'ui.system.skeleton',
	],
	'skip_core' => false,
	'settings' => [
		'enabled' => Feature::isEnabled(InvitationPopup::class),
	],
];
