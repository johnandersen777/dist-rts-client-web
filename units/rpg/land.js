"use strict";

// A land item: a static object drawn on the ground, under most game objects.
// Road and market-circle kinds load a com.nahdig.rpg.object record (for kind
// + defaults) but render procedurally — light-grey cobblestone — so a road can
// follow an arbitrary path and a circle any radius.
//
// Lives in game.ground (see game.js), which is drawn after back, before
// middle and shifted like middle (space.adjust_to_controlling), so land items
// stay aligned with the world while units walk over them.
//
// Placement (start/end for a road, center for a circle) is game/story state,
// never the record — records carry definitions only.
//
// Usage:
//   var road = new rpg_land({
//     uri: "at://did:demo:market/com.nahdig.rpg.object/road",
//     kind: "road",
//     name: "road_main",
//     game: controller.game,
//     start: { x: 440, y: 320 },
//     end: { x: 800, y: 320 },
//   });
//   controller.game.ground[road.stats.Id] = road;

class rpg_land {
  constructor(options) {
    this.uri = options.uri || null;
    this.kind = options.kind || null;
    this.name = options.name || "land";
    this.game = options.game || null;
    // Placement — game state, supplied by the story/world setup. Roads are a
    // polyline of points (curves + straight sections); start/end is shorthand
    // for a straight road.
    this.points = options.points || null;
    if (!this.points && options.start && options.end) {
      this.points = [options.start, options.end];
    }
    this.start = options.start || (this.points && this.points[0]) || null;
    this.end = options.end || (this.points && this.points[this.points.length - 1]) || null;
    this.center = options.center || { x: options.x || 0, y: options.y || 0 };
    this.width = options.width || 60;
    this.radius = options.radius || 80;
    // Draw order within the ground layer: roads bottom (0), market circle on
    // top (1) so it always covers road tiles. Override via options.z.
    this.z = (typeof options.z !== "undefined") ? options.z :
      (this.kind === "marketCircle" ? 1 : 0);
    this.stats = {
      Id: this.name,
      x: (this.points && this.points.length) ?
        (this.points[0].x + this.points[this.points.length - 1].x) / 2 : this.center.x,
      y: (this.points && this.points.length) ?
        (this.points[0].y + this.points[this.points.length - 1].y) / 2 : this.center.y,
    };
    // Screen position, written each frame by adjust_to_controlling
    this.x = 0;
    this.y = 0;
    this.object = null;
    if (this.uri) {
      this.load_object();
    }
  }
  load_object() {
    var self = this;
    rpg_object.load(this.uri).then(function (obj) {
      self.object = obj;
      if (self.kind && obj.kind !== self.kind) {
        console.warn("rpg_land: expected kind " + self.kind +
          " but record is " + obj.kind, self.uri);
      }
      // Record defaults override constructor defaults when present
      if (obj.road && typeof obj.road.width !== "undefined") {
        self.width = obj.road.width;
      }
      if (obj.marketCircle && typeof obj.marketCircle.radius !== "undefined") {
        self.radius = obj.marketCircle.radius;
      }
    }).catch(function (err) {
      console.error("Could not load rpg land", self.uri, err);
    });
  }
  update(modifier) {
    // Static; nothing to tick.
  }
  draw(ctx) {
    if (this.kind === "road") {
      this.draw_road(ctx);
    } else if (this.kind === "marketCircle") {
      this.draw_circle(ctx);
    }
  }
  // World coords -> the camera-relative space units draw in. adjust_to_controlling
  // sets this.x/y from stats.x/y; the difference is the camera offset.
  screen_off() {
    return {
      x: this.x - this.stats.x,
      y: this.y - this.stats.y,
    };
  }
  draw_road(ctx) {
    if (!this.points || this.points.length < 2) {
      return;
    }
    var off = this.screen_off();
    var pts = [];
    for (var i = 0; i < this.points.length; i++) {
      pts.push({ x: this.points[i].x + off.x, y: this.points[i].y + off.y });
    }
    // Hex tiles along the path: sample the polyline at one hex-radius so the
    // hexes overlap into a continuous cobblestone corridor that follows curves.
    var hex_r = Math.max(6, this.width / 2);
    var samples = rpg_land_sample(pts, hex_r);
    for (var s = 0; s < samples.length; s++) {
      rpg_land_hex(ctx, samples[s].x, samples[s].y, hex_r);
    }
  }
  draw_circle(ctx) {
    var off = this.screen_off();
    var cx = this.center.x + off.x;
    var cy = this.center.y + off.y;
    var r = this.radius;
    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.clip();
    rpg_land_cobble(ctx, cx - r, cy - r, r * 2, r * 2, 14);
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.strokeStyle = "#8a8f98";
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.restore();
  }
}

function rpg_land_rr(ctx, x, y, w, h, r) {
  r = Math.min(r, w / 2, h / 2);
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
}

// Sample a polyline at ~step px intervals, keeping the vertex points so the
// shape (curves included) is preserved.
function rpg_land_sample(pts, step) {
  var out = [pts[0]];
  for (var i = 0; i < pts.length - 1; i++) {
    var ax = pts[i].x;
    var ay = pts[i].y;
    var bx = pts[i + 1].x;
    var by = pts[i + 1].y;
    var dx = bx - ax;
    var dy = by - ay;
    var seg = Math.sqrt(dx * dx + dy * dy);
    var n = Math.max(1, Math.ceil(seg / step));
    for (var s = 1; s <= n; s++) {
      var t = s / n;
      out.push({ x: ax + dx * t, y: ay + dy * t });
    }
  }
  return out;
}

// A pointy-top hexagon tile (light grey, darker grout).
function rpg_land_hex(ctx, x, y, r) {
  ctx.beginPath();
  for (var i = 0; i < 6; i++) {
    var a = Math.PI / 180 * (60 * i - 30);
    var vx = x + r * Math.cos(a);
    var vy = y + r * Math.sin(a);
    if (i === 0) {
      ctx.moveTo(vx, vy);
    } else {
      ctx.lineTo(vx, vy);
    }
  }
  ctx.closePath();
  ctx.fillStyle = "#c9c9c9";
  ctx.fill();
  ctx.strokeStyle = "#9e9e9e";
  ctx.lineWidth = 1.5;
  ctx.stroke();
}

// Fill a rect with a light-grey cobblestone pattern: base slab + rounded
// stones in alternating rows.
function rpg_land_cobble(ctx, x0, y0, w, h, stone) {
  ctx.fillStyle = "#c9c9c9";
  ctx.fillRect(x0, y0, w, h);
  var cols = Math.max(1, Math.ceil(w / stone));
  var rows = Math.max(1, Math.ceil(h / stone));
  for (var r = 0; r < rows; r++) {
    for (var c = 0; c < cols; c++) {
      var px = x0 + c * stone + (r % 2 ? stone * 0.5 : 0);
      var py = y0 + r * stone;
      rpg_land_rr(ctx, px + 1, py + 1, stone - 2, stone * 0.75, stone * 0.25);
      ctx.fillStyle = "#b9b9b9";
      ctx.fill();
      ctx.strokeStyle = "#9e9e9e";
      ctx.lineWidth = 1;
      ctx.stroke();
    }
  }
}

window.rpg_land = rpg_land;
unit_loaded();
