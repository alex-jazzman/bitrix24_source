<?php

define("NOT_CHECK_FILE_PERMISSIONS", true);
define("NO_KEEP_STATISTIC", true);
define("BX_STATISTIC_BUFFER_USED", false);

require_once $_SERVER["DOCUMENT_ROOT"]."/bitrix/modules/main/include/prolog_before.php";
require_once $_SERVER["DOCUMENT_ROOT"]."/bitrix/modules/main/interface/init_admin.php";

\Bitrix\Main\Loader::includeModule('bizproc');
\Bitrix\Main\Loader::includeModule('bizprocdesigner');
IncludeModuleLangFile(__FILE__);

\Bitrix\Main\Loader::includeModule('ui');
\Bitrix\Main\UI\Extension::load([
	'ui.alerts',
	'ui.icon-set.actions',
	'ui.buttons',
	'ui.design-tokens',
]);

if (empty($_POST['document_type']))
{
	CMain::FinalActions();
}

$document_type = $_POST['document_type'];

if (!defined('MODULE_ID') && isset($_POST['module_id']))
{
	define('MODULE_ID', $_POST['module_id']);
}
if (!defined('ENTITY') && isset($_POST['entity']))
{
	define('ENTITY', $_POST['entity']);
}

if (!defined('MODULE_ID') && !defined('ENTITY') && isset($_REQUEST['dts']))
{
	$dts = \CBPDocument::unSignDocumentType($_REQUEST['dts']);
	if ($dts)
	{
		define('MODULE_ID', $dts[0]);
		define('ENTITY', $dts[1]);
		$document_type = $dts[2];
	}
}

if (!defined('MODULE_ID') || !defined('ENTITY'))
{
	CMain::FinalActions();
}

$popupWindow = new CJSPopup(GetMessage("BIZPROC_AS_TITLE_1"));

$popupWindow->ShowTitlebar(GetMessage("BIZPROC_AS_TITLE_1"));

CBPHelper::decodeTemplatePostData($_POST);

$activityName = $_REQUEST['id'];
$activityType = $_REQUEST['activity'];
$documentType = [MODULE_ID, ENTITY, $document_type];

$currentSiteId = $_REQUEST['current_site_id'];

$popupWindow->StartDescription("bx-edit-settings");

if (!\Bitrix\Main\Loader::includeModule('bizprocdesigner'))
{
	echo '<div data-bizprocdesigner-settings-access-denied hidden></div>';
	$popupWindow->ShowError(GetMessage("ACCESS_DENIED"));
	CMain::FinalActions();
}

$pageAccess = new \Bitrix\BizprocDesigner\Internal\Service\Activity\ActivitySettingsPageAccess();
$isViewRequest = $pageAccess->isViewRequest($_POST);
$settingsOptions = is_array($_POST['options'] ?? null) ? $_POST['options'] : [];
$templateId = (int)($settingsOptions['templateId'] ?? 0);
$draftId = (int)($settingsOptions['draftId'] ?? 0);
$userId = (int)\Bitrix\Main\Engine\CurrentUser::get()->getId();
$canWrite = false;
$denyAccess = static function () use ($popupWindow): void {
	echo '<div data-bizprocdesigner-settings-access-denied hidden></div>';
	$popupWindow->ShowError(GetMessage('ACCESS_DENIED'));
	CMain::FinalActions();
};

