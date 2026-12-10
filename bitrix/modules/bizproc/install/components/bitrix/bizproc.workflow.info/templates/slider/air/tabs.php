<?php

if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
	die();
}

use Bitrix\Main\Localization\Loc;
use Bitrix\Main\Web\Json;
use Bitrix\UI\Typography\Text;

/** @var array $workflow */
/** @var array|null $task */
/** @var bool|null $isMyTask */
/** @var string|null $workflowId */

Loc::loadMessages(dirname(__DIR__) . '/template.php');

// the navigation and the warning of the design system are mounted by the script of the card from these data
$airTabs = [
	'current' => $task ? 'task' : 'process',
	'label' => (string)Loc::getMessage('BPWFI_SLIDER_TABS_NAV_LABEL'),
	'items' => [
		[
			'id' => 'main',
			'text' => (string)Loc::getMessage($task ? 'BPWFI_SLIDER_TASK' : 'BPWFI_SLIDER_PROCESS'),
		],
		[
			'id' => 'timeline',
			'text' => (string)Loc::getMessage('BPWFI_SLIDER_TIMELINE_MSGVER_1'),
			'workflowId' => (string)$workflowId,
		],
		[
			'id' => 'document',
			'text' => (string)Loc::getMessage('BPWFI_SLIDER_DOCUMENT'),
			'href' => (string)($workflow['documentUrl'] ?? ''),
		],
	],
];

$airLabel = static fn(string $code): string => Text::render(
	size: 'sm',
	tag: 'div',
	className: 'bp-workflow-info__label',
	content: (string)Loc::getMessage($code),
);

// the script of the card writes the name of the next task into the first subject as plain text, so the subject is
// drawn as the text of ui (xl, accent) by hand: it carries the hook of the tests, which Text::render has no room for
$airName = (string)($workflow['name'] ?? '');

$airAlert = '';
if (!$isMyTask)
{
	$airAlert = $task
		? Loc::getMessage('BPWFI_SLIDER_NOT_MY_TASK', ['#USER#' => $workflow['userName']])
		: Loc::getMessage('BPWFI_SLIDER_NOT_MY_PROCESS', ['#USER#' => $workflow['userName']])
	;
}

$description = $workflow['description'] ?? '';

$airAutoDecision = ($task && !($task['isRunning'] ?? false)) ? ($task['autoDecision'] ?? null) : null;
$airAutoDecisionText = match ($airAutoDecision)
{
	'yes' => (string)Loc::getMessage('BPWFI_SLIDER_AUTO_APPROVED'),
	'no' => (string)Loc::getMessage('BPWFI_SLIDER_AUTO_REJECTED'),
	default => '',
};
?>
			<div class="bp-workflow-info__tabs">
				<div
					class="bp-workflow-info__nav"
					data-role="bp-air-tabs"
					data-tabs="<?= htmlspecialcharsbx(Json::encode($airTabs)) ?>"
				></div>
				<?php if (!$isMyTask): ?>
					<div
						class="bp-workflow-info__warning"
						data-role="bp-air-alert"
						data-message="<?= htmlspecialcharsbx($airAlert) ?>"
					></div>
				<?php endif; ?>
				<div class="bp-workflow-info__section">
					<div class="bp-workflow-info__tabs-inner">
						<div class="bp-workflow-info__tabs-block">
							<?= $airLabel('BPWFI_SLIDER_NAME') ?>
							<div
								data-testid="workflow-info-task-name"
								class="ui-text --xl --accent bp-workflow-info__subject"
							><?= htmlspecialcharsbx($airName) ?></div>
						</div>
						<div class="bp-workflow-info__tabs-block">
							<?= $airLabel('BPWFI_SLIDER_TYPE') ?>
							<?= Text::render(
								tag: 'div',
								className: 'bp-workflow-info__text',
								content: (string)($workflow['typeName'] ?? ''),
							) ?>
						</div>
						<div class="bp-workflow-info__tabs-block<?= !$description ? ' block-hidden' : '' ?>">
							<?= $airLabel('BPWFI_SLIDER_DESCRIPTION') ?>
							<div class="bp-workflow-info__desc">
								<div class="bp-workflow-info__desc-inner">
									<?= $description ?>
								</div>
							</div>
						</div>
					</div>
				</div>
				<?php if ($airAutoDecisionText !== ''): ?>
					<div class="bp-workflow-info__section">
						<div class="bp-workflow-info__tabs-inner">
							<div class="bp-workflow-info__tabs-block" data-testid="workflow-info-task-auto-decision">
								<?= $airLabel('BPWFI_SLIDER_RESULT') ?>
								<?= Text::render(
									size: 'xl',
									accent: true,
									tag: 'div',
									className: 'bp-workflow-info__subject',
									content: $airAutoDecisionText,
								) ?>
							</div>
						</div>
					</div>
				<?php endif ?>
				<?php if (!$task): ?>
					<div class="bp-workflow-info__section">
						<div class="bp-workflow-info__tabs-inner" data-role="bp-workflow-result">
							<div class="bp-workflow-info__tabs-block">
								<?= $airLabel('BPWFI_SLIDER_MODIFIED') ?>
								<?= Text::render(
									tag: 'div',
									className: 'bp-workflow-info__text',
									content: (string)($workflow['modified'] ?? ''),
								) ?>
							</div>
							<div class="bp-workflow-info__tabs-block">
								<?= $airLabel('BPWFI_SLIDER_STATUS') ?>
								<?= Text::render(
									size: 'xl',
									accent: true,
									tag: 'div',
									className: 'bp-workflow-info__subject',
									content: (string)($workflow['status'] ?? ''),
								) ?>
							</div>
						</div>
					</div>
				<?php endif ?>
			</div>
