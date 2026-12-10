<?php

if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
	die();
}

/** @var CMain $APPLICATION */
/** @var array $arResult */

$workflow = $arResult['workflow'] ?? [];

$workflowId = $workflow['workflowId'] ?? null;

$task = $workflow['task'] ?? null;
$isMyTask = $arResult['isMyTask'] ?? null;
$useAirDesign = (bool)($arResult['viewData']['useAirDesign'] ?? false);

$taskButtons = $isMyTask ? ($task['controls']['buttons'] ?? null) : null;
$taskFields = $isMyTask ? ($task['controls']['fields'] ?? null) : null;

$canDelegate = ($task
	&& $task['isRunning']
	&& (int)$task['delegationType'] !== CBPTaskDelegationType::ExactlyNone
	&& ($arResult['isAdmin'] || (int)$task['delegationType'] !== CBPTaskDelegationType::None)
);

use Bitrix\Main\Localization\Loc;
use Bitrix\Main\Loader;

\Bitrix\Main\UI\Extension::load([
	'ui.buttons',
	'ui.forms',
	'ui.layout-form',
	'ui.tabs',
	'main.core',
	'ui.alerts',
	'ui.dialogs.messagebox',
	'bizproc.workflow.timeline',
	'bizproc.task.dependent-fields',
	'ui.hint',
	'bizproc.a11y',
]);

if ($useAirDesign)
{
	// the script of the card loads the navigation and the warning on demand: loaded here, they answer at once
	\Bitrix\Main\UI\Extension::load([
		'ui.system.typography',
		'ui.navigationpanel',
		'ui.system.alert',
	]);
}
?>

<div class="bp-workflow-info__wrapper<?= $useAirDesign ? ' --air' : '' ?>">
	<div class="bp-workflow-info__main">
<?php if ($useAirDesign): ?>
<?php include __DIR__ . '/air/title.php'; ?>
<?php else: ?>
		<div class="bp-workflow-info__title">
			<span class="bp-workflow-info__title-inner"><?= htmlspecialcharsbx($workflow['typeName'] ?? '') ?></span>
<!--			<span class="bp-workflow-info__copy-btn"></span>-->
		</div>
<?php endif; ?>
		<div class="bp-workflow-info__content">
