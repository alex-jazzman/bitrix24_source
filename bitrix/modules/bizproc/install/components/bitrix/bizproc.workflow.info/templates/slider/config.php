<?php
if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
	die();
}

return [
	'css' => 'script.css',
	'js' => 'script.js',
	'rel' => [
		'main.core.events',
		'ui.buttons',
		'bizproc.task',
		'bizproc.task.dependent-fields',
		'ui.dialogs.messagebox',
		'ui.hint',
		'main.core',
		'sidepanel',
	],
	'skip_core' => false,
];
