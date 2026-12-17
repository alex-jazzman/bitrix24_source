<?php
if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
    die();
}

use Bitrix\Main\Loader;

// The bundle takes the namespace of the messenger as an argument of its wrapper, so on a portal without the
// module it would not run at all and the page would stay blank: the section requires the module.
if (!Loader::includeModule('im'))
{
	return [];
}

return [
    'js' => './dist/sync-calls-page.bundle.js',
    'css' => './dist/sync-calls-page.bundle.css',
    'rel' => [
		'call.adapter.im-const',
		'call.adapter.logger',
		'call.component.view.sync-calls-page',
		'call.lib.embedded-chat-host',
		'call.plugin.loc',
		'im.public',
		'main.core',
		'main.date',
		'pull.client',
		'ui.a11y',
		'ui.notification',
		'ui.vue3',
		'ui.vue3.pinia',
	],
    'skip_core' => false,
];
