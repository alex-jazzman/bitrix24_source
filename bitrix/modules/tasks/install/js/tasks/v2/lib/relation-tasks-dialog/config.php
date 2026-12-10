<?php
if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
	die();
}

return [
	'js' => 'dist/relation-tasks-dialog.bundle.js',
	'rel' => [
		'main.core',
		'main.core.events',
		'tasks.v2.application.task-card',
		'tasks.v2.const',
		'tasks.v2.core',
		'tasks.v2.lib.analytics',
		'tasks.v2.lib.entity-selector-dialog',
		'tasks.v2.lib.id-utils',
		'tasks.v2.lib.relation-error',
		'tasks.v2.provider.service.relation-service',
		'tasks.v2.provider.service.task-service',
	],
	'skip_core' => false,
];
