window.unit_types = {};
window.have_scripts = 0;
window.units_loaded = false;
window.on_units_loaded = [];

function unit_loaded() {
  have_scripts++;
  if (have_scripts >= scripts.length) {
    window.units_loaded = true;
    for (var i = 0; i < window.on_units_loaded.length; i++) {
      window.on_units_loaded[i]();
    }
    console.log("All units loaded");
  }
}

function load_scripts(argument) {
  var unit_scripts_div = document.getElementById("unit_scripts");
  var i = 0;
  function next() {
    if (i >= scripts.length) {
      return;
    }
    var script_el = document.createElement("script");
    script_el.type = "text/javascript";
    script_el.src = window.load_url + scripts[i++];
    // Load sequentially so unit scripts execute in include order — the
    // subclasses (rpg_building, rpg_sign, ...) depend on their base class
    // being defined first. onerror logs and keeps going so one dropped
    // fetch can't strand the rest.
    script_el.onload = next;
    script_el.onerror = function () {
      console.error("Failed to load unit script", script_el.src);
      next();
    };
    unit_scripts_div.appendChild(script_el);
  }
  next();
}
