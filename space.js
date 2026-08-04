var space = function space(canvas_div_id) {
  this.set_canvas(canvas_div_id);
  this.full_screen();
  this.options = new Options({
    id: "bottom_bar"
  });
  this.all = {};
  this.front = {};
  this.middle = {};
  this.back = {};
  this.updates = {
    'adjust_to_controlling': this.adjust_to_controlling.bind(this)
  };
  this.player = false;
  this.controlling = false;
  this.back['background'] = new space_background(this);
  this.back['background'].color = '#8BC34A';
  this.back['flowers'] = new flower_field(this);
  // Setup api
  this.api_setup();
  return this;
}

space.prototype = new game();
space.prototype.constructor = space;

space.prototype.api_setup = function () {
  api.startsender();
  api.Update = this.Update.bind(this);
  // Options for api handlers
  var api_options = {
    api: api,
    game: this,
  };
  // The specialized api handlers
  this.ApiStorage = new ApiStorage(api_options);
}

space.prototype.stop = function () {
  this.running = false;
  if (this.controlling) {
    this.controlling.stop_movement();
  }
}

space.prototype.adjust_to_controlling = function () {
  if (this.controlling) {
    for (var object in this.ground) {
      this.ground[object].x = (this.ground[object].stats.x - this.controlling.stats.x) + this.controlling.x;
      this.ground[object].y = (this.ground[object].stats.y - this.controlling.stats.y) + this.controlling.y;
    }
    for (var object in this.middle) {
      this.middle[object].x = (this.middle[object].stats.x - this.controlling.stats.x) + this.controlling.x;
      this.middle[object].y = (this.middle[object].stats.y - this.controlling.stats.y) + this.controlling.y;
    }
  }
}

space.prototype.get_real_pos = function (object) {
  object.x = (object.x - this.controlling.x) + this.controlling.stats.x;
  object.y = (object.y - this.controlling.y) + this.controlling.stats.y;
  return object;
}

space.prototype.control = function (name) {
  if (this.controlling) {
    this.controlling.stop_movement();
  }
  this.controlling = this.all[name];
  this.controlling.start_movement(this.canvas_div);
}

space.prototype.start_player = function (name, callback) {
  var self = this;
  var create_and_spawn = function () {
    self.player = new player(name, self);
    self.player.spawn();
    if (typeof callback === "function") {
      callback(self.player);
    }
  }
  if (window.units_loaded) {
    create_and_spawn();
  } else {
    window.on_units_loaded.push(create_and_spawn);
  }
}

space.prototype.add_unit = function (add) {
  this.all[add.stats.Id] = add;
  this.middle[add.stats.Id] = add;
  return add;
}

space.prototype.spawn_barracks = function (player, options) {
  options = options || {};
  if (!player) {
    throw new Error("spawn_barracks: a player is required");
  }
  var uri = options.uri || "at://did:demo:barracks/com.nahdig.rpg.object/self";
  var x = options.x;
  var y = options.y;
  if (typeof x === "undefined") {
    x = (this.controlling && typeof this.controlling.stats.x !== "undefined") ?
      this.controlling.stats.x + 80 : 300;
  }
  if (typeof y === "undefined") {
    y = (this.controlling && typeof this.controlling.stats.y !== "undefined") ?
      this.controlling.stats.y + 80 : 300;
  }
  return player.create_unit("barracks", "rpg_building", {
    uri: uri,
    stats: {
      x: x,
      y: y,
      construction: { current: 0, max: 100 }
    }
  });
}

space.prototype.create_unit = function (name, type, options) {
  if (typeof options === "undefined") {
    options = {};
  }
  options["name"] = name;
  options["game"] = this;
  var add = new(window.unit_types[type])(options);
  return this.add_unit(add);
}

space.prototype.Update = function (unit) {
  // Make sure the unit types have been loaded
  if (window.units_loaded) {
    if (typeof this.all[unit["Id"]] === "undefined") {
      this.create_unit(unit["Id"], unit.type, {
        disable_first_update: true,
      });
    }
    this.all[unit["Id"]].update_stats(unit);
  }
}

space.prototype.load_units = function (url) {
  var unit_scripts_include = document.getElementById("unit_scripts_include");
  this.load_url = url;
  window.load_url = this.load_url;
  unit_scripts_include.src = this.load_url + "include.js";
}

space.prototype.set_options = function (opts) {
  this.options.options = opts;
}




var space_background = function space_background(game) {
  this.game = game;
}

space_background.prototype.draw = function (ctx) {
  if (this.game.canvas_div && this.color) {
    // Size the grass to the zoomed view so you can never scroll past it
    var r = this.game.view_region();
    ctx.beginPath();
    ctx.fillStyle = this.color;
    ctx.rect(r.left, r.top, r.right - r.left, r.bottom - r.top);
    ctx.fill();
  }
}
