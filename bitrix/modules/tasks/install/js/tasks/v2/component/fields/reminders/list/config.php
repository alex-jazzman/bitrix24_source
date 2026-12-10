<?php
if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
	die();
}

return [
	'js' => './dist/list.bundle.js',
	'css' => './dist/list.bundle.css',
	'rel' => [
		'main.core',
		'main.date',
		'tasks.v2.component.elements.bottom-sheet',
		'tasks.v2.component.elements.hint',
		'tasks.v2.component.fields.reminders',
		'tasks.v2.const',
		'tasks.v2.core',
		'tasks.v2.lib.timezone',
		'tasks.v2.provider.service.reminders-service',
		'ui.a11y',
		'ui.dialogs.messagebox',
		'ui.icon-set.api.vue',
		'ui.icon-set.outline',
		'ui.system.chip.vue',
		'ui.system.skeleton.vue',
		'ui.system.typography.vue',
		'ui.vue3',
		'ui.vue3.components.button',
		'ui.vue3.directives.hint',
	],
	'skip_core' => false,
];