if ($isViewRequest)
{
	$canWrite = $pageAccess->canOpen($_POST, $documentType, $userId);
}
elseif ($draftId !== 0 || array_key_exists('authoringDocumentType', $settingsOptions))
{
	$authoringDocumentType = $settingsOptions['authoringDocumentType'] ?? [];
	if (is_array($authoringDocumentType))
	{
		try
		{
			$accessResult = (new \Bitrix\BizprocDesigner\Internal\Service\Activity\SettingsAccess())->authorize(
				$templateId, $userId, $authoringDocumentType, $draftId,
			);
			$canWrite = $accessResult->isSuccess();
			if ($canWrite)
			{
				$accessData = $accessResult->getData();
				$draftId = (int)$accessData['draftId'];
				$contextActivityType = is_string($activityType) ? $activityType : '';
				$hasHostContext = array_key_exists('complexActivityName', $settingsOptions);
				if ($documentType !== $accessData['documentType'] || $hasHostContext)
				{
					$workflowTemplate = $_POST['arWorkflowTemplate'] ?? [];
					$node = CBPWorkflowTemplateLoader::FindActivityByName($workflowTemplate, $activityName);
					$complexActivityService = \Bitrix\Bizproc\Internal\Service\Container::instance()
						->getComplexActivityService()
					;
					$publishedDocumentType = $complexActivityService->getPublishedDocumentTypeForNode(
						$activityType, $node['Properties'] ?? [],
					);

					if ($hasHostContext)
					{
						$publishedDocumentType = null;
						$hostName = $settingsOptions['complexActivityName'] ?? null;
						$host = is_string($hostName) && $hostName !== ''
							? CBPWorkflowTemplateLoader::FindActivityByName($workflowTemplate, $hostName)
							: null;
						if (is_array($host) && is_string($host['Type'] ?? null))
						{
							$fixedHostDocumentType = $complexActivityService->getPublishedDocumentTypeForNode(
								$host['Type'], $host['Properties'] ?? [],
							);
							$hostDocumentType = $fixedHostDocumentType ?? $accessData['documentType'];
							$hostDescription = $complexActivityService->getActivityDescriptionByCode($host['Type']);
							$hostProperties = $hostDescription?->get('PROPERTIES');
							$baseAction = is_array($hostProperties) ? ($hostProperties['BaseSettingsAction'] ?? '') : '';
							$baseSettingsAllowed = is_string($baseAction) && $pageAccess->isBaseSettingsActionAllowed(
								$baseAction, $activityType, $hostDocumentType, $documentType,
							);

							$nestedActionAllowed = false;
							foreach ($complexActivityService->getCorrespondingNodeActionActivityByName(
								$host['Type'], $hostDocumentType,
							) as $action)
							{
								if (
									strcasecmp($action->getClass(), $activityType) === 0
									&& $pageAccess->isNestedActionDocumentTypeAllowed(
										$fixedHostDocumentType,
										$accessData['documentType'],
										$documentType,
										$action->getNodeActionSettingsDto()?->handlesDocument ?? false,
									)
								)
								{
									$nestedActionAllowed = true;

									break;
								}
							}

							if ($baseSettingsAllowed || $nestedActionAllowed)
							{
								$publishedDocumentType = $documentType;
								$contextActivityType = $host['Type'];
							}
						}
					}

					$canWrite = $publishedDocumentType === $documentType;
				}

				$canWrite = $canWrite && CBPDocument::CanUserOperateDocumentType(
					CBPCanUserOperateOperation::CreateWorkflow,
					$userId,
					$documentType,
					[
						'WorkflowTemplateId' => $templateId,
						'ActivityType' => $contextActivityType,
					],
				);
			}
		}
		catch (\Throwable)
		{
			$canWrite = false;
		}
	}
}
else
{
	$canWrite = CBPDocument::CanUserOperateDocumentType(
		CBPCanUserOperateOperation::CreateWorkflow,
		$userId,
		$documentType,
		[
			'WorkflowTemplateId' => $templateId,
			'ActivityType' => is_string($activityType) ? $activityType : '',
		],
	);
}

if (!$canWrite)
{
	$denyAccess();
}

if (!empty($_POST["save"]) && !$pageAccess->canSave($_POST))
{
	$denyAccess();
}

$runtime = CBPRuntime::GetRuntime();
$runtime->StartRuntime();

$arActivityDescription = $runtime->GetActivityDescription($activityType);
if ($arActivityDescription == null)
{
	CMain::FinalActions("Bad activity type!" . htmlspecialcharsbx($activityType));
}

