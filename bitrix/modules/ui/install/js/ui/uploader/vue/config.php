<?php

if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
	die();
}

return [
	'js' => 'dist/ui.uploader.vue.bundle.js',
	'namespace' => 'BX.UI.Uploader',
	'rel' => [
		'main.core',
		'main.core.events',
		'ui.uploader.core',
		'ui.vue3',
	],
	'skip_core' => false,
];
