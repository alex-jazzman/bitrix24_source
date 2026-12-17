<?php
if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
	die();
}

return [
	'js' => 'dist/menu.bundle.js',
	'namespace' => 'BX.UI.Vue3.Components',
	'rel' => [
		'main.polyfill.core',
		'ui.system.menu.vue',
	],
	'skip_core' => true,
];
