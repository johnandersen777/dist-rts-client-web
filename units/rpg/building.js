"use strict";

// A building placed in the world. Loads its definition from a
// com.nahdig.rpg.object record (kind: building) via rpg_object_unit and
// renders a construction progress bar from live sim state.
//
// Construction phases: the record's building content lists phaseSprites (one
// actor.rpg.sprite per stage, in buildStages order). As construction progress
// passes each threshold the visible sprite advances to the next phase, then
// the building is complete and right click opens a note modal.
class rpg_building extends rpg_object_unit {
  constructor(options) {
    options = options || {};
    if (!options.expected_kind) {
      options.expected_kind = "building";
    }
    super(options);
    // Structures don't move
    this.stats.max_speed = 0;
    this.phase_sprites = [];
    this.build_stages = null;
    this.complete = false;
    this.note = "";
    // Sim owns progress; default to a demo build (0 -> max) when the server
    // hasn't told us anything yet.
    if (!this.stats.construction) {
      this.stats.construction = { current: 0, max: 100 };
    }
  }
  // Load every construction phase sprite, then show the one matching the
  // current progress.
  setup_sprites(obj) {
    var building = obj.building || {};
    this.build_stages = building.buildStages || null;
    this.phase_sprites = [];
    var uris = (building.phaseSprites && building.phaseSprites.length) ?
      building.phaseSprites : [obj.sprite_uri];
    var self = this;
    return Promise.all(uris.map(function (u) {
      return rpg_sprite.load(u);
    })).then(function (sprites) {
      self.phase_sprites = sprites;
      self.sheet = self.phase_sprite();
      return self.sheet;
    });
  }
  construction_fraction() {
    var c = this.stats.construction;
    if (c && c.max > 0) {
      return Math.max(0, Math.min(1, c.current / c.max));
    }
    return 1;
  }
  // Which construction phase sprite to show for the current progress
  phase_sprite() {
    if (!this.phase_sprites.length) {
      return null;
    }
    var pct = this.construction_fraction() * 100;
    var idx = 0;
    if (this.build_stages) {
      for (var i = 0; i < this.build_stages.length; i++) {
        if (pct >= this.build_stages[i]) {
          idx = i;
        }
      }
    } else {
      idx = this.phase_sprites.length - 1;
    }
    return this.phase_sprites[Math.min(idx, this.phase_sprites.length - 1)];
  }
  apply_phase() {
    var s = this.phase_sprite();
    if (s && this.sheet !== s) {
      this.sheet = s;
      this.image = s.image;
    }
  }
  update(modifier) {
    var ret = super.update(modifier);
    var c = this.stats.construction;
    if (c && c.max > 0 && c.current < c.max) {
      // Demo build: advance locally until complete. A real server pushes
      // stats.construction over the websocket instead.
      c.current += (c.max / rpg_building.build_time) * modifier;
      if (c.current >= c.max) {
        c.current = c.max;
        this.complete = true;
        this.on_built();
      }
      this.apply_phase();
    }
    return ret;
  }
  on_built() {
    this.send_update();
  }
  // Right click on a complete building opens the note modal. Called by the
  // selector's right-click handler via duck typing (only buildings have it).
  open_modal(event) {
    if (!this.complete) {
      return;
    }
    window.rpg_modal.show(event, this);
  }
}
// Seconds for the demo build to finish
rpg_building.build_time = 12;
window.unit_types.rpg_building = rpg_building;
creation.creator(rpg_building, "structure_base");
unit_loaded();
