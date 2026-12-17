<?php
if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
	die();
}

return [
	'js' => 'dist/vue.bundle.js',
	'namespace' => 'BX.UI.System.Menu',
	'rel' => [
		'main.core',
		'ui.system.menu',
		'ui.vue3',
	],
	'skip_core' => false,
];
