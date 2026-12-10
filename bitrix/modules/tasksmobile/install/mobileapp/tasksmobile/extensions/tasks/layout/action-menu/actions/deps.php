<?php

return [
	'extensions' => [
		'alert',
		'analytics',
		'asset-manager',
		'feature',
		'haptics',
		'require-lazy',
		'utils/string',
		'utils/function',
		'utils/copy',
		'selector/widget/entity/socialnetwork/user',
		'statemanager/redux/slices/users',
		'statemanager/redux/store',
		'tariff-plan-restriction',
		'tasks:entry',
		'tasks:enum',
		'tasks:layout/online',
		'tasks:layout/task/view-new/ui/extra-settings',
		'tasks:loc',
		'tasks:statemanager/redux/slices/groups',
		'tasks:statemanager/redux/slices/tasks',
		'toast',
		'ui-system/blocks/icon',
	],
	'bundle' => [
		'./src/error',
	],
];
