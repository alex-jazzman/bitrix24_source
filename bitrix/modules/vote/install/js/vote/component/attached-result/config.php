<?php
if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
	die();
}

return [
	'css' => 'dist/attached-result.bundle.css',
	'js' => 'dist/attached-result.bundle.js',
	'rel' => [
		'main.core',
		'ui.icon-set.animated',
		'ui.icon-set.api.vue',
		'ui.icon-set.main',
		'ui.vue3',
		'ui.vue3.components.popup',
	],
	'skip_core' => false,
];
