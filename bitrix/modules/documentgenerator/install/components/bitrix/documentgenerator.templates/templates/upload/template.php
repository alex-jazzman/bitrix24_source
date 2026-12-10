<?php

if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
	die();
}

/** @var array $arParams */
/** @var array $arResult */
/** @var CMain $APPLICATION */
/** @var CBitrixComponentTemplate $this */

use Bitrix\DocumentGenerator\Infrastructure\Agent\Access\DepartmentAccessCodesMigrateAgent;
use Bitrix\DocumentGenerator\Integration\Bitrix24Manager;
use Bitrix\Main\Engine\Response\Converter;
use Bitrix\Main\Loader;
use Bitrix\Main\Localization\Loc;
use Bitrix\Main\UI\Extension;
use Bitrix\Main\Web\Json;
use Bitrix\UI\Toolbar\Facade\Toolbar;

$this->IncludeLangFile();

$extensions = [
	'core',
	'ui.design-tokens',
	'ui.design-tokens.air',
	'sidepanel',
	'uploader',
	'popup',
	'socnetlogdest',
	'documentpreview',
	'ui.buttons',
	'ui.buttons.icons',
	'ui.dialogs.messagebox',
	'ui.entity-selector',
	'ui.icon-set.outline',
	'ui.system.checkbox',
];
if (!empty($arResult['TITLE_PATTERN_ENABLED']))
{
	$extensions[] = 'documentgenerator.title-pattern';
}
Extension::load($extensions);

if (Loader::includeModule('ui'))
{
	Toolbar::deleteFavoriteStar();

	Bitrix24Manager::addFeedbackButtonToToolbar(
		'',
		$arResult['TEMPLATE']['NAME'] ?? '',
		$arResult['params']['defaultCode'] ?? '',
	);
}

$wrapClassList = [
	'docs-template-load-wrap',
	'docs-template-load-wrap-slider',
	'--ui-context-content-light',
	'ui-icon-set__scope',
];
if (isset($arResult['TEMPLATE']['ID']))
{
	$wrapClassList[] = '--edit-mode';
}

$checkboxes = [
	[
		'containerId' => 'add-template-active-checkbox',
		'checked' => ($arResult['TEMPLATE']['ACTIVE'] ?? null) !== 'N',
		'attributes' => ['id' => 'add-template-active-input', 'name' => 'ACTIVE', 'value' => 'Y'],
	],
	[
		'containerId' => 'add-template-stamps-checkbox',
		'checked' => ($arResult['TEMPLATE']['WITH_STAMPS'] ?? null) !== 'N',
		'attributes' => ['id' => 'add-template-stamps-input', 'name' => 'WITH_STAMPS', 'value' => 'Y'],
	],
];

// script.js binds to the wrapper id and shows or hides it, so the button lives inside a block node.
$renderActionButton = static function (string $id, string $wrapClass, ?string $text, ?string $testId = null): void {
	?>
	<div class="<?= $wrapClass ?>" id="<?= $id ?>">
		<button
			type="button"
			class="ui-btn --air ui-btn-sm ui-btn-no-caps --style-plain-accent"<?php
			if ($testId !== null)
			{
				?> data-testid="<?= $testId ?>"<?php
			}
		?>><span class="ui-btn-text"><?= $text ?></span></button>
	</div>
	<?php
};

