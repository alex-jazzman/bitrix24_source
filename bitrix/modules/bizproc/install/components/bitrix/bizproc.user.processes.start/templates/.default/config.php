<?php

if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
	die();
}

return [
	'js' => 'script.js',
	'rel' => [
		'main.core',
		'main.core.events',
		'ui.alerts',
		'bizproc.a11y',
		'bizproc.router',
		'ui.design-tokens',
		'bizproc.workflow.instances.widget',
	],
	'skip_core' => false,
];
