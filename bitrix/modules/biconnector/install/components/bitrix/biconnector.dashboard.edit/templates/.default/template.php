<?php
/**
 * Bitrix vars
 * @var array $arParams
 * @var array $arResult
 * @var CMain $APPLICATION
 * @var CUser $USER
 * @var CDatabase $DB
 * @var CBitrixComponentTemplate $this
 * @var string $templateName
 * @var string $templateFile
 * @var string $templateFolder
 * @var string $componentPath
 * @var CBitrixComponent $component
 */

if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
	die();
}

use Bitrix\Main\Loader;
use Bitrix\Main\Localization\Loc;

Bitrix\Main\UI\Extension::load([
	'ui.buttons',
	'ui.forms',
	'ui.entity-selector',
	'ui.sidepanel-content',
	'ui.alerts',
]);

Loader::includeModule('ui');

$helpCode = '18017338';
$hasNameError = isset($arResult['ERRORS']['NAME']);
$hasUrlError = isset($arResult['ERRORS']['LINK_FORMAT']);

$hasBaseErrors = !empty($arResult['ERRORS']['BASE']) && is_array($arResult['ERRORS']['BASE']);
if ($hasBaseErrors)
{
	?>
	<div
		id="biconnector-dashboard-edit-error-summary"
		tabindex="-1"
	>
	<?php
	foreach ($arResult['ERRORS']['BASE'] as $error)
	{
		if (is_array($error))
		{
			$message = (string)($error['MESSAGE'] ?? '');

			if (empty($message))
			{
				continue;
			}

			if (!empty($error['IS_HTML']))
			{
				?>
				<div class="ui-alert ui-alert-danger">
					<span class="ui-alert-message"><?= $message ?></span>
				</div>
				<?php

				continue;
			}
		}

		ShowError($error);
	}
	?>
	</div>
	<?php
}

$users = [];
foreach ($arResult['FORM_DATA']['USERS'] as $userId)
{
	$users[] = ['user', $userId];
}
?>
<form class="biconnector-dashboard-edit__wrapper" method="post">
	<?=bitrix_sessid_post()?>
	<input type="hidden" name="ID" value="<?=$arResult['FORM_DATA']['ID']?>">
	<input type="hidden" name="USERS" id="USERS" value="<?=htmlspecialcharsbx(implode(',', $arResult['FORM_DATA']['USERS']))?>">
	<div class="biconnector-dashboard-edit__wrapper_form-inner">
		<div class="biconnector-dashboard-edit__wrapper_form-row<?= $hasNameError ? ' --error' : ''?>">
			<div
				class="ui-slider-heading-4"
				id="biconnector-dashboard-edit-name-label"
			><?=Loc::getMessage('CT_BBDE_NAME')?></div>
			<div class="ui-ctl ui-ctl-textbox ui-ctl-w100">
				<input
					type="text"
					class="ui-ctl-element"
					name="NAME"
					value="<?=htmlspecialcharsbx($arResult['FORM_DATA']['NAME'])?>"
					aria-labelledby="biconnector-dashboard-edit-name-label"
					<?php if ($hasNameError): ?>
						aria-invalid="true"
						aria-describedby="biconnector-dashboard-edit-name-error"
					<?php endif; ?>
				>
			</div>
			<?php if ($hasNameError): ?>
				<div class="ui-alert ui-alert-danger ui-alert-icon-danger" id="biconnector-dashboard-edit-name-error">
					<span class="ui-alert-message"><?= $arResult['ERRORS']['NAME'] ?></span>
				</div>
			<?php endif; ?>
		</div>

		<div class="biconnector-dashboard-edit__wrapper_form-row<?= $hasUrlError ? ' --error' : ''?>">
			<div
				class="ui-slider-heading-4"
				id="biconnector-dashboard-edit-url-label"
			><?=Loc::getMessage('CT_BBDE_URL')?></div>
			<div class="ui-ctl ui-ctl-textbox ui-ctl-w100">
				<input
					type="text"
					class="ui-ctl-element"
					name="URL"
					value="<?=htmlspecialcharsbx($arResult['FORM_DATA']['URL'])?>"
					aria-labelledby="biconnector-dashboard-edit-url-label"
					<?php if ($hasUrlError): ?>
						aria-invalid="true"
						aria-describedby="biconnector-dashboard-edit-url-error"
					<?php endif; ?>
				>
			</div>
			<?php if ($hasUrlError): ?>
				<div class="ui-alert ui-alert-danger ui-alert-icon-danger" id="biconnector-dashboard-edit-url-error">
					<span class="ui-alert-message"><?= $arResult['ERRORS']['LINK_FORMAT'] ?></span>
				</div>
			<?php endif; ?>
			<div class="biconnector-dashboard-edit__info">
				<div class="biconnector-dashboard-edit__info_logo"></div>
				<div class="biconnector-dashboard-edit__info_content">
					<?= Loc::getMessage('CT_BBDE_ONBOARDING') ?>
					<a
						href="<?= htmlspecialcharsbx(\Bitrix\UI\Util::getArticleUrlByCode($helpCode) ?? '#') ?>"
						data-help-code="<?= $helpCode ?>"
						class="biconnector-dashboard-edit_link"
					>
						<?= Loc::getMessage('CT_BBDE_ONBOARDING_MORE') ?>
					</a>
				</div>
			</div>
		</div>

		<div class="biconnector-dashboard-edit__wrapper_form-row">
			<div
				class="ui-slider-heading-4"
				id="biconnector-dashboard-edit-users-label"
			><?=Loc::getMessage('CT_BBKE_USERS')?></div>
			<div
				id="user-selector"
				role="group"
				aria-labelledby="biconnector-dashboard-edit-users-label"
			></div>
		</div>

		<div>
			<?php
			$buttons = [];
			if (\Bitrix\BIConnector\LimitManager::getInstance()->checkLimit())
			{
				$buttons[] = [ 'TYPE' => 'save' ];
			}
			$buttons[] = [ 'TYPE' => 'cancel' ];

			$APPLICATION->IncludeComponent('bitrix:ui.button.panel', '', [
				'BUTTONS' => $buttons,
			]);
			?>
		</div>
	</div>