if($arActivityDescription["DESCRIPTION"])
{
	echo htmlspecialcharsbx($arActivityDescription["DESCRIPTION"]);
}
else
{
	echo GetMessage("BIZPROC_AS_DESC_1");
}
?>
<button class="ui-btn ui-btn-link ui-btn-xs bizprocdesigner-activity-btn-more" data-role="activity-settings-more">
	<div class="ui-icon-set --more"></div>
</button>
<?php

$runtime->IncludeActivityFile($activityType);

$popupWindow->EndDescription();
$popupWindow->StartContent();

$arWorkflowTemplate = $_POST['arWorkflowTemplate'];
$arWorkflowParameters = $_POST['arWorkflowParameters'];
$arWorkflowVariables = $_POST['arWorkflowVariables'];
$arWorkflowConstants = $_POST['arWorkflowConstants'];

$hideEditorComment = ($_POST['options']['hideEditorComment'] ?? '') === 'Y';
// Asked for by a caller that edits the activity title of its own, outside this form.
$hideTitle = ($_POST['options']['hideTitle'] ?? '') === 'Y';

$arErrors = [];
$bShowId = false;

if (!empty($_POST["save"]) && check_bitrix_sessid())
{
	//TODO: Experimental
	$currentRequest = $_POST;
	$isActivated = $currentRequest['activated'] ?? 'Y';
	unset(
		$currentRequest['arWorkflowTemplate'],
		$currentRequest['arWorkflowParameters'],
		$currentRequest['arWorkflowVariables'],
		$currentRequest['arWorkflowConstants'],
		$currentRequest['activated'],
	);
	$currentRequest = \Bitrix\Bizproc\Automation\Helper::unConvertProperties($currentRequest, $documentType);

	$res = CBPActivity::savePropertiesDialogValues(
		$activityType,
		array(
			$documentType,
			$activityName,
			&$arWorkflowTemplate,
			&$arWorkflowParameters,
			&$arWorkflowVariables,
			$currentRequest,
			&$arErrors,
			$arWorkflowConstants
		)
	);

	if($_POST["activity_id"] != $activityName)
	{
		$bShowId = true;
		if($_POST["activity_id"] == '')
		{
			$arErrors[] = ['message' => GetMessage("BP_ACT_SET_ID_EMPTY_1")];
		}
		elseif(is_array(CBPWorkflowTemplateLoader::FindActivityByName($arWorkflowTemplate, $currentRequest["activity_id"])))
		{
			$arErrors[] = [
				'message' => str_replace(
					'#ID#',
					htmlspecialcharsbx($currentRequest["activity_id"]),
					GetMessage("BP_ACT_SET_ID_DUP_1")
				),
			];
		}
		else
		{
			$bShowId = false;
		}
	}

	if(($isActivated === 'N') || ($res && count($arErrors) <= 0))
	{
		$arCurrentActivity = &CBPWorkflowTemplateLoader::FindActivityByName($arWorkflowTemplate, $activityName);
		if (!is_array($arCurrentActivity["Properties"]))
		{
			$arCurrentActivity["Properties"] = [];
		}

		if (!$hideTitle)
		{
			$arCurrentActivity["Properties"]["Title"] = $currentRequest["title"];
		}
		if (!$hideEditorComment)
		{
			$arCurrentActivity["Properties"]["EditorComment"] = $currentRequest["activity_editor_comment"];
		}
		$arCurrentActivity["Name"] = $currentRequest["activity_id"];
		$arCurrentActivity['Activated'] = $isActivated === 'N' ? 'N' : 'Y';
		?>
		<script>
		arWorkflowParameters = <?= CUtil::PhpToJSObject($arWorkflowParameters) ?>;
		arWorkflowVariables = <?= CUtil::PhpToJSObject($arWorkflowVariables) ?>;
		arWorkflowTemplate = <?= CUtil::PhpToJSObject($arWorkflowTemplate[0]) ?>;
		BPTemplateIsModified = true;
		ReDraw();
		<?= $popupWindow->jsPopup?>.CloseDialog();
		</script>
		<?php
		CMain::FinalActions();
	}
}

