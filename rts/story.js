"use strict";

// Story system. A Story consumes events from an event source and uses the
// Controller to create / move / remove game objects and sprites dynamically.
// The prototype wiring lives in run_story() — the event source can be any
// producer (timed script, websocket, AI), the Story just reacts.
//
// Usage:
//   var events = new event_source();
//   var story = new Story(controller, events);
//   story.on("story.begin", function (ev) {
//     story.spawn("user", "hero1", "rpg_actor", {...});
//   });
//   events.emit("story.begin");

// Minimal event source: an object with on(type, fn) / emit(type, data).
class event_source {
  constructor() {
    this.listeners = {};
  }
  on(type, fn) {
    if (!this.listeners[type]) {
      this.listeners[type] = [];
    }
    this.listeners[type].push(fn);
  }
  emit(type, data) {
    var list = this.listeners[type] || [];
    for (var i = 0; i < list.length; i++) {
      list[i]({ type: type, data: data });
    }
  }
}

class Story {
  constructor(controller, source) {
    this.controller = controller;
    this.game = controller.game;
    this.source = source || null;
    // Named story entities, e.g. this.entities.actor
    this.entities = {};
    this.speech = null;
    this._handlers = {};
    if (this.source) {
      this.listen(this.source);
    }
  }
  // Register a handler for an event type. If a source is attached it is
  // subscribed immediately.
  on(type, handler) {
    this._handlers[type] = handler;
    if (this.source) {
      this.source.on(type, this.handle.bind(this));
    }
    return this;
  }
  listen(source) {
    this.source = source;
    for (var type in this._handlers) {
      source.on(type, this.handle.bind(this));
    }
    return this;
  }
  // Route a single event to its handler
  handle(event) {
    var h = this._handlers[event.type];
    if (h) {
      h(event);
    }
  }
  // Create a game object for a player via the controller
  spawn(playerName, name, type, options) {
    return this.controller.player(playerName).create_unit(name, type, options);
  }
  // Place a land item (road, market-circle) in the ground layer, under units.
  // Roads register on the controller so sprite.set_dest can path along them.
  spawn_land(playerName, name, kind, options) {
    options = options || {};
    options.kind = kind;
    options.name = name;
    options.game = this.game;
    var land = new rpg_land(options);
    this.game.ground[land.stats.Id] = land;
    if (kind === "road") {
      if (!this.controller.roads) {
        this.controller.roads = [];
      }
      this.controller.roads.push(land);
    }
    return land;
  }
  // Remove a named story entity from the world
  remove(name) {
    var u = this.entities[name];
    if (!u) {
      return null;
    }
    delete this.entities[name];
    return this.controller.remove(u.stats.Id);
  }
  // Show a speech bubble above a named story entity ("" hides it)
  say(actorName, text) {
    this.clear_speech();
    if (!text) {
      return;
    }
    var actor = this.entities[actorName];
    if (!actor) {
      console.warn("story.say: no entity", actorName);
      return;
    }
    this.speech = new speech_bubble(actor, text);
    this.game.front[this.speech.stats.Id] = this.speech;
  }
  clear_speech() {
    if (this.speech) {
      delete this.game.front[this.speech.stats.Id];
      this.speech = null;
    }
  }
  wait(ms) {
    return new Promise(function (resolve) {
      setTimeout(resolve, ms);
    });
  }
  // Resolve when a unit stops moving — its dest is reached (sprite.at_dest
  // clears stats.dest on arrival).
  wait_arrival(unit) {
    return new Promise(function (resolve) {
      function check() {
        if (!unit) {
          resolve();
          return;
        }
        var dest = unit.stats && unit.stats.dest;
        if (!dest || Object.keys(dest).length === 0) {
          resolve();
          return;
        }
        setTimeout(check, 100);
      }
      check();
    });
  }
  // Resolve when an rpg_building finishes construction
  wait_built(unit) {
    return new Promise(function (resolve) {
      function check() {
        if (!unit || unit.complete) {
          resolve();
          return;
        }
        setTimeout(check, 100);
      }
      check();
    });
  }
}

