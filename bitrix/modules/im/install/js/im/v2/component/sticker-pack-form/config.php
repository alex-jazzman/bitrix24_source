<?php
if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
    die();
}

return [
    'js' => './dist/sticker-pack-form.bundle.js',
    'css' => './dist/sticker-pack-form.bundle.css',
    'rel' => [
		'im.v2.component.sticker',
		'im.v2.const',
		'im.v2.lib.feature',
		'im.v2.lib.helpdesk',
		'im.v2.lib.logger',
		'im.v2.lib.notifier',
		'im.v2.lib.sticker',
		'im.v2.provider.service.sticker',
		'main.core',
		'main.core.events',
		'main.sidepanel',
		'ui.icon-set.api.core',
		'ui.sidepanel.layout',
		'ui.system.input.vue',
		'ui.uploader.core',
		'ui.uploader.tile-widget',
		'ui.vue3',
		'ui.vue3.components.button',
		'ui.vue3.components.rich-loc',
	],
    'skip_core' => false,
];
