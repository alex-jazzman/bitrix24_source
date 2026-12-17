<?php

if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
	die();
}

/** @var \Bitrix\Bizproc\Activity\PropertiesDialog $dialog */
\Bitrix\Main\UI\Extension::load('crm.goto-chat-settings');
$dialogData = $dialog->getRuntimeData();
$dialogData['marketUrl'] = \Bitrix\Crm\Integration\Market\Router::getCategoryPath('crm_robot_sms');
$providerExpression = CBPActivity::isExpression($dialogData['senderId'] ?? '') ? $dialogData['senderId'] : '';
$settingsId = uniqid('crm-gotochat-settings-');
?>

<div id="<?= htmlspecialcharsbx($settingsId) ?>" data-role="gotochat-settings">
	<?php foreach (['senderType', 'senderId', 'from', 'lineId'] as $fieldName): ?>
		<input
			type="hidden"
			name="<?= htmlspecialcharsbx($fieldName) ?>"
			value="<?= htmlspecialcharsbx((string)($dialogData[$fieldName] ?? '')) ?>"
		>
	<?php endforeach; ?>
	<div class="bizproc-automation-popup-settings">
		<span class="bizproc-automation-popup-settings-title bizproc-automation-popup-settings-title-top">
			<?= htmlspecialcharsbx(\Bitrix\Main\Localization\Loc::getMessage('BP_CRM_GO_TO_CHAT_PROVIDER_LABEL')) ?>
		</span>
		<div data-role="gotochat-provider">
			<input
				type="text"
				hidden
				data-provider-expression
				data-role="inline-selector-target"
				data-property="<?= htmlspecialcharsbx(\Bitrix\Main\Web\Json::encode(['Type' => 'sms_sender'])) ?>"
				data-select-mode="replace"
				value="<?= htmlspecialcharsbx($providerExpression) ?>"
			>
		</div>
	</div>
	<div class="bizproc-automation-popup-settings">
		<span class="bizproc-automation-popup-settings-title bizproc-automation-popup-settings-title-top">
			<?= htmlspecialcharsbx(\Bitrix\Main\Localization\Loc::getMessage('BP_CRM_GO_TO_CHAT_LINE_LABEL')) ?>
		</span>
		<div data-role="gotochat-line"></div>
	</div>
</div>
<script>
	BX.ready(function() {
		const dialog = BX.Bizproc.Automation.Designer.getInstance().getRobotSettingsDialog();
		BX.Crm.mountGoToChatSettings(
			document.getElementById('<?= \CUtil::JSEscape($settingsId) ?>'),
			<?= \Bitrix\Main\Web\Json::encode($dialogData) ?>,
			dialog && dialog.popup
		);
	});
</script>
<div class="bizproc-automation-popup-settings bizproc-automation-popup-settings-text" style="max-width: 660px">
	<?= \Bitrix\Main\Localization\Loc::getMessage('BP_CRM_GO_TO_CHAT_MAX_HELP') ?>
	<br><br>
	<?php if (\Bitrix\Main\Loader::includeModule('ui')):?>
	<a
		href="<?=(new \Bitrix\UI\Helpdesk\Url())->getByCodeArticle('26927832')?>"
		onclick="top.BX.Helper.show('redirect=detail&code=26927832');"
		class="crm-robot-gotochat-help"
	>
		<?= \Bitrix\Main\Localization\Loc::getMessage('BP_CRM_GO_TO_CHAT_MAX_HELP_LINK') ?>
	</a>
	<?php endif;?>
</div>
<style>
	.crm-robot-gotochat-help {
		border-bottom: 1px dotted;
		color: #80868e;
		font-size: 13px;
		line-height: 19px;
		text-decoration: none;
		transition: border .2s linear;
		display: inline-block;
	}

	.crm-robot-gotochat-help:hover {
		color: #80868e;
		border-color: rgba(130, 139, 149, .8);
	}
</style>
