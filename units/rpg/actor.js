"use strict";

// RPG style sprite sheet actor.
//
// The sprite sheet and all of its layout metadata are loaded straight from
// an actor.rpg.sprite at:// URI by rpg_sprite. See rpg/sprite.js.
//
// Sprite sheet layout:
//   rows: down, left, right, up
//   columns: walk animation frames
//
// Faces the direction it is moving per the sprite sheet instead of
// rotating a single image.
class rpg_actor extends unit {
  constructor(options) {
    super(options);
    // The at:// URI of the actor.rpg.sprite record to render. Override
    // with the "sprite_uri" option to use a different actor.
    this.sprite_uri = options.sprite_uri || rpg_sprite.default_uri();
    // Placeholder so the creation option has a preview image. The real
    // sprite comes from the at:// record once it has loaded.
    this.stats.image = "assets/unit.png";
    this.show = false;
    // Accumulated time used to pick the current animation column
    this.frame_time = 0;
    // Face down until told otherwise
    this.angle = 90;
    var self = this;
    rpg_sprite.load(this.sprite_uri).then(function (sprite) {
      self.sheet = sprite;
      self.frame_width = sprite.frameWidth;
      self.frame_height = sprite.frameHeight;
      self.columns = sprite.columns;
      self.rows = sprite.rows;
      self.animation_speed = sprite.animationSpeed;
      // Standard walk cycle frame order and idle frame
      self.walk_order = rpg_sprite.walk_order(sprite.columns);
      self.idle_frame = rpg_sprite.idle_frame(sprite.columns);
      self.image = sprite.image;
      self.show = true;
      self.send_update();
    }).catch(function (err) {
      console.error("Could not load rpg sprite", self.sprite_uri, err);
    });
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
}
window.unit_types.rpg_actor = rpg_actor;
creation.creator(rpg_actor, "structure_base");
unit_loaded();
