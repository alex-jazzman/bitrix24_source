<?php
if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
	die();
}

return [
	'css' => 'dist/vote-creation-form.bundle.css',
	'js' => 'dist/vote-creation-form.bundle.js',
	'rel' => [
		'main.core',
		'main.core.events',
		'ui.forms',
		'ui.notification',
		'ui.switcher',
		'ui.vue3',
		'vote.analytics',
		'vote.component.deadline-setting',
	],
	'skip_core' => false,
];
