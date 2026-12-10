<?php
if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
	die();
}

return [
	'css' => 'dist/registry.bundle.css',
	'js' => 'dist/registry.bundle.js',
	'rel' => [
		'im.v2.component.list.container.elements.filter-row',
		'im.v2.component.list.container.elements.header-menu',
		'im.v2.component.list.container.elements.read-all-button',
		'im.v2.component.list.container.elements.vibe-code-catalog-button',
		'im.v2.component.list.container.recent',
		'im.v2.component.list.items.folder',
		'im.v2.component.search',
		'im.v2.component.search-results',
		'im.v2.const',
		'im.v2.lib.analytics',
		'im.v2.lib.feature',
		'im.v2.lib.folder',
		'im.v2.lib.logger',
		'main.core',
		'main.core.events',
		'ui.vue3',
	],
	'skip_core' => false,
];
