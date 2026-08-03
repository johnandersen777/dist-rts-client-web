var flower_field = function flower_field(game) {
  this.game = game;
  this.create();
}

flower_field.prototype.create = function () {
  this.flowers = [];
  for (var n = 0; n < this.game.canvas_div.width / 10; ++n) {
    this.flowers.push({
      x: parseInt(Math.random() * this.game.canvas_div.width),
      y: parseInt(Math.random() * this.game.canvas_div.height),
      blink_rate: 1 + Math.random() * 3,
      max_radius: 3 + Math.random() * 5,
      radius: Math.random() * 3,
      increasing: Math.round(Math.random()),
      color: this.random_color(),
      stem: 6 + Math.random() * 6
    });
  }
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
  if ((this.game.canvas_div && this.game.controlling &&
      typeof this.game.controlling.stats.speed !== 'undefined' &&
      typeof this.game.controlling.stats.x !== 'undefined' &&
      typeof this.game.controlling.stats.y !== 'undefined') &&
    ((this.game.controlling.angle_of() &&
      Object.keys(this.game.controlling.stats.keys_down).length > 0) || this.game.controlling.stats.speed > 0)) {
    for (var flower in this.flowers) {
      this.flowers[flower].x -= Math.cos(this.game.controlling.angle * Math.PI / 180) * this.game.controlling.stats.speed * modifier;
      this.flowers[flower].y -= Math.sin(this.game.controlling.angle * Math.PI / 180) * this.game.controlling.stats.speed * modifier;
      var prev_x = this.flowers[flower].x,
        prev_y = this.flowers[flower].y;
      if (this.flowers[flower].x < 0) {
        this.flowers[flower].x += this.game.canvas_div.width - Math.random() * 30;
      }
      if (this.flowers[flower].x > this.game.canvas_div.width) {
        this.flowers[flower].x -= this.game.canvas_div.width - Math.random() * 30;
      }
      if (this.flowers[flower].y < 0) {
        this.flowers[flower].y += this.game.canvas_div.height - Math.random() * 30;
      }
      if (this.flowers[flower].y > this.game.canvas_div.height) {
        this.flowers[flower].y -= this.game.canvas_div.height - Math.random() * 30;
      }
      if (this.flowers[flower].x != prev_x || this.flowers[flower].y != prev_y) {
        this.flowers[flower] = {
          x: this.flowers[flower].x,
          y: this.flowers[flower].y,
          blink_rate: 1 + Math.random() * 3,
          max_radius: 3 + Math.random() * 5,
          radius: Math.random() * 3,
          increasing: Math.round(Math.random()),
          color: this.random_color(),
          stem: 6 + Math.random() * 6
        }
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
