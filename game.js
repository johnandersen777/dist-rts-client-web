var game = function game() {
  this.all = {};
  this.front = {};
  this.middle = {};
  // Land items (roads, plazas) that sit under most game objects. Drawn after
  // back, before middle, and shifted like middle so they stay world-aligned.
  this.ground = {};
  this.back = {};
  this.updates = {};
  this.running = false;
  this.then = Date.now();
  this.zoom = 1;
  return this;
}

game.prototype.set_canvas = function (canvas_div_id) {
  this.canvas_div = document.getElementById(canvas_div_id);
  if (this.canvas_div) {
    this.ctx = this.canvas_div.getContext("2d");
    this.bind_zoom_input();
  }
}

game.prototype.full_screen = function () {
  if (this.canvas_div) {
    this.canvas_div.style.position = 'absolute';
    this.canvas_div.style.top = '0px';
    this.canvas_div.style.left = '0px';
    this.canvas_div.width = window.innerWidth;
    this.canvas_div.height = window.innerHeight;
  }
}

game.prototype.reset_size = function () {
  this.canvas_div.style.position = 'relative';
  this.canvas_div.width = this.canvas_div.parentElement.width;
  this.canvas_div.height = this.canvas_div.parentElement.height;
}

game.prototype.update = function (modifier) {
  for (var i in this.updates) {
    if (typeof this.updates[i] === 'function') {
      this.updates[i](this);
    }
  }
  for (var i in this.back) {
    if (typeof this.back[i].update === 'function') {
      this.back[i].update(modifier);
    }
  }
  for (var i in this.ground) {
    if (typeof this.ground[i].update === 'function') {
      this.ground[i].update(modifier);
    }
  }
  for (var i in this.middle) {
    if (typeof this.middle[i].update === 'function') {
      this.middle[i].update(modifier);
    }
  }
  for (var i in this.front) {
    if (typeof this.front[i].update === 'function') {
      this.front[i].update(modifier);
    }
  }
}

game.prototype.draw = function () {
  if (this.canvas_div) {
    this.ctx.clear(this.canvas_div);
    // Everything zooms around the camera focus
    this.ctx.save();
    this.apply_zoom();
    for (var i in this.back) {
      if (this.should_draw(this.back[i])) {
        this.back[i].draw(this.ctx);
      }
    }
    // Draw ground bottom-up by z so land items render over each other
    // deterministically (e.g. market circle over road tiles)
    var ground_keys = Object.keys(this.ground).sort(function (a, b) {
      return (this.ground[a].z || 0) - (this.ground[b].z || 0);
    }.bind(this));
    for (var gi = 0; gi < ground_keys.length; gi++) {
      var g = this.ground[ground_keys[gi]];
      if (this.should_draw(g)) {
        g.draw(this.ctx);
      }
    }
    for (var i in this.middle) {
      if (this.should_draw(this.middle[i])) {
        this.middle[i].draw(this.ctx);
      }
    }
    for (var i in this.front) {
      if (this.should_draw(this.front[i])) {
        this.front[i].draw(this.ctx);
      }
    }
    this.ctx.restore();
  }
}

game.prototype.should_draw = function (object) {
  if (typeof object.draw === 'function') {
    if (typeof object.x === 'undefined' &&
      typeof object.y === 'undefined') {
      return true;
    } else if (typeof object.x !== 'undefined' &&
      typeof object.y !== 'undefined' &&
      object.x > 0 &&
      object.x < this.canvas_div.width &&
      object.y > 0 &&
      object.y < this.canvas_div.height) {
      return true;
    }
  }
  return false;
}

game.prototype.apply_zoom = function () {
  if (this.zoom !== 1 && this.canvas_div) {
    var f = this.zoom_focus();
    this.ctx.translate(f.x, f.y);
    this.ctx.scale(this.zoom, this.zoom);
    this.ctx.translate(-f.x, -f.y);
  }
}

game.prototype.zoom_base = function () {
  if (this.controlling &&
    typeof this.controlling.x !== 'undefined' &&
    typeof this.controlling.y !== 'undefined') {
    return {
      x: this.controlling.x,
      y: this.controlling.y
    };
  }
  return {
    x: this.canvas_div.width / 2,
    y: this.canvas_div.height / 2
  };
}

game.prototype.zoom_focus = function () {
  if (this.zoom_center &&
    typeof this.zoom_center.x !== 'undefined' &&
    typeof this.zoom_center.y !== 'undefined') {
    return this.zoom_center;
  }
  return this.zoom_base();
}

// World-space bounds of the whole screen for the current zoom focus
game.prototype.view_region = function () {
  var f = this.zoom_focus();
  var z = this.zoom;
  return {
    left: f.x - f.x / z,
    right: f.x + (this.canvas_div.width - f.x) / z,
    top: f.y - f.y / z,
    bottom: f.y + (this.canvas_div.height - f.y) / z
  };
}

game.prototype.screen_to_world = function (x, y) {
  if (this.zoom !== 1) {
    var f = this.zoom_focus();
    return {
      x: f.x + (x - f.x) / this.zoom,
      y: f.y + (y - f.y) / this.zoom
    };
  }
  return {
    x: x,
    y: y
  };
}

game.prototype.bind_zoom_input = function () {
  var self = this;
  this.canvas_div.addEventListener("wheel", function (event) {
    event.preventDefault();
    var factor = event.deltaY < 0 ? 1.1 : 0.9;
    var new_zoom = Math.max(0.25, Math.min(5, self.zoom * factor));
    // Only zoom-to-cursor when zooming in. Zooming out just scales around
    // the current center.
    if (new_zoom > self.zoom) {
      var c = {
        x: event.clientX,
        y: event.clientY
      };
      var old_center = self.zoom_focus();
      var step = Math.min(1, Math.abs(new_zoom / self.zoom - 1) * 2);
      self.zoom_center = {
        x: old_center.x + (c.x - old_center.x) * step,
        y: old_center.y + (c.y - old_center.y) * step
      };
    }
    self.zoom = new_zoom;
  });
  document.addEventListener("keydown", function (event) {
    if (event.key === "+" || event.key === "=") {
      self.zoom = Math.max(0.25, Math.min(5, self.zoom * 1.1));
    } else if (event.key === "-" || event.key === "_") {
      self.zoom = Math.max(0.25, Math.min(5, self.zoom * 0.9));
    }
  });
}

game.prototype.start = function () {
  this.running = true;
  this.main();
}

game.prototype.stop = function () {
  this.running = false;
}

game.prototype.main = function () {
  if (this.running) {
    var now = Date.now();
    var delta = now - this.then;
    var modifier = delta / 1000;
    this.update(modifier);
    this.draw();
    this.then = Date.now();
    this.requestAnimationFrame(this.main.bind(this));
  }
}

game.prototype.requestAnimationFrame = function requestAnimationFrame(call_this) {
  this.requestAnimationFrame = (window.requestAnimationFrame && window.requestAnimationFrame.bind(window)) ||
    (window.webkitRequestAnimationFrame && window.webkitRequestAnimationFrame.bind(window)) ||
    (window.msRequestAnimationFrame && window.msRequestAnimationFrame.bind(window)) ||
    (window.mozRequestAnimationFrame && window.mozRequestAnimationFrame.bind(window)) ||
    function (callback) {
      window.setTimeout(callback, 1000 / 60);
    };
  this.requestAnimationFrame(call_this);
}
