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
 * The filter of the node names the records it deletes, and until it was described the name travelled as a
 * passthrough one - accepted by name, with nothing behind it - and was then carried over from the published
 * version alone. An agent could therefore not compose a conditional delete at all, and the only alternative the
 * node offers is the mode that empties the storage whole.
 *
 * Described here, the shape of the value travels with the type itself
 * ({@see \Bitrix\Bizproc\BaseType\ConditionGroup::getAiSettingType()}), which spells out the condition tree and
 * the operators it takes, and the check of a graph judges the value against it. What the description adds is
 * what the type cannot know: the fields this node addresses, and that the filter is read in one of the two
 * delete modes only.
 */
class CBPAiDeleteDataStorageActivity implements IBPActivityAiDescription
{
	public function getAiDescribedSettings(array $documentType): SettingCollection
	{
		// Only the one name the map types as a scalar: everything else is taken from the map and this collection
		// is merged on top ({@see \Bitrix\Bizproc\Integration\AiAssistant\ActivityAiDescriptionMerger}).
		return (new SettingCollection())->add(new Setting(
			name: 'DynamicFilterFields',
			description:
				'Which records of the storage the node deletes, as a group of conditions. Read in the "multiple"'
				. ' delete mode alone - the "all" mode empties the storage whatever stands here. A field is'
				. ' addressed by the code of a storage column or by one of the service fields every storage'
				. ' carries - ID, WORKFLOW_ID, DOCUMENT_ID, TEMPLATE_ID, CREATED_BY, CREATED_TIME; the object of'
				. ' a condition decides nothing here, and the editor writes "Document" into it. The value of a'
				. ' condition may be a literal, a substitution like "{=Document:TITLE}" or'
				. ' "{=A1001_0001_0001_0003:Value}", or a calculation like =dateadd({=System:Now},"-7d"), all'
				. ' resolved when the process runs. In the "multiple" mode the filter has to select something: a'
				. ' filter with no condition at all, and one naming a field the storage does not have, are both'
				. ' read as selecting nothing and fail the block with "record not found" while the process runs'
				. ' instead of deleting anything.',
			type: ActivityAiPropertyConverter::settingTypeOf(FieldType::CONDITIONGROUP),
		));
	}
}
