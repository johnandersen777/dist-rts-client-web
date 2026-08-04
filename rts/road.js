"use strict";

// Road pathing. Roads are hex-tile polylines (see units/rpg/land.js) whose
// placement is registered in Controller.roads. When a sprite gets a dest and
// is close to a road (within its affinity), it walks ON the road, follows it
// to the point nearest the destination, then walks off to reach it.
//
// Exposed as window.road_path for sprite.set_dest (sprite.js is a head script
// that calls this at runtime, so load order doesn't matter as long as this
// file exists before the game starts).

// Nearest point on a polyline to p. Returns {x, y, idx} where idx is the
// vertex the point is nearest to (used to build the along-road path).
function road_nearest(pts, p) {
  var best = null;
  var bestDist = Infinity;
  for (var i = 0; i < pts.length - 1; i++) {
    var ax = pts[i].x;
    var ay = pts[i].y;
    var bx = pts[i + 1].x;
    var by = pts[i + 1].y;
    var dx = bx - ax;
    var dy = by - ay;
    var len2 = dx * dx + dy * dy;
    var t = len2 ? ((p.x - ax) * dx + (p.y - ay) * dy) / len2 : 0;
    t = Math.max(0, Math.min(1, t));
    var px = ax + t * dx;
    var py = ay + t * dy;
    var d = (p.x - px) * (p.x - px) + (p.y - py) * (p.y - py);
    if (d < bestDist) {
      bestDist = d;
      best = {
        x: px,
        y: py,
        point: { x: px, y: py },
        idx: t < 0.5 ? i : i + 1,
      };
    }
  }
  return best;
}

// Waypoints along an open polyline from point a to point b, following the
// road's vertices in index order (forward when a comes before b, backward
// otherwise).
function road_between(pts, a, b) {
  var out = [a.point];
  if (a.idx < b.idx) {
    for (var i = a.idx + 1; i <= b.idx; i++) {
      out.push(pts[i]);
    }
  } else if (a.idx > b.idx) {
    for (var i = a.idx - 1; i >= b.idx; i--) {
      out.push(pts[i]);
    }
  }
  out.push(b.point);
  return out;
}

// Re-sample a polyline at ~step px so the unit follows curves closely instead
// of cutting corners between the road's control points.
function road_densify(pts, step) {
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

// If a unit is within `affinity` px of a road, build waypoints that snap it
// onto the road, follow the road to the point nearest the destination, then
// walk off to the destination. Returns null when no road is close enough
// (the caller walks a straight line). Picks the best road by path length.
function road_path(game, unit, dest, affinity) {
  var roads = game.controller && game.controller.roads;
  if (!roads || !roads.length) {
    return null;
  }
  var start = { x: unit.stats.x, y: unit.stats.y };
  var aff2 = affinity * affinity;
  var best = null;
  for (var r = 0; r < roads.length; r++) {
    var road = roads[r];
    var pts = road.points;
    if (!pts || pts.length < 2) {
      continue;
    }
    var a = road_nearest(pts, start);
    var b = road_nearest(pts, dest);
    // Must be close enough to a road to get on it. The destination can be
    // anywhere: the unit follows the road to its nearest point, then walks
    // off to reach it.
    var dStart = (start.x - a.x) * (start.x - a.x) +
      (start.y - a.y) * (start.y - a.y);
    if (dStart > aff2) {
      continue;
    }
    var between = road_densify(road_between(pts, a, b), 30);
    var waypoints = between.concat([{ x: dest.x, y: dest.y }]);
    var len = 0;
    for (var i = 1; i < waypoints.length; i++) {
      len += Math.sqrt(
        (waypoints[i].x - waypoints[i - 1].x) * (waypoints[i].x - waypoints[i - 1].x) +
        (waypoints[i].y - waypoints[i - 1].y) * (waypoints[i].y - waypoints[i - 1].y));
    }
    if (!best || len < best.len) {
      best = { waypoints: waypoints, len: len };
    }
  }
  return best ? best.waypoints : null;
}

window.road_path = road_path;
window.road_nearest = road_nearest;
