<?php

if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
	die();
}

return [
	'js' => 'dist/permissions.bundle.js',
	'css' => 'dist/permissions.bundle.css',
	'rel' => [
		'main.core',
		'main.core.events',
		'main.popup',
		'main.sidepanel',
		'note.analytics',
		'note.client',
		'note.ui.notify',
		'note.ui.theme-context',
		'ui.a11y',
		'ui.buttons',
		'ui.design-tokens',
		'ui.design-tokens.air',
		'ui.entity-selector',
		'ui.hint',
		'ui.icon-set.api.vue',
		'ui.icon-set.outline',
		'ui.notification',
		'ui.system.checkbox',
		'ui.system.dialog',
		'ui.system.input.vue',
		'ui.system.typography.vue',
		'ui.vue3',
		'ui.vue3.components.button',
		'ui.vue3.mixins.loc-mixin',
		'ui.vue3.pinia',
	],
	'skip_core' => false,
];
