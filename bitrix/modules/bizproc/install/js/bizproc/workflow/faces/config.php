<?php

if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
	die();
}

return [
	'css' => 'dist/faces.bundle.css',
	'js' => 'dist/faces.bundle.js',
	'rel' => [
		'bizproc.workflow.faces.summary',
		'main.core',
		'main.date',
		'ui.avatar',
		'ui.design-tokens',
		'ui.icon-set.api.core',
		'ui.icon-set.main',
		'ui.icon-set.outline',
		'ui.icon-set.solid',
		'ui.icons',
		'ui.image-stack-steps',
		'ui.system.typography',
		'ui.tooltip',
	],
	'skip_core' => false,
];
