<?php
if (!defined("B_PROLOG_INCLUDED") || B_PROLOG_INCLUDED !== true)
{
	die();
}

if (!defined('NO_AGENT_STATISTIC'))
{
	define("NO_AGENT_STATISTIC","Y");
}
if (!defined('NO_AGENT_CHECK'))
{
	define('NO_AGENT_CHECK', true);
}
if (!defined('DisableEventsCheck'))
{
	define('DisableEventsCheck', true);
}

use Bitrix\Crm\Service\Container;
use Bitrix\Main\Loader;
use Bitrix\Main\Localization\Loc;
use Bitrix\Tasks\Flow\FlowFeature;
use Bitrix\Tasks\Integration\SocialNetwork\Group;
use Bitrix\Tasks\Provider\TasksUFManager;
use Bitrix\Tasks\Util\User;

Loc::loadMessages(__DIR__ . '/template.php');
Loc::loadMessages(__DIR__ . '/export_excel.php');

/** @var $APPLICATION CMain */
/** @var array $arResult */
/** @var array $arParams */
/** @var $component CBitrixComponent */
/** @var $this CBitrixComponentTemplate */



$APPLICATION->RestartBuffer();

header('Content-Description: File Transfer');
header("Content-Type: application/force-download");
header("Content-Type: application/octet-stream");
header("Content-Type: application/download");
header('Content-Disposition: attachment; filename="tasks.xls"');
header('Content-Transfer-Encoding: binary');
header('Expires: 0');
header('Cache-Control: must-revalidate, post-check=0, pre-check=0');
header('Pragma: public');

$userCache = [];
$groupCache = [];
$isFirstPage = $arResult['CURRENT_PAGE'] === 1;
$columnsToIgnore = ['FLAG_COMPLETE', 'RESPONSIBLE_ID', 'CREATED_BY'];
$locMap = [
	'PARENT_ID' => 'BASE_ID',
	'PARENT_TITLE' => 'BASE_TITLE',
	'RESPONSIBLE_NAME' => 'ASSIGNEE_NAME',
	'START_DATE_PLAN' => 'START_DATE_PLAN',
	'END_DATE_PLAN' => 'END_DATE_PLAN',
];

$columns = $arParams['COLUMNS'];
$checkListLineWidth = 69;
$checkListRootLineWidth = intdiv($checkListLineWidth * 10, 11);
$checkListVisualLineHeight = 14.5;
$checkListMaxRowHeight = 406;
$checkListMaxLineCountPerRow = 28;
$checkListIndentSize = 4;
$checkListIndent = str_repeat('&nbsp;', $checkListIndentSize);
$calculateCheckListLineCount = static function (string $html, int $depth, bool $isRoot) use (
	$checkListLineWidth,
	$checkListRootLineWidth,
	$checkListIndentSize,
): float
{
	$lineCount = 0;
	$indentDepth = max(0, $depth - 1);
	$indentWidth = $indentDepth * $checkListIndentSize;
	$lineWidth = $isRoot ? $checkListRootLineWidth : $checkListLineWidth;
	$availableLineWidth = max(1, $lineWidth - $indentWidth);
	$textLines = preg_split('/\R/u', htmlspecialchars_decode(strip_tags($html), ENT_QUOTES)) ?: [''];

	foreach ($textLines as $textLine)
	{
		$words = preg_split('/\s+/u', trim($textLine), -1, PREG_SPLIT_NO_EMPTY) ?: [];
		$visualLineCount = 1;
		$currentLineWidth = 0;
		foreach ($words as $word)
		{
			$wordWidth = mb_strwidth($word);
			$separatorWidth = $currentLineWidth > 0 ? 1 : 0;
			if ($currentLineWidth + $separatorWidth + $wordWidth <= $availableLineWidth)
			{
				$currentLineWidth += $separatorWidth + $wordWidth;

				continue;
			}

			if ($currentLineWidth > 0)
			{
				$visualLineCount++;
				$currentLineWidth = 0;
			}

			$fullWordLines = intdiv($wordWidth, $availableLineWidth);
			$wordRemainderWidth = $wordWidth % $availableLineWidth;
			$visualLineCount += $fullWordLines;
			$currentLineWidth = $wordRemainderWidth;
			if ($wordRemainderWidth === 0 && $fullWordLines > 0)
			{
				$visualLineCount--;
				$currentLineWidth = $availableLineWidth;
			}
		}

		$lineCount += $visualLineCount;
	}

	$lineCount = max(1, $lineCount);

	return $isRoot ? $lineCount * 11 / 10 : $lineCount;
};
if (array_key_exists('EXPORT_ALL', $arResult))
{
	$arParams['COLUMNS'] = array_unique($arParams['COLUMNS']);
	$columns = array_unique($arResult['EXPORT_COLUMNS']);
}

