<?php

use Bitrix\Bizproc\FieldType;
use Bitrix\Bizproc\Integration\AiAssistant\ActivityAiPropertyConverter;
use Bitrix\Bizproc\Integration\AiAssistant\Interface\IBPActivityAiContextualDescription;
use Bitrix\Bizproc\Integration\AiAssistant\Interface\IBPActivityAiSettingConstraints;
use Bitrix\Bizproc\Internal\Entity\Activity\Setting;
use Bitrix\Bizproc\Internal\Entity\Activity\SettingCategory;
use Bitrix\Bizproc\Internal\Entity\Activity\SettingCollection;
use Bitrix\Bizproc\Internal\Entity\Activity\SettingConstraint;
use Bitrix\Bizproc\Internal\Entity\Activity\SettingConstraintCollection;
use Bitrix\Bizproc\Internal\Entity\Activity\SettingConstraintKind;
use Bitrix\Bizproc\Internal\Entity\Activity\SettingKeyMode;
use Bitrix\Bizproc\Internal\Service\StorageActivity\StorageActivityService;
use Bitrix\Bizproc\Public\Provider\StorageFieldProvider;

if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
	die();
}

/**
 * What the node writes is the one setting the properties map cannot type: the value of a column is only
 * meaningful once the storage is known, and the map draws the columns through a JS control instead of
 * declaring them. So the three names the dialog persists beside the typed ones - the value map, the display
 * form the dialog computes from it, and the filter tree - travelled as passthrough names, accepted by name
 * with nothing behind them.
 *
 * The value map is described as a dynamic one: its keys are the columns of the storage the node addresses, and
 * they are read off that storage whenever the block is described in the context of its own StorageCode or
 * StorageId ({@see \Bitrix\BizprocDesigner\Internal\Integration\AiAssistant\Service\AgentBlockContextResolver}).
 * Described without such a context - the plain read of the catalog - the keys are simply not judged: the node
 * may address a storage the same graph is about to create, which exists nowhere yet.
 *
 * The other two are the dialog's to write. `Fields` is the display form of the very same values, and the
 * dialog rebuilds it from the value map when a block authored by an agent is opened
 * ({@see CBPWriteDataStorageActivity::getPropertiesMap()}); `DynamicFilterFields` is the condition tree that
 * picks the record to update. Both are carried through exactly as they arrived.
 *
 * Which of the two names the storage is the node's own choice, so neither of them can be required on its own -
 * and that left the pair unrequired altogether, admitting a block that addresses no storage at all
 * ({@see self::getAiSettingConstraints()}).
 */
