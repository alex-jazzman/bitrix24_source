<?php

use Bitrix\Main\Config\Feature;
use Bitrix\Main\Loader;
use Bitrix\Vote\Config\Feature\PollsLifecycleFlag;

if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
	die();
}

$isPollsLifecycleEnabled = Loader::includeModule('vote') && Feature::isEnabled(PollsLifecycleFlag::class);

return [
	'css' => 'dist/vote.bundle.css',
	'js' => 'dist/vote.bundle.js',
	'rel' => [
		'im.v2.const',
		'im.v2.lib.date-formatter',
		'im.v2.lib.menu',
		'main.core',
		'main.core.events',
		'main.polyfill.intersectionobserver',
		'main.popup',
		'ui.a11y',
		'ui.icon-set.api.core',
		'ui.vue3.components.popup',
		'ui.vue3.directives.hint',
		'vote.analytics',
		'vote.application',
		'vote.component.loader',
		'vote.provider.service',
	],
	'skip_core' => false,
	'settings' => [
		'isPollsLifecycleEnabled' => $isPollsLifecycleEnabled,
	],
];

