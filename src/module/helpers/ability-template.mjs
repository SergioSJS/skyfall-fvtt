/**
 * A helper class for building MeasuredTemplates for abilities
 * @extends {MeasuredTemplate}
 */
export default class AbilityTemplate extends foundry.canvas.placeables.MeasuredTemplate {

	/**
	 * A factory method to create an AbilityTemplate instance using provided data from an Item instance
	 * @param {Item} item               The Item object for which to construct the template
	 * @return {AbilityTemplate|null}     The template object, or null if the item does not produce a template
	 */
	static fromItem(item) {
		let rangeData = foundry.utils.getProperty(item, "system.target") || "";
		let shape = rangeData.shape;
		let distance = rangeData.length;
		let width = rangeData.width;
		let units = rangeData.units;
		
		if (!distance || !CONFIG.MeasuredTemplate.types[shape]) return null;
		// Prepare template data
		const templateData = {
			t: SYSTEM.areaTargets[shape].t,
			user: game.user.id,
			distance: distance,
			direction: 0,
			x: 0,
			y: 0,
			fillColor: game.user.color
		};
		// Additional type-specific data
		switch ( shape ) {
			case "cone":
				templateData.angle = 54;
				break;
			case "rect":
				templateData.distance = Math.hypot(distance, distance);
				templateData.width = width;
				templateData.direction = 45;
				break;
			case "ray":
				templateData.distance = distance;
				templateData.width = width;
				break;
			default:
				break;
		}

		// Return the template constructed from the item data
		const cls = CONFIG.MeasuredTemplate.documentClass;
		const template = new cls(templateData, {parent: canvas.scene});
		const object = new this(template);
		
		object.item = item;
		object.actorSheet = item.actor?.sheet || null;
		return object;
	}

	/* -------------------------------------------- */

	/**
	 * Creates a preview of the spell template
	 */
	drawPreview() {
		const initialLayer = canvas.activeLayer;

		// Draw the template and switch to the template layer
		this.draw();
		this.layer.activate();
		this.layer.preview.addChild(this);

		// Hide the sheet that originated the preview
		if ( this.actorSheet ) this.actorSheet.minimize();

		// Activate interactivity
		this.activatePreviewListeners(initialLayer);
	}

	/* -------------------------------------------- */

	/**
	 * Activate listeners for the template preview
	 * @param {CanvasLayer} initialLayer  The initially active CanvasLayer to re-activate after the workflow is complete
	 */
	activatePreviewListeners(initialLayer) {
		const handlers = {};
		let moveTime = 0;

		// Update placement (mouse-move)
		handlers.mm = event => {
			event.stopPropagation();
			let now = Date.now(); // Apply a 20ms throttle
			if ( now - moveTime <= 20 ) return;
			const center = event.data.getLocalPosition(this.layer);
			const snapped = canvas.grid.getSnappedPosition(center.x, center.y, 2);
			if ( game.release.generation < 10 ) this.document.update({x: snapped.x, y: snapped.y});
			else this.document.updateSource({x: snapped.x, y: snapped.y});
			this.refresh();
			moveTime = now;
		};

		// Cancel the workflow (right-click)
		handlers.rc = event => {
			this.layer._onDragLeftCancel(event);
			canvas.stage.off("mousemove", handlers.mm);
			canvas.stage.off("mousedown", handlers.lc);
			canvas.app.view.oncontextmenu = null;
			canvas.app.view.onwheel = null;
			initialLayer.activate();
			this.actorSheet?.maximize();
		};

		// Confirm the workflow (left-click)
		handlers.lc = event => {
			handlers.rc(event);
			const destination = canvas.grid.getSnappedPosition(this.document.x, this.document.y, 2);
			if ( game.release.generation < 10 ) this.document.update(destination);
			else this.document.updateSource(destination);
			canvas.scene.createEmbeddedDocuments("MeasuredTemplate", [this.document.toObject()]);
		};

		// Rotate the template by 3 degree increments (mouse-wheel)
		handlers.mw = event => {
			if ( event.ctrlKey ) event.preventDefault(); // Avoid zooming the browser window
			event.stopPropagation();
			let delta = canvas.grid.type > CONST.GRID_TYPES.SQUARE ? 30 : 15;
			let snap = event.shiftKey ? delta : 5;
			const update = {direction: this.document.direction + (snap * Math.sign(event.deltaY))};
			if ( game.release.generation < 10 ) this.document.update(update);
			else this.document.updateSource(update);
			this.refresh();
		};

		// Activate listeners
		canvas.stage.on("mousemove", handlers.mm);
		canvas.stage.on("mousedown", handlers.lc);
		canvas.app.view.oncontextmenu = handlers.rc;
		canvas.app.view.onwheel = handlers.mw;
	}

	targetTokens(){
		const template = canvas.templates.placeables[0];
		const bounds = template.bounds;
		const tokens = game.scenes.find(sc => sc.active).tokens;
		let targets = [];
		for (const token of tokens) {
			const tk = token.object;
			if ( !bounds.contains(tk.center.x,tk.center.y) ) continue;
			tk.setTarget(true);
			targets.push(token);
		}
		return targets;
	}
}

/**
 * Tipo de MeasuredTemplate (v13) para uma forma de área do Skyfall
 * (`radius`, `sphere`, `cone`, `square`, `line`...).
 * @param {string} shape
 * @returns {"circle"|"cone"|"rect"|"ray"}
 */
export function templateTypeForShape(shape) {
	const t = SYSTEM.areaTargets[shape]?.t ?? shape;
	if (t === "line") return "ray";
	return ["circle", "cone", "rect", "ray"].includes(t) ? t : "circle";
}

/**
 * Foundry v14: MeasuredTemplate foi absorvido pelas Regions. Posiciona interativamente uma
 * Region com a área da habilidade (mesmo gesto do template: mover, girar com a roda, clicar).
 * @param {object} area
 * @param {string} area.t           Tipo de template ("circle", "cone", "rect", "ray")
 * @param {number} area.distance    Tamanho em unidades de grade
 * @param {number} [area.width]     Largura da linha, em unidades de grade
 * @param {string} [area.name]
 * @returns {Promise<RegionDocument|null>}
 */
export async function placeAreaRegion({ t, distance, width, name }) {
	if (!canvas.ready || !distance) return null;
	const px = canvas.dimensions.distancePixels;
	const size = distance * px;
	let shape;
	switch (t) {
		case "cone":
			shape = { type: "cone", x: 0, y: 0, radius: size, angle: 54, rotation: 0, curvature: "round" };
			break;
		case "rect":
			shape = { type: "rectangle", x: 0, y: 0, width: size, height: size, anchorX: 0, anchorY: 0, rotation: 0 };
			break;
		case "ray":
			shape = { type: "line", x: 0, y: 0, length: size, width: (width || canvas.dimensions.distance) * px, rotation: 0 };
			break;
		default:
			shape = { type: "circle", x: 0, y: 0, radius: size };
	}
	return canvas.regions.placeRegion({
		name: name || game.i18n.localize("DOCUMENT.Region"),
		color: game.user.color,
		shapes: [shape],
		highlightMode: "coverage",
		displayMeasurements: true,
		visibility: CONST.REGION_VISIBILITY.ALWAYS,
		ownership: { default: CONST.DOCUMENT_OWNERSHIP_LEVELS.NONE, [game.user.id]: CONST.DOCUMENT_OWNERSHIP_LEVELS.OWNER },
	});
}
