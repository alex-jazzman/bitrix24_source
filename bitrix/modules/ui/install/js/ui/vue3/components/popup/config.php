<?php
if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
	die();
}

return [
	'css' => 'dist/popup.bundle.css',
	'js' => 'dist/popup.bundle.js',
	'namespace' => 'BX.UI.Vue3.Components',
	'rel' => [
		'main.core',
		'main.popup',
		'ui.vue3',
	],
	'skip_core' => false,
];