$exportColumns = [];
foreach ($columns as $field)
{
	if (in_array($field, $columnsToIgnore, true))
	{
		continue;
	}

	// todo: remove
	if ($field === 'FLOW' && !FlowFeature::isOn())
	{
		continue;
	}

	$localizedField = $locMap[$field] ?? $field;
	$header
		= Loc::getMessage("TASKS_EXCEL_{$localizedField}_MSGVER_1")
		?? Loc::getMessage("TASKS_EXCEL_{$localizedField}");
	if ($header === null && array_key_exists($localizedField, $arParams['UF']))
	{
		$header = $arParams['UF'][$localizedField]['EDIT_FORM_LABEL'];
	}

	if ($header === null)
	{
		continue;
	}

	$exportColumns[] = [
		'field' => $field,
		'header' => $header,
	];
}
$hasCheckListColumn = in_array('CHECKLIST_EXPORT', array_column($exportColumns, 'field'), true);

if ($isFirstPage):
?>

<meta http-equiv="Content-type" content="text/html;charset=<?=LANG_CHARSET ?>"/>

<table border="1" style="font-family:Calibri, Arial, sans-serif; font-size:10pt;">
	<colgroup>
		<?php foreach ($exportColumns as $column): ?>
			<col<?=$column['field'] === 'CHECKLIST_EXPORT' ? ' style="width:420px;"' : ''?>>
		<?php endforeach ?>
	</colgroup>
	<thead>
	<tr>