function PHPToHiddens($ob, $name)
{
	$ob = \Bitrix\Main\Web\Json::encode($ob);
	return '<input type="hidden" name="' . htmlspecialcharsbx($name) . '" value="' . htmlspecialcharsbx($ob) . '">';
}

echo PHPToHiddens($arWorkflowTemplate, 'arWorkflowTemplate');
echo PHPToHiddens($arWorkflowParameters, 'arWorkflowParameters');
echo PHPToHiddens($arWorkflowVariables, 'arWorkflowVariables');
echo PHPToHiddens($arWorkflowConstants, 'arWorkflowConstants');

if ($templateId > 0 && $canWrite && !$isViewRequest)
{
	echo '<input type="hidden" name="options[templateId]" value="' . $templateId . '">';
	echo '<input type="hidden" name="options[draftId]" value="' . $draftId . '">';
	if (isset($hostName) && is_string($hostName))
	{
		echo '<input type="hidden" name="options[complexActivityName]" value="'
			. htmlspecialcharsbx($hostName) . '">';
	}
	foreach ($authoringDocumentType ?? [] as $index => $part)
	{
		echo '<input type="hidden" name="options[authoringDocumentType][' . (int)$index
			. ']" value="' . htmlspecialcharsbx($part) . '">';
	}
}

CBPDocument::AddShowParameterInit(MODULE_ID, "all", $document_type, ENTITY);
$arCurrentActivity = &CBPWorkflowTemplateLoader::FindActivityByName($arWorkflowTemplate, $activityName);
?>
<?= bitrix_sessid_post() ?>
<input type="hidden" name="activity" value="<?= htmlspecialcharsbx($activityType) ?>">
<input type="hidden" name="document_type" value="<?= htmlspecialcharsbx($document_type) ?>">
<input type="hidden" name="id" value="<?= htmlspecialcharsbx($activityName) ?>">
<input type="hidden" name="current_site_id" value="<?= htmlspecialcharsbx($currentSiteId) ?>">
<input type="hidden" name="activated" value="<?= htmlspecialcharsbx($arCurrentActivity['Activated'] ?? 'Y') ?>">
<?php
	if(count($arErrors)>0)
	{
		foreach($arErrors as $e)
			echo '<div><font color="red">'.htmlspecialcharsbx($e["message"]) . '</font></div>';
	}
?>
<?php $tableID = "tbl-activity-".randString(5); ?>
<table class="adm-detail-content-table edit-table" id="<?= $tableID ?>">
<?php

