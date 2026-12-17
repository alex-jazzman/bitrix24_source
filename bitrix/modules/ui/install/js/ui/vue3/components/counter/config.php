<?php
if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
	die();
}

return [
	'js' => 'dist/counter.bundle.js',
	'namespace' => 'BX.UI.Vue3.Components',
	'rel' => [
		'main.polyfill.core',
		'ui.cnt',
		'ui.vue3',
	],
	'skip_core' => true,
];
