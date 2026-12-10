<?php

use Bitrix\Bizproc\FieldType;
use Bitrix\Bizproc\Integration\AiAssistant\ActivityAiPropertyConverter;
use Bitrix\Bizproc\Integration\AiAssistant\Interface\IBPActivityAiDescription;
use Bitrix\Bizproc\Internal\Entity\Activity\Setting;
use Bitrix\Bizproc\Internal\Entity\Activity\SettingCategory;
use Bitrix\Bizproc\Internal\Entity\Activity\SettingCollection;
use Bitrix\Bizproc\Workflow\Template\SourceType;

if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
	die();
}

/**
 * Hand-written schema: the loop draws its dialog through a JS selector and carries no properties map, so the
 * auto-describer produced nothing typed for it. Both bindings of the source reached the agent as passthrough
 * names instead - accepted by name and never checked - and the agent was told neither that the pair is
 * mandatory nor what either half holds.
 *
 * The dialog writes `Variable`, `Object` and, when the source is an activity output of the right shape, the
 * computed `ValueReturnProperties` ({@see CBPForEachActivity::GetPropertiesDialogValues}). The legacy designer
 * adds `_DesMinimized` on top of them from the canvas. All four are accounted for here, and that is what makes
 * the two bindings typed: a name the schema describes stops travelling among the names accepted beside it, and
 * such a name overrides the typed check whenever its value is an array.
 *
 * The two the server owns are described but never published as settings - the agent is not invited to fill in a
 * value it has nothing to compute from. They keep reaching the agent all the same, by the activity's own
 * passthrough declaration and by the reverse projection respectively, because a template that already carries
 * them from the editor has to pass the name check on the way back.
 */
class CBPAiForEachActivity extends CBPForEachActivity implements IBPActivityAiDescription
{
	public function __construct($name = 'foreachactivity')
	{
		parent::__construct($name);
	}

	public function getAiDescribedSettings(array $documentType): SettingCollection
	{
		$settings = new SettingCollection();

		$settings->add(new Setting(
			name: 'Variable',
			description:
				'The name of the multiple value the loop walks through, inside the source named by "Object". For'
				. ' a variable, parameter or constant of the process it is that entry\'s own id; for a document'
				. ' field it is the field code as document.field.list reports it; for another block it is the id'
				. ' of one of that block\'s return properties. The loop hands each element to its body as the'
				. ' "Value" output and the element key as "Key".',
			type: ActivityAiPropertyConverter::settingTypeOf(FieldType::STRING),
			required: true,
		));

		$settings->add(new Setting(
			name: 'Object',
			description:
				'Where the value named by "Variable" is looked up: "Variable", "Parameter", "Constant",'
				. ' "GlobalVar", "GlobalConst", "Document" for a field of the document, or the id of an earlier'
				. ' block whose output is walked through. Left out it means "Variable" - but send it explicitly,'
				. ' because the pair is what the loop resolves its source by and a wrong half yields an empty'
				. ' source, which the loop treats as "nothing to walk" rather than as an error.',
			type: ActivityAiPropertyConverter::settingTypeOf(FieldType::STRING),
			required: true,
			defaultValue: SourceType::Variable,
		));

		$settings->add(new Setting(
			name: 'ValueReturnProperties',
			description:
				'The descriptor the editor derives for the "Value" output when the source is a block that returns'
				. ' a list of documents: it is what lets the blocks after the loop address the fields of the'
				. ' current element. Computed by the server from the source the two settings above name, never'
				. ' authored - anything sent here is dropped.',
			type: ActivityAiPropertyConverter::SETTING_TYPE_MAP,
			category: SettingCategory::Computed,
		));

		$settings->add(new Setting(
			name: '_DesMinimized',
			description:
				'Whether the block is drawn folded on the canvas of the legacy editor: "Y" folded, "N" or absent'
				. ' unfolded. State of the editor rather than a setting of the loop - the server keeps whatever'
				. ' the published version holds and a new block is unfolded, so anything sent here is ignored.',
			type: ActivityAiPropertyConverter::settingTypeOf(FieldType::STRING),
			category: SettingCategory::ServerManaged,
		));

		return $settings;
	}
}
