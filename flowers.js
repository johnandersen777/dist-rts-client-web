var flower_field = function flower_field(game) {
  this.game = game;
  this.create();
}

flower_field.prototype.region = function () {
  var g = this.game;
  var f = g.zoom_focus();
  var half_w = (g.canvas_div.width / 2) / g.zoom;
  var half_h = (g.canvas_div.height / 2) / g.zoom;
  return {
    left: f.x - half_w,
    right: f.x + half_w,
    top: f.y - half_h,
    bottom: f.y + half_h
  };
}

flower_field.prototype.create = function () {
  this.flowers = [];
  this.last_region = null;
  this.keep_covered();
}

flower_field.prototype.make_flower = function (r) {
  var w = r.right - r.left;
  var h = r.bottom - r.top;
  return {
    x: r.left + Math.random() * w,
    y: r.top + Math.random() * h,
    blink_rate: 1 + Math.random() * 3,
    max_radius: 3 + Math.random() * 5,
    radius: Math.random() * 3,
    increasing: Math.round(Math.random()),
    color: this.random_color(),
    stem: 6 + Math.random() * 6
  };
}

// Keep the field covering the zoomed view at a uniform density. Existing
// flowers keep their positions. Zooming out only adds flowers in the area
// that is newly exposed; zooming in removes the ones that left the view.
flower_field.prototype.keep_covered = function () {
  var r = this.region();
  var w = r.right - r.left;
  var h = r.bottom - r.top;
  // Same density as the original field (canvas.width / 10 over the initial
  // canvas area), capped so extreme zoom-out stays fast
  var density = 1 / 25000;
  var target = Math.max(20, Math.min(6000, Math.floor(w * h * density)));

  // Remove flowers that zooming left outside the view
  for (var i = this.flowers.length - 1; i >= 0; --i) {
    var fl = this.flowers[i];
    if (fl.x < r.left || fl.x > r.right || fl.y < r.top || fl.y > r.bottom) {
      this.flowers.splice(i, 1);
    }
  }

  // Add flowers only in the newly exposed area so the edges match the
  // density of the already-covered middle
  var attempts = 0;
  while (this.flowers.length < target && attempts < 50000) {
    var new_fl = this.make_flower(r);
    attempts++;
    // Reject flowers that land in the previously visible area
    if (this.last_region &&
      new_fl.x >= this.last_region.left && new_fl.x <= this.last_region.right &&
      new_fl.y >= this.last_region.top && new_fl.y <= this.last_region.bottom) {
      continue;
    }
    this.flowers.push(new_fl);
  }

  this.last_region = {
    left: r.left,
    right: r.right,
    top: r.top,
    bottom: r.bottom
  };
}

flower_field.prototype.draw = function (ctx) {
  for (var flower in this.flowers) {
    if (this.flowers[flower].radius < 0) {
      continue;
    }
    // Sway back and forth along an arc. The per-instance max_radius is
    // now the arc size; radius (0..max_radius) sweeps the flower along it
    // using the same blink timing. Bulb size is fixed.
    var bulb_size = 2;
    var x = this.flowers[flower].x;
    var y = this.flowers[flower].y;
    if (this.flowers[flower].max_radius > 0) {
      var ang = Math.PI * this.flowers[flower].radius / this.flowers[flower].max_radius;
      x += Math.cos(ang) * this.flowers[flower].max_radius;
      y -= Math.sin(ang) * this.flowers[flower].max_radius;
    }
    // Stem from the swaying bulb down to a fixed anchor below the base
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(this.flowers[flower].x, this.flowers[flower].y + this.flowers[flower].stem);
    ctx.strokeStyle = "#33691E";
    ctx.lineWidth = 1;
    ctx.stroke();
    // Petals around the bulb
    var petal_distance = bulb_size + 2;
    for (var p = 0; p < 5; ++p) {
      var petal_angle = p * 2 * Math.PI / 5;
      ctx.beginPath();
      ctx.arc(x + Math.cos(petal_angle) * petal_distance,
        y + Math.sin(petal_angle) * petal_distance,
        bulb_size, 0, Math.PI * 2, false);
      ctx.closePath();
      ctx.fillStyle = this.flowers[flower].color;
      ctx.fill();
    }
    // Bulb (flower head center)
    ctx.beginPath();
    ctx.arc(x, y, bulb_size, 0, Math.PI * 2, false);
    ctx.closePath();
    ctx.fillStyle = this.flowers[flower].color;
    ctx.fill();
  }
}

flower_field.prototype.update = function (modifier) {
  this.blink(modifier);
  this.keep_covered();
  if ((this.game.canvas_div && this.game.controlling &&
      typeof this.game.controlling.stats.speed !== 'undefined' &&
      typeof this.game.controlling.stats.x !== 'undefined' &&
      typeof this.game.controlling.stats.y !== 'undefined') &&
    ((this.game.controlling.angle_of() &&
      Object.keys(this.game.controlling.stats.keys_down).length > 0) || this.game.controlling.stats.speed > 0)) {
    var r = this.region();
    var w = r.right - r.left;
    var h = r.bottom - r.top;
    for (var flower in this.flowers) {
      this.flowers[flower].x -= Math.cos(this.game.controlling.angle * Math.PI / 180) * this.game.controlling.stats.speed * modifier;
      this.flowers[flower].y -= Math.sin(this.game.controlling.angle * Math.PI / 180) * this.game.controlling.stats.speed * modifier;
      // Wrap back into the zoomed view
      if (this.flowers[flower].x < r.left) {
        this.flowers[flower].x += w;
      } else if (this.flowers[flower].x > r.right) {
        this.flowers[flower].x -= w;
      }
      if (this.flowers[flower].y < r.top) {
        this.flowers[flower].y += h;
      } else if (this.flowers[flower].y > r.bottom) {
        this.flowers[flower].y -= h;
      }
    }
  }
}

flower_field.prototype.blink = function (modifier) {
  for (var flower in this.flowers) {
    if (this.flowers[flower].radius + (this.flowers[flower].blink_rate * modifier) >= this.flowers[flower].max_radius) {
      this.flowers[flower].increasing = false;
    }
    if (this.flowers[flower].increasing && this.flowers[flower].radius < this.flowers[flower].max_radius) {
      this.flowers[flower].radius += this.flowers[flower].blink_rate * modifier;
    } else if (this.flowers[flower].radius - (this.flowers[flower].blink_rate * modifier) < 0) {
      // Clamp at zero so a big modifier (laggy frame) cannot overshoot
      // the radius negative. A negative radius crashes ctx.arc.
      this.flowers[flower].radius = 0;
      this.flowers[flower].increasing = true;
    } else {
      this.flowers[flower].radius -= this.flowers[flower].blink_rate * modifier;
    }
  }
}

flower_field.prototype.random_color = function random_color() {
  if (Math.random() > 0.7)
    return "#FFFF4D";
  else if (Math.random() < 0.3)
    return "#EB5833";
  else
    return "white";
}
