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
	'ui.notification',
	'ui.fonts.opensans',
	'ui.sidepanel-content',
	'ui.icon-set.main',
	'ui.icon-set.actions',
	'ui.alerts',
]);

Loader::includeModule('ui');

$hasErrors = !empty($arResult['ERRORS']);
$helpCode = '18017360';
?>
<?php if ($hasErrors): ?>
	<div
		id="biconnector-key-edit-error-summary"
		role="alert"
		tabindex="-1"
	>
<?php endif; ?>
<?php
foreach ($arResult['ERRORS'] as $error)
{
	if ($error instanceof \Bitrix\Main\Error)
	{
		ShowError($error->getMessage());

		continue;
	}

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
<?php if ($hasErrors): ?>
	</div>
<?php endif; ?>
<?php

$users = [];
foreach ($arResult['FORM_DATA']['USERS'] as $userId)
{
	$users[] = ['user', $userId];
}
?>
<form
	class="biconnector-key-edit__wrapper"
	id="biconnector-key-edit-form"
	method="post"
	tabindex="-1"
	aria-busy="false"
>
	<?=bitrix_sessid_post()?>
	<input type="hidden" name="save" value="Y">
	<input type="hidden" name="ID" value="<?=$arResult['FORM_DATA']['ID']?>">
	<?php if ($arResult['FORM_STATE'] === 'create'): ?>
		<input type="hidden" name="ACCESS_KEY" value="<?=htmlspecialcharsbx($arResult['FORM_DATA']['ACCESS_KEY'])?>">
	<?php endif; ?>
	<input type="hidden" name="USERS" id="USERS" value="<?=htmlspecialcharsbx(implode(',', $arResult['FORM_DATA']['USERS']))?>">
	<div class="biconnector-key-edit__wrapper_form-inner">
		<div class="biconnector-key-edit__wrapper_form-row" style="display: none;margin-bottom:16px">
			<label class="ui-ctl ui-ctl-checkbox">
				<input type="checkbox" class="ui-ctl-element" name="ACTIVE" value="Y" <?=$arResult['FORM_DATA']['ACTIVE'] == 'Y' ? 'checked="checked"' : ''?>>
				<div class="ui-ctl-label-text" style="margin-right: 12px;"><?=Loc::getMessage('CT_BBKE_ACTIVE')?></div>
			</label>
		</div>

		<?php if (count($arResult['CONNECTIONS']) > 1):?>
		<div class="biconnector-key-edit__wrapper_form-row">
			<div
				class="ui-slider-heading-4"
				id="biconnector-key-edit-connection-label"
			><?=Loc::getMessage('CT_BBKE_CONNECTION')?></div>
			<div class="ui-ctl ui-ctl-after-icon ui-ctl-dropdown ui-ctl-w100">
				<div class="ui-ctl-after ui-ctl-icon-angle"></div>
				<select
					name="CONNECTION"
					class="ui-ctl-element"
					aria-labelledby="biconnector-key-edit-connection-label"
				>
					<?php foreach ($arResult['CONNECTIONS'] as $name => $value):?>
						<option value="<?=htmlspecialcharsbx($name)?>" <?=$arResult['FORM_DATA']['CONNECTION'] == $value ? 'selected' : ''?>><?=htmlspecialcharsbx($value)?></option>
					<?php endforeach?>
				</select>
			</div>
		</div>
		<?php endif?>

		<div class="biconnector-key-edit__wrapper_form-row">
			<div
				class="ui-slider-heading-4"
				id="biconnector-key-edit-access-key-label"
			><?=Loc::getMessage('CT_BBKE_ACCESS_KEY')?></div>
			<div class="biconnector-key-edit__input_box">
				<div class="ui-ctl ui-ctl-textbox ui-ctl-w100">
					<input
						type="password"
						class="ui-ctl-element biconnector-key-edit-access-key"
						readonly
						value="<?=htmlspecialcharsbx($arResult['FORM_DATA']['ACCESS_KEY'])?>"
						id="ACCESS_KEY"
						aria-labelledby="biconnector-key-edit-access-key-label"
					>
					<button
						type="button"
						class="biconnector-key-edit_btn"
						aria-label="<?= htmlspecialcharsbx(Loc::getMessage('CT_BBKE_KEY_SHOW')) ?>"
						onclick="showText(this)"
					>
						<span class="ui-icon-set --crossed-eye" aria-hidden="true"></span>
					</button>
				</div>
				<button
					type="button"
					class="ui-btn ui-btn-success biconnector-key-edit_btn"
					aria-label="<?= htmlspecialcharsbx(Loc::getMessage('CT_BBKE_KEY_COPY')) ?>"
					onclick="copyText(this)"
				>
					<span class="ui-icon-set --copy-plates" aria-hidden="true"></span>
				</button>
			</div>
			<div class="biconnector-key-edit__info">
				<div class="biconnector-key-edit__info_logo"></div>
				<div class="biconnector-key-edit__info_content">
					<?= Loc::getMessage('CT_BBKE_ONBOARDING') ?>
					<a
						href="<?= htmlspecialcharsbx(\Bitrix\UI\Util::getArticleUrlByCode($helpCode) ?? '#') ?>"
						data-help-code="<?= $helpCode ?>"
						class="biconnector-key-edit_link"
					>
						<?= Loc::getMessage('CT_BBKE_ONBOARDING_MORE') ?>
					</a>
				</div>
			</div>
		</div>
		<?php if (!$arResult['FORM_DATA']['APP_ID']):?>
		<div class="biconnector-key-edit__wrapper_form-row">
			<div
				class="ui-slider-heading-4"
				id="biconnector-key-edit-users-label"
			><?=Loc::getMessage('CT_BBKE_USERS')?></div>
			<div
				id="user-selector"
				role="group"
				aria-labelledby="biconnector-key-edit-users-label"
			></div>
		</div>
		<?php endif;?>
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

function copyText(button)
{
	const textarea = document.createElement('textarea');
	textarea.value = BX('ACCESS_KEY').value;
	textarea.setAttribute('readonly', '');
	textarea.style.position = 'absolute';
	textarea.style.left = '-9999px';
	document.body.appendChild(textarea);
	textarea.select();

	let isCopied = false;
	try
	{
		isCopied = document.execCommand('copy');
	}
	catch (error)
	{
		isCopied = false;
	}

	textarea.remove();
	// The selection of the textarea took the focus: give it back to the button that was pressed.
	if (button)
	{
		button.focus();
	}

	BX.UI.Notification.Center.notify({
		content: isCopied
			? '<?= CUtil::JSEscape(Loc::getMessage('CT_BBKE_KEY_COPIED')) ?>'
			: '<?= CUtil::JSEscape(Loc::getMessage('CT_BBKE_KEY_COPY_ERROR')) ?>',
		autoHideDelay: 2000,
	});
}

function showText(button)
{
	const field = BX('ACCESS_KEY');
	const icon = button.querySelector('.ui-icon-set');
	if (field.type === 'password')
	{
		field.type = 'text';
		icon.classList.remove('--crossed-eye');
		icon.classList.add('--opened-eye');
		button.setAttribute('aria-label', '<?= CUtil::JSEscape(Loc::getMessage('CT_BBKE_KEY_HIDE')) ?>');
	}
	else
	{
		field.type = 'password';
		icon.classList.remove('--opened-eye');
		icon.classList.add('--crossed-eye');
		button.setAttribute('aria-label', '<?= CUtil::JSEscape(Loc::getMessage('CT_BBKE_KEY_SHOW')) ?>');
	}
}

BX.ready(function ()
{
	document.querySelectorAll('.biconnector-key-edit_link[data-help-code]').forEach(function (link) {
		BX.bind(link, 'click', function (event) {
			event.preventDefault();
			top.BX.Helper.show('redirect=detail&code=' + link.dataset.helpCode);
		});
	});

	const errorSummary = document.getElementById('biconnector-key-edit-error-summary');
	if (errorSummary !== null)
	{
		errorSummary.focus();
	}

	const form = document.getElementById('biconnector-key-edit-form');
	const saveButtonNode = form.querySelector('button[name="save"]');
	let isSubmitted = false;

	BX.bind(form, 'submit', function (event) {
		if (isSubmitted)
		{
			event.preventDefault();

			return;
		}

		isSubmitted = true;
		form.setAttribute('aria-busy', 'true');
		form.focus();
		if (saveButtonNode !== null)
		{
			BX.UI.ButtonManager.createFromNode(saveButtonNode).setWaiting(true);
		}
	});
});

<?php if (!$arResult['FORM_DATA']['APP_ID']): ?>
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
	tagSelector.renderTo(document.getElementById('user-selector'));
	tagSelector.getTextBox().setAttribute(
		'aria-label',
		<?= \Bitrix\Main\Web\Json::encode((string)Loc::getMessage('CT_BBKE_USERS_SEARCH_ARIA')) ?>,
	);
});

<?php endif;?>
</script>
