import { AlertDesign } from 'ui.system.alert';
import { Alert } from 'ui.system.alert.vue';
import { Illustration as UiIllustration, IllustrationName } from 'ui.system.illustration.vue';
import { TextMd, TextXs } from 'ui.system.typography.vue';
import { defineComponent } from 'ui.vue3';
import { AirButtonStyle, Button as UiButton, ButtonSize } from 'ui.vue3.components.button';

import { DestinationErrorCode, VerdictReason } from '../../const/destination';
import { selectFolder } from '../../feature/select-folder/select-folder';
import { showTariffSlider } from '../../lib/tariff-slider/tariff-slider';
import { useSessionStore } from '../../model/session/session';
import { useStorageStore } from '../../model/storage/storage';

import './verdict-card.css';

// Bigger than the two lines beside it on purpose: the glyph reaches into the card's own
// inset (verdict-card.css) instead of standing inside it, so it reads as filling the card
// rather than floating in its middle.
// The illustrations of the set draw their object across 73% of their canvas, so a box of
// the height of the text left the glyph visibly smaller than the card's own air. The box
// is given the room the negative margins below already reach into: the object now measures
// about the two lines beside it, and the card keeps its height.
const IMAGE_SIZE = 54;

// UiButton replaces its placeholder with a node built by `ui.buttons`, so plain
// attributes never survive the swap; the class carries them through `dataset`.
const ACTION_DATASET = Object.freeze({ testid: 'disk-move-copy-alert-retry-btn' });

type AlertPreset = {
	design: string,
	image: string,
	// Set when the drawing belongs to the module rather than to the set of the design
	// system: the folder in a warning tone the set has no name for. The card then paints
	// the file of `src/image` by a class of its own instead of asking the set for a name
	// it does not know.
	imageModifier: string,
	title: string,
	text: string,
	// `retry` runs the failed step again, `tariff` opens the slider that lifts the lock.
	action: 'none' | 'retry' | 'tariff',
};

function preset(
	design: string,
	image: string,
	title: string,
	text: string,
	action: 'none' | 'retry' | 'tariff' = 'none',
): AlertPreset
{
	return { design, image, imageModifier: '', title, text, action };
}

// The same, for a state drawn by an illustration of the module rather than of the set.
// The two folders this takes - the warning tone and the alert one - are asked of the design
// system; verdict-card.css says what to do here once the set ships them.
function localPreset(
	design: string,
	imageModifier: string,
	title: string,
	text: string,
	action: 'none' | 'retry' | 'tariff' = 'none',
): AlertPreset
{
	return { design, image: '', imageModifier, title, text, action };
}

