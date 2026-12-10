<?php
if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
    die();
}

return [
    'js' => './dist/replication-agenda.bundle.js',
    'css' => './dist/replication-agenda.bundle.css',
    'rel' => [
		'main.core',
		'main.date',
		'tasks.v2.component.elements.user-avatar',
		'tasks.v2.const',
		'tasks.v2.lib.api-client',
		'tasks.v2.lib.calendar',
		'ui.date-picker',
		'ui.icon-set.api.vue',
		'ui.icon-set.outline',
		'ui.icon-set.solid',
		'ui.system.alert',
		'ui.system.alert.vue',
		'ui.system.illustration.vue',
		'ui.system.input.vue',
		'ui.system.label',
		'ui.system.label.vue',
		'ui.system.menu.vue',
		'ui.system.skeleton.vue',
		'ui.system.typography.vue',
		'ui.vue3',
		'ui.vue3.components.button',
	],
    'skip_core' => false,
];
