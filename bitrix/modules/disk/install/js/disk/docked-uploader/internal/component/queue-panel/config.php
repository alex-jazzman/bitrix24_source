<?php
if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
	die();
}

return [
	'js' => './dist/queue-panel.bundle.js',
	'css' => './dist/queue-panel.bundle.css',
	'rel' => [
		'disk.docked-uploader.internal.component.queue-row',
		'disk.docked-uploader.internal.component.queue-toolbar',
		'disk.docked-uploader.internal.model',
		'main.core',
		'ui.vue3',
		'ui.vue3.pinia',
	],
	'skip_core' => false,
];
