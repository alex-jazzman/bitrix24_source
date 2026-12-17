<?php
if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
	die();
}

return [
	'css' => 'dist/remove-resource-type.bundle.css',
	'js' => 'dist/remove-resource-type.bundle.js',
	'rel' => [
		'booking.const',
		'booking.feature.resource-type',
		'booking.lib.store',
		'main.core',
		'main.popup',
		'ui.dialogs.messagebox',
		'ui.forms',
		'ui.notification',
		'ui.notification-manager',
		'ui.vue3',
	],
	'skip_core' => false,
];
