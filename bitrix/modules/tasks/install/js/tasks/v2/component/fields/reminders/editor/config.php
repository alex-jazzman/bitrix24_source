<?php
if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
	die();
}

return [
	'js' => './dist/editor.bundle.js',
	'css' => './dist/editor.bundle.css',
	'rel' => [
		'main.core',
		'main.date',
		'spotlight',
		'tasks.v2.component.elements.bottom-sheet',
		'tasks.v2.component.elements.duration',
		'tasks.v2.component.elements.hint',
		'tasks.v2.component.elements.hover-pill',
		'tasks.v2.component.elements.radio',
		'tasks.v2.component.elements.select',
		'tasks.v2.component.fields.reminders',
		'tasks.v2.const',
		'tasks.v2.core',
		'tasks.v2.lib.aha-moments',
		'tasks.v2.lib.analytics',
		'tasks.v2.lib.calendar',
		'tasks.v2.lib.entity-selector-dialog',
		'tasks.v2.lib.timezone',
		'tasks.v2.provider.service.reminders-service',
		'ui.buttons',
		'ui.date-picker',
		'ui.dialogs.messagebox',
		'ui.icon-set.api.vue',
		'ui.icon-set.outline',
		'ui.switcher',
		'ui.system.chip.vue',
		'ui.system.input.vue',
		'ui.system.menu.vue',
		'ui.system.typography.vue',
		'ui.vue3',
		'ui.vue3.components.button',
		'ui.vue3.components.rich-loc',
		'ui.vue3.components.switcher',
	],
	'skip_core' => false,
];
