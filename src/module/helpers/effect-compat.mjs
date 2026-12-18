/**
 * Compatibilidade de Active Effects entre Foundry v13 e v14.
 *
 * O v14 moveu `effect.changes` para `effect.system.changes` e trocou o `mode` numérico
 * por um `type` string. O pipeline de modificações do Skyfall trabalha com o `mode`
 * numérico internamente; estas funções convertem só nas bordas (ler de um efeito,
 * entregar para o core).
 */

/** O v14 introduziu um TypeDataModel base para efeitos; ausente no v13. */
export const IS_V14 = Boolean(foundry.data?.ActiveEffectTypeDataModel);

/** Classe base para os TypeDataModels de ActiveEffect. */
export const EffectDataModel = foundry.data?.ActiveEffectTypeDataModel ?? foundry.abstract.TypeDataModel;

/** Modos numéricos do v13 (CONST.ACTIVE_EFFECT_MODES, depreciado no v14). */
export const EFFECT_MODES = Object.freeze({
	CUSTOM: 0,
	MULTIPLY: 1,
	ADD: 2,
	DOWNGRADE: 3,
	UPGRADE: 4,
	OVERRIDE: 5,
});

const MODES_TO_TYPES = Object.freeze({
	0: "custom",
	1: "multiply",
	2: "add",
	3: "downgrade",
	4: "upgrade",
	5: "override",
});

const TYPES_TO_MODES = Object.freeze({
	custom: 0,
	multiply: 1,
	add: 2,
	subtract: 2,
	downgrade: 3,
	upgrade: 4,
	override: 5,
});

/** Caminho do array de changes num update de ActiveEffect. */
export const CHANGES_PATH = IS_V14 ? "system.changes" : "changes";

/**
 * Lê o modo numérico de uma change, venha ela do v13 (`mode`) ou do v14 (`type`).
 * Não dispara o shim depreciado do v14.
 * @param {object} change
 * @returns {number}
 */
export function changeMode(change) {
	const own = Object.getOwnPropertyDescriptor(change, "mode");
	if (own && ("value" in own) && Number.isInteger(Number(own.value)) && own.value !== null && own.value !== "") {
		return Number(own.value);
	}
	const type = change.type;
	if (typeof type === "string") {
		if (type in TYPES_TO_MODES) return TYPES_TO_MODES[type];
		const custom = /^custom\.(-?\d+)$/.exec(type);
		if (custom) return Number(custom[1]);
	}
	return EFFECT_MODES.ADD;
}

/**
 * Converte um modo numérico no `type` do v14.
 * @param {number} mode
 * @returns {string}
 */
export function modeToType(mode) {
	return MODES_TO_TYPES[Number(mode)] ?? `custom.${Number(mode) || 0}`;
}

/**
 * Prepara uma change para ser entregue ao core da versão em execução.
 * No v13 devolve a própria change. No v14 devolve uma cópia com `type` string,
 * derivado do `mode` numérico quando existir.
 * @param {object} change
 * @returns {object}
 */
export function toCoreChange(change) {
	if (!IS_V14) return change;
	const copy = { ...change };
	const mode = Object.getOwnPropertyDescriptor(change, "mode");
	if ((mode && "value" in mode && mode.value !== undefined) || !(copy.type in TYPES_TO_MODES)) {
		copy.type = modeToType(changeMode(change));
	}
	delete copy.mode;
	copy.phase ??= "initial";
	return copy;
}

/**
 * Lista de changes no formato de dados que o core da versão em execução espera,
 * para gravar num ActiveEffect (create/update).
 * @param {object[]} changes
 * @returns {object[]}
 */
export function toCoreChangeData(changes) {
	if (!IS_V14) return changes;
	return changes.map((c) => {
		const { effect, ...rest } = toCoreChange(c);
		return rest;
	});
}

/**
 * Aplica uma change a um campo de um modelo (Item, Actor ou DataModel).
 * Substitui `ActiveEffect.applyField`, que o v14 depreciou e que lê `change.type`.
 * @param {foundry.abstract.DataModel} model
 * @param {object} change
 * @param {foundry.data.fields.DataField} field
 */
export function applyChangeToField(model, change, field) {
	const cls = CONFIG.ActiveEffect.documentClass;
	if (IS_V14) return cls.applyChangeField(model, toCoreChange(change), { field });
	return cls.applyField(model, change, field);
}

/**
 * Array de changes de um efeito, seja documento ou objeto serializado (`toObject()`),
 * nas duas versões. Devolve o array real (mutável).
 * @param {object} effect
 * @returns {object[]}
 */
export function effectChanges(effect) {
	// v13: changes do core ficam no topo (a Modification tem um system.changes próprio)
	if (!IS_V14 && Array.isArray(effect?.changes)) return effect.changes;
	if (Array.isArray(effect?.system?.changes)) return effect.system.changes;
	if (Array.isArray(effect?.changes)) return effect.changes;
	if (IS_V14 && effect) {
		effect.system ??= {};
		return (effect.system.changes = []);
	}
	if (effect) return (effect.changes = []);
	return [];
}
