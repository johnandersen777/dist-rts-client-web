"use strict";

class player {
  constructor(name, running_game) {
    this.Id = name;
    // The player's units
    this.units = {};
    // The game
    this.game = running_game;
    // Manages selected units
    this.select = new selector(this);
  }
  spawn() {
    // Create the player's base
    this.create_unit("main_base", "structure_base");
    // Selector clicks are bound by Controller.control_camera when this
    // player's camera is active (only one player's perspective at a time).
  }
  add_unit(add) {
    this.units[add.stats.Id] = add;
    this.game.add_unit(add);
    return add;
  }
  create_unit(name, type, options) {
    name = this.Id + "_" + name;
    if (typeof options === "undefined") {
      options = {};
    }
    options["name"] = name;
    options["game"] = this.game;
    options["player"] = this;
    var add = new(window.unit_types[type])(options);
    return this.add_unit(add);
  }
}
