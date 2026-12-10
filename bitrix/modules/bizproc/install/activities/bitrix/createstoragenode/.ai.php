<?php

use Bitrix\Bizproc\FieldType;
use Bitrix\Bizproc\Integration\AiAssistant\ActivityAiPropertyConverter;
use Bitrix\Bizproc\Integration\AiAssistant\Interface\IBPActivityAiDescription;
use Bitrix\Bizproc\Internal\Entity\Activity\Setting;
use Bitrix\Bizproc\Internal\Entity\Activity\SettingCategory;
use Bitrix\Bizproc\Internal\Entity\Activity\SettingCollection;
use Bitrix\Bizproc\Internal\Entity\Activity\SettingKeyMode;
use Bitrix\Bizproc\Internal\Entity\Activity\SettingOption;
use Bitrix\Bizproc\Internal\Entity\Activity\SettingOptionCollection;
use Bitrix\Bizproc\Internal\Service\StorageActivity\StorageActivityService;

if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
	die();
}

/**
 * The columns the node creates are the one setting of this block the properties map cannot type: the dialog
 * draws them through a JS selector and stores them as a list of objects, so the whole list travelled as a
 * passthrough name - accepted by name, with nothing behind it - and an agent was told only that the name exists.
 *
 * Both names the block persists beside the typed ones are accounted for here, and that is what makes the list
 * typed: a name the schema describes stops travelling among the names accepted beside it, and such a name
 * overrides the typed check whenever its value is an array
 * ({@see \Bitrix\BizprocDesigner\Internal\Integration\AiAssistant\Validator\AgentSettingNameValidator}).
 */
class CBPAiCreateStorageNode extends CBPCreateStorageNode implements IBPActivityAiDescription
{
	public function __construct($name = 'createstoragenode')
	{
		parent::__construct($name);
	}

	public function getAiDescribedSettings(array $documentType): SettingCollection
	{
		$map = static::getPropertiesMap($documentType);

		// Dropped from the converted map and described below instead: of two settings sharing a name the
		// merger keeps the first one, so the converted map would shadow the curated text.
		unset($map['StorageCode'], $map['SelectedFields']);

		return (new ActivityAiPropertyConverter())
			->convertMap($map, $documentType)
			->add(
				new Setting(
					name: 'StorageCode',
					// Every condition is worded exactly as the refusal of the agent entry words it
					// (CreateStorageNodePolicy::REASON_CODE_NOT_OWNED): one predicate must not read as two rules.
					description: 'Code of the storage. It must end with the {=Workflow:TemplateId} substitution'
						. ' placed after a non-empty prefix of up to 50 latin letters, digits and underscores that'
						. ' does not end with a digit, for example DAY_PLANNER_{=Workflow:TemplateId}: the'
						. ' substitution binds the storage to this template. The only alternative is a code the'
						. ' published template already created. Either way the code must carry no leading or'
						. ' trailing whitespace.',
					type: FieldType::STRING,
					required: true,
				)
			)
			->add($this->makeSelectedFields())
			->add(
				new Setting(
					name: 'StorageFields',
					description:
						'The map of the columns the storage ended up with, keyed by column code. Built by the'
						. ' server while the process runs, out of the columns created from SelectedFields plus'
						. ' the service columns every storage carries - never authored, so anything sent here is'
						. ' ignored.',
					type: ActivityAiPropertyConverter::SETTING_TYPE_MAP,
					category: SettingCategory::Computed,
				)
			)
		;
	}

	/**
	 * The columns to create, as a list of objects. The storage they belong to is not part of an element: the
	 * node resolves it from StorageCode while the process runs and writes it into every element itself
	 * ({@see CBPCreateStorageNode::createStorageFields()}), so a value sent under `storageId` decides nothing.
	 *
	 * The four keys an element carries beside the six an author fills are described all the same: the field
	 * editor of the storage writes them into every column it composes, and a name the schema leaves out is
	 * refused on the way back - which would cost the template built by a person its round trip.
	 */
	private function makeSelectedFields(): Setting
	{
		return new Setting(
			name: 'SelectedFields',
			description:
				'The columns to create in the storage, in the order they are listed. A column already present'
				. ' under the same code is left as it is, so re-running the process does not rewrite it.',
			type: ActivityAiPropertyConverter::SETTING_TYPE_MAP,
			required: true,
			multiple: true,
			children: $this->makeColumnFields(),
			// The element carries the declared keys and nothing else: a key outside them is a column property
			// the storage does not have, and creating a column out of it would leave it half-configured.
			keyMode: SettingKeyMode::Closed,
			// Two columns of one code are one column: the second one is dropped while the process runs, and the
			// storage silently ends up without the column the graph was written against.
			uniqueChildKey: 'code',
		);
	}