// One state per outcome the person can end up in, worded and tinted as the mockups
// of 2026-08-14 word and tint them.
const PRESET = Object.freeze({
	noRights: preset(
		AlertDesign.tintedWarning,
		IllustrationName.LOCK__WARNING,
		'DISK_DESTINATION_PICKER_ALERT_NO_RIGHTS_TITLE',
		'DISK_DESTINATION_PICKER_ALERT_NO_RIGHTS_TEXT',
	),
	// The same folder of the module as the card above: what is gone is a folder, and the
	// generic warning sign said nothing about it.
	folderGone: localPreset(
		AlertDesign.tintedAlert,
		'--folder-alert',
		'DISK_DESTINATION_PICKER_ALERT_FOLDER_GONE_TITLE',
		'DISK_DESTINATION_PICKER_ALERT_FOLDER_GONE_TEXT',
	),
	noSpace: preset(
		AlertDesign.tintedAlert,
		IllustrationName.STORAGE__ALERT,
		'DISK_DESTINATION_PICKER_ALERT_NO_SPACE_TITLE',
		'DISK_DESTINATION_PICKER_ALERT_NO_SPACE_TEXT',
	),
	// A folder whatever is being moved: what the card refuses is the folder that was
	// picked, not the object standing in it.
	alreadyHere: preset(
		AlertDesign.tinted,
		IllustrationName.FOLDER,
		'DISK_DESTINATION_PICKER_ALERT_ALREADY_HERE_TITLE',
		'DISK_DESTINATION_PICKER_ALERT_ALREADY_HERE_TEXT',
	),
	// A folder in the warning tone: what the card refuses is a folder, and the drawing
	// says so before the text is read.
	sourceSubtree: localPreset(
		AlertDesign.tintedWarning,
		'--folder-warning',
		'DISK_DESTINATION_PICKER_ALERT_SOURCE_SUBTREE_TITLE',
		'DISK_DESTINATION_PICKER_ALERT_SOURCE_SUBTREE_TEXT',
	),
	// An object of a selection attached to the disk from elsewhere: it is copied nowhere
	// and moved within its own disk only. What stands in the way is that object, so the
	// card names it and the person takes it out of the selection.
	linkUnsupported: localPreset(
		AlertDesign.tintedWarning,
		'--folder-warning',
		'DISK_DESTINATION_PICKER_ALERT_LINK_UNSUPPORTED_TITLE',
		'DISK_DESTINATION_PICKER_ALERT_LINK_UNSUPPORTED_TEXT',
	),
	// Not a denial but a price: the storage opens on another tariff, and the card
	// offers the way there instead of calling it unavailable.
	restricted: preset(
		AlertDesign.tintedWarning,
		// The disk itself rather than a lock: the storage is not closed, it is priced, and
		// the card offers the way to it right beside this glyph.
		IllustrationName.STORAGE__WARNING,
		'DISK_DESTINATION_PICKER_ALERT_RESTRICTED_TITLE',
		'DISK_DESTINATION_PICKER_ALERT_RESTRICTED_TEXT',
		'tariff',
	),
	// Neither of the two below is offered a retry: the object of the operation is gone
	// and the switch that turned the feature off is not on this screen. Repeating what
	// cannot pass would be the only thing left to do, so the reason is named instead.
	objectGone: preset(
		AlertDesign.tintedAlert,
		IllustrationName.DOCUMENT__ALERT,
		'DISK_DESTINATION_PICKER_ALERT_OBJECT_GONE_TITLE',
		'DISK_DESTINATION_PICKER_ALERT_OBJECT_GONE_TEXT',
	),
	// The switch turns the whole picker off, both operations at once, but the person is
	// running one of them: the card names the operation they started.
	featureDisabledMove: preset(
		AlertDesign.tintedWarning,
		IllustrationName.LOCK__WARNING,
		'DISK_DESTINATION_PICKER_ALERT_FEATURE_DISABLED_MOVE_TITLE',
		'DISK_DESTINATION_PICKER_ALERT_FEATURE_DISABLED_TEXT',
	),
	featureDisabledCopy: preset(
		AlertDesign.tintedWarning,
		IllustrationName.LOCK__WARNING,
		'DISK_DESTINATION_PICKER_ALERT_FEATURE_DISABLED_COPY_TITLE',
		'DISK_DESTINATION_PICKER_ALERT_FEATURE_DISABLED_TEXT',
	),
	checkFailed: preset(
		AlertDesign.tintedWarning,
		IllustrationName.CONNECTION_ERROR,
		'DISK_DESTINATION_PICKER_ALERT_CHECK_FAILED_TITLE',
		'DISK_DESTINATION_PICKER_ALERT_CHECK_FAILED_TEXT',
		'retry',
	),
	moveFailed: preset(
		AlertDesign.tintedWarning,
		IllustrationName.CONNECTION_ERROR,
		'DISK_DESTINATION_PICKER_ALERT_MOVE_FAILED_TITLE',
		'DISK_DESTINATION_PICKER_ALERT_MOVE_FAILED_TEXT',
		'retry',
	),
	copyFailed: preset(
		AlertDesign.tintedWarning,
		IllustrationName.CONNECTION_ERROR,
		'DISK_DESTINATION_PICKER_ALERT_COPY_FAILED_TITLE',
		'DISK_DESTINATION_PICKER_ALERT_COPY_FAILED_TEXT',
		'retry',
	),
});

// One table for both the reason of a denying verdict (DTO-03) and the code of a
// refused request: an operation the server refuses answers with the reason of the
// verdict itself (`OperationExecutor`), so the two vocabularies are one.
//
// `storage_gone` is deliberately absent: a storage that is gone replaces the tree
// with an empty state and leaves the card off the screen.
// Phrases that name the object of the operation. The type is known from the moment the
// list of disks answers, and until then - a refusal may arrive with that very answer -
// the wording that names neither type stands.
const TYPED_PHRASE: { [key: string]: { file: string, folder: string } } = Object.freeze({
	DISK_DESTINATION_PICKER_ALERT_MOVE_FAILED_TEXT: {
		file: 'DISK_DESTINATION_PICKER_ALERT_MOVE_FAILED_TEXT_FILE',
		folder: 'DISK_DESTINATION_PICKER_ALERT_MOVE_FAILED_TEXT_FOLDER',
	},
	DISK_DESTINATION_PICKER_ALERT_OBJECT_GONE_TITLE: {
		file: 'DISK_DESTINATION_PICKER_ALERT_OBJECT_GONE_TITLE_FILE',
		folder: 'DISK_DESTINATION_PICKER_ALERT_OBJECT_GONE_TITLE_FOLDER',
	},
});

// Drawings that stand for the object of the operation. Same rule as the phrases above:
// until the type is known the card keeps the drawing the preset was written with. A pair
// carries the modifier as well, because the folder in the warning tone is the module's own
// drawing rather than one of the set.
type TypedImage = { image: string, imageModifier: string };

