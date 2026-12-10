<?php
if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
    die();
}

return [
    'js' => './dist/replication.bundle.js',
    'css' => './dist/replication.bundle.css',
    'rel' => [
		'main.core',
		'main.core.events',
		'main.date',
		'main.pagination.lazyloadtotalcount',
		'main.popup',
		'main.sidepanel',
		'tasks.v2.component.fields.replication',
		'tasks.v2.component.replication-agenda',
		'tasks.v2.const',
		'tasks.v2.lib.api-client',
		'tasks.v2.lib.id-utils',
		'tasks.v2.provider.service.user-service',
		'ui.a11y',
		'ui.banner-dispatcher',
		'ui.buttons',
		'ui.dialogs.messagebox',
		'ui.icon-set.api.vue',
		'ui.icon-set.outline',
		'ui.navigationpanel',
		'ui.notification',
		'ui.switcher',
		'ui.system.alert',
		'ui.system.alert.vue',
		'ui.system.illustration',
		'ui.system.label',
		'ui.system.label.vue',
		'ui.system.menu',
		'ui.system.typography.vue',
		'ui.vue3',
		'ui.vue3.components.avatar',
		'ui.vue3.components.button',
		'ui.vue3.components.switcher',
		'ui.vue3.mixins.loc-mixin',
	],
    'skip_core' => false,
];