<?php if ($useAirDesign): ?>
<?php include __DIR__ . '/air/tabs.php'; ?>
<?php include __DIR__ . '/air/observers.php'; ?>
<?php else: ?>
			<div class="bp-workflow-info__tabs">
				<div class="ui-tabs__tabs-header-container" role="navigation" aria-label="<?= htmlspecialcharsbx(Loc::getMessage('BPWFI_SLIDER_TABS_NAV_LABEL')) ?>">
					<span class="ui-tabs__tab-header-container --header-active" aria-current="true">
						<span><?= $task ? Loc::getMessage('BPWFI_SLIDER_TASK') : Loc::getMessage('BPWFI_SLIDER_PROCESS') ?></span>
					</span>
					<span class="ui-tabs__tab-header-container">
						<span data-role="wfi-timeline-tab" aria-haspopup="dialog" data-testid="workflow-info-timeline-tab" onclick="BX.Bizproc.Workflow.Timeline.open({ workflowId: '<?= CUtil::JSEscape($workflowId) ?>' });"><?= Loc::getMessage('BPWFI_SLIDER_TIMELINE_MSGVER_1') ?></span>
					</span>
					<span class="ui-tabs__tab-header-container">
						<a href="<?= htmlspecialcharsbx($workflow['documentUrl']) ?>" target="_blank" class="bizproc-a11y-focusable" style="color: var(--ui-color-base-90);"><?= Loc::getMessage('BPWFI_SLIDER_DOCUMENT') ?></a>
					</span>
				</div>
				<?php if (!$isMyTask): ?>
					<div class="bp-workflow-info__warning">
						<div class="ui-alert ui-alert-icon-danger ui-alert-primary">
							<span class="ui-alert-message"><?= htmlspecialcharsbx(
								$task
									? Loc::getMessage('BPWFI_SLIDER_NOT_MY_TASK', ['#USER#' => $workflow['userName']])
									: Loc::getMessage('BPWFI_SLIDER_NOT_MY_PROCESS', ['#USER#' => $workflow['userName']])
							) ?></span>
						</div>
					</div>
				<?php endif; ?>
				<div class="ui-tabs__tabs-body-container">
					<div class="bp-workflow-info__tabs-inner">
						<div class="bp-workflow-info__tabs-block">
							<div class="bp-workflow-info__label"><?= Loc::getMessage('BPWFI_SLIDER_NAME') ?></div>
							<div class="bp-workflow-info__subject" data-testid="workflow-info-task-name"><?= htmlspecialcharsbx($workflow['name'] ?? '') ?></div>
						</div>
						<div class="bp-workflow-info__tabs-block">
							<div class="bp-workflow-info__label"><?= Loc::getMessage('BPWFI_SLIDER_TYPE') ?></div>
							<div class="bp-workflow-info__text"><?= htmlspecialcharsbx($workflow['typeName'] ?? '') ?></div>
						</div>
						<?php $description = $workflow['description'] ?? ''; ?>
						<div class="bp-workflow-info__tabs-block<?= !$description ? ' block-hidden' : ''?>">
							<div class="bp-workflow-info__label"><?= Loc::getMessage('BPWFI_SLIDER_DESCRIPTION') ?></div>
							<div class="bp-workflow-info__desc">
								<div class="bp-workflow-info__desc-inner">
									<?= $description ?>
								</div>
							</div>
						</div>
					</div>
				</div>
				<?php
				$autoDecision = ($task && !$task['isRunning']) ? ($task['autoDecision'] ?? null) : null;
				$autoDecisionText = match ($autoDecision)
				{
					'yes' => Loc::getMessage('BPWFI_SLIDER_AUTO_APPROVED'),
					'no' => Loc::getMessage('BPWFI_SLIDER_AUTO_REJECTED'),
					default => null,
				};
				?>
				<?php if ($autoDecisionText): ?>
					<div class="ui-tabs__tabs-body-container">
						<div class="bp-workflow-info__tabs-inner">
							<div class="bp-workflow-info__tabs-block" data-testid="workflow-info-task-auto-decision">
								<div class="bp-workflow-info__label"><?= Loc::getMessage('BPWFI_SLIDER_RESULT') ?></div>
								<div class="bp-workflow-info__subject"><?=
									htmlspecialcharsbx($autoDecisionText)
								?></div>
							</div>
						</div>
					</div>
				<?php endif ?>
				<?php if (!$task): ?>
					<div class="ui-tabs__tabs-body-container">
						<div class="bp-workflow-info__tabs-inner" data-role="bp-workflow-result">
							<div class="bp-workflow-info__tabs-block">
								<div class="bp-workflow-info__label"><?= Loc::getMessage('BPWFI_SLIDER_MODIFIED') ?></div>
								<div class="bp-workflow-info__text"><?= htmlspecialcharsbx($workflow['modified'] ?? '') ?></div>
							</div>
							<div class="bp-workflow-info__tabs-block">
								<div class="bp-workflow-info__label"><?= Loc::getMessage('BPWFI_SLIDER_STATUS') ?></div>
								<div class="bp-workflow-info__subject"><?= htmlspecialcharsbx($workflow['status'] ?? '') ?></div>
							</div>
						</div>
					</div>
				<?php endif ?>
			</div>
<?php endif; ?>
			<?php
				$documentService = CBPRuntime::getRuntime()->getDocumentService();
				$documentType = $arResult['documentType'];
				$taskId = (int)($task['id'] ?? 0);
			?>
			<div class="bp-workflow-info__editor<?= !$taskFields ? ' block-hidden' : ''?>">
				<div class="bp-workflow-info__editor-title"><?= Loc::getMessage('BPWFI_SLIDER_FIELDS_TITLE') ?></div>
				<form class="ui-form" name="task-form" data-testid="workflow-info-task-form" enctype="multipart/form-data">
					<?php
					if ($taskFields):
					foreach ($taskFields as $field):
						$cid = str_replace('[]', '', $field['Id']);
						$field = \Bitrix\Bizproc\BaseType\File::fillTaskIdSetting(
							$documentService,
							$documentType,
							$field,
							$taskId
						);
						?>
						<div class="ui-form-row" data-cid="<?= htmlspecialcharsbx($cid) ?>" data-testid="workflow-info-task-field-<?= htmlspecialcharsbx($cid) ?>">
							<div class="ui-form-label <?= $field['Required'] ? '--required' : '' ?>">
								<div class="ui-ctl-label-text"><?= htmlspecialcharsbx(CBPHelper::stringify($field['Name'])) ?><?php
									$fieldDescription = trim((string)($field['Description'] ?? ''));
									if ($fieldDescription !== ''):
									?><span class="bp-workflow-info__field-hint" data-testid="task-field-hint" data-hint="<?= htmlspecialcharsbx($fieldDescription) ?>"></span><?php endif; ?></div>
							</div>
							<div class="ui-form-content">
								<?= $documentService->getFieldInputControl(
									$documentType,
									$field,
									$field['FieldId'] ?? $field['Id'],
									$field['Default'] ?? null,
									false,
									true
								); ?>
