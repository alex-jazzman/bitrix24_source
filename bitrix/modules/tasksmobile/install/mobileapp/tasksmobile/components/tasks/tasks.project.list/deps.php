<?php

return [
	'extensions' => [
		'apptheme',
		'feature-flag',
		// the `ProjectViewManager` global the screen opens a project with
		'layout/socialnetwork/project/view', // @keep
		'layout/socialnetwork/project-v2/create',
		'loc',
		'new-projects-promo/trigger',
		'notify',
		'project/member-list',
		'project/opener',
		// the pull client itself: the screen subscribes to `BX.PULL` for its live updates
		'pull/client/events', // @keep
		'require-lazy',
		'rest',
		'rest/run-action-executor',
		'storage-cache',
		'ui-system/form/buttons/floating-action-button',
		'utils/logger',
		'tasks:project-list/filter-mode',
		'tasks:unified-filter',
		'tasks:project',
	],
];