	private function makeColumnFields(): SettingCollection
	{
		$children = new SettingCollection();

		$children->add(new Setting(
			name: 'code',
			description:
				'Code of the column, the name the value is addressed by everywhere else - in the value map of a'
				. ' write node and in a {=...} substitution. Latin letters, digits and underscores, starting with'
				. ' a letter or an underscore, at most 100 characters. The names of the service columns every'
				. ' storage carries are taken: ID, CODE, STORAGE_ID, DOCUMENT_ID, WORKFLOW_ID, TEMPLATE_ID,'
				. ' CREATED_BY, UPDATED_BY, CREATED_TIME, UPDATED_TIME.',
			type: ActivityAiPropertyConverter::settingTypeOf(FieldType::STRING),
			required: true,
		));

		$children->add(new Setting(
			name: 'name',
			description: 'Title of the column, the way a person sees it in the storage.',
			type: ActivityAiPropertyConverter::settingTypeOf(FieldType::STRING),
			required: true,
		));

		$children->add(new Setting(
			name: 'type',
			description:
				'Type of the values the column holds. Chosen once, when the column is created: the values'
				. ' written into it later are read through this type.',
			type: ActivityAiPropertyConverter::settingTypeOf(FieldType::SELECT),
			required: true,
			options: $this->makeColumnTypeOptions(),
		));

		$children->add(new Setting(
			name: 'multiple',
			description:
				'Whether the column holds several values at once. true for a list of values, false for a single'
				. ' one; the strings "Y" and "N" are read the same way.',
			type: ActivityAiPropertyConverter::settingTypeOf(FieldType::BOOL),
			required: true,
		));

		$children->add(new Setting(
			name: 'mandatory',
			description:
				'Whether a record of the storage has to carry a value in this column. true or "Y" makes a write'
				. ' without it fail while the process runs.',
			type: ActivityAiPropertyConverter::settingTypeOf(FieldType::BOOL),
			required: true,
		));

		$children->add(new Setting(
			name: 'sort',
			description:
				'Where the column stands among the others when a person looks at the storage. Leave it out and'
				. ' the server places the columns in the order they are listed here.',
			type: ActivityAiPropertyConverter::settingTypeOf(FieldType::INT),
		));

		$children->add(new Setting(
			name: 'id',
			description:
				'Identifier of an existing column, written by the storage field editor. A column this node'
				. ' creates has none - carry the value through as it arrived and never compose one.',
			type: ActivityAiPropertyConverter::settingTypeOf(FieldType::INT),
			category: SettingCategory::Carried,
		));

		$children->add(new Setting(
			name: 'storageId',
			description:
				'Identifier of the storage the column belongs to, written by the storage field editor. The node'
				. ' resolves the storage from StorageCode while the process runs and overwrites this value, so'
				. ' anything sent here decides nothing.',
			type: ActivityAiPropertyConverter::settingTypeOf(FieldType::INT),
			category: SettingCategory::Computed,
		));

		$children->add(new Setting(
			name: 'description',
			description: 'Free-text note on the column, shown to a person in the storage.',
			type: ActivityAiPropertyConverter::settingTypeOf(FieldType::STRING),
			category: SettingCategory::Carried,
		));

		$children->add(new Setting(
			name: 'settings',
			description:
				'Type-specific settings of the column, composed by the storage field editor. Carry the value'
				. ' through exactly as it arrived.',
			type: ActivityAiPropertyConverter::SETTING_TYPE_MAP,
			category: SettingCategory::Carried,
		));

		return $children;
	}

	/**
	 * The types the field editor of a storage offers, asked of the same source the editor is drawn from
	 * ({@see StorageActivityService::getFieldTypes()}): the schema must not offer a type the editor hides, and
	 * the two lists cannot drift while there is one of them.
	 */
	private function makeColumnTypeOptions(): SettingOptionCollection
	{
		$options = new SettingOptionCollection();

		foreach (StorageActivityService::getFieldTypes() as $type => $name)
		{
			$options->add(new SettingOption(id: (string)$type, name: (string)$name));
		}

		return $options;
	}
}
