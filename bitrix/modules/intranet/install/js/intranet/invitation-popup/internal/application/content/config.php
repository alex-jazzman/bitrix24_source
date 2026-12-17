<?php

if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
	die();
}

return [
	'css' => 'dist/invitation-popup-content.bundle.css',
	'js' => 'dist/invitation-popup-content.bundle.js',
	'rel' => [
		'humanresources.entity-selector',
		'intranet.department-control',
		'intranet.invitation-input',
		'intranet.invitation-mass-popup',
		'intranet.invitation-restore-popup',
		'intranet.invitation-success-popup',
		'main.core',
		'phone_number',
		'ui.analytics',
		'ui.buttons',
		'ui.buttons.icons',
		'ui.hint',
		'ui.icon-set.api.core',
		'ui.icon-set.outline',
		'ui.icon-set.solid',
		'ui.notification',
		'ui.system.alert',
		'ui.system.input',
		'ui.system.typography',
	],
	'skip_core' => false,
];
