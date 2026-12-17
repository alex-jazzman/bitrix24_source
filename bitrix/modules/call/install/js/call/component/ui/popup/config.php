<?php
if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
	die();
}

return [
	'js' => 'dist/popup.bundle.js',
	'rel' => [
		'main.core',
		'ui.vue3',
		'ui.vue3.components.popup',
	],
	'skip_core' => false,
];
