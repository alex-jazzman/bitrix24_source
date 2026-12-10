<?php

return [
	'extensions' => [
		'analytics',
		'tokens',
		'apptheme',
		'layout/ui/menu',
		'layout/pure-component',
		// resolved through crm:mobile-core-fallback, an older mobile core has no such extension
		'layout/ui/banner-slot/prefetch', // @keep
		'layout/ui/stateful-list',
		'layout/ui/search-bar',
		'layout/ui/context-menu',
		'layout/ui/simple-list/skeleton',
		'require-lazy',
		'qrauth/utils',
		'rest',
		'assets/icons',
		'utils/object',
		'utils/function',
		'alert',
		'loc',
		'money',

		'crm:type',
		'crm:loc',
		'crm:state-storage',
		'crm:entity-tab/list',
		'crm:entity-tab/kanban',
		'crm:ui/loading-progress',
		'crm:simple-list/items',

		'crm:navigator',
		'crm:mobile-core-fallback',
	],
];
