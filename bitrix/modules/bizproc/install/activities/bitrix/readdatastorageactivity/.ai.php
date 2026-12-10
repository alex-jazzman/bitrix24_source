<?php

use Bitrix\Bizproc\FieldType;
use Bitrix\Bizproc\Integration\AiAssistant\ActivityAiPropertyConverter;
use Bitrix\Bizproc\Integration\AiAssistant\Interface\IBPActivityAiDescription;
use Bitrix\Bizproc\Internal\Entity\Activity\Setting;
use Bitrix\Bizproc\Internal\Entity\Activity\SettingCollection;

if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
	die();
}

/**
 * The filter of the node is the one setting the properties map cannot type: the dialog draws it through a JS
 * control and the map declares it CUSTOM, so the name travelled as a passthrough one - accepted by name, with
 * nothing behind it - and was then carried over from the published version alone. An agent could therefore not
 * compose a filtered read at all, though the filter is the only way it can name the record to read.
 *
 * Described here, the shape of the value travels with the type itself
 * ({@see \Bitrix\Bizproc\BaseType\ConditionGroup::getAiSettingType()}), which spells out the condition tree and
 * the operators it takes, and the check of a graph judges the value against it. What the description adds is
 * what the type cannot know: the fields this node addresses and what an unusable filter costs while the process
 * runs.
 */
class CBPAiReadDataStorageActivity implements IBPActivityAiDescription
{
	public function getAiDescribedSettings(array $documentType): SettingCollection
	{
		// Only the one name the map cannot type: everything it types is taken from it and this collection is
		// merged on top ({@see \Bitrix\Bizproc\Integration\AiAssistant\ActivityAiDescriptionMerger}).
		return (new SettingCollection())->add(new Setting(
			name: 'DynamicFilterFields',
			description:
				'Which records of the storage the node reads, as a group of conditions. A field is addressed by'
				. ' the code of a storage column or by one of the service fields every storage carries - ID,'
				. ' WORKFLOW_ID, DOCUMENT_ID, TEMPLATE_ID, CREATED_BY, CREATED_TIME; the object of a condition'
				. ' decides nothing here, and the editor writes "Document" into it. The value of a condition may'
				. ' be a literal, a substitution like "{=Document:TITLE}" or "{=A1001_0001_0001_0003:Value}", or'
				. ' a calculation like =dateadd({=System:Now},"-7d"), all resolved when the process runs.'
				. ' The node needs a filter that selects something: a filter with no condition at all, and one'
				. ' naming a field the storage does not have, are both read as selecting nothing - the single'
				. ' return mode then fails the block with "record not found" while the process runs, and the'
				. ' collection mode answers with an empty collection.',
			type: ActivityAiPropertyConverter::settingTypeOf(FieldType::CONDITIONGROUP),
		));
	}
}
