<?php
if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
    die();
}

return [
    'js' => './dist/duplicate-search.bundle.js',
    'css' => './dist/duplicate-search.bundle.css',
    'rel' => [
		'crm.autorun',
		'crm.merger.batchmergemanager',
		'main.core',
		'main.core.events',
		'main.sidepanel',
		'pull.client',
		'pull.queuemanager',
		'ui.a11y',
		'ui.buttons',
		'ui.design-tokens',
		'ui.dialogs.messagebox',
		'ui.icon-set.api.vue',
		'ui.icon-set.outline',
		'ui.notification',
		'ui.progressbar',
		'ui.system.alert',
		'ui.system.alert.vue',
		'ui.system.checkbox',
		'ui.system.checkbox.vue',
		'ui.system.chip.vue',
		'ui.system.dialog',
		'ui.system.input.vue',
		'ui.system.radiobutton',
		'ui.system.radiobutton.vue',
		'ui.system.skeleton.vue',
		'ui.system.typography.vue',
		'ui.vue3',
		'ui.vue3.components.button',
		'ui.vue3.components.hint',
		'ui.vue3.components.popup',
		'ui.vue3.components.switcher',
		'ui.vue3.mixins.loc-mixin',
	],
    'skip_core' => false,
];