<!--								<div class="ui-form-notice">error</div>-->
							</div>
						</div>
					<?php endforeach; ?>
					<?php endif; ?>
				</form>
			</div>
		</div>
	</div>
	<?php
	// Nothing of the chat is built for a portal the feature is off on: the discussion is the forum
	// comments with their form, as it was before, and the payload of the chat is not collected at all.
	$isWorkflowChatEnabled = (bool)($arResult['isWorkflowChatEnabled'] ?? false);
	$workflowChat = $isWorkflowChatEnabled ? ($arResult['workflowChat'] ?? null) : null;

	$all = 0;
	$hasChat = false;
	$hasLegacyComments = false;
	if ($isWorkflowChatEnabled)
	{
		$all = (int)($workflowChat['counter']['all'] ?? 0);
		$hasChat = (int)($workflowChat['chatId'] ?? 0) > 0;
		$hasLegacyComments = (bool)($workflowChat['hasLegacyComments'] ?? false);
	}
	elseif (Loader::includeModule('forum'))
	{
		$topic = \CForumTopic::getList([], ['XML_ID' => 'WF_' . $workflowId])->fetch() ?: [];
		$all = (int)($topic['POSTS'] ?? 0);
	}

	// The counter of the chat branch also counts the comments of the forum, and a process that has only those
	// has no chat yet - nothing is mounted until a person turns to the discussion, so the banner stands in front.
	$isDiscussionEmpty = $isWorkflowChatEnabled ? (!$hasChat || $all === 0) : $all === 0;
	?>
	<?php
	$commentsModifiers = [];
	if ($isDiscussionEmpty)
	{
		$commentsModifiers[] = '--empty';
	}
	if ($isWorkflowChatEnabled)
	{
		$commentsModifiers[] = '--chat';
	}
	if ($taskButtons || $canDelegate)
	{
		$commentsModifiers[] = '--with-buttons';
	}
	?>
	<div class="bp-workflow-info__comments <?= implode(' ', $commentsModifiers) ?>">
		<?php if (!$isWorkflowChatEnabled): ?>
		<div class="bp-workflow-info__subtitle_outer">
			<div class="bp-workflow-info__subtitle">
				<div class="bp-workflow-info__subtitle-inner"><?= Loc::getMessage('BPWFI_SLIDER_DISCUSSION_TITLE') ?></div>
				<span class="bp-workflow-info__count"><?= $all
						? Loc::getMessage('BPWFI_SLIDER_DISCUSSION_COMMENTS_COUNT', ['#COMMENTS_COUNT#' => $all])
						: Loc::getMessage('BPWFI_SLIDER_DISCUSSION_ZERO_COMMENTS_COUNT')
					?></span>
			</div>
		</div>
		<?php endif; ?>
		<?php if ($isDiscussionEmpty):
			$isLegacyBanner = $isWorkflowChatEnabled && !$hasChat && $hasLegacyComments;
		?>
		<div class="bp-workflow-info__comment-block" data-testid="workflow-info-discussion-banner">
			<div class="bp-workflow-info__banner">
				<div class="bp-workflow-info__banner-logo"></div>
				<div class="bp-workflow-info__banner-title"><?= Loc::getMessage(
					$isLegacyBanner ? 'BPWFI_SLIDER_BANNER_LEGACY_TITLE' : 'BPWFI_SLIDER_BANNER_TITLE'
				) ?></div>
					<div class="bp-workflow-info__banner-text"><?= Loc::getMessage(
						$isLegacyBanner ? 'BPWFI_SLIDER_BANNER_LEGACY_BODY' : 'BPWFI_SLIDER_BANNER_BODY'
					) ?></div>
				<?php if ($isWorkflowChatEnabled): ?>
				<button
					type="button"
					class="ui-btn ui-btn-primary ui-btn-md bp-workflow-info__banner-action"
					data-role="workflow-chat-open"
					data-testid="workflow-info-open-discussion"
				><?= Loc::getMessage('BPWFI_SLIDER_BANNER_OPEN_DISCUSSION') ?></button>
				<?php endif; ?>
			</div>
		</div>
		<?php endif; ?>
		<?php if ($isWorkflowChatEnabled): ?>
		<div class="bp-workflow-info__comment-block_chat" data-role="workflow-chat" data-testid="workflow-info-chat"></div>
		<?php else: ?>
		<div class="bp-workflow-info__comment-block_forum" data-testid="workflow-info-comments-forum" onclick="BX.Dom.removeClass(document.querySelector('.bp-workflow-info__comments'), '--empty')">
			<?php $APPLICATION->IncludeComponent("bitrix:forum.comments", "bitrix24", [
					"FORUM_ID" => CBPHelper::getForumId(),
					"ENTITY_TYPE" => "WF",
					"ENTITY_ID" => CBPStateService::getWorkflowIntegerId($workflowId),
					"ENTITY_XML_ID" => "WF_" . $workflowId,
					"PERMISSION" => "M",
					"URL_TEMPLATES_PROFILE_VIEW" => "/company/personal/user/#user_id#/",
					"SHOW_RATING" => "Y",
					"SHOW_LINK_TO_MESSAGE" => "N",
					"BIND_VIEWER" => "Y",
					'LHE' => [
						'copilotParams' => [],
						'isCopilotEnabled' => false,
					],
				],
				false,
				['HIDE_ICONS' => 'Y']
			); ?>
		</div>
		<?php endif; ?>
		<?php if ($taskButtons || $canDelegate):

			$APPLICATION->IncludeComponent('bitrix:ui.button.panel', '', [
				'BUTTONS' => [
					[
						'TYPE' => 'custom',
						'LAYOUT' => '<div data-role="buttons-panel" data-testid="workflow-info-task-buttons"></div>'
					]
				],
			]);
		endif; ?>
	</div>
