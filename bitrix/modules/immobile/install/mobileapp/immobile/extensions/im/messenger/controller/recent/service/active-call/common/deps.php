<?php

return [
	'extensions' => [
		// required by im:messenger/lib/integration/callmobile/call-manager, which does not declare it
		'analytics',
		'type',
		'im:messenger/const',
		'im:messenger/controller/recent/service/base',
		'im:messenger/lib/di/service-locator',
		'im:messenger/lib/converter/ui/recent',
		'im:messenger/lib/integration/callmobile/call-manager',
		'im:messenger/lib/integration/syncconnector/active-calls',
	],
];
