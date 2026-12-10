<?php
if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
	die();
}

return [
	'js' => './dist/multidialog-error.bundle.js',
	'css' => './dist/multidialog-error.bundle.css',
	'rel' => [
		'main.polyfill.core',
		'im.v2.component.message.base',
		'im.v2.component.message.elements',
		'imopenlines.v2.provider.service',
		'ui.vue3',
		'ui.vue3.components.button',
	],
	'skip_core' => true,
];
