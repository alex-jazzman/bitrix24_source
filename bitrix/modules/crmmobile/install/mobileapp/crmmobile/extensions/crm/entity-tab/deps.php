<?php

return [
	'extensions' => [
		'analytics',
		'apptheme',
		'require-lazy',
		'rest',
		'helpers/component',
		'loc',
		'type',
		'alert',
		'notify',
		'tokens',
		'qrauth/utils',
		'utils/object',
		'utils/random',
		'utils/uuid',
		'utils/string',
		'notify-manager',
		'layout/ui/menu',
		'layout/ui/context-menu',
		'layout/ui/detail-card/tabs/factory/type',
		'ui-system/blocks/status-block',
		'layout/pure-component',
		// resolved through crm:mobile-core-fallback, an older mobile core has no such extension
		'layout/ui/banner-slot/prefetch', // @keep
		'layout/ui/simple-list/view-mode',
		'layout/ui/context-menu/item',
		'layout/ui/kanban/filter',
		'statemanager/redux/store',
		// the drawer graph is not named here on purpose: it arrives through requireLazy when the
		// filter is first opened, see ListFilterEntry
		'layout/ui/field-filter/feature',
		'layout/ui/field-filter/icons',
		'layout/ui/field-filter/values',
		'layout/ui/field-filter/entry',
		'assets/common',
		'assets/icons',
		'ui-system/blocks/icon',
		'utils/function',

		'crm:type',
		'crm:loc',
		'crm:entity-actions',
		'crm:assets/entity',
		'crm:category-list/actions',
		'crm:entity-tab/type',
		'crm:state-storage',
		'crm:mobile-core-fallback',
		'crm:statemanager/redux/slices/stage-counters',
		'crm:statemanager/redux/slices/kanban-settings',
		'crm:statemanager/redux/slices/stage-settings',
	],
	'components' => [
		// opened by name through ComponentHelper (openEntityDetails), never required as a module
		'crm:crm.entity.details', // @keep
	],
	'bundle' => [
		'./events',
		'./filter-mode/preset',
		'./filter-mode/unified',
		'./pull-manager',
		'./sort',
		'./view-manager',
		'./unified-filter/field-icons',
		'./unified-filter/section-icons',
		'./unified-filter/entity-selectors',
		'./unified-filter',
		'./unified-filter-request',
		'./unified-filters-feature',
	],
];
