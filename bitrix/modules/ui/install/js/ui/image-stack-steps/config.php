<?php

if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
	die();
}

return [
	'css' => 'dist/image-stack-steps.bundle.css',
	'js' => 'dist/image-stack-steps.bundle.js',
	'rel' => [
		'main.core',
		'main.core.events',
		'main.date',
		'ui.design-tokens',
		'ui.icon-set.api.vue',
		'ui.tooltip',
		'ui.vue3',
	],
	'skip_core' => false,
];
