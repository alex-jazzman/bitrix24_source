<?php
if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
    die();
}

return [
    'js' => './dist/data-grid.bundle.js',
    'css' => './dist/data-grid.bundle.css',
    'namespace' => 'BX.UI.DataGrid',
    'rel' => [
		'main.core',
		'main.core.events',
		'main.date',
		'main.popup',
		'ui.a11y',
		'ui.avatar',
		'ui.cnt',
		'ui.icon-set.api.core',
		'ui.icon-set.api.disk',
		'ui.icon-set.api.vue',
		'ui.icon-set.outline',
		'ui.notification',
		'ui.switcher',
		'ui.system.checkbox.vue',
		'ui.system.chip.vue',
		'ui.system.illustration.vue',
		'ui.system.input.vue',
		'ui.system.label',
		'ui.system.label.vue',
		'ui.system.menu.vue',
		'ui.system.skeleton.vue',
		'ui.system.tooltip',
		'ui.system.typography.vue',
		'ui.vue3',
		'ui.vue3.components.button',
		'ui.vue3.components.counter',
		'ui.vue3.components.popup',
		'ui.vue3.mixins.loc-mixin',
		'ui.vue3.pinia',
	],
    'skip_core' => false,
];
