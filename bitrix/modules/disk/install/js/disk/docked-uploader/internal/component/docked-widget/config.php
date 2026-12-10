<?php
if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
	die();
}

return [
	'js' => './dist/docked-widget.bundle.js',
	'css' => './dist/docked-widget.bundle.css',
	'rel' => [
		'disk.docked-uploader.internal.component.bizproc-drawer',
		'disk.docked-uploader.internal.component.collapsed-bar',
		'disk.docked-uploader.internal.component.dismiss-confirm',
		'disk.docked-uploader.internal.component.docked-header',
		'disk.docked-uploader.internal.component.issue-stack',
		'disk.docked-uploader.internal.component.live-region',
		'disk.docked-uploader.internal.component.overall-progress',
		'disk.docked-uploader.internal.component.queue-panel',
		'disk.docked-uploader.internal.component.replace-confirm',
		'disk.docked-uploader.internal.const.action',
		'disk.docked-uploader.internal.const.status',
		'disk.docked-uploader.internal.feature.bizproc-gate',
		'disk.docked-uploader.internal.feature.pick-files',
		'disk.docked-uploader.internal.feature.queue-actions',
		'disk.docked-uploader.internal.model',
		'main.core',
		'ui.vue3',
		'ui.vue3.pinia',
	],
	'skip_core' => false,
];
