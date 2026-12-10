<?php
if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
	die();
}

return [
	'js' => './dist/queue-row.bundle.js',
	'css' => './dist/queue-row.bundle.css',
	'rel' => [
		'disk.air-message-box',
		'disk.docked-uploader.internal.const.action',
		'disk.docked-uploader.internal.const.status',
		'disk.docked-uploader.internal.feature.limit-popup',
		'disk.docked-uploader.internal.feature.reselect-file',
		'disk.docked-uploader.internal.feature.reselect-folder',
		'disk.docked-uploader.internal.lib.aria-label',
		'disk.docked-uploader.internal.lib.format-size',
		'disk.docked-uploader.internal.lib.progress',
		'disk.docked-uploader.internal.model',
		'main.core',
		'ui.icon-set.api.core',
		'ui.icon-set.api.vue',
		'ui.icon-set.disk',
		'ui.icon-set.outline',
		'ui.icon-set.solid',
		'ui.system.typography.vue',
		'ui.vue3',
		'ui.vue3.components.button',
		'ui.vue3.pinia',
	],
	'skip_core' => false,
];
