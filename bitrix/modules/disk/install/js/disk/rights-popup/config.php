<?php
if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
    die();
}

return [
    'js' => './dist/rights-popup.bundle.js',
    'css' => './dist/rights-popup.bundle.css',
    'rel' => [
		'disk.rights-access-codes',
		'main.core',
		'main.popup',
		'ui.a11y',
		'ui.entity-selector',
		'ui.icon-set.api.core',
		'ui.icon-set.main',
		'ui.notification-panel',
		'ui.system.checkbox',
		'ui.system.checkbox.vue',
		'ui.system.dialog',
		'ui.system.menu.vue',
		'ui.system.typography.vue',
		'ui.vue3',
		'ui.vue3.components.button',
		'ui.vue3.pinia',
	],
    'skip_core' => false,
];