$brokenLinks = [];
if (!empty($_POST["postback"]))
{
	$activityTitle = $_POST["title"] ?? '';
	$editorComment = $_POST["activity_editor_comment"];
	$activity_id = $_POST["activity_id"];
}
else
{
	$activityTitle = $arCurrentActivity["Properties"]["Title"] ?? '';
	$editorComment = $arCurrentActivity["Properties"]["EditorComment"] ?? '';
	$activity_id = $activityName;

	$templateBlockInputs = [];
	try
	{
		$encodedBlockInputs = $_POST['templateBlockInputs'] ?? '[]';
		if (is_string($encodedBlockInputs))
		{
			$templateBlockInputs = \Bitrix\Main\Web\Json::decode($encodedBlockInputs);
		}
	}
	catch (\Bitrix\Main\ArgumentException)
	{
		// Invalid hints do not affect the activity settings or access checks.
	}

	$analyzer =
		(new \Bitrix\Bizproc\Public\Service\Template\ActivityUsageAnalyzer($arWorkflowTemplate))
			->setTemplateBlockInputs($templateBlockInputs)
			->setParameters($arWorkflowParameters ?? [])
			->setVariables($arWorkflowVariables ?? [])
			->setConstants($arWorkflowConstants ?? [])
			->setGlobalConstants(\Bitrix\Bizproc\Workflow\Type\GlobalConst::getAll($documentType))
			->setGlobalVariables(\Bitrix\Bizproc\Workflow\Type\GlobalVar::getAll($documentType))
			->setDocumentFields(\Bitrix\Bizproc\Automation\Helper::getDocumentFields($documentType))
	;
	$brokenLinks = $analyzer->analyzeUsages($activityName);
}
?>
<script>
function HideShowId(id)
{
	var act_id = BX(id || 'id_activity_name');
	if(act_id.style.display == 'none')
		act_id.style.display = '';
	else
		act_id.style.display = 'none';
}
function ShowBrokenLinkDetail(element)
{
	BX.Dom.style(BX('bp_act_set_broken_link_detail'), 'height', (BX('bp_act_set_broken_link_detail').scrollHeight) + 'px');
	BX.Dom.remove(element);
}
</script>
	<?php if ($brokenLinks):?>
		<div class="ui-alert ui-alert-warning ui-alert-icon-info" id="bp_act_set_broken_link" style="width: auto;">
			<div class="ui-alert-message">
				<div>
					<span>
						<?= htmlspecialcharsbx(\Bitrix\Main\Localization\Loc::getMessage(
							'BP_ACT_SET_BROKEN_LINK_MESSAGE_ERROR'
						)) ?>
					</span>
					<span class="bizprocdesigner-activity-broken-link-show-more" onclick="ShowBrokenLinkDetail(this)">
						<?= htmlspecialcharsbx(
							\Bitrix\Main\Localization\Loc::getMessage('BP_ACT_SET_BROKEN_LINK_MESSAGE_ERROR_SHOW_LINKS')
						) ?>
					</span>
				</div>
				<div class="bizprocdesigner-activity-broken-link-detail" id="bp_act_set_broken_link_detail">
					<?= implode('<br>', array_map('htmlspecialcharsbx', $brokenLinks)) ?>
				</div>
			</div>
			<span class="ui-alert-close-btn" onclick="HideShowId('bp_act_set_broken_link')"></span>
		</div>
	<?php endif ?>
<?php if (!$hideTitle): ?>
<tr>
	<td align="right" width="25%"><?= GetMessage("BIZPROC_AS_ACT_TITLE_MSGVER_1") ?></td>
	<td width="75%">
		<table width="100%">
			<tr>
				<td width="90%">
					<?= CBPDocument::ShowParameterField("string", "title", $activityTitle, array("size" => 50, "id"=>"bpastitle")) ?>
				</td>
				<td width="5%">
					[<a href="javascript:void(0)" onclick="HideShowId()" title="<?= GetMessage("BP_ACT_SET_ID_SHOWHIDE_1") ?>"><?= GetMessage("BP_ACT_SET_ID") ?></a>]
				</td>
				<?php if (!$hideEditorComment): ?>
				<td width="5%">
					[<a href="javascript:void(0)" onclick="HideShowId('id_activity_comment')" title="<?= GetMessage("BP_ACT_SET_COMMENT_SHOWHIDE_MSGVER_1") ?>"><?= GetMessage("BP_ACT_SET_COMMENT_MSGVER_1") ?></a>]
				</td>
				<?php endif ?>
			</tr>
		</table>
	</td>
</tr>
<?php endif ?>
<tr <?php if(!$bShowId):?> style="display:none"<?php endif ?> id="id_activity_name">
	<td align="right" width="25%"><?= GetMessage("BP_ACT_SET_ID_ROW_1") ?></td>
	<td width="75%"><input type="text" name="activity_id" value="<?= htmlspecialcharsbx($activity_id) ?>" size="50"></td>
