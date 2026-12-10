import { PORT_TYPES } from '../../../shared/constants';
import { type Port } from '../../../shared/types';
import { createInputBaseSettings } from './create-input-base-settings.ts';

/**
 * Creates an ordinary input of the open complex node: its rule, its port, the block of the general
 * settings bound to the action of the node, all of it a draft until the panel is saved, and the port
 * on the canvas at once. Every panel control that adds an input goes through here - the button of the
 * main tab and the last item of the input switcher of the rules tab - so an input is the same whatever
 * created it. Returns the created port.
 */
export function addInputRule(store: Object): ?Port
{
	const ruleId = store.addRule();
	store.addRulePort(ruleId, PORT_TYPES.input);
	// The button of the panel is a creation of an ordinary input as much as dropping a node or
	// a connection is, so the block joins it in the same action (ALG-02) and through the same
	// module the canvas paths use (BlockMediator.addComplexBlockPort).
	createInputBaseSettings(store.nodeSettings?.rules ?? null, ruleId, store.block?.activity ?? null);
	store.markPortAsDraft(ruleId);
	store.syncPortsWithDiagram();

	return store.ports.find((port: Port) => port.id === ruleId) ?? null;
}