const TYPED_IMAGE: { [key: string]: { file: TypedImage, folder: TypedImage } } = Object.freeze({
	[IllustrationName.DOCUMENT__ALERT]: {
		file: { image: IllustrationName.DOCUMENT__ALERT, imageModifier: '' },
		folder: { image: '', imageModifier: '--folder-alert' },
	},
});

// The text of a refusal one object of a selection is behind, keyed by the text the same
// refusal reads with for a single object or for the folder. The title stays: it names
// the rule, the text names who broke it.
const SELECTION_TEXT: { [key: string]: string } = Object.freeze({
	[PRESET.alreadyHere.text]: 'DISK_DESTINATION_PICKER_ALERT_ALREADY_HERE_SELECTION_TEXT',
	[PRESET.noRights.text]: 'DISK_DESTINATION_PICKER_ALERT_NO_RIGHTS_SELECTION_TEXT',
	[PRESET.sourceSubtree.text]: 'DISK_DESTINATION_PICKER_ALERT_SOURCE_SUBTREE_SELECTION_TEXT',
	[PRESET.linkUnsupported.text]: 'DISK_DESTINATION_PICKER_ALERT_LINK_UNSUPPORTED_SELECTION_TEXT',
});

// A selection the operation refused reaches the card only when none of it was done: a
// partial outcome closes the popup. The failure therefore always says nothing changed.
const SELECTION_FAILED_TEXT = Object.freeze({
	move: 'DISK_DESTINATION_PICKER_ALERT_MOVE_FAILED_TEXT_SELECTION',
	copy: 'DISK_DESTINATION_PICKER_ALERT_COPY_FAILED_TEXT_SELECTION',
});

type CardState = AlertPreset & {
	textReplacements: { [key: string]: string },
};

const REFUSAL_PRESET: { [key: string]: AlertPreset } = Object.freeze({
	[VerdictReason.NoRights]: PRESET.noRights,
	[VerdictReason.StorageRestricted]: PRESET.restricted,
	[VerdictReason.NoSpace]: PRESET.noSpace,
	[VerdictReason.FolderGone]: PRESET.folderGone,
	[VerdictReason.AlreadyHere]: PRESET.alreadyHere,
	[VerdictReason.SourceSubtree]: PRESET.sourceSubtree,
	[VerdictReason.LinkUnsupported]: PRESET.linkUnsupported,
	[DestinationErrorCode.AccessDenied]: PRESET.noRights,
	[DestinationErrorCode.ObjectGone]: PRESET.objectGone,
});

/**
 * The message card under the tree: why the operation cannot be confirmed, or why the
 * one that was confirmed did not happen.
 *
 * Three outcomes stay apart on purpose. "No rights" is a wall, "the disk is gone" is
 * an event that takes the tree away, and a tariff lock is neither: it is lifted by
 * the tariff, and the card says so and offers the slider. Collapsing them into one
 * text would hide from the person that the last one is for sale.
 *
 * The failure of the operation itself belongs to whoever runs it: it arrives through
 * `operationErrorCode` and takes precedence over the verdict, and its retry is the
 * caller's to run.
 */
