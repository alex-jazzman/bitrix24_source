<?php

use Bitrix\Main\ModuleManager;
use Bitrix\Main\Routing\RoutingConfigurator;
use Bitrix\Vibecodeconnector\Infrastructure\Controller\AiLimitsPage;
use Bitrix\Vibecodeconnector\Infrastructure\Controller\App;

return static function (RoutingConfigurator $routes) {
	if (!ModuleManager::isModuleInstalled('vibecodeconnector'))
	{
		return;
	}

	$routes->get('/ai-limits/company/', [AiLimitsPage::class, 'company']);
	$routes->get('/ai-limits/company/usage/{windowId}/', [AiLimitsPage::class, 'companyUsage'])
		->where('windowId', 'day|week|month')
	;

	$appController = [App::class, 'show'];

	$routes->get('/vibecode/app/{id}/', $appController)
		->where('id', '[0-9]+')
	;

	$routes->get('/vibecode/app/{id}', $appController)
		->where('id', '[0-9]+')
	;
};
