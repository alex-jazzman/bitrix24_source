<?php

if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
	die();
}

return [
	'js' => './dist/audit-log.bundle.js',
	'css' => './dist/audit-log.bundle.css',
	'rel' => [
		'clipboard',
		'main.core',
		'main.core.events',
		'main.date',
		'main.popup',
		'ui.analytics',
		'ui.buttons',
		'ui.dialogs.messagebox',
		'ui.icon-set.api.vue',
		'ui.icon-set.disk',
		'ui.icon-set.outline',
		'ui.info-helper',
		'ui.notification',
		'ui.sidepanel',
		'ui.system.alert',
		'ui.system.alert.vue',
		'ui.system.chip.vue',
		'ui.system.dialog',
		'ui.system.illustration.vue',
		'ui.system.skeleton.vue',
		'ui.system.typography',
		'ui.system.typography.vue',
		'ui.vue3',
		'ui.vue3.components.avatar',
		'ui.vue3.components.button',
		'ui.vue3.mixins.loc-mixin',
	],
	'skip_core' => false,
];
