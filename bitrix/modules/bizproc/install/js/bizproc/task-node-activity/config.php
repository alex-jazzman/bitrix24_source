<?php
if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
    die();
}

return [
    'js' => './dist/task-node-activity.bundle.js',
    'css' => './dist/task-node-activity.bundle.css',
    'rel' => [
		'bizproc.task.dependent-fields',
		'main.core',
		'main.core.events',
		'ui.buttons',
		'ui.date-picker',
		'ui.draganddrop.draggable',
		'ui.icon-set.api.vue',
		'ui.icon-set.outline',
		'ui.system.checkbox',
		'ui.system.checkbox.vue',
		'ui.system.input.vue',
		'ui.system.typography.vue',
		'ui.vue3',
		'ui.vue3.directives.hint',
		'ui.vue3.mixins.loc-mixin',
		'ui.vue3.pinia',
	],
    'skip_core' => false,
];