export const VerdictCard = defineComponent({
	name: 'DiskDestinationPickerVerdictCard',
	components: {
		Alert,
		TextMd,
		TextXs,
		UiButton,
		UiIllustration,
	},
	props: {
		operationErrorCode: {
			type: String,
			default: null,
		},
	},
	emits: ['retry'],
	setup(): Object
	{
		return { AirButtonStyle, ButtonSize, ACTION_DATASET, IMAGE_SIZE };
	},
	computed: {
		operation(): string
		{
			return useSessionStore().operation;
		},
		operationFailure(): AlertPreset | null
		{
			const code = this.operationErrorCode;
			if (code === null || code === '')
			{
				return null;
			}

			if (code === DestinationErrorCode.StorageGone)
			{
				return null;
			}

			return this.refusalPreset(code)
				?? (this.operation === 'copy' ? PRESET.copyFailed : PRESET.moveFailed)
			;
		},
		// A precheck that never got an answer is not a verdict: the person is told the
		// check failed and is offered it again, not a reason that was never given.
		checkFailure(): AlertPreset | null
		{
			const code = useSessionStore().verdictError;
			if (code === null)
			{
				return null;
			}

			if (code === DestinationErrorCode.StorageGone)
			{
				return null;
			}

			return this.refusalPreset(code) ?? PRESET.checkFailed;
		},
		verdictRefusal(): AlertPreset | null
		{
			const verdict = useSessionStore().verdict;
			if (verdict === null || verdict.allowed || verdict.reason === null)
			{
				return null;
			}

			return this.refusalPreset(verdict.reason) ?? null;
		},
		state(): CardState | null
		{
			const refusal = this.operationFailure ?? this.checkFailure ?? this.verdictRefusal;
			if (refusal === null)
			{
				return null;
			}

			const state: CardState = {
				...refusal,
				...this.typedImage(refusal),
				title: this.typedPhrase(refusal.title),
				text: this.typedPhrase(refusal.text),
				textReplacements: {},
			};

			return useSessionStore().isGroup ? this.selectionState(refusal, state) : state;
		},
		// The slider is addressed by the helper the server put on the storage. Without
		// one there is nothing to open, so the card explains the lock and offers nothing.
		helperId(): string | null
		{
			return useStorageStore().selectedStorage?.restriction?.helperId ?? null;
		},
		actionLabel(): string | null
		{
			const action = this.state?.action ?? 'none';
			if (action === 'retry')
			{
				return 'DISK_DESTINATION_PICKER_RETRY';
			}

			if (action === 'tariff' && this.helperId !== null)
			{
				return 'DISK_DESTINATION_PICKER_ALERT_RESTRICTED_ACTION';
			}

			return null;
		},
	},
	methods: {
		selectionState(refusal: AlertPreset, state: CardState): CardState
		{
			const session = useSessionStore();
			if (refusal === PRESET.objectGone)
			{
				return { ...state, title: 'DISK_DESTINATION_PICKER_ALERT_OBJECT_GONE_TITLE_SELECTION' };
			}

			if (refusal === PRESET.moveFailed || refusal === PRESET.copyFailed)
			{
				const operation = session.operation === 'copy' ? 'copy' : 'move';

				return { ...state, text: SELECTION_FAILED_TEXT[operation] };
			}

			const blockingObject = session.blockingObject;
			const selectionText = SELECTION_TEXT[refusal.text];
			if (blockingObject === null || selectionText === undefined)
			{
				return state;
			}

			return { ...state, text: selectionText, textReplacements: { '#OBJECT#': blockingObject.name } };
		},
		typedImage(refusal: AlertPreset): TypedImage
		{
			const typed = TYPED_IMAGE[refusal.image];
			const isFolder = useSessionStore().objectIsFolder;
			if (typed === undefined || isFolder === null)
			{
				return { image: refusal.image, imageModifier: refusal.imageModifier };
			}

			return isFolder ? typed.folder : typed.file;
		},
		typedPhrase(code: string): string
		{
			const typed = TYPED_PHRASE[code];
			const isFolder = useSessionStore().objectIsFolder;
			if (typed === undefined || isFolder === null)
			{
				return code;
			}

			return isFolder ? typed.folder : typed.file;
		},
		refusalPreset(code: string): AlertPreset | null
		{
			if (code === DestinationErrorCode.FeatureDisabled)
			{
				return this.operation === 'copy' ? PRESET.featureDisabledCopy : PRESET.featureDisabledMove;
			}

			return REFUSAL_PRESET[code] ?? null;
		},
		handleAction(): void
		{
			if (this.state?.action === 'tariff')
			{
				const helperId = this.helperId;
				if (helperId !== null)
				{
					void showTariffSlider(helperId);
				}

				return;
			}

			// The operation is run by whoever owns the confirm control; only the failed
			// precheck is this card's own to repeat.
			if (this.operationErrorCode !== null && this.operationErrorCode !== '')
			{
				this.$emit('retry');

				return;
			}

			const targetFolderId = useSessionStore().targetFolderId;
			if (targetFolderId !== null)
			{
				void selectFolder(targetFolderId);
			}
		},
	},
	template: `
		<Alert
			v-if="state"
			class="disk-destination-picker-verdict-card"
			:design="state.design"
			data-testid="disk-move-copy-alert-card"
		>
			<span class="disk-destination-picker-verdict-card__inner">
				<span
					v-if="state.imageModifier"
					class="disk-destination-picker-verdict-card__image"
					:class="state.imageModifier"
					data-testid="disk-move-copy-alert-image"
				></span>
				<UiIllustration
					v-else
					class="disk-destination-picker-verdict-card__image"
					data-testid="disk-move-copy-alert-image"
					:name="state.image"
					:size="IMAGE_SIZE"
				/>
				<span class="disk-destination-picker-verdict-card__body" data-testid="disk-move-copy-alert-body">
					<TextMd
						class="disk-destination-picker-verdict-card__title"
						data-testid="disk-move-copy-alert-title"
					>{{ loc(state.title) }}</TextMd>
					<TextXs
						class="disk-destination-picker-verdict-card__text"
						data-testid="disk-move-copy-alert-text"
					>{{ loc(state.text, state.textReplacements) }}</TextXs>
				</span>
				<UiButton
					v-if="actionLabel"
					class="disk-destination-picker-verdict-card__action"
					:dataset="ACTION_DATASET"
					:text="loc(actionLabel)"
					:style="AirButtonStyle.FILLED"
					:size="ButtonSize.MEDIUM"
					@click="handleAction"
				/>
			</span>
		</Alert>
	`,
});