class CBPAiWriteDataStorageActivity extends CBPWriteDataStorageActivity implements
	IBPActivityAiContextualDescription,
	IBPActivityAiSettingConstraints
{
	public function __construct($name = 'writedatastorageactivity')
	{
		parent::__construct($name);
	}

	public function getAiDescribedSettings(array $documentType): SettingCollection
	{
		return $this->getAiDescribedSettingsInContext($documentType, []);
	}

	public function getAiDescribedSettingsInContext(array $documentType, array $context): SettingCollection
	{
		// Only what the properties map cannot say: everything it types is taken from it and enriched with the
		// text and the lifecycle category stated here ({@see ActivityAiDescriptionMerger}). Reading the map a
		// second time to convert it again would cost the description of this block twice over - the map of a
		// write node walks every storage of the portal to build its dialog.
		$settings = new SettingCollection();

		$settings->add(new Setting(
			name: 'StorageCode',
			description:
				'Code of the storage to write into - the same code its create node was given, or the code of a'
				. ' storage the published template already addresses. This is the only way to name a storage:'
				. ' the numeric StorageId belongs to the editor, and a storage this graph creates has no id'
				. ' until the process runs. The node needs one of the two: without either it writes nowhere and'
				. ' fails while the process runs.',
			type: ActivityAiPropertyConverter::settingTypeOf(FieldType::STRING),
		));

		$settings->add($this->makeFieldValue($documentType, $context));

		$settings->add(new Setting(
			name: 'Fields',
			description:
				'The display form of the values above, as the editor of the block writes it: one entry per'
				. ' column, carrying the value and the way the control that holds it is drawn. Computed by the'
				. ' dialog from FieldValue - a block that carries none is opened with the values read back off'
				. ' FieldValue - so send back exactly what arrived and never compose it.',
			type: ActivityAiPropertyConverter::SETTING_TYPE_MAP,
			category: SettingCategory::Carried,
		));

		$settings->add(new Setting(
			name: 'DynamicFilterFields',
			description:
				'The condition tree that picks the record to update, composed by the editor of the block. Send'
				. ' it back exactly as it arrived, whatever its shape.',
			type: ActivityAiPropertyConverter::SETTING_TYPE_MAP,
			category: SettingCategory::Carried,
		));

		$settings->add(new Setting(
			name: 'IsExpanded',
			description:
				'Whether the filter section of the block is drawn unfolded in the editor: "Y" unfolded, "N"'
				. ' folded. State of the editor rather than a setting of the node - the server keeps whatever'
				. ' the published version holds and a new block is unfolded, so anything sent here is ignored.',
			type: ActivityAiPropertyConverter::settingTypeOf(FieldType::STRING),
			category: SettingCategory::ServerManaged,
		));

		return $settings;
	}

	/**
	 * The node addresses its storage by code or by numeric id, and it needs one of the two: without either
	 * {@see CBPWriteDataStorageActivity::validateProperties()} refuses the block, and a block that reached the
	 * runtime that way writes nowhere. Neither name can carry the requirement on its own, so until this rule
	 * existed the pair was unrequired altogether and the contour accepted a node addressing no storage - with
	 * the refusal arriving only once the process ran.
	 */
	public function getAiSettingConstraints(array $documentType): SettingConstraintCollection
	{
		return (new SettingConstraintCollection())->add(new SettingConstraint(
			kind: SettingConstraintKind::AtLeastOne,
			settings: ['StorageCode', 'StorageId'],
		));
	}

	/**
	 * The values to write, keyed by column code of the storage.
	 *
	 * The keys are decided by the storage, so they are published as such only when the block was described in
	 * the context of the storage it addresses: then they are the columns that storage has, and an unknown key
	 * is refused. A storage named in the context and not found leaves the keys unresolved on purpose - a
	 * dynamic map whose keys could not be computed refuses the value instead of admitting any key (BRIEF 1.4).
	 */
	private function makeFieldValue(array $documentType, array $context): Setting
	{
		$columns = $this->resolveStorageColumns($documentType, $context);

		return new Setting(
			name: 'FieldValue',
			description:
				'The values to write, one per column of the storage: the key is the column code, the value is'
				. ' what lands in it - a literal, or a substitution like "{=Document:TITLE}" or'
				. ' "{=A1001_0001_0001_0003:Value}" resolved when the process runs. A column left out is'
				. ' written empty, and a column the storage does not have is not written at all.',
			type: ActivityAiPropertyConverter::SETTING_TYPE_MAP,
			required: true,
			children: $columns,
			keyMode: $this->addressesStorage($context) ? SettingKeyMode::Dynamic : null,
			category: SettingCategory::EditableFreeMap,
		);
	}

	/**
	 * Whether the context names the storage at all. Without it the block is being described on its own - the
	 * plain read of the catalog and the check of a graph - and the columns belong to no storage yet.
	 */
	private function addressesStorage(array $context): bool
	{
		$properties = $this->contextProperties($context);

		return !\CBPHelper::isEmptyValue($properties['StorageId'] ?? null)
			|| !\CBPHelper::isEmptyValue($properties['StorageCode'] ?? null)
		;
	}

	/**
	 * The columns of the storage the context names, as a child schema: their types, their titles and which of
	 * them a record cannot go without. Null when the context names no storage or names one that does not
	 * exist - the two are told apart by {@see self::addressesStorage()}, which decides whether the keys were
	 * supposed to be resolvable at all.
	 */
	private function resolveStorageColumns(array $documentType, array $context): ?SettingCollection
	{
		if (!$this->addressesStorage($context))
		{
			return null;
		}

		$properties = $this->contextProperties($context);
		$storageId = StorageActivityService::resolveStorageId(
			isset($properties['StorageId']) ? (int)$properties['StorageId'] : null,
			\CBPHelper::stringify($properties['StorageCode'] ?? ''),
		);
		if ($storageId <= 0)
		{
			return null;
		}

		$map = [];
		foreach ((new StorageFieldProvider())->getByStorageId($storageId) as $field)
		{
			$property = $field->toProperty();
			$code = (string)($property['FieldName'] ?? '');
			if ($code !== '')
			{
				$map[$code] = $property;
			}
		}

		// An empty map is an answer, not a failure: a storage with no columns of its own admits no key at all,
		// and reading that as "keys unknown" would turn it into a free map.
		return (new ActivityAiPropertyConverter())->convertMap($map, $documentType);
	}

	/**
	 * @return array<string, mixed>
	 */
	private function contextProperties(array $context): array
	{
		return is_array($context['Properties'] ?? null) ? $context['Properties'] : [];
	}
}
