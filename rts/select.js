"use strict";

class selector {
  constructor(parent_player) {
    // Current destination
    this.dest = {};
    // Units selected
    this.selected = {};
    // The player using this selector
    this.player = parent_player;
    // Use the game and extra to get mouse position functions
    this.get_real_pos = this.player.game.get_real_pos.bind(this.player.game);
    var self = this;
    this.get_mouse_pos = function (event) {
      var p = extra.get_mouse_pos(event);
      return self.player.game.screen_to_world(p.x, p.y);
    };
    this.on_cords = extra.on_cords.bind(extra);
    this.in_cords = extra.in_cords.bind(extra);
    // For select box
    this.selectBoxStart = {};
    this.selectBoxEnd = {};
    // Cached bound handlers so unbind_clicks and multi_select cleanup work
    this.select_mousedown_bound = this.select_mousedown.bind(this);
    this.multi_select_mousemove_bound = this.multi_select_mousemove.bind(this);
    this.multi_select_mouseup_bound = this.multi_select_mouseup.bind(this);
    // Make the Id so this has a name
    this.stats = {
      Id: this.player.Id,
      x: 0,
      y: 0,
    };
    // Add to the game so we can draw the box
    this.player.add_unit(this);
    // Need an x and y to be drawn
    this.x = 0;
    this.y = 0;
  }
  bind_clicks() {
    document.addEventListener("mousedown", this.select_mousedown_bound);
  }
  unbind_clicks() {
    document.removeEventListener("mousedown", this.select_mousedown_bound);
  }
  set_dest() {
    if (Object.keys(this.dest).length > 0) {
      var dest = extra.clone(this.dest);
      for (var i in this.selected) {
        this.selected[i].set_dest(dest);
      }
    }
  }
  single_select(event) {
    this.multi_select(event);
    var any_selected = false;
    var mouseAt = this.get_mouse_pos(event);
    for (var i in this.player.units) {
      if (this.on_cords(mouseAt, this.player.units[i])) {
        this.select(this.player.units[i]);
        any_selected = true;
      }
    }
    if (!any_selected) {
      this.dest = this.get_real_pos(mouseAt);
      this.set_dest();
      this.unselect_all();
    } else {
      this.dest = {};
    }
  }

  select(unit) {
    unit.select(true);
    this.selected[unit.stats.Id] = unit;
  }

  unselect_all() {
    for (var i in this.selected) {
      this.selected[i].select(false);
      delete this.selected[i];
    }
    this.dest = {};
  }

  multi_select(event) {
    this.selectBoxStart = this.get_mouse_pos(event);
    // Register multi_select listeners
    document.addEventListener("mousemove", this.multi_select_mousemove_bound);
    document.addEventListener("mouseup", this.multi_select_mouseup_bound);
  }

  multi_select_mouseup(event) {
    for (var i in this.player.units) {
      if (this.in_cords(this.selectBoxStart, this.selectBoxEnd, this.player.units[i])) {
        this.select(this.player.units[i]);
      }
    }
    this.selectBoxStart = {};
    this.selectBoxEnd = {};
    // Remove multi_select listeners
    document.removeEventListener("mousemove", this.multi_select_mousemove_bound);
    document.removeEventListener("mouseup", this.multi_select_mouseup_bound);
    return false;
  }

  multi_select_mousemove(event) {
    this.selectBoxEnd = this.get_mouse_pos(event);
  }

  select_mousedown(event) {
    switch (event.which) {
    case 1:
      this.single_select(event);
      break;
    case 2:
      console.log("Middle Mouse button pressed.");
      break;
    case 3:
      // Right click: open a modal on a modal-able unit under the cursor
      // (e.g. a complete building), otherwise clear selection.
      var mouse_at = this.get_mouse_pos(event);
      var modal_opened = false;
      for (var i in this.player.units) {
        var candidate = this.player.units[i];
        if (typeof candidate.open_modal === "function" &&
          this.on_cords(mouse_at, candidate)) {
          candidate.open_modal(event);
          modal_opened = true;
          break;
        }
      }
      if (!modal_opened) {
        this.unselect_all();
      }
      break;
    default:
      console.log("You have a strange Mouse!");
    }
  }

  draw(ctx) {
    if (Object.keys(this.selectBoxStart).length > 0 &&
      Object.keys(this.selectBoxEnd).length > 0) {
      // Draw the rectange
      ctx.beginPath();
      ctx.rect(this.selectBoxStart.x,
        this.selectBoxStart.y,
        this.selectBoxEnd.x - this.selectBoxStart.x,
        this.selectBoxEnd.y - this.selectBoxStart.y);
      ctx.stroke();
    }
  }
}
