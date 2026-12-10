<?php

if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
	die();
}

return [
	'css' => 'dist/call-assessment.bundle.css',
	'js' => 'dist/call-assessment.bundle.js',
	'rel' => [
		'crm.ai.name-service',
		'main.core',
		'main.core.events',
		'pull.queuemanager',
		'ui.bbcode.parser',
		'ui.buttons',
		'ui.design-tokens',
		'ui.entity-selector',
		'ui.forms',
		'ui.icon-set.main',
		'ui.info-helper',
		'ui.notification',
		'ui.text-editor',
		'ui.vue3',
	],
	'skip_core' => false,
];
