<?php

declare(strict_types=1);

use Bitrix\Bizproc\Public\Entity\Template\NodesInstaller;
use Bitrix\Call\Public\Provider\MeetingCallParticipationProvider;
use Bitrix\Main\Config\Option;
use Bitrix\Main\Loader;

return new class extends NodesInstaller
{
	public function shouldInstall(): bool
	{
		return
			Option::get('bizproc', 'bitrix_ai_day_plan_available', 'N') === 'Y'
			&& $this->supportsDayPlanCapabilities()
		;
	}

	public function getModifiedTime(): int
	{
		return /*mtime*/1790287233/*mtime*/;
	}

	private function supportsDayPlanCapabilities(): bool
	{
		foreach (['calendar', 'call', 'humanresources', 'imbot', 'tasks', 'timeman'] as $moduleId)
		{
			if (!Loader::includeModule($moduleId))
			{
				return false;
			}
		}

		if (
			!class_exists(MeetingCallParticipationProvider::class)
			|| !$this->includeActivity('GetUserInfoActivity', 'CBPGetUserInfoActivity')
			|| !$this->includeActivity(
				'HumanResourcesGetAiReportUsersActivity',
				'CBPHumanResourcesGetAiReportUsersActivity',
			)
		)
		{
			return false;
		}

		return
			$this->supportsProviderCapabilities(\CBPTasksGetInfoActivity::class, \CBPCalendarGetInform::class)
			&& $this->supportsActivityProperties(
				'GetCheckInsActivity',
				'CBPGetCheckInsActivity',
				[
					'CheckInsCount',
					'CHECK_INS_DETAILS_BB_LIST',
					'CHECK_INS_BLOCK_ITEMS_JSON',
					'CheckInsTruncated',
					'Succeeded',
				],
			)
			&& $this->supportsActivityInputs(
				'GetCheckInsActivity',
				'CBPGetCheckInsActivity',
				['CheckInLimit'],
			)
			&& $this->supportsActivityProperties(
				'StartWorkTimeTrigger',
				'CBPStartWorkTimeTrigger',
				['USER', 'RECORD_ID', 'WORKDAY_START'],
			)
			&& $this->supportsActivityProperties(
				'StopWorkTimeTrigger',
				'CBPStopWorkTimeTrigger',
				['USER', 'RECORD_ID', 'WORKDAY_START', 'WORKDAY_END'],
			)
			&& $this->supportsActivityProperties(
				'HumanResourcesGetAiReportUsersActivity',
				'CBPHumanResourcesGetAiReportUsersActivity',
				['Users'],
			)
			&& $this->supportsActivitySettings(
				'ImBotMessageActivity',
				'CBPImBotMessageActivity',
				['messageBlocksJson'],
			)
			&& $this->supportsActivitySettings(
				'SaveReportActivity',
				'CBPSaveReportActivity',
				['RecordId', 'ConvertMarkdown'],
			)
			&& $this->supportsActivitySettings(
				'SaveDayPlanActivity',
				'CBPSaveDayPlanActivity',
				['RecordId', 'ConvertMarkdown'],
			)
		;
	}

	/**
	 * The template excludes baskets by their full sets, counts the rest of a basket for the line of the
	 * remainder and styles the items by node inputs: an older node would silently drop all of it.
	 */
	private function supportsProviderCapabilities(string $tasksClass, string $calendarClass): bool
	{
		return
			$this->supportsActivitySettings('TasksGetInfoActivity', $tasksClass, ['ExcludedTaskIds'])
			&& $this->supportsActivityInputs(
				'TasksGetInfoActivity',
				$tasksClass,
				['TaskOrderField', 'TaskOrderDirection', 'TaskTotalLimit', 'ItemColor'],
			)
			&& $this->supportsActivityProperties(
				'TasksGetInfoActivity',
				$tasksClass,
				[
					'COUNTER_TASKS_INFO',
					'TASKS_TITLES_BB_LIST',
					'TASKS_BLOCK_ITEMS_JSON',
					'TASK_IDS',
					'TASKS_INFO_ALL_IDS',
					'TASKS_INFO_TOTAL_COUNT',
					'TASKS_INFO_TOTAL_EXCEEDED',
					'TASKS_INFO_LIST_URL',
					'TASKS_INFO_HAS_MORE',
					'Succeeded',
				],
			)
			&& $this->supportsActivitySettings('CalendarGetInform', $calendarClass, ['ConfirmedCallParticipation'])
			&& $this->supportsActivityInputs(
				'CalendarGetInform',
				$calendarClass,
				['EventLimit', 'ItemColor', 'OverlapIconType', 'OverlapIconColor'],
			)
			&& $this->supportsActivityProperties(
				'CalendarGetInform',
				$calendarClass,
				[
					'EventsCount',
					'EVENTS_DETAILS_BB_LIST',
					'EVENTS_BLOCK_ITEMS_JSON',
					'EventsHaveOverlaps',
					'EventsTruncated',
					'Succeeded',
				],
			)
		;
	}

	private function includeActivity(string $activityCode, string $className): bool
	{
		if (class_exists($className, false))
		{
			return true;
		}

		try
		{
			return \CBPActivity::includeActivityFile($activityCode) && class_exists($className, false);
		}
		catch (\Throwable)
		{
			return false;
		}
	}

	private function supportsActivitySettings(
		string $activityCode,
		string $className,
		array $requiredSettings,
	): bool
	{
		if (!$this->includeActivity($activityCode, $className))
		{
			return false;
		}

		try
		{
			$settings = $className::getAiPassthroughSettingNames([]);
		}
		catch (\Throwable)
		{
			return false;
		}

		return array_diff($requiredSettings, $settings) === [];
	}

	/**
	 * Settings the template writes into activity Properties directly, unlike the AI passthrough ones.
	 * An unknown setting is silently dropped by CBPActivity::initializeFromArray(), so the template
	 * would run with the activity defaults instead of the configured ones.
	 */
	private function supportsActivityInputs(
		string $activityCode,
		string $className,
		array $requiredInputs,
	): bool
	{
		if (!$this->includeActivity($activityCode, $className))
		{
			return false;
		}

		try
		{
			$activity = new $className('CapabilityCheck');
		}
		catch (\Throwable)
		{
			return false;
		}

		foreach ($requiredInputs as $input)
		{
			if (!$activity->isPropertyExists($input))
			{
				return false;
			}
		}

		return true;
	}

	private function supportsActivityProperties(
		string $activityCode,
		string $className,
		array $requiredProperties,
	): bool
	{
		if (!$this->includeActivity($activityCode, $className))
		{
			return false;
		}

		try
		{
			$properties = (new $className('CapabilityCheck'))->getPropertiesTypes();
			$description = \CBPRuntime::getRuntime()->getActivityDescription($activityCode);
		}
		catch (\Throwable)
		{
			return false;
		}

		return
			is_array($description)
			&& array_diff($requiredProperties, array_keys($properties)) === []
			&& array_diff($requiredProperties, array_keys($description['RETURN'] ?? [])) === []
		;
	}
};