<?php endif; ?>

			<?php foreach ($exportColumns as $column):
				if ($isFirstPage):
					?><th><?=$column['header']?></th>
				<?php endif ?>
			<?php endforeach;?>

	<?php if ($isFirstPage):?>
	</tr>
	</thead>

	<tbody>
	<?php endif; ?>

	<?php foreach ($arResult['EXPORT_LIST'] as $task):
		$checkListLines = [];

		if ($hasCheckListColumn)
		{
			foreach ($task['CHECKLIST_EXPORT'] ?? [] as $line)
			{
				$depth = max(0, (int)$line['depth']);
				$indentDepth = max(0, $depth - 1);
				$isRoot = ($line['type'] ?? null) === 'root';
				foreach (preg_split('/\R/u', (string)$line['text']) ?: [''] as $text)
				{
					$html = str_repeat($checkListIndent, $indentDepth) . $text;
					if ($isRoot)
					{
						$html = '<span style="font-family:Calibri, Arial, sans-serif; font-size:11pt; font-weight:bold;">'
							. $html
							. '</span>';
					}

					$checkListLines[] = [
						'html' => $html,
						'lineCount' => $calculateCheckListLineCount($text, $depth, $isRoot),
					];
				}
			}
		}

		$hasCheckList = $checkListLines !== [];
		$checkListLineCount = array_sum(array_column($checkListLines, 'lineCount'));
		$checkListRowSpan = $hasCheckList
			? (int)ceil($checkListLineCount / $checkListMaxLineCountPerRow)
			: 1;
		$checkListLastRowLineCount = $checkListLineCount
			- ($checkListRowSpan - 1) * $checkListMaxLineCountPerRow;
		$taskCellAttributes = $hasCheckList
			? ' rowspan="' . $checkListRowSpan . '" style="vertical-align:top;"'
			: '';
		$firstRowAttributes = $checkListRowSpan > 1
			? ' style="height:' . $checkListMaxRowHeight . 'pt;"'
			: '';
	?>
		<tr<?=$firstRowAttributes?>>
			<?php
			foreach ($exportColumns as $column)
			{
				$field = $column['field'];

				if ($field === 'CHECKLIST_EXPORT')
				{
					echo '<td'
						. ($hasCheckList ? ' rowspan="' . $checkListRowSpan . '"' : '')
						. ' style="white-space:pre-wrap; vertical-align:top; mso-number-format:\'\\@\';">'
						. implode('<br style="mso-data-placement:same-cell;">', array_column($checkListLines, 'html'))
						. '</td>';

					continue;
				}

				$prefix = '';
				$rawColumnValue = $task[$field] ?? '';
				$columnValue = $rawColumnValue;

				switch ($field)
				{
					case 'DESCRIPTION':
						$columnValue = CTextParser::clearAllTags(
							htmlspecialchars_decode($rawColumnValue, ENT_QUOTES),
						);

						break;

					case 'PARENT_TITLE':
					case 'TITLE':
						if (array_key_exists('__LEVEL', $task))
						{
							$prefix = str_repeat('&nbsp;&nbsp;&nbsp;', $task['__LEVEL']);
						}
						elseif (!is_null($columnValue) && preg_match('/^[0-9 \t]*$/', $columnValue))
						{
							// due to http://jabber.bx/view.php?id=39850
							$columnValue = $rawColumnValue . ' ';
						}

						break;

					case 'PARENT_ID':
						$columnValue = (int)$rawColumnValue === 0 ? '' : $rawColumnValue;

						break;

					case 'ORIGINATOR_NAME':
					case 'RESPONSIBLE_NAME':
						$map = [
							'ORIGINATOR_NAME' => 'CREATED_BY',
							'RESPONSIBLE_NAME' => 'RESPONSIBLE_ID',
						];
						$role = $map[$field];

						if (!array_key_exists($role, $task))
						{
							break;
						}

						$userId = $task[$role];
						if (!array_key_exists($userId, $userCache))
						{
							$userResult = CUser::GetByID($userId);
							if ($user = $userResult->GetNext())
							{
								$userCache[$userId] = htmlspecialchars_decode(
									tasksFormatNameShort(
										$user['NAME'],
										$user['LAST_NAME'],
										$user['LOGIN'],
										$user['SECOND_NAME'],
										$arParams['NAME_TEMPLATE'],
									),
								);
							}
						}

						$columnValue = $userCache[$userId];

						break;

					case 'A':
					case 'U':
						if (!$rawColumnValue)
						{
							$columnValue = '';

							break;
						}

						$columnValue = implode(', ', $rawColumnValue);

						break;

					case 'GROUP_NAME':
						if (!array_key_exists('GROUP_ID', $task))
						{
							break;
						}

						$groupId = $task['GROUP_ID'];
						if (!array_key_exists($groupId, $groupCache))
						{
							$group = Group::getData([$groupId]);
							$groupCache[$groupId] = htmlspecialcharsbx($group[$groupId]['NAME'] ?? '');
						}

						$columnValue = $groupCache[$groupId];

						break;

					case 'STAGE_ID':
						$columnValue = $task['STAGE_NAME'] ?? '';
						break;

					case 'PRIORITY':
						$columnValue = Loc::getMessage('TASKS_PRIORITY_' . $columnValue);

						break;

					case 'TAG':
						if (is_array($columnValue) && !empty($columnValue))
						{
							$columnValue = implode(', ', $columnValue);
						}

						break;

					case 'STATUS':
					case 'REAL_STATUS':
						$columnValue
							= Loc::getMessage('TASKS_STATUS_' . $task['REAL_STATUS'] . '_MSGVER_1')
							?? Loc::getMessage('TASKS_STATUS_' . $task['REAL_STATUS']);

					break;
					case 'MARK':
						$columnValue = Loc::getMessage('TASKS_MARK_' . ($columnValue ?: 'NONE'));

						break;

					case 'TIME_ESTIMATE':
					case 'TIME_SPENT_IN_LOGS':
						if ($columnValue)
						{
							$columnValue = sprintf(
								'%02d:%02d:%02d',
								floor($columnValue / 3600), // hours
								floor($columnValue / 60) % 60, // minutes
								$columnValue % 60, // seconds
							);
						}
						else
						{
							$columnValue = '';
						}

						break;

					case 'GROUP_ID':
						if ($columnValue && CSocNetGroup::CanUserViewGroup(User::getId(), $columnValue))
						{
							$group = CSocNetGroup::GetByID($columnValue);
							if ($group)
							{
								$columnValue = $group['NAME'];
							}
						}

						if (!$columnValue)
						{
							$columnValue = '';
						}

						break;

					case 'UF_CRM_TASK':
						if (!empty($columnValue) && Loader::includeModule('crm'))
						{
							sort($columnValue);

							$collection = [];
							foreach ($columnValue as $value)
							{
								[$type, $id] = explode('_', $value);
								$typeId = CCrmOwnerType::ResolveID(CCrmOwnerTypeAbbr::ResolveName($type));
								$title = CCrmOwnerType::GetCaption($typeId, $id);

								if (!isset($collection[$typeId]))
								{
									$collection[$typeId] = [];
								}
								if ($title)
								{
									$collection[$typeId][] = $title;
								}
							}

							ob_start();
							if (!empty($collection))
							{
								$previousTypeId = null;

								foreach ($collection as $typeId => $items)
								{
									if (empty($items))
									{
										continue;
									}

									if ($typeId !== $previousTypeId)
									{
										$factory = Container::getInstance()->getFactory($typeId);
										$typeTitle = ($factory ? $factory->getEntityDescription() : '');

										echo "{$typeTitle}: ";
									}

									$previousTypeId = $typeId;

									echo implode(', ', $items) . ';';
								}
							}
							$columnValue = ob_get_clean();
						}
						else
						{
							$columnValue = '';
						}

						break;

					default:
						if (str_contains($field, 'UF_'))
						{
							if (mb_strpos($field, 'UF_CRM_TASK_') === 0 && Loader::includeModule('crm'))
							{
								$titles = [];
								$values = $task['UF_CRM_TASK'] ?? '';
								$allNames = CCrmOwnerType::GetAllNames();
								$currentName = str_replace('UF_CRM_TASK_', '', $field);

								if (!is_array($values) || empty($values) || !in_array($currentName, $allNames, true))
								{
									break;
								}

								sort($values);

								foreach ($values as $value)
								{
									[$type, $id] = explode('_', $value);
									$name = CCrmOwnerTypeAbbr::ResolveName($type);

									if ($name === $currentName)
									{
										$typeId = CCrmOwnerType::ResolveID($name);
										$titles[] = CCrmOwnerType::GetCaption($typeId, $id);
									}
								}

								$columnValue = implode(', ', $titles);
							}
							else
							{
								$uf = TasksUFManager::getInstance()->get($field);
								if ($uf['USER_TYPE_ID'] === 'boolean')
								{
									$map = [
										'1' => 'Y',
										'0' => 'N',
									];

									$columnValue = $columnValue ? Loc::getMessage('TASKS_EXCEL_COLUMN_' . $map[$columnValue]) : '';
								}
								elseif (is_array($columnValue))
								{
									if (!empty($columnValue))
									{
										$columnValue = implode(', ', $columnValue);
									}
									else
									{
										$columnValue = '';
									}
								}
								elseif (in_array(strtoupper($columnValue), ['Y', 'N']))
								{
									$columnValue = Loc::getMessage('TASKS_EXCEL_COLUMN_' . $columnValue);
								}
							}

						}

						break;
				}

				echo '<td' . $taskCellAttributes . '>' . $prefix . htmlspecialcharsbx($columnValue) . '</td>';
			}
			?>
		</tr>
		<?php for ($row = 1; $row < $checkListRowSpan; $row++): ?>
		<tr style="height:<?=$row < $checkListRowSpan - 1
			? $checkListMaxRowHeight
			: round($checkListLastRowLineCount * $checkListVisualLineHeight, 2)?>pt;"></tr>
		<?php endfor; ?>
	<?php endforeach; ?>
	<?php if ($arResult['CURRENT_PAGE'] === $arResult['TOTAL_PAGES']): ?>
	</tbody>
</table>
<?php endif; ?>
