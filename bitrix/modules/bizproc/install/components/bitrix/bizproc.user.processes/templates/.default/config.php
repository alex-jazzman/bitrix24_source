<?php

if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
	die();
}

return [
	'js' => 'script.js',
	'rel' => [
		'bizproc.a11y',
		'ui.alerts',
		'ui.entity-selector',
		'main.popup',
		'bizproc.types',
		'bizproc.task',
		'ui.hint',
		'bizproc.workflow.faces',
		'bizproc.workflow.faces.summary',
		'bizproc.workflow.result',
		'main.core',
		'ui.notification',
		'ui.buttons',
		'ui.design-tokens',
		'ui.design-tokens.air',
		'bizproc.router',
		'ui.system.label',
		'ui.system.typography',
	],
	'skip_core' => false,
];