</tr>
<?php if (!$hideEditorComment): ?>
<tr <?php if(empty($editorComment)): ?>style="display:none"<?php endif ?> id="id_activity_comment">
	<td align="right" width="25%"><?= GetMessage("BP_ACT_SET_COMMENT_ROW_MSGVER_1") ?></td>
	<td width="75%"><textarea cols="70" rows="3" name="activity_editor_comment"><?= htmlspecialcharsbx($editorComment) ?></textarea></td>
</tr>
<?php endif ?>

<?php

//TODO: Experimental
if ($arCurrentActivity && is_array($arCurrentActivity['Properties']))
{
	$arCurrentActivity['Properties'] = \Bitrix\Bizproc\Automation\Helper::convertProperties(
		$arCurrentActivity['Properties'],
		$documentType,
		false
	);
}

$z = CBPActivity::CallStaticMethod(
	$activityType,
	"GetPropertiesDialog",
	array(
		$documentType,
		$activityName,
		$arWorkflowTemplate,
		$arWorkflowParameters,
		$arWorkflowVariables,
		(!empty($_POST["postback"]) ? $_POST : null),
		$popupWindow->GetFormName(),
		$popupWindow,
		$currentSiteId,
		$arWorkflowConstants
	)
);

echo $z;
?>
</table>
<script>
setTimeout(() => {
	const table = BX("<?= $tableID ?>");
	if (table)
	{
		table.querySelector('#bpastitle')?.focus();
	}
}, 100);

(function() {
	var table = BX("<?= $tableID ?>");
	if (!table)
		return;

	BX.addClass(table, "bizprocdesigner-properties-dialog-table");
	for (var bodyIndex = 0, bodiesLen = table.tBodies.length; bodyIndex < bodiesLen; bodyIndex++)
	{
		var n = table.tBodies[bodyIndex].rows.length;
		for (var i = 0 ;  i < n; i++)
		{
			if (table.tBodies[bodyIndex].rows[i].cells.length > 1)
			{
				BX.addClass(table.tBodies[bodyIndex].rows[i].cells[0], "adm-detail-content-cell-l");
				BX.addClass(table.tBodies[bodyIndex].rows[i].cells[1], "adm-detail-content-cell-r");
			}
		}
	}
	BX.namespace('BX.Bizproc');
	if (typeof BX.Bizproc.Selector !== 'undefined')
		BX.Bizproc.Selector.initSelectors();

	var form = table.closest('form');
	if (form)
	{
		BX.bind(form, 'keydown', function(event)
		{
			if (event.keyCode === 13 && (event.ctrlKey || event.metaKey))
			{
				BX.fireEvent(form, 'submit');
			}
		});

		setTimeout(function()
		{
			var saveButton = form.closest('.bx-core-adm-dialog').querySelector('[name="savebtn"]');
			if (saveButton)
			{
				saveButton.value += ' (Ctrl+Enter)';
			}
		}, 100);
	}
})();


</script>
<style>
	.bizprocdesigner-activity-broken-link-show-more {
		border-bottom: 1px dashed rgba(145,113,30,.4);
		cursor: pointer;
		transition: .2s;
	}

	.bizprocdesigner-activity-broken-link-show-more:hover {
		border-bottom-color: rgba(145,113,30,1);
	}

	.bizprocdesigner-activity-broken-link-detail {
		height: 0;
		margin-top: 10px;
		overflow: hidden;
		transition: height 0.3s linear;
		word-break: break-word;
	}

	.bizprocdesigner-activity-btn-more {
		margin-left: auto;
		--ui-icon-set__icon-color: var(--ui-color-base-90);
	}

	.bizprocdesigner-activity-btn-more:hover {
		--ui-icon-set__icon-color: var(--ui-color-base-70);
	}

	.bx-core-adm-dialog-head-block.bx-edit-settings {
		display: flex!important;
		align-items: center;
		padding: 5px 12px;
	}

	.bizprocdesigner-properties-dialog-table select {
		max-width: 300px !important;
	}
