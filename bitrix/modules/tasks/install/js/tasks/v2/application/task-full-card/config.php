<?php

use Bitrix\Main\ModuleManager;

if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
	die();
}

$config = [
	'css' => 'dist/task-full-card.bundle.css',
	'js' => 'dist/task-full-card.bundle.js',
	'rel' => [
		'main.core',
		'main.core.events',
		'main.sidepanel',
		'tasks.v2.application.task-card',
		'tasks.v2.component.add-task-button',
		'tasks.v2.component.drop-zone',
		'tasks.v2.component.elements.content-resizer',
		'tasks.v2.component.elements.field-list',
		'tasks.v2.component.elements.hint',
		'tasks.v2.component.elements.hover-pill',
		'tasks.v2.component.entity-text',
		'tasks.v2.component.fields.accomplices',
		'tasks.v2.component.fields.auditors',
		'tasks.v2.component.fields.check-list',
		'tasks.v2.component.fields.created-date',
		'tasks.v2.component.fields.creator',
		'tasks.v2.component.fields.crm',
		'tasks.v2.component.fields.date-plan',
		'tasks.v2.component.fields.deadline',
		'tasks.v2.component.fields.description',
		'tasks.v2.component.fields.email',
		'tasks.v2.component.fields.files',
		'tasks.v2.component.fields.flow',
		'tasks.v2.component.fields.gantt',
		'tasks.v2.component.fields.group',
		'tasks.v2.component.fields.importance',
		'tasks.v2.component.fields.parent-task',
		'tasks.v2.component.fields.placements',
		'tasks.v2.component.fields.related-tasks',
		'tasks.v2.component.fields.reminders',
		'tasks.v2.component.fields.replication',
		'tasks.v2.component.fields.responsible',
		'tasks.v2.component.fields.results',
		'tasks.v2.component.fields.status',
		'tasks.v2.component.fields.sub-tasks',
		'tasks.v2.component.fields.tags',
		'tasks.v2.component.fields.time-tracking',
		'tasks.v2.component.fields.title',
		'tasks.v2.component.fields.user-fields',
		'tasks.v2.component.mark-task-button',
		'tasks.v2.component.tasks-control-panel',
		'tasks.v2.component.tasks-entity-picker',
		'tasks.v2.component.tasks-popup',
		'tasks.v2.component.tasks-user-actions-demonstrator',
		'tasks.v2.component.user-fields-slider',
		'tasks.v2.const',
		'tasks.v2.core',
		'tasks.v2.lib.aha-moments',
		'tasks.v2.lib.analytics',
		'tasks.v2.lib.highlighter',
		'tasks.v2.lib.id-utils',
		'tasks.v2.lib.interaction-signal',
		'tasks.v2.lib.show-limit',
		'tasks.v2.lib.user-selector-dialog',
		'tasks.v2.provider.service.check-list-service',
		'tasks.v2.provider.service.deadline-service',
		'tasks.v2.provider.service.file-service',
		'tasks.v2.provider.service.result-service',
		'tasks.v2.provider.service.status-service',
		'tasks.v2.provider.service.task-service',
		'tasks.v2.provider.service.template-service',
		'tasks.v2.provider.service.time-tracking-service',
		'tasks.v2.provider.service.viewers-service',
		'ui.design-tokens.air',
		'ui.dialogs.messagebox',
		'ui.icon-set.api.vue',
		'ui.icon-set.outline',
		'ui.notification-manager',
		'ui.system.chip.vue',
		'ui.system.menu.vue',
		'ui.system.skeleton',
		'ui.system.skeleton.vue',
		'ui.system.typography.vue',
		'ui.vue3',
		'ui.vue3.components.button',
		'ui.vue3.components.popup',
		'ui.vue3.directives.hint',
		'ui.vue3.mixins.loc-mixin',
		'ui.vue3.vuex',
	],
	'skip_core' => false,
];

if (ModuleManager::isModuleInstalled('im'))
{
	$config['rel'][] = 'im.public';
	$config['rel'][] = 'im.v2.application.integration.task';
	$config['rel'][] = 'im.v2.lib.menu';
}

return $config;