</div>

<?php
// the type of Bitrix\Bizproc\BaseType the control was drawn by, so an alias of a type is known on the client too
$taskFieldsForJs = null;

if (is_array($taskFields))
{
	$taskFieldsForJs = [];

	foreach ($taskFields as $field)
	{
		$fieldTypeObject = (string)($field['Type'] ?? '') === ''
			? null
			: $documentService->getFieldTypeObject($documentType, $field)
		;

		if ($fieldTypeObject)
		{
			$field['BaseType'] = $fieldTypeObject->getBaseType();
		}

		$taskFieldsForJs[] = $field;
	}
}
?>

<script>
	BX.ready(() => {
		BX.SidePanel.Instance.getSliderByWindow(window)?.setPrintable(true);
		BX.SidePanel.Instance.getSliderByWindow(window)?.setTitle('<?= CUtil::JSEscape(($workflow['typeName'] ?? Loc::getMessage('BPWFI_SLIDER_TASK'))) ?>');

		BX.message({
			BPWFI_SLIDER_BUTTON_DELEGATE: '<?= CUtil::JSEscape(Loc::getMessage('BPWFI_SLIDER_BUTTON_DELEGATE')) ?>',
			BPWFI_SLIDER_CONFIRM_TITLE: '<?= CUtil::JSEscape(Loc::getMessage('BPWFI_SLIDER_CONFIRM_TITLE')) ?>',
			BPWFI_SLIDER_CONFIRM_DESCRIPTION: '<?= CUtil::JSEscape(Loc::getMessage('BPWFI_SLIDER_CONFIRM_DESCRIPTION')) ?>',
			BPWFI_SLIDER_CONFIRM_ACCEPT: '<?= CUtil::JSEscape(Loc::getMessage('BPWFI_SLIDER_CONFIRM_ACCEPT')) ?>',
			BPWFI_SLIDER_CONFIRM_CANCEL: '<?= CUtil::JSEscape(Loc::getMessage('BPWFI_SLIDER_CONFIRM_CANCEL')) ?>',
			BPWFI_SLIDER_ARGUMENT_NULL: '<?= CUtil::JSEscape(Loc::getMessage('BPWFI_SLIDER_ARGUMENT_NULL')) ?>',
			BPWFI_SLIDER_DECISIONS_BUSY: '<?= CUtil::JSEscape(Loc::getMessage('BPWFI_SLIDER_DECISIONS_BUSY')) ?>',
			BPWFI_SLIDER_ARGUMENT_INVALID_FORMAT: '<?= CUtil::JSEscape(Loc::getMessage('BPWFI_SLIDER_ARGUMENT_INVALID_FORMAT')) ?>',
			BPWFI_SLIDER_DECISIONS_READY: '<?= CUtil::JSEscape(Loc::getMessage('BPWFI_SLIDER_DECISIONS_READY')) ?>',
			BPWFI_SLIDER_FILE_CONTROL_ERROR: '<?= CUtil::JSEscape(Loc::getMessage('BPWFI_SLIDER_FILE_CONTROL_ERROR')) ?>',
			<?php if ($isWorkflowChatEnabled): ?>
			BPWFI_SLIDER_DISCUSSION_ERROR: '<?= CUtil::JSEscape(Loc::getMessage('BPWFI_SLIDER_DISCUSSION_ERROR')) ?>',
			<?php endif; ?>
		});
		BX.Bizproc.Component.WorkflowInfo.Instance = new BX.Bizproc.Component.WorkflowInfo({
			currentUserId: BX.message('USER_ID'),
			workflowId: '<?= CUtil::JSEscape($workflowId) ?>',
			taskId: <?= (int)($task['id'] ?? 0) ?>,
			taskUserId: <?= (int)($task['userId'] ?? 0) ?>,
			taskButtons: <?= \Bitrix\Main\Web\Json::encode($taskButtons) ?>,
			taskForm: document.forms['task-form'],
			taskFields: <?= \Bitrix\Main\Web\Json::encode($taskFieldsForJs) ?>,
			validationOptions: <?= \Bitrix\Main\Web\Json::encode([
				'dateFormat' => FORMAT_DATE,
				'dateTimeFormat' => FORMAT_DATETIME,
				'shortTimeFormat' => \Bitrix\Main\Application::getInstance()->getContext()->getCulture()->getShortTimeFormat(),
				'userGroups' => $documentType ? CBPDocument::GetAllowableUserGroups($documentType) : [],
			]) ?>,
			taskName: '<?= CUtil::JSEscape($workflow['name'] ?? '') ?>',
			buttonsPanel: document.querySelector('[data-role="buttons-panel"]'),
			workflowContent: document.querySelector('.bp-workflow-info__content'),
			canDelegateTask: <?= $canDelegate ? 'true' : 'false' ?>,
			workflowResult: <?= \Bitrix\Main\Web\Json::encode($workflow['result']) ?>,
			fastClose: <?= $arResult['fastClose'] ? 'true' : 'false' ?>,
			saveVariables: <?= ($task && $task['saveVariables']) ? 'true' : 'false' ?>,
			commentRequired: '<?= CUtil::JSEscape($task['commentRequired'] ?? 'N') ?>',
			canUseHumanResources: <?= \Bitrix\Main\ModuleManager::isModuleInstalled('humanresources') ? 'true' : 'false' ?>,
			useAirDesign: <?= $useAirDesign ? 'true' : 'false' ?>,
<?php if (isset($workflow['observers'])): ?>
			observers: <?= \Bitrix\Main\Web\Json::encode($workflow['observers']) ?>,
			viewedUserId: <?= (int)($arResult['viewedUserId'] ?? 0) ?>,
<?php endif; ?>
			<?php if ($isWorkflowChatEnabled): ?>
			commentsBlock: document.querySelector('.bp-workflow-info__comments'),
			workflowChat: <?= \Bitrix\Main\Web\Json::encode($workflowChat) ?>,
			<?php endif; ?>
		});
		BX.Bizproc.Component.WorkflowInfo.Instance.init();
	})
</script>
