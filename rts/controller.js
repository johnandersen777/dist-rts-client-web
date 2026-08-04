"use strict";

// Single init entry point. Owns per-player handles (units + sprites) and the
// camera, which is decoupled from rts/player — only the active camera's
// owner receives selector clicks (one player's perspective at a time).
//
// Usage:
//   var controller = new Controller();
//   controller.add_player("user");
//   controller.player("user").spawn_barracks({});
//   start_game(controller, { units: "units/", local: ["barracks/"] });

class Controller {
  constructor() {
    this.players = {};        // name -> ControllerPlayer
    this.cameras = {};        // cam name -> camera unit
    this.active_camera = null;
    this.game = null;
    this.started = false;
    this.roads = [];          // land roads, queried by sprite road-following
  }
  bind(game) {
    this.game = game;
    game.controller = this;
    return this;
  }
  add_player(name) {
    if (!this.players[name]) {
      this.players[name] = new ControllerPlayer(this, name);
    }
    return this.players[name];
  }
  player(name) {
    return this.players[name];
  }
  add_camera(name, owner_player) {
    if (typeof name === "undefined") {
      name = "main_cam";
    }
    var cam = new camera({
      name: name,
      game: this.game,
      player: owner_player,
    });
    this.cameras[name] = cam;
    this.game.add_unit(cam);
    return cam;
  }
  control_camera(name) {
    var cam = this.cameras[name];
    if (!cam) {
      throw new Error("control_camera: no camera " + name);
    }
    // Deactivate the previous owner's selector
    if (this.active_camera && this.active_camera.player) {
      var prev = this.players[this.active_camera.player.Id];
      if (prev && prev.player) {
        prev.player.select.unbind_clicks();
      }
    }
    // Sets game.controlling and starts keyboard movement
    this.game.control(name);
    this.active_camera = cam;
    // Activate the new owner's selector
    var owner = this.players[cam.player && cam.player.Id];
    if (owner && owner.player) {
      owner.player.select.bind_clicks();
    }
    return cam;
  }
  get(id) {
    return this.game.all[id];
  }
  all() {
    return this.game.all;
  }
  remove(id) {
    var u = this.game.all[id];
    if (!u) {
      return null;
    }
    delete this.game.all[id];
    delete this.game.middle[id];
    delete this.game.front[id];
    delete this.game.back[id];
    if (u.player && u.player.units) {
      delete u.player.units[id];
    }
    if (this.active_camera === u) {
      this.active_camera = null;
    }
    return u;
  }
  // Run fn once the controller has started (players + camera ready). Runs
  // immediately if already started.
  after_start(fn) {
    if (this.started) {
      fn(this);
      return this;
    }
    if (!this._after_start) {
      this._after_start = [];
    }
    this._after_start.push(fn);
    return this;
  }
  start() {
    if (this.started) {
      return;
    }
    this.started = true;
    var names = Object.keys(this.players);
    // 1. create/spawn all players (base units, selectors)
    for (var i = 0; i < names.length; i++) {
      this.players[names[i]].start();
    }
    // 2. ensure a default camera exists and is controlled
    if (names.length > 0 && Object.keys(this.cameras).length === 0) {
      this.add_camera(names[0] + "_cam_1", this.players[names[0]].player);
    }
    if (Object.keys(this.cameras).length > 0) {
      this.control_camera(Object.keys(this.cameras)[0]);
    }
    // 3. flush spawn actions queued before start (e.g. spawn_barracks)
    for (var i = 0; i < names.length; i++) {
      this.players[names[i]].flush();
    }
    // 4. run deferred after_start callbacks
    if (this._after_start) {
      var fns = this._after_start;
      this._after_start = [];
      for (var i = 0; i < fns.length; i++) {
        fns[i](this);
      }
    }
  }
}

class ControllerPlayer {
  constructor(controller, name) {
    this.controller = controller;
    this.name = name;
    this.player = null;       // underlying rts/player, set on start()
    this.gameObjects = {};    // id -> unit (live alias of player.units)
    this.sprites = {};        // uri -> rpg_sprite handle
    this.spawn_actions = [];
    this.started = false;
  }
  start() {
    if (this.started) {
      return;
    }
    this.started = true;
    var self = this;
    this.controller.game.start_player(this.name, function (p) {
      self.player = p;
      self.gameObjects = p.units;   // live alias — new units auto-register
    });
  }
  spawn(name, type, options) {
    var self = this;
    this.spawn_actions.push(function () {
      return self.create_unit(name, type, options);
    });
    if (this.controller.started && this.player) {
      this.flush();
    }
    return this;
  }
  spawn_barracks(options) {
    var self = this;
    this.spawn_actions.push(function () {
      return self.controller.game.spawn_barracks(self.player, options || {});
    });
    if (this.controller.started && this.player) {
      this.flush();
    }
    return this;
  }
  flush() {
    if (!this.player) {
      return this;
    }
    var actions = this.spawn_actions;
    this.spawn_actions = [];
    for (var i = 0; i < actions.length; i++) {
      actions[i].call(this);
    }
    return this;
  }
  create_unit(name, type, options) {
    if (!this.player) {
      throw new Error("create_unit: player '" + this.name + "' not started");
    }
    return this.player.create_unit(name, type, options);
  }
  // Load (and register) a sprite for this player. Returns a Promise that
  // resolves into this.sprites[uri] so later reads see the resolved sprite.
  load_sprite(uri) {
    var self = this;
    if (!this.sprites[uri]) {
      this.sprites[uri] = rpg_sprite.load(uri).then(function (s) {
        self.sprites[uri] = s;
        return s;
      });
    }
    return this.sprites[uri];
  }
  get(id) {
    return this.gameObjects[id];
  }
  move_all(dest) {
    for (var id in this.gameObjects) {
      var u = this.gameObjects[id];
      if (u && typeof u.set_dest === "function") {
        u.set_dest(dest);
      }
    }
    return this;
  }
  set_dest(id, dest) {
    var u = this.gameObjects[id];
    if (u && typeof u.set_dest === "function") {
      u.set_dest(dest);
    }
    return this;
  }
}

// The single bootstrap. Create the game, bind the controller, load units,
// then start players/camera after units + local records are ready.
function start_game(controller, options) {
  options = options || {};
  // space ctor pushes ApiStorage.Dump onto on_units_loaded first
  var game = new space("game_canvas");
  controller.bind(game);
  game.load_units(options.units || "units/");
  game.start(); // RAF now so background/flowers render during script load
  var begin = function () {
    var locals = options.local || [];
    Promise.all(locals.map(function (base) {
      return rpg_local.setup(base);
    })).then(function () {
      controller.start();
    }).catch(function (err) {
      console.error("local records failed; starting without them", err);
      controller.start();   // world still boots (main_base only)
    });
  };
  if (window.units_loaded) {
    begin();
  } else {
    window.on_units_loaded.push(begin);
  }
  return game;
}

window.Controller = Controller;
window.ControllerPlayer = ControllerPlayer;
window.start_game = start_game;
