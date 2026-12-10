/**
 * A package without a bundle: it exists so that `import { EventEmitter, BaseEvent } from 'main.core.events'`
 * resolves and carries types in the IDE and in typecheck.
 *
 * At runtime consumers take `BX.Event` from `core.js`: chef maps the import to `namespace`. There is no
 * `config.php` and the build output is not committed.
 */
export default {
	input: './src/events.ts',
	namespace: 'BX.Event',
	protected: true,
	adjustConfigPhp: false,
};
