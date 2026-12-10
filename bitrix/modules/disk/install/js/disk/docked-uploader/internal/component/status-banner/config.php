<?php
if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
	die();
}

return [
	'js' => './dist/status-banner.bundle.js',
	'css' => './dist/status-banner.bundle.css',
	'rel' => [
		'main.polyfill.core',
		'disk.docked-uploader.internal.component.issue-card',
		'disk.docked-uploader.internal.const.action',
		'disk.docked-uploader.internal.feature.limit-popup',
		'disk.docked-uploader.internal.feature.queue-actions',
		'disk.docked-uploader.internal.model',
		'ui.system.illustration.vue',
		'ui.system.typography.vue',
		'ui.vue3',
		'ui.vue3.components.button',
	],
	'skip_core' => true,
];
