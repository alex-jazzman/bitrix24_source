<?php

use Bitrix\Main\Config\Option;

$migration = \Bitrix\Main\UpdateSystem\Migration::getInstance();
$agent = $migration->agent();
$stepper = $migration->stepper();

// First runs the installer used to schedule by hand. The fourth argument of add() is a delay in
// seconds, and the platform builds NEXT_EXEC out of it the same way the installer did, so the
// daily agents keep landing outside working hours instead of right after the installation.
$untilNightlyRecount = strtotime('23:50:00') - time();
if ($untilNightlyRecount < 0)
{
	$untilNightlyRecount += 86400;
}

// Nearest midnight, leaving daylight saving time and leap years aside.
$untilMidnight = 86400 - time() % 86400;

$agent
	->add('\Bitrix\Tasks\V2\Infrastructure\Agent\Reminder::execute();', 60, false)
	->add('\Bitrix\Tasks\Util\AgentManager::notificationThrottleRelease();', 300, false)
	->add('\Bitrix\Tasks\Internals\Effective::agent();', 86400, false, $untilNightlyRecount)
	->add('\Bitrix\Tasks\Integration\Recyclebin\AutoRemoveTaskAgent::execute();', 86400, false, 600)
	->add('\Bitrix\Tasks\V2\Infrastructure\Agent\AccessRequestCleaner::execute();', 86400, true, $untilMidnight)
	->add('\Bitrix\Tasks\V2\Infrastructure\Agent\ClearOldViewedAbsence::execute();', 604800, false)
	// without the leading separator: the name execute() returns, see ClearOldInteractionLog
	->add('Bitrix\Tasks\V2\Infrastructure\Agent\ClearOldInteractionLog::execute();', 1200, false)
	// every minute: a row of the schedule holds a moment the user configured against a deadline, and a
	// coarser tick would shift every such scenario of the portal by its own length
	->add('Bitrix\Tasks\V2\Infrastructure\Agent\TaskExpiredSoonTriggerAgent::execute();', 60, false)
;

// Five minutes, as the installer bound them before: the counting and the batch conversion should
// not start while the installation itself is still running. The platform keeps its own higher
// minimums for the cloud and for a distribution install.
$stepper
	->add(\Bitrix\Tasks\Update\EfficiencyRecount::class, 300)
	->add(\Bitrix\Tasks\Update\ExpiredAgentCreator::class, 300)
;

if (Option::get('tasks', 'needTaskCheckListConversion', 'Y') === 'Y')
{
	$stepper->add(\Bitrix\Tasks\Update\TaskCheckListConverter::class, 300);
}

if (Option::get('tasks', 'needTemplateCheckListConversion', 'Y') === 'Y')
{
	$stepper->add(\Bitrix\Tasks\Update\TemplateCheckListConverter::class, 300);
}
