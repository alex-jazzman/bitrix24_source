<?php
if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
	die();
}

return [
	'js' => './dist/vote-head.bundle.js',
	'css' => './dist/vote-head.bundle.css',
	'rel' => [
		'main.polyfill.core',
		'im.v2.component.elements.popup',
		'imopenlines.v2.provider.service',
		'ui.forms',
		'ui.icon-set.api.vue',
		'ui.vue3.components.button',
	],
	'skip_core' => true,
];
