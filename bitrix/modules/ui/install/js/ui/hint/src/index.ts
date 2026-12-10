import Manager from './manager';

const hintManager = new Manager();
hintManager.initPage();

export {
	hintManager as Hint,
};

// the class is exported as a type only: at runtime the bundle exposes just the Hint instance
export type HintManager = Manager;
export type { CursorPosition as HintCursorPosition, ManagerParams as HintManagerParams } from './manager';
