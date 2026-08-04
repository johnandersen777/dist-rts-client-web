"use strict";

// Render any com.nahdig.rpg.object kind (building, sign, cart) as an RTS
// unit.
//
// The object *definition* comes from the com.nahdig.rpg.object record via
// rpg_object. Live game state (position, construction progress, hp) comes
// through the normal unit stats sync — records never carry it.
//
// Kind-specific overlays are dispatched off the content union $type:
//   building -> construction progress bar (stats.construction = {current,max})
//   sign     -> message text above the sprite
//   cart     -> item count badge from the record's durable item refs
//
// Subclasses pin this.expected_kind to a short kind name (building, sign,
// cart) so a record of the wrong kind is noticed on load, and may override
// setup_sprites() to load phase sprites.
class rpg_object_unit extends unit {
  constructor(options) {
    super(options);
    // The at:// URI of the com.nahdig.rpg.object record. Override with the
    // "uri" option to place a specific object.
    this.uri = options.uri || null;
    this.expected_kind = options.expected_kind || null;
    // Placeholder so the creation option has a preview image. The real
    // sprite comes from the object record once it has loaded.
    this.stats.image = "assets/unit.png";
    this.show = false;
    // Accumulated time used to pick the current animation column
    this.frame_time = 0;
    // Face down until told otherwise
    this.angle = 90;
    // Parsed com.nahdig.rpg.object record, set once loaded
    this.object = null;
    if (this.uri) {
      this.load_object();
    }
  }
  load_object() {
    var self = this;
    rpg_object.load(this.uri).then(function (obj) {
      self.object = obj;
      if (self.expected_kind && obj.kind !== self.expected_kind) {
        console.warn("rpg_object_unit: expected kind " + self.expected_kind +
          " but record is " + obj.kind, self.uri);
      }
      return self.setup_sprites(obj);
    }).then(function (sprite) {
      if (!sprite) {
        return;
      }
      self.sheet = sprite;
      self.frame_width = sprite.frameWidth;
      self.frame_height = sprite.frameHeight;
      self.columns = sprite.columns;
      self.rows = sprite.rows;
      self.animation_speed = sprite.animationSpeed;
      self.walk_order = rpg_sprite.walk_order(sprite.columns);
      self.idle_frame = rpg_sprite.idle_frame(sprite.columns);
      self.image = sprite.image;
      self.show = true;
      self.send_update();
    }).catch(function (err) {
      console.error("Could not load rpg object", self.uri, err);
    });
  }
  // Load the sprite(s) for this object. Default: the object's single sprite.
  // rpg_building overrides this to load construction phase sprites.
  setup_sprites(obj) {
    return obj.load_sprite();
  }
  update_stats(stats) {
    if (typeof stats !== "undefined") {
      this.stats = stats;
    }
    // The sprite sheet is loaded straight from the at:// URI, so a
    // stats.image update (e.g. a server echo) must not clobber it.
    if (this.sheet) {
      this.image = this.sheet.image;
      this.show = true;
    }
    this.set_angle();
  }
  draw(ctx) {
    if (!this.sheet ||
      !this.show ||
      typeof this.x === 'undefined' ||
      typeof this.y === 'undefined') {
      return;
    }
    var row = this.direction_row();
    var col = this.frame_column();
    ctx.save();
    ctx.translate(this.x, this.y);
    ctx.drawImage(
      this.image,
      col * this.frame_width, row * this.frame_height,
      this.frame_width, this.frame_height,
      -this.frame_width / 2, -this.frame_height / 2,
      this.frame_width, this.frame_height
    );
    ctx.restore();
    this.draw_shields(ctx);
    if (this.selected) {
      ctx.strokeStyle = "#800000";
      ctx.strokeRect(
        this.x - this.frame_width / 2,
        this.y - this.frame_height / 2,
        this.frame_width,
        this.frame_height
      );
    }
    this.draw_overlays(ctx);
  }
  update(modifier) {
    var ret = super.update(modifier);
    if (this.stats.speed > 0) {
      this.frame_time += modifier;
    } else {
      // Standing still, show the idle frame
      this.frame_time = 0;
    }
    return ret;
  }
  // Which row of the sprite sheet to draw based on the movement angle
  direction_row() {
    var angle = ((this.angle % 360) + 360) % 360;
    // down
    if (angle >= 45 && angle < 135) {
      return 0;
    }
    // left
    if (angle >= 135 && angle < 225) {
      return 1;
    }
    // right
    if (angle >= 315 || angle < 45) {
      return 2;
    }
    // up
    return 3;
  }
  // Which column of the sprite sheet to draw based on animation time
  frame_column() {
    if (this.sheet && this.stats.speed > 0) {
      // Default 150ms timing per the standard when the record omits it
      var seconds_per_frame = (this.animation_speed || 150) / 1000;
      var step = Math.floor(this.frame_time / seconds_per_frame);
      return this.walk_order[step % this.walk_order.length];
    }
    return this.idle_frame;
  }
  // Kind-specific overlays off the content union $type
  draw_overlays(ctx) {
    if (!this.object) {
      return;
    }
    if (this.object.building) {
      this.draw_building_bar(ctx);
    } else if (this.object.sign) {
      this.draw_sign_text(ctx);
    } else if (this.object.cart) {
      this.draw_cart_badge(ctx);
    }
  }
  // Construction progress comes from live sim state, never the record
  draw_building_bar(ctx) {
    var c = this.stats.construction;
    if (!c || typeof c.max === "undefined" || c.max <= 0) {
      return;
    }
    var width = this.frame_width;
    var height = 6;
    var x = this.x - width / 2;
    var y = this.y - this.frame_height / 2 - height - 2;
    var fraction = Math.max(0, Math.min(1, c.current / c.max));
    ctx.fillStyle = "#000000";
    ctx.fillRect(x, y, width, height);
    ctx.fillStyle = fraction >= 1 ? "#33CC33" : "#FFCC33";
    ctx.fillRect(x + 1, y + 1, (width - 2) * fraction, height - 2);
  }
  draw_sign_text(ctx) {
    var text = (this.object.sign.message || this.object.name || "").toString();
    if (!text) {
      return;
    }
    ctx.save();
    ctx.font = "12px sans-serif";
    ctx.textAlign = "center";
    ctx.fillStyle = "#ffffff";
    ctx.strokeStyle = "#000000";
    ctx.strokeText(text, this.x, this.y - this.frame_height / 2 - 4);
    ctx.fillText(text, this.x, this.y - this.frame_height / 2 - 4);
    ctx.restore();
  }
  draw_cart_badge(ctx) {
    var count = this.object.cart.items ? this.object.cart.items.length : 0;
    var x = this.x + this.frame_width / 2 - 6;
    var y = this.y + this.frame_height / 2 - 4;
    ctx.save();
    ctx.font = "10px sans-serif";
    ctx.textAlign = "center";
    ctx.fillStyle = "#000000";
    ctx.fillRect(x - 6, y - 8, 14, 12);
    ctx.fillStyle = "#ffffff";
    ctx.fillText("" + count, x + 1, y + 1);
    ctx.restore();
  }
}
window.unit_types.rpg_object_unit = rpg_object_unit;
creation.creator(rpg_object_unit, "structure_base");
unit_loaded();
