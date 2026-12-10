<?php
if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
	die();
}

return [
	'css' => 'dist/check-in-promo.bundle.css',
	'js' => 'dist/check-in-promo.bundle.js',
	'rel' => [
		'im.v2.component.elements.popup',
		'im.v2.const',
		'main.core',
		'spotlight',
		'ui.a11y',
		'ui.vue3.components.button',
	],
	'skip_core' => false,
];
