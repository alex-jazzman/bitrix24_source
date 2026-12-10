<?php
if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
    die();
}

return [
    'js' => './dist/table-access-popup.bundle.js',
    'css' => './dist/table-access-popup.bundle.css',
    'rel' => [
		'main.core',
		'main.popup',
		'ui.a11y',
		'ui.entity-selector',
		'ui.icon-set.api.core',
		'ui.icon-set.api.vue',
		'ui.icon-set.outline',
		'ui.notification',
		'ui.system.alert',
		'ui.system.alert.vue',
		'ui.system.checkbox',
		'ui.system.checkbox.vue',
		'ui.system.skeleton.vue',
		'ui.vue3',
		'ui.vue3.components.button',
		'ui.vue3.vuex',
	],
    'skip_core' => false,
];
