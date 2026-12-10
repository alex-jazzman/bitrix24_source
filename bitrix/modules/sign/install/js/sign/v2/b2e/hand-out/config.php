<?php
if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
    die();
}

return [
    'js' => './dist/hand-out.bundle.js',
    'css' => './dist/hand-out.bundle.css',
    'rel' => [
		'main.core',
		'sign.v2.api',
		'ui.a11y',
		'ui.buttons',
		'ui.entity-selector',
		'ui.notification',
		'ui.system.alert',
		'ui.system.alert.vue',
		'ui.system.checkbox',
		'ui.system.checkbox.vue',
		'ui.system.chip.vue',
		'ui.system.dialog',
		'ui.system.typography.vue',
		'ui.vue3',
		'ui.vue3.components.button',
		'ui.vue3.mixins.loc-mixin',
		'ui.vue3.pinia',
	],
    'skip_core' => false,
];
