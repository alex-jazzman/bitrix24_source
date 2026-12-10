<?php
if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
    die();
}

return [
    'js' => 'dist/upload-limit-error.bundle.js',
    'css' => 'dist/upload-limit-error.bundle.css',
    'rel' => [
		'im.v2.component.message.base',
		'im.v2.const',
		'im.v2.lib.logger',
		'im.v2.lib.notifier',
		'im.v2.lib.uploading',
		'im.v2.provider.service.uploading',
		'main.core',
		'main.core.events',
		'ui.info-helper',
		'ui.system.typography.vue',
		'ui.vue3',
		'ui.vue3.components.button',
		'ui.vue3.components.rich-loc',
	],
    'skip_core' => false,
];
