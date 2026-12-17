<?php
if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
	die();
}

return [
	'js' => 'dist/resource-creation-wizard.bundle.js',
	'rel' => [
		'booking.const',
		'booking.core',
		'booking.lib.timezone',
		'main.core',
		'ui.vue3',
		'ui.vue3.vuex',
	],
	'skip_core' => false,
];
