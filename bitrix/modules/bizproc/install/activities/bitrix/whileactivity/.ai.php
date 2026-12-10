<?php

use Bitrix\Bizproc\FieldType;
use Bitrix\Bizproc\Integration\AiAssistant\ActivityAiPropertyConverter;
use Bitrix\Bizproc\Integration\AiAssistant\ConditionOperatorDictionary;
use Bitrix\Bizproc\Integration\AiAssistant\ConditionSettingNames;
use Bitrix\Bizproc\Integration\AiAssistant\Interface\IBPActivityAiDescription;
use Bitrix\Bizproc\Integration\AiAssistant\Interface\IBPActivityAiSettingConstraints;
use Bitrix\Bizproc\Internal\Entity\Activity\Setting;
use Bitrix\Bizproc\Internal\Entity\Activity\SettingCategory;
use Bitrix\Bizproc\Internal\Entity\Activity\SettingCollection;
use Bitrix\Bizproc\Internal\Entity\Activity\SettingConstraint;
use Bitrix\Bizproc\Internal\Entity\Activity\SettingConstraintCollection;
use Bitrix\Bizproc\Internal\Entity\Activity\SettingConstraintKind;
use Bitrix\Bizproc\Internal\Entity\Activity\SettingType;

if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
	die();
}

/**
 * Hand-written schema: the loop draws its dialog in `properties_dialog.php` and stores the condition under a
 * property key equal to the condition activity code, so there is no properties map for the auto-describer to
 * read. Without a description the block had no settings at all and no accepted setting names either - a saved
 * loop came back `name is incorrect` on the one property it holds, which is the property that decides whether
 * the loop runs.
 *
 * The dialog writes exactly one condition key and nothing else
 * ({@see CBPWhileActivity::GetPropertiesDialogValues} assigns a fresh `Properties` with that single key), so the
 * schema is complete once every installed kind is accounted for.
 *
 * Only {@see CBPWhileActivity::AI_AUTHORABLE_CONDITION} is offered for authoring; every other installed kind is
 * carried from the published version. This is stricter than the branch, where an agent may compose any
 * non-executable condition, and the loop's own semantics are the reason: a branch without a condition is the
 * legitimate "otherwise" one, while a loop without one never runs its body at all
 * ({@see CBPWhileActivity::tryNextIteration} returns false when `Condition` is not a condition instance). There
 * is no safe default to fall back on, so a kind the agent cannot compose has to arrive from the published
 * version or not at all.
 *
 * Exactly one condition is what the block can hold - the dialog replaces the whole property set on save - so the
 * cross-setting rule below says exactly that rather than marking any single kind required: a loop configured
 * with `mixedcondition` carries no `fieldcondition`, and requiring one would refuse it.
 */
class CBPAiWhileActivity extends CBPWhileActivity implements IBPActivityAiDescription, IBPActivityAiSettingConstraints
{
	public function __construct($name = 'whileactivity')
	{
		parent::__construct($name);
	}

	public function getAiDescribedSettings(array $documentType): SettingCollection
	{
		$settings = new SettingCollection();

		foreach (ConditionSettingNames::all($documentType) as $code)
		{
			$settings->add(
				$code === self::AI_AUTHORABLE_CONDITION
					? $this->makeAuthorableCondition($code)
					: $this->makeCarriedCondition($code)
			);
		}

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

	/**
	 * Exactly one condition, over every installed kind. Both halves matter and both are refusals the loop had no
	 * way to state before: no condition means the body never runs, and two of them mean the block silently obeys
	 * whichever one `initializeFromArray()` happens to read first.
	 */
	public function getAiSettingConstraints(array $documentType): SettingConstraintCollection
	{
		return (new SettingConstraintCollection())->add(new SettingConstraint(
			kind: SettingConstraintKind::ExactlyOne,
			settings: ConditionSettingNames::all($documentType),
		));
	}

	private function makeAuthorableCondition(string $code): Setting
	{
		return new Setting(
			name: $code,
			description:
				'The condition on document fields that decides whether the loop runs its body once more. It is'
				. ' evaluated before every iteration, including the first one, so a condition that is false from'
				. ' the start means the body never runs. Nothing in the loop changes a document field by itself:'
				. ' the body has to change what the condition reads, or the loop runs until it hits the iteration'
				. ' limit and stops through the "out" port.',
			type: new SettingType(
				name: $code,
				description:
					'The value is a list of conditions, each a four-element array'
					. ' [field, operator, value, joiner].'
					. ' "field" is the code of a document field as document.field.list reports it, never its label.'
					. ' "value" is what the field is compared against; it may be a literal or an expression like'
					. ' "{=Document:FIELD}", and it is not used by the "empty" and "!empty" operators.'
					. ' "joiner" is a NUMBER and glues the condition to the PREVIOUS one. It is read as AND when it'
					. ' is 0, an empty string, null, false, or when the fourth element is left out altogether;'
					. ' every other non-empty value is read as OR. The joiner of the FIRST condition has to be 0:'
					. ' any other value there makes the whole group true no matter what the conditions say, so the'
					. ' loop keeps going until it hits its iteration limit - and nothing refuses it, neither saving'
					. ' nor running the process.'
					. ' ' . ConditionOperatorDictionary::contractText('the loop')
					. ' Example: [["STATUS", "!=", "DONE", 0]] runs the body while the status is not DONE.',
			),
			multiple: true,
		);
	}

	/**
	 * A kind the agent does not compose. Described so that the name is answered by `carriedSettings` and a loop
	 * a person configured this way survives being sent back; the value itself may only be the published one
	 * ({@see CBPWhileActivity::getAiRestrictedSettingNames}).
	 */
	private function makeCarriedCondition(string $code): Setting
	{
		return new Setting(
			name: $code,
			description:
				'A condition of a kind the editor composes and an agent does not. Present so that a loop'
				. ' configured this way survives being sent back - carry the value through exactly as it arrived.',
			type: new SettingType(
				name: $code,
				description: 'The value comes from the editor. Send it back unchanged, whatever its shape.',
			),
			multiple: true,
			category: SettingCategory::Carried,
		);
	}
}
