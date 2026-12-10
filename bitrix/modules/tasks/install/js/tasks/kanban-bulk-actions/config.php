<?php
if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
	die();
}

return [
	'js' => '/bitrix/js/tasks/kanban/bulk-actions.js',
	'rel' => [
		'ui.actionpanel',
		'tasks.group-actions-stepper',
	],
	'skip_core' => false,
];