// Canvas speech bubble. Lives in game.front (not middle — adjust_to_controlling
// rewrites middle x/y from stats and a bubble has no stats). Repositions to the
// target's current screen position each frame.
class speech_bubble {
  constructor(target, text) {
    this.stats = {
      Id: "speech_bubble_" + Math.floor(Math.random() * 1e9),
    };
    this.target = target;
    this.text = text;
    this.x = 0;
    this.y = 0;
  }
  update(modifier) {
    if (this.target) {
      this.x = this.target.x;
      this.y = this.target.y - 96;
    }
  }
  draw(ctx) {
    if (!this.text) {
      return;
    }
    var w = 150;
    var h = 38;
    var x = this.x - w / 2;
    var y = this.y;
    var r = 8;
    ctx.save();
    // Rounded rect body
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.lineTo(x + w - r, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + r);
    ctx.lineTo(x + w, y + h - r);
    ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    ctx.lineTo(x + r, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - r);
    ctx.lineTo(x, y + r);
    ctx.quadraticCurveTo(x, y, x + r, y);
    ctx.closePath();
    ctx.fillStyle = "rgba(255,255,255,0.95)";
    ctx.fill();
    ctx.strokeStyle = "#333333";
    ctx.lineWidth = 2;
    ctx.stroke();
    // Tail down to the speaker
    ctx.beginPath();
    ctx.moveTo(this.x - 8, y + h);
    ctx.lineTo(this.x, y + h + 12);
    ctx.lineTo(this.x + 8, y + h);
    ctx.closePath();
    ctx.fillStyle = "rgba(255,255,255,0.95)";
    ctx.fill();
    ctx.strokeStyle = "#333333";
    ctx.stroke();
    // Text
    ctx.fillStyle = "#111111";
    ctx.font = "13px sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(this.text, this.x, y + h / 2 + 2);
    ctx.restore();
  }
}

// Register the atproto/ snapshot of John's actor sprite so rpg_actor's
// default_uri() renders without a network fetch.
function story_setup_actor_sprite() {
  return Promise.all([
    fetch("atproto/actor.rpg.sprite.self.json").then(function (r) {
      return r.json();
    }),
    fetch("atproto/sprite.png").then(function (r) {
      return r.arrayBuffer();
    }),
  ]).then(function (parts) {
    rpg_sprite.local_records[rpg_sprite.default_uri()] = {
      value: parts[0],
      blob: parts[1],
    };
  });
}

// Register the market/ land records (road + market circle) so rpg_land can
// load them from local_records without a network fetch.
function story_setup_market() {
  return Promise.all([
    rpg_local.setup_record(
      "market/", "road.json",
      "at://did:demo:market/com.nahdig.rpg.object/road"),
    rpg_local.setup_record(
      "market/", "marketCircle.json",
      "at://did:demo:market/com.nahdig.rpg.object/marketCircle"),
  ]);
}