</style>
<script>
	BX.Event.ready(() => {
		BX.message({
			BP_ACT_SETTINGS_ACTIONS_DEACTIVATED_BUTTON_TEXT: '<?= GetMessageJS('BP_ACT_SETTINGS_ACTIONS_DEACTIVATED_BUTTON_TEXT') ?>',
			BP_ACT_SETTINGS_ACTIONS_ACTIVATED_BUTTON_TEXT: '<?= GetMessageJS('BP_ACT_SETTINGS_ACTIONS_ACTIVATED_BUTTON_TEXT') ?>',
			BP_ACT_SETTINGS_ACTIONS_ACTIVATED_BUTTON_NOTIFY_TEXT: '<?= GetMessageJS('BP_ACT_SETTINGS_ACTIONS_ACTIVATED_BUTTON_NOTIFY_TEXT') ?>',
			BP_ACT_SETTINGS_ACTIONS_DEACTIVATED_BUTTON_NOTIFY_TEXT: '<?= GetMessageJS('BP_ACT_SETTINGS_ACTIONS_DEACTIVATED_BUTTON_NOTIFY_TEXT') ?>',
		});

		const button = document.querySelector('[data-role="activity-settings-more"]');
		if (button)
		{
			let isActivityActivated = '<?= CUtil::JSEscape($arCurrentActivity['Activated'] ?? 'Y') ?>';
			const canActivate = '<?= (isset($_POST['can_be_activated']) && $_POST['can_be_activated'] === 'Y') ? 'Y' : 'N' ?>';

			BX.Event.bind(button, 'click', () => {
				if (BX.Reflection.getClass('BX.Main.Menu'))
				{
					const deactivateItem = {
						text: (
							isActivityActivated === 'Y'
								? BX.Loc.getMessage('BP_ACT_SETTINGS_ACTIONS_DEACTIVATED_BUTTON_TEXT')
								: BX.Loc.getMessage('BP_ACT_SETTINGS_ACTIONS_ACTIVATED_BUTTON_TEXT')
						),
						disabled: !(canActivate === 'Y'),
						onclick: (event, menuItem) => {
							const activatedInput = document.getElementsByName('activated')[0];
							if (activatedInput)
							{
								activatedInput.value = activatedInput.value === 'Y' ? 'N' : 'Y';
								isActivityActivated = activatedInput.value;

								if (BX.Reflection.getClass('BX.UI.Notification.Manager'))
								{
									BX.UI.Notification.Center.notify({
										content: (
											isActivityActivated === 'Y'
												? BX.Loc.getMessage('BP_ACT_SETTINGS_ACTIONS_ACTIVATED_BUTTON_NOTIFY_TEXT')
												: BX.Loc.getMessage('BP_ACT_SETTINGS_ACTIONS_DEACTIVATED_BUTTON_NOTIFY_TEXT')
										),
										autoHideDelay: 1500,
									});
								}
							}
							menuItem.getMenuWindow().destroy();
						},
					};

					(new BX.Main.Menu({
						bindElement: button,
						width: 150,
						height: 52,
						autoHide: true,
						angle: {offset: (BX.Dom.getPosition(button).width / 2) + BX.Main.Popup.getOption('angleMinTop')},
						items: [deactivateItem],
					})).show();
				}
			});
		}
	});
</script>

<?php if (!$isViewRequest): ?>
<input type="hidden" name="save" value="Y" />
<?php endif; ?>
<input type="hidden" name="postback" value="Y" />
<?php
$popupWindow->EndContent();
$popupWindow->StartButtons();
$popupWindow->ShowStandardButtons($isViewRequest ? ['close'] : ['save', 'cancel']);
$popupWindow->EndButtons();

// Task 722886: the admin ajax epilog flushes deferred head blocks into the popup response.
require $_SERVER["DOCUMENT_ROOT"]."/bitrix/modules/main/include/epilog_admin_js.php";
