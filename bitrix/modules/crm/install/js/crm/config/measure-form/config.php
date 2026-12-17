<?php
if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
    die();
}

return [
    'js' => './dist/measure-form.bundle.js',
    'css' => './dist/measure-form.bundle.css',
    'rel' => [
		'main.core',
		'main.core.events',
		'main.sidepanel',
		'ui.design-tokens',
		'ui.design-tokens.air',
		'ui.system.alert',
		'ui.system.checkbox',
		'ui.system.input.vue',
		'ui.system.typography.vue',
		'ui.vue3',
		'ui.vue3.components.button',
	],
    'skip_core' => false,
];
