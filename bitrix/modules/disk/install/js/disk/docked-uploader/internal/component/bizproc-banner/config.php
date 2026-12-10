<?php
if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
	die();
}

return [
	'js' => './dist/bizproc-banner.bundle.js',
	'rel' => [
		'disk.docked-uploader.internal.component.issue-card',
		'disk.docked-uploader.internal.feature.a11y-announcer',
		'main.core',
		'ui.system.illustration.vue',
		'ui.system.typography.vue',
		'ui.vue3',
		'ui.vue3.components.button',
	],
	'skip_core' => false,
];
