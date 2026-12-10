<?php
if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
	die();
}

return [
	'js' => './dist/issue-stack.bundle.js',
	'css' => './dist/issue-stack.bundle.css',
	'rel' => [
		'disk.docked-uploader.internal.component.bizproc-banner',
		'disk.docked-uploader.internal.component.status-banner',
		'disk.docked-uploader.internal.feature.a11y-announcer',
		'disk.docked-uploader.internal.model',
		'main.core',
		'ui.vue3',
		'ui.vue3.pinia',
	],
	'skip_core' => false,
];
