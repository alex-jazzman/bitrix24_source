<?php
if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
    die();
}

return [
    'js' => './dist/approval-rules.bundle.js',
    'css' => './dist/approval-rules.bundle.css',
    'rel' => [
		'main.core',
		'pull.client',
		'ui.draganddrop.draggable',
		'ui.entity-selector',
		'ui.icon-set.api.vue',
		'ui.icon-set.outline',
		'ui.notification-manager',
		'ui.system.alert',
		'ui.system.alert.vue',
		'ui.system.checkbox',
		'ui.system.checkbox.vue',
		'ui.system.input.vue',
		'ui.system.label',
		'ui.system.label.vue',
		'ui.system.menu.vue',
		'ui.system.radiobutton',
		'ui.system.radiobutton.vue',
		'ui.system.skeleton.vue',
		'ui.system.typography.vue',
		'ui.vue3',
		'ui.vue3.components.button',
		'ui.vue3.components.switcher',
		'ui.vue3.directives.hint',
		'ui.vue3.mixins.loc-mixin',
	],
    'skip_core' => false,
];
