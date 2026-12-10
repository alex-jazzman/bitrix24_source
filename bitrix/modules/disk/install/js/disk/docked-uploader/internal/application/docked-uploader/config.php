<?php
if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
	die();
}

return [
	'js' => './dist/docked-uploader.bundle.js',
	'css' => './dist/docked-uploader.bundle.css',
	'rel' => [
		'main.polyfill.core',
		'disk.docked-uploader.internal.component.bizproc-drawer',
		'disk.docked-uploader.internal.component.docked-widget',
		'disk.docked-uploader.internal.component.folder-conflict',
		'disk.docked-uploader.internal.feature.a11y-announcer',
		'disk.docked-uploader.internal.feature.bizproc-gate',
		'disk.docked-uploader.internal.feature.mount-singleton',
		'disk.docked-uploader.internal.feature.ownership',
		'disk.docked-uploader.internal.feature.pick-files',
		'disk.docked-uploader.internal.feature.restore',
		'disk.docked-uploader.internal.feature.unload-guard',
		'disk.docked-uploader.internal.infrastructure.pull.queue-pull-handler',
		'disk.docked-uploader.internal.lib.directory-walk',
		'disk.docked-uploader.internal.lib.drag',
		'disk.docked-uploader.internal.lib.z-index',
		'disk.docked-uploader.internal.model',
		'ui.vue3',
		'ui.vue3.mixins.loc-mixin',
		'ui.vue3.pinia',
	],
	'skip_core' => true,
];
