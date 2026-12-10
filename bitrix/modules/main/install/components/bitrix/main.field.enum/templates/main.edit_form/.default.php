<?php

if(!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
	die();
}

/** @var array $arResult */
/** @var EnumUfComponent $component */

use Bitrix\Main\Localization\Loc;
use Bitrix\Main\Text\HtmlFilter;
use Bitrix\Main\UserField\Renderer;
use Bitrix\Main\UserField\Types\BaseType;
use Bitrix\Main\UserField\Types\EnumType;
use Bitrix\Main\Web\Json;

$isMultiple = ($arResult['userField']['MULTIPLE'] ?? 'N') === 'Y';

if ($arResult['userField']['SETTINGS']['DISPLAY'] === EnumType::DISPLAY_UI)
{
	?>
	<input
		type="hidden"
		value=""
		id="<?= $arResult['fieldName'] ?>_default"
	>
	<span <?= $component->getHtmlBuilder()->buildTagAttributes($arResult['spanAttrList']) ?>>
			<?php
			if(!empty($arResult['attrList']))
			{
				foreach($arResult['attrList'] as $attrList)
				{
					?>
					<input <?= $component->getHtmlBuilder()->buildTagAttributes($attrList) ?>>
					<?php
				}
			}
			?>
			</span>

	<span id="<?= $arResult['controlNodeId'] ?>"></span>

	<?php
	if (empty($arResult['currentValue']))
	{
		foreach ($arResult['additionalParameters']['items'] as $itemId => $item)
		{
			if (
				(!isset($arResult['userField']['ENTITY_VALUE_ID']) || $arResult['userField']['ENTITY_VALUE_ID'] <= 0)
				&& ($item['DEF'] ?? 'N') === 'Y'
			)
			{
				if ($isMultiple)
				{
					$arResult['currentValue'][] = [
						'NAME' => $item['VALUE'],
						'VALUE' => $item['ID'],
					];
				}
				else
				{
					$arResult['currentValue'] = [
						'NAME' => $item['VALUE'],
						'VALUE' => (int)$item['ID'],
					];

					break;
				}
			}
		}
	}

	$scriptParams = Json::encode([
		'fieldName' => $arResult['fieldNameJs'],
		'container' => $arResult['controlNodeId'],
		'valueContainerId' => $arResult['valueContainerId'],
		'block' => $arResult['block'],
		'value' => $arResult['currentValue'],
		'items' => $arResult['items'],
		'params' => $arResult['params']
	]);
	$script = <<<EOT
<script>
	BX.ready(function (){
		new BX.Desktop.Field.Enum.Ui({$scriptParams});
	});
</script>
EOT;
	print $script;
}
elseif ($arResult['userField']['SETTINGS']['DISPLAY'] === EnumType::DISPLAY_DIALOG)
{
	if ($arResult['userField']['EDIT_IN_LIST'] !== 'Y')
	{
		$arResult['additionalParameters']['mode'] = BaseType::MODE_VIEW;
		$arResult['additionalParameters']['showInputs'] = true;
		$field = new Renderer($arResult['userField'], $arResult['additionalParameters']);
		print $field->render();

		return;
	}

	$postfix = $this->randString();
	if ($component->isAjaxRequest())
	{
		$postfix .= time();
	}
	$fieldNameForEvent = $arResult['targetNodeId'] . '_default_' . $postfix;
	$arResult['targetNodeId'] .= $postfix;
	$emptyValueTitle = $arResult['userField']['SETTINGS']['CAPTION_NO_VALUE'] ?? '';
	if ($emptyValueTitle === '')
	{
		$emptyValueTitle = EnumType::getEmptyCaption($arResult['userField']);
	}

	$scriptParams = Json::encode([
		'targetNodeId' => $arResult['targetNodeId'],
		'fieldName' => $arResult['fieldNameJs'],
		'fieldNameForEvent' => $fieldNameForEvent,
		'isMultiple' => ($isMultiple ? 'true' : 'false'),
		'items' => $arResult['items'],
		'emptyValueTitle' => $emptyValueTitle,
		'fieldTitle' => $arResult['userField']['EDIT_FORM_LABEL'],
		'messages' => [
			'addButtonCaption' => Loc::getMessage('MAIN_FIELD_ENUM_TAG_SELECTOR_SELECT_ELEMENT'),
			'addButtonCaptionMore' => Loc::getMessage('MAIN_FIELD_ENUM_TAG_SELECTOR_SELECT_MORE'),
		]
	]);
	?>
	<input type="hidden" id="<?= $fieldNameForEvent ?>" value="">
	<div class="ui-ctl ui-ctl-textbox ui-ctl-w100" id="<?= $arResult['targetNodeId'] ?>"></div>
	<?php
	$script = <<<EOT
<script>
	BX.ready(function ()
	{
		new BX.Desktop.Field.Enum.Dialog({$scriptParams});
	});
</script>
EOT;
	print $script;
}
elseif ($arResult['userField']['SETTINGS']['DISPLAY'] === EnumType::DISPLAY_CHECKBOX)
{
	if($arResult['userField']['MULTIPLE'] === 'Y')
	{
		$type = 'checkbox';
		?>
		<input
			type="hidden"
			value=""
			name="<?= HtmlFilter::encode($arResult['fieldName']) ?>"
		>
		<?php
	}
	else
	{
		$type = 'radio';
	}

	$isWasSelect = false;
	$result = '';

	foreach($arResult['additionalParameters']['items'] as $itemId => $item)
	{
		$isSelected = (
			(in_array($itemId, $arResult['additionalParameters']['VALUE']))
			|| ($arResult['userField']['ENTITY_VALUE_ID'] <= 0 && isset($item['DEF']) && $item['DEF'] === 'Y')
		);
		$isWasSelect = ($isWasSelect || $isSelected);
		$checked = ($isSelected ? ' checked' : '');
		$editInList = ($arResult['userField']['EDIT_IN_LIST'] !== 'Y' ? ' disabled="disabled" ' : '');

		$result .= <<<EOL
				<label>
					<input 
						type="{$type}" 
						value="{$item['ID']}"  
						name="{$arResult['fieldName']}"
						{$checked} 
						{$editInList}
					>
					{$item['VALUE']}
				</label>
				<br>
EOL;
	}
	if($arResult['userField']['MANDATORY'] !== 'Y')
	{
		?>
		<label>
			<input
				type="<?= $type ?>"
				value=""
				name="<?= HtmlFilter::encode($arResult['fieldName']) ?>"
				<?= (!$isWasSelect ? ' checked' : '') ?>
				<?= ($arResult['userField']['EDIT_IN_LIST'] !== 'Y' ? ' disabled="disabled" ' : '') ?>
			>
			<?= HtmlFilter::encode(EnumType::getEmptyCaption($arResult['userField'])) ?>
		</label>
		<br>
		<?php
	}
	print $result;
}
elseif ($arResult['userField']['SETTINGS']['DISPLAY'] === EnumType::DISPLAY_LIST)
{
	?>
	<select
		name="<?= HtmlFilter::encode($arResult['fieldName']) ?>"
		size="<?= $arResult['size'] ?>"
		<?= ($arResult['userField']['MULTIPLE'] === 'Y' ? ' multiple' : '') ?>
		<?= ($arResult['userField']['EDIT_IN_LIST'] !== 'Y' ? ' disabled="disabled" ' : '') ?>
	>
		<?php
		$isWasSelect = false;
		$result = '';

		$showNoValue = ($arParams['userField']['SETTINGS']['SHOW_NO_VALUE'] ?? 'N');
		if ($showNoValue === 'Y' && ($arParams['userField']['MANDATORY'] ?? 'N') === 'Y')
		{
			$result .= '<option></option>';
		}

		foreach($arResult['additionalParameters']['items'] as $itemId => $item)
		{
			$isSelected = (
				in_array($itemId, $arResult['additionalParameters']['VALUE'])
				|| (
					(!isset($arResult['userField']['ENTITY_VALUE_ID']) || $arResult['userField']['ENTITY_VALUE_ID'] <= 0)
					&& isset($item['DEF'])
					&& $item['DEF'] === 'Y'
				)
			);

			$fullValue = $shortValue = $item['VALUE'];
			$valueTitle = '';

			if(mb_strlen($item['~VALUE']) > EnumUfComponent::MAX_OPTION_LENGTH)
			{
				$textParser = new CTextParser();
				$shortValue = HtmlFilter::encode($textParser->html_cut($item['~VALUE'], EnumUfComponent::MAX_OPTION_LENGTH));
				$valueTitle = 'title="' . HtmlFilter::encode($item['~VALUE']) . '"';
			}

			$isWasSelect = ($isWasSelect || $isSelected);
			$selected = ($isSelected ? ' selected' : '');
			$result .= <<<EOL
				<option 
					{$valueTitle} 
					value="{$item['ID']}" 
					{$selected}
				>
					{$shortValue}
				</option>
EOL;
		}
		if($arResult['userField']['MANDATORY'] !== 'Y')
		{
			?>
			<option
				value=""
				<?= (!$isWasSelect ? ' selected' : '') ?>
			>
				<?= HtmlFilter::encode(EnumType::getEmptyCaption($arResult['userField'])) ?>
			</option>
			<?php
		}
		print $result;
		?>
	</select>
	<?php
}