?>
<div class="<?= implode(' ', $wrapClassList) ?>">
	<div class="docs-template-error-message" id="upload-template-error-message"<?php

	if (!empty($arResult['ERROR']))
	{
	?> style="display: block;"><?= htmlspecialcharsbx($arResult['ERROR']);
	}
	else
	{
		?>><?php
	} ?></div><?php

	if (empty($arResult['ERROR']))
	{
		?>
		<form>
			<input type="file" name="body" id="upload-template-button"/>
			<div class="docs-template-load-drag" id="upload-template-upload-block">
				<div class="docs-template-load-title-inner">
					<span class="docs-template-load-title"><?= Loc::getMessage('DOCGEN_TEMPLATE_ADD_FILE'); ?></span>
					<div class="docs-template-info-message" id="upload-template-progress-message"><?= Loc::getMessage(
							'DOCGEN_TEMPLATE_ADD_PROGRESS'
						); ?></div>
					<div class="docs-template-success-message" id="upload-template-success-message"><?= Loc::getMessage(
							'DOCGEN_TEMPLATE_ADD_SUCCESS'
						); ?></div>
				</div>
				<div class="docs-template-load-drag-zone-wrap">
					<div class="docs-template-load-drag-zone" id="upload-template-dragndrop-zone">
						<div class="docs-template-load-drag-inner">
							<span class="docs-template-load-drag-text"><?= Loc::getMessage(
									'DOCGEN_TEMPLATE_ADD_DRAG_HERE'
								); ?></span>
						</div>
					</div>
					<div class="docs-template-close-drag-zone" id="upload-template-dragndrop-cancel"></div>
				</div>
				<div class="docs-template-load-notice">
					<span class="docs-template-load-notice-text"><?= Loc::getMessage(
							'DOCGEN_TEMPLATE_ADD_FORMATS'
						); ?></span>
				</div>
			</div>
			<div class="docs-template-load-result" id="upload-template-file-block" data-testid="documentgenerator-template-file-card">
				<div class="docs-template-load-result-inner">
					<div class="docs-template-load-result-preview">
						<span class="docs-template-load-result-img"></span>
						<span class="docs-template-load-result-name" id="upload-template-file-name" data-testid="documentgenerator-template-file-name"><?= $arResult['TEMPLATE']['fileName']
								? htmlspecialcharsbx($arResult['TEMPLATE']['fileName']) : ''; ?></span>
					</div>
					<div class="docs-template-load-result-size" id="upload-template-file-size"><?= $arResult['TEMPLATE']['fileSize']
							? CFile::FormatSize($arResult['TEMPLATE']['fileSize']) : '' ?></div>
					<div class="docs-template-load-result-actions"><?php
						if (!empty($arResult['params']['defaultCode']))
						{
							$renderActionButton(
								'upload-template-reinstall',
								'docs-template-load-result-action',
								Loc::getMessage('DOCGEN_TEMPLATE_ADD_REINSTALL'),
							);
						}
						if (isset($arResult['TEMPLATE']['FILE_ID']) && $arResult['TEMPLATE']['FILE_ID'] > 0)
						{
							$renderActionButton(
								'upload-template-download-file',
								'docs-template-load-result-action',
								Loc::getMessage('DOCGEN_TEMPLATE_ADD_DOWNLOAD'),
							);
						}
						$renderActionButton(
							'upload-template-delete-file',
							'docs-template-load-result-action',
							Loc::getMessage('DOCGEN_TEMPLATE_ADD_UPLOAD_NEW'),
							'documentgenerator-template-file-upload-new-btn',
						);
					?></div>
				</div>
			</div>
			<div class="docs-template-load-crm" id="add-template-name-block">
				<div class="docs-template-load-block-wrap">
					<div class="docs-template-load-input-container">
						<label class="docs-template-load-title"><?= Loc::getMessage(
								'DOCGEN_TEMPLATE_ADD_NAME'
							); ?></label>
						<input class="docs-template-load-input" name="NAME" value="<?= htmlspecialcharsbx(
							$arResult['TEMPLATE']['NAME']
						); ?>" id="add-template-name-input" data-testid="documentgenerator-template-name-input"/>
					</div>
				</div>
			</div>
			<div class="docs-template-load-crm" id="add-template-active-block">
				<div class="docs-template-load-block-wrap">
					<div class="docs-template-load-check-container">
						<span class="docs-template-load-checkbox" id="add-template-active-checkbox"></span>
						<label class="docs-template-load-title" for="add-template-active-input"><?= Loc::getMessage(
								'DOCGEN_TEMPLATE_ADD_ACTIVE'
							); ?></label>
					</div>
					<div class="docs-template-load-check-container">
						<span class="docs-template-load-checkbox" id="add-template-stamps-checkbox"></span>
						<label class="docs-template-load-title" for="add-template-stamps-input"><?= Loc::getMessage(
								'DOCGEN_TEMPLATE_ADD_WITH_STAMPS'
							); ?></label>
					</div>
				</div>
			</div>
			<div class="docs-template-load-numerator" id="add-template-products-table-type-block">
				<div class="docs-template-load-block-wrap">
					<div class="docs-template-load-block-title-inner">
						<span class="docs-template-load-title"><?= Loc::getMessage(
								'DOCGEN_TEMPLATE_ADD_PRODUCTS_TABLE_VARIANT_TITLE'
							); ?></span>
					</div>
					<div class="docs-template-load-product-type-select-wrap">
						<select class="docs-template-load-select docs-template-load-indentation-14" id="docs-template-products-table-variant-select">
							<?php
							foreach ($arResult['PRODUCTS_TABLE_VARIANT'] as $type) : ?>
								<option value="<?= $type; ?>"
									<?= ($arResult['TEMPLATE']['PRODUCTS_TABLE_VARIANT'] === $type) ? 'selected="selected"' : ''; ?>
								><?= Loc::getMessage(
										'DOCGEN_TEMPLATE_ADD_PRODUCTS_TABLE_VARIANT' . ($type ? '_' . mb_strtoupper($type) : '')
									) ?></option>
							<?php
							endforeach; ?>
						</select>
					</div>
				</div>
			</div>
			<div class="docs-template-load-crm" id="add-template-provider-block">
				<div class="docs-template-load-block-wrap">
					<div class="docs-template-load-block-title-inner">
						<span class="docs-template-load-title"><?= Loc::getMessage(
								'DOCGEN_TEMPLATE_ADD_MAIN_PROVIDER'
							); ?></span>
					</div>
					<div class="docs-template-load-block-section" id="container-add-template-providers" data-testid="documentgenerator-template-providers">
						<span class="docs-template-load-block-arrow" id="container-add-template-providers-show">
							<span class="docs-template-load-block-arrow-icon"></span>
						</span>
					</div>
				</div>
			</div>
			<?php if (!empty($arResult['TITLE_PATTERN_ENABLED'])): ?>
				<div class="docs-template-load-crm" id="documentgenerator-title-pattern-block">
					<div class="docs-template-load-block-wrap">
						<div id="documentgenerator-title-pattern"></div>
					</div>
				</div>
			<?php endif; ?>
			<?php if (!DepartmentAccessCodesMigrateAgent::isDone()): ?>
				<div class="docs-template-load-user" id="add-template-user-block">
					<div class="docs-template-load-block-wrap">
						<div class="docs-template-load-block-title-inner">
							<span class="docs-template-load-title"><?= Loc::getMessage(
									'DOCGEN_TEMPLATE_ADD_USERS'
								); ?></span>
						</div>
						<div class="docs-template-load-block-section">
							<span class="docs-template-load-block-item docs-template-load-block-item-user" id="container-<?= $arResult['userSelectorName']; ?>">
							</span>
							<a class="docs-template-load-block-link" id="link_<?= $arResult['userSelectorName']; ?>" onclick="BX.DocumentGenerator.UploadTemplate.openUserSelector(this.parentNode); return false;"><?= Loc::getMessage(
									'DOCGEN_TEMPLATE_ADD_ADD_USER_LINK'
								); ?></a>
						</div>
					</div>
				</div>
				<?php
					$APPLICATION->IncludeComponent(
						'bitrix:main.ui.selector',
						'.default',
						[
							'ID' => $arResult['userSelectorName'],
							'BIND_ID' => 'link_' . $arResult['userSelectorName'],
							'ITEMS_SELECTED' => $arResult['TEMPLATE']['USERS'],
							'CALLBACK' => [
								'select' => 'BX.DocumentGenerator.UploadTemplate.onSelectUser',
								'unSelect' => 'BX.DocumentGenerator.UploadTemplate.onUnSelectUser',
							],
							'OPTIONS' => [
								'extranetContext' => false,
								'eventInit' => 'BX.DocumentGenerator.UploadTemplate:init',
								'eventOpen' => 'BX.DocumentGenerator.UploadTemplate:open',
								'context' => 'ADD_TEMPLATE_USER',
								'contextCode' => 'U',
								'useSearch' => 'Y',
								'userNameTemplate' => \CSite::GetNameFormat(),
								'useClientDatabase' => 'N',
								'allowEmailInvitation' => 'N',
								'enableAll' => 'Y',
								'enableDepartments' => 'Y',
								'enableSonetgroups' => 'Y',
								'departmentSelectDisable' => 'N',
								'allowAddUser' => 'N',
								'allowAddCrmContact' => 'N',
								'allowAddSocNetGroup' => 'N',
								'allowSearchEmailUsers' => 'N',
								'allowSearchCrmEmailUsers' => 'N',
								'allowSearchNetworkUsers' => 'N',
							],
						],
						false,
						['HIDE_ICONS' => 'Y'],
					);
				?>
			<?php else: ?>
				<div class="docs-template__template-user-control" id="add-template-user-block-v2">
					<div class="docs-template-load-block-wrap">
						<span class="docs-template-load-title">
							<?= Loc::getMessage('DOCGEN_TEMPLATE_ADD_USERS') ?>
						</span>
						<div id="docs-template-users-tag-selector-container"></div>
					</div>
				</div>
			<?php endif; ?>
			<div class="docs-template-load-numerator" id="add-template-region-block">
				<div class="docs-template-load-block-wrap">
					<div class="docs-template-load-block-title-inner">
						<span class="docs-template-load-title"><?= Loc::getMessage(
								'DOCGEN_TEMPLATE_ADD_TEMPLATE_REGION'
							); ?></span>
					</div>
					<div class="docs-template-load-num-select-wrap">
						<select class="docs-template-load-select docs-template-load-indentation-14" id="docs-template-region-select">
							<?php
							foreach ($arResult['REGIONS'] as $code => $description)
							{
								?>
								<option value="<?= htmlspecialcharsbx($code); ?>"
									<?= ($arResult['TEMPLATE']['REGION'] == $code) ? 'selected="selected"' : ''; ?>
								><?= htmlspecialcharsbx($description['TITLE']); ?></option>
								<?php
							} ?>
						</select>
						<div class="docs-template-load-num-btn-block"><?php
							$renderActionButton(
								'docs-template-region-edit-btn',
								'docs-template-load-num-btn'
									. (!is_numeric($arResult['TEMPLATE']['REGION']) ? ' template-edit-hidden' : ''),
								Loc::getMessage('DOCGEN_TEMPLATE_ADD_TEMPLATE_NUMERATOR_EDIT'),
							);
							$renderActionButton(
								'docs-template-region-create-btn',
								'docs-template-load-num-btn',
								Loc::getMessage('DOCGEN_TEMPLATE_ADD_TEMPLATE_NUMERATOR_CREATE'),
							);
						?></div>
					</div>
				</div>
			</div>
			<?php if (!empty($arResult['timezoneFeatureEnabled'])): ?>
				<div class="docs-template-load-numerator" id="add-template-timezone-block">
					<div class="docs-template-load-block-wrap">
						<div class="docs-template-load-block-title-inner">
							<span class="docs-template-load-title">
								<?= Loc::getMessage('DOCGEN_TEMPLATE_ADD_TIMEZONE') ?>
							</span>
						</div>
						<div class="docs-template-load-num-select-wrap">
							<select
								class="docs-template-load-select docs-template-load-indentation-14"
								id="docs-template-timezone-select"
							>
								<option value="" <?= $arResult['TEMPLATE']['TIMEZONE'] === null ? 'selected="selected"' : '' ?>>
									<?= Loc::getMessage('DOCGEN_TEMPLATE_ADD_TIMEZONE_INHERIT') ?>
								</option>
								<?php foreach ($arResult['timezoneItems'] as $timezoneItem): ?>
									<option
										value="<?= htmlspecialcharsbx($timezoneItem['value']) ?>"
										<?= $arResult['TEMPLATE']['TIMEZONE'] === $timezoneItem['value'] ? 'selected="selected"' : '' ?>
									>
										<?= htmlspecialcharsbx($timezoneItem['label']) ?>
									</option>
								<?php endforeach ?>
							</select>
						</div>
					</div>
				</div>
			<?php endif ?>
			<div class="docs-template-load-numerator" id="add-template-numerator-block">
				<div class="docs-template-load-block-wrap">
					<div class="docs-template-load-block-title-inner">
						<span class="docs-template-load-title"><?= Loc::getMessage(
								'DOCGEN_TEMPLATE_ADD_TEMPLATE_NUMERATOR'
							); ?></span>
					</div>
					<div class="docs-template-load-num-select-wrap">
						<select class="docs-template-load-select docs-template-load-indentation-14" id="docs-template-num-select">
							<?php
							foreach ($arResult['numeratorList'] as $numeratorData) : ?>
								<option value="<?= (int)$numeratorData['id']; ?>"
									<?= ($arResult['TEMPLATE']['NUMERATOR_ID'] == $numeratorData['id'])
										? 'selected="selected"' : ''; ?>
								><?= htmlspecialcharsbx($numeratorData['name']); ?></option>
							<?php
							endforeach; ?>
						</select>
						<div class="docs-template-load-num-btn-block"><?php
							$renderActionButton(
								'docs-template-numerator-edit-btn',
								'docs-template-load-num-btn',
								Loc::getMessage('DOCGEN_TEMPLATE_ADD_TEMPLATE_NUMERATOR_EDIT'),
							);
							$renderActionButton(
								'docs-template-numerator-create-btn',
								'docs-template-load-num-btn',
								Loc::getMessage('DOCGEN_TEMPLATE_ADD_TEMPLATE_NUMERATOR_CREATE'),
							);
						?></div>
					</div>
				</div>
			</div>
			<div class="docs-template-load-crm" id="add-template-custom-fields-block">
			<?php
				if (
					isset($arResult['TEMPLATE']['CUSTOM_FIELDS'], $arResult['customFieldsManager'])
					&& is_array($arResult['TEMPLATE']['CUSTOM_FIELDS'])
				)
				{
					foreach ($arResult['TEMPLATE']['CUSTOM_FIELDS'] as $fieldData) : ?>
						<?= $arResult['customFieldsManager']->renderField($fieldData) ?>
					<?php endforeach;
				}
			?>
			</div>
			<div class="docs-template-load-buttons docs-template-load-buttons-slider" id="add-template-buttons-block" data-testid="documentgenerator-template-footer">
				<div class="docs-template-load-buttons-inner">
					<button
						type="submit"
						class="ui-btn --air ui-btn-lg ui-btn-no-caps --style-filled"
						id="add-template-save-button"
						data-testid="documentgenerator-template-save-btn"
					><span class="ui-btn-text"><?= Loc::getMessage('DOCGEN_TEMPLATE_ADD_SAVE') ?></span></button>
					<button
						type="button"
						class="ui-btn --air ui-btn-lg ui-btn-no-caps --style-plain"
						id="add-template-cancel-button"
						data-testid="documentgenerator-template-cancel-btn"
					><span class="ui-btn-text"><?= Loc::getMessage('DOCGEN_TEMPLATE_ADD_CANCEL') ?></span></button>
				</div>
			</div>
		</form>
		<script>
			BX.ready(function()
			{
				BX.DocumentGenerator.UploadTemplate.init(<?= CUtil::PhpToJSObject($arResult['params']); ?>);
				BX.DocumentGenerator.UploadTemplate.moduleId = '<?= CUtil::JSEscape($arParams['MODULE']); ?>';
				BX.DocumentGenerator.UploadTemplate.providers = <?= CUtil::PhpToJSObject($arResult['PROVIDERS']); ?>;
				<?php if(!empty($arResult['TEMPLATE']))
				{
					?>BX.DocumentGenerator.UploadTemplate.setTemplateData(<?= CUtil::PhpToJSObject($arResult['TEMPLATE']); ?>);<?php
				}

				if (DepartmentAccessCodesMigrateAgent::isDone())
				{
					?>
						BX.DocumentGenerator.UploadTemplate.initTemplateUserTagSelector();
					<?php
				}

				?>BX.DocumentGenerator.UploadTemplate.initProviderPopup();
				BX.DocumentGenerator.UploadTemplate.initTitlePattern();
				BX.DocumentGenerator.UploadTemplate.regions = <?= CUtil::PhpToJSObject(
					Converter::toJson()->process($arResult['REGIONS'])
				); ?>;
				BX.message(<?= Json::encode(Loc::loadLanguageFile(__FILE__)) ?>);

				<?= Json::encode($checkboxes) ?>.forEach(function(options)
				{
					var container = BX(options.containerId);
					try
					{
						var checkbox = new BX.UI.System.Checkbox.Checkbox({
							checked: options.checked,
							attributes: options.attributes,
						});
						BX.append(checkbox.render(), container);
					}
					catch (error)
					{
						// Fallback keeps the form usable when ui.system.checkbox is unavailable.
						BX.cleanNode(container);
						BX.append(BX.create('input', {
							attrs: Object.assign({ type: 'checkbox' }, options.attributes),
							props: { checked: options.checked },
						}), container);
					}
				});
			});

			<?php
				if (!empty($arResult['TEMPLATE']['CUSTOM_FIELDS_JS'])): ?>
					<?= $arResult['TEMPLATE']['CUSTOM_FIELDS_JS']; ?>
				<?php endif;
			?>
		</script>
		<?php
	} ?>
</div>
