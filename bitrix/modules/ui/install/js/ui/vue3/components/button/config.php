<?php
if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
	die();
}

return [
	'css' => 'dist/button.bundle.css',
	'js' => 'dist/button.bundle.js',
	'namespace' => 'BX.Vue3.Components',
	'rel' => [
		'main.core',
		'ui.buttons',
		'ui.icon-set.api.core',
		'ui.vue3',
	],
	'skip_core' => false,
];