</form>
<script>
const tagSelector = new BX.UI.EntitySelector.TagSelector({
	id: 'user-selector',
	textBoxAutoHide: true,
	textBoxWidth: 350,
	maxHeight: 99,
	dialogOptions: {
		id: 'user-selector',
		preselectedItems: <?=\Bitrix\Main\Web\Json::encode($users)?>,
		events: {
			'Item:onSelect': function() {
				var selectedItems = tagSelector.getDialog().getSelectedItems();
				if (BX.type.isArray(selectedItems))
				{
					var result = [];
					selectedItems.forEach(function(item) {
						result.push(item.id);
					});
					BX('USERS').value = result.join(',');
				}
			},
			'Item:onDeselect': function() {
				var selectedItems = tagSelector.getDialog().getSelectedItems();
				if (BX.type.isArray(selectedItems))
				{
					var result = [];
					selectedItems.forEach(function(item) {
						result.push(item.id);
					});
					BX('USERS').value = result.join(',');
				}
			}
		},
		entities: [
			{
				id: 'user'
			}
		]
	}
});

BX.ready(function ()
{
	document.querySelectorAll('.biconnector-dashboard-edit_link[data-help-code]').forEach(function (link) {
		BX.bind(link, 'click', function (event) {
			event.preventDefault();
			top.BX.Helper.show('redirect=detail&code=' + link.dataset.helpCode);
		});
	});

	tagSelector.renderTo(document.getElementById('user-selector'));
	tagSelector.getTextBox().setAttribute(
		'aria-label',
		<?= \Bitrix\Main\Web\Json::encode((string)Loc::getMessage('CT_BBDE_USERS_SEARCH_ARIA')) ?>,
	);

	// After the reload with errors the summary is read first, otherwise the first invalid field with its error.
	const errorTarget = document.getElementById('biconnector-dashboard-edit-error-summary')
		?? document.querySelector('.biconnector-dashboard-edit__wrapper [aria-invalid="true"]')
	;
	if (errorTarget !== null)
	{
		errorTarget.focus({ preventScroll: true });
	}
});
</script>
