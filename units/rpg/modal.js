"use strict";

// A simple HTML modal that appears over a right-clicked building. Holds a
// textarea for a note and an X button to close. The note is kept on the unit;
// writing it back to the object record would need PDS auth (later).
class rpg_modal {
  constructor() {
    this.el = null;
    this.unit = null;
  }
  ensure() {
    if (this.el) {
      return this.el;
    }
    var el = document.createElement("div");
    el.style.cssText =
      "position:fixed;z-index:1000;background:#fff;border:2px solid #333;" +
      "border-radius:6px;padding:10px;box-shadow:0 4px 16px rgba(0,0,0,0.4);" +
      "font-family:sans-serif;display:none;min-width:220px;";
    el.innerHTML =
      '<div style="display:flex;justify-content:space-between;' +
      'align-items:center;margin-bottom:6px;"><b>Barracks</b>' +
      '<button id="rpg_modal_close" style="cursor:pointer;' +
      'border:1px solid #888;border-radius:4px;background:#eee;' +
      'padding:0 6px;">X</button></div>' +
      '<textarea id="rpg_modal_text" rows="5" cols="30" ' +
      'placeholder="Type a note for this barracks..."></textarea>';
    el.querySelector("#rpg_modal_close").addEventListener("click",
      this.hide.bind(this));
    document.body.appendChild(el);
    this.el = el;
    return el;
  }
  show(event, unit) {
    var el = this.ensure();
    this.unit = unit;
    var ta = el.querySelector("#rpg_modal_text");
    ta.value = (unit && unit.note) || "";
    el.style.left = (event.clientX + 10) + "px";
    el.style.top = (event.clientY + 10) + "px";
    el.style.display = "block";
    ta.focus();
  }
  hide() {
    if (!this.el) {
      return;
    }
    if (this.unit) {
      this.unit.note = this.el.querySelector("#rpg_modal_text").value;
    }
    this.el.style.display = "none";
  }
}
window.rpg_modal = new rpg_modal();
unit_loaded();
