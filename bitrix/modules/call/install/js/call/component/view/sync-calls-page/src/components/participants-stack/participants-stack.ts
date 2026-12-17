import { defineComponent, type PropType } from 'ui.vue3';

import { CallAvatar } from 'call.component.ui.avatar';
import { type LocFunction } from 'call.plugin.loc';

import { type CallParticipant } from '../../types/call-list-row';

import '../../css/participants-stack.css';

// Seven faces and the eighth place for the circle of the remainder. The server puts as many into a row
// (PREVIEW_LIMIT of CallParticipantsRepository): the two are tied by the name alone, and the mapper keeps whatever
// the server sent, so the cut belongs to the component.
const PREVIEW_LIMIT = 7;

export const ParticipantsStack = defineComponent({
	name: 'CallSyncCallsParticipantsStack',
	components: { CallAvatar },
	inject: {
		loc: {
			default:
				(): LocFunction => (key: string): string => key,
		},
	},
	props: {
		testId: {
			type: String,
			required: true,
		},
		// The id of the node of the count: it names the stack and is a part of the name of the row as well.
		labelId: {
			type: String,
			required: true,
		},
		participants: {
			type: Array as PropType<CallParticipant[]>,
			required: true,
		},
		// the whole number of the call, the one the remainder is counted from; zero when the server sent none
		total: {
			type: Number,
			required: true,
		},
		// whether the layer this stack opens is open now, by a press or by a hover alike
		expanded: {
			type: Boolean,
			default: false,
		},
	},
	emits: ['press'],
	computed: {
		visibleParticipants(): CallParticipant[]
		{
			return this.participants.slice(0, PREVIEW_LIMIT);
		},
		// A row that carries no number of its call still has as many people as it draws.
		participantsCount(): number
		{
			return Math.max(this.total, this.participants.length);
		},
		moreCount(): number
		{
			return this.participantsCount - this.visibleParticipants.length;
		},
		participantsLabel(): string
		{
			const count = String(this.participantsCount);

			return (this.loc as LocFunction)('CALL_SYNC_CALLS_ROW_PARTICIPANTS', { '#VALUE#': count });
		},
	},
	methods: {
		faceTestId(userId: number): string
		{
			return `${this.testId}-${userId}`;
		},
	},
	// The stack is a native button and always leads to the layer of the call: it only hands the press over, and the
	// host decides what the press does to the layer, a press of the keyboard and one of the mouse alike. The action
	// hangs on click alone: a keydown of its own would run it twice on a native button.
	//
	// The stack stays out of the Tab walk: the list keeps one stop, and the stack is reached by the arrow right from
	// the button of its row (CallRow).
	//
	// The faces are hidden from the reader whole, and the count stands beside them as a visually hidden phrase: seven
	// pictures and a "+5" would be read out otherwise. The faces are inline: a button takes phrasing content alone.
	// Their pictures load at once -- the window of the list keeps only the rows in sight in the document.
	template: /* HTML */ `
		<button
			type="button"
			class="call-sync-calls-participants-stack"
			:data-testid="testId"
			tabindex="-1"
			aria-haspopup="dialog"
			:aria-expanded="expanded ? 'true' : 'false'"
			@click="$emit('press', $event)"
		>
			<span class="call-sync-calls-participants-stack__faces" aria-hidden="true">
				<CallAvatar
					v-for="participant in visibleParticipants"
					:key="participant.id"
					tag="span"
					class="call-sync-calls-participants-stack__face"
					:test-id="faceTestId(participant.id)"
					:label="participant.name"
					:image="participant.avatar"
					:color="participant.color"
				/>
				<span
					v-if="moreCount > 0"
					class="call-sync-calls-participants-stack__more"
					:data-testid="testId + '-more'"
				>+{{ moreCount }}</span>
			</span>
			<span
				:id="labelId"
				class="call-sync-calls-visually-hidden"
				:data-testid="testId + '-label'"
			>{{ participantsLabel }}</span>
		</button>
	`,
});