// Prototype story. Uses the controller to drive a scripted beat sequence.
// Beats fire when each movement/build actually completes, not on a clock:
//   story.begin          create a fighter + rpg actor, both walk to a meeting
//                        point
//   story.actor_depart   actor walks to the build site
//   story.build_barracks barracks is placed next to where the actor arrived;
//                        the actor waits there through construction
//   story.actor_return   once the barracks is built, the actor walks back to
//                        the fighter
//   story.speak          speech bubble appears above the actor
//   story.end            bubble hides
function run_story(controller) {
  var events = new event_source();
  var story = new Story(controller, events);

  var FIGHTER = { x: 320, y: 320 };
  var ACTOR = { x: 560, y: 320 };
  // Where the actor goes to set up the build; the barracks is placed next to
  // this spot once he arrives.
  var BUILD_SITE = { x: 800, y: 320 };
  // Instant movement (no acceleration ramp) and instant turning so units head
  // straight at their waypoints instead of swinging in a turn arc off the road
  var MOVE = { max_speed: 300, acceleration: false, rate_of_turn: 3600 };

  story.on("story.begin", function (ev) {
    var meet_x = (FIGHTER.x + ACTOR.x) / 2;
    // Land first: a market circle where the two meet, and the road the actor
    // walks along to the barracks build site. Ground renders under units.
    story.entities.market = story.spawn_land("user", "market_circle", "marketCircle", {
      uri: "at://did:demo:market/com.nahdig.rpg.object/marketCircle",
      center: { x: meet_x, y: FIGHTER.y },
    });
    // S-curve polyline road from the market to the build site. The actor
    // road-follows along it (see rts/road.js).
    story.entities.road = story.spawn_land("user", "road_main", "road", {
      uri: "at://did:demo:market/com.nahdig.rpg.object/road",
      points: [
        { x: meet_x, y: FIGHTER.y },
        { x: meet_x + 120, y: FIGHTER.y - 40 },
        { x: meet_x + 240, y: FIGHTER.y + 20 },
        { x: BUILD_SITE.x, y: BUILD_SITE.y },
      ],
    });
    var fighter = story.spawn("user", "fighter1", "fighter_basic", {
      stats: Object.assign({ x: FIGHTER.x, y: FIGHTER.y }, MOVE),
    });
    var actor = story.spawn("user", "hero1", "rpg_actor", {
      stats: Object.assign({ x: ACTOR.x, y: ACTOR.y }, MOVE),
    });
    story.entities.fighter = fighter;
    story.entities.actor = actor;
    // Get close to each other on the market circle
    fighter.set_dest({ x: meet_x - 40, y: FIGHTER.y });
    actor.set_dest({ x: meet_x + 40, y: FIGHTER.y });
  });

  story.on("story.actor_depart", function (ev) {
    // Actor leaves the meeting point and walks to the build site
    story.entities.actor.set_dest(BUILD_SITE);
  });

  story.on("story.build_barracks", function (ev) {
    // Barracks goes up next to where the actor is standing. The actor stays
    // put; construction runs while he waits.
    var actor = story.entities.actor;
    var site = { x: actor.stats.x, y: actor.stats.y };
    story.entities.barracks = story.spawn("user", "barracks", "rpg_building", {
      uri: "at://did:demo:barracks/com.nahdig.rpg.object/self",
      stats: {
        x: site.x + 40,
        y: site.y + 60,
        construction: { current: 0, max: 100 },
      },
    });
  });

  story.on("story.actor_return", function (ev) {
    // Barracks is built; the actor walks back to the fighter
    var fighter = story.entities.fighter;
    var actor = story.entities.actor;
    actor.set_dest({ x: fighter.stats.x - 60, y: fighter.stats.y });
  });

  story.on("story.speak", function (ev) {
    story.say("actor", "Hello fighter!");
  });

  story.on("story.end", function (ev) {
    story.clear_speech();
  });

  controller.after_start(function () {
    story_setup_actor_sprite().then(function () {
      return story_setup_market();
    }).then(function () {
      events.emit("story.begin");
      // Each step waits for the previous one to actually finish
      return Promise.all([
        story.wait_arrival(story.entities.fighter),
        story.wait_arrival(story.entities.actor),
      ]);
    }).then(function () {
      events.emit("story.actor_depart");
      return story.wait_arrival(story.entities.actor);
    }).then(function () {
      events.emit("story.build_barracks");
      return story.wait_built(story.entities.barracks);
    }).then(function () {
      events.emit("story.actor_return");
      return story.wait_arrival(story.entities.actor);
    }).then(function () {
      events.emit("story.speak");
      return story.wait(3000);
    }).then(function () {
      events.emit("story.end");
    }).catch(function (err) {
      console.error("story: beat failed", err);
    });
  });

  return story;
}

window.event_source = event_source;
window.Story = Story;
window.speech_bubble = speech_bubble;
window.run_story = run_story;
