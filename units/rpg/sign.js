"use strict";

// A sign post. Loads its content (title/message) from a com.nahdig.rpg.object
// record (kind: sign) via rpg_object_unit and draws the message above the
// sprite. The message is record content, not game state.
class rpg_sign extends rpg_object_unit {
  constructor(options) {
    options = options || {};
    if (!options.expected_kind) {
      options.expected_kind = "sign";
    }
    super(options);
    // Signs don't move
    this.stats.max_speed = 0;
  }
}
window.unit_types.rpg_sign = rpg_sign;
creation.creator(rpg_sign, "structure_base");
unit_loaded();
