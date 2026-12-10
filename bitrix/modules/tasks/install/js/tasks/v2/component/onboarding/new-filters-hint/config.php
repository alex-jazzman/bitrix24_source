<?php
if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
	die();
}

return [
	'js' => 'dist/new-filters-hint.bundle.js',
	'css' => 'dist/new-filters-hint.bundle.css',
	'rel' => [
		'main.core',
		'tasks.v2.component.elements.hint',
		'ui.system.typography.vue',
		'ui.vue3',
		'ui.vue3.mixins.loc-mixin',
	],
	'skip_core' => false,
];
