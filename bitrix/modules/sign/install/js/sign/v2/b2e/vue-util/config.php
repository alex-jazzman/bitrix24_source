<?php
if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
	die();
}

return [
	'css' => 'dist/vue-util.bundle.css',
	'js' => 'dist/vue-util.bundle.js',
	'rel' => [
		'main.core',
		'main.date',
		'main.loader',
		'sign.v2.b2e.sign-dropdown',
		'ui.date-picker',
		'ui.icon-set.api.vue',
		'ui.vue3.components.rich-menu',
	],
	'skip_core' => false,
];
